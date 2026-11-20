import React, { useContext } from "react";
import { API } from "../../config";
import { AppCtx } from "../../context/AppCtx";

export function JiraWorkspace() {
  const { workspace } = useContext(AppCtx);

  return (
    <>
      {workspace === "jira" && (
        <div style={{ padding: "30px", height: "calc(100vh - 80px)", overflowY: "auto", background: "var(--bg)" }}>
          <div style={{ maxWidth: "880px", margin: "0 auto", background: "var(--surface)", border: "1px solid var(--border-strong)", borderRadius: "10px", padding: "28px", boxShadow: "var(--shadow-3)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", borderBottom: "1px solid var(--surface-2)", paddingBottom: "16px", marginBottom: "20px" }}>
              <span style={{ fontSize: "28px" }}>📋</span>
              <div>
                <h2 style={{ margin: 0, color: "var(--accent)", fontSize: "18px" }}>Atlassian Jira Connector</h2>
                <p style={{ margin: "4px 0 0 0", color: "var(--text-3)", fontSize: "12px" }}>
                  Connect Jira Software Epics, Stories, and UI Acceptance Criteria directly into the Code Generation Pipeline.
                </p>
              </div>
            </div>

            <div className="stats-grid">
              <div>
                <label style={{ display: "block", color: "var(--text-2)", fontSize: "12px", marginBottom: "6px" }}>Jira Domain / Host URL:</label>
                <input
                  type="text"
                  placeholder="https://your-domain.atlassian.net"
                  className="dashboard-input"
                  style={{ width: "100%", padding: "10px", borderRadius: "6px", background: "var(--bg)", border: "1px solid var(--border-strong)", color: "var(--text)" }}
                />
              </div>

              <div>
                <label style={{ display: "block", color: "var(--text-2)", fontSize: "12px", marginBottom: "6px" }}>Issue Key or Board Filter:</label>
                <input
                  type="text"
                  placeholder="e.g. PROJ-1024 or sprint=active"
                  className="dashboard-input"
                  style={{ width: "100%", padding: "10px", borderRadius: "6px", background: "var(--bg)", border: "1px solid var(--border-strong)", color: "var(--text)" }}
                />
              </div>
            </div>

            <div style={{ marginBottom: "20px" }}>
              <label style={{ display: "block", color: "var(--text-2)", fontSize: "12px", marginBottom: "6px" }}>API Access Token / Service Credential:</label>
              <input
                type="password"
                placeholder="Enter Jira Personal Access Token"
                className="dashboard-input"
                style={{ width: "100%", padding: "10px", borderRadius: "6px", background: "var(--bg)", border: "1px solid var(--border-strong)", color: "var(--text)" }}
              />
            </div>

            <div style={{ background: "var(--surface-2)", border: "1px solid var(--surface-2)", borderRadius: "6px", padding: "16px", marginBottom: "20px" }}>
              <h4 style={{ margin: "0 0 8px 0", color: "var(--warning)", fontSize: "13px" }}>⚡ Jira Acceptance & Story Parser Features:</h4>
              <ul style={{ margin: 0, paddingLeft: "18px", color: "var(--text-3)", fontSize: "12px", lineHeight: "1.6" }}>
                <li>Extract Gherkin user stories & acceptance criteria to enforce layout validation.</li>
                <li>Link image designs to active Jira issues for automated compliance testing.</li>
                <li>Direct pipeline sync back to Jira work tickets upon pull-request generation.</li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => alert("Jira connector configured. Ready for issue tracking synchronization.")}
              style={{
                background: "linear-gradient(135deg, var(--accent-hover), var(--accent-strong))",
                color: "var(--on-accent)",
                border: "none",
                borderRadius: "6px",
                padding: "11px 20px",
                fontSize: "13px",
                fontWeight: "bold",
                cursor: "pointer"
              }}
            >
              Connect Jira Project
            </button>
          </div>
        </div>
      )}
    </>
  );
}
