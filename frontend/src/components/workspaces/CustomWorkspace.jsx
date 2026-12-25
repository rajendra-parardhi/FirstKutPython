import React, { useContext, useState } from "react";
import { AppCtx } from "../../context/AppCtx";

const STORAGE_KEY = "firstkut_custom_connector";

function loadSaved() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      name: typeof parsed.name === "string" ? parsed.name : "",
      endpoint: typeof parsed.endpoint === "string" ? parsed.endpoint : "",
    };
  } catch {
    return { name: "", endpoint: "" };
  }
}

export function CustomWorkspace() {
  const { workspace, setWorkspace } = useContext(AppCtx);
  const [saved, setSaved] = useState(loadSaved);
  const [name, setName] = useState(saved.name);
  const [endpoint, setEndpoint] = useState(saved.endpoint);
  const [message, setMessage] = useState(null);

  if (workspace !== "custom") return null;

  const handleSave = (event) => {
    event.preventDefault();
    const next = { name: name.trim(), endpoint: endpoint.trim() };
    if (next.endpoint && !/^https?:\/\/.+/.test(next.endpoint)) {
      setMessage({ type: "error", text: "Endpoint must start with http:// or https://" });
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
    setSaved(next);
    setMessage({ type: "success", text: "Custom connector saved locally." });
  };

  return (
    <main className="workspace-grid" style={{ gridTemplateColumns: "1fr" }}>
      <section className="panel" style={{ height: "100%", overflowY: "auto" }}>
        <div className="panel-header">
          <h2>Custom Connector</h2>
        </div>
        <div
          className="panel-body"
          style={{
            padding: 24,
            display: "flex",
            flexDirection: "column",
            gap: 16,
            maxWidth: 720,
            width: "100%",
            margin: "0 auto",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              padding: 20,
              borderRadius: 10,
              border: "1px solid var(--border-strong)",
              background: "var(--surface)",
              color: "var(--text-2)",
              fontSize: 13,
              lineHeight: 1.55,
            }}
          >
            <h3 style={{ margin: "0 0 8px 0", fontSize: 16, color: "var(--accent)" }}>
              ✦ Custom integration workspace
            </h3>
            <p style={{ margin: 0 }}>
              This workspace is reserved for your own connector or source. Save a name and endpoint below
              to keep the configuration in this browser. For the built-in screenshot → code workflow use
              the <strong>Image</strong> workspace; for Figma JSON use <strong>Figma</strong>; for Jira
              stories use <strong>Jira</strong>.
            </p>
          </div>

          <form
            onSubmit={handleSave}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 12,
              padding: 20,
              borderRadius: 10,
              border: "1px solid var(--border-strong)",
              background: "var(--surface)",
            }}
          >
            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: "var(--text-2)" }}>
              Connector name
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. My Design System"
                style={{
                  padding: "8px 10px", borderRadius: 5, border: "1px solid var(--text-2)",
                  background: "var(--bg)", color: "var(--text)", fontSize: 12.5,
                }}
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: "var(--text-2)" }}>
              Endpoint URL <span style={{ fontSize: 10.5, color: "var(--text-3)" }}>(optional, saved locally)</span>
              <input
                type="url"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder="https://example.com/api"
                style={{
                  padding: "8px 10px", borderRadius: 5, border: "1px solid var(--text-2)",
                  background: "var(--bg)", color: "var(--text)", fontSize: 12.5, fontFamily: "monospace",
                }}
              />
            </label>

            {message && (
              <p
                role={message.type === "error" ? "alert" : "status"}
                style={{ margin: 0, fontSize: 12, color: message.type === "error" ? "var(--danger)" : "var(--success)" }}
              >
                {message.text}
              </p>
            )}

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <button
                type="submit"
                className="process-button"
                style={{ width: "auto", padding: "8px 16px", margin: 0 }}
              >
                Save custom connector
              </button>
              <button
                type="button"
                onClick={() => setWorkspace("image")}
                style={{
                  padding: "8px 14px", borderRadius: 6, cursor: "pointer", fontSize: 12, fontWeight: 600,
                  border: "1px solid var(--border-strong)", background: "var(--surface-2)", color: "var(--text-2)",
                }}
              >
                ← Back to Image workspace
              </button>
            </div>
            {saved.name || saved.endpoint ? (
              <div style={{ fontSize: 10.5, color: "var(--text-3)", borderTop: "1px dashed var(--border-strong)", paddingTop: 10 }}>
                Saved locally: {saved.name || "(unnamed)"}{saved.endpoint ? ` · ${saved.endpoint}` : ""}
              </div>
            ) : null}
          </form>
        </div>
      </section>
    </main>
  );
}
