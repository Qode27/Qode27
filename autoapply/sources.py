"""
Job discovery for auto-apply.

1. Company ATS boards (Greenhouse / Lever / Ashby public JSON APIs) listed in autoapply/companies.json.
   These are the jobs the engine can submit to directly.
2. The portal's existing aggregator (35 job boards). Jobs whose apply link points at a supported
   ATS are routed to that applier; jobs that ask for applications by email go to the email applier;
   everything else is recorded as "manual" with its link.
"""
from __future__ import annotations

import hashlib
import json
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import requests

from autoapply.config import COMPANIES_PATH
from autoapply.keywords import clean_text

UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"}
EMAIL_APPLY = re.compile(
    r"(?:send|email|e-mail|mail|forward|submit)\s+(?:us\s+)?(?:your\s+)?(?:updated\s+)?(?:cv|resume|résumé|application|profile)s?"
    r"[^.@]{0,80}?\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})",
    re.I,
)


def job_key(job: Dict[str, Any]) -> str:
    ats = job.get("ats") or {}
    basis = f"{ats.get('type')}:{ats.get('board')}:{ats.get('job_id')}" if ats.get("job_id") else (job.get("apply_url") or job.get("title", "") + job.get("company", ""))
    return hashlib.sha1(basis.encode("utf-8")).hexdigest()[:16]


def detect_ats(url: str) -> Optional[Dict[str, str]]:
    url = url or ""
    m = re.search(r"(?:job-boards|boards)(?:\.eu)?\.greenhouse\.io/(?:embed/job_app\?for=)?([\w-]+)/jobs/(\d+)", url)
    if m:
        return {"type": "greenhouse", "board": m.group(1), "job_id": m.group(2)}
    m = re.search(r"greenhouse\.io/embed/job_app\?for=([\w-]+)&token=(\d+)", url)
    if m:
        return {"type": "greenhouse", "board": m.group(1), "job_id": m.group(2)}
    m = re.search(r"jobs\.(?:eu\.)?lever\.co/([\w.-]+)/([0-9a-f-]{36})", url)
    if m:
        return {"type": "lever", "board": m.group(1), "job_id": m.group(2)}
    m = re.search(r"jobs\.ashbyhq\.com/([\w.%-]+)/([0-9a-f-]{36})", url)
    if m:
        return {"type": "ashby", "board": m.group(1), "job_id": m.group(2)}
    return None


def detect_email_apply(description: str) -> Optional[str]:
    m = EMAIL_APPLY.search(clean_text(description))
    if not m:
        return None
    email = m.group(1).rstrip(".")
    if re.search(r"noreply|no-reply|example\.com|privacy|gdpr|support@|info@remotive|unsubscribe", email, re.I):
        return None
    return email


# ------------------------------------------------------------------ ATS board fetchers
def fetch_greenhouse(board: str, company: str) -> List[Dict[str, Any]]:
    r = requests.get(f"https://boards-api.greenhouse.io/v1/boards/{board}/jobs", params={"content": "true"}, headers=UA, timeout=25)
    r.raise_for_status()
    out = []
    import html as _html
    for j in r.json().get("jobs", []):
        loc = (j.get("location") or {}).get("name", "")
        out.append({
            "title": j.get("title", ""), "company": company, "location": loc,
            "is_remote": "remote" in loc.lower(),
            "posted_at_iso": j.get("first_published") or j.get("updated_at"),
            "source_name": "Greenhouse", "apply_url": j.get("absolute_url", ""),
            "description_text": _html.unescape(j.get("content", "")),
            "tags": [d.get("name", "") for d in j.get("departments", []) or []],
            "ats": {"type": "greenhouse", "board": board, "job_id": str(j.get("id"))},
        })
    return out


def fetch_lever(board: str, company: str) -> List[Dict[str, Any]]:
    r = requests.get(f"https://api.lever.co/v0/postings/{board}", params={"mode": "json"}, headers=UA, timeout=25)
    r.raise_for_status()
    out = []
    for j in r.json():
        cats = j.get("categories") or {}
        lists = " ".join(f"{li.get('text','')}: {li.get('content','')}" for li in j.get("lists", []) or [])
        created = j.get("createdAt")
        out.append({
            "title": j.get("text", ""), "company": company,
            "location": cats.get("location", "") or ", ".join(cats.get("allLocations", []) or []),
            "is_remote": (j.get("workplaceType") == "remote") or "remote" in (cats.get("location", "") or "").lower(),
            "posted_at_iso": datetime.fromtimestamp(created / 1000, tz=timezone.utc).isoformat() if created else None,
            "source_name": "Lever", "apply_url": j.get("hostedUrl", ""),
            "description_text": (j.get("descriptionPlain", "") or "") + " " + lists + " " + (j.get("additionalPlain", "") or ""),
            "employment_type": cats.get("commitment", ""),
            "tags": [cats.get("team", ""), cats.get("department", "")],
            "ats": {"type": "lever", "board": board, "job_id": j.get("id", "")},
        })
    return out


def fetch_ashby(board: str, company: str) -> List[Dict[str, Any]]:
    r = requests.get(f"https://api.ashbyhq.com/posting-api/job-board/{board}", headers=UA, timeout=25)
    r.raise_for_status()
    out = []
    for j in r.json().get("jobs", []):
        if j.get("isListed") is False:
            continue
        locs = [j.get("location", "")] + [s.get("location", "") for s in j.get("secondaryLocations", []) or []]
        out.append({
            "title": j.get("title", ""), "company": company, "location": ", ".join(l for l in locs if l),
            "is_remote": bool(j.get("isRemote")),
            "posted_at_iso": j.get("publishedAt"),
            "source_name": "Ashby", "apply_url": j.get("jobUrl", ""),
            "description_text": j.get("descriptionPlain") or j.get("descriptionHtml", ""),
            "employment_type": j.get("employmentType", ""),
            "tags": [j.get("department", ""), j.get("team", "")],
            "ats": {"type": "ashby", "board": board, "job_id": j.get("id", "")},
        })
    return out


FETCHERS = {"greenhouse": fetch_greenhouse, "lever": fetch_lever, "ashby": fetch_ashby}


def load_companies() -> List[Dict[str, str]]:
    if COMPANIES_PATH.exists():
        return json.loads(COMPANIES_PATH.read_text(encoding="utf-8"))
    return []


def fetch_ats_boards(companies: Optional[List[Dict[str, str]]] = None, log=print) -> Tuple[List[Dict[str, Any]], Dict[str, str]]:
    companies = companies if companies is not None else load_companies()
    jobs: List[Dict[str, Any]] = []
    status: Dict[str, str] = {}
    with ThreadPoolExecutor(max_workers=12) as ex:
        futs = {ex.submit(FETCHERS[c["ats"]], c["board"], c.get("name", c["board"])): c for c in companies if c.get("ats") in FETCHERS}
        for f in as_completed(futs):
            c = futs[f]
            try:
                got = f.result()
                jobs.extend(got)
                status[c["board"]] = f"{len(got)} jobs"
            except Exception as e:
                status[c["board"]] = f"error: {type(e).__name__}"
    log(f"ATS boards: {len(jobs)} jobs from {sum(1 for v in status.values() if not v.startswith('error'))}/{len(status)} boards")
    return jobs, status


def fetch_aggregator(settings: Dict[str, Any], log=print) -> List[Dict[str, Any]]:
    """Use the portal's existing multi-board fetcher."""
    try:
        from services.job_fetcher import fetch_all_jobs
        from services.skill_engine import SkillMatcher
    except Exception as e:  # pragma: no cover
        log(f"aggregator unavailable: {e}")
        return []
    skills_db = SkillMatcher.load_skills("data/skills.json")
    jobs: List[Dict[str, Any]] = []
    for title in settings["target_titles"][:4]:
        try:
            got = fetch_all_jobs(selected_skills=[], skills_db=skills_db, job_profile=title, max_results=150) or []
            jobs.extend(got)
            log(f"aggregator '{title}': {len(got)} jobs")
        except Exception as e:
            log(f"aggregator '{title}' failed: {e}")
    for j in jobs:
        j["ats"] = detect_ats(j.get("apply_url", ""))
        if not j["ats"]:
            em = detect_email_apply(j.get("description_text", ""))
            if em:
                j["ats"] = {"type": "email", "board": "", "job_id": "", "email": em}
    return jobs


def is_fresh(job: Dict[str, Any], max_age_days: int) -> bool:
    iso = job.get("posted_at_iso")
    if not iso:
        return True
    try:
        from dateutil import parser as dp
        dt = dp.parse(iso)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return datetime.now(timezone.utc) - dt <= timedelta(days=max_age_days)
    except Exception:
        return True


def discover(settings: Dict[str, Any], log=print) -> List[Dict[str, Any]]:
    jobs, _ = fetch_ats_boards(log=log)
    if settings.get("use_aggregator_boards", True):
        jobs += fetch_aggregator(settings, log=log)
    seen, out = set(), []
    for j in jobs:
        k = job_key(j)
        j["key"] = k
        dedup = (re.sub(r"\W+", "", (j.get("title", "") + j.get("company", "")).lower()))
        if k in seen or dedup in seen:
            continue
        seen.update({k, dedup})
        if is_fresh(j, settings.get("max_job_age_days", 30)):
            out.append(j)
    log(f"discovered {len(out)} unique fresh jobs")
    return out


if __name__ == "__main__":  # python -m autoapply.sources  -> validate companies.json
    from autoapply.keywords import title_family
    jobs, status = fetch_ats_boards()
    rel: Dict[str, int] = {}
    for j in jobs:
        if title_family(j["title"]):
            rel[j["ats"]["board"]] = rel.get(j["ats"]["board"], 0) + 1
    for b, s in sorted(status.items()):
        print(f"{b:32} {s:14} devops-family: {rel.get(b, 0)}")
