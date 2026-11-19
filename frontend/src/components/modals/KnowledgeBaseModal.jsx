import React, { useContext } from "react";
import { AppCtx } from "../../context/AppCtx";

export function KnowledgeBaseModal() {
  const {
    selectedFile,
    imagePreview,
    isKnowledgeBaseOpen,
    setIsKnowledgeBaseOpen,
    kbTab,
    setKbTab,
    kbLoading,
    kbMessage,
    setKbMessage,
    githubUrl,
    setGithubUrl,
    ocrOutput,
    colorsOutput,
    uiJsonOutput,
    handleKbFileUpload,
    handleGithubIngest,
    copyToClipboard,
  } = useContext(AppCtx);

  return (
    <>
      {isKnowledgeBaseOpen && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            backgroundColor: "rgba(0, 0, 0, 0.8)",
            backdropFilter: "blur(5px)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 10001
          }}
          onClick={() => setIsKnowledgeBaseOpen(false)}
        >
          <div
            style={{
              backgroundColor: "#0f172a",
              border: "1px solid #38bdf8",
              borderRadius: "10px",
              width: "650px",
              maxWidth: "92vw",
              maxHeight: "85vh",
              padding: "24px",
              boxShadow: "0 20px 45px rgba(0, 0, 0, 0.7)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
              color: "#f8fafc",
              overflow: "hidden"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #334155", paddingBottom: "12px" }}>
              <h3 style={{ margin: 0, fontSize: "16px", color: "#38bdf8", display: "flex", alignItems: "center", gap: "8px" }}>
                <span></span> Ingested Knowledge Base Repository
              </h3>
              <button
                onClick={() => setIsKnowledgeBaseOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#94a3b8",
                  fontSize: "18px",
                  cursor: "pointer"
                }}
              >
                ✕
              </button>
            </div>

            <div role="tablist" aria-label="Knowledge source" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "8px" }}>
              {[
                ["zip", "UI Images"],
                ["doc", "Documents"],
                ["github", "GitHub Repo"],
                ["sql", "Local SQL DB"]
              ].map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={kbTab === tab}
                  onClick={() => { setKbTab(tab); setKbMessage(null); }}
                  style={{
                    padding: "9px 6px",
                    border: kbTab === tab ? "1px solid #38bdf8" : "1px solid #334155",
                    borderRadius: "4px",
                    background: kbTab === tab ? "#1e293b" : "#0f172a",
                    color: kbTab === tab ? "#38bdf8" : "#94a3b8",
                    fontSize: "12px",
                    cursor: "pointer",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {kbTab === "zip" && (
              <div>
                <label htmlFor="kb-zip" style={{ display: "block", marginBottom: "6px", color: "#cbd5e1", fontSize: "12px" }}>
                  UI screenshots archive (.zip)
                </label>
                <input id="kb-zip" type="file" accept=".zip" disabled={kbLoading} onChange={(event) => handleKbFileUpload(event, "ingest_zip")} />
              </div>
            )}

            {kbTab === "doc" && (
              <div>
                <label htmlFor="kb-document" style={{ display: "block", marginBottom: "6px", color: "#cbd5e1", fontSize: "12px" }}>
                  Design specifications (.pdf, .xlsx, .xls, .csv)
                </label>
                <input id="kb-document" type="file" accept=".pdf,.xlsx,.xls,.csv" disabled={kbLoading} onChange={(event) => handleKbFileUpload(event, "ingest_doc")} />
              </div>
            )}

            {kbTab === "sql" && (
              <div>
                <label htmlFor="kb-sql" style={{ display: "block", marginBottom: "6px", color: "#cbd5e1", fontSize: "12px" }}>
                  Local Database / Schemas (.sqlite, .db, .sql dump)
                </label>
                <input id="kb-sql" type="file" accept=".sqlite,.db,.sqlite3,.sql" disabled={kbLoading} onChange={(event) => handleKbFileUpload(event, "ingest_sql")} />
                <p style={{ margin: "6px 0 0 0", fontSize: "11px", color: "#94a3b8", lineHeight: "1.4" }}>
                  💡 <strong>Local SQLite Advantage:</strong> Zero external database setup needed. Automatically indexes tables, DDL schemas, foreign key definitions, and row samples into ChromaDB.
                </p>
              </div>
            )}

            {kbTab === "github" && (
              <form onSubmit={handleGithubIngest} style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                <label htmlFor="kb-github-url" style={{ width: "100%", color: "#cbd5e1", fontSize: "12px" }}>
                  Public GitHub repository URL
                </label>
                <input
                  id="kb-github-url"
                  type="url"
                  required
                  value={githubUrl}
                  onChange={(event) => setGithubUrl(event.target.value)}
                  placeholder="https://github.com/owner/repository"
                  disabled={kbLoading}
                  style={{ flex: "1 1 260px", minWidth: 0, padding: "8px", border: "1px solid #475569", borderRadius: "4px", background: "#020617", color: "#f8fafc" }}
                />
                <button type="submit" disabled={kbLoading} style={{ padding: "8px 12px", border: 0, borderRadius: "4px", background: "#0284c7", color: "white", cursor: kbLoading ? "wait" : "pointer" }}>
                  {kbLoading ? "Indexing..." : "Index repository"}
                </button>
              </form>
            )}

            {kbMessage && (
              <p role="status" aria-live="polite" style={{ margin: 0, color: kbMessage.type === "error" ? "#f87171" : kbMessage.type === "success" ? "#34d399" : "#38bdf8", fontSize: "12px" }}>
                {kbMessage.text}
              </p>
            )}

            {/* Content Body */}
            <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div style={{ backgroundColor: "#1e293b", padding: "10px", borderRadius: "6px", border: "1px solid #334155" }}>
                  <span style={{ fontSize: "10.5px", color: "#94a3b8", textTransform: "uppercase" }}>Ingestion Status</span>
                  <div style={{ fontSize: "12px", color: "#34d399", fontWeight: "bold", marginTop: "4px" }}>
                    {uiJsonOutput ? "✓ Ingested & Indexed in DB" : "Awaiting Input Image Upload"}
                  </div>
                </div>
                <div style={{ backgroundColor: "#1e293b", padding: "10px", borderRadius: "6px", border: "1px solid #334155" }}>
                  <span style={{ fontSize: "10.5px", color: "#94a3b8", textTransform: "uppercase" }}>Embedding Vector</span>
                  <div style={{ fontSize: "12px", color: "#38bdf8", fontWeight: "bold", marginTop: "4px" }}>
                    {uiJsonOutput ? "896-Dim Multi-modal Coordinates" : "None"}
                  </div>
                </div>
              </div>

              {imagePreview && (
                <div>
                  <span style={{ fontSize: "11px", color: "#94a3b8", fontWeight: "bold", display: "block", marginBottom: "6px" }}>
                    CURRENT INGESTED IMAGE BLUEPRINT:
                  </span>
                  <div style={{ display: "flex", gap: "12px", alignItems: "center", background: "#1e293b", padding: "10px", borderRadius: "6px", border: "1px solid #334155" }}>
                    <img src={imagePreview} alt="Knowledge preview" style={{ height: "70px", borderRadius: "4px", border: "1px solid #475569" }} />
                    <div style={{ fontSize: "11px", color: "#cbd5e1", lineHeight: "1.4" }}>
                      <div><strong>File:</strong> {selectedFile ? selectedFile.name : "Custom UI Screen"}</div>
                      <div><strong>Color Nodes Extracted:</strong> {colorsOutput.length}</div>
                      <div><strong>OCR Strings Extracted:</strong> {ocrOutput ? ocrOutput.length : 0}</div>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <span style={{ fontSize: "11px", color: "#f59e0b", fontWeight: "bold" }}>
                    EXTRACTED UI STRUCTURE:
                  </span>
                  {uiJsonOutput && (
                    <button
                      onClick={() => copyToClipboard(uiJsonOutput)}
                      style={{ background: "#334155", color: "#38bdf8", border: "none", borderRadius: "4px", padding: "2px 8px", fontSize: "10px", cursor: "pointer" }}
                    >
                      Copy UI Structure
                    </button>
                  )}
                </div>
                <pre style={{
                  backgroundColor: "#020617",
                  padding: "12px",
                  borderRadius: "6px",
                  border: "1px solid #334155",
                  color: "#38bdf8",
                  fontFamily: "monospace",
                  fontSize: "11px",
                  maxHeight: "180px",
                  overflowY: "auto"
                }}>
                  <code>{uiJsonOutput || "// No UI JSON blueprint loaded. Upload and run the pipeline to ingest knowledge."}</code>
                </pre>
              </div>

            </div>

            {/* Footer */}
            <div style={{ display: "flex", justifyContent: "flex-end", borderTop: "1px solid #334155", paddingTop: "12px" }}>
              <button
                onClick={() => setIsKnowledgeBaseOpen(false)}
                style={{
                  backgroundColor: "#0284c7",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "6px",
                  padding: "8px 16px",
                  fontSize: "12px",
                  fontWeight: "bold",
                  cursor: "pointer"
                }}
              >
                Close Repository
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
