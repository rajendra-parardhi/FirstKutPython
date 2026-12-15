"""
StoryForge <-> Jira Cloud proxy.

Mounted by app.py via `app.include_router(jira_router)`. Keeps Jira credentials
server-side (backend/.env) exactly like the /figma-api proxy does for Figma.

Endpoints (all require the x-api-key header when API_KEY is set):

  GET  /jira/status?test=1   mode/config + optional live auth check against Jira
  POST /jira/config          save Jira/Figma credentials to backend/.env (live)
  GET  /jira/issues          JQL search, mapped + Health-Scored (module=all|epics|...)
  GET  /jira/issue/{key}     single issue incl. scorecard criteria breakdown
  POST /jira/ai/polish       Gemini refinement proposal (Feature 3 draft step)
  POST /jira/ai/generate     Gemini epic / features / stories draft (Feature 4)
  POST /jira/issue/{key}/polish  write fields back + add marker label, re-score
  POST /jira/issue           create epic/feature/story (parent-linked, best effort)

Environment (see .env.example):
  JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN, JIRA_PROJECT_KEY
  JIRA_FIELD_SUCCESS_CRITERIA, JIRA_FIELD_VALUE   custom field ids (optional)
  JIRA_ISSUETYPE_EPIC / _FEATURE / _STORY         issuetype names (optional)
  JIRA_ASSIGNEE_ACCOUNT_ID                        default assignee (optional)
  JIRA_GEMINI_MODEL (falls back to GEMINI_MODEL)  LLM used for scoring/drafts

When JIRA_* is not configured the router reports mode="mock" and read endpoints
return empty lists — the frontend keeps using its built-in mock DB in that case.
"""

import json
import os
import re
from typing import Any, Dict, List, Optional

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel

router = APIRouter()

# ---------------------------------------------------------------------------
# Configuration (read at call time so tests can override via env)
# ---------------------------------------------------------------------------


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def _cfg() -> Dict[str, Any]:
    base = _env("JIRA_BASE_URL").rstrip("/")
    email = _env("JIRA_EMAIL")
    token = _env("JIRA_API_TOKEN")
    missing = [n for n, v in (("JIRA_BASE_URL", base), ("JIRA_EMAIL", email), ("JIRA_API_TOKEN", token)) if not v]
    return {
        "base": base,
        "email": email,
        "token": token,
        "project": _env("JIRA_PROJECT_KEY", "PAYOPS"),
        "cf_success": _env("JIRA_FIELD_SUCCESS_CRITERIA"),
        "cf_value": _env("JIRA_FIELD_VALUE"),
        "type_epic": _env("JIRA_ISSUETYPE_EPIC", "Epic"),
        "type_feature": _env("JIRA_ISSUETYPE_FEATURE", "Feature"),
        "type_story": _env("JIRA_ISSUETYPE_STORY", "Story"),
        "assignee_account": _env("JIRA_ASSIGNEE_ACCOUNT_ID"),
        "configured": not missing,
        "missing": missing,
    }


def require_api_key(x_api_key: Optional[str] = Header(None)):
    key = _env("API_KEY")
    if not key:
        return
    if x_api_key != key:
        raise HTTPException(status_code=401, detail="Missing or invalid x-api-key header")


def _client(cfg: Dict[str, Any]) -> httpx.Client:
    return httpx.Client(
        base_url=cfg["base"],
        auth=(cfg["email"], cfg["token"]),
        timeout=30.0,
        headers={"Accept": "application/json"},
    )


def _require_live() -> Dict[str, Any]:
    cfg = _cfg()
    if not cfg["configured"]:
        raise HTTPException(status_code=503, detail="Jira is not configured on the server (missing: " + ", ".join(cfg["missing"]) + ")")
    return cfg


def _jira_detail(resp: httpx.Response) -> str:
    try:
        data = resp.json()
        msgs = list(data.get("errorMessages") or [])
        errs = data.get("errors") or {}
        msgs += [f"{k}: {v}" for k, v in errs.items()]
        return "; ".join(msgs) or f"Jira HTTP {resp.status_code}"
    except Exception:
        return f"Jira HTTP {resp.status_code}: {resp.text[:300]}"


# ---------------------------------------------------------------------------
# Atlassian Document Format <-> plain text
# ---------------------------------------------------------------------------


def text_to_adf(text: str) -> Dict[str, Any]:
    lines = (text or "").split("\n")
    return {
        "type": "doc",
        "version": 1,
        "content": [
            {"type": "paragraph", "content": ([{"type": "text", "text": line}] if line else [])}
            for line in lines
        ],
    }


def adf_to_text(node: Any, out: Optional[List[str]] = None) -> str:
    if out is None:
        out = []
    if isinstance(node, list):
        for child in node:
            adf_to_text(child, out)
        return "\n".join(out)
    if not isinstance(node, dict):
        return "\n".join(out)
    ntype = node.get("type")
    if ntype == "text":
        out.append(node.get("text", ""))
    elif ntype == "hardBreak":
        out.append("\n")
    elif ntype in ("paragraph", "heading", "blockquote"):
        adf_to_text(node.get("content") or [], out)
        out.append("")
    elif ntype == "bulletList" or ntype == "orderedList":
        for item in node.get("content") or []:
            piece: List[str] = []
            adf_to_text(item.get("content") or [], piece)
            out.append(("- " if ntype == "bulletList" else "1. ") + " ".join(p for p in piece if p))
        out.append("")
    else:
        adf_to_text(node.get("content") or [], out)
    return "\n".join(out)


def _field_to_text(value: Any) -> str:
    """Jira description (and rich-text custom fields) are ADF dicts; plain
    custom fields are strings. Normalise either shape to text."""
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, dict):
        return adf_to_text(value).strip("\n")
    return str(value)


# ---------------------------------------------------------------------------
# Gemini (JSON-mode helpers) — mirrors app.py's guarded import pattern
# ---------------------------------------------------------------------------

try:
    import google.generativeai as genai  # type: ignore

    _GENAI = True
except Exception:  # pragma: no cover - optional dependency
    _GENAI = False

_SCORE_CACHE: Dict[str, Dict[str, Any]] = {}


def _gemini_ready() -> bool:
    key = _env("GEMINI_API_KEY")
    return bool(_GENAI and key and key != "YOUR_API_KEY_HERE")


def _gemini_model_name() -> str:
    return _env("JIRA_GEMINI_MODEL") or _env("GEMINI_MODEL", "gemini-3.5-flash")


def _extract_json(text: str) -> Any:
    t = (text or "").strip()
    t = re.sub(r"^```(?:json)?\s*", "", t)
    t = re.sub(r"\s*```$", "", t)
    starts = [i for i in (t.find("{"), t.find("[")) if i >= 0]
    if not starts:
        raise ValueError("no JSON found in model response")
    start = min(starts)
    obj, _ = json.JSONDecoder().raw_decode(t[start:])
    return obj


def _gemini_json(system: str, user: str) -> Any:
    if not _gemini_ready():
        raise HTTPException(status_code=503, detail="GEMINI_API_KEY is not configured on the server")
    if not getattr(_gemini_json, "_configured", False):
        genai.configure(api_key=_env("GEMINI_API_KEY"))
        _gemini_json._configured = True
    model = genai.GenerativeModel(model_name=_gemini_model_name(), system_instruction=system)
    response = model.generate_content(user)
    return _extract_json(response.text)


# ---------------------------------------------------------------------------
# Health Score (rubric): summary /1, description /3, success criteria /3,
# value statement /1 (Features only). score = floor(points / max * 5).
# ---------------------------------------------------------------------------

_RUBRIC_TEXT = (
    "Criterion guides:\n"
    "- Summary: 1 = concise single clear action/purpose; 0 = missing, vague or a laundry list of initiatives.\n"
    "- Description: 3 = states business value, scope, constraints and background; 2 = lacks detail; "
    "1 = vague; 0 = missing.\n"
    "- Success/Acceptance Criteria: 3 = clear, testable, covers key scenarios and edge cases; "
    "2 = partial; 1 = imprecise; 0 = missing.\n"
    "- Value Statement: 1 = clear articulation of measurable benefit; 0 = missing or vague.\n"
    "Score = floor((sum of points / max points) * 5)."
)


def _criteria_spec(itype: str) -> List[tuple]:
    if itype == "Feature":
        return [
            ("Summary", "summary", 1),
            ("Description", "description", 3),
            ("Success Criteria", "successCriteria", 3),
            ("Value Statement", "value", 1),
        ]
    if itype == "Story":
        return [
            ("Summary", "summary", 1),
            ("Description", "description", 3),
            ("Acceptance Criteria", "successCriteria", 3),
        ]
    return [
        ("Summary", "summary", 1),
        ("Description", "description", 3),
        ("Success Criteria", "successCriteria", 3),
    ]


def _readable(field_key: str, cfg: Dict[str, Any]) -> bool:
    """successCriteria/value only exist when their custom field is mapped."""
    if field_key == "successCriteria":
        return bool(cfg["cf_success"])
    if field_key == "value":
        return bool(cfg["cf_value"])
    return True


def _rule_points(label: str, text: str) -> int:
    t = (text or "").strip()
    if label == "Summary":
        return 1 if 0 < len(t) <= 180 else 0
    if label == "Description":
        if len(t) >= 400:
            return 3
        if len(t) >= 150:
            return 2
        return 1 if len(t) >= 40 else 0
    if label in ("Success Criteria", "Acceptance Criteria"):
        if len(t) >= 120:
            return 3
        if len(t) >= 60:
            return 2
        return 1 if t else 0
    # Value Statement
    return 1 if len(t) >= 30 else 0


def _score_issue(issue: Dict[str, Any], cfg: Dict[str, Any], engine: str, model_points: Optional[Dict[str, int]] = None) -> Dict[str, Any]:
    itype = issue["type"]
    spec = _criteria_spec(itype)
    rows: List[List[Any]] = []
    total = 0
    maximum = 0
    for label, field_key, mx in spec:
        if not _readable(field_key, cfg):
            continue
        pts = _rule_points(label, issue.get("fields", {}).get(field_key, ""))
        if model_points is not None and label in model_points:
            try:
                pts = max(0, min(mx, int(model_points[label])))
            except (TypeError, ValueError):
                pass
        rows.append([label, pts, mx])
        total += pts
        maximum += mx
    score = int(total / maximum * 5) if maximum else 0
    return {"score": score, "criteria": rows, "engine": engine}


def _score_batch(issues: List[Dict[str, Any]], cfg: Dict[str, Any]) -> None:
    """Attach score/criteria to each issue, using Gemini when available
    (cached by key+updated) and deterministic rules otherwise."""
    to_score = []
    for issue in issues:
        cache_key = f"{issue['key']}:{issue.get('updated', '')}"
        cached = _SCORE_CACHE.get(cache_key)
        if cached:
            issue["score"] = cached["score"]
            issue["criteria"] = cached["criteria"]
            issue["engine"] = cached["engine"]
        else:
            to_score.append((cache_key, issue))

    if not to_score:
        return

    model_points: Dict[str, Dict[str, int]] = {}
    engine = "rules"
    if _gemini_ready():
        try:
            payload = [
                {
                    "key": i["key"],
                    "type": i["type"],
                    "summary": i.get("fields", {}).get("summary") or i.get("summary", ""),
                    "description": i.get("fields", {}).get("description", ""),
                    "successCriteria": i.get("fields", {}).get("successCriteria", ""),
                    "value": i.get("fields", {}).get("value", ""),
                }
                for _, i in to_score
            ]
            system = (
                "You are a Jira backlog quality auditor. Score each issue against the rubric. "
                "Respond ONLY with JSON: an array of {\"key\": string, \"points\": object} where points maps "
                "criterion label -> integer points. Use exactly these labels when applicable: "
                "Summary, Description, Success Criteria (or Acceptance Criteria for stories), Value Statement."
            )
            user = _RUBRIC_TEXT + "\n\nIssues JSON:\n" + json.dumps(payload, ensure_ascii=False)
            parsed = _gemini_json(system, user)
            if isinstance(parsed, dict):
                parsed = parsed.get("issues") or parsed.get("scores") or []
            for entry in parsed:
                if isinstance(entry, dict) and entry.get("key") is not None:
                    model_points[str(entry["key"])] = entry.get("points") or {}
            engine = "gemini"
        except HTTPException:
            raise
        except Exception as exc:  # noqa: BLE001 - fall back to rules on any AI failure
            print(f"[jira_api] Gemini scoring failed, using rules: {exc}")
            engine = "rules"
            model_points = {}

    for cache_key, issue in to_score:
        result = _score_issue(issue, cfg, engine, model_points.get(issue["key"]))
        issue["score"] = result["score"]
        issue["criteria"] = result["criteria"]
        issue["engine"] = result["engine"]
        if len(_SCORE_CACHE) > 500:
            _SCORE_CACHE.clear()
        _SCORE_CACHE[cache_key] = {"score": result["score"], "criteria": result["criteria"], "engine": result["engine"]}


# ---------------------------------------------------------------------------
# Issue mapping: Jira REST -> StoryForge row shape
# ---------------------------------------------------------------------------

_LIST_FIELDS = "summary,status,assignee,updated,labels,issuetype,description"


def _field_list(cfg: Dict[str, Any]) -> str:
    fields = _LIST_FIELDS
    if cfg["cf_success"]:
        fields += "," + cfg["cf_success"]
    if cfg["cf_value"]:
        fields += "," + cfg["cf_value"]
    return fields


def _marker(labels: List[str]) -> str:
    for label in labels or []:
        if label.startswith("ai-"):
            return label
    return ""


def _type_label(raw_type: str, cfg: Dict[str, Any], module: Optional[str] = None) -> str:
    if module == "epics":
        return "Epic"
    if module == "features":
        return "Feature"
    if module == "stories":
        return "Story"
    if raw_type == cfg["type_epic"]:
        return "Epic"
    if raw_type == cfg["type_feature"]:
        return "Feature"
    return "Story"


def _map_issue(raw: Dict[str, Any], cfg: Dict[str, Any], module: Optional[str] = None) -> Dict[str, Any]:
    f = raw.get("fields") or {}
    labels = f.get("labels") or []
    itype = _type_label((f.get("issuetype") or {}).get("name", ""), cfg, module)
    description = _field_to_text(f.get("description"))
    fields = {
        "summary": f.get("summary") or "",
        "description": description,
        "successCriteria": _field_to_text(f.get(cfg["cf_success"])) if cfg["cf_success"] else "",
        "value": _field_to_text(f.get(cfg["cf_value"])) if cfg["cf_value"] else "",
    }
    updated = (f.get("updated") or "")[:16].replace("T", " ")
    return {
        "key": raw.get("key", ""),
        "type": itype,
        "status": (f.get("status") or {}).get("name", "") or "Backlog",
        "assignee": (f.get("assignee") or {}).get("displayName") or "Unassigned",
        "updated": updated,
        "summary": f.get("summary") or "",
        "labels": labels,
        "marker": _marker(labels),
        "fields": fields,
        "before": None,
        "score": 0,
        "criteria": [],
    }


# ---------------------------------------------------------------------------
# JQL search (new /search/jql endpoint with legacy /search fallback)
# ---------------------------------------------------------------------------


def _search(client: httpx.Client, cfg: Dict[str, Any], jql: str, max_results: int = 100) -> List[Dict[str, Any]]:
    params = {"jql": jql, "fields": _field_list(cfg), "maxResults": str(max_results)}
    resp = client.get("/rest/api/3/search/jql", params=params)
    if resp.status_code in (404, 405, 410):
        resp = client.get("/rest/api/3/search", params=params)
    if resp.status_code >= 400:
        raise HTTPException(status_code=502, detail="Jira search failed: " + _jira_detail(resp))
    data = resp.json()
    issues = list(data.get("issues") or [])
    # Follow pagination on the new endpoint (max 5 pages — backlog views are small).
    token = data.get("nextPageToken")
    pages = 1
    while token and pages < 5:
        params["nextPageToken"] = token
        resp = client.get("/rest/api/3/search/jql", params=params)
        if resp.status_code >= 400:
            break
        page = resp.json()
        issues.extend(page.get("issues") or [])
        token = page.get("nextPageToken")
        pages += 1
    return issues


def _default_jql(module: str, cfg: Dict[str, Any], status: str = "", assignee: str = "") -> str:
    type_name = {"epics": cfg["type_epic"], "features": cfg["type_feature"], "stories": cfg["type_story"]}[module]
    jql = f'project = {cfg["project"]} AND issuetype = "{type_name}"'
    if status:
        jql += f' AND status = "{status}"'
    if assignee:
        jql += f' AND assignee = "EMPTY"' if assignee == "Unassigned" else f' AND assignee = "{assignee}"'
    return jql + " ORDER BY updated DESC"


# ---------------------------------------------------------------------------
# Payloads
# ---------------------------------------------------------------------------


class StatusTest(BaseModel):
    pass


class PolishPayload(BaseModel):
    issue: Dict[str, Any]
    fields: Dict[str, bool] = {}
    extra: str = ""
    template: str = ""


class GeneratePayload(BaseModel):
    kind: str  # createEpic | split | stories
    issue: Optional[Dict[str, Any]] = None
    requirement: str = ""
    extra: str = ""


class WritePolishPayload(BaseModel):
    fields: Dict[str, Any] = {}
    label: str = ""


class CreateIssuePayload(BaseModel):
    issuetype: str  # epic | feature | story
    summary: str
    description: str = ""
    successCriteria: str = ""
    value: str = ""
    labels: List[str] = []
    parent: Optional[str] = None
    assignee: str = ""


# ---------------------------------------------------------------------------
# GET /jira/status
# ---------------------------------------------------------------------------


@router.get("/jira/status")
def jira_status(test: int = 0, _=Depends(require_api_key)):
    cfg = _cfg()
    out: Dict[str, Any] = {
        "mode": "live" if cfg["configured"] else "mock",
        "configured": cfg["configured"],
        "missing": cfg["missing"],
        "baseUrl": cfg["base"] or None,
        "email": cfg["email"] or None,
        "projectKey": cfg["project"],
        "issuetypes": {
            "epic": cfg["type_epic"],
            "feature": cfg["type_feature"],
            "story": cfg["type_story"],
        },
        "fieldsMapped": {"successCriteria": bool(cfg["cf_success"]), "value": bool(cfg["cf_value"])},
        "gemini": _gemini_ready(),
        "geminiModel": _gemini_model_name() if _gemini_ready() else None,
    }
    if test and cfg["configured"]:
        try:
            with _client(cfg) as client:
                resp = client.get("/rest/api/3/myself")
            if resp.status_code < 400:
                me = resp.json()
                out["valid"] = True
                out["who"] = {
                    "email": me.get("emailAddress"),
                    "name": me.get("displayName"),
                    "accountId": me.get("accountId"),
                }
            else:
                out["valid"] = False
                out["error"] = _jira_detail(resp)
        except httpx.HTTPError as exc:
            out["valid"] = False
            out["error"] = f"Cannot reach Jira: {exc}"
    return out


# ---------------------------------------------------------------------------
# POST /jira/config — save credentials from the Connections sheet
# ---------------------------------------------------------------------------


class ConfigPayload(BaseModel):
    jiraBaseUrl: Optional[str] = None
    jiraEmail: Optional[str] = None
    jiraApiToken: Optional[str] = None
    jiraProjectKey: Optional[str] = None
    figmaToken: Optional[str] = None
    figmaFile: Optional[str] = None


_ENV_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
_CONFIG_KEYS = {
    "jiraBaseUrl": "JIRA_BASE_URL",
    "jiraEmail": "JIRA_EMAIL",
    "jiraApiToken": "JIRA_API_TOKEN",
    "jiraProjectKey": "JIRA_PROJECT_KEY",
    "figmaToken": "FIGMA_TOKEN",
    "figmaFile": "FIGMA_DEFAULT_FILE",
}


def _set_env(name: str, value: str) -> None:
    """Apply a config change live (os.environ) and persist it to backend/.env.

    Only the matching KEY= line is rewritten; every other line (other secrets
    included) is preserved byte-for-byte. Empty values are never written.
    """
    value = value.strip()
    if not value:
        return
    os.environ[name] = value
    try:
        with open(_ENV_FILE, "r", encoding="utf-8") as fh:
            lines = fh.read().splitlines()
    except OSError:
        lines = []
    out, replaced = [], False
    for line in lines:
        if line.split("=", 1)[0].strip() == name:
            out.append(f"{name}={value}")
            replaced = True
        else:
            out.append(line)
    if not replaced:
        if out and out[-1].strip():
            out.append("")
        out.append(f"{name}={value}")
    try:
        with open(_ENV_FILE, "w", encoding="utf-8", newline="\n") as fh:
            fh.write("\n".join(out) + "\n")
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"Applied in memory, but .env write failed: {exc}")


@router.post("/jira/config")
def jira_save_config(payload: ConfigPayload, _=Depends(require_api_key)):
    """Write credentials from the Connections sheet to backend/.env + apply live.

    Empty/None fields are ignored (never wipe an existing key). The response
    mirrors GET /jira/status and never includes secret values.
    """
    saved = []
    for attr, env_name in _CONFIG_KEYS.items():
        val = getattr(payload, attr)
        if val is not None and val.strip():
            _set_env(env_name, val)
            saved.append(env_name)
    out = jira_status(0)
    out["saved"] = saved
    out["figmaConfigured"] = bool(_env("FIGMA_TOKEN"))
    return out


# ---------------------------------------------------------------------------
# GET /jira/issues?module=all|epics|features|stories[&jql=][&status=][&assignee=]
# ---------------------------------------------------------------------------


@router.get("/jira/issues")
def jira_issues(
    module: str = "epics",
    jql: str = "",
    status: str = "",
    assignee: str = "",
    _=Depends(require_api_key),
):
    cfg = _require_live()
    modules = ["epics", "features", "stories"] if module == "all" else [module]
    for m in modules:
        if m not in ("epics", "features", "stories"):
            raise HTTPException(status_code=400, detail=f"unknown module '{m}'")

    out: Dict[str, Any] = {"mode": "live"}
    with _client(cfg) as client:
        for m in modules:
            query = jql if (jql and module != "all") else _default_jql(m, cfg, status, assignee)
            raw_issues = _search(client, cfg, query)
            mapped = [_map_issue(r, cfg, m) for r in raw_issues]
            _score_batch(mapped, cfg)
            out[m] = mapped
    return out


# ---------------------------------------------------------------------------
# GET /jira/issue/{key}  (scorecard detail)
# ---------------------------------------------------------------------------


@router.get("/jira/issue/{issue_key}")
def jira_issue(issue_key: str, _=Depends(require_api_key)):
    cfg = _require_live()
    with _client(cfg) as client:
        resp = client.get(f"/rest/api/3/issue/{issue_key}", params={"fields": _field_list(cfg)})
        if resp.status_code >= 400:
            raise HTTPException(status_code=502, detail=f"Jira fetch failed: {_jira_detail(resp)}")
        raw = resp.json()
    issue = _map_issue(raw, cfg, None)
    _score_batch([issue], cfg)
    return {"mode": "live", "issue": issue}


# ---------------------------------------------------------------------------
# POST /jira/ai/polish — Gemini refinement proposal (wizard draft step)
# ---------------------------------------------------------------------------


@router.post("/jira/ai/polish")
def jira_ai_polish(payload: PolishPayload, _=Depends(require_api_key)):
    _require_live()
    issue = payload.issue
    fields = issue.get("fields") or {}
    current = {
        "key": issue.get("key"),
        "type": issue.get("type"),
        "summary": fields.get("summary") or issue.get("summary", ""),
        "description": fields.get("description", ""),
        "successCriteria": fields.get("successCriteria", ""),
        "value": fields.get("value", ""),
        "status": issue.get("status", ""),
        "score": issue.get("score"),
    }
    selected = [k for k, v in (payload.fields or {}).items() if v] or ["summary", "description", "successCriteria", "value"]

    system = (
        "You are a senior product manager rewriting Jira backlog items to a publication-ready standard. "
        "Restructure with clear sections (Context, Problem Statement, Scope Inclusions, Out of Scope) where useful, "
        "make acceptance criteria testable, and keep the original intent. "
        "Respond ONLY with a JSON object with keys: summary, description, successCriteria, value "
        "(plain text, newline separated; no markdown fences)."
    )
    user = (
        f"Current Jira issue ({current['type']}, score {current['score']}/5):\n"
        + json.dumps(current, ensure_ascii=False)
        + f"\n\nFields to rewrite: {', '.join(selected)}"
        + (f"\nExtra instructions from the user: {payload.extra}" if payload.extra else "")
        + (f"\nSaved template to apply: {payload.template}" if payload.template else "")
        + "\n\nReturn the rewritten fields as JSON."
    )
    parsed = _gemini_json(system, user)
    if not isinstance(parsed, dict):
        raise HTTPException(status_code=502, detail="Model returned unexpected JSON for polish proposal")

    result_fields: Dict[str, str] = {}
    for key in ("summary", "description", "successCriteria", "value"):
        value = parsed.get(key)
        if isinstance(value, str) and value.strip():
            result_fields[key] = value.strip()
    missing = [k for k in selected if k not in result_fields]
    if missing:
        raise HTTPException(status_code=502, detail=f"Model omitted required fields: {', '.join(missing)}")

    return {"mode": "live", "proposal": {"score": 5, "fields": result_fields}}


# ---------------------------------------------------------------------------
# POST /jira/ai/generate — Gemini epic / features / stories draft
# ---------------------------------------------------------------------------


@router.post("/jira/ai/generate")
def jira_ai_generate(payload: GeneratePayload, _=Depends(require_api_key)):
    _require_live()
    kind = payload.kind
    if kind not in ("createEpic", "split", "stories"):
        raise HTTPException(status_code=400, detail=f"unknown kind '{kind}'")

    if kind == "createEpic":
        requirement = (payload.requirement or "").strip()
        if len(requirement) < 5:
            raise HTTPException(status_code=400, detail="Requirement must be at least 5 characters")
        system = (
            "You are a senior product manager drafting a Jira Epic from a plain-language requirement. "
            "Respond ONLY with JSON: {title, description, successCriteria, value}. "
            "description uses plain text with newline-separated sections "
            "(Context, Problem Statement, Scope, Out of Scope); successCriteria is a newline list of testable items; "
            "value is one concise benefit statement. No markdown fences."
        )
        user = f"Requirement:\n{requirement}" + (f"\nExtra instructions: {payload.extra}" if payload.extra else "")
        parsed = _gemini_json(system, user)
        if not isinstance(parsed, dict) or not parsed.get("title") or not parsed.get("description"):
            raise HTTPException(status_code=502, detail="Model returned unexpected JSON for epic draft")
        epic = {
            "score": 5,
            "title": str(parsed["title"]).strip(),
            "description": str(parsed["description"]).strip(),
            "successCriteria": str(parsed.get("successCriteria") or "").strip(),
            "value": str(parsed.get("value") or "").strip(),
        }
        return {"mode": "live", "epic": epic}

    issue = payload.issue or {}
    fields = issue.get("fields") or {}
    current = {
        "key": issue.get("key"),
        "type": issue.get("type"),
        "summary": fields.get("summary") or issue.get("summary", ""),
        "description": fields.get("description", ""),
        "successCriteria": fields.get("successCriteria", ""),
        "value": fields.get("value", ""),
    }

    if kind == "split":
        system = (
            "You decompose a Jira Epic into 3-6 independently releasable Features. "
            "Respond ONLY with JSON: {\"features\": [{title, value, successCriteria}]}. "
            "successCriteria is one testable sentence. No markdown fences."
        )
        user = json.dumps(current, ensure_ascii=False) + (
            f"\nExtra instructions: {payload.extra}" if payload.extra else ""
        )
        parsed = _gemini_json(system, user)
        items = parsed.get("features") if isinstance(parsed, dict) else parsed
        if isinstance(parsed, list):
            items = parsed
        if not isinstance(items, list) or not items:
            raise HTTPException(status_code=502, detail="Model returned unexpected JSON for feature split")
        features = [
            {
                "title": str(it.get("title") or "").strip(),
                "value": str(it.get("value") or "").strip(),
                "successCriteria": str(it.get("successCriteria") or "").strip(),
            }
            for it in items
            if isinstance(it, dict) and str(it.get("title") or "").strip()
        ]
        if not features:
            raise HTTPException(status_code=502, detail="Model returned no features")
        return {"mode": "live", "features": features}

    # stories
    system = (
        "You break a Jira Feature into 4-8 sprint-ready Stories. "
        "Respond ONLY with JSON: {\"stories\": [{title, points, story, ac}]}. "
        "story is a full user story sentence; ac is Gherkin acceptance criteria as a newline list "
        "of '# *Scenario*' + Given/When/Then blocks; points is an integer 1-8. No markdown fences."
    )
    user = json.dumps(current, ensure_ascii=False) + (
        f"\nExtra instructions: {payload.extra}" if payload.extra else ""
    )
    parsed = _gemini_json(system, user)
    items = parsed.get("stories") if isinstance(parsed, dict) else parsed
    if isinstance(parsed, list):
        items = parsed
    if not isinstance(items, list) or not items:
        raise HTTPException(status_code=502, detail="Model returned unexpected JSON for story breakdown")
    stories = []
    for it in items:
        if not isinstance(it, dict) or not str(it.get("story") or it.get("title") or "").strip():
            continue
        try:
            points = int(it.get("points") or 3)
        except (TypeError, ValueError):
            points = 3
        stories.append(
            {
                "title": str(it.get("title") or it.get("story")).strip()[:120],
                "points": max(1, min(8, points)),
                "story": str(it.get("story") or "").strip(),
                "ac": str(it.get("ac") or it.get("acceptanceCriteria") or "").strip(),
            }
        )
    if not stories:
        raise HTTPException(status_code=502, detail="Model returned no stories")
    return {"mode": "live", "stories": stories}


# ---------------------------------------------------------------------------
# POST /jira/issue/{key}/polish — write selected fields back + marker label
# ---------------------------------------------------------------------------


def _put_fields(client: httpx.Client, cfg: Dict[str, Any], issue_key: str, fields: Dict[str, Any], label: str) -> None:
    def build(use_adf_for_cf: bool) -> Dict[str, Any]:
        body: Dict[str, Any] = {"fields": {}, "update": {}}
        if "summary" in fields:
            body["fields"]["summary"] = fields["summary"]
        if "description" in fields:
            body["fields"]["description"] = text_to_adf(fields["description"])
        for cf_key, text in ((cfg["cf_success"], fields.get("successCriteria")), (cfg["cf_value"], fields.get("value"))):
            if cf_key and text:
                body["fields"][cf_key] = text_to_adf(text) if use_adf_for_cf else text
        if label:
            body["update"]["labels"] = [{"add": label}]
        return body

    resp = client.put(f"/rest/api/3/issue/{issue_key}", json=build(False))
    if resp.status_code >= 400:
        detail = _jira_detail(resp)
        if resp.status_code == 400 and ("customfield" in detail.lower() or "invalid field" in detail.lower() or "adt" in detail.lower()):
            # Rich-text custom fields need ADF instead of a plain string — retry once.
            resp = client.put(f"/rest/api/3/issue/{issue_key}", json=build(True))
            detail = _jira_detail(resp)
        if resp.status_code >= 400:
            raise HTTPException(status_code=502, detail=f"Jira write failed: {detail}")


@router.post("/jira/issue/{issue_key}/polish")
def jira_write_polish(issue_key: str, payload: WritePolishPayload, _=Depends(require_api_key)):
    cfg = _require_live()
    fields = {k: v for k, v in (payload.fields or {}).items() if isinstance(v, str) and v.strip()}
    warnings: List[str] = []
    if fields.get("successCriteria") and not cfg["cf_success"]:
        warnings.append("successCriteria skipped — set JIRA_FIELD_SUCCESS_CRITERIA to map a custom field")
        fields.pop("successCriteria")
    if fields.get("value") and not cfg["cf_value"]:
        warnings.append("value skipped — set JIRA_FIELD_VALUE to map a custom field")
        fields.pop("value")
    if not fields and not payload.label:
        raise HTTPException(status_code=400, detail="nothing to write")

    with _client(cfg) as client:
        _put_fields(client, cfg, issue_key, fields, payload.label)
        # Re-fetch + re-score so the client gets the real before -> after delta.
        resp = client.get(f"/rest/api/3/issue/{issue_key}", params={"fields": _field_list(cfg)})
        if resp.status_code >= 400:
            raise HTTPException(status_code=502, detail=f"Jira re-fetch failed: {_jira_detail(resp)}")
        issue = _map_issue(resp.json(), cfg, None)
    _score_batch([issue], cfg)
    return {
        "mode": "live",
        "ok": True,
        "key": issue_key,
        "score": issue["score"],
        "criteria": issue["criteria"],
        "engine": issue.get("engine"),
        "fields": {k: issue["fields"].get(k, "") for k in fields},
        "warnings": warnings,
    }


# ---------------------------------------------------------------------------
# POST /jira/issue — create epic / feature / story
# ---------------------------------------------------------------------------


def _resolve_account_id(client: httpx.Client, cfg: Dict[str, Any], display_name: str) -> Optional[str]:
    if cfg["assignee_account"]:
        return cfg["assignee_account"]
    if not display_name or display_name == "Unassigned":
        return None
    try:
        resp = client.get(
            "/rest/api/3/user/assignable/search",
            params={"project": cfg["project"], "query": display_name, "maxResults": "5"},
        )
        if resp.status_code < 400:
            for user in resp.json() or []:
                if (user.get("displayName") or "").lower() == display_name.lower():
                    return user.get("accountId")
    except httpx.HTTPError:
        pass
    return None


@router.post("/jira/issue")
def jira_create_issue(payload: CreateIssuePayload, _=Depends(require_api_key)):
    cfg = _require_live()
    type_key = payload.issuetype.lower()
    if type_key == "epic":
        type_name = cfg["type_epic"]
    elif type_key == "feature":
        type_name = cfg["type_feature"]
    elif type_key == "story":
        type_name = cfg["type_story"]
    else:
        raise HTTPException(status_code=400, detail=f"unknown issuetype '{payload.issuetype}'")

    warnings: List[str] = []
    if payload.successCriteria and not cfg["cf_success"]:
        warnings.append("successCriteria not stored — set JIRA_FIELD_SUCCESS_CRITERIA to map a custom field")
    if payload.value and not cfg["cf_value"]:
        warnings.append("value not stored — set JIRA_FIELD_VALUE to map a custom field")

    with _client(cfg) as client:
        account = _resolve_account_id(client, cfg, payload.assignee) if payload.assignee else None
        if payload.assignee and payload.assignee != "Unassigned" and not account:
            warnings.append(f"assignee '{payload.assignee}' not resolved — created unassigned")

        include_parent = bool(payload.parent)
        use_adf_for_cf = False

        def build() -> Dict[str, Any]:
            fields: Dict[str, Any] = {
                "project": {"key": cfg["project"]},
                "issuetype": {"name": type_name},
                "summary": payload.summary,
                "description": text_to_adf(payload.description or payload.summary),
                "labels": payload.labels or [],
            }
            if include_parent:
                fields["parent"] = {"key": payload.parent}
            if account:
                fields["assignee"] = {"accountId": account}
            for cf_key, text in (
                (cfg["cf_success"], payload.successCriteria),
                (cfg["cf_value"], payload.value),
            ):
                if cf_key and text:
                    fields[cf_key] = text_to_adf(text) if use_adf_for_cf else text
            return fields

        # Attempt, then apply targeted fixes for the two most common Jira 400s:
        # rejected parent links (type has no hierarchy) and rich-text custom
        # fields that need ADF instead of a plain string.
        resp = client.post("/rest/api/3/issue", json={"fields": build()})
        detail = _jira_detail(resp) if resp.status_code >= 400 else ""
        low = detail.lower()
        if resp.status_code >= 400 and "parent" in low and include_parent:
            include_parent = False
            warnings.append("parent link rejected by Jira — created without hierarchy link")
            resp = client.post("/rest/api/3/issue", json={"fields": build()})
            detail = _jira_detail(resp) if resp.status_code >= 400 else ""
            low = detail.lower()
        if resp.status_code >= 400 and resp.status_code == 400 and ("customfield" in low or "invalid field" in low):
            use_adf_for_cf = True
            resp = client.post("/rest/api/3/issue", json={"fields": build()})
            detail = _jira_detail(resp) if resp.status_code >= 400 else ""
        if resp.status_code >= 400:
            raise HTTPException(status_code=502, detail=f"Jira create failed: {detail}")
        new_key = resp.json().get("key", "")

    return {"mode": "live", "key": new_key, "warnings": warnings}
