import React, { useContext } from "react";
import { AppCtx } from "../../context/AppCtx";
import { getTarget } from "../../targets";

export function ZipGalleryModal() {
  const {
    selectedFile,
    zipFileName,
    zipImages,
    isZipModalOpen,
    setIsZipModalOpen,
    zipSearchQuery,
    setZipSearchQuery,
    handleSelectImageFromZip,
    filteredZipImages,
    zipSourceFile,
    target,
    handleRunBatch,
    batchState,
  } = useContext(AppCtx);

  const targetMeta = getTarget(target);
  const batchRunning = batchState?.status === "running" || batchState?.status === "starting";

  return (
    <>
      {isZipModalOpen && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            backgroundColor: "var(--overlay)",
            backdropFilter: "blur(6px)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 10006
          }}
          onClick={() => setIsZipModalOpen(false)}
        >
          <div
            style={{
              backgroundColor: "var(--surface)",
              border: "1px solid var(--accent)",
              borderRadius: "12px",
              width: "880px",
              maxWidth: "94vw",
              height: "82vh",
              padding: "20px",
              boxShadow: "var(--shadow-3)",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              color: "var(--text)",
              overflow: "hidden"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-strong)", paddingBottom: "12px" }}>
              <div>
                <h3 style={{ margin: 0, color: "var(--accent)", fontSize: "17px", display: "flex", alignItems: "center", gap: "8px" }}>
                  <span></span> Select UI Mockup from ZIP Archive
                </h3>
                <span style={{ fontSize: "12px", color: "var(--text-3)", marginTop: "3px", display: "block" }}>
                  Archive: <strong>{zipFileName}</strong> • Found <strong>{zipImages.length}</strong> image screens
                </span>
              </div>
              <button
                onClick={() => setIsZipModalOpen(false)}
                style={{ background: "transparent", border: "none", color: "var(--text-3)", fontSize: "20px", cursor: "pointer" }}
              >
                ✕
              </button>
            </div>

            {/* Search Filter Bar */}
            <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <input
                type="text"
                value={zipSearchQuery}
                onChange={(e) => setZipSearchQuery(e.target.value)}
                placeholder="Search screen by name (e.g. login, dashboard, checkout)..."
                style={{
                  flex: 1,
                  padding: "8px 12px",
                  borderRadius: "6px",
                  border: "1px solid var(--border-strong)",
                  background: "var(--bg)",
                  color: "var(--text)",
                  fontSize: "12.5px",
                  outline: "none"
                }}
              />
              <span style={{ fontSize: "11.5px", color: "var(--text-3)" }}>
                Showing {filteredZipImages.length} of {zipImages.length}
              </span>
            </div>

            {/* Image Grid Gallery Viewport */}
            <div
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: "auto",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))",
                gap: "14px",
                padding: "4px",
                alignContent: "start"
              }}
            >
              {filteredZipImages.map((imgItem, idx) => {
                const isSelected = selectedFile?.name === imgItem.name;
                return (
                  <div
                    key={idx}
                    onClick={() => handleSelectImageFromZip(imgItem)}
                    style={{
                      backgroundColor: isSelected ? "var(--accent-strong)30" : "var(--surface-2)",
                      border: isSelected ? "2px solid var(--accent)" : "1px solid var(--border-strong)",
                      borderRadius: "8px",
                      padding: "10px",
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                      boxShadow: isSelected ? "0 0 12px var(--accent-border)" : "var(--shadow-1)",
                      transition: "transform 0.15s ease, border-color 0.15s ease"
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) e.currentTarget.style.borderColor = "var(--accent)";
                      e.currentTarget.style.transform = "translateY(-2px)";
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) e.currentTarget.style.borderColor = "var(--border-strong)";
                      e.currentTarget.style.transform = "translateY(0)";
                    }}
                  >
                    {/* Thumbnail Box */}
                    <div
                      style={{
                        width: "100%",
                        height: "135px",
                        background: "var(--bg)",
                        borderRadius: "5px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        overflow: "hidden",
                        position: "relative"
                      }}
                    >
                      <img
                        src={imgItem.previewUrl}
                        alt={imgItem.name}
                        style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                      />
                      {isSelected && (
                        <span style={{
                          position: "absolute",
                          top: "6px",
                          right: "6px",
                          background: "var(--accent-hover)",
                          color: "var(--on-accent)",
                          fontSize: "10px",
                          fontWeight: "bold",
                          padding: "2px 6px",
                          borderRadius: "4px"
                        }}>
                          ACTIVE
                        </span>
                      )}
                    </div>

                    {/* Meta: File Name */}
                    <div style={{ fontSize: "12px", color: "var(--text)", fontWeight: "600", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={imgItem.name}>
                      {imgItem.name}
                    </div>

                    {/* Meta: Dimensions & File Size */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "11px", color: "var(--text-3)" }}>
                      <span style={{ background: "var(--surface)", padding: "2px 5px", borderRadius: "3px" }}>
                        {imgItem.dimensions}
                      </span>
                      <span style={{ color: "var(--accent)", fontWeight: "600" }}>
                        {imgItem.sizeFormatted}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectImageFromZip(imgItem);
                      }}
                      style={{
                        width: "100%",
                        padding: "6px",
                        background: isSelected ? "var(--accent-hover)" : "var(--border-strong)",
                        color: "var(--on-accent)",
                        border: "none",
                        borderRadius: "4px",
                        fontSize: "11px",
                        fontWeight: "bold",
                        cursor: "pointer",
                        marginTop: "2px"
                      }}
                    >
                      {isSelected ? "✓ Selected Screen" : "Use this screen"}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Modal Footer */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", borderTop: "1px solid var(--border-strong)", paddingTop: "12px" }}>
              <span style={{ fontSize: "12px", color: "var(--text-3)", flex: 1, minWidth: 200 }}>
                 Click a screen to run it alone, or run the full batch as <strong>{targetMeta.label}</strong> (up to 20 screens; extra screens are skipped).
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                {zipSourceFile && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRunBatch();
                    }}
                    disabled={batchRunning}
                    className={batchRunning ? "btn-loading" : ""}
                    style={{
                      background: "var(--accent)",
                      border: "none",
                      color: "#fff",
                      padding: "8px 16px",
                      borderRadius: "5px",
                      cursor: batchRunning ? "not-allowed" : "pointer",
                      fontSize: "12px",
                      fontWeight: "700",
                      opacity: batchRunning ? 0.7 : 1
                    }}
                  >
                    {batchRunning ? "Batch running..." : `▶ Run all ${zipImages.length} screens as ${targetMeta.label}`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsZipModalOpen(false)}
                  style={{
                    background: "var(--border-strong)",
                    border: "none",
                    color: "var(--text)",
                    padding: "8px 16px",
                    borderRadius: "5px",
                    cursor: "pointer",
                    fontSize: "12px",
                    fontWeight: "600"
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
