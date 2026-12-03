# Auto Apply

Finds DevOps-family jobs, scores your resume against each one the way an ATS keyword screen does,
builds a tailored resume + cover letter per job, and fills/submits the application form.

## Run

```
.venv\Scripts\python -m streamlit run app/main.py --server.port 8505   # UI: "Auto Apply" tab
.venv\Scripts\python -m autoapply.runner                               # dry run (fill, don't submit)
.venv\Scripts\python -m autoapply.runner --live                        # live: hand-off (you click Submit)
run_autoapply.bat                                                      # for Task Scheduler
```

## Pipeline

| Step | Module | Notes |
|---|---|---|
| Discover | `autoapply/sources.py` | Greenhouse / Lever / Ashby public job APIs for the companies in `autoapply/companies.json` (66, validated). Optional: the portal's 35 boards (off by default; slow RSS, few fillable forms). |
| Filter | `autoapply/ats.py` | title family, excluded titles, job type, location (every place named must be allowed; "Remote - US" is rejected), blocked phrases like "US citizens only". |
| Score | `autoapply/ats.py` | 60% skills coverage (required 2x preferred), 20% title, 10% years, 10% seniority. Default threshold 70. |
| Tailor | `autoapply/tailor.py` | Reorders bullets/skills, names skills you have in the job's wording, adds a Key Skills line. Never adds skills outside `skill_inventory`. Single-column PDF + DOCX + cover letter. |
| Apply | `autoapply/appliers/` | Playwright form filling from `answers.py` rules; email apply via SMTP. |
| Track | `autoapply/tracker.py` | SQLite `data/autoapply/applications.db`; never applies twice; daily cap. |

## Live mode: hand-off

Live mode opens each application **filled in a visible browser window** with a blue banner, then waits
(`handoff_timeout_min`, default 10) for you to review it and click **Submit** yourself, including any
emailed code or CAPTCHA. The window closes after the confirmation page; close it yourself to skip a job.

Why: Greenhouse emails a code "to confirm you're a human", and Ashby runs reCAPTCHA Enterprise + SEON
device checks and may silently drop automated submissions. The engine does not get past these for you.
`auto_submit_channels` lets the bot click Submit itself on chosen ATSs (off by default).

Outcomes: **submitted** (confirmation seen), **unconfirmed** (a submission was sent but no confirmation
was seen: never retried, check your email), **manual** (window closed or timed out without submitting).
Questions you answered by hand in the window are added to "Questions to answer" so they're filled next time.

## When it stops and hands a job to you

- **needs_input**: a required question isn't answerable from your profile. Answer it once in "Questions to answer"; the job is retried next run.
- **human_only**: the form asks whether the applicant is a human or an automated program. The engine won't claim to be human.
- **captcha / verification**: a visible CAPTCHA or an emailed security code appeared. The engine does not solve or bypass these.
- **manual**: posting isn't on a supported ATS (LinkedIn, Naukri, Workday, Upwork, etc. are not automated).

## Personal data

`data/autoapply/` (profile, answers, generated resumes, screenshots, log) is git-ignored.
Email applying needs `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` in `.env` (Gmail: an App Password).
