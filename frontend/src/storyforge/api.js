/* =============================================================================
   StoryForge <-> backend /jira/* proxy (backend/jira_api.py).
   The browser only ever talks to our FastAPI backend (X-API-Key via
   config.apiHeaders()); Jira + Gemini credentials stay server-side.
   When GET /jira/status reports mode:"mock" the app keeps its built-in
   mock DB — StoryForgeApp decides, components branch on ctx.live.
   ============================================================================= */
import { API, apiHeaders } from "../config";

async function sfFetch(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: apiHeaders(body !== undefined ? { "Content-Type": "application/json" } : {}),
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new Error(`Cannot reach backend at ${API} (${e.message || "network error"})`);
  }
  const raw = await res.text();
  let data = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const detail = data && data.detail;
    throw new Error(typeof detail === "string" ? detail : `${method} ${path} failed (HTTP ${res.status})`);
  }
  return data;
}

function qs(params) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v) sp.set(k, v);
  });
  const s = sp.toString();
  return s ? `?${s}` : "";
}

/* GET /jira/status[?test=1] — mode/config (+ live auth check when test=1) */
export function jiraStatus(test = false) {
  return sfFetch(`/jira/status${test ? "?test=1" : ""}`);
}

/* POST /jira/config — persist credentials from the Connections sheet
   (written to backend/.env server-side and applied live; secrets are
   never echoed back) */
export function jiraSaveConfig(cfg) {
  return sfFetch("/jira/config", { method: "POST", body: cfg });
}

/* GET /jira/issues?module=all|epics|features|stories[&jql=][&status=][&assignee=] */
export function jiraIssues({ module = "all", jql = "", status = "", assignee = "" } = {}) {
  return sfFetch(`/jira/issues${qs({ module, jql, status, assignee })}`);
}

/* GET /jira/issue/{key} — single issue incl. scorecard criteria */
export function jiraIssue(key) {
  return sfFetch(`/jira/issue/${encodeURIComponent(key)}`);
}

/* POST /jira/ai/polish — Gemini refinement proposal for an existing issue */
export function jiraAiPolish(payload) {
  return sfFetch("/jira/ai/polish", { method: "POST", body: payload });
}

/* POST /jira/ai/generate — Gemini epic / features / stories draft */
export function jiraAiGenerate(payload) {
  return sfFetch("/jira/ai/generate", { method: "POST", body: payload });
}

/* POST /jira/issue/{key}/polish — write fields back + marker label, re-scored */
export function jiraWritePolish(key, payload) {
  return sfFetch(`/jira/issue/${encodeURIComponent(key)}/polish`, { method: "POST", body: payload });
}

/* POST /jira/issue — create epic / feature / story (parent-linked, best effort) */
export function jiraCreateIssue(payload) {
  return sfFetch("/jira/issue", { method: "POST", body: payload });
}
