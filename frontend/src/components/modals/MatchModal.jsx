import React, { useContext } from "react";
import { AppCtx } from "../../context/AppCtx";

export function MatchModal() {
  const { irEvaluationResult, isMatchModalOpen, handleDecisionEnrichRepo, handleDecisionContinueAi } = useContext(AppCtx);

  return (
    <>
      {isMatchModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Insufficient retrieval match"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            backgroundColor: "var(--overlay)",
            backdropFilter: "blur(4px)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 10000
          }}
        >
          <div
            style={{
              backgroundColor: "var(--surface)",
              border: "1px solid var(--accent)",
              borderRadius: "10px",
              width: "500px",
              maxWidth: "92vw",
              padding: "24px",
              boxShadow: "var(--shadow-3)",
              color: "var(--text)"
            }}
          >
            <h3 style={{ margin: "0 0 12px 0", color: "var(--warning)", fontSize: "16px" }}>
              ⚠️ Insufficient Retrieval Match
            </h3>
           
            <p style={{ fontSize: "13px", lineHeight: "1.5", color: "var(--text-2)" }}>
              The Knowledge Repo does not contain a sufficiently matching reusable component for this request.
              <br /><br />
              <strong>Status:</strong> {irEvaluationResult?.status}
              <br />
              <strong>Retrieval Similarity:</strong> {Math.round((irEvaluationResult?.relevance || 0) * 100)}% | <strong>Design Coverage:</strong> {Math.round((irEvaluationResult?.coverage || 0) * 100)}%
              {irEvaluationResult?.target_matched === false && (
                <>
                  <br /><span style={{ color: "var(--warning)" }}>The closest stored component is for a different target framework and cannot be reused.</span>
                </>
              )}
              {irEvaluationResult?.unresolved?.length > 0 && (
                <>
                  <br /><strong>Missing elements:</strong> {irEvaluationResult.unresolved.slice(0, 3).join("; ")}
                  {irEvaluationResult.unresolved.length > 3 ? ` (+${irEvaluationResult.unresolved.length - 3} more)` : ""}
                </>
              )}
              <br /><br />
              Would you like to build or enrich the Knowledge Repo before proceeding?
            </p>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
              <button
                onClick={handleDecisionContinueAi}
                style={{
                  background: "var(--border-strong)",
                  border: "none",
                  color: "var(--text-2)",
                  borderRadius: "6px",
                  padding: "9px 15px",
                  fontSize: "12px",
                  fontWeight: "bold",
                  cursor: "pointer"
                }}
              >
                No, Continue with AI
              </button>

              <button
                onClick={handleDecisionEnrichRepo}
                style={{
                  background: "var(--accent-hover)",
                  border: "none",
                  color: "var(--on-accent)",
                  borderRadius: "6px",
                  padding: "9px 15px",
                  fontSize: "12px",
                  fontWeight: "bold",
                  cursor: "pointer"
                }}
              >
                Yes, Build/Update Repo
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
