import React, { useState } from "react";
import { useSF } from "./SFCtx";
import { Sheet } from "./Sheet";
import { TEMPLATES } from "./data";
import { jiraStatus } from "./api";

/* Connections dialog — shows the backend's real /jira/status (credentials are
   configured in backend/.env and never reach the browser; the Test button
   runs a live auth check server-side via ?test=1). */
export function ConnectionsSheet() {
  const { closeModal, toast, live, jira } = useSF();
  const [testing, setTesting] = useState(false);
  const [lastTest, setLastTest] = useState(null);

  const test = async () => {
    setTesting(true);
    try {
      const s = await jiraStatus(true);
      setLastTest(s);
      if (s.mode === "mock") {
        toast("Jira not configured", `Set ${((s.missing || []).join(", ") || "JIRA_*")} in backend/.env`, "err");
      } else if (s.valid) {
        toast("Connection test passed", `${s.who.name} · ${s.baseUrl}`, "ok");
      } else {
        toast("Connection test failed", s.error || "Jira rejected the credentials", "err");
      }
    } catch (e) {
      toast("Connection test failed", e.message, "err");
    } finally {
      setTesting(false);
    }
  };

  const cfg = lastTest || jira || {};
  const site = cfg.baseUrl || "— not configured (JIRA_BASE_URL)";
  const email = (cfg.who && cfg.who.email) || (live ? "— run Test to verify (JIRA_EMAIL)" : "—");
  const mapped = cfg.fieldsMapped || {};
  const jiraPill = !live ? (
    <span className="pill warn" style={{ float: "right" }}>
      Mock mode
    </span>
  ) : cfg.valid === false ? (
    <span className="pill bad" style={{ float: "right" }}>
      Test failed ✕
    </span>
  ) : (
    <span className="pill good" style={{ float: "right" }}>
      {cfg.valid ? "Connected ●" : "Configured ●"}
    </span>
  );

  return (
    <Sheet
      title="Connections"
      sub={live ? "credentials stored server-side (backend/.env) only" : "mock — no credentials are stored"}
      foot={
        <>
          <button className="btn" type="button" onClick={closeModal}>
            Close
          </button>
          <button className="btn primary" type="button" disabled={testing} onClick={test}>
            {testing ? "Testing…" : "Test connections"}
          </button>
        </>
      }
    >
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="pad">
          <b>Jira Cloud</b>
          {jiraPill}
          <div className="row2" style={{ marginTop: 8 }}>
            <div>
              <label className="f" style={{ marginTop: 0 }}>Jira site URL</label>
              <input type="text" value={site} readOnly />
            </div>
            <div>
              <label className="f" style={{ marginTop: 0 }}>Account email</label>
              <input type="text" value={email} readOnly />
            </div>
          </div>
          <div className="row2">
            <div>
              <label className="f">API token</label>
              <input type="password" defaultValue="••••••••••••••••••••" readOnly />
            </div>
            <div>
              <label className="f">Project key allow-list</label>
              <input type="text" value={cfg.projectKey || "—"} readOnly />
            </div>
          </div>
          <div className="inline-note">
            {live ? (
              <>
                Basic auth <span className="mono">base64(email:API-token)</span> held in{" "}
                <span className="mono">backend/.env</span> · Health Score by{" "}
                <b>{cfg.gemini ? cfg.geminiModel || "Gemini" : "deterministic rules"}</b> · custom fields:{" "}
                Success Criteria {mapped.successCriteria ? "mapped ✓" : "not mapped"} · Value Statement{" "}
                {mapped.value ? "mapped ✓" : "not mapped"}.
              </>
            ) : (
              <>
                Not configured — add <span className="mono">JIRA_BASE_URL / JIRA_EMAIL / JIRA_API_TOKEN</span>{" "}
                to <span className="mono">backend/.env</span>, then relaunch the backend to go live.
                StoryForge keeps its built-in mock backlog until then.
              </>
            )}
            {cfg.error ? (
              <div style={{ color: "var(--danger)", marginTop: 6 }}>
                <b>Last error:</b> {cfg.error}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="pad">
          <b>Figma</b>
          <span className="pill good" style={{ float: "right" }}>
            Connected ●
          </span>
          <div className="row2" style={{ marginTop: 8 }}>
            <div>
              <label className="f" style={{ marginTop: 0 }}>Personal access token</label>
              <input type="password" defaultValue="••••••••••••••••" readOnly />
            </div>
            <div>
              <label className="f" style={{ marginTop: 0 }}>Default team file</label>
              <input type="text" defaultValue="figma.com/file/SF-PAYOPS-Demo" readOnly />
            </div>
          </div>
          <div className="inline-note">
            Real impl: <span className="mono">GET /v1/files/:key</span>,{" "}
            <span className="mono">/v1/images/:key</span>, <span className="mono">/v1/comments/:key</span>.
          </div>
        </div>
      </div>
    </Sheet>
  );
}

/* Template Library (saved AI instruction sets) */
export function TemplatesSheet() {
  const { closeModal } = useSF();

  return (
    <Sheet
      title="Template Library"
      sub="saved AI Instructions"
      foot={
        <button className="btn" type="button" onClick={closeModal}>
          Close
        </button>
      }
    >
      <p className="hint">
        Pick a saved instruction set in step 2 of any wizard — or keep Standard Instructions.{" "}
        <i>(Real impl: stored per user, selectable via “Choose from Template Library”.)</i>
      </p>
      {TEMPLATES.map((t) => (
        <div className="gen" key={t.name}>
          <span className="tg">⌘</span>
          <span className="ttl">
            {t.name}
            <span className="sub">{t.desc}</span>
          </span>
          <span className="muted" style={{ fontSize: 12 }}>
            {t.usage}
          </span>
        </div>
      ))}
    </Sheet>
  );
}
