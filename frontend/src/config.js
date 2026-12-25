import axios from "axios";

// Central API configuration for the frontend.
// Backend URL resolution order:
//   1. ?api=<url> query param (persisted on first load, then stripped)
//   2. localStorage override (set via the header's API editor)
//   3. VITE_API_URL (build-time env var, set in Netlify / .env)
//   4. http://localhost:8000 (local dev)
// VITE_API_KEY is build-time only and never changes across redeploys.

const LS_KEY = "firstkut_api_url";

function normalizeUrl(url) {
  return (url || "").trim().replace(/\/+$/, "");
}

function readQueryUrl() {
  try {
    return normalizeUrl(new URLSearchParams(window.location.search).get("api"));
  } catch {
    return "";
  }
}

function readStoredUrl() {
  try {
    return normalizeUrl(localStorage.getItem(LS_KEY));
  } catch {
    return "";
  }
}

function resolveApiUrl() {
  const fromQuery = readQueryUrl();
  if (fromQuery) {
    try {
      localStorage.setItem(LS_KEY, fromQuery);
      const url = new URL(window.location.href);
      url.searchParams.delete("api");
      window.history.replaceState({}, "", url);
    } catch {
      /* ignore */
    }
    return fromQuery;
  }
  const stored = readStoredUrl();
  if (stored) return stored;
  return normalizeUrl(import.meta.env.VITE_API_URL || "http://localhost:8000");
}

export const API = resolveApiUrl();
export const API_KEY = (import.meta.env.VITE_API_KEY || "").trim();

// Merge the shared API key (when the backend requires one) into request headers.
export function apiHeaders(extra = {}) {
  return API_KEY ? { ...extra, "x-api-key": API_KEY } : { ...extra };
}

// Verify a backend URL via /health, then persist it as the runtime override.
// Returns { ok: true } or { ok: false, error }.
export async function saveApiUrl(url) {
  const target = normalizeUrl(url);
  if (!/^https?:\/\/.+/.test(target)) {
    return { ok: false, error: "URL must start with http:// or https://" };
  }
  try {
    const res = await axios.get(`${target}/health`, { timeout: 10000 });
    if (!res.data || res.data.status !== "ok") {
      return { ok: false, error: `Health check failed: ${JSON.stringify(res.data)}` };
    }
  } catch (e) {
    return {
      ok: false,
      error: `Health check failed: ${e.response ? `HTTP ${e.response.status}` : e.message}`,
    };
  }
  try {
    localStorage.setItem(LS_KEY, target);
  } catch {
    return { ok: false, error: "Browser blocked localStorage; cannot persist URL" };
  }
  return { ok: true };
}

// Poll a backend job until it finishes. onUpdate receives every intermediate
// snapshot so the UI can render live stage progress.
// Resilient to transient network blips (e.g. a pod sleeping/waking): retries
// with backoff before giving up, so a run is not killed by one failed poll.
export async function pollJob(
  jobId,
  onUpdate,
  { intervalMs = 1500, maxAttempts = 600, shouldStop } = {},
) {
  const cancelledError = () => {
    const err = new Error("Job cancelled");
    err.cancelled = true;
    return err;
  };
  let consecutiveFailures = 0;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (shouldStop?.()) throw cancelledError();
    try {
      const res = await axios.get(`${API}/api/jobs/${jobId}`, {
        headers: apiHeaders(),
        timeout: 30000,
      });
      consecutiveFailures = 0;
      const job = res.data;
      if (onUpdate) onUpdate(job);

      if (job.status === "completed") return job;
      if (job.status === "failed") {
        // T4: attach the job snapshot so callers can surface partial results.
        const err = new Error(job.error || "Job failed on the server");
        err.job = job;
        throw err;
      }
    } catch (err) {
      // Job-level failure / cancellation: rethrow immediately.
      if (!err?.isAxiosError) throw err;
      consecutiveFailures += 1;
      if (consecutiveFailures >= 5) throw err;
      // Exponential-ish backoff: 1.5s, 3s, 6s, 12s
      await new Promise((resolve) => setTimeout(resolve, intervalMs * Math.pow(2, consecutiveFailures - 1)));
      continue;
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error("Job timed out while polling for results");
}

export async function cancelJob(jobId) {
  try {
    const res = await axios.post(`${API}/api/jobs/${jobId}/cancel`, {}, {
      headers: apiHeaders(),
      timeout: 10000,
    });
    return res.data;
  } catch {
    return null;
  }
}

// Lightweight boot-time health probe. Returns { ok, data?, error? }.
export async function checkHealth() {
  try {
    const res = await axios.get(`${API}/health`, { timeout: 8000 });
    if (res.data && res.data.status === "ok") return { ok: true, data: res.data };
    return { ok: false, error: "Unexpected health response" };
  } catch (err) {
    return { ok: false, error: err.response ? `HTTP ${err.response.status}` : err.message };
  }
}

// ── T7 model settings ────────────────────────────────────────────────────────
export async function fetchModelSettings() {
  const res = await axios.get(`${API}/api/settings/model`, { headers: apiHeaders(), timeout: 15000 });
  return res.data;
}

export async function saveModelSettings({ codeModel, provider = "gemini" }) {
  const res = await axios.put(
    `${API}/api/settings/model`,
    { code_model: codeModel, provider },
    { headers: apiHeaders(), timeout: 15000 },
  );
  return res.data;
}

export async function resetModelSettings() {
  const res = await axios.delete(`${API}/api/settings/model`, { headers: apiHeaders(), timeout: 15000 });
  return res.data;
}

// ── T6 knowledge base query ─────────────────────────────────────────────────
export async function searchKb({ query, collection = "documents_kb", topK = 5 }) {
  const res = await axios.post(
    `${API}/api/kb/search`,
    { query, collection, top_k: topK },
    { headers: apiHeaders(), timeout: 30000 },
  );
  return res.data;
}

// ── T3 project / scaffold API helpers ───────────────────────────────────────
export async function fetchProjectFiles(projectId) {
  const res = await axios.get(`${API}/api/projects/${projectId}/files`, { headers: apiHeaders(), timeout: 20000 });
  return res.data;
}

export async function fetchProjectFile(projectId, path, { original = false } = {}) {
  const res = await axios.get(`${API}/api/projects/${projectId}/file`, {
    params: original ? { path, original: true } : { path },
    headers: apiHeaders(),
    timeout: 20000,
  });
  return res.data;
}

export async function saveProjectFile(projectId, path, content) {
  const res = await axios.put(
    `${API}/api/projects/${projectId}/file`,
    { content },
    { params: { path }, headers: apiHeaders(), timeout: 20000 },
  );
  return res.data;
}

// Binary project files (images) require the API key header, so fetch as a blob
// and let the caller build/revoke an object URL.
export async function fetchProjectBlob(projectId, path) {
  const res = await axios.get(`${API}/api/projects/${projectId}/file`, {
    params: { path },
    headers: apiHeaders(),
    responseType: "blob",
    timeout: 30000,
  });
  return URL.createObjectURL(res.data);
}

// Trigger a browser download for a text file (edited scaffold reflected because
// it reads the current editor content).
export function downloadTextFile(filename, content) {
  const blob = new Blob([content ?? ""], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function projectFileUrl(projectId, path) {
  // Images are fetched with headers; build a blob URL via axios when needed.
  return `${API}/api/projects/${projectId}/file?path=${encodeURIComponent(path)}`;
}

export function scaffoldZipUrl(projectId) {
  return `${API}/api/projects/${projectId}/scaffold.zip`;
}

export async function downloadScaffoldZip(projectId) {
  const res = await axios.get(scaffoldZipUrl(projectId), {
    headers: apiHeaders(),
    responseType: "blob",
    timeout: 60000,
  });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${projectId}-scaffold.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
