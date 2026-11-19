import React, { useContext } from "react";
import { AppCtx } from "../../context/AppCtx";

export function CodeView() {
  const { activeCodeSubTab, isSideBySidePreview, uiFlutterOutput, uiHtmlOutput, htmlRenderPreview, openInDartPad } = useContext(AppCtx);

  return (
    <>
                <div className="viewport-content code-layout" style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0, padding: 0 }}>

                  {/* Code & Live Preview Layout Area */}
                  <div style={{
                    flex: 1,
                    minHeight: 0,
                    overflow: "hidden",
                    display: isSideBySidePreview ? "grid" : "block",
                    gridTemplateColumns: isSideBySidePreview ? "1fr 1fr" : "1fr",
                    height: "100%"
                  }}>
                   
                    {/* LEFT PANE: SOURCE CODE DISPLAY */}
                    <div style={{
                      height: "100%",
                      minHeight: 0,
                      overflowY: "auto",
                      padding: "16px",
                      borderRight: isSideBySidePreview ? "1px solid #334155" : "none"
                    }}>
                      {activeCodeSubTab === "html" ? (
                        uiHtmlOutput ? (
                          <pre className="code-block" style={{ margin: 0 }}>
                            <code>{uiHtmlOutput}</code>
                          </pre>
                        ) : (
                          <div className="empty-state">
                            <span className="empty-icon"></span>
                            <p>Generated semantic HTML5 structural layout and CSS code will render here.</p>
                          </div>
                        )
                      ) : (
                        uiFlutterOutput ? (
                          <pre className="code-block" style={{ margin: 0 }}>
                            <code>{uiFlutterOutput}</code>
                          </pre>
                        ) : (
                          <div className="empty-state">
                            <span className="empty-icon"></span>
                            <p>Generated Dart/Flutter widgets implementation code will render here.</p>
                          </div>
                        )
                      )}
                    </div>

                    {/* RIGHT PANE: LIVE SIDE-BY-SIDE COMPILER & PREVIEW */}
                    {isSideBySidePreview && (
                      <div style={{
                        height: "100%",
                        minHeight: 0,
                        display: "flex",
                        flexDirection: "column",
                        background: "#020617",
                        overflow: "hidden"
                      }}>
                        <div style={{
                          padding: "6px 14px",
                          background: "#0b1329",
                          borderBottom: "1px solid #334155",
                          fontSize: "11px",
                          color: "#94a3b8",
                          fontWeight: "bold",
                          display: "flex",
                          justifyContent: "space-between",
                          flexShrink: 0
                        }}>
                          <span>LIVE COMPILER PREVIEW</span>
                          <span>{activeCodeSubTab === "html" ? "Live Web Preview" : "Mobile App Preview"}</span>
                        </div>

                        {/* Preview Scrollable Viewport */}
                        <div style={{ flex: 1, minHeight: 0, padding: "14px", overflowY: "auto" }}>
                          {activeCodeSubTab === "html" ? (
                            uiHtmlOutput ? (
                              <iframe
                                title="Live Web Preview"
                                srcDoc={uiHtmlOutput}
                                sandbox="allow-scripts"
                                style={{
                                  width: "100%",
                                  height: "100%",
                                  minHeight: "520px",
                                  backgroundColor: "#ffffff",
                                  border: "1px solid #334155",
                                  borderRadius: "6px"
                                }}
                              />
                            ) : (
                              <div className="empty-state">
                                <p>Awaiting HTML code generation to mount live preview...</p>
                              </div>
                            )
                          ) : (
                            /* Flutter Preview Pane */
                            <div style={{ display: "flex", flexDirection: "column", gap: "14px", minHeight: "min-content" }}>
                              {htmlRenderPreview ? (
                                <div style={{ background: "#1e293b", padding: "14px", borderRadius: "8px", border: "1px solid #334155", textAlign: "center" }}>
                                  <span style={{ fontSize: "11px", color: "#38bdf8", fontWeight: "bold", display: "block", marginBottom: "8px" }}>
                                    RENDERED MOCKUP
                                  </span>
                                  <img
                                    src={htmlRenderPreview}
                                    alt="Compiled UI visual preview"
                                    style={{ width: "100%", height: "auto", borderRadius: "4px", objectFit: "contain", boxShadow: "0 4px 12px rgba(0,0,0,0.4)" }}
                                  />
                                </div>
                              ) : (
                                <div style={{ background: "#1e293b", padding: "16px", borderRadius: "8px", border: "1px dashed #334155", textAlign: "center" }}>
                                  <p style={{ color: "#94a3b8", fontSize: "12px", margin: 0 }}>
                                    Snapshot will appear here once the pipeline renders the visual alignment check.
                                  </p>
                                </div>
                              )}

                              <div style={{ background: "#0f172a", padding: "16px", borderRadius: "8px", border: "1px solid #334155", color: "#cbd5e1", fontSize: "12px", lineHeight: "1.5" }}>
                                <h4 style={{ color: "#38bdf8", margin: "0 0 6px 0", fontSize: "13px" }}>⚡ Interactive Flutter Sandbox</h4>
                                <p style={{ margin: "0 0 12px 0", color: "#94a3b8" }}>
                                  Flutter widgets compile through the Skia/Impeller engine. Launch the interactive editor in DartPad to test and interact with this widget in real-time:
                                </p>
                                <button
                                  onClick={openInDartPad}
                                  disabled={!uiFlutterOutput}
                                  style={{
                                    width: "100%",
                                    padding: "10px 14px",
                                    borderRadius: "5px",
                                    background: "#0284c7",
                                    color: "#ffffff",
                                    border: "none",
                                    fontWeight: "bold",
                                    fontSize: "12px",
                                    cursor: uiFlutterOutput ? "pointer" : "not-allowed",
                                    opacity: uiFlutterOutput ? 1 : 0.5,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    gap: "8px"
                                  }}
                                >
                                  <span></span> Open in Live Playground
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                  </div>

                </div>
    </>
  );
}
