import React, { useContext } from "react";
import { API } from "../config";
import { AppCtx } from "../context/AppCtx";

export function Header() {
  const {
    workspace,
    setWorkspace,
    isConnectorsOpen,
    setIsConnectorsOpen,
    connectorsDropdownRef,
    apiEditing,
    setApiEditing,
    apiDraft,
    setApiDraft,
    apiError,
    setApiError,
    apiChecking,
    handleSaveApiUrl,
    getActiveConnectorLabel,
  } = useContext(AppCtx);

  return (
    <>
      <header className="main-header">
        <div className="logo-section">
          <span className="logo-rocket"></span>
          <h1>UI Image Parser</h1>
        </div>
       
        {/* Navigation Selector: Connectors Dropdown */}
        <div
          className="connectors-dropdown-wrapper"
          ref={connectorsDropdownRef}
          style={{ position: "relative" }}
        >
          <button
            type="button"
            className="connectors-dropdown-trigger"
            onClick={() => setIsConnectorsOpen((prev) => !prev)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "8px 16px",
              background: "linear-gradient(135deg, #1e293b, #0f172a)",
              border: "1px solid #38bdf8",
              borderRadius: "6px",
              color: "#f8fafc",
              fontSize: "13px",
              fontWeight: "600",
              cursor: "pointer",
              boxShadow: "0 4px 12px rgba(0, 0, 0, 0.35)",
              transition: "all 0.2s ease"
            }}
          >
            <span style={{ color: "#38bdf8" }}></span>
            <span>Connectors: <strong>{getActiveConnectorLabel()}</strong></span>
            <span style={{ fontSize: "10px", color: "#38bdf8", marginLeft: "4px" }}>
              {isConnectorsOpen ? "▲" : "▼"}
            </span>
          </button>

          {isConnectorsOpen && (
            <div
              className="connectors-dropdown-menu"
              style={{
                position: "absolute",
                top: "calc(100% + 6px)",
                left: 0,
                background: "#0f172a",
                border: "1px solid #334155",
                borderRadius: "8px",
                padding: "6px",
                minWidth: "190px",
                boxShadow: "0 12px 30px rgba(0, 0, 0, 0.65)",
                zIndex: 1000,
                display: "flex",
                flexDirection: "column",
                gap: "4px"
              }}
            >
              {/* Option 1: Image */}
              <button
                type="button"
                onClick={() => {
                  setWorkspace("image");
                  setIsConnectorsOpen(false);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "9px 12px",
                  borderRadius: "5px",
                  border: "none",
                  background: workspace === "image" || workspace === "screenshot" ? "#1e293b" : "transparent",
                  color: workspace === "image" || workspace === "screenshot" ? "#38bdf8" : "#cbd5e1",
                  fontSize: "13px",
                  fontWeight: workspace === "image" || workspace === "screenshot" ? "700" : "500",
                  textAlign: "left",
                  cursor: "pointer"
                }}
              >
                <span></span> Image
              </button>

              {/* Option 2: Figma */}
              <button
                type="button"
                onClick={() => {
                  setWorkspace("figma");
                  setIsConnectorsOpen(false);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "9px 12px",
                  borderRadius: "5px",
                  border: "none",
                  background: workspace === "figma" ? "#1e293b" : "transparent",
                  color: workspace === "figma" ? "#38bdf8" : "#cbd5e1",
                  fontSize: "13px",
                  fontWeight: workspace === "figma" ? "700" : "500",
                  textAlign: "left",
                  cursor: "pointer"
                }}
              >
                <span></span> Figma
              </button>

              {/* Option 3: Jira (StoryForge workspace) */}
              <button
                type="button"
                onClick={() => {
                  setIsConnectorsOpen(false);
                  setWorkspace("storyforge");
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "9px 12px",
                  borderRadius: "5px",
                  border: "none",
                  background: workspace === "jira" || workspace === "storyforge" ? "#1e293b" : "transparent",
                  color: workspace === "jira" || workspace === "storyforge" ? "#38bdf8" : "#cbd5e1",
                  fontSize: "13px",
                  fontWeight: workspace === "jira" || workspace === "storyforge" ? "700" : "500",
                  textAlign: "left",
                  cursor: "pointer"
                }}
              >
                <span></span> Jira
              </button>
            </div>
          )}
        </div>

        <div className="connection-status">
          <div className="status-indicator"></div>
          {apiEditing ? (
            <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <input
                value={apiDraft}
                onChange={(e) => setApiDraft(e.target.value)}
                placeholder="https://<pod>-8000.proxy.runpod.net"
                style={{ width: "260px", padding: "4px 6px", fontSize: "12px" }}
                onKeyDown={(e) => { if (e.key === "Enter") handleSaveApiUrl(); }}
              />
              <button className="toggle-btn" onClick={handleSaveApiUrl} disabled={apiChecking}>
                {apiChecking ? "..." : "Save"}
              </button>
              <button
                className="toggle-btn"
                onClick={() => { setApiEditing(false); setApiError(""); }}
              >
                Cancel
              </button>
              {apiError && (
                <span style={{ color: "#f87171", fontSize: "12px", maxWidth: "260px" }}>
                  {apiError}
                </span>
              )}
            </span>
          ) : (
            <span
              title="Click to change the backend URL"
              onClick={() => { setApiDraft(API); setApiEditing(true); setApiError(""); }}
              style={{ cursor: "pointer", textDecoration: "underline dotted" }}
            >
              API: {API}
            </span>
          )}
        </div>
      </header>
    </>
  );
}
