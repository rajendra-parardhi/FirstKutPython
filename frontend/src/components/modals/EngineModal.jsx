import React, { useContext } from "react";
import { AppCtx } from "../../context/AppCtx";

export function EngineModal() {
  const { selectedModelEngine, modelSelectionReason, isEngineModalOpen, setIsEngineModalOpen } = useContext(AppCtx);

  return (
    <>
      {isEngineModalOpen && (
        <div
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
            zIndex: 9999
          }}
          onClick={() => setIsEngineModalOpen(false)}
        >
          <div
            style={{
              backgroundColor: "var(--surface)",
              border: "1px solid var(--border-strong)",
              borderRadius: "10px",
              width: "560px",
              maxWidth: "92vw",
              padding: "24px",
              boxShadow: "var(--shadow-3)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
              color: "var(--text)"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-strong)", paddingBottom: "12px" }}>
              <h3 style={{ margin: 0, fontSize: "16px", color: "var(--accent)", display: "flex", alignItems: "center", gap: "8px" }}>
                <span>⚡</span> Synthesis Engine Architecture & Telemetry
              </h3>
              <button
                onClick={() => setIsEngineModalOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--text-3)",
                  fontSize: "18px",
                  cursor: "pointer",
                  lineHeight: "1"
                }}
              >
                ✕
              </button>
            </div>

            <div>
              <span style={{ fontSize: "11px", color: "var(--text-3)", textTransform: "uppercase", fontWeight: "bold" }}>
                Active Model Tier & Engine
              </span>
              <div style={{
                marginTop: "6px",
                padding: "8px 12px",
                backgroundColor: "var(--surface-2)",
                borderRadius: "6px",
                border: "1px solid var(--accent-hover)",
                color: "var(--accent)",
                fontWeight: "bold",
                fontFamily: "monospace",
                fontSize: "14px"
              }}>
                {selectedModelEngine}
              </div>
            </div>

            <div>
              <span style={{ fontSize: "11px", color: "var(--warning)", textTransform: "uppercase", fontWeight: "bold" }}>
                Synthesis Pipeline Architectural Context
              </span>
              <div style={{
                marginTop: "6px",
                padding: "12px",
                backgroundColor: "var(--surface-2)",
                borderRadius: "6px",
                border: "1px solid var(--border-strong)",
                color: "var(--text-2)",
                fontSize: "12px",
                lineHeight: "1.6"
              }}>
                <p style={{ margin: "0 0 8px 0" }}>
                  <strong>Dynamic Multi-Modal Orchestration:</strong> The Synthesis Engine couples <em>Segment Anything (SAM)</em> layout decomposition with <em>EasyOCR</em> typography mapping, <em>Nemotron-3</em> layout vectors, and <em>CLIP ViT-B/32</em> visual alignment.
                </p>
                <p style={{ margin: "0 0 8px 0" }}>
                  <strong>Hierarchical DesignIR Mapping:</strong> Instead of guessing code from pixel grids, the engine parses bounding-box coordinates into an enriched AST container tree. It resolves parent-child containment, responsive margins, and semantic element types (containers, buttons, inputs, labels).
                </p>
                <p style={{ margin: "0 0 8px 0" }}>
                  <strong>Local Knowledge Integration:</strong> Searches the indexed ChromaDB knowledge base (UI components, specifications, documents, and local SQL schemas) before invoking generative models, avoiding hallucination and promoting verified enterprise code.
                </p>
                <div style={{ borderTop: "1px dashed var(--border-strong)", paddingTop: "8px", marginTop: "8px", color: "var(--accent)" }}>
                  <strong>Active Rationale:</strong> {modelSelectionReason}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "8px" }}>
              <button
                onClick={() => setIsEngineModalOpen(false)}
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
                Close Window
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
