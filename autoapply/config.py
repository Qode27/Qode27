"""
Paths and user-editable settings for the auto-apply engine.

Everything personal (profile, answers, generated resumes, application log) lives under
data/autoapply/ which is git-ignored.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Dict

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data" / "autoapply"
OUTPUT_DIR = DATA_DIR / "generated"
SCREENSHOT_DIR = DATA_DIR / "screenshots"
PROFILE_PATH = DATA_DIR / "profile.json"
SETTINGS_PATH = DATA_DIR / "settings.json"
DB_PATH = DATA_DIR / "applications.db"
COMPANIES_PATH = ROOT / "autoapply" / "companies.json"

for _d in (DATA_DIR, OUTPUT_DIR, SCREENSHOT_DIR):
    _d.mkdir(parents=True, exist_ok=True)


DEFAULT_SETTINGS: Dict[str, Any] = {
    # Job titles to search for. The first one is also used as the free-text query on job boards.
    "target_titles": [
        "Senior DevOps Engineer",
        "DevOps Engineer",
        "Platform Engineer",
        "Site Reliability Engineer",
        "Cloud Engineer",
        "DevOps Architect",
        "Release Engineer",
        "Build and Release Engineer",
        "Azure DevOps Engineer",
        "Infrastructure Engineer",
    ],
    # A job title must contain at least one of these words/phrases to be considered at all.
    "title_must_include_any": [
        "devops", "dev ops", "devsecops", "sre", "site reliability", "reliability engineer", "production engineer",
        "platform engineer", "platform engineering", "platform architect", "platform operations", "cloud platform",
        "cloud engineer", "cloud architect", "cloud infrastructure", "cloud operations", "cloud devops",
        "infrastructure engineer", "infrastructure architect", "infrastructure automation", "systems engineer",
        "release engineer", "release manager", "build engineer", "build and release", "build & release",
        "ci/cd", "kubernetes", "azure engineer", "azure architect", "automation engineer",
    ],
    # Skip titles containing any of these.
    "title_exclude": [
        "intern", "internship", "junior", "graduate", "trainee", "sales", "account executive",
        "recruiter", "marketing", "director", "engineering manager", "manager,", "vp ", "vice president", "head of", "manager, sales",
        "data scientist", "designer", "android", "ios", "product manager", "program manager", "hardware",
        "counsel", "attorney", "analyst",
    ],
    # Job types you want: full-time, contract, freelance, part-time
    "job_types": ["full-time", "contract", "freelance"],
    # Location handling. A job passes if its location/description is remote-worldwide or matches
    # one of the allowed regions, and does not match any blocked pattern.
    "allowed_regions": [
        "anywhere", "worldwide", "global", "remote", "india", "hyderabad", "bangalore", "bengaluru",
        "apac", "asia", "pune", "chennai", "mumbai", "gurgaon", "gurugram", "noida", "delhi", "new delhi",
        "kolkata", "ahmedabad", "jaipur", "kochi", "trivandrum", "coimbatore", "indore", "chandigarh", "mohali",
        "telangana", "karnataka", "maharashtra", "tamil nadu", "haryana", "uttar pradesh", "kerala", "west bengal", "gujarat",
        "in", "ind",
    ],
    "blocked_location_patterns": [
        r"\bus only\b", r"\busa only\b", r"must (?:be )?(?:located|based|reside) in the (?:us|u\.s\.|united states)",
        r"\bus citizens? only\b", r"security clearance", r"\bclearance required\b",
        r"must be (?:located|based) in (?:canada|the uk|europe|germany|australia)",
        r"\bus[- ]based (?:only|candidates only)\b",
    ],
    "min_ats_score": 70,          # jobs scoring below this are skipped
    "max_applications_per_run": 15,
    "max_applications_per_day": 30,
    "max_job_age_days": 21,
    "live_submit": False,         # False = fill forms + screenshot only (dry run). True = actually submit.
    # Live mode, hand-off (default): the bot fills the form in a visible window and YOU click Submit and
    # enter any email code / CAPTCHA. Channels listed here are submitted by the bot itself instead.
    "auto_submit_channels": [],
    "handoff_timeout_min": 10,    # how long a hand-off window waits for you before moving on
    "headless": True,
    "enabled_channels": ["greenhouse", "lever", "ashby", "email"],
    # Also search the portal's 35 job boards. Off by default: several RSS feeds time out (20-40s each)
    # and few of those postings link to a form the engine can fill; they mostly become "Apply via link".
    "use_aggregator_boards": False,
}


def load_settings() -> Dict[str, Any]:
    settings = dict(DEFAULT_SETTINGS)
    if SETTINGS_PATH.exists():
        try:
            settings.update(json.loads(SETTINGS_PATH.read_text(encoding="utf-8")))
        except Exception:
            pass
    # Environment override for scheduled runs
    if os.getenv("AUTOAPPLY_LIVE", "").lower() in {"1", "true", "yes"}:
        settings["live_submit"] = True
    return settings


def save_settings(settings: Dict[str, Any]) -> None:
    SETTINGS_PATH.write_text(json.dumps(settings, indent=2), encoding="utf-8")
