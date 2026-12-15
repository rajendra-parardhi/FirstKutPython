import React, { useEffect, useState } from "react";
import { useSF } from "./SFCtx";
import { Sheet } from "./Sheet";
import { TEMPLATES } from "./data";
import { jiraStatus, jiraSaveConfig } from "./api";

/* Connections dialog — editable credentials that POST /jira/config writes to
   backend/.env (server-side only; secrets are never read back into the page).
   The Test button runs a live auth check server-side via ?test=1. */
export function ConnectionsSheet() {
  const { closeModal, toast, live, jira } = useSF();
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastTest, setLastTest] = useState(null);
  const [form, setForm] = useState({
    base: "",
    email: "",
    token: "",
    project: "",
    figmaToken: "",
    figmaFile: "",
  });

  const cfg = lastTest || jira || {};
  const upd = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  /* hydrate the form from the loaded status (never wipes what the user typed) */
  useEffect(() => {
    setForm((f) => ({
      ...f,
      base: f.base || cfg.baseUrl || "",
      email: f.email || cfg.email || (cfg.who && cfg.who.email) || "",
      project: f.project || cfg.projectKey || "",
      figmaFile: f.figmaFile || "figma.com/file/SF-PAYOPS-Demo",
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.baseUrl, cfg.email, cfg.projectKey, cfg.who]);

  const save = async () => {
    setSaving(true);
    try {
      const out = await jiraSaveConfig({
        jiraBaseUrl: form.base,
        jiraEmail: form.email,
        jiraApiToken: form.token,
        jiraProjectKey: form.project,
        figmaToken: form.figmaToken,
        figmaFile: form.figmaFile,
      });
      setLastTest(out);
      setForm((f) => ({ ...f, token: "", figmaToken: "" }));
      toast(
        "Connections saved",
        `${(out.saved || []).length} key(s) written to backend/.env · applied live`,
        "ok"
      );
    } catch (e) {
      toast("Save failed", e.message, "err");
    } finally {
      setSaving(false);
    }
  };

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
      sub={live ? "edit + Save → credentials stored server-side (backend/.env) only" : "mock — no credentials are stored"}
      foot={
        <>
          <button className="btn" type="button" onClick={closeModal}>
            Close
          </button>
          <button className="btn" type="button" disabled={saving || testing} onClick={save}>
            {saving ? "Saving…" : "Save"}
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
              <input
                type="text"
                value={form.base}
                onChange={upd("base")}
                placeholder="https://your-team.atlassian.net"
                autoComplete="off"
              />
            </div>
            <div>
              <label className="f" style={{ marginTop: 0 }}>Account email</label>
              <input
                type="text"
                value={form.email}
                onChange={upd("email")}
                placeholder="you@example.com"
                autoComplete="off"
              />
            </div>
          </div>
          <div className="row2">
            <div>
              <label className="f">API token</label>
              <input
                type="password"
                value={form.token}
                onChange={upd("token")}
                placeholder={live ? "•••••••• (stored — type to replace)" : "API token"}
                autoComplete="new-password"
              />
            </div>
            <div>
              <label className="f">Project key allow-list</label>
              <input
                type="text"
                value={form.project}
                onChange={upd("project")}
                placeholder="SFJTEST"
                autoComplete="off"
              />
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
              <input
                type="password"
                value={form.figmaToken}
                onChange={upd("figmaToken")}
                placeholder="•••••••• (stored — type to replace)"
                autoComplete="new-password"
              />
            </div>
            <div>
              <label className="f" style={{ marginTop: 0 }}>Default team file</label>
              <input
                type="text"
                value={form.figmaFile}
                onChange={upd("figmaFile")}
                placeholder="figma.com/file/..."
                autoComplete="off"
              />
            </div>
          </div>
          <div className="inline-note">
            Saved token is kept in <span className="mono">backend/.env</span> and used server-side as the
            fallback for <span className="mono">GET /v1/files/:key</span>,{" "}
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
