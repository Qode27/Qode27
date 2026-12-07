"""
ATS-style match scoring.

Approximates what keyword-based applicant tracking systems (and recruiters skimming their
"match %" column) look at:
  * skills coverage   -- how many of the posting's hard skills appear in the resume (required
                         skills weigh 2x preferred ones)            60%
  * title alignment   -- does the resume headline / history match the job's title family  20%
  * experience        -- years asked for vs years on the resume                          10%
  * seniority fit     -- don't apply to junior roles or VP roles with a senior profile     10%

It scores the *tailored* resume text, so skills the candidate has (skill_inventory) but did not
spell out in the job's wording count once tailoring adds them.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from autoapply.keywords import (
    GENERIC, clean_text, find_skills, required_years, seniority, split_requirements, title_family,
)


@dataclass
class MatchResult:
    score: int
    matched: List[str] = field(default_factory=list)
    missing: List[str] = field(default_factory=list)       # in the job, not in the candidate's inventory
    addable: List[str] = field(default_factory=list)       # in the job + inventory, absent from resume text
    job_skills: Dict[str, str] = field(default_factory=dict)  # canonical -> wording used by the job
    required_years: int = 0
    reasons: List[str] = field(default_factory=list)
    passes_filters: bool = True
    filter_reason: str = ""

    def as_dict(self) -> Dict[str, Any]:
        return self.__dict__.copy()


def _job_text(job: Dict[str, Any]) -> str:
    return " ".join([job.get("title", ""), clean_text(job.get("description_text", "")), " ".join(job.get("tags", []) or [])])


def detect_job_type(job: Dict[str, Any]) -> str:
    blob = (job.get("title", "") + " " + job.get("employment_type", "") + " " + " ".join(job.get("tags", []) or []) + " "
            + clean_text(job.get("description_text", ""))[:1500]).lower()
    if re.search(r"\bfreelanc", blob):
        return "freelance"
    if re.search(r"\b(contract|contractor|c2c|1099|fixed[- ]term)\b", blob):
        return "contract"
    if re.search(r"\bpart[- ]time\b", blob):
        return "part-time"
    return "full-time"


def check_filters(job: Dict[str, Any], settings: Dict[str, Any]) -> Optional[str]:
    """Return a reason string if the job should be skipped, else None."""
    title = (job.get("title") or "").lower()
    if not any(k in title for k in settings["title_must_include_any"]):
        return "title not in target family"
    for bad in settings["title_exclude"]:
        if bad.strip() and re.search(r"(?<![a-z])" + re.escape(bad.strip()) + r"(?![a-z])", title):
            return f"title contains '{bad.strip()}'"
    jt = detect_job_type(job)
    if jt not in settings["job_types"]:
        return f"job type {jt}"
    loc_blob = (job.get("location", "") + " " + clean_text(job.get("description_text", ""))[:3000]).lower()
    for pat in settings["blocked_location_patterns"]:
        if re.search(pat, loc_blob, re.I):
            return f"location restriction ({pat})"
    if not location_ok(job.get("location") or "", settings["allowed_regions"]):
        return f"location '{job.get('location')}' not in allowed regions"
    return None


NEUTRAL_LOC = r"\b(remote|hybrid|on-?site|in-office|office|hq|headquarters|fully|100%|work from home|wfh|based|or|and|only|first|friendly|location|locations|multiple|flexible|time ?zones?)\b"


def location_ok(location: str, allowed: List[str]) -> bool:
    """Every place the location names must be an allowed region. Bare 'Remote' is fine;
    'Remote - US' or 'San Francisco' is not (unless allowed)."""
    loc = (location or "").lower().strip()
    if not loc:
        return True
    # "Hybrid" / "In-Office" with no place named: we can't tell where, so don't apply blind
    if re.fullmatch(r"(hybrid|in-?office|on-?site|office)[\s,/-]*", loc):
        return False
    allowed_terms = [a.lower().strip() for a in allowed if a.strip() and a.strip().lower() != "remote"]
    for chunk in re.split(r"[;,/|•·()\[\]]|\s[-–—:]\s|:\s|\s-\s?|\sor\s", loc):
        chunk = chunk.strip()
        if not chunk:
            continue
        if any(re.search(r"(?<![a-z])" + re.escape(a) + r"(?![a-z])", chunk) for a in allowed_terms):
            continue
        leftover = re.sub(NEUTRAL_LOC, " ", chunk)
        leftover = re.sub(r"[^a-z]+", " ", leftover).strip()
        if leftover:
            return False
    return True


def score_job(job: Dict[str, Any], profile: Dict[str, Any], resume_text: str, settings: Optional[Dict[str, Any]] = None) -> MatchResult:
    required_txt, preferred_txt = split_requirements(job.get("description_text", ""))
    job_req = find_skills(job.get("title", "") + " " + required_txt + " " + " ".join(job.get("tags", []) or []))
    job_pref = {k: v for k, v in find_skills(preferred_txt).items() if k not in job_req}
    job_all = {**job_req, **job_pref}

    resume_skills = find_skills(resume_text)
    inventory = set(profile.get("skill_inventory", []))

    matched, missing, addable = [], [], []
    got = total = 0.0
    for skill in job_all:
        weight = 2.0 if skill in job_req else 1.0
        if skill in GENERIC:
            weight *= 0.5
        total += weight
        if skill in resume_skills:
            matched.append(skill)
            got += weight
        elif skill in inventory:
            addable.append(skill)
            got += weight          # tailoring will surface it in the job's wording
        else:
            missing.append(skill)
    skills_score = (got / total) if total else 0.0
    # A real DevOps posting names many tools; 2-3 incidental mentions shouldn't produce a high match
    skills_score *= min(1.0, len(job_all) / 6)

    # Title alignment
    jfam = title_family(job.get("title", ""))
    cand_titles = profile.get("headline", "") + " " + " ".join(b.get("heading", "") for b in profile.get("experience", []))
    cfam = title_family(cand_titles) | {"devops"}
    title_score = 1.0 if jfam & cfam else (0.6 if jfam else 0.3)

    # Years
    yrs_req = required_years(job.get("description_text", ""))
    yrs = int(profile.get("years_experience") or 0)
    if not yrs_req:
        years_score = 1.0
    elif yrs >= yrs_req:
        years_score = 1.0
    else:
        years_score = max(0.0, 1 - (yrs_req - yrs) / 5)

    # Seniority
    level = seniority(job.get("title", ""))
    seniority_score = {"junior": 0.3, "mid": 0.8, "senior": 1.0, "lead": 1.0, "staff": 0.7}[level]

    score = round(100 * (0.6 * skills_score + 0.2 * title_score + 0.1 * years_score + 0.1 * seniority_score))

    reasons = [
        f"skills {int(skills_score*100)}% ({len(matched)+len(addable)}/{len(job_all)})",
        f"title {'match' if title_score == 1 else 'partial' if title_score > 0.5 else 'weak'}",
        f"years {yrs}/{yrs_req or '-'}",
        f"level {level}",
    ]
    res = MatchResult(
        score=score, matched=sorted(matched), missing=sorted(missing), addable=sorted(addable),
        job_skills=job_all, required_years=yrs_req, reasons=reasons,
    )
    if settings:
        why = check_filters(job, settings)
        if why:
            res.passes_filters, res.filter_reason = False, why
    return res
