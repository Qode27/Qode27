"""
Auto-apply pipeline:  discover -> filter -> ATS score -> tailor documents -> apply -> log.

    python -m autoapply.runner                 # dry run: fill forms, don't submit
    python -m autoapply.runner --live          # actually submit (or set live_submit in settings)
    python -m autoapply.runner --limit 5       # cap this run
    python -m autoapply.runner --resume path/to/resume.pdf   # (re)build the profile first

Statuses written to the tracker:
    skipped       filtered out (title, location, job type) or below the ATS score threshold
    manual        relevant, but the posting is on a site the engine can't submit to; link kept
    needs_input   a required question has no answer in your profile (see "Questions to answer")
    human_only    the form asks if the applicant is a human or a bot -> apply yourself
    captcha / verification   a visible CAPTCHA or emailed code appeared -> finish it yourself
    dry_run_ready form filled, screenshot saved, not submitted
    submitted     confirmation page seen (or email sent)
    unconfirmed   submit was clicked but no confirmation seen; never retried automatically (check email)
    failed        anything else; detail says why
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
os.chdir(ROOT)

try:
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env")
except Exception:
    pass

from autoapply import tracker
from autoapply.ats import score_job
from autoapply.config import load_settings
from autoapply.profile import build_profile_from_file, load_profile, resume_plain_text, save_profile
from autoapply.sources import discover
from autoapply.tailor import build_documents


def run(live: Optional[bool] = None, limit: Optional[int] = None, log: Callable[[str], None] = print,
        jobs: Optional[List[Dict[str, Any]]] = None, retry_statuses: tuple = ("needs_input", "dry_run_ready", "failed")) -> Dict[str, Any]:
    settings = load_settings()
    live = settings["live_submit"] if live is None else live
    limit = limit or settings["max_applications_per_run"]
    profile = load_profile()
    if not profile:
        raise SystemExit("No profile yet. Run with --resume path/to/resume.pdf or upload it in the Auto Apply tab.")
    base_text = resume_plain_text(profile)

    auto = set(settings.get("auto_submit_channels", []))
    log("Mode: " + ("DRY RUN (forms filled, nothing submitted)" if not live else
        "LIVE, HAND-OFF (forms filled in a browser window; you review and click Submit)" if not auto else
        f"LIVE (bot submits on: {', '.join(sorted(auto))}; hand-off for the rest)"))
    jobs = jobs if jobs is not None else discover(settings, log=log)

    # Score everything first, then apply best-first
    scored = []
    for job in jobs:
        prev = tracker.get(job["key"])
        if prev:
            st = prev["status"]
            # done, or handed to the user: never touch again
            if st in {"submitted", "unconfirmed", "human_only", "manual", "skipped", "captcha", "verification"}:
                continue
            # already dry-run: only revisit when submitting for real
            if st == "dry_run_ready" and not live:
                continue
            if st not in retry_statuses:
                continue
        m = score_job(job, profile, base_text, settings)
        if not m.passes_filters:
            continue  # not logged: keeps the tracker focused on relevant jobs
        if m.score < settings["min_ats_score"]:
            tracker.upsert(job, score=m.score, matched=m.matched, missing=m.missing, status="skipped",
                           detail=f"ATS score {m.score} < {settings['min_ats_score']}  ({'; '.join(m.reasons)})")
            continue
        scored.append((m.score, job, m))
    scored.sort(key=lambda x: -x[0])
    log(f"{len(scored)} relevant jobs at or above score {settings['min_ats_score']}")

    from autoapply.appliers import apply_by_email, apply_in_browser

    results = {"submitted": 0, "unconfirmed": 0, "dry_run_ready": 0, "needs_input": 0, "manual": 0, "other": 0}
    attempts = 0
    for score, job, m in scored:
        channel = (job.get("ats") or {}).get("type")
        if channel not in settings["enabled_channels"]:
            tracker.upsert(job, score=score, matched=m.matched, missing=m.missing, status="manual",
                           detail="Posting is not on a supported ATS - apply via the link")
            results["manual"] += 1
            continue
        if attempts >= limit:
            continue
        if live and tracker.submitted_today() >= settings["max_applications_per_day"]:
            log("Daily submission cap reached; stopping.")
            break
        attempts += 1
        log(f"[{score}] {job['title']} @ {job['company']} via {channel}")
        docs = build_documents(profile, job, m, job["key"])
        if channel == "email":
            res = apply_by_email(job, profile, docs, live, log=log)
        else:
            res = apply_in_browser(job, profile, docs, live, headless=settings.get("headless", True), log=log,
                                   handoff=live and channel not in auto,
                                   handoff_timeout_s=int(settings.get("handoff_timeout_min", 10)) * 60)
        log(f"    -> {res.status}: {res.detail}" + (f" | {len(res.questions)} question(s)" if res.questions else ""))
        fields = dict(score=score, matched=m.matched, missing=m.missing, status=res.status, detail=res.detail,
                      questions=res.questions, answers=res.answers, form_url=res.form_url, screenshot=res.screenshot,
                      resume_pdf=docs["resume_pdf"], cover_letter_pdf=docs["cover_letter_pdf"])
        if res.status == "submitted":
            fields["submitted_at"] = tracker.now()
        tracker.upsert(job, **fields)
        # Save unanswered questions so they're filled automatically next time (also after a hand-off,
        # where you typed the answer in the window yourself). "Are you human" questions stay yours.
        qs = [q for q in (res.questions or []) if "asks if you're a human" not in q]
        if qs and res.status in ("needs_input", "submitted", "unconfirmed", "manual"):
            tracker.add_pending_questions(qs, f"{job['title']} @ {job['company']}")
        results[res.status if res.status in results else "other"] += 1
    log(f"Done: {results}")
    return results


def main() -> None:
    ap = argparse.ArgumentParser(description="Auto-apply to relevant jobs")
    ap.add_argument("--live", action="store_true", help="actually submit applications")
    ap.add_argument("--limit", type=int, default=None, help="max applications to attempt this run")
    ap.add_argument("--resume", help="build/replace the profile from this resume file first")
    args = ap.parse_args()
    if args.resume:
        prof = build_profile_from_file(args.resume)
        old = load_profile()
        if old:  # keep answers the user already filled in
            prof["answers"].update({k: v for k, v in old.get("answers", {}).items() if v})
            prof["custom_answers"] = old.get("custom_answers", {})
            prof["skill_inventory"] = sorted(set(prof["skill_inventory"]) | set(old.get("skill_inventory", [])))
        save_profile(prof)
        print(f"Profile saved for {prof['name']}")
    run(live=True if args.live else None, limit=args.limit)


if __name__ == "__main__":
    main()
