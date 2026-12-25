import React, { useContext } from "react";
import { AppCtx } from "../../context/AppCtx";
import { ProjectImage } from "../workspace/ProjectImage";
import { getTarget } from "../../targets";

function buildBatchSimilarityLog(screen, target) {
  const lines = [
    `Screen ${String(screen.index).padStart(2, "0")}: ${screen.filename}`,
    `Target: ${getTarget(target).label}`,
    `Status: ${screen.status || "—"}`,
  ];
  if (screen.error) lines.push(`Error: ${screen.error}`);
  lines.push(
    `Match: ${screen.match_status || "—"}`,
    `CLIP visual similarity: ${screen.clip_similarity !== null && screen.clip_similarity !== undefined ? `${screen.clip_similarity}%` : "—"}`,
    `Relevance: ${screen.relevance_score !== null && screen.relevance_score !== undefined ? `${Math.round(Number(screen.relevance_score) * 100)}%` : "—"}`,
    `Coverage: ${screen.coverage_score !== null && screen.coverage_score !== undefined ? `${Math.round(Number(screen.coverage_score) * 100)}%` : "—"}`,
    `Engine: ${screen.model_used || "—"}`,
    `Artifact ref: ${screen.artifact_ref || "—"}`,
  );
  if (screen.reasoning) lines.push(`Reasoning: ${screen.reasoning}`);
  if (screen.similarity) lines.push(`Retrieval log: ${screen.similarity}`);
  return lines.join("\n");
}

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
    batchScreenFocus,
    batchScreenList,
    setWorkspaceScreenIndex,
    setActiveUiTab,
  } = useContext(AppCtx);

  const isBatch = Boolean(batchScreenFocus?.screen);
  const batch = batchScreenFocus;
  const screen = batch?.screen || null;
  const batchFailed = isBatch && screen.status === "failed";
  const loading = Boolean(isBatch && batch.loading);

  const colors = isBatch ? (screen.colors || []) : (colorsOutput || []);
  const ocrText = isBatch
    ? (batch.ocr && batch.ocr.length ? JSON.stringify(batch.ocr, null, 2) : "")
    : (ocrOutput ? JSON.stringify(ocrOutput, null, 2) : "");
  const jsonText = isBatch ? (batch.irContent || "") : (uiJsonOutput || "");
  const similarityText = isBatch
    ? buildBatchSimilarityLog(screen, batch.target)
    : (similarityOutput || "");

  const hasBatchEval = isBatch && (
    screen.match_status
    || screen.relevance_score !== null && screen.relevance_score !== undefined
    || screen.coverage_score !== null && screen.coverage_score !== undefined
  );
  const irEval = isBatch
    ? (hasBatchEval ? {
        status: screen.match_status || "—",
        relevance: Number(screen.relevance_score || 0),
        coverage: Number(screen.coverage_score || 0),
        unresolved: screen.unresolved_requirements || [],
        coverage_details: screen.coverage_details || null,
        target_matched: screen.target_matched,
        retrieval_distance: screen.retrieval_distance,
      } : null)
    : irEvaluationResult;

  const clip = isBatch
    ? (screen.clip_similarity !== null && screen.clip_similarity !== undefined ? screen.clip_similarity : null)
    : clipSimilarity;

  const screens = batchScreenList || [];
  const loadingBlock = (
    <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, color: "var(--text-3)", fontSize: 12 }}>
      <span className="spin-ring" /> Loading screen analysis…
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", width: "100%", overflow: "hidden", minHeight: 0 }}>

      {/* Per-screen selector bar (batch projects only) */}
      {isBatch && (
        <div
          style={{
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
            padding: "7px 12px",
            borderBottom: "1px solid var(--border-strong)",
            background: "var(--surface)",
            fontSize: 11.5,
          }}
        >
          <span style={{ fontSize: 10.5, fontWeight: 700, color: "var(--text-3)", letterSpacing: "0.6px" }}>
            SCREEN ANALYSIS
          </span>
          {screens.length > 0 ? (
            <select
              aria-label="Select screen"
              value={screen.index}
              onChange={(e) => setWorkspaceScreenIndex(Number(e.target.value))}
              style={{
                padding: "4px 6px", borderRadius: 5, border: "1px solid var(--border-strong)",
                background: "var(--bg)", color: "var(--text)", fontSize: 11.5, maxWidth: 240,
              }}
            >
              {screens.map((s) => (
                <option key={s.index} value={s.index}>
                  {String(s.index).padStart(2, "0")}. {s.filename}{s.status === "failed" ? " (failed)" : ""}
                </option>
              ))}
            </select>
          ) : (
            <span style={{ color: "var(--text-2)" }}>
              {String(screen.index).padStart(2, "0")}. {screen.filename}
            </span>
          )}
          <span style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 6px", borderRadius: 4, background: "var(--accent-soft)", color: "var(--accent-strong)", border: "1px solid var(--accent-border)" }}>
            {getTarget(batch.target).label}
          </span>
          {clip !== null && (
            <span style={{ color: "var(--text-3)" }}>CLIP {clip}%</span>
          )}
          <span style={{ fontWeight: 700, color: batchFailed ? "var(--danger)" : "var(--success)" }}>
            {batchFailed ? "FAILED" : "OK"}
          </span>
          <button
            type="button"
            onClick={() => setActiveUiTab("workspace")}
            style={{
              marginLeft: "auto", padding: "4px 9px", borderRadius: 5, cursor: "pointer",
              fontSize: 11, fontWeight: 600, border: "1px solid var(--border-strong)",
              background: "var(--surface-2)", color: "var(--text-2)",
            }}
          >
            Open workspace
          </button>
        </div>
      )}

      <div style={{ flex: 1, minHeight: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
        {batchFailed ? (
          <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: 20 }}>
            <div style={{ maxWidth: 640, margin: "20px auto", padding: 18, borderRadius: 8, border: "1px solid var(--danger)", background: "var(--surface-2)" }}>
              <h4 style={{ margin: "0 0 8px 0", color: "var(--danger)", fontSize: 14 }}>
                Screen failed: {String(screen.index).padStart(2, "0")}. {screen.filename}
              </h4>
              <p style={{ margin: 0, color: "var(--text-2)", fontSize: 12.5, whiteSpace: "pre-wrap" }}>
                {screen.error || "This screen failed during the pipeline and produced no analysis artifacts."}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* 1. UI Elements View */}
            {activeAnalysisSubTab === "sam" && (
              <div className="viewport-content centered-flex" style={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
                {loading ? loadingBlock : isBatch ? (
                  screen.sam_file ? (
                    <div className="segmented-preview-container">
                      <ProjectImage
                        projectId={batch.projectId}
                        path={screen.sam_file}
                        alt={`${screen.filename} SAM segmentation`}
                        style={{ maxWidth: "100%", maxHeight: "70vh", objectFit: "contain", borderRadius: 4 }}
                        fallback="SAM segmentation image unavailable"
                      />
                    </div>
                  ) : (
                    <div className="empty-state">
                      <span className="empty-icon"></span>
                      <p>No SAM segmentation image was stored for this screen.</p>
                    </div>
                  )
                ) : samPreview ? (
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
                {loading ? loadingBlock : ocrText ? (
                  <pre className="code-block" style={{ margin: 0 }}>
                    <code>{ocrText}</code>
                  </pre>
                ) : (
                  <div className="empty-state">
                    <span className="empty-icon"></span>
                    <p>{isBatch ? "No OCR text was stored for this screen." : "Text extracted from the screen will render here."}</p>
                  </div>
                )}
              </div>
            )}

            {/* 3. Color Palette Output */}
            {activeAnalysisSubTab === "colors" && (
              <div className="viewport-content centered-flex" style={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
                {loading ? loadingBlock : colors && colors.length > 0 ? (
                  <div className="colors-grid">
                    {colors.map((color, idx) => (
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
                    <p>{isBatch ? "No colors were recorded for this screen." : "Extracted hexadecimal design colors will display here."}</p>
                  </div>
                )}
              </div>
            )}

            {/* 4. UI Structure Output */}
            {activeAnalysisSubTab === "json" && (
              <div className="viewport-content code-layout" style={{ flex: 1, minHeight: 0, overflowY: "auto", position: "relative" }}>
                {loading ? loadingBlock : jsonText ? (
                  <pre className="code-block" style={{ margin: 0 }}>
                    <code>{jsonText}</code>
                  </pre>
                ) : (
                  <div className="empty-state">
                    <span className="empty-icon"></span>
                    <p>{isBatch ? "No DesignIR file is available for this screen." : "Generated UI structure hierarchy will render here."}</p>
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
                {loading ? loadingBlock : (similarityText || irEval || clip !== null) ? (
                  <div className="similarity-container" style={{ display: "flex", flexDirection: "column", gap: "20px", minHeight: "min-content" }}>

                    {/* Accuracy Engine Status & Relevance Card */}
                    {irEval && (
                      <div style={{
                        background: "var(--surface-2)",
                        border: "1px solid var(--border-strong)",
                        borderRadius: "8px",
                        padding: "16px"
                      }}>
                        <h4 style={{ color: "var(--accent)", margin: "0 0 10px 0" }}>Retrieval Match Telemetry</h4>
                        <div className="stat-grid-3">
                          <div>
                            <span style={{ fontSize: "10.5px", color: "var(--text-3)" }}>STATUS</span>
                            <div style={{ fontWeight: "bold", color: irEval.status === "FULL_MATCH" ? "var(--success)" : "var(--warning)" }}>{irEval.status}</div>
                          </div>
                          <div>
                            <span style={{ fontSize: "10.5px", color: "var(--text-3)" }}>RETRIEVAL SIMILARITY</span>
                            <div style={{ fontWeight: "bold", color: "var(--accent)" }}>{Math.round(irEval.relevance * 100)}%</div>
                          </div>
                          <div>
                            <span style={{ fontSize: "10.5px", color: "var(--text-3)" }}>DESIGN COVERAGE</span>
                            <div style={{ fontWeight: "bold", color: "var(--accent)" }}>{Math.round(irEval.coverage * 100)}%</div>
                          </div>
                        </div>
                        <p style={{ margin: "10px 0 0 0", fontSize: "10.5px", color: "var(--text-3)", lineHeight: 1.45 }}>
                          Repo-retrieval match, not generated-code accuracy: <strong>Retrieval similarity</strong> is the
                          embedding match to the closest usable stored component (target-aware); <strong>Design coverage</strong> is
                          recursive element-type F1 (70%) + text-token overlap (20%) + color overlap (10%).
                          {irEval.target_matched === false ? " The stored candidate has a different target framework, so it cannot be reused." : ""}
                        </p>
                        {irEval.coverage_details && (
                          <div style={{ marginTop: "8px", fontSize: "10.5px", color: "var(--text-2)", lineHeight: 1.45 }}>
                            <strong>Coverage breakdown:</strong> types {Math.round((irEval.coverage_details.type_f1 || 0) * 100)}%
                            {" "}(precision {Math.round((irEval.coverage_details.type_precision || 0) * 100)}% / recall {Math.round((irEval.coverage_details.type_recall || 0) * 100)}%)
                            {" • "}text {Math.round((irEval.coverage_details.text_similarity || 0) * 100)}%
                            {" • "}colors {Math.round((irEval.coverage_details.color_similarity || 0) * 100)}%
                            {" • "}elements {irEval.coverage_details.required_elements} vs {irEval.coverage_details.candidate_elements}
                          </div>
                        )}
                        {irEval.unresolved && irEval.unresolved.length > 0 && (
                          <div style={{ borderTop: "1px dashed var(--border-strong)", paddingTop: "8px" }}>
                            <span style={{ fontSize: "10px", color: "var(--danger)", fontWeight: "bold" }}>UNRESOLVED REQUIREMENTS:</span>
                            <ul style={{ margin: "4px 0 0 16px", padding: 0, fontSize: "11px", color: "var(--text-2)" }}>
                              {irEval.unresolved.map((u, i) => <li key={i}>{u}</li>)}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Visual Match Quality Ring */}
                    {clip !== null && clip !== undefined && (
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
                            background: `conic-gradient(var(--success) ${clip * 3.6}deg, var(--border-strong) 0deg)`,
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
                              <span style={{ color: "var(--success)", fontSize: "24px", fontWeight: "bold" }}>{clip}%</span>
                              <span style={{ color: "var(--text-3)", fontSize: "9px", textTransform: "uppercase" }}>Visual Match</span>
                            </div>
                          </div>

                          <div style={{ textAlign: "left" }}>
                            <h4 style={{ color: "var(--accent)", margin: "0 0 5px 0" }}>CLIP Visual Similarity</h4>
                            <p style={{ color: "var(--text-3)", fontSize: "12px", margin: "0", maxWidth: "400px" }}>
                              Compares the original screenshot with the rendered companion HTML (independent of the retrieval scores above).
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Render Visual Comparison Side-by-Side */}
                    {isBatch ? (
                      screen.original_file && screen.render_file && (
                        <div className="visual-side-by-side">
                          <div style={{ background: "var(--surface-2)", border: "1px solid var(--border-strong)", borderRadius: "8px", padding: "10px", textAlign: "center" }}>
                            <h4 style={{ color: "var(--text-3)", margin: "0 0 8px 0", fontSize: "12px" }}>ORIGINAL INPUT VIEW</h4>
                            <ProjectImage
                              projectId={batch.projectId}
                              path={screen.original_file}
                              alt="Original input mockup"
                              style={{ maxWidth: "100%", maxHeight: "400px", objectFit: "contain", borderRadius: "4px", margin: "0 auto", display: "block" }}
                              fallback="Original image unavailable"
                            />
                          </div>
                          <div style={{ background: "var(--surface-2)", border: "1px solid var(--border-strong)", borderRadius: "8px", padding: "10px", textAlign: "center" }}>
                            <h4 style={{ color: "var(--text-3)", margin: "0 0 8px 0", fontSize: "12px" }}>RENDERED MOCKUP</h4>
                            <ProjectImage
                              projectId={batch.projectId}
                              path={screen.render_file}
                              alt="Rendered preview mockup"
                              style={{ maxWidth: "100%", maxHeight: "400px", objectFit: "contain", borderRadius: "4px", margin: "0 auto", display: "block" }}
                              fallback="Rendered mockup unavailable"
                            />
                          </div>
                        </div>
                      )
                    ) : (htmlRenderPreview && imagePreview && (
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
                    ))}

                    <div className="similarity-card" style={{ width: "100%" }}>
                      <h3 style={{ marginBottom: "15px", color: "var(--text)", fontSize: "14px" }}>
                        {isBatch ? "Screen Retrieval Match Log" : "Retrieval Match Log"}
                      </h3>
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
                        <code>{similarityText || "No matching logs stored."}</code>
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
          </>
        )}
      </div>
    </div>
  );
}
