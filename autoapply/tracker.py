"""SQLite log of every job the engine has looked at, so nothing is applied to twice."""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from autoapply.config import DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS applications (
    key TEXT PRIMARY KEY,
    title TEXT, company TEXT, location TEXT, source TEXT, ats TEXT,
    apply_url TEXT, form_url TEXT,
    score INTEGER, matched TEXT, missing TEXT,
    status TEXT, detail TEXT, questions TEXT, answers TEXT,
    resume_pdf TEXT, cover_letter_pdf TEXT, screenshot TEXT,
    created_at TEXT, updated_at TEXT, submitted_at TEXT
);
CREATE TABLE IF NOT EXISTS pending_questions (
    question TEXT PRIMARY KEY, first_seen TEXT, job_count INTEGER DEFAULT 1, example_job TEXT
);
"""

FINAL = {"submitted"}
RETRYABLE = {"needs_input", "failed", "dry_run_ready", "error"}


def _conn() -> sqlite3.Connection:
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    c.executescript(SCHEMA)
    return c


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def get(key: str) -> Optional[Dict[str, Any]]:
    with _conn() as c:
        r = c.execute("SELECT * FROM applications WHERE key=?", (key,)).fetchone()
        return dict(r) if r else None


def upsert(job: Dict[str, Any], **fields: Any) -> None:
    row = {
        "key": job["key"], "title": job.get("title", ""), "company": job.get("company", ""),
        "location": job.get("location", ""), "source": job.get("source_name", ""),
        "ats": (job.get("ats") or {}).get("type", "manual"), "apply_url": job.get("apply_url", ""),
    }
    for k, v in fields.items():
        row[k] = json.dumps(v) if isinstance(v, (list, dict)) else v
    row["updated_at"] = now()
    existing = get(job["key"])
    with _conn() as c:
        if existing:
            sets = ", ".join(f"{k}=?" for k in row if k != "key")
            c.execute(f"UPDATE applications SET {sets} WHERE key=?", [row[k] for k in row if k != "key"] + [row["key"]])
        else:
            row["created_at"] = now()
            cols = ", ".join(row)
            c.execute(f"INSERT INTO applications ({cols}) VALUES ({', '.join('?' for _ in row)})", list(row.values()))


def add_pending_questions(questions: List[str], job_title: str) -> None:
    with _conn() as c:
        for q in questions:
            c.execute(
                "INSERT INTO pending_questions(question, first_seen, example_job) VALUES (?,?,?) "
                "ON CONFLICT(question) DO UPDATE SET job_count = job_count + 1",
                (q, now(), job_title),
            )


def pending_questions() -> List[Dict[str, Any]]:
    with _conn() as c:
        return [dict(r) for r in c.execute("SELECT * FROM pending_questions ORDER BY job_count DESC")]


def clear_question(question: str) -> None:
    with _conn() as c:
        c.execute("DELETE FROM pending_questions WHERE question=?", (question,))


def submitted_today() -> int:
    today = datetime.now(timezone.utc).date().isoformat()
    with _conn() as c:
        return c.execute("SELECT COUNT(*) FROM applications WHERE status='submitted' AND substr(submitted_at,1,10)=?", (today,)).fetchone()[0]


def all_rows(status: Optional[str] = None) -> List[Dict[str, Any]]:
    with _conn() as c:
        if status:
            rows = c.execute("SELECT * FROM applications WHERE status=? ORDER BY updated_at DESC", (status,))
        else:
            rows = c.execute("SELECT * FROM applications ORDER BY updated_at DESC")
        return [dict(r) for r in rows]


def stats() -> Dict[str, int]:
    with _conn() as c:
        return {r[0]: r[1] for r in c.execute("SELECT status, COUNT(*) FROM applications GROUP BY status")}
