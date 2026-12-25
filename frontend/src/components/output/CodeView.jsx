import React, { useContext } from "react";
import { AppCtx } from "../../context/AppCtx";
import { getTarget } from "../../targets";
import { LazyReactLivePreview } from "../workspace/LazyReactLivePreview";

export function CodeView() {
  const { activeCodeSubTab, isSideBySidePreview, uiFlutterOutput, uiHtmlOutput, htmlRenderPreview, openInDartPad, target } = useContext(AppCtx);
  const targetMeta = getTarget(target);

  return (
    <>
                <div className="viewport-content code-layout" style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0, padding: 0 }}>

                  {/* Code & Live Preview Layout Area */}
                  <div className={isSideBySidePreview ? "code-split split" : "code-split"}>
                   
                    {/* LEFT PANE: SOURCE CODE DISPLAY */}
                    <div className="code-left" style={{
                      height: "100%",
                      minHeight: 0,
                      overflowY: "auto",
                      padding: "16px"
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
                            <p>Generated {targetMeta.label} implementation code will render here.</p>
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
                        background: "var(--bg)",
                        overflow: "hidden"
                      }}>
                        <div style={{
                          padding: "6px 14px",
                          background: "var(--bg)",
                          borderBottom: "1px solid var(--border-strong)",
                          fontSize: "11px",
                          color: "var(--text-3)",
                          fontWeight: "bold",
                          display: "flex",
                          justifyContent: "space-between",
                          flexShrink: 0
                        }}>
                          <span>LIVE COMPILER PREVIEW</span>
                          <span>
                            {activeCodeSubTab === "html"
                              ? "Live Web Preview"
                              : target === "react_js"
                                ? "Live React Preview"
                                : `${targetMeta.label} Preview`}
                          </span>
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
                                  backgroundColor: "var(--surface)",
                                  border: "1px solid var(--border-strong)",
                                  borderRadius: "6px"
                                }}
                              />
                            ) : (
                              <div className="empty-state">
                                <p>Awaiting HTML code generation to mount live preview...</p>
                              </div>
                            )
                          ) : target === "react_js" && uiFlutterOutput ? (
                            /* Live editable React preview (babel-standalone iframe) */
                            <div style={{ height: "100%", minHeight: "520px", borderRadius: "6px", overflow: "hidden", border: "1px solid var(--border-strong)", background: "#fff" }}>
                              <LazyReactLivePreview code={uiFlutterOutput} height="100%" />
                            </div>
                          ) : (
                            /* Flutter / React Native preview pane */
                            <div style={{ display: "flex", flexDirection: "column", gap: "14px", minHeight: "min-content" }}>
                              {htmlRenderPreview ? (
                                <div style={{ background: "var(--surface-2)", padding: "14px", borderRadius: "8px", border: "1px solid var(--border-strong)", textAlign: "center" }}>
                                  <span style={{ fontSize: "11px", color: "var(--accent)", fontWeight: "bold", display: "block", marginBottom: "8px" }}>
                                    RENDERED MOCKUP
                                  </span>
                                  <img
                                    src={htmlRenderPreview}
                                    alt="Compiled UI visual preview"
                                    style={{ width: "100%", height: "auto", borderRadius: "4px", objectFit: "contain", boxShadow: "var(--shadow-3)" }}
                                  />
                                </div>
                              ) : (
                                <div style={{ background: "var(--surface-2)", padding: "16px", borderRadius: "8px", border: "1px dashed var(--border-strong)", textAlign: "center" }}>
                                  <p style={{ color: "var(--text-3)", fontSize: "12px", margin: 0 }}>
                                    Snapshot will appear here once the pipeline renders the visual alignment check.
                                  </p>
                                </div>
                              )}

                              {target === "flutter" ? (
                                <div style={{ background: "var(--surface)", padding: "16px", borderRadius: "8px", border: "1px solid var(--border-strong)", color: "var(--text-2)", fontSize: "12px", lineHeight: "1.5" }}>
                                  <h4 style={{ color: "var(--accent)", margin: "0 0 6px 0", fontSize: "13px" }}>⚡ Interactive Flutter Sandbox</h4>
                                  <p style={{ margin: "0 0 12px 0", color: "var(--text-3)" }}>
                                    Flutter widgets compile through the Skia/Impeller engine. Launch the interactive editor in DartPad to test and interact with this widget in real-time:
                                  </p>
                                  <button
                                    onClick={openInDartPad}
                                    disabled={!uiFlutterOutput}
                                    style={{
                                      width: "100%",
                                      padding: "10px 14px",
                                      borderRadius: "5px",
                                      background: "var(--accent-hover)",
                                      color: "var(--on-accent)",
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
                              ) : (
                                <div style={{ background: "var(--surface)", padding: "16px", borderRadius: "8px", border: "1px solid var(--border-strong)", color: "var(--text-2)", fontSize: "12px", lineHeight: "1.5" }}>
                                  <h4 style={{ color: "var(--accent)", margin: "0 0 6px 0", fontSize: "13px" }}>React Native preview</h4>
                                  <p style={{ margin: 0, color: "var(--text-3)" }}>
                                    React Native components render in a simulator/device. The rendered mockup above shows the stage-6 visual alignment snapshot; open the Project Workspace to edit the scaffold screens.
                                  </p>
                                </div>
                              )}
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
