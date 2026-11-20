import React, { useContext } from "react";
import { AnalysisView } from "./output/AnalysisView";
import { CodeView } from "./output/CodeView";
import { AppCtx } from "../context/AppCtx";

export function OutputPanel() {
  const {
    isAnalysisDropdownOpen,
    setIsAnalysisDropdownOpen,
    isCodeDropdownOpen,
    setIsCodeDropdownOpen,
    analysisDropdownRef,
    codeDropdownRef,
    activeUiTab,
    setActiveUiTab,
    activeAnalysisSubTab,
    setActiveAnalysisSubTab,
    activeCodeSubTab,
    setActiveCodeSubTab,
    isSideBySidePreview,
    setIsSideBySidePreview,
    ocrOutput,
    uiJsonOutput,
    uiFlutterOutput,
    uiHtmlOutput,
    analysisSubTabNames,
    openInDartPad,
    copyToClipboard,
  } = useContext(AppCtx);

  return (
    <>
          <section className="panel output-panel" style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
           
            {/* DROPDOWN-BASED TABS HEADER */}
            <div
              className="tabs-header"
              style={{
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "10px 16px",
                background: "var(--bg)",
                borderBottom: "1px solid var(--border-strong)",
                gap: "12px",
                flexWrap: "wrap"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
               
                {/* 1. IMAGE ANALYSIS DROPDOWN */}
                <div style={{ position: "relative" }} ref={analysisDropdownRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveUiTab("analysis");
                      setIsAnalysisDropdownOpen((prev) => !prev);
                      setIsCodeDropdownOpen(false);
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "8px 14px",
                      borderRadius: "6px",
                      cursor: "pointer",
                      fontSize: "12.5px",
                      fontWeight: activeUiTab === "analysis" ? "700" : "500",
                      background: activeUiTab === "analysis" ? "var(--surface-2)" : "var(--surface)",
                      color: activeUiTab === "analysis" ? "var(--accent)" : "var(--text-3)",
                      border: activeUiTab === "analysis" ? "1px solid var(--accent)" : "1px solid var(--border-strong)",
                      boxShadow: activeUiTab === "analysis" ? "var(--shadow-1)" : "none",
                      transition: "all 0.2s ease"
                    }}
                  >
                    <span></span>
                    <span>Image Analysis: <strong style={{ color: "var(--text)" }}>{analysisSubTabNames[activeAnalysisSubTab] || "UI Elements"}</strong></span>
                    <span style={{ fontSize: "10px", marginLeft: "4px" }}>{isAnalysisDropdownOpen ? "▲" : "▼"}</span>
                  </button>

                  {isAnalysisDropdownOpen && (
                    <div
                      style={{
                        position: "absolute",
                        top: "calc(100% + 6px)",
                        left: 0,
                        background: "var(--surface)",
                        border: "1px solid var(--border-strong)",
                        borderRadius: "8px",
                        padding: "6px",
                        minWidth: "220px",
                        boxShadow: "var(--shadow-3)",
                        zIndex: 1000,
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px"
                      }}
                    >
                      {[
                        { id: "sam", label: "1. UI Elements (SAM)" },
                        { id: "ocr", label: "2. Extracted Text (OCR)" },
                        { id: "colors", label: "3. Color Palette" },
                        { id: "json", label: "4. UI Structure (JSON)" },
                        { id: "similarity", label: "5. Accuracy Check" },
                      ].map((subTab) => (
                        <button
                          key={subTab.id}
                          type="button"
                          onClick={() => {
                            setActiveUiTab("analysis");
                            setActiveAnalysisSubTab(subTab.id);
                            setIsAnalysisDropdownOpen(false);
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "8px",
                            padding: "8px 12px",
                            borderRadius: "5px",
                            border: "none",
                            background: activeUiTab === "analysis" && activeAnalysisSubTab === subTab.id ? "var(--surface-2)" : "transparent",
                            color: activeUiTab === "analysis" && activeAnalysisSubTab === subTab.id ? "var(--accent)" : "var(--text-2)",
                            fontSize: "12px",
                            fontWeight: activeUiTab === "analysis" && activeAnalysisSubTab === subTab.id ? "700" : "500",
                            textAlign: "left",
                            cursor: "pointer"
                          }}
                        >
                          <span>{subTab.label}</span>
                          {activeUiTab === "analysis" && activeAnalysisSubTab === subTab.id && (
                            <span style={{ color: "var(--accent)", fontSize: "12px" }}>✓</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. CODE & PREVIEW DROPDOWN */}
                <div style={{ position: "relative" }} ref={codeDropdownRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveUiTab("generated_code");
                      setIsCodeDropdownOpen((prev) => !prev);
                      setIsAnalysisDropdownOpen(false);
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "8px 14px",
                      borderRadius: "6px",
                      cursor: "pointer",
                      fontSize: "12.5px",
                      fontWeight: activeUiTab === "generated_code" ? "700" : "500",
                      background: activeUiTab === "generated_code" ? "var(--surface-2)" : "var(--surface)",
                      color: activeUiTab === "generated_code" ? "var(--accent)" : "var(--text-3)",
                      border: activeUiTab === "generated_code" ? "1px solid var(--accent)" : "1px solid var(--border-strong)",
                      boxShadow: activeUiTab === "generated_code" ? "var(--shadow-1)" : "none",
                      transition: "all 0.2s ease"
                    }}
                  >
                    <span></span>
                    <span>Code & Preview: <strong style={{ color: "var(--text)" }}>{activeCodeSubTab === "html" ? "HTML / CSS" : "Flutter"}</strong></span>
                    <span style={{ fontSize: "10px", marginLeft: "4px" }}>{isCodeDropdownOpen ? "▲" : "▼"}</span>
                  </button>

                  {isCodeDropdownOpen && (
                    <div
                      style={{
                        position: "absolute",
                        top: "calc(100% + 6px)",
                        left: 0,
                        background: "var(--surface)",
                        border: "1px solid var(--border-strong)",
                        borderRadius: "8px",
                        padding: "6px",
                        minWidth: "240px",
                        boxShadow: "var(--shadow-3)",
                        zIndex: 1000,
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px"
                      }}
                    >
                      {/* Sub-option: HTML */}
                      <button
                        type="button"
                        onClick={() => {
                          setActiveUiTab("generated_code");
                          setActiveCodeSubTab("html");
                          setIsCodeDropdownOpen(false);
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                          padding: "8px 12px",
                          borderRadius: "5px",
                          border: "none",
                          background: activeUiTab === "generated_code" && activeCodeSubTab === "html" ? "var(--surface-2)" : "transparent",
                          color: activeUiTab === "generated_code" && activeCodeSubTab === "html" ? "var(--accent)" : "var(--text-2)",
                          fontSize: "12px",
                          fontWeight: activeUiTab === "generated_code" && activeCodeSubTab === "html" ? "700" : "500",
                          textAlign: "left",
                          cursor: "pointer"
                        }}
                      >
                        <span> HTML / CSS Code</span>
                        {activeUiTab === "generated_code" && activeCodeSubTab === "html" && (
                          <span style={{ color: "var(--accent)", fontSize: "12px" }}>✓</span>
                        )}
                      </button>

                      {/* Sub-option: Flutter */}
                      <button
                        type="button"
                        onClick={() => {
                          setActiveUiTab("generated_code");
                          setActiveCodeSubTab("flutter");
                          setIsCodeDropdownOpen(false);
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                          padding: "8px 12px",
                          borderRadius: "5px",
                          border: "none",
                          background: activeUiTab === "generated_code" && activeCodeSubTab === "flutter" ? "var(--surface-2)" : "transparent",
                          color: activeUiTab === "generated_code" && activeCodeSubTab === "flutter" ? "var(--accent)" : "var(--text-2)",
                          fontSize: "12px",
                          fontWeight: activeUiTab === "generated_code" && activeCodeSubTab === "flutter" ? "700" : "500",
                          textAlign: "left",
                          cursor: "pointer"
                        }}
                      >
                        <span> Flutter Code</span>
                        {activeUiTab === "generated_code" && activeCodeSubTab === "flutter" && (
                          <span style={{ color: "var(--accent)", fontSize: "12px" }}>✓</span>
                        )}
                      </button>

                      <div style={{ height: "1px", background: "var(--border-strong)", margin: "4px 0" }} />

                      {/* Split View Toggle Option */}
                      <button
                        type="button"
                        onClick={() => {
                          setActiveUiTab("generated_code");
                          setIsSideBySidePreview((prev) => !prev);
                          setIsCodeDropdownOpen(false);
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                          padding: "8px 12px",
                          borderRadius: "5px",
                          border: "none",
                          background: isSideBySidePreview ? "var(--accent-hover)25" : "transparent",
                          color: isSideBySidePreview ? "var(--accent)" : "var(--text-2)",
                          fontSize: "12px",
                          fontWeight: isSideBySidePreview ? "700" : "500",
                          textAlign: "left",
                          cursor: "pointer"
                        }}
                      >
                        <span>◫ Split View (Code + Live Preview)</span>
                        <span style={{
                          fontSize: "10px",
                          padding: "2px 6px",
                          borderRadius: "4px",
                          background: isSideBySidePreview ? "var(--accent-hover)" : "var(--border-strong)",
                          color: "var(--on-accent)"
                        }}>
                          {isSideBySidePreview ? "ENABLED" : "OFF"}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

              </div>

              {/* Contextual Action Buttons in Header */}
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                {activeUiTab === "analysis" && activeAnalysisSubTab === "json" && uiJsonOutput && (
                  <button className="copy-btn" onClick={() => copyToClipboard(uiJsonOutput)} style={{ position: "static", margin: 0 }}>
                    Copy UI Structure
                  </button>
                )}
                {activeUiTab === "analysis" && activeAnalysisSubTab === "ocr" && ocrOutput && (
                  <button className="copy-btn" onClick={() => copyToClipboard(JSON.stringify(ocrOutput, null, 2))} style={{ position: "static", margin: 0 }}>
                    Copy Extracted Text
                  </button>
                )}

                {activeUiTab === "generated_code" && activeCodeSubTab === "flutter" && uiFlutterOutput && (
                  <button
                    className="copy-btn"
                    onClick={openInDartPad}
                    style={{ margin: 0, position: "static", background: "var(--success)", color: "var(--on-accent)" }}
                    title="Open code directly inside interactive Google DartPad runner"
                  >
                     Open in Live Playground
                  </button>
                )}
                {activeUiTab === "generated_code" && activeCodeSubTab === "html" && uiHtmlOutput && (
                  <button
                    className="copy-btn"
                    onClick={() => copyToClipboard(uiHtmlOutput)}
                    style={{ margin: 0, position: "static" }}
                  >
                    Copy HTML Code
                  </button>
                )}
                {activeUiTab === "generated_code" && activeCodeSubTab === "flutter" && uiFlutterOutput && (
                  <button
                    className="copy-btn"
                    onClick={() => copyToClipboard(uiFlutterOutput)}
                    style={{ margin: 0, position: "static" }}
                  >
                    Copy Flutter Code
                  </button>
                )}
              </div>
            </div>

            <div className="tab-viewport" style={{ flex: 1, minHeight: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
              {/* =======================================================
                  MAIN TAB 1 VIEWPORT: IMAGE ANALYSIS
                  ======================================================= */}
              {activeUiTab === "analysis" && (
                <AnalysisView />
              )}

              {/* =======================================================
                  MAIN TAB 2 VIEWPORT: CODE & PREVIEW
                  ======================================================= */}
              {activeUiTab === "generated_code" && (
                <CodeView />
              )}
            </div>
          </section>
    </>
  );
}
