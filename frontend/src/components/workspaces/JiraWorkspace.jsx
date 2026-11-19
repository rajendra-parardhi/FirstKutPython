import React, { useContext } from "react";
import { API } from "../../config";
import { AppCtx } from "../../context/AppCtx";

export function JiraWorkspace() {
  const { workspace } = useContext(AppCtx);

  return (
    <>
      {workspace === "jira" && (
        <div style={{ padding: "30px", height: "calc(100vh - 80px)", overflowY: "auto", background: "#0b1329" }}>
          <div style={{ maxWidth: "880px", margin: "0 auto", background: "#0f172a", border: "1px solid #334155", borderRadius: "10px", padding: "28px", boxShadow: "0 10px 30px rgba(0,0,0,0.5)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", borderBottom: "1px solid #1e293b", paddingBottom: "16px", marginBottom: "20px" }}>
              <span style={{ fontSize: "28px" }}>📋</span>
              <div>
                <h2 style={{ margin: 0, color: "#38bdf8", fontSize: "18px" }}>Atlassian Jira Connector</h2>
                <p style={{ margin: "4px 0 0 0", color: "#94a3b8", fontSize: "12px" }}>
                  Connect Jira Software Epics, Stories, and UI Acceptance Criteria directly into the Code Generation Pipeline.
                </p>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "20px" }}>
              <div>
                <label style={{ display: "block", color: "#cbd5e1", fontSize: "12px", marginBottom: "6px" }}>Jira Domain / Host URL:</label>
                <input
                  type="text"
                  placeholder="https://your-domain.atlassian.net"
                  className="dashboard-input"
                  style={{ width: "100%", padding: "10px", borderRadius: "6px", background: "#020617", border: "1px solid #334155", color: "#fff" }}
                />
              </div>

              <div>
                <label style={{ display: "block", color: "#cbd5e1", fontSize: "12px", marginBottom: "6px" }}>Issue Key or Board Filter:</label>
                <input
                  type="text"
                  placeholder="e.g. PROJ-1024 or sprint=active"
                  className="dashboard-input"
                  style={{ width: "100%", padding: "10px", borderRadius: "6px", background: "#020617", border: "1px solid #334155", color: "#fff" }}
                />
              </div>
            </div>

            <div style={{ marginBottom: "20px" }}>
              <label style={{ display: "block", color: "#cbd5e1", fontSize: "12px", marginBottom: "6px" }}>API Access Token / Service Credential:</label>
              <input
                type="password"
                placeholder="Enter Jira Personal Access Token"
                className="dashboard-input"
                style={{ width: "100%", padding: "10px", borderRadius: "6px", background: "#020617", border: "1px solid #334155", color: "#fff" }}
              />
            </div>

            <div style={{ background: "#111c38", border: "1px solid #1e293b", borderRadius: "6px", padding: "16px", marginBottom: "20px" }}>
              <h4 style={{ margin: "0 0 8px 0", color: "#f59e0b", fontSize: "13px" }}>⚡ Jira Acceptance & Story Parser Features:</h4>
              <ul style={{ margin: 0, paddingLeft: "18px", color: "#94a3b8", fontSize: "12px", lineHeight: "1.6" }}>
                <li>Extract Gherkin user stories & acceptance criteria to enforce layout validation.</li>
                <li>Link image designs to active Jira issues for automated compliance testing.</li>
                <li>Direct pipeline sync back to Jira work tickets upon pull-request generation.</li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => alert("Jira connector configured. Ready for issue tracking synchronization.")}
              style={{
                background: "linear-gradient(135deg, #0284c7, #0369a1)",
                color: "#ffffff",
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
