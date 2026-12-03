"""
Candidate profile: structured resume content + standard application answers.

Built once from the resume PDF/DOCX, saved to data/autoapply/profile.json, and editable in the
Auto Apply tab. The tailoring step only ever re-orders / re-phrases content from this profile;
it never invents experience. `skill_inventory` is the list of skills the candidate genuinely has --
add to it only skills you can defend in an interview.
"""
from __future__ import annotations

import json
import re
from io import BytesIO
from pathlib import Path
from typing import Any, Dict, List, Optional

from autoapply.config import PROFILE_PATH
from autoapply.keywords import find_skills

SECTION_HEADERS = {
    "summary": r"^(professional summary|summary|profile|career summary|objective|about me)$",
    "skills": r"^(skills|technical skills|core skills|key skills|core competencies|skills & tools)$",
    "experience": r"^(experience|professional experience|work experience|employment history|work history)$",
    "projects": r"^(projects|independent projects.*|personal projects|key projects|side projects)$",
    "education": r"^(education.*|academic background)$",
    "certifications": r"^(certifications|certificates|licenses.*)$",
}
MONTH = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?"
DATE_RANGE = re.compile(rf"({MONTH}\s+\d{{4}}|\d{{4}})\s*[–—-]\s*({MONTH}\s+\d{{4}}|\d{{4}}|present|current|now)", re.I)
BULLET = re.compile(r"^\s*[•▪●◦\-\*–]\s+")


# ---------------------------------------------------------------- text extraction
def extract_text(file_bytes: bytes, filename: str) -> str:
    name = filename.lower()
    if name.endswith(".pdf"):
        try:
            from pypdf import PdfReader
        except ImportError:  # pragma: no cover
            from PyPDF2 import PdfReader
        reader = PdfReader(BytesIO(file_bytes))
        return "\n".join((p.extract_text() or "") for p in reader.pages)
    if name.endswith(".docx"):
        import docx
        d = docx.Document(BytesIO(file_bytes))
        return "\n".join(p.text for p in d.paragraphs)
    return file_bytes.decode("utf-8", errors="ignore")


# ---------------------------------------------------------------- parsing
def _section_of(line: str) -> Optional[str]:
    s = line.strip().rstrip(":").lower()
    for key, pat in SECTION_HEADERS.items():
        if re.match(pat, s):
            return key
    return None


def _join_wrapped(raw_lines: List[str]) -> List[str]:
    """Join lines that a PDF wrapped mid-sentence back together."""
    out: List[str] = []
    prev_wrapped = False
    for raw in raw_lines:
        line = raw.strip()
        if not line:
            prev_wrapped = False
            continue
        is_new = bool(BULLET.match(line)) or _section_of(line) is not None
        if out and not is_new and (prev_wrapped or line[:1].islower()):
            out[-1] = out[-1].rstrip() + " " + line
        else:
            out.append(line)
        prev_wrapped = raw.endswith(" ") or raw.endswith("-")
    return out


def parse_resume(text: str) -> Dict[str, Any]:
    lines = _join_wrapped(text.splitlines())
    sections: Dict[str, List[str]] = {"header": []}
    current = "header"
    for line in lines:
        sec = _section_of(line)
        if sec:
            current = sec
            sections.setdefault(sec, [])
            continue
        sections.setdefault(current, []).append(line)

    header = sections.get("header", [])
    header_blob = " · ".join(header)
    email = (re.findall(r"[\w.+-]+@[\w-]+\.[\w.]+", header_blob) or [""])[0]
    phone = (re.findall(r"\+?\d[\d\s()-]{8,}\d", header_blob) or [""])[0].strip()
    github = (re.findall(r"(?:https?://)?github\.com/[\w-]+", header_blob) or [""])[0]
    linkedin = (re.findall(r"(?:https?://)?(?:www\.)?linkedin\.com/in/[\w-]+", header_blob) or [""])[0]
    name = header[0].title() if header else ""
    headline = header[1] if len(header) > 1 else ""
    headline = re.sub(r"\s*[·|•]\s*", " | ", headline).strip(" |")
    location = ""
    for h in header[1:]:
        for part in re.split(r"\s*[·|•]\s*", h):
            if "@" not in part and not re.search(r"\d{5,}", part.replace(" ", "")) and "," in part:
                location = re.sub(r"\(.*?\)", "", part).strip()
                break
        if location:
            break

    summary = " ".join(sections.get("summary", []))
    years = re.search(r"(\d{1,2})\+?\s*years", summary, re.I)

    skills = []
    for line in sections.get("skills", []):
        if ":" in line:
            cat, items = line.split(":", 1)
            skills.append({"category": cat.strip(), "items": [i.strip() for i in re.split(r",(?![^()]*\))", items) if i.strip()]})
        elif skills:
            skills[-1]["items"] += [i.strip() for i in line.split(",") if i.strip()]

    experience = _parse_blocks(sections.get("experience", []))
    project_lines = list(sections.get("projects", []))
    projects_intro = ""
    if project_lines and "|" not in project_lines[0] and not BULLET.match(project_lines[0]) and len(project_lines[0]) > 80:
        projects_intro = project_lines.pop(0)
    projects = _parse_blocks(project_lines)

    edu_lines = sections.get("education", []) + sections.get("certifications", [])
    education, certs = [], []
    for line in edu_lines:
        parts = [p.strip() for p in re.split(r"\s+·\s+", line) if p.strip()]
        for p in parts:
            if re.search(r"certif|certified|aws|az-\d|cka|ckad|associate|foundations", p, re.I) and not re.search(r"b\.?tech|m\.?tech|bachelor|master|university|institute", p, re.I):
                certs.append(p)
            else:
                education.append(p)

    first, *rest = (name.split() or [""])
    profile: Dict[str, Any] = {
        "name": name,
        "headline": headline,
        "email": email,
        "phone": phone,
        "location": location,
        "links": {"github": _url(github), "linkedin": _url(linkedin), "portfolio": ""},
        "years_experience": int(years.group(1)) if years else 0,
        "summary": summary,
        "skills": skills,
        "experience": experience,
        "projects_intro": projects_intro,
        "projects": projects,
        "education": education,
        "certifications": certs,
        "skill_inventory": sorted(find_skills(text).keys()),
        "answers": default_answers(first, " ".join(rest), name, email, phone, location, github, linkedin, experience, years),
        "custom_answers": {},
    }
    return profile


def _url(u: str) -> str:
    if u and not u.startswith("http"):
        return "https://" + u
    return u


def _parse_blocks(lines: List[str]) -> List[Dict[str, Any]]:
    """Group a section into blocks: a heading line (role / client / project) followed by bullets."""
    blocks: List[Dict[str, Any]] = []
    for line in lines:
        if BULLET.match(line):
            if not blocks:
                blocks.append({"heading": "", "meta": [], "bullets": []})
            blocks[-1]["bullets"].append(BULLET.sub("", line).strip())
            continue
        # A non-bullet line: either a new heading, or meta (location / tech line) under the current heading
        if blocks and not blocks[-1]["bullets"] and len(line) < 60 and not DATE_RANGE.search(line) and "·" not in line and "|" not in line:
            blocks[-1]["meta"].append(line)
        elif blocks and not blocks[-1]["bullets"] and not blocks[-1]["heading"]:
            blocks[-1]["heading"] = line
        else:
            if blocks and not blocks[-1]["bullets"] and blocks[-1]["heading"] and len(line) > 90 and not DATE_RANGE.search(line):
                blocks[-1]["meta"].append(line)  # descriptive intro line under a heading
                continue
            blocks.append({"heading": line, "meta": [], "bullets": []})
    for b in blocks:
        m = DATE_RANGE.search(b["heading"])
        b["dates"] = m.group(0) if m else ""
        b["kind"] = "role" if re.search(r"\s[–—-]\s", b["heading"].replace(b["dates"], "")) and b["dates"] and "·" not in b["heading"] else "sub"
    return [b for b in blocks if b["heading"] or b["bullets"]]


def default_answers(first, last, name, email, phone, location, github, linkedin, experience, years) -> Dict[str, str]:
    current_company, current_title = "", ""
    for b in experience:
        if b.get("kind") == "role":
            head = b["heading"].replace(b.get("dates", ""), "").strip()
            parts = re.split(r"\s+[–—-]\s+", head, maxsplit=1)
            current_company = parts[0].strip()
            current_title = parts[1].strip() if len(parts) > 1 else ""
            break
    city, _, country = location.partition(",")
    return {
        "first_name": first, "last_name": last, "full_name": name, "preferred_name": first,
        "email": email, "phone": phone,
        "location": location, "city": city.strip(), "country": country.strip(),
        "linkedin": _url(linkedin), "github": _url(github), "portfolio": _url(github), "website": _url(github),
        "current_company": current_company, "current_title": current_title,
        "years_experience": str(int(years.group(1))) if years else "",
        "willing_to_relocate": "Yes",
        "open_to_remote": "Yes",
        # Countries you can legally work in without visa sponsorship (comma separated)
        "authorized_countries": country.strip() or "",
        "citizenship": "",              # passport country -- asked by some forms
        "current_ctc": "",              # e.g. "INR 30 LPA" -- most Indian employers require it
        "notice_period": "",            # e.g. "60 days" -- REQUIRED for many forms, fill this in
        "salary_expectation": "",       # e.g. "INR 45 LPA / USD 60,000" -- fill this in
        "earliest_start_date": "",      # e.g. "Within 60 days"
        "highest_education": "Bachelor's Degree",
        "how_did_you_hear": "Company careers page",
        "gender": "Decline to self-identify",
        "race_ethnicity": "Decline to self-identify",
        "veteran_status": "I don't wish to answer",
        "disability_status": "I don't wish to answer",
        "pronouns": "",
        "freelance_hourly_rate": "",    # e.g. "USD 45/hour" -- used for contract/freelance roles
    }


# ---------------------------------------------------------------- persistence
def load_profile() -> Optional[Dict[str, Any]]:
    if PROFILE_PATH.exists():
        prof = json.loads(PROFILE_PATH.read_text(encoding="utf-8"))
        # add answer keys introduced after the profile was saved
        for k, v in default_answers("", "", "", "", "", "", "", "", [], None).items():
            prof.setdefault("answers", {}).setdefault(k, v if k not in {"country", "city", "location"} else "")
        prof.setdefault("custom_answers", {})
        return prof
    return None


def save_profile(profile: Dict[str, Any]) -> None:
    PROFILE_PATH.write_text(json.dumps(profile, indent=2, ensure_ascii=False), encoding="utf-8")


def build_profile_from_file(path: str | Path) -> Dict[str, Any]:
    p = Path(path)
    return parse_resume(extract_text(p.read_bytes(), p.name))


def resume_plain_text(profile: Dict[str, Any]) -> str:
    """The profile flattened to text -- what an ATS parser would 'see'."""
    parts = [profile.get("name", ""), profile.get("headline", ""), profile.get("summary", "")]
    for s in profile.get("skills", []):
        parts.append(f"{s['category']}: {', '.join(s['items'])}")
    for b in profile.get("experience", []) + profile.get("projects", []):
        parts += [b.get("heading", "")] + b.get("meta", []) + b.get("bullets", [])
    parts += profile.get("education", []) + profile.get("certifications", [])
    return "\n".join(p for p in parts if p)


if __name__ == "__main__":  # python -m autoapply.profile path/to/resume.pdf
    import sys
    prof = build_profile_from_file(sys.argv[1])
    print(json.dumps(prof, indent=2, ensure_ascii=False))
