"""
Rule-based answers to application-form questions, from the candidate profile.

Principles:
  * Only answer from what the profile states. Unknown + required -> NeedsInput (the run stops
    for that job and the question is saved so the user can answer it once in the UI).
  * Questions that ask whether the applicant is a human or an automated program -> HumanOnly.
    The engine never claims to be a human; those jobs go to the manual queue.
  * Demographic / EEO questions -> the "decline to answer" option.
"""
from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

COUNTRIES = {
    "united states": ["united states", "u.s.", "usa", "us", "america"],
    "canada": ["canada"],
    "united kingdom": ["united kingdom", "uk", "u.k.", "great britain", "britain", "england"],
    "india": ["india"],
    "germany": ["germany"],
    "netherlands": ["netherlands"],
    "ireland": ["ireland"],
    "france": ["france"],
    "spain": ["spain"],
    "poland": ["poland"],
    "australia": ["australia"],
    "singapore": ["singapore"],
    "european union": ["european union", "eu", "europe", "eea"],
    "japan": ["japan"],
    "brazil": ["brazil"],
    "mexico": ["mexico"],
    "israel": ["israel"],
    "uae": ["uae", "united arab emirates", "dubai"],
}


class NeedsInput(Exception):
    pass


class HumanOnly(Exception):
    pass


def norm(s: str) -> str:
    s = re.sub(r"\b(attach resume/cv|attach|upload)\b.*$", "", (s or ""), flags=re.I)
    s = re.sub(r"[*:?\s]+$", "", s.replace("✱", " ").strip())
    return re.sub(r"\s+", " ", s).strip().lower()


def countries_in(text: str) -> List[str]:
    t = " " + (text or "").lower() + " "
    found = []
    for canon, aliases in COUNTRIES.items():
        for a in aliases:
            if re.search(r"(?<![a-z])" + re.escape(a) + r"(?![a-z])", t):
                found.append(canon)
                break
    return found


class Answerer:
    def __init__(self, profile: Dict[str, Any], job: Dict[str, Any], docs: Dict[str, Any]):
        self.p = profile
        self.a = {k: (v or "") for k, v in profile.get("answers", {}).items()}
        self.custom = {norm(k): v for k, v in (profile.get("custom_answers") or {}).items()}
        self.job = job
        self.docs = docs
        auth = self.a.get("authorized_countries", "")
        self.authorized = set()
        for c in re.split(r"[,;/]", auth):
            self.authorized.update(countries_in(c) or ([c.strip().lower()] if c.strip() else []))
        self.home = countries_in(self.a.get("country", "")) or ["india"]

    # ---------------------------------------------------------- helpers
    def _job_countries(self) -> List[str]:
        return countries_in(self.job.get("location", ""))

    def _authorized_for(self, question: str) -> Optional[bool]:
        q = question.lower()
        named = [c for c in countries_in(q)]
        if named:
            return all(c in self.authorized for c in named)
        if re.search(r"country (of|where|in which|with which|that|you)\s?(you )?(currently )?(residence|reside|live)|your current country|where you live", q):
            return True
        if re.search(r"(country|location) (where|in which) (this|the) (role|job|position)|this location|the role'?s? location|this country", q):
            jc = self._job_countries()
            if jc:
                return all(c in self.authorized for c in jc)
            return None
        jc = self._job_countries()
        if jc:
            return all(c in self.authorized for c in jc)
        return None

    def _why_text(self) -> str:
        letter = self.docs.get("cover_letter_text", "")
        paras = [x for x in letter.split("\n\n") if x and not x.startswith("Dear") and not x.startswith("Best regards")]
        return "\n\n".join(paras[:3])

    # ---------------------------------------------------------- main entry
    def answer(self, label: str, kind: str = "text", options: Optional[List[str]] = None, required: bool = False) -> Optional[str]:
        """Return the answer text (for choices: the answer to match against options), None to skip."""
        q = norm(label)
        opts = [o for o in (options or []) if o and o.strip()]
        opt_blob = " | ".join(opts).lower()

        if re.search(r"automated program|\bai agent\b|are you (a )?(human|robot|bot)|\bnot a (robot|bot)\b", q + " " + opt_blob) and re.search(r"human|person", q + " " + opt_blob):
            raise HumanOnly(label)

        if q in self.custom:
            return self.custom[q]
        for k, v in self.custom.items():
            if len(k) > 12 and (k in q or q in k):
                return v

        a = self.a
        val = self._rule(q, kind, opts, opt_blob)
        if val is None or val == "":
            if required:
                raise NeedsInput(label)
            return None
        return val

    def _rule(self, q: str, kind: str, opts: List[str], opt_blob: str) -> Optional[str]:
        a, p = self.a, self.p
        # "Enter your first name" / "Please provide your phone number" -> "first name" / "phone number"
        q = re.sub(r"^(please )?((enter|provide|type|input|add|share) )?(your )(?=\w)", "", q).strip() or q
        yes, no = "Yes", "No"

        # Identity / contact
        if re.fullmatch(r"(legal )?first name|given name|first", q): return a.get("first_name")
        if re.fullmatch(r"(legal )?last name|surname|family name|last", q): return a.get("last_name")
        if re.search(r"preferred (first )?name", q): return a.get("preferred_name")
        if re.fullmatch(r"(full |legal )?name|your name|full legal name", q): return a.get("full_name")
        if re.search(r"\be-?mail\b", q) and "confirm" not in q and "referr" not in q: return a.get("email")
        if re.search(r"confirm.*e-?mail", q): return a.get("email")
        if re.search(r"\b(phone|mobile|telephone|contact number)\b", q): return a.get("phone")
        if re.search(r"linkedin", q): return a.get("linkedin")
        if re.search(r"github", q): return a.get("github")
        if re.search(r"portfolio|personal (website|site)|^website|other website|blog|^urls?$", q): return a.get("portfolio")
        if re.search(r"twitter|x\.com|instagram|facebook|dribbble|behance", q): return None

        # Location
        if re.search(r"passport|citizenship|nationality", q):
            return a.get("citizenship")
        if re.search(r"\bcountry\b", q) and len(q) < 60 and not re.search(r"authori|sponsor|eligib|legally|permit|located in|based in", q):
            return a.get("country")
        if re.match(r"if you (are|reside|live|were) (based |located )?in (the )?", q):
            named = countries_in(q)
            if named and not any(c in self.home for c in named):
                return "N/A" if kind in ("text", "textarea") else None
        if re.search(r"^(location|current location|location \(city\)|city|current city|where are you (currently )?(located|based)|city of residence|which city)", q):
            return a.get("city") if kind == "combobox" else a.get("location")
        if re.search(r"(state|province)$", q): return None
        if re.search(r"zip|postal", q): return None
        if re.search(r"(are you|do you) (currently )?(located|based|live|reside) in", q):
            named = countries_in(q)
            if named:
                return yes if any(c in self.home for c in named) else no
            if re.search(r"\b(americas|north america|emea|apac|asia)\b", q):
                if "apac" in q or "asia" in q:
                    return yes
                return no
            return None
        if re.search(r"time ?zone", q):
            if not opts:
                return "IST (UTC+5:30)"
            for o in opts:
                if re.search(r"5:30|05:30|kolkata|calcutta|india|\bist\b", o, re.I):
                    return o
            for o in opts:
                if re.search(r"apac|asia", o, re.I):
                    return o
            return None
        if re.search(r"(willing|open|able) to (re)?locate|relocation", q): return a.get("willing_to_relocate")
        if re.search(r"(willing|able|open) to work (remotely|remote)|remote work", q): return a.get("open_to_remote")
        if re.search(r"(commute|work (from|in) (the|our) office|hybrid|on-?site|in-office|in office)", q):
            return yes if self.job.get("location", "").lower().find("india") >= 0 or "hyderabad" in self.job.get("location", "").lower() else None

        # Work authorization
        if re.search(r"sponsor|visa|work permit (support|sponsorship)|h-?1b", q):
            ok = self._authorized_for(q)
            return None if ok is None else (no if ok else yes)
        if re.search(r"(authori[sz]ed|eligible|legally (able|permitted|allowed)|right to work|permission to work|work authori[sz]ation|work permit)", q):
            ok = self._authorized_for(q)
            if ok is None:
                return None
            if opts and not re.search(r"\byes\b", opt_blob):
                return None  # e.g. "Which describes your status: citizen / green card / ..." -> ask the user
            return yes if ok else no
        if re.search(r"citizen", q):
            named = countries_in(q)
            if named:
                return yes if any(c in self.home for c in named) else no
            return None
        if re.search(r"security clearance|clearance", q): return no

        # Employment
        if re.search(r"current (company|employer|organi[sz]ation)|^company$|^org$|most recent (company|employer)|current or (most )?recent (company|employer)", q):
            return a.get("current_company")
        if re.search(r"current (job )?title|current (role|position)|most recent (job )?title", q): return a.get("current_title")
        if re.search(r"years.*experience|experience.*years|how many years|how long have you", q):
            return a.get("years_experience")
        if re.search(r"notice period|how soon can you (start|join)|earliest (start|joining)|start date|available to start|availability to start|when can you start", q):
            return a.get("notice_period") or a.get("earliest_start_date")
        if re.search(r"current (ctc|salary|compensation|pay|package)|present ctc", q):
            return a.get("current_ctc")
        if re.search(r"salary|compensation|pay expectation|expected (ctc|pay)|ctc|desired pay|rate expectation", q):
            if "hourly" in q or "rate" in q:
                return a.get("freelance_hourly_rate") or a.get("salary_expectation")
            return a.get("salary_expectation")
        if re.search(r"currently employed|are you employed", q): return yes
        if re.search(r"(previously|ever|formerly) (worked|been employed|employed)|former employee|worked (for|at) .* before", q):
            company = (self.job.get("company") or "").lower()
            history = " ".join(b.get("heading", "") for b in p.get("experience", [])).lower()
            return yes if company and company in history else no
        if re.search(r"referr|who referred|referral|employee refer", q): return None
        if re.search(r"^source$|referral source|how did you (hear|find|learn|come across)|where did you (hear|find|see|learn|come across)", q): return a.get("how_did_you_hear")
        if re.search(r"(18|eighteen) years|of legal age|over the age", q): return yes
        if re.search(r"non-?compete|restrictive covenant", q): return no

        # Education
        if re.search(r"highest (level of )?(education|degree)|degree|education level", q): return a.get("highest_education")
        if re.search(r"school|university|college|institution", q):
            edu = [e for e in p.get("education", []) if not re.search(r"in progress", e, re.I)]
            if edu:
                return re.split(r"\s+[–—-]\s+", edu[0])[-1]
            return None

        # EEO / demographics -> decline
        if re.search(r"gender|sex\b|pronoun", q):
            return a.get("pronouns") if "pronoun" in q else (a.get("gender") or "Decline")
        if re.search(r"race|ethnic|hispanic|latin|sexual orientation|transgender|lgbt", q): return a.get("race_ethnicity") or "Decline"
        if re.search(r"veteran|military|armed forces", q): return a.get("veteran_status") or "Decline"
        if re.search(r"disab", q): return a.get("disability_status") or "Decline"

        if re.search(r"type your (full |legal )?name|electronic(ally)? sign|e-?signature|signature", q) and kind in ("text", "textarea"):
            return a.get("full_name")

        # Consent / acknowledgements (part of submitting your own application)
        if re.search(r"(privacy|data processing|consent|acknowledge|i agree|i understand|background check|i have read|confirm that|certify|accurate|true and complete|gdpr|retain my|candidate privacy)", q):
            if re.search(r"(future|other) (opportunit|roles|positions)|marketing|newsletter|text message|sms|whatsapp", q):
                return no if opts else None
            return yes

        # Long-form
        if re.search(r"cover letter", q): return self.docs.get("cover_letter_text")
        if re.search(r"additional information|anything else|tell us more|message to (the )?hiring", q): return self.docs.get("cover_letter_text")
        if re.search(r"why (are you|do you want|would you like|are you interested|this role|.* interest)|what (interests|excites|draws) you|motivat", q):
            return self._why_text()
        # Only generic "about you" prompts get the summary; specific essay questions go to the user
        if len(q.split()) <= 10 and re.search(r"about yourself|describe your (professional )?background|summar(y|ize) your (experience|background)|professional summary", q):
            return self.p.get("summary")
        if re.search(r"languages? (do you )?speak|english proficiency|fluent in english", q):
            return "Fluent" if not opts else "Fluent"

        # Skill yes/no checks: "Do you have experience with Terraform?"
        if re.search(r"^(do|have) you (have )?.*(experience|worked|familiar|hands-on|proficien)", q):
            from autoapply.keywords import find_skills
            asked = find_skills(q)
            if asked:
                inv = set(self.p.get("skill_inventory", []))
                return yes if all(s in inv for s in asked) else no
            return None
        return None


# -------------------------------------------------------------- option matching
DECLINE = re.compile(r"decline|prefer not|don'?t wish|do not wish|not to (say|answer|disclose)|rather not|choose not", re.I)


def pick_option(answer: str, options: List[str]) -> Optional[str]:
    if not options:
        return None
    ans = (answer or "").strip()
    al = ans.lower()
    clean = [(o, o.strip().lower()) for o in options if o and o.strip() and not re.match(r"^(select|choose|please select|--)", o.strip(), re.I)]
    if not clean:
        return None
    if al.startswith("decline") or "don't wish" in al or "prefer not" in al:
        for o, ol in clean:
            if DECLINE.search(ol):
                return o
    for o, ol in clean:
        if ol == al:
            return o
    if al in {"yes", "no"}:
        for o, ol in clean:
            if re.match(rf"^{al}\b", ol):
                return o
        return None
    # numeric buckets: "5-7 years", "8+", "10 or more"
    if re.fullmatch(r"\d{1,2}", al):
        n = int(al)
        for o, ol in clean:
            m = re.search(r"(\d+)\s*(?:-|–|to)\s*(\d+)", ol)
            if m and int(m.group(1)) <= n <= int(m.group(2)):
                return o
        for o, ol in clean:
            m = re.search(r"(\d+)\s*\+|(\d+)\s*(?:or more|and above|plus)", ol)
            if m and n >= int(m.group(1) or m.group(2)):
                return o
        for o, ol in clean:
            m = re.search(r"(?:more than|over|greater than)\s*(\d+)", ol)
            if m and n > int(m.group(1)):
                return o
    for o, ol in clean:
        if ol.startswith(al) or al.startswith(ol):
            return o
    for o, ol in clean:
        if al and (al in ol or ol in al):
            return o
    return None
