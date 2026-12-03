"""
Auto Apply tab: profile, settings, run the pipeline, review applications, answer pending questions.
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import streamlit as st

from autoapply import tracker
from autoapply.config import ROOT, load_settings, save_settings
from autoapply.keywords import TAXONOMY
from autoapply.profile import extract_text, load_profile, parse_resume, save_profile
from pages.ui_kit import render_hero

STATUS_LABELS = {
    "submitted": "Submitted",
    "dry_run_ready": "Filled (dry run)",
    "needs_input": "Needs your answers",
    "human_only": "Apply yourself (form asks if you're a bot)",
    "captcha": "Finish yourself (CAPTCHA)",
    "verification": "Finish yourself (email code)",
    "manual": "Apply via link",
    "unconfirmed": "Sent? Check email (no confirmation)",
    "failed": "Failed",
    "skipped": "Skipped (low score)",
}

ANSWER_HELP = {
    "linkedin": "Many forms require it. Full URL.",
    "authorized_countries": "Countries where you can work WITHOUT visa sponsorship, comma separated. Drives every work-authorization and sponsorship answer.",
    "notice_period": "e.g. 60 days. Required by most forms.",
    "salary_expectation": "e.g. INR 45 LPA or USD 70,000. Required by many forms.",
    "earliest_start_date": "e.g. Within 60 days of offer",
    "freelance_hourly_rate": "Used for contract/freelance forms asking for a rate.",
}


def _profile_tab() -> None:
    profile = load_profile()
    up = st.file_uploader("Upload your resume (PDF or DOCX)", type=["pdf", "docx"])
    if up is not None and st.button("Build profile from this resume", type="primary"):
        prof = parse_resume(extract_text(up.getvalue(), up.name))
        if profile:  # keep what the user already answered
            prof["answers"].update({k: v for k, v in profile.get("answers", {}).items() if v})
            prof["custom_answers"] = profile.get("custom_answers", {})
            prof["skill_inventory"] = sorted(set(prof["skill_inventory"]) | set(profile.get("skill_inventory", [])))
        save_profile(prof)
        st.success(f"Profile built for {prof['name']}.")
        st.rerun()
    if not profile:
        st.info("Upload your resume to start.")
        return

    st.markdown(f"**{profile['name']}** · {profile['headline']} · {profile['years_experience']} years")
    blanks = [k for k in ("linkedin", "notice_period", "salary_expectation") if not profile["answers"].get(k)]
    if blanks:
        st.warning("Fill these in. Most forms require them, and jobs that ask will stop at 'Needs your answers': " + ", ".join(blanks))

    with st.form("answers"):
        st.markdown("##### Standard answers used on application forms")
        ans = dict(profile["answers"])
        cols = st.columns(2)
        for i, (k, v) in enumerate(ans.items()):
            with cols[i % 2]:
                ans[k] = st.text_input(k.replace("_", " ").title(), value=v, help=ANSWER_HELP.get(k), key=f"ans_{k}")
        st.markdown("##### Skill inventory")
        st.caption("Skills you genuinely have. Tailoring will only ever surface skills from this list.")
        inv = st.multiselect("Skills", options=sorted(TAXONOMY.keys()), default=[s for s in profile.get("skill_inventory", []) if s in TAXONOMY])
        if st.form_submit_button("Save profile", type="primary"):
            profile["answers"] = ans
            profile["skill_inventory"] = inv
            profile["links"]["linkedin"] = ans.get("linkedin", "")
            save_profile(profile)
            st.success("Saved.")

    with st.expander("Custom answers learned from forms"):
        ca = profile.get("custom_answers", {})
        if not ca:
            st.caption("None yet. Answer questions in the 'Questions to answer' tab.")
        for q, a in list(ca.items()):
            c1, c2 = st.columns([5, 1])
            c1.markdown(f"**{q}** → {a}")
            if c2.button("Remove", key=f"rm_{q}"):
                ca.pop(q)
                save_profile(profile)
                st.rerun()

    with st.expander("Parsed resume (read-only)"):
        st.json({k: profile[k] for k in ("summary", "skills", "experience", "projects", "education", "certifications")})


def _settings_tab() -> None:
    s = load_settings()
    with st.form("settings"):
        s["target_titles"] = [t.strip() for t in st.text_area("Target job titles (one per line)", "\n".join(s["target_titles"])).splitlines() if t.strip()]
        c1, c2, c3 = st.columns(3)
        s["min_ats_score"] = c1.slider("Minimum ATS match score", 40, 95, int(s["min_ats_score"]))
        s["max_applications_per_run"] = c2.number_input("Max applications per run", 1, 200, int(s["max_applications_per_run"]))
        s["max_applications_per_day"] = c3.number_input("Max submissions per day", 1, 200, int(s["max_applications_per_day"]))
        s["job_types"] = st.multiselect("Job types", ["full-time", "contract", "freelance", "part-time"], default=s["job_types"])
        s["allowed_regions"] = [t.strip() for t in st.text_input("Allowed locations (comma separated)", ", ".join(s["allowed_regions"])).split(",") if t.strip()]
        s["title_exclude"] = [t for t in st.text_input("Skip titles containing (comma separated)", ", ".join(x.strip() for x in s["title_exclude"])).split(",") if t.strip()]
        s["max_job_age_days"] = st.number_input("Ignore jobs older than (days)", 1, 90, int(s["max_job_age_days"]))
        s["use_aggregator_boards"] = st.checkbox("Also search the portal's 35 job boards", s["use_aggregator_boards"])
        s["headless"] = st.checkbox("Run browser hidden (uncheck to watch it fill forms)", s["headless"])
        s["live_submit"] = st.toggle("LIVE MODE: actually submit applications", s["live_submit"],
                                     help="Off = dry run: forms are filled and screenshotted but never submitted.")
        st.caption("In live mode each form opens filled in a browser window. You review it and click Submit yourself, "
                   "and type any email code or CAPTCHA. The window closes after the confirmation page; close it to skip a job.")
        c4, c5 = st.columns(2)
        s["auto_submit_channels"] = c4.multiselect(
            "Let the bot click Submit itself on", ["lever", "greenhouse", "ashby"], default=s.get("auto_submit_channels", []),
            help="Not recommended: Greenhouse asks for an emailed code and Ashby may silently drop automated submissions.")
        s["handoff_timeout_min"] = c5.number_input("Minutes to wait for you per form", 1, 60, int(s.get("handoff_timeout_min", 10)))
        if st.form_submit_button("Save settings", type="primary"):
            s["title_exclude"] = [t.strip().lower() for t in s["title_exclude"]]
            save_settings(s)
            st.success("Saved.")
    st.caption("Company boards searched directly (Greenhouse / Lever / Ashby) are listed in autoapply/companies.json. Add more there.")


def _run_tab() -> None:
    s = load_settings()
    stats = tracker.stats()
    cols = st.columns(5)
    for col, key in zip(cols, ["submitted", "dry_run_ready", "needs_input", "manual", "failed"]):
        col.metric(STATUS_LABELS[key], stats.get(key, 0))
    st.caption(f"Submitted today: {tracker.submitted_today()} / {s['max_applications_per_day']}")
    mode = ("LIVE, hand-off: each form opens filled in a browser window and you click Submit" if s["live_submit"]
            else "Dry run: forms filled, nothing submitted")
    st.markdown(f"**Mode:** {mode}")
    limit = st.number_input("Applications to attempt this run", 1, 200, int(s["max_applications_per_run"]))
    if st.button("Run auto-apply now", type="primary"):
        cmd = [sys.executable, "-u", "-m", "autoapply.runner", "--limit", str(int(limit))]
        if s["live_submit"]:
            cmd.append("--live")
        box = st.empty()
        lines = []
        with st.spinner("Searching, scoring and applying… this can take several minutes"):
            proc = subprocess.Popen(cmd, cwd=str(ROOT), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                                    encoding="utf-8", errors="replace")
            for line in proc.stdout:
                if " | DEBUG | " in line or " | INFO | " in line:
                    continue  # portal logger noise
                lines.append(line.rstrip())
                box.code("\n".join(lines[-40:]))
            proc.wait()
        st.success("Run finished.") if proc.returncode == 0 else st.error(f"Runner exited with code {proc.returncode}")

    with st.expander("Run automatically every day (Windows Task Scheduler)"):
        bat = ROOT / "run_autoapply.bat"
        st.code(f'schtasks /Create /SC DAILY /ST 09:00 /TN "AutoApply" /TR "\\"{bat}\\"" /F', language="powershell")
        st.caption("The scheduled run uses your saved settings, including Live mode. Output goes to data/autoapply/runner.log. "
                   "In live mode it opens a filled form window for each job and waits for you, so schedule it for a time you're at the computer.")


def _applications_tab() -> None:
    rows = tracker.all_rows()
    if not rows:
        st.info("No applications yet. Run auto-apply first.")
        return
    statuses = sorted({r["status"] for r in rows})
    pick = st.multiselect("Status", statuses, default=[x for x in statuses if x != "skipped"], format_func=lambda x: STATUS_LABELS.get(x, x))
    for r in [r for r in rows if r["status"] in pick][:300]:
        label = f"[{r['score']}] {r['title']} · {r['company']} · {STATUS_LABELS.get(r['status'], r['status'])}"
        with st.expander(label):
            st.markdown(f"**Where:** {r['location'] or '-'} · **Source:** {r['source']} · **ATS:** {r['ats']}")
            st.markdown(f"**Detail:** {r['detail'] or ''}")
            link = r.get("form_url") or r.get("apply_url")
            if link:
                st.markdown(f"[Open application]({link})")
            m = json.loads(r["matched"] or "[]")
            miss = json.loads(r["missing"] or "[]")
            if m or miss:
                st.markdown(f"**Matched skills:** {', '.join(m) or '-'}  \n**Missing (not claimed):** {', '.join(miss) or '-'}")
            qs = json.loads(r["questions"] or "[]")
            if qs:
                st.markdown("**Unanswered questions:**\n" + "\n".join(f"- {q}" for q in qs))
            ans = json.loads(r["answers"] or "{}")
            if ans:
                st.markdown("**Answers given:**")
                st.json(ans, expanded=False)
            c1, c2, c3 = st.columns(3)
            for col, key, name in ((c1, "resume_pdf", "Tailored resume"), (c2, "cover_letter_pdf", "Cover letter")):
                p = r.get(key)
                if p and Path(p).exists():
                    col.download_button(name, Path(p).read_bytes(), file_name=Path(p).name, key=f"{key}_{r['key']}")
            if r.get("screenshot") and Path(r["screenshot"]).exists():
                c3.download_button("Form screenshot", Path(r["screenshot"]).read_bytes(), file_name=Path(r["screenshot"]).name, key=f"shot_{r['key']}")


def _questions_tab() -> None:
    qs = tracker.pending_questions()
    if not qs:
        st.success("No pending questions.")
        return
    st.caption("Required questions the engine couldn't answer from your profile. Answer once; every future form asking the same thing reuses it, and the blocked jobs are retried on the next run.")
    profile = load_profile() or {}
    for q in qs:
        raw = q["question"]
        label = raw.split("  [")[0].split("  (answer")[0].strip().rstrip("*")
        with st.form(f"q_{raw}"):
            st.markdown(f"**{label}**  \n<small>asked by {q['job_count']} job(s), e.g. {q['example_job']}</small>", unsafe_allow_html=True)
            if "[options:" in raw:
                st.caption("Options: " + raw.split("[options:")[1].rstrip("]"))
            val = st.text_input("Your answer", key=f"qa_{raw}")
            c1, c2 = st.columns([1, 1])
            save = c1.form_submit_button("Save answer", type="primary")
            dismiss = c2.form_submit_button("Dismiss")
            if save and val.strip():
                profile.setdefault("custom_answers", {})[label] = val.strip()
                save_profile(profile)
                tracker.clear_question(raw)
                st.rerun()
            if dismiss:
                tracker.clear_question(raw)
                st.rerun()


def render() -> None:
    render_hero(
        kicker="Auto Apply",
        title="Apply to matching DevOps roles automatically.",
        subtitle="Finds jobs on company career boards, scores your resume the way an ATS would, tailors it per job without inventing anything, and submits.",
    )
    tabs = st.tabs(["Run", "Applications", "Questions to answer", "Profile", "Settings"])
    with tabs[0]:
        _run_tab()
    with tabs[1]:
        _applications_tab()
    with tabs[2]:
        _questions_tab()
    with tabs[3]:
        _profile_tab()
    with tabs[4]:
        _settings_tab()
