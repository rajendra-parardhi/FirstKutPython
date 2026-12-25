import React, { useContext, useState } from "react";
import { AppCtx } from "../context/AppCtx";
import { TARGETS, getTarget } from "../targets";

function etaLabel(sec) {
  if (sec === null || sec === undefined) return "calculating…";
  const s = Math.max(0, Math.round(Number(sec)));
  if (s < 60) return `~${s}s`;
  return `~${Math.floor(s / 60)}m ${s % 60}s`;
}

export function ControlPanel() {
  const {
    selectedFile,
    imagePreview,
    isUiLoading,
    zipImages,
    zipSourceFile,
    setIsZipModalOpen,
    isUnzipping,
    uiStatus,
    uiPerformanceMetrics,
    selectedModelEngine,
    modelSelectionReason,
    setIsEngineModalOpen,
    setIsKnowledgeBaseOpen,
    liveSteps,
    uiJsonOutput,
    formatFileSize,
    handleUiFileChange,
    handleProcessUiPipeline,
    target,
    setTarget,
    batchState,
    handleRunBatch,
    handleCancelBatch,
    health,
    recheckHealth,
    runHistory,
    openInWorkspace,
    batchScreenFocus,
    modelSettings,
    setIsModelSettingsOpen,
  } = useContext(AppCtx);

  const targetMeta = getTarget(target);
  const batchRunning = batchState?.status === "running" || batchState?.status === "starting";
  const progress = batchState?.progress || {};
  const processed = Number(progress.processed || 0);
  const total = Number(progress.total || 0);
  const pct = total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : 0;
  const controlsLocked = isUiLoading || batchRunning || isUnzipping;

  const [recentRunsOpen, setRecentRunsOpen] = useState(() => {
    try {
      const saved = localStorage.getItem("firstkut_recent_runs_open");
      return saved === null ? true : saved === "1";
    } catch {
      return true;
    }
  });

  const toggleRecentRuns = () => {
    setRecentRunsOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("firstkut_recent_runs_open", next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  // When a batch project screen is selected, System Logs shows THAT screen's
  // 7-stage log instead of the last single run.
  const focusScreen = batchScreenFocus?.screen || null;
  const usingFocus = Boolean(focusScreen);
  const focusSteps = (focusScreen?.steps || []).map((s, i) => ({
    id: s.stage ?? i + 1,
    name: s.name || `Stage ${i + 1}`,
    status: String(s.status || "").toLowerCase() === "failed" ? "failed" : "completed",
    duration: s.duration !== null && s.duration !== undefined ? `${s.duration}s` : "—",
    meta: s.meta || "",
    desc: s.desc || "",
  }));
  const focusNumber = focusScreen ? String(focusScreen.index).padStart(2, "0") : "";
  const focusStatus = focusScreen
    ? (focusScreen.status === "failed"
      ? `Screen ${focusNumber} (${focusScreen.filename}) — failed: ${focusScreen.error || "pipeline error"}`
      : `Screen ${focusNumber} (${focusScreen.filename}) — compiled for ${getTarget(batchScreenFocus.target).label}${focusScreen.match_status ? ` • ${focusScreen.match_status}` : ""}`)
    : "";
  const displayStatus = usingFocus ? focusStatus : uiStatus;
  const displaySteps = usingFocus ? focusSteps : liveSteps;
  const displayEngine = usingFocus ? (focusScreen.model_used || "—") : selectedModelEngine;
  const displayReason = usingFocus
    ? (focusScreen.reasoning || (focusScreen.status === "failed"
      ? "Screen failed before synthesis; see the error above."
      : `Match: ${focusScreen.match_status || "—"}${focusScreen.clip_similarity !== null && focusScreen.clip_similarity !== undefined ? ` • CLIP ${focusScreen.clip_similarity}%` : ""}`))
    : modelSelectionReason;
  const focusTotal = (() => {
    const pm = focusScreen?.performance_metrics;
    if (pm && pm.total_duration_sec !== null && pm.total_duration_sec !== undefined) return Number(pm.total_duration_sec);
    const sum = focusSteps.reduce((acc, s) => acc + (parseFloat(s.duration) || 0), 0);
    return sum || null;
  })();
  const displayMetrics = usingFocus
    ? (focusTotal !== null ? { total_duration_sec: focusTotal } : null)
    : uiPerformanceMetrics;

  return (
    <>
          <section className="panel control-panel" style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
            <div className="panel-header" style={{ flexShrink: 0 }}>
              <h2>Source UI Control Panel</h2>
            </div>
           
            {/* Scrollable Container Body Wrapper */}
            <div className="panel-body" style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "16px", display: "flex", flexDirection: "column", gap: "14px" }}>
             
              {/* T4: COMPILE TARGET SELECTOR — first control, required before Run */}
              <div
                className="cp-target"
                style={{
                  flexShrink: 0,
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: "1px solid var(--border-strong)",
                  background: "var(--surface)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: "10.5px", fontWeight: "bold", letterSpacing: "0.7px", color: "var(--text-3)" }}>
                    COMPILE TARGET
                  </span>
                  <span style={{ fontSize: "10.5px", color: "var(--accent-strong)" }}>{targetMeta.hint}</span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px" }}>
                  {TARGETS.map((t) => {
                    const active = target === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={controlsLocked}
                        onClick={() => setTarget(t.id)}
                        title={`${t.label} — ${t.hint}`}
                        style={{
                          padding: "8px 4px",
                          borderRadius: "6px",
                          cursor: controlsLocked ? "not-allowed" : "pointer",
                          opacity: controlsLocked && !active ? 0.55 : 1,
                          background: active ? "var(--accent-soft)" : "var(--surface-2)",
                          color: active ? "var(--accent-strong)" : "var(--text-2)",
                          border: active ? "1px solid var(--accent)" : "1px solid var(--border-strong)",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: "3px",
                          fontSize: "11.5px",
                          fontWeight: active ? 700 : 500,
                        }}
                      >
                        <span>{t.label}</span>
                        <span style={{ fontSize: "9px", opacity: 0.8, fontWeight: 600 }}>{t.badge}</span>
                      </button>
                    );
                  })}
                </div>
                <div style={{ fontSize: "10px", color: "var(--text-3)", lineHeight: 1.4 }}>
                  Used for single runs, batch runs and recompiles. HTML/CSS is emitted only as an internal companion artifact.
                </div>
              </div>

              {/* T7: MODEL SETTINGS */}
              <button
                type="button"
                className="cp-model-settings"
                onClick={() => setIsModelSettingsOpen(true)}
                title="View or change the active code-generation model"
                style={{
                  flexShrink: 0,
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid var(--border-strong)",
                  background: "var(--surface)",
                  color: "var(--text)",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                  textAlign: "left",
                }}
              >
                <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
                  <span style={{ fontSize: "10.5px", fontWeight: "bold", letterSpacing: "0.7px", color: "var(--text-3)" }}>
                    MODEL SETTINGS
                  </span>
                  <span
                    title={modelSettings ? `${modelSettings.provider_label || modelSettings.provider} / ${modelSettings.code_model}` : selectedModelEngine}
                    style={{ fontSize: "11.5px", color: "var(--text-2)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  >
                    {modelSettings
                      ? `${modelSettings.provider_label || modelSettings.provider || ""}${modelSettings.provider_label ? " · " : ""}${modelSettings.code_model || ""}`
                      : selectedModelEngine}
                  </span>
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                  {modelSettings?.provider_supported === false ? (
                    <span style={{
                      fontSize: "9.5", fontWeight: 700, padding: "2px 6px", borderRadius: "4px",
                      background: "var(--bg)", color: "var(--warning)", border: "1px solid var(--warning)",
                    }}>
                      config only
                    </span>
                  ) : (
                    <span style={{
                      fontSize: "9.5",
                      fontWeight: 700,
                      padding: "2px 6px",
                      borderRadius: "4px",
                      background: modelSettings?.source === "override" ? "var(--accent-soft)" : "var(--surface-2)",
                      color: modelSettings?.source === "override" ? "var(--accent-strong)" : "var(--text-3)",
                      border: "1px solid var(--border-strong)",
                    }}>
                      {modelSettings?.source === "override" ? "custom" : "env default"}
                    </span>
                  )}
                  <span style={{ fontSize: "10.5px", color: "var(--accent)", fontWeight: 600 }}>Change ⚙</span>
                </span>
              </button>

              {/* T4: HEALTH / POD ASLEEP STATE */}
              {health?.status === "down" && (
                <div
                  className="cp-health"
                  style={{
                    flexShrink: 0,
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: "1px solid var(--danger)",
                    background: "var(--bg)",
                    color: "var(--text-2)",
                    fontSize: "11.5px",
                    lineHeight: 1.45,
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <div>
                    <strong style={{ color: "var(--danger)" }}>Backend unreachable.</strong>{" "}
                    The pod may be asleep or stopped — wake/start it, then retry.
                    {health.error ? <span style={{ display: "block", fontSize: 10.5, color: "var(--text-3)", marginTop: 4 }}>{health.error}</span> : null}
                  </div>
                  <button
                    type="button"
                    onClick={recheckHealth}
                    style={{
                      alignSelf: "flex-start",
                      padding: "5px 12px",
                      borderRadius: "5px",
                      border: "1px solid var(--accent)",
                      background: "var(--surface-2)",
                      color: "var(--accent-strong)",
                      fontSize: "11px",
                      fontWeight: "bold",
                      cursor: "pointer",
                    }}
                  >
                    Retry health check
                  </button>
                </div>
              )}

              {/* KNOWLEDGE REPO BUTTON */}
              <button
                className="cp-kb"
                onClick={() => setIsKnowledgeBaseOpen(true)}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  background: "linear-gradient(135deg, var(--surface-2), var(--surface))",
                  border: "1px solid var(--accent)",
                  borderRadius: "6px",
                  color: "var(--accent)",
                  fontSize: "12px",
                  fontWeight: "bold",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  boxShadow: "var(--shadow-2)",
                  flexShrink: 0
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span></span>
                  <span>Knowledge Base</span>
                </div>
                <span style={{
                  background: uiJsonOutput ? "var(--success)25" : "var(--text-3)25",
                  color: uiJsonOutput ? "var(--success)" : "var(--text-3)",
                  border: `1px solid ${uiJsonOutput ? "var(--success)" : "var(--text-2)"}`,
                  padding: "2px 6px",
                  borderRadius: "4px",
                  fontSize: "10px"
                }}>
                  {uiJsonOutput ? "Ready" : "Update"}
                </span>
              </button>

              {/* Terminal Log Container */}
              <div
                className="terminal-log cp-logs"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  height: "350px",
                  border: "1px solid var(--border-strong)",
                  borderRadius: "8px",
                  backgroundColor: "var(--bg)",
                  boxShadow: "var(--shadow-3)",
                  overflow: "hidden",
                  flexShrink: 0
                }}
              >
                <div
                  className="terminal-header"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 14px",
                    backgroundColor: "var(--surface-2)",
                    borderBottom: "1px solid var(--border-strong)",
                    flexShrink: 0
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center" }}>
                    <span className="term-dot red" style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "var(--danger)", marginRight: "6px" }}></span>
                    <span className="term-dot yellow" style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "var(--warning)", marginRight: "6px" }}></span>
                    <span className="term-dot green" style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "var(--success)", marginRight: "10px" }}></span>
                    <span className="term-title" style={{ color: "var(--text-2)", fontSize: "11px", fontWeight: "bold", fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.8px" }}>
                      SYSTEM LOGS & PIPELINE TELEMETRY
                    </span>
                  </div>

                  <span style={{
                    fontSize: "9px",
                    background: usingFocus ? "var(--accent-soft)" : "var(--accent-hover)",
                    color: usingFocus ? "var(--accent-strong)" : "var(--on-accent)",
                    border: usingFocus ? "1px solid var(--accent-border)" : "none",
                    padding: "2px 7px",
                    borderRadius: "4px",
                    fontWeight: "600",
                    fontFamily: "monospace",
                    maxWidth: "150px",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }} title={usingFocus ? focusScreen.filename : "Live single-image run"}>
                    {usingFocus ? `SCREEN ${focusNumber}` : "LIVE STREAM"}
                  </span>
                </div>

                <div
                  className="terminal-body"
                  style={{
                    flex: 1,
                    overflowY: "auto",
                    padding: "12px 14px",
                    fontFamily: "monospace",
                    lineHeight: "1.45"
                  }}
                >
                  <div style={{ display: "flex", alignItems: "flex-start", gap: "8px", margin: "0 0 10px 0" }}>
                    <span style={{ color: "var(--accent)", fontSize: "12px" }}>❯</span>
                    <p className="log-text" style={{ color: usingFocus && focusScreen.status === "failed" ? "var(--danger)" : "var(--accent)", fontWeight: "600", margin: 0, fontSize: "11.5px" }}>
                      {displayStatus}
                    </p>
                  </div>
                 
                  {displaySteps.length > 0 && (
                    <div className="metrics-profiler" style={{ borderTop: "1px solid var(--surface-2)", paddingTop: "8px" }}>
                      <div style={{ color: "var(--text-3)", fontSize: "10px", marginBottom: "8px", letterSpacing: "0.6px", fontWeight: "bold" }}>
                        {usingFocus ? `SCREEN ${focusNumber} — PIPELINE EXECUTION STAGES:` : "PIPELINE EXECUTION STAGES:"}
                      </div>
                      
                      {displaySteps.map((step) => {
                        let stepColor = "var(--text-3)";
                        let statusMarker = "waiting";
                       
                        if (step.status === "completed") {
                          stepColor = "var(--success)";
                          statusMarker = `✓ ${step.duration}`;
                        } else if (step.status === "processing") {
                          stepColor = "var(--warning)";
                          statusMarker = "processing...";
                        } else if (step.status === "failed") {
                          stepColor = "var(--danger)";
                          statusMarker = "✗ failed";
                        }

                        return (
                          <div key={step.id} style={{ margin: "5px 0" }}>
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                fontSize: "11px",
                                color: stepColor
                              }}
                            >
                              <span>Stage {step.id}: {step.name}</span>
                              <span style={{ fontWeight: "600" }}>{statusMarker}</span>
                            </div>
                            {(step.meta || step.desc) && (
                              <div style={{ fontSize: "9.5px", color: "var(--text-3)", marginTop: 1, lineHeight: 1.35, wordBreak: "break-word" }}>
                                {step.meta || step.desc}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* SYSTEM ENGINE BAR */}
                      <div
                        style={{
                          marginTop: "12px",
                          padding: "10px",
                          backgroundColor: "var(--surface-2)",
                          borderRadius: "6px",
                          border: "1px solid var(--surface-2)",
                          display: "flex",
                          flexDirection: "column",
                          gap: "6px"
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ color: "var(--text-3)", fontSize: "10.5px", fontWeight: "bold" }}>SYNTHESIS ENGINE:</span>
                         
                          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                            <span style={{
                              color: "var(--accent)",
                              backgroundColor: "var(--accent-strong)20",
                              border: "1px solid var(--accent-hover)",
                              padding: "2px 8px",
                              borderRadius: "4px",
                              fontWeight: "bold",
                              fontSize: "11px",
                              fontFamily: "monospace"
                            }}>
                              {displayEngine}
                            </span>
                           
                            <button
                              onClick={() => setIsEngineModalOpen(true)}
                              style={{
                                background: "var(--accent-hover)",
                                color: "var(--on-accent)",
                                border: "none",
                                borderRadius: "4px",
                                padding: "2px 6px",
                                fontSize: "10px",
                                fontWeight: "bold",
                                cursor: "pointer"
                              }}
                              title="Click to view full Engine details"
                            >
                               View Engine Details
                            </button>
                          </div>
                        </div>

                        <div style={{ borderTop: "1px dashed var(--surface-2)", paddingTop: "6px", marginTop: "2px" }}>
                          <span style={{ color: "var(--warning)", fontSize: "10px", fontWeight: "bold", display: "block", marginBottom: "3px" }}>
                            ELABORATED ARCHITECTURAL CONTEXT:
                          </span>
                          <p style={{ color: "var(--text-2)", fontSize: "10.5px", lineHeight: "1.4", margin: 0 }}>
                            {displayReason}
                          </p>
                        </div>
                      </div>

                      {displayMetrics && !isUiLoading && (
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: "11px",
                            margin: "10px 0 0 0",
                            borderTop: "1px dashed var(--border-strong)",
                            paddingTop: "8px",
                            fontWeight: "bold",
                            color: "var(--accent)"
                          }}
                        >
                          <span>TOTAL ENGINE RUNTIME</span>
                          <span>{displayMetrics.total_duration_sec}s</span>
                        </div>
                      )}
                    </div>
                  )}

                  {usingFocus && displaySteps.length === 0 && (
                    <div style={{ marginTop: 10, fontSize: 10.5, color: "var(--text-3)", lineHeight: 1.45 }}>
                      {focusScreen.status === "failed"
                        ? "No stage logs are available for this failed screen."
                        : "Per-screen stage logs were not stored for this older batch. Re-run the batch to capture per-screen logs."}
                    </div>
                  )}
                </div>
              </div>

              {/* DUAL FILE UPLOAD: SINGLE IMAGE OR .ZIP ARCHIVE */}
              <div className="upload-wrapper cp-upload" style={{ flexShrink: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                <label className="file-upload-label" style={{ opacity: isUnzipping ? 0.7 : 1 }}>
                  <input
                    type="file"
                    accept="image/*,.zip,application/zip,application/x-zip-compressed"
                    disabled={isUnzipping || isUiLoading}
                    onChange={handleUiFileChange}
                  />
                  <div className="upload-box-content">
                    <span className="upload-icon">{isUnzipping ? "⏳" : "📁"}</span>
                    <span>
                      {isUnzipping ? "Unpacking ZIP Archive..." : "Input"}
                    </span>
                  </div>
                </label>

                {/* If a zip file was previously loaded, show quick re-open button */}
                {zipImages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsZipModalOpen(true)}
                    style={{
                      background: "var(--surface-2)",
                      border: "1px dashed var(--accent)",
                      borderRadius: "6px",
                      color: "var(--accent)",
                      fontSize: "11.5px",
                      fontWeight: "600",
                      padding: "7px 10px",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px"
                    }}
                  >
                    <span></span>
                    <span>Browse Loaded ZIP Screens ({zipImages.length})</span>
                  </button>
                )}
              </div>

              {imagePreview && (
                <div className="source-preview-container cp-preview" style={{ flexShrink: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                    <h4 style={{ margin: 0 }}>Uploaded Input Image:</h4>
                    {selectedFile && (
                      <span style={{ fontSize: "10.5px", color: "var(--accent)", fontWeight: "600" }}>
                        {formatFileSize(selectedFile.size)}
                      </span>
                    )}
                  </div>
                  <img src={imagePreview} alt="Uploaded interface" className="source-img" style={{ maxHeight: "220px", objectFit: "contain" }} />
                  {selectedFile && (
                    <span style={{ fontSize: "11px", color: "var(--text-3)", display: "block", marginTop: "4px", textAlign: "center", wordBreak: "break-all" }}>
                      📄 {selectedFile.name}
                    </span>
                  )}
                </div>
              )}

              <button
                onClick={() => handleProcessUiPipeline(false)}
                disabled={controlsLocked || !selectedFile}
                className={`process-button cp-run ${isUiLoading ? "btn-loading" : ""}`}
                style={{ flexShrink: 0, marginTop: "8px" }}
              >
                {isUiLoading ? "Running Pipeline Engine..." : `Run ${targetMeta.label} Pipeline`}
              </button>

              {/* T4: BATCH RUN (all screens in the loaded ZIP) */}
              {zipSourceFile && (
                <div className="cp-batch" style={{ flexShrink: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                  <button
                    type="button"
                    onClick={handleRunBatch}
                    disabled={controlsLocked}
                    className={`process-button ${batchRunning ? "btn-loading" : ""}`}
                    style={{
                      marginTop: 0,
                      background: "var(--accent-hover)",
                    }}
                  >
                    {batchRunning
                      ? "Batch Pipeline Running..."
                      : `▶ Run All ${zipImages.length || ""} Screens as ${targetMeta.label}`}
                  </button>
                  {batchRunning && (
                    <div style={{ padding: "9px 10px", borderRadius: "7px", border: "1px solid var(--accent-border)", background: "var(--bg)", fontSize: "11px", color: "var(--text-2)", display: "flex", flexDirection: "column", gap: "6px" }}>
                      <div style={{ height: 8, background: "var(--surface-2)", borderRadius: 999, overflow: "hidden" }}>
                        <div style={{ width: total > 0 ? `${pct}%` : "35%", height: "100%", background: "var(--accent)", transition: "width 0.4s ease" }} />
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                        <span>{processed}/{total || "?"} screens{progress.current_file ? ` • ${progress.current_file}` : ""}</span>
                        <span>ETA {etaLabel(progress.eta_sec)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleCancelBatch}
                        style={{
                          alignSelf: "flex-start",
                          padding: "4px 10px",
                          borderRadius: "5px",
                          border: "none",
                          background: "var(--danger)",
                          color: "#fff",
                          fontSize: "10.5px",
                          fontWeight: "bold",
                          cursor: "pointer",
                        }}
                      >
                        Cancel batch
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* T4: RUN HISTORY (localStorage) — collapsible */}
              {runHistory.length > 0 && (
                <div className="cp-recent" style={{ flexShrink: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                  <button
                    type="button"
                    onClick={toggleRecentRuns}
                    aria-expanded={recentRunsOpen}
                    title={recentRunsOpen ? "Collapse recent runs" : "Expand recent runs"}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      width: "100%",
                      padding: "4px 2px",
                      background: "transparent",
                      border: "none",
                      cursor: "pointer",
                      color: "var(--text-3)",
                      fontSize: "10.5px",
                      fontWeight: "bold",
                      letterSpacing: "0.7px",
                      textAlign: "left",
                    }}
                  >
                    <span>RECENT RUNS ({runHistory.length})</span>
                    <span style={{ fontSize: "10px", color: "var(--text-2)" }}>
                      {recentRunsOpen ? "▲" : "▼"}
                    </span>
                  </button>
                  {recentRunsOpen && runHistory.slice(0, 5).map((run) => {
                    const canOpen = Boolean(run.projectId);
                    const meta = getTarget(run.target);
                    return (
                      <button
                        key={run.id}
                        type="button"
                        disabled={!canOpen}
                        onClick={() => canOpen && openInWorkspace(run.projectId)}
                        title={canOpen ? "Open this project in the workspace" : "Single-image runs are not stored as projects"}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                          padding: "6px 8px",
                          borderRadius: "6px",
                          border: "1px solid var(--border-strong)",
                          background: "var(--surface)",
                          color: "var(--text-2)",
                          fontSize: "10.5px",
                          cursor: canOpen ? "pointer" : "default",
                          opacity: canOpen ? 1 : 0.75,
                          textAlign: "left",
                        }}
                      >
                        <span style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}>
                          <span style={{ fontWeight: 700, color: run.status === "failed" ? "var(--danger)" : run.status === "partial" || run.status === "cancelled" ? "var(--warning)" : "var(--success)" }}>
                            {run.status === "completed" ? "✓" : run.status === "partial" ? "◐" : run.status === "cancelled" ? "■" : "✗"}
                          </span>
                          <span style={{ fontWeight: 600 }}>{run.kind === "batch" ? "Batch" : "Single"}</span>
                          <span style={{ opacity: 0.8 }}>{meta.label}</span>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {run.kind === "batch" ? `${run.screens ?? "?"} screens` : run.filename}
                          </span>
                        </span>
                        <span style={{ flexShrink: 0, color: "var(--text-3)" }}>
                          {(() => { try { return new Date(run.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch { return ""; } })()}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

            </div>
          </section>
    </>
  );
}
