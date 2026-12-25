import React, { useContext, useState } from "react";
import { API } from "../config";
import { AppCtx } from "../context/AppCtx";
import { getTheme, applyTheme } from "../theme";

const CONNECTORS = [
  { key: "image", ico: "▦", label: "Image", match: (w) => w === "image", go: "image" },
  { key: "figma", ico: "◆", label: "Figma", match: (w) => w === "figma", go: "figma" },
  { key: "jira", ico: "◈", label: "Jira", match: (w) => w === "storyforge", go: "storyforge" },
  { key: "custom", ico: "✦", label: "Custom", match: (w) => w === "custom", go: "custom" },
];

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
    health,
    recheckHealth,
  } = useContext(AppCtx);

  const [theme, setTheme] = useState(getTheme());

  const toggleTheme = () => setTheme(applyTheme(theme === "light" ? "dark" : "light"));

  return (
    <header className="main-header">
      <div className="logo-section">
        <span className="logo-rocket"></span>
        <h1>FirstKutAI Studio</h1>
      </div>

      {/* Navigation Selector: Connectors Dropdown */}
      <div className="connectors-dropdown-wrapper" ref={connectorsDropdownRef}>
        <button
          type="button"
          className="connectors-dropdown-trigger"
          aria-expanded={isConnectorsOpen}
          onClick={() => setIsConnectorsOpen((prev) => !prev)}
        >
          <span className="ico">⌁</span>
          <span>
            Connectors: <strong>{getActiveConnectorLabel()}</strong>
          </span>
          <span className="caret">{isConnectorsOpen ? "▲" : "▼"}</span>
        </button>

        {isConnectorsOpen && (
          <div className="connectors-dropdown-menu" role="menu">
            {CONNECTORS.map((c) => (
              <button
                key={c.key}
                type="button"
                role="menuitem"
                className={`dropdown-item${c.match(workspace) ? " active" : ""}`}
                onClick={() => {
                  setWorkspace(c.go);
                  setIsConnectorsOpen(false);
                }}
              >
                <span className="ico">{c.ico}</span> {c.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        className="theme-toggle"
        onClick={toggleTheme}
        title="Switch colour theme"
        aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
      >
        <span className="glyph">{theme === "light" ? "☀" : "☾"}</span>
        {theme === "light" ? "Light" : "Dark"}
      </button>

      <div className="connection-status">
        <div
          className="status-indicator"
          title={
            health?.status === "ok"
              ? "Backend online"
              : health?.status === "down"
                ? `Backend unreachable — pod may be asleep${health.error ? ` (${health.error})` : ""}`
                : "Checking backend health…"
          }
          onClick={() => health?.status !== "checking" && recheckHealth?.()}
          style={{
            cursor: "pointer",
            background:
              health?.status === "ok"
                ? "var(--success)"
                : health?.status === "down"
                  ? "var(--danger)"
                  : "var(--warning)",
            boxShadow:
              health?.status === "down"
                ? "0 0 8px var(--danger)"
                : health?.status === "ok"
                  ? "0 0 6px var(--success)"
                  : "none",
          }}
        />
        {health?.status === "down" && (
          <span
            onClick={() => recheckHealth?.()}
            title="Click to retry the health check"
            style={{ fontSize: 10, fontWeight: 700, color: "var(--danger)", cursor: "pointer", whiteSpace: "nowrap" }}
          >
            pod asleep?
          </span>
        )}
        {apiEditing ? (
          <span className="api-edit-row">
            <input
              className="api-input"
              value={apiDraft}
              onChange={(e) => setApiDraft(e.target.value)}
              placeholder="https://<pod>-8000.proxy.runpod.net"
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveApiUrl();
              }}
            />
            <button className="toggle-btn" onClick={handleSaveApiUrl} disabled={apiChecking}>
              {apiChecking ? "..." : "Save"}
            </button>
            <button
              className="toggle-btn"
              onClick={() => {
                setApiEditing(false);
                setApiError("");
              }}
            >
              Cancel
            </button>
            {apiError && <span className="api-error">{apiError}</span>}
          </span>
        ) : (
          <span
            className="api-url"
            title="Click to change the backend URL"
            onClick={() => {
              setApiDraft(API);
              setApiEditing(true);
              setApiError("");
            }}
          >
            API: {API}
          </span>
        )}
      </div>
    </header>
  );
}
