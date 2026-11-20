import React, { useContext } from "react";
import { AppCtx } from "../../context/AppCtx";

export function AnalysisView() {
  const {
    imagePreview,
    activeAnalysisSubTab,
    irEvaluationResult,
    samPreview,
    ocrOutput,
    colorsOutput,
    similarityOutput,
    uiJsonOutput,
    htmlRenderPreview,
    clipSimilarity,
  } = useContext(AppCtx);

  return (
    <>
                <div style={{ display: "flex", flexDirection: "column", height: "100%", width: "100%", overflow: "hidden", minHeight: 0 }}>

                  {/* 1. UI Elements View */}
                  {activeAnalysisSubTab === "sam" && (
                    <div className="viewport-content centered-flex" style={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
                      {samPreview ? (
                        <div className="segmented-preview-container">
                          <img src={samPreview} alt="Detected UI elements layout output" className="segmented-img" />
                        </div>
                      ) : (
                        <div className="empty-state">
                          <span className="empty-icon"></span>
                          <p>Detected UI elements layout results will render here after execution.</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 2. Extracted Text Output */}
                  {activeAnalysisSubTab === "ocr" && (
                    <div className="viewport-content code-layout" style={{ flex: 1, minHeight: 0, overflowY: "auto", position: "relative" }}>
                      {ocrOutput ? (
                        <pre className="code-block" style={{ margin: 0 }}>
                          <code>{JSON.stringify(ocrOutput, null, 2)}</code>
                        </pre>
                      ) : (
                        <div className="empty-state">
                          <span className="empty-icon"></span>
                          <p>Text extracted from the screen will render here.</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. Color Palette Output */}
                  {activeAnalysisSubTab === "colors" && (
                    <div className="viewport-content centered-flex" style={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
                      {colorsOutput && colorsOutput.length > 0 ? (
                        <div className="colors-grid">
                          {colorsOutput.map((color, idx) => (
                            <div key={idx} className="color-swatch-card">
                              <div className="color-preview-circle" style={{ backgroundColor: color }}></div>
                              <div className="color-meta-info">
                                <span className="color-swatch-id">ID: {idx}</span>
                                <span className="color-swatch-hex">{color}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="empty-state">
                          <span className="empty-icon"></span>
                          <p>Extracted hexadecimal design colors will display here.</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 4. UI Structure Output */}
                  {activeAnalysisSubTab === "json" && (
                    <div className="viewport-content code-layout" style={{ flex: 1, minHeight: 0, overflowY: "auto", position: "relative" }}>
                      {uiJsonOutput ? (
                        <pre className="code-block" style={{ margin: 0 }}>
                          <code>{uiJsonOutput}</code>
                        </pre>
                      ) : (
                        <div className="empty-state">
                          <span className="empty-icon"></span>
                          <p>Generated UI structure hierarchy will render here.</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 5. Accuracy Check Output */}
                  {activeAnalysisSubTab === "similarity" && (
                    <div
                      className="viewport-content"
                      style={{
                        flex: 1,
                        minHeight: 0,
                        overflowY: "auto",
                        padding: "20px",
                        display: "block"
                      }}
                    >
                      {similarityOutput ? (
                        <div className="similarity-container" style={{ display: "flex", flexDirection: "column", gap: "20px", minHeight: "min-content" }}>
                         
                          {/* Accuracy Engine Status & Relevance Card */}
                          {irEvaluationResult && (
                            <div style={{
                              background: "var(--surface-2)",
                              border: "1px solid var(--border-strong)",
                              borderRadius: "8px",
                              padding: "16px"
                            }}>
                              <h4 style={{ color: "var(--accent)", margin: "0 0 10px 0" }}>Accuracy & Match Telemetry</h4>
                              <div className="stat-grid-3">
                                <div>
                                  <span style={{ fontSize: "10.5px", color: "var(--text-3)" }}>STATUS</span>
                                  <div style={{ fontWeight: "bold", color: irEvaluationResult.status === "FULL_MATCH" ? "var(--success)" : "var(--warning)" }}>{irEvaluationResult.status}</div>
                                </div>
                                <div>
                                  <span style={{ fontSize: "10.5px", color: "var(--text-3)" }}>RELEVANCE SCORE</span>
                                  <div style={{ fontWeight: "bold", color: "var(--accent)" }}>{Math.round(irEvaluationResult.relevance * 100)}%</div>
                                </div>
                                <div>
                                  <span style={{ fontSize: "10.5px", color: "var(--text-3)" }}>COVERAGE SCORE</span>
                                  <div style={{ fontWeight: "bold", color: "var(--accent)" }}>{Math.round(irEvaluationResult.coverage * 100)}%</div>
                                </div>
                              </div>
                              {irEvaluationResult.unresolved && irEvaluationResult.unresolved.length > 0 && (
                                <div style={{ borderTop: "1px dashed var(--border-strong)", paddingTop: "8px" }}>
                                  <span style={{ fontSize: "10px", color: "var(--danger)", fontWeight: "bold" }}>UNRESOLVED REQUIREMENTS:</span>
                                  <ul style={{ margin: "4px 0 0 16px", padding: 0, fontSize: "11px", color: "var(--text-2)" }}>
                                    {irEvaluationResult.unresolved.map((u, i) => <li key={i}>{u}</li>)}
                                  </ul>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Visual Match Quality Ring */}
                          {clipSimilarity !== null && (
                            <div className="visual-alignment-metrics" style={{
                              background: "var(--surface-2)",
                              border: "1px solid var(--border-strong)",
                              borderRadius: "8px",
                              padding: "20px",
                              textAlign: "center"
                            }}>
                              <h3 style={{ margin: "0 0 10px 0", color: "var(--text)", fontSize: "16px" }}>Reconstruction Quality</h3>
                              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "15px" }}>
                                <div className="progress-circle-indicator" style={{
                                  position: "relative",
                                  width: "120px",
                                  height: "120px",
                                  borderRadius: "50%",
                                  background: `conic-gradient(var(--success) ${clipSimilarity * 3.6}deg, var(--border-strong) 0deg)`,
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center"
                                }}>
                                  <div style={{
                                    width: "100px",
                                    height: "100px",
                                    borderRadius: "50%",
                                    background: "var(--surface-2)",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    flexDirection: "column"
                                  }}>
                                    <span style={{ color: "var(--success)", fontSize: "24px", fontWeight: "bold" }}>{clipSimilarity}%</span>
                                    <span style={{ color: "var(--text-3)", fontSize: "9px", textTransform: "uppercase" }}>Visual Match</span>
                                  </div>
                                </div>
                               
                                <div style={{ textAlign: "left" }}>
                                  <h4 style={{ color: "var(--accent)", margin: "0 0 5px 0" }}>Semantic Visual Verification</h4>
                                  <p style={{ color: "var(--text-3)", fontSize: "12px", margin: "0", maxWidth: "400px" }}>
                                    Evaluates structural similarities and color themes between original source inputs and compiled HTML outputs.
                                  </p>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Render Visual Comparison Side-by-Side */}
                          {htmlRenderPreview && imagePreview && (
                            <div className="visual-side-by-side">
                              <div style={{ background: "var(--surface-2)", border: "1px solid var(--border-strong)", borderRadius: "8px", padding: "10px" }}>
                                <h4 style={{ color: "var(--text-3)", margin: "0 0 8px 0", textAlign: "center", fontSize: "12px" }}>ORIGINAL INPUT VIEW</h4>
                                <img src={imagePreview} alt="Original input mockup" style={{ width: "100%", height: "auto", maxHeight: "400px", objectFit: "contain", borderRadius: "4px" }} />
                              </div>
                             
                              <div style={{ background: "var(--surface-2)", border: "1px solid var(--border-strong)", borderRadius: "8px", padding: "10px" }}>
                                <h4 style={{ color: "var(--text-3)", margin: "0 0 8px 0", textAlign: "center", fontSize: "12px" }}>RENDERED MOCKUP</h4>
                                <img src={htmlRenderPreview} alt="Rendered preview mockup" style={{ width: "100%", height: "auto", maxHeight: "400px", objectFit: "contain", borderRadius: "4px" }} />
                              </div>
                            </div>
                          )}

                          <div className="similarity-card" style={{ width: "100%" }}>
                            <h3 style={{ marginBottom: "15px", color: "var(--text)", fontSize: "14px" }}>Design Matching & Retrieval Log</h3>
                            <pre style={{
                              backgroundColor: "var(--surface)",
                              padding: "15px",
                              borderRadius: "6px",
                              border: "1px solid var(--border-strong)",
                              color: "var(--accent)",
                              fontFamily: "monospace",
                              fontSize: "12px",
                              lineHeight: "1.5",
                              whiteSpace: "pre-wrap",
                              overflowX: "auto"
                            }}>
                              <code>{similarityOutput}</code>
                            </pre>
                          </div>
                        </div>
                      ) : (
                        <div className="empty-state">
                          <span className="empty-icon"></span>
                          <p>Visual accuracy check and matching logs will display here.</p>
                        </div>
                      )}
                    </div>
                  )}

                </div>
    </>
  );
}
