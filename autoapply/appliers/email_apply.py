"""
Apply by email for postings that say "send your CV to jobs@company.com".

Needs SMTP settings in .env (for Gmail, create an App Password under Google Account > Security):
    SMTP_HOST=smtp.gmail.com
    SMTP_PORT=587
    SMTP_USER=you@gmail.com
    SMTP_PASSWORD=your-app-password
"""
from __future__ import annotations

import os
import smtplib
from email.message import EmailMessage
from pathlib import Path
from typing import Any, Dict

from autoapply.appliers.browser import ApplyResult


def smtp_configured() -> bool:
    return all(os.getenv(k) for k in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD"))


def apply_by_email(job: Dict[str, Any], profile: Dict[str, Any], docs: Dict[str, Any], live: bool, log=print) -> ApplyResult:
    to = job["ats"].get("email")
    if not to:
        return ApplyResult("failed", "No application email address")
    msg = EmailMessage()
    msg["Subject"] = f"Application: {job.get('title','')} - {profile.get('name','')}"
    msg["From"] = f"{profile.get('name','')} <{os.getenv('SMTP_USER') or profile.get('email','')}>"
    msg["To"] = to
    msg["Reply-To"] = profile.get("email", "")
    msg.set_content(docs["cover_letter_text"])
    for key in ("resume_pdf",):
        path = Path(docs[key])
        msg.add_attachment(path.read_bytes(), maintype="application", subtype="pdf", filename=path.name)

    if not live:
        return ApplyResult("dry_run_ready", f"Email to {to} prepared (dry run, not sent)", form_url=f"mailto:{to}")
    if not smtp_configured():
        return ApplyResult("needs_input", "Email applications need SMTP settings in .env", questions=["SMTP_HOST / SMTP_USER / SMTP_PASSWORD in .env"], form_url=f"mailto:{to}")
    try:
        with smtplib.SMTP(os.getenv("SMTP_HOST"), int(os.getenv("SMTP_PORT", "587")), timeout=30) as s:
            s.starttls()
            s.login(os.getenv("SMTP_USER"), os.getenv("SMTP_PASSWORD"))
            s.send_message(msg)
        return ApplyResult("submitted", f"Emailed {to}", form_url=f"mailto:{to}")
    except Exception as e:
        return ApplyResult("failed", f"SMTP error: {type(e).__name__}: {e}", form_url=f"mailto:{to}")
