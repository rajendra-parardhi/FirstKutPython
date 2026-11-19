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
                  background: "linear-gradient(135deg, #1e293b, #0f172a)",
                  border: "1px solid #38bdf8",
                  borderRadius: "6px",
                  color: "#38bdf8",
                  fontSize: "12px",
                  fontWeight: "bold",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  boxShadow: "0 4px 12px rgba(0, 0, 0, 0.3)",
                  flexShrink: 0
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span></span>
                  <span>Knowledge Base</span>
                </div>
                <span style={{
                  background: uiJsonOutput ? "#10b98125" : "#64748b25",
                  color: uiJsonOutput ? "#34d399" : "#94a3b8",
                  border: `1px solid ${uiJsonOutput ? "#10b981" : "#475569"}`,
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
                  border: "1px solid #334155",
                  borderRadius: "8px",
                  backgroundColor: "#0b1329",
                  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.45)",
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
                    backgroundColor: "#1e293b",
                    borderBottom: "1px solid #334155",
                    flexShrink: 0
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center" }}>
                    <span className="term-dot red" style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "#ef4444", marginRight: "6px" }}></span>
                    <span className="term-dot yellow" style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "#f59e0b", marginRight: "6px" }}></span>
                    <span className="term-dot green" style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "#10b981", marginRight: "10px" }}></span>
                    <span className="term-title" style={{ color: "#cbd5e1", fontSize: "11px", fontWeight: "bold", fontFamily: "monospace", textTransform: "uppercase", letterSpacing: "0.8px" }}>
                      SYSTEM LOGS & PIPELINE TELEMETRY
                    </span>
                  </div>

                  <span style={{
                    fontSize: "9px",
                    background: "#0284c7",
                    color: "#ffffff",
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
                    <span style={{ color: "#38bdf8", fontSize: "12px" }}>❯</span>
                    <p className="log-text" style={{ color: "#38bdf8", fontWeight: "600", margin: 0, fontSize: "11.5px" }}>
                      {uiStatus}
                    </p>
                  </div>
                 
                  {liveSteps.length > 0 && (
                    <div className="metrics-profiler" style={{ borderTop: "1px solid #1e293b", paddingTop: "8px" }}>
                      <div style={{ color: "#94a3b8", fontSize: "10px", marginBottom: "8px", letterSpacing: "0.6px", fontWeight: "bold" }}>
                        PIPELINE EXECUTION STAGES:
                      </div>
                     
                      {liveSteps.map((step) => {
                        let stepColor = "#64748b";
                        let statusMarker = "waiting";
                       
                        if (step.status === "completed") {
                          stepColor = "#34d399";
                          statusMarker = `✓ ${step.duration}`;
                        } else if (step.status === "processing") {
                          stepColor = "#fbbf24";
                          statusMarker = "processing...";
                        } else if (step.status === "failed") {
                          stepColor = "#f87171";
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
                          backgroundColor: "#111c38",
                          borderRadius: "6px",
                          border: "1px solid #1e293b",
                          display: "flex",
                          flexDirection: "column",
                          gap: "6px"
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ color: "#94a3b8", fontSize: "10.5px", fontWeight: "bold" }}>SYNTHESIS ENGINE:</span>
                         
                          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                            <span style={{
                              color: "#38bdf8",
                              backgroundColor: "#0369a120",
                              border: "1px solid #0284c7",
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
                                background: "#0284c7",
                                color: "#ffffff",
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

                        <div style={{ borderTop: "1px dashed #1e293b", paddingTop: "6px", marginTop: "2px" }}>
                          <span style={{ color: "#f59e0b", fontSize: "10px", fontWeight: "bold", display: "block", marginBottom: "3px" }}>
                            ELABORATED ARCHITECTURAL CONTEXT:
                          </span>
                          <p style={{ color: "#cbd5e1", fontSize: "10.5px", lineHeight: "1.4", margin: 0 }}>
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
                            borderTop: "1px dashed #334155",
                            paddingTop: "8px",
                            fontWeight: "bold",
                            color: "#60a5fa"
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
                      background: "#1e293b",
                      border: "1px dashed #38bdf8",
                      borderRadius: "6px",
                      color: "#38bdf8",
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
                      <span style={{ fontSize: "10.5px", color: "#38bdf8", fontWeight: "600" }}>
                        {formatFileSize(selectedFile.size)}
                      </span>
                    )}
                  </div>
                  <img src={imagePreview} alt="Uploaded interface" className="source-img" style={{ maxHeight: "220px", objectFit: "contain" }} />
                  {selectedFile && (
                    <span style={{ fontSize: "11px", color: "#94a3b8", display: "block", marginTop: "4px", textAlign: "center", wordBreak: "break-all" }}>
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
