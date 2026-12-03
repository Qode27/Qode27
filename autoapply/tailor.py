"""
Per-job resume tailoring (rules-based, truthful) and ATS-friendly rendering.

What tailoring does:
  * headline leads with the job's title when it is in the same family as the candidate's roles
  * summary gains one line naming the job's skills the candidate has, in the job's own wording
  * a "Key Skills" line is added at the top of the skills section (matched + inventory skills only)
  * bullets inside each role and projects are re-ordered so the most relevant come first
What it never does: add a skill outside `skill_inventory`, change dates/employers/titles, or
invent metrics.

Rendering follows ATS parsing guidance: single column, no tables/text boxes/images, standard
section headings, standard font, real (selectable) text, contact details in the body.
"""
from __future__ import annotations

import copy
import re
from pathlib import Path
from typing import Any, Dict, List, Tuple

from autoapply.ats import MatchResult
from autoapply.config import OUTPUT_DIR
from autoapply.keywords import TAXONOMY, find_skills, title_family, unique

ACTION_VERB = re.compile(r"^(?:[A-Z][a-z]+ed|Led|Built|Ran|Wrote|Kept|Set|Cut|Drove|Grew|Won|Made|Shipped|Owned|Runs|Ingests|Scripted|CI)\b")


def _display(canon: str, wording: str) -> str:
    w = (wording or "").strip()
    if not w or w.lower() == canon.lower() or w.lower() in canon.lower() or len(w) <= 3:
        return canon
    if canon.lower() in w.lower():
        return w if w[0].isupper() else canon
    return f"{canon} ({w})"


def _clean_job_title(title: str) -> str:
    t = re.split(r"\s+[-–|(@]\s*|\s+\(", title or "")[0]
    t = re.sub(r"\b(remote|hybrid|onsite|on-site)\b", "", t, flags=re.I)
    return re.sub(r"\s{2,}", " ", t).strip(" ,-")


def _relevance(text: str, job_skills: Dict[str, str], required: set) -> float:
    found = find_skills(text)
    return sum(2.0 if s in required else 1.0 for s in found if s in job_skills)


def tailor_profile(profile: Dict[str, Any], job: Dict[str, Any], match: MatchResult) -> Dict[str, Any]:
    p = copy.deepcopy(profile)
    job_skills = match.job_skills
    inventory = set(profile.get("skill_inventory", []))
    # job order, required first; only skills you claim (a word appearing in your resume is not enough)
    relevant = [s for s in job_skills if s in (set(match.matched) | set(match.addable)) and s in inventory]
    required = set(list(job_skills)[: max(1, len(job_skills))])

    # 1. Headline
    jt = _clean_job_title(job.get("title", ""))
    cand_fam = title_family(profile.get("headline", "")) | {"devops"}
    if jt and title_family(jt) & cand_fam:
        parts = [x.strip() for x in profile.get("headline", "").split("|") if x.strip()]
        parts = [x for x in parts if x.lower() != jt.lower()]
        p["headline"] = " | ".join([jt] + parts[:2])

    # 2. Summary line with the job's own wording
    if relevant:
        shown = [_display(s, job_skills[s]) for s in relevant[:8]]
        p["summary"] = profile.get("summary", "").rstrip() + " Core strengths for this role: " + ", ".join(shown) + "."

    # 3. Key skills line first; reorder items in each category
    if relevant:
        key = [_display(s, job_skills[s]) for s in relevant]
        p["skills"] = [{"category": "Key Skills", "items": key}] + p.get("skills", [])
    for cat in p.get("skills", [])[1:]:
        cat["items"] = sorted(cat["items"], key=lambda it: -_relevance(it, job_skills, required))

    # 4. Bullets ordered by relevance (stable, so ties keep the original order)
    for block in p.get("experience", []) + p.get("projects", []):
        block["bullets"] = sorted(block.get("bullets", []), key=lambda b: -_relevance(b, job_skills, required))
    p["projects"] = sorted(p.get("projects", []), key=lambda b: -_relevance(b.get("heading", "") + " " + " ".join(b.get("bullets", [])), job_skills, required))
    return p


# ------------------------------------------------------------------ cover letter
def cover_letter_text(profile: Dict[str, Any], job: Dict[str, Any], match: MatchResult) -> str:
    company = job.get("company") or "your team"
    title = _clean_job_title(job.get("title", "")) or "this"
    name = profile.get("name", "")
    years = profile.get("years_experience") or ""
    first_role = (profile.get("headline", "").split("|")[0] or "DevOps engineer").strip()
    inventory = set(profile.get("skill_inventory", []))
    skills = [_display(s, match.job_skills[s]) for s in match.job_skills
              if s in (set(match.matched) | set(match.addable)) and s in inventory][:5]

    # Pick the 3 most relevant past-tense bullets with their client/employer
    candidates: List[Tuple[float, str]] = []
    for block in profile.get("experience", []):
        where = re.split(r"\s+·\s+|\s+[–—]\s+", block.get("heading", ""))[0].strip()
        for b in block.get("bullets", []):
            if ACTION_VERB.match(b):
                sentence = b[0].lower() + b[1:]
                if sentence.startswith("cI"):
                    sentence = "C" + sentence[1:]
                candidates.append((_relevance(b, match.job_skills, set(match.job_skills)), f"At {where}, I {sentence.rstrip('.')}."))
    candidates.sort(key=lambda x: -x[0])
    highlights = " ".join(s for _, s in candidates[:3])

    skills_line = ""
    if skills:
        skills_line = f"The role calls for {', '.join(skills[:-1]) + ' and ' + skills[-1] if len(skills) > 1 else skills[0]}, which is the work I do every day. "

    loc = profile.get("location", "")
    return (
        f"Dear Hiring Team at {company},\n\n"
        f"I'm applying for the {title} position. I'm a {first_role} with {years} years of experience building CI/CD platforms, "
        f"release automation and cloud infrastructure for enterprise products.\n\n"
        f"{skills_line}{highlights}\n\n"
        f"I'm based in {loc} and open to remote work and relocation. I'd welcome a conversation about how I can help {company}.\n\n"
        f"Best regards,\n{name}\n{profile.get('email','')} | {profile.get('phone','')}"
    )


# ------------------------------------------------------------------ rendering
def _contact_line(p: Dict[str, Any]) -> str:
    links = p.get("links", {})
    bits = [p.get("location", ""), p.get("email", ""), p.get("phone", ""), links.get("linkedin", ""), links.get("github", "")]
    return "  |  ".join(re.sub(r"^https?://(www\.)?", "", b) for b in bits if b)


def render_docx(p: Dict[str, Any], path: Path) -> Path:
    from docx import Document
    from docx.shared import Pt, Inches

    doc = Document()
    for s in doc.sections:
        s.left_margin = s.right_margin = Inches(0.7)
        s.top_margin = s.bottom_margin = Inches(0.6)
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(10.5)

    def para(text, bold=False, size=None, space_after=2):
        para_ = doc.add_paragraph()
        run = para_.add_run(text)
        run.bold = bold
        if size:
            run.font.size = Pt(size)
        para_.paragraph_format.space_after = Pt(space_after)
        return para_

    def heading(text):
        para(text.upper(), bold=True, size=11.5, space_after=3)

    para(p.get("name", ""), bold=True, size=18)
    para(p.get("headline", ""), size=11)
    para(_contact_line(p), size=9.5, space_after=8)

    heading("Summary")
    para(p.get("summary", ""), space_after=6)
    heading("Skills")
    for cat in p.get("skills", []):
        para_ = doc.add_paragraph()
        para_.add_run(cat["category"] + ": ").bold = True
        para_.add_run(", ".join(cat["items"]))
        para_.paragraph_format.space_after = Pt(1)
    heading("Experience")
    for b in p.get("experience", []):
        para(b.get("heading", ""), bold=True, space_after=1)
        for m in b.get("meta", []):
            para(m, space_after=1)
        for bl in b.get("bullets", []):
            doc.add_paragraph(bl, style="List Bullet").paragraph_format.space_after = Pt(1)
    if p.get("projects"):
        heading("Projects")
        if p.get("projects_intro"):
            para(p["projects_intro"], space_after=2)
        for b in p["projects"]:
            para(b.get("heading", ""), bold=True, space_after=1)
            for bl in b.get("bullets", []):
                doc.add_paragraph(bl, style="List Bullet").paragraph_format.space_after = Pt(1)
    heading("Education")
    for e in p.get("education", []):
        para(e, space_after=1)
    if p.get("certifications"):
        heading("Certifications")
        for c in p["certifications"]:
            para(c, space_after=1)
    doc.save(str(path))
    return path


def render_pdf(p: Dict[str, Any], path: Path) -> Path:
    from reportlab.lib.enums import TA_LEFT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import inch
    from reportlab.platypus import ListFlowable, ListItem, Paragraph, SimpleDocTemplate, Spacer
    from xml.sax.saxutils import escape

    base = ParagraphStyle("b", fontName="Helvetica", fontSize=9.8, leading=12.6, alignment=TA_LEFT)
    bold = ParagraphStyle("bb", parent=base, fontName="Helvetica-Bold")
    name_s = ParagraphStyle("n", parent=base, fontName="Helvetica-Bold", fontSize=18, leading=22)
    head_s = ParagraphStyle("h", parent=base, fontName="Helvetica-Bold", fontSize=11, leading=14, spaceBefore=7, spaceAfter=3)
    small = ParagraphStyle("s", parent=base, fontSize=9, leading=11.5)

    def bullets(items):
        return ListFlowable([ListItem(Paragraph(escape(i), base), leftIndent=10) for i in items],
                            bulletType="bullet", start="•", leftIndent=12, bulletFontSize=8)

    story = [Paragraph(escape(p.get("name", "")), name_s), Spacer(1, 3), Paragraph(escape(p.get("headline", "")), base),
             Paragraph(escape(_contact_line(p)), small), Spacer(1, 4)]
    story += [Paragraph("SUMMARY", head_s), Paragraph(escape(p.get("summary", "")), base)]
    story.append(Paragraph("SKILLS", head_s))
    for cat in p.get("skills", []):
        story.append(Paragraph(f"<b>{escape(cat['category'])}:</b> {escape(', '.join(cat['items']))}", base))
    story.append(Paragraph("EXPERIENCE", head_s))
    for b in p.get("experience", []):
        story.append(Paragraph(escape(b.get("heading", "")), bold))
        for m in b.get("meta", []):
            story.append(Paragraph(escape(m), small))
        if b.get("bullets"):
            story.append(bullets(b["bullets"]))
    if p.get("projects"):
        story.append(Paragraph("PROJECTS", head_s))
        if p.get("projects_intro"):
            story.append(Paragraph(escape(p["projects_intro"]), small))
        for b in p["projects"]:
            story.append(Paragraph(escape(b.get("heading", "")), bold))
            if b.get("bullets"):
                story.append(bullets(b["bullets"]))
    story.append(Paragraph("EDUCATION", head_s))
    story += [Paragraph(escape(e), base) for e in p.get("education", [])]
    if p.get("certifications"):
        story.append(Paragraph("CERTIFICATIONS", head_s))
        story += [Paragraph(escape(c), base) for c in p["certifications"]]

    doc = SimpleDocTemplate(str(path), pagesize=A4, leftMargin=0.65 * inch, rightMargin=0.65 * inch,
                            topMargin=0.55 * inch, bottomMargin=0.55 * inch,
                            title=f"{p.get('name','')} Resume", author=p.get("name", ""))
    doc.build(story)
    return path


def render_text_pdf(text: str, path: Path, title: str = "Cover Letter") -> Path:
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import inch
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
    from xml.sax.saxutils import escape

    st = ParagraphStyle("b", fontName="Helvetica", fontSize=10.5, leading=15)
    story = []
    for chunk in text.split("\n\n"):
        story.append(Paragraph(escape(chunk).replace("\n", "<br/>"), st))
        story.append(Spacer(1, 9))
    SimpleDocTemplate(str(path), pagesize=A4, leftMargin=inch, rightMargin=inch, topMargin=inch, title=title).build(story)
    return path


def slug(s: str) -> str:
    return re.sub(r"[^A-Za-z0-9]+", "_", s or "").strip("_")[:40] or "job"


def build_documents(profile: Dict[str, Any], job: Dict[str, Any], match: MatchResult, job_key: str) -> Dict[str, Any]:
    """Create tailored resume (PDF + DOCX) and cover letter for one job. Returns paths and texts."""
    tailored = tailor_profile(profile, job, match)
    folder = OUTPUT_DIR / f"{slug(job.get('company',''))}_{job_key[:10]}"
    folder.mkdir(parents=True, exist_ok=True)
    base = slug(profile.get("name", "Resume"))
    resume_pdf = render_pdf(tailored, folder / f"{base}_Resume.pdf")
    resume_docx = render_docx(tailored, folder / f"{base}_Resume.docx")
    # cover letter speaks in first person, so it uses your real headline, not the job-title-led one
    letter = cover_letter_text(profile, job, match)
    letter_pdf = render_text_pdf(letter, folder / f"{base}_Cover_Letter.pdf")
    (folder / "cover_letter.txt").write_text(letter, encoding="utf-8")
    return {
        "folder": str(folder), "resume_pdf": str(resume_pdf), "resume_docx": str(resume_docx),
        "cover_letter_pdf": str(letter_pdf), "cover_letter_text": letter, "tailored_profile": tailored,
    }
