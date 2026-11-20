import React from "react";
import { useSF } from "./SFCtx";

export function TopBar() {
  const { openModal, live, jira } = useSF();

  return (
    <header id="topbar">
      <div className="logo">
        <span className="mark"></span>
        StoryForge <small>AI Backlog Studio</small>
      </div>
      <span className="chip dark">
        Project: <b>{(jira && jira.projectKey) || "PAYOPS"}</b> · Payments Operations
      </span>
      <span className="spacer"></span>
      <button className="chip dark" type="button" onClick={() => openModal({ type: "connections" })}>
        <span style={{ color: live ? "var(--success-text)" : "var(--warning-text)" }}>●</span> Connections
        <span style={{ opacity: 0.72, marginLeft: 6 }}>{live ? "Live" : "Mock"}</span>
      </button>
      <button className="chip dark" type="button" onClick={() => openModal({ type: "templates" })}>
        Templates
      </button>
      <div className="avatar">AK</div>
    </header>
  );
}
