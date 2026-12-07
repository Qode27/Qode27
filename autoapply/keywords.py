"""
Skill taxonomy and keyword extraction, modelled on how ATS keyword screens work
(Taleo/Workday/Greenhouse/Lever "skills match" style): a posting is reduced to a set of
canonical skills, and a resume is scored on how many of them it explicitly mentions.

Each canonical skill has aliases. When a job uses an alias the candidate's resume does not
contain verbatim, the tailored resume can name the skill in the job's own wording -- but only
if the candidate genuinely has that canonical skill.
"""
from __future__ import annotations

import re
from typing import Dict, Iterable, List, Set, Tuple

# canonical name -> aliases (lowercase). The canonical name is what the resume shows.
TAXONOMY: Dict[str, List[str]] = {
    # CI/CD & release
    "CI/CD": ["ci/cd", "cicd", "ci cd", "continuous integration", "continuous delivery", "continuous deployment", "ci pipelines", "cd pipelines", "build pipelines", "deployment pipelines"],
    "Azure DevOps": ["azure devops", "ado", "azure pipelines", "vsts", "tfs", "azure repos"],
    "GitHub Actions": ["github actions", "gh actions"],
    "GitLab CI": ["gitlab ci", "gitlab-ci", "gitlab"],
    "Jenkins": ["jenkins", "jenkinsfile"],
    "ArgoCD": ["argocd", "argo cd", "argo"],
    "Flux": ["fluxcd", "flux cd"],
    "GitOps": ["gitops"],
    "YAML pipelines": ["yaml pipelines", "multi-stage yaml", "pipeline templates", "yaml"],
    "Release management": ["release management", "release engineering", "release automation", "release process", "releases"],
    "Canary deployments": ["canary", "canary deployments", "canary releases", "phased rollout", "phased rollouts", "progressive delivery", "blue/green", "blue-green", "blue green"],
    "Git": ["git", "gitflow", "branching strategy", "trunk-based"],
    # Cloud
    "Azure": ["azure", "microsoft azure"],
    "AKS": ["aks", "azure kubernetes service"],
    "Azure App Service": ["app service", "azure app service", "web apps"],
    "ACR": ["acr", "azure container registry"],
    "Azure AD": ["azure ad", "entra id", "azure active directory", "entra"],
    "AWS": ["aws", "amazon web services", "ec2", "s3", "eks", "lambda", "cloudformation", "iam"],
    "GCP": ["gcp", "google cloud", "gke"],
    # Containers
    "Kubernetes": ["kubernetes", "k8s", "container orchestration"],
    "k3s": ["k3s"],
    "Helm": ["helm", "helm charts"],
    "Docker": ["docker", "containers", "containerization", "containerisation", "dockerfile"],
    "Docker Compose": ["docker compose", "docker-compose"],
    # IaC & config
    "Terraform": ["terraform", "hcl"],
    "Infrastructure as Code": ["infrastructure as code", "iac"],
    "ARM templates": ["arm templates", "arm template", "bicep"],
    "Ansible": ["ansible"],
    "Pulumi": ["pulumi"],
    "Secrets management": ["secrets management", "secret management", "key vault", "hashicorp vault", "vault", "secrets", "secrets & configuration", "secrets and configuration", "centralized secrets"],
    "Configuration management": ["configuration management", "config management"],
    # Linux & scripting
    "Linux": ["linux", "unix", "rhel", "ubuntu", "centos"],
    "Bash": ["bash", "shell scripting", "shell", "bash scripting"],
    "PowerShell": ["powershell"],
    "Python": ["python"],
    "Go": ["golang", "go language"],
    "systemd": ["systemd"],
    "Nginx": ["nginx", "reverse proxy"],
    "TLS": ["tls", "ssl", "let's encrypt", "letsencrypt", "certificates"],
    "Networking": ["networking", "dns", "load balancer", "load balancing", "vpc", "vnet"],
    # Observability
    "Observability": ["observability", "monitoring", "alerting", "telemetry"],
    "Azure Monitor": ["azure monitor", "log analytics"],
    "Application Insights": ["application insights", "app insights"],
    "Prometheus": ["prometheus"],
    "Grafana": ["grafana"],
    "Datadog": ["datadog"],
    "ELK": ["elk", "elasticsearch", "kibana", "logstash"],
    "Incident management": ["incident management", "incident response", "on-call", "on call", "pagerduty"],
    "Root cause analysis": ["root cause analysis", "rca", "postmortem", "post-mortem", "troubleshooting"],
    "SRE": ["sre", "site reliability", "slo", "slos", "sli", "error budget"],
    # Security / compliance
    "DevSecOps": ["devsecops", "security scanning", "sast", "dast", "sonarqube", "snyk", "trivy"],
    "Compliance": ["compliance", "compliant", "audit requirements", "audit", "soc 2", "soc2", "hipaa", "iso 27001", "pci"],
    # Dev
    "Java": ["java", "jvm", "spring boot"],
    "Node.js": ["node.js", "nodejs", "node"],
    "TypeScript": ["typescript"],
    "React": ["react", "react.js"],
    "PostgreSQL": ["postgresql", "postgres"],
    "Redis": ["redis"],
    "Prisma": ["prisma"],
    "Microservices": ["microservices", "micro-services", "distributed systems"],
    "LLM / AI agents": ["llm", "ai agents", "generative ai", "genai", "claude", "ai-assisted", "copilot"],
    # Windows / endpoint
    "SCCM": ["sccm", "mecm", "configuration manager"],
    "Intune": ["intune"],
    # Practices
    "Agile": ["agile", "scrum", "kanban"],
    "Automation": ["automation", "automate", "automating"],
    "Cloud architecture": ["cloud architecture", "solution architecture", "architect", "architecture"],
    "Mentoring": ["mentoring", "mentor", "coaching"],
    "Leadership": ["technical leadership", "tech lead", "lead", "leadership"],
}

# Skills too generic to count as a "missing keyword" if the job mentions them
GENERIC = {"Automation", "Leadership", "Agile", "Git", "Cloud architecture"}

TITLE_FAMILIES: Dict[str, List[str]] = {
    "devops": ["devops", "dev ops", "devsecops"],
    "platform": ["platform engineer", "platform engineering", "developer platform", "internal platform"],
    "sre": ["sre", "site reliability", "reliability engineer", "production engineer"],
    "cloud": ["cloud engineer", "cloud architect", "cloud infrastructure", "cloud operations", "azure engineer", "cloud platform"],
    "infra": ["infrastructure engineer", "infrastructure", "systems engineer", "linux engineer"],
    "release": ["release engineer", "build engineer", "build and release", "build & release", "ci/cd engineer", "release manager"],
    "architect": ["devops architect", "solutions architect", "platform architect", "infrastructure architect"],
}

_ALIAS_INDEX: List[Tuple[str, str, re.Pattern]] = []
for _canon, _aliases in TAXONOMY.items():
    for _a in set([_canon.lower()] + _aliases):
        _pat = re.compile(r"(?<![a-z0-9])" + re.escape(_a) + r"(?![a-z0-9])", re.I)
        _ALIAS_INDEX.append((_canon, _a, _pat))
# longest aliases first so "azure devops" wins over "azure"
_ALIAS_INDEX.sort(key=lambda x: -len(x[1]))


def clean_text(text: str) -> str:
    text = re.sub(r"<[^>]+>", " ", text or "")
    text = re.sub(r"&nbsp;|&amp;|&lt;|&gt;|&#\d+;", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def find_skills(text: str) -> Dict[str, str]:
    """Return {canonical_skill: the exact alias that matched} for skills mentioned in text."""
    text = clean_text(text)
    best: Dict[str, Tuple[int, int, str]] = {}  # canon -> (start, -len, wording); earliest, then longest
    for canon, alias, pat in _ALIAS_INDEX:
        # Very short / ambiguous aliases are skipped to avoid noise ("go", "ado", "lead")
        if alias in {"go", "ado", "node", "lead", "argo", "shell", "vault", "secrets", "releases", "yaml", "architect", "architecture", "audit"}:
            continue
        m = pat.search(text)
        if m:
            cand = (m.start(), -len(m.group(0)), m.group(0))
            if canon not in best or cand < best[canon]:
                best[canon] = cand
    found: Dict[str, str] = {c: v[2] for c, v in sorted(best.items(), key=lambda kv: kv[1][0])}
    # case-sensitive extras
    if re.search(r"\bGo\b(?!ogle)", text) and re.search(r"\b(golang|Go developer|in Go|Go,|Go\))", text):
        found.setdefault("Go", "Go")
    return found


def split_requirements(description: str) -> Tuple[str, str]:
    """Split a job description into (required-ish text, preferred/nice-to-have text)."""
    text = clean_text(description)
    m = re.search(r"(nice to have|nice-to-have|preferred qualifications|bonus points|pluses|good to have|preferred skills|it'?s a plus)", text, re.I)
    if not m:
        return text, ""
    return text[: m.start()], text[m.start():]


def required_years(description: str) -> int:
    """Largest 'N+ years' requirement mentioned in the description (0 if none)."""
    text = clean_text(description).lower()
    years = [int(y) for y in re.findall(r"(\d{1,2})\s*\+?\s*(?:-\s*\d{1,2}\s*)?(?:years|yrs)", text) if int(y) <= 25]
    return max(years) if years else 0


def title_family(title: str) -> Set[str]:
    t = (title or "").lower()
    return {fam for fam, keys in TITLE_FAMILIES.items() if any(k in t for k in keys)}


def seniority(title: str) -> str:
    t = (title or "").lower()
    if re.search(r"\b(principal|staff|distinguished)\b", t):
        return "staff"
    if re.search(r"\b(lead|architect)\b", t):
        return "lead"
    if re.search(r"\b(senior|sr\.?|iii|ii)\b", t):
        return "senior"
    if re.search(r"\b(junior|jr\.?|associate|entry|graduate)\b", t):
        return "junior"
    return "mid"


def unique(seq: Iterable[str]) -> List[str]:
    seen, out = set(), []
    for s in seq:
        if s not in seen:
            seen.add(s)
            out.append(s)
    return out
