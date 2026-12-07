"""
Browser-based applier for Greenhouse, Lever and Ashby hosted application forms (Playwright).

Flow per job:
  open form -> upload tailored resume (+ cover letter) -> answer every labelled field with the
  rules in answers.py -> if any required question is unanswerable / asks "are you a bot" -> stop
  -> dry run: screenshot and stop  |  live: click submit and verify the confirmation page.

The engine does not solve or evade CAPTCHAs. Invisible risk-scoring CAPTCHAs run on their own;
if a visible challenge or an email verification code appears, the job is marked for manual
completion and the form URL is kept so you can finish it yourself.
"""
from __future__ import annotations

import re
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests

from autoapply.appliers.answers import Answerer, HumanOnly, NeedsInput, pick_option
from autoapply.config import SCREENSHOT_DIR

ATS_CONFIG = {
    "greenhouse": {
        "url": lambda j: j["apply_url"] if "greenhouse.io" in j["apply_url"] else f"https://job-boards.greenhouse.io/{j['ats']['board']}/jobs/{j['ats']['job_id']}",
        "submit": ["button[type=submit]:has-text('Submit')", "#submit_app", "button:has-text('Submit application')"],
        "success": r"thank you for (applying|your (application|interest))|application (has been )?(received|submitted)|we('ve| have) received your application",
        "success_url": r"confirmation|thank",
    },
    "lever": {
        "url": lambda j: f"https://jobs.lever.co/{j['ats']['board']}/{j['ats']['job_id']}/apply",
        "submit": ["#btn-submit", "button[type=submit]:has-text('Submit')"],
        "success": r"application (was )?(submitted|received)|thank you for (applying|your application)",
        "success_url": r"/thanks",
    },
    "ashby": {
        "url": lambda j: f"https://jobs.ashbyhq.com/{j['ats']['board']}/{j['ats']['job_id']}/application",
        "submit": ["button:has-text('Submit Application')", "button[type=submit]"],
        "success": r"(successfully submitted|thank you for applying|application (was )?(submitted|received))",
        "success_url": r"$^",
    },
}


@dataclass
class ApplyResult:
    status: str                    # submitted | dry_run_ready | needs_input | human_only | captcha | verification | failed
    detail: str = ""
    questions: List[str] = field(default_factory=list)
    screenshot: str = ""
    form_url: str = ""
    answers: Dict[str, str] = field(default_factory=dict)


# ------------------------------------------------------------ Greenhouse API pre-check (no browser)
def precheck_greenhouse(job: Dict[str, Any], answerer: Answerer) -> Optional[ApplyResult]:
    """Use Greenhouse's public questions API to find blockers before opening a browser."""
    ats = job["ats"]
    try:
        r = requests.get(f"https://boards-api.greenhouse.io/v1/boards/{ats['board']}/jobs/{ats['job_id']}", params={"questions": "true"}, timeout=20)
        r.raise_for_status()
        data = r.json()
    except Exception:
        return None
    missing = []
    for qd in data.get("questions", []) + (data.get("location_questions") or []):
        label = qd.get("label", "")
        fields = qd.get("fields", [])
        types = {f.get("type") for f in fields}
        if types & {"input_file", "input_hidden"} or norm_label(label) in {"resume/cv", "cover letter", "resume", "location"}:
            continue
        opts = [v.get("label", "") for f in fields for v in f.get("values", []) or []]
        try:
            ans = answerer.answer(label, "select" if opts else "text", opts, bool(qd.get("required")))
            if ans and opts and not pick_option(ans, opts) and qd.get("required"):
                missing.append(f"{label}  [options: {', '.join(opts[:8])}]")
        except HumanOnly:
            return ApplyResult("human_only", f"Form asks whether the applicant is a human or an automated program: '{label}'")
        except NeedsInput:
            missing.append(label + (f"  [options: {', '.join(opts[:8])}]" if opts else ""))
    if missing:
        return ApplyResult("needs_input", "Required questions without an answer in your profile", questions=missing)
    return None


def norm_label(s: str) -> str:
    return re.sub(r"\s+", " ", (s or "").replace("*", "")).strip().lower()


# ------------------------------------------------------------ DOM field discovery
COLLECT_JS = r"""
() => {
  const out = [];
  const vis = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
      return (r.width > 0 || r.height > 0 || el.type === 'file') && s.visibility !== 'hidden' && s.display !== 'none'; };
  const txt = el => (el ? (el.innerText || el.textContent || '') : '').replace(/\s+/g, ' ').trim();
  const labelFor = el => {
    if (el.id) { const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l && txt(l)) return txt(l); }
    const lb = el.getAttribute('aria-labelledby');
    if (lb) { const t = lb.split(' ').map(i => txt(document.getElementById(i))).join(' ').trim(); if (t) return t; }
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
    const wrapLabel = el.closest('label'); if (wrapLabel && txt(wrapLabel)) return txt(wrapLabel);
    const fs = el.closest('fieldset'); if (fs) { const lg = fs.querySelector('legend'); if (lg && txt(lg)) return txt(lg); }
    const box = el.closest('.application-question, .field, [class*="field-entry"], [class*="FieldEntry"], [class*="question"], li, .form-group, [data-qa]');
    if (box) { const l = box.querySelector('label, .application-label, [class*="label"], legend, h3, h4'); if (l && txt(l)) return txt(l); }
    return el.getAttribute('placeholder') || el.name || el.id || '';
  };
  const groupLabel = el => {
    const fs = el.closest('fieldset'); if (fs) { const lg = fs.querySelector('legend'); if (lg && txt(lg)) return txt(lg); }
    const box = el.closest('.application-question, [class*="field-entry"], [class*="FieldEntry"], [class*="question"], .field, li, .form-group');
    if (box) { const l = box.querySelector('.application-label, legend, [class*="label"]:not(label[for]), h3, h4, label'); if (l && txt(l)) return txt(l); }
    return el.name || '';
  };
  // does this field currently hold a value? (used to verify required fields after filling)
  const hasValue = (el, type) => {
    if (type === 'file') {
      if (el.files && el.files.length) return true;
      const box = el.closest('[class*="field-entry"], [class*="FieldEntry"], .field, .application-question, [class*="upload"], div');
      return !!(box && /\.(pdf|docx?|odt|rtf|txt)\b/i.test(txt(box)));
    }
    if (el.tagName === 'SELECT') {
      const o = el.options[el.selectedIndex];
      return !!(el.value && o && !/^\s*(select|choose|please select|--)/i.test(o.text));
    }
    if ((el.value || '').trim()) return true;
    if (el.getAttribute('role') === 'combobox') {
      // react-select style widgets keep the choice in a sibling element, not in the input
      let n = el;
      for (let k = 0; k < 5 && n; k++) {
        n = n.parentElement;
        if (n && n.querySelector('[class*="single-value"], [class*="singleValue"], [class*="multi-value"], [class*="multiValue"]')) return true;
      }
    }
    return false;
  };
  const els = Array.from(document.querySelectorAll('input, textarea, select'));
  const groups = {};
  els.forEach((el, i) => {
    const type = (el.type || el.tagName).toLowerCase();
    if (['hidden', 'submit', 'button', 'search', 'image', 'reset'].includes(type)) return;
    if (type !== 'file' && !vis(el)) return;
    el.setAttribute('data-aa', String(i));
    const required = el.required || el.getAttribute('aria-required') === 'true';
    if (type === 'radio' || type === 'checkbox') {
      const key = el.name || ('grp' + i);
      const optLabel = labelFor(el);
      if (!groups[key]) { groups[key] = {kind: type, label: groupLabel(el), required, options: [], sel: [], filled: false}; out.push(groups[key]); }
      groups[key].options.push(optLabel); groups[key].sel.push(String(i));
      groups[key].required = groups[key].required || required;
      groups[key].filled = groups[key].filled || el.checked;
      return;
    }
    const role = el.getAttribute('role');
    out.push({kind: el.tagName === 'SELECT' ? 'select' : (role === 'combobox' ? 'combobox' : (type === 'file' ? 'file' : (el.tagName === 'TEXTAREA' ? 'textarea' : 'text'))),
      label: labelFor(el), required, sel: [String(i)], id: el.id || '', name: el.name || '',
      options: el.tagName === 'SELECT' ? Array.from(el.options).map(o => o.text.trim()) : [],
      value: el.value || '', filled: hasValue(el, type)});
  });
  // Ashby-style Yes/No button pairs
  document.querySelectorAll('[class*="yesno"], [class*="YesNo"]').forEach((box, i) => {
    const btns = Array.from(box.querySelectorAll('button')); if (!btns.length) return;
    btns.forEach((b, j) => b.setAttribute('data-aa-btn', i + '_' + j));
    // start above the button group itself, or closest('div') just returns the group
    const up = box.parentElement;
    const wrap = up ? (up.closest('[class*="field-entry"], [class*="FieldEntry"], fieldset') || up) : null;
    const l = wrap ? wrap.querySelector('label, legend') : null;
    const required = /\*\s*$/.test(txt(l)) || !!(l && /required/i.test(l.className || ''));
    const filled = btns.some(b => b.getAttribute('aria-pressed') === 'true' || /\b(selected|active|checked)\b/i.test(b.className || ''));
    out.push({kind: 'buttons', label: txt(l), required, options: btns.map(txt), sel: btns.map((b, j) => i + '_' + j), filled});
  });
  return out;
}
"""


def _is_required(f: Dict[str, Any]) -> bool:
    return bool(f.get("required")) or f.get("label", "").strip().endswith("*") or "✱" in f.get("label", "")


class FormFiller:
    def __init__(self, page, answerer: Answerer, docs: Dict[str, Any], log, handoff: bool = False):
        self.page, self.ans, self.docs, self.log = page, answerer, docs, log
        self.handoff = handoff          # a person reviews and submits: questions only they can answer are left to them
        self.missing: List[str] = []
        self.filled: Dict[str, str] = {}

    def el(self, idx: str):
        return self.page.locator(f"[data-aa='{idx}']").first

    def upload_files(self, fields: List[Dict[str, Any]]) -> None:
        files = [f for f in fields if f["kind"] == "file"]
        resume_done = False
        for f in files:
            lab = (f["label"] + " " + f.get("id", "") + " " + f.get("name", "")).lower()
            target = None
            if "cover" in lab:
                target = self.docs.get("cover_letter_pdf")
            elif not resume_done and ("resume" in lab or "cv" in lab or len(files) == 1 or f is files[0]):
                target = self.docs.get("resume_pdf")
                resume_done = True
            if target:
                try:
                    self.el(f["sel"][0]).set_input_files(target)
                    self.filled[f["label"] or "file"] = Path(target).name
                    self.page.wait_for_timeout(1500)
                except Exception as e:
                    self.log(f"  upload failed for '{f['label']}': {e}")

    def fill_all(self) -> None:
        fields = self.page.evaluate(COLLECT_JS)
        self.upload_files(fields)
        # Uploading a resume can trigger parsing/autofill: wait for it to finish, then collect again
        for _ in range(20):
            if not re.search(r"analy[sz]ing (your )?resume|parsing (your )?resume|uploading", self.page.inner_text("body"), re.I):
                break
            self.page.wait_for_timeout(1000)
        self.page.wait_for_timeout(800)
        fields = self.page.evaluate(COLLECT_JS)
        seen = set()
        for f in fields:
            if f["kind"] == "file":
                continue
            label = norm_label(f.get("label", ""))
            key = (label, tuple(f["sel"]))
            if not label or key in seen or any(norm_label(k) == label for k in self.filled):
                continue
            seen.add(key)
            req = _is_required(f)
            try:
                answer = self.ans.answer(f["label"], f["kind"], f.get("options"), req)
            except HumanOnly:
                if not self.handoff:
                    raise
                self.missing.append(f["label"] + "  (asks if you're a human: answer it yourself)")
                continue
            except NeedsInput:
                if f["kind"] in ("text", "textarea") and f.get("value"):
                    continue  # already filled by resume autofill
                self.missing.append(f["label"] + (f"  [options: {', '.join(f['options'][:8])}]" if f.get("options") else ""))
                continue
            if answer is None:
                continue
            try:
                ok = self._set(f, answer)
            except Exception as e:
                ok = False
                self.log(f"  could not set '{f['label']}': {type(e).__name__}")
            if ok:
                self.filled[f["label"]] = answer if len(answer) < 120 else answer[:117] + "..."
            elif req:
                self.missing.append(f"{f['label']}  (answer '{answer[:40]}' did not match the form's options: {', '.join((f.get('options') or [])[:8])})")
        # drop failures for fields that were filled under the same label elsewhere (duplicate widgets)
        done = {norm_label(k) for k in self.filled}
        self.missing = [m for m in self.missing if norm_label(m.split("  (")[0].split("  [")[0]) not in done]
        self.missing += self.unfilled_required()

    def unfilled_required(self) -> List[str]:
        """Re-read the form after filling: any required field still empty means the submit would be rejected."""
        self.page.wait_for_timeout(500)
        already = {norm_label(m.split("  (")[0].split("  [")[0]) for m in self.missing}
        out, seen = [], set()
        for f in self.page.evaluate(COLLECT_JS):
            if not _is_required(f) or f.get("filled", True):
                continue
            label = f.get("label") or f.get("name") or f.get("kind", "field")
            key = norm_label(label)
            if key in already or key in seen:
                continue
            seen.add(key)
            self.log(f"  required field still empty after filling: '{label}' ({f['kind']})")
            out.append(f"{label}  (required field left empty after filling; check the form)")
        return out

    def _set(self, f: Dict[str, Any], answer: str) -> bool:
        kind = f["kind"]
        if kind in ("text", "textarea"):
            el = self.el(f["sel"][0])
            el.fill(answer)
            if kind == "text" and re.search(r"location|city", f.get("label", ""), re.I):
                # autocomplete location fields clear themselves unless a suggestion is picked
                self.page.wait_for_timeout(1500)
                sugg = self.page.locator("[role=option]:visible, .dropdown-location:visible, .location-dropdown li:visible, .pac-item:visible").first
                if sugg.count():
                    sugg.click()
            return True
        if kind == "select":
            opt = pick_option(answer, f["options"])
            if not opt:
                return False
            self.el(f["sel"][0]).select_option(label=opt)
            return True
        if kind == "combobox":
            el = self.el(f["sel"][0])
            el.click()
            self.page.wait_for_timeout(400)
            opts = self._listbox_options(el)
            is_loc = bool(re.match(r"(location|city|current location)", f.get("label", ""), re.I))
            if not opts or is_loc or len(opts) > 40:
                el.fill(answer[:40] if not is_loc else answer.split(",")[0])
                self.page.wait_for_timeout(1500)
                opts = self._listbox_options(el)
            if not opts:
                self.page.keyboard.press("Escape")
                return False
            choice = pick_option(answer, opts) or (opts[0] if is_loc else None)
            if not choice:
                # options were unknown when the answer was chosen; ask again with the real options
                try:
                    again = self.ans.answer(f["label"], "select", opts, False)
                    choice = pick_option(again, opts) if again else None
                except Exception:
                    choice = None
            if not choice:
                self.page.keyboard.press("Escape")
                return False
            opts_loc = self._option_scope(el).locator("[role=option]:visible")
            exact = opts_loc.filter(has_text=re.compile(r"^\s*" + re.escape(choice) + r"\s*$"))
            (exact.first if exact.count() else opts_loc.filter(has_text=choice).first).click()
            self.page.wait_for_timeout(300)
            return True
        if kind in ("radio", "checkbox"):
            opts = f["options"]
            if kind == "checkbox" and len(opts) == 1:
                # single consent-style checkbox
                if answer.lower() in {"yes", "true", "i agree", "agree"}:
                    self.el(f["sel"][0]).check()
                    return True
                return False
            opt = pick_option(answer, opts)
            if not opt:
                return False
            self.el(f["sel"][opts.index(opt)]).check(force=True)
            return True
        if kind == "buttons":
            opt = pick_option(answer, f["options"])
            if not opt:
                return False
            self.page.locator(f"[data-aa-btn='{f['sel'][f['options'].index(opt)]}']").click()
            return True
        return False

    def _option_scope(self, el):
        """The listbox that belongs to this combobox (not e.g. the phone widget's hidden country list)."""
        lb = el.get_attribute("aria-controls") or el.get_attribute("aria-owns")
        if lb and self.page.locator(f"[id='{lb}']").count():
            return self.page.locator(f"[id='{lb}']")
        return self.page.locator("body")

    def _listbox_options(self, el) -> List[str]:
        scope = self._option_scope(el)
        loc = scope.locator("[role=option]:visible")
        try:
            loc.first.wait_for(timeout=1500)
        except Exception:
            return []
        return [t.strip() for t in loc.all_inner_texts() if t.strip()][:300]


def _visible_challenge(page) -> Optional[str]:
    for fr in page.frames:
        u = fr.url
        if ("recaptcha" in u and "bframe" in u) or ("hcaptcha" in u and "challenge" in u):
            try:
                el = page.locator(f"iframe[src*='{'bframe' if 'recaptcha' in u else 'challenge'}']").first
                if el.is_visible():
                    return "captcha"
            except Exception:
                pass
    body = page.inner_text("body")[:20000].lower()
    if re.search(r"(security|verification) code (has been )?sent|enter the (\d+-character )?code", body):
        return "verification"
    return None


HANDOFF_BANNER_JS = r"""
([title, todo]) => {
  const old = document.getElementById('kansalt-handoff'); if (old) old.remove();
  // all:initial keeps the job site's own CSS from restyling the banner
  const base = 'all:initial;display:block;position:static;box-sizing:border-box;color:#fff;' +
               'font:14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;white-space:normal;';
  const d = document.createElement('div');
  d.id = 'kansalt-handoff';
  d.style.cssText = base + 'position:fixed;top:0;left:0;right:0;z-index:2147483647;pointer-events:none;' +
    'background:#1d4ed8;padding:10px 16px;box-shadow:0 2px 8px rgba(0,0,0,.3);';
  const line = (text, extra) => { const e = document.createElement('div'); e.style.cssText = base + (extra || ''); e.textContent = text; d.appendChild(e); };
  line(title, 'font-weight:600;');
  line('Review the form, fill anything left, then click Submit yourself. Enter any email code or CAPTCHA yourself. ' +
       'This window closes on its own after the confirmation page. Close it to skip this job.');
  if (todo.length) line('Still to fill: ' + todo.join(' | '), 'margin-top:4px;font-weight:600;color:#fde68a;');
  document.documentElement.appendChild(d);
}
"""


def _hand_off(page, cfg, filler: "FormFiller", server_replies: List[str], shot: Path, url: str,
              timeout_s: int, log) -> ApplyResult:
    """The form is filled; a person reviews it and clicks Submit. Watch for the confirmation page."""
    todo = [m.split("  (")[0].split("  [")[0] for m in filler.missing]
    title = f"Kansalt Auto Apply: {len(filler.filled)} fields filled for you"
    try:
        page.evaluate(HANDOFF_BANNER_JS, [title, todo[:6]])
        page.bring_to_front()
    except Exception:
        pass
    span = f"{timeout_s // 60} min" if timeout_s >= 60 else f"{timeout_s} s"
    log(f"    waiting for you to review and submit in the browser window (up to {span})"
        + (f"; still to fill: {', '.join(todo)}" if todo else ""))
    deadline = time.time() + timeout_s
    outcome = "timeout"
    errors_in_a_row = 0
    while time.time() < deadline:
        try:
            page.wait_for_timeout(1000)
            body = page.inner_text("body")
            if re.search(cfg["success"], body, re.I) or re.search(cfg["success_url"], page.url, re.I):
                outcome = "submitted"
                break
            if not page.locator("#kansalt-handoff").count():  # page re-rendered or navigated: put the banner back
                page.evaluate(HANDOFF_BANNER_JS, [title, todo[:6]])
            errors_in_a_row = 0
        except Exception:
            errors_in_a_row += 1
            try:
                closed = page.is_closed() or not page.context.browser.is_connected()
            except Exception:
                closed = True
            if closed or errors_in_a_row >= 10:
                outcome = "closed"  # window/browser closed by the person
                break
            # otherwise the page was mid-navigation (e.g. after Submit): look again
    sent = bool(server_replies)
    server = "; ".join(server_replies) or "no submission seen"
    if outcome == "submitted":
        try:
            page.screenshot(path=str(shot), full_page=True)
        except Exception:
            pass
        return ApplyResult("submitted", "You submitted it; confirmation page detected", questions=filler.missing,
                           screenshot=str(shot), form_url=url, answers=filler.filled)
    if sent:
        return ApplyResult("unconfirmed", f"A submission was sent but no confirmation page was seen ({outcome}). "
                           f"Server: {server}. Check your email.", questions=filler.missing,
                           screenshot=str(shot), form_url=url, answers=filler.filled)
    why = "You closed the window without submitting" if outcome == "closed" else f"Not submitted within {span}"
    return ApplyResult("manual", f"{why}. Apply via the link when you're ready.", questions=filler.missing,
                       screenshot=str(shot), form_url=url, answers=filler.filled)


def apply_in_browser(job: Dict[str, Any], profile: Dict[str, Any], docs: Dict[str, Any], live: bool,
                     headless: bool = True, log=print, handoff: bool = False,
                     handoff_timeout_s: int = 600) -> ApplyResult:
    """live=False: fill + screenshot only. live=True, handoff=False: the bot clicks Submit.
    live=True, handoff=True: fill in a visible window, then YOU review and click Submit (and enter any
    email code or CAPTCHA yourself); the bot only watches for the confirmation page."""
    from playwright.sync_api import sync_playwright

    ats_type = job["ats"]["type"]
    cfg = ATS_CONFIG[ats_type]
    url = cfg["url"](job)
    answerer = Answerer(profile, job, docs)

    handoff = handoff and live
    if handoff:
        headless = False
    if ats_type == "greenhouse" and not handoff:  # in hand-off mode you can answer leftovers in the window
        pre = precheck_greenhouse(job, answerer)
        if pre:
            pre.form_url = url
            return pre

    shot = SCREENSHOT_DIR / f"{job['key']}_{'live' if live else 'dry'}.png"
    with sync_playwright() as pw:
        if handoff:
            browser = pw.chromium.launch(headless=False, args=["--start-maximized"])
            ctx = browser.new_context(locale="en-US", no_viewport=True)
        else:
            browser = pw.chromium.launch(headless=headless)
            ctx = browser.new_context(locale="en-US", viewport={"width": 1280, "height": 1800})
        page = ctx.new_page()
        submit_clicked = False      # once True, the application may have been sent: never report a plain "failed"
        server_replies: List[str] = []
        try:
            page.goto(url, wait_until="domcontentloaded", timeout=45000)
            page.wait_for_load_state("networkidle", timeout=20000)
        except Exception:
            pass
        if ats_type == "greenhouse" and "greenhouse.io" not in page.url:
            # company wraps Greenhouse in its own careers site; use Greenhouse's standard embedded form
            url = f"https://job-boards.greenhouse.io/embed/job_app?for={job['ats']['board']}&token={job['ats']['job_id']}"
            try:
                page.goto(url, wait_until="domcontentloaded", timeout=45000)
                page.wait_for_load_state("networkidle", timeout=20000)
            except Exception:
                pass
        try:
            if ats_type == "greenhouse" and not page.locator("#first_name, input[name='job_application[first_name]']").count():
                btn = page.locator("button:has-text('Apply'), a:has-text('Apply')").first
                if btn.count():
                    btn.click()
                    page.wait_for_timeout(1500)
            body = page.inner_text("body").lower()
            if re.search(r"no longer (accepting|available)|position (has been )?(filled|closed)|job not found|page not found", body):
                return ApplyResult("failed", "Job is closed", form_url=url)

            # Record what the ATS server answers to the submission, so an unclear outcome can be diagnosed.
            ats_host = {"greenhouse": "greenhouse.io", "lever": "lever.co", "ashby": "ashbyhq.com"}.get(ats_type, "")

            def _on_response(resp):
                try:
                    if resp.request.method != "POST" or ats_host not in resp.url:
                        return
                    if not re.search(r"submit|apply|application", resp.url, re.I) or re.search(r"autofill|upload|pars", resp.url, re.I):
                        return
                    try:
                        text = resp.text()[:2000]
                    except Exception:
                        text = ""
                    msgs = re.findall(r'"message"\s*:\s*"([^"]{1,160})"', text)
                    server_replies.append(f"HTTP {resp.status}" + (f" ({'; '.join(dict.fromkeys(msgs))[:200]})" if msgs else ""))
                except Exception:
                    pass

            filler = FormFiller(page, answerer, docs, log, handoff=handoff)
            try:
                filler.fill_all()
            except HumanOnly as h:
                return ApplyResult("human_only", f"Form asks whether the applicant is a human or an automated program: '{h}'", form_url=url)
            page.screenshot(path=str(shot), full_page=True)
            page.on("response", _on_response)  # only after filling: resume upload/autofill calls are not submissions
            if handoff:
                return _hand_off(page, cfg, filler, server_replies, shot, url, handoff_timeout_s, log)
            if filler.missing:
                return ApplyResult("needs_input", "Required questions without an answer in your profile",
                                   questions=filler.missing, screenshot=str(shot), form_url=url, answers=filler.filled)
            if not live:
                return ApplyResult("dry_run_ready", f"Form filled ({len(filler.filled)} fields); not submitted (dry run)",
                                   screenshot=str(shot), form_url=url, answers=filler.filled)

            # ---- live submit (the bot clicks)

            for sel in cfg["submit"]:
                b = page.locator(sel).first
                if b.count() and b.is_visible():
                    submit_clicked = True
                    b.click()
                    break
            if not submit_clicked:
                return ApplyResult("failed", "Submit button not found", screenshot=str(shot), form_url=url, answers=filler.filled)
            deadline = time.time() + 25
            outcome = None
            while time.time() < deadline:
                page.wait_for_timeout(1000)
                try:
                    body = page.inner_text("body")
                except Exception:
                    continue
                if re.search(cfg["success"], body, re.I) or re.search(cfg["success_url"], page.url, re.I):
                    outcome = "submitted"
                    break
                ch = _visible_challenge(page)
                if ch:
                    outcome = ch
                    break
            page.screenshot(path=str(shot), full_page=True)
            if outcome == "submitted":
                return ApplyResult("submitted", "Confirmation page detected", screenshot=str(shot), form_url=url, answers=filler.filled)
            if outcome in ("captcha", "verification"):
                return ApplyResult(outcome, "Needs you: a CAPTCHA challenge or emailed security code appeared. Open the form link to finish.",
                                   screenshot=str(shot), form_url=url, answers=filler.filled)
            errs = page.locator("[aria-invalid='true'], .error-message, .field-error, [class*='error']:visible").all_inner_texts()[:5]
            errs = "; ".join(e.strip()[:80] for e in errs if e.strip())
            server = "; ".join(server_replies) or "no reply from the ATS server was seen"
            # The submission may have gone through: don't retry automatically (duplicates, per-company limits).
            return ApplyResult("unconfirmed",
                               f"Submit clicked but no confirmation seen. Server: {server}." + (f" Page errors: {errs}" if errs else "")
                               + " Check your email before applying again.",
                               screenshot=str(shot), form_url=url, answers=filler.filled)
        except Exception as e:
            try:
                page.screenshot(path=str(shot), full_page=True)
            except Exception:
                pass
            if submit_clicked:
                return ApplyResult("unconfirmed", f"Error after clicking submit ({type(e).__name__}: {str(e)[:150]}). "
                                   f"Server: {'; '.join(server_replies) or 'no reply seen'}. Check your email before applying again.",
                                   screenshot=str(shot), form_url=url)
            return ApplyResult("failed", f"{type(e).__name__}: {str(e)[:200]}", screenshot=str(shot), form_url=url)
        finally:
            ctx.close()
            browser.close()
