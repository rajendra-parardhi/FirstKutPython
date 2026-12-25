import React, { useContext, useState } from "react";
import { AppCtx } from "../../context/AppCtx";
import { searchKb } from "../../config";

export function KnowledgeBaseModal() {
  // T6: KB search state (documents_kb + code_repo_kb)
  const [kbSearchQuery, setKbSearchQuery] = useState("");
  const [kbSearchCollection, setKbSearchCollection] = useState("documents_kb");
  const [kbSearchTopK, setKbSearchTopK] = useState(5);
  const [kbSearchLoading, setKbSearchLoading] = useState(false);
  const [kbSearchError, setKbSearchError] = useState(null);
  const [kbSearchResults, setKbSearchResults] = useState(null);

  const handleKbSearch = async (event) => {
    event.preventDefault();
    const query = kbSearchQuery.trim();
    if (!query) {
      setKbSearchError("Enter a search query.");
      return;
    }
    setKbSearchLoading(true);
    setKbSearchError(null);
    try {
      const data = await searchKb({
        query,
        collection: kbSearchCollection,
        topK: kbSearchTopK,
      });
      setKbSearchResults(data);
    } catch (err) {
      setKbSearchError(err.response?.data?.detail || err.message || "Search failed");
      setKbSearchResults(null);
    } finally {
      setKbSearchLoading(false);
    }
  };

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
            backgroundColor: "var(--overlay)",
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
              backgroundColor: "var(--surface)",
              border: "1px solid var(--accent)",
              borderRadius: "10px",
              width: "650px",
              maxWidth: "92vw",
              maxHeight: "85vh",
              padding: "24px",
              boxShadow: "var(--shadow-3)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
              color: "var(--text)",
              overflow: "hidden"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-strong)", paddingBottom: "12px" }}>
              <h3 style={{ margin: 0, fontSize: "16px", color: "var(--accent)", display: "flex", alignItems: "center", gap: "8px" }}>
                <span></span> Ingested Knowledge Base Repository
              </h3>
              <button
                onClick={() => setIsKnowledgeBaseOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--text-3)",
                  fontSize: "18px",
                  cursor: "pointer"
                }}
              >
                ✕
              </button>
            </div>

            <div role="tablist" aria-label="Knowledge source" className="tabs-5">
              {[
                ["zip", "UI Images"],
                ["doc", "Documents"],
                ["github", "GitHub Repo"],
                ["sql", "Local SQL DB"],
                ["search", "Search"]
              ].map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={kbTab === tab}
                  onClick={() => { setKbTab(tab); setKbMessage(null); }}
                  style={{
                    padding: "9px 6px",
                    border: kbTab === tab ? "1px solid var(--accent)" : "1px solid var(--border-strong)",
                    borderRadius: "4px",
                    background: kbTab === tab ? "var(--surface-2)" : "var(--surface)",
                    color: kbTab === tab ? "var(--accent)" : "var(--text-3)",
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
                <label htmlFor="kb-zip" style={{ display: "block", marginBottom: "6px", color: "var(--text-2)", fontSize: "12px" }}>
                  UI screenshots archive (.zip)
                </label>
                <input id="kb-zip" type="file" accept=".zip" disabled={kbLoading} onChange={(event) => handleKbFileUpload(event, "ingest_zip")} />
              </div>
            )}

            {kbTab === "doc" && (
              <div>
                <label htmlFor="kb-document" style={{ display: "block", marginBottom: "6px", color: "var(--text-2)", fontSize: "12px" }}>
                  Design specifications (.pdf, .xlsx, .xls, .csv)
                </label>
                <input id="kb-document" type="file" accept=".pdf,.xlsx,.xls,.csv" disabled={kbLoading} onChange={(event) => handleKbFileUpload(event, "ingest_doc")} />
              </div>
            )}

            {kbTab === "sql" && (
              <div>
                <label htmlFor="kb-sql" style={{ display: "block", marginBottom: "6px", color: "var(--text-2)", fontSize: "12px" }}>
                  Local Database / Schemas (.sqlite, .db, .sql dump)
                </label>
                <input id="kb-sql" type="file" accept=".sqlite,.db,.sqlite3,.sql" disabled={kbLoading} onChange={(event) => handleKbFileUpload(event, "ingest_sql")} />
                <p style={{ margin: "6px 0 0 0", fontSize: "11px", color: "var(--text-3)", lineHeight: "1.4" }}>
                  💡 <strong>Local SQLite Advantage:</strong> Zero external database setup needed. Automatically indexes tables, DDL schemas, foreign key definitions, and row samples into ChromaDB.
                </p>
              </div>
            )}

            {kbTab === "github" && (
              <form onSubmit={handleGithubIngest} style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                <label htmlFor="kb-github-url" style={{ width: "100%", color: "var(--text-2)", fontSize: "12px" }}>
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
                  style={{ flex: "1 1 260px", minWidth: 0, padding: "8px", border: "1px solid var(--text-2)", borderRadius: "4px", background: "var(--bg)", color: "var(--text)" }}
                />
                <button type="submit" disabled={kbLoading} style={{ padding: "8px 12px", border: 0, borderRadius: "4px", background: "var(--accent-hover)", color: "white", cursor: kbLoading ? "wait" : "pointer" }}>
                  {kbLoading ? "Indexing..." : "Index repository"}
                </button>
              </form>
            )}

            {kbTab === "search" && (
              <form onSubmit={handleKbSearch} style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "flex-end" }}>
                <label htmlFor="kb-search-query" style={{ width: "100%", color: "var(--text-2)", fontSize: "12px" }}>
                  Semantic search across the indexed knowledge base
                </label>
                <input
                  id="kb-search-query"
                  type="search"
                  value={kbSearchQuery}
                  onChange={(event) => setKbSearchQuery(event.target.value)}
                  placeholder="e.g. login screen with email and password"
                  disabled={kbSearchLoading}
                  style={{ flex: "1 1 200px", minWidth: 0, padding: "8px", border: "1px solid var(--text-2)", borderRadius: "4px", background: "var(--bg)", color: "var(--text)" }}
                />
                <select
                  aria-label="Knowledge collection"
                  value={kbSearchCollection}
                  onChange={(event) => setKbSearchCollection(event.target.value)}
                  disabled={kbSearchLoading}
                  style={{ padding: "8px", border: "1px solid var(--text-2)", borderRadius: "4px", background: "var(--bg)", color: "var(--text)" }}
                >
                  <option value="documents_kb">Documents KB</option>
                  <option value="code_repo_kb">Code Repo KB</option>
                </select>
                <select
                  aria-label="Result count"
                  value={kbSearchTopK}
                  onChange={(event) => setKbSearchTopK(Number(event.target.value))}
                  disabled={kbSearchLoading}
                  style={{ padding: "8px", border: "1px solid var(--text-2)", borderRadius: "4px", background: "var(--bg)", color: "var(--text)" }}
                >
                  {[3, 5, 10, 20].map((n) => <option key={n} value={n}>Top {n}</option>)}
                </select>
                <button type="submit" disabled={kbSearchLoading} style={{ padding: "8px 14px", border: 0, borderRadius: "4px", background: "var(--accent-hover)", color: "white", cursor: kbSearchLoading ? "wait" : "pointer", fontWeight: 600 }}>
                  {kbSearchLoading ? "Searching..." : "Search"}
                </button>
              </form>
            )}

            {kbMessage && (
              <p role="status" aria-live="polite" style={{ margin: 0, color: kbMessage.type === "error" ? "var(--danger)" : kbMessage.type === "success" ? "var(--success)" : "var(--accent)", fontSize: "12px" }}>
                {kbMessage.text}
              </p>
            )}

            {/* Content Body */}
            <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: "16px" }}>
              {kbTab === "search" ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {kbSearchError && (
                    <p role="alert" style={{ margin: 0, color: "var(--danger)", fontSize: "12px" }}>{kbSearchError}</p>
                  )}
                  {!kbSearchResults && !kbSearchError && (
                    <p style={{ margin: 0, fontSize: "12px", color: "var(--text-3)", lineHeight: 1.5 }}>
                      Search the indexed documents and repositories semantically. Results include source metadata and similarity scores.
                    </p>
                  )}
                  {kbSearchResults && kbSearchResults.results?.length === 0 && (
                    <p style={{ margin: 0, fontSize: "12px", color: "var(--text-3)" }}>
                      No matches in {kbSearchResults.collection} ({kbSearchResults.total_indexed ?? 0} indexed chunks).
                    </p>
                  )}
                  {kbSearchResults && kbSearchResults.results?.length > 0 && (
                    <>
                      <div style={{ fontSize: "11px", color: "var(--text-3)" }}>
                        {kbSearchResults.count} result(s) from {kbSearchResults.collection} • {kbSearchResults.total_indexed} indexed
                      </div>
                      {kbSearchResults.results.map((hit) => {
                        const meta = hit.metadata || {};
                        const source = meta.source || meta.file || meta.repo || meta.table || meta.type || hit.id;
                        const snippet = (hit.document || "").replace(/\s+/g, " ").slice(0, 320);
                        const pct = hit.similarity !== null && hit.similarity !== undefined ? `${Math.round(hit.similarity * 100)}% match` : "";
                        return (
                          <div key={hit.id} style={{ background: "var(--surface-2)", border: "1px solid var(--border-strong)", borderRadius: "6px", padding: "10px 12px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", alignItems: "baseline", marginBottom: "6px" }}>
                              <strong style={{ fontSize: "12px", color: "var(--accent)", wordBreak: "break-all" }}>{source}</strong>
                              <span style={{ fontSize: "10.5px", color: "var(--text-3)", flexShrink: 0 }}>
                                {pct}{meta.category ? ` • ${meta.category}` : ""}
                              </span>
                            </div>
                            <pre style={{ margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word", fontFamily: "monospace", fontSize: "11px", color: "var(--text-2)", maxHeight: "130px", overflowY: "auto" }}>
                              {snippet}{hit.document && hit.document.length > 320 ? "…" : ""}
                            </pre>
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>
              ) : (
              <>
              <div className="split-2">
                <div style={{ backgroundColor: "var(--surface-2)", padding: "10px", borderRadius: "6px", border: "1px solid var(--border-strong)" }}>
                  <span style={{ fontSize: "10.5px", color: "var(--text-3)", textTransform: "uppercase" }}>Ingestion Status</span>
                  <div style={{ fontSize: "12px", color: "var(--success)", fontWeight: "bold", marginTop: "4px" }}>
                    {uiJsonOutput ? "✓ Ingested & Indexed in DB" : "Awaiting Input Image Upload"}
                  </div>
                </div>
                <div style={{ backgroundColor: "var(--surface-2)", padding: "10px", borderRadius: "6px", border: "1px solid var(--border-strong)" }}>
                  <span style={{ fontSize: "10.5px", color: "var(--text-3)", textTransform: "uppercase" }}>Embedding Vector</span>
                  <div style={{ fontSize: "12px", color: "var(--accent)", fontWeight: "bold", marginTop: "4px" }}>
                    {uiJsonOutput ? "896-Dim Multi-modal Coordinates" : "None"}
                  </div>
                </div>
              </div>

              {imagePreview && (
                <div>
                  <span style={{ fontSize: "11px", color: "var(--text-3)", fontWeight: "bold", display: "block", marginBottom: "6px" }}>
                    CURRENT INGESTED IMAGE BLUEPRINT:
                  </span>
                  <div style={{ display: "flex", gap: "12px", alignItems: "center", background: "var(--surface-2)", padding: "10px", borderRadius: "6px", border: "1px solid var(--border-strong)" }}>
                    <img src={imagePreview} alt="Knowledge preview" style={{ height: "70px", borderRadius: "4px", border: "1px solid var(--text-2)" }} />
                    <div style={{ fontSize: "11px", color: "var(--text-2)", lineHeight: "1.4" }}>
                      <div><strong>File:</strong> {selectedFile ? selectedFile.name : "Custom UI Screen"}</div>
                      <div><strong>Color Nodes Extracted:</strong> {colorsOutput.length}</div>
                      <div><strong>OCR Strings Extracted:</strong> {ocrOutput ? ocrOutput.length : 0}</div>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <span style={{ fontSize: "11px", color: "var(--warning)", fontWeight: "bold" }}>
                    EXTRACTED UI STRUCTURE:
                  </span>
                  {uiJsonOutput && (
                    <button
                      onClick={() => copyToClipboard(uiJsonOutput)}
                      style={{ background: "var(--border-strong)", color: "var(--accent)", border: "none", borderRadius: "4px", padding: "2px 8px", fontSize: "10px", cursor: "pointer" }}
                    >
                      Copy UI Structure
                    </button>
                  )}
                </div>
                <pre style={{
                  backgroundColor: "var(--bg)",
                  padding: "12px",
                  borderRadius: "6px",
                  border: "1px solid var(--border-strong)",
                  color: "var(--accent)",
                  fontFamily: "monospace",
                  fontSize: "11px",
                  maxHeight: "180px",
                  overflowY: "auto"
                }}>
                  <code>{uiJsonOutput || "// No UI JSON blueprint loaded. Upload and run the pipeline to ingest knowledge."}</code>
                </pre>
              </div>
              </>
              )}

            </div>

            {/* Footer */}
            <div style={{ display: "flex", justifyContent: "flex-end", borderTop: "1px solid var(--border-strong)", paddingTop: "12px" }}>
              <button
                onClick={() => setIsKnowledgeBaseOpen(false)}
                style={{
                  backgroundColor: "var(--accent-hover)",
                  color: "var(--on-accent)",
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
