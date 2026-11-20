import React, { useContext } from "react";
import { AppCtx } from "../context/AppCtx";

export function ControlPanel() {
  const {
    selectedFile,
    imagePreview,
    isUiLoading,
    zipImages,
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
  } = useContext(AppCtx);

  return (
    <>
          <section className="panel control-panel" style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
            <div className="panel-header" style={{ flexShrink: 0 }}>
              <h2>Source UI Control Panel</h2>
            </div>
           
            {/* Scrollable Container Body Wrapper */}
            <div className="panel-body" style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "16px", display: "flex", flexDirection: "column", gap: "14px" }}>
             
              {/* KNOWLEDGE REPO BUTTON */}
              <button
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
                className="terminal-log"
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
                    background: "var(--accent-hover)",
                    color: "var(--on-accent)",
                    padding: "2px 7px",
                    borderRadius: "4px",
                    fontWeight: "600",
                    fontFamily: "monospace"
                  }}>
                    LIVE STREAM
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
                    <p className="log-text" style={{ color: "var(--accent)", fontWeight: "600", margin: 0, fontSize: "11.5px" }}>
                      {uiStatus}
                    </p>
                  </div>
                 
                  {liveSteps.length > 0 && (
                    <div className="metrics-profiler" style={{ borderTop: "1px solid var(--surface-2)", paddingTop: "8px" }}>
                      <div style={{ color: "var(--text-3)", fontSize: "10px", marginBottom: "8px", letterSpacing: "0.6px", fontWeight: "bold" }}>
                        PIPELINE EXECUTION STAGES:
                      </div>
                     
                      {liveSteps.map((step) => {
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
                          <div
                            key={step.id}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              fontSize: "11px",
                              margin: "5px 0",
                              color: stepColor
                            }}
                          >
                            <span>Stage {step.id}: {step.name}</span>
                            <span style={{ fontWeight: "600" }}>{statusMarker}</span>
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
                              {selectedModelEngine}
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
                            {modelSelectionReason}
                          </p>
                        </div>
                      </div>

                      {uiPerformanceMetrics && !isUiLoading && (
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
                          <span>{uiPerformanceMetrics.total_duration_sec}s</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* DUAL FILE UPLOAD: SINGLE IMAGE OR .ZIP ARCHIVE */}
              <div className="upload-wrapper" style={{ flexShrink: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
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
                <div className="source-preview-container" style={{ flexShrink: 0 }}>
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
                disabled={isUiLoading || !selectedFile || isUnzipping}
                className={`process-button ${isUiLoading ? "btn-loading" : ""}`}
                style={{ flexShrink: 0, marginTop: "8px" }}
              >
                {isUiLoading ? "Running Pipeline Engine..." : "Run Code Engine Pipeline"}
              </button>

            </div>
          </section>
    </>
  );
}
