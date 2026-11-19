import React, { useContext } from "react";
import { AppCtx } from "../../context/AppCtx";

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
  } = useContext(AppCtx);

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
            backgroundColor: "rgba(0, 0, 0, 0.82)",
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
              backgroundColor: "#0f172a",
              border: "1px solid #38bdf8",
              borderRadius: "12px",
              width: "880px",
              maxWidth: "94vw",
              height: "82vh",
              padding: "20px",
              boxShadow: "0 25px 50px rgba(0, 0, 0, 0.8)",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              color: "#f8fafc",
              overflow: "hidden"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #334155", paddingBottom: "12px" }}>
              <div>
                <h3 style={{ margin: 0, color: "#38bdf8", fontSize: "17px", display: "flex", alignItems: "center", gap: "8px" }}>
                  <span></span> Select UI Mockup from ZIP Archive
                </h3>
                <span style={{ fontSize: "12px", color: "#94a3b8", marginTop: "3px", display: "block" }}>
                  Archive: <strong>{zipFileName}</strong> • Found <strong>{zipImages.length}</strong> image screens
                </span>
              </div>
              <button
                onClick={() => setIsZipModalOpen(false)}
                style={{ background: "transparent", border: "none", color: "#94a3b8", fontSize: "20px", cursor: "pointer" }}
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
                  border: "1px solid #334155",
                  background: "#020617",
                  color: "#f8fafc",
                  fontSize: "12.5px",
                  outline: "none"
                }}
              />
              <span style={{ fontSize: "11.5px", color: "#94a3b8" }}>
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
                      backgroundColor: isSelected ? "#0369a130" : "#1e293b",
                      border: isSelected ? "2px solid #38bdf8" : "1px solid #334155",
                      borderRadius: "8px",
                      padding: "10px",
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                      boxShadow: isSelected ? "0 0 12px rgba(56, 189, 248, 0.35)" : "0 4px 10px rgba(0,0,0,0.3)",
                      transition: "transform 0.15s ease, border-color 0.15s ease"
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) e.currentTarget.style.borderColor = "#38bdf8";
                      e.currentTarget.style.transform = "translateY(-2px)";
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) e.currentTarget.style.borderColor = "#334155";
                      e.currentTarget.style.transform = "translateY(0)";
                    }}
                  >
                    {/* Thumbnail Box */}
                    <div
                      style={{
                        width: "100%",
                        height: "135px",
                        background: "#0b1329",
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
                          background: "#0284c7",
                          color: "#fff",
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
                    <div style={{ fontSize: "12px", color: "#f8fafc", fontWeight: "600", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={imgItem.name}>
                      {imgItem.name}
                    </div>

                    {/* Meta: Dimensions & File Size */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "11px", color: "#94a3b8" }}>
                      <span style={{ background: "#0f172a", padding: "2px 5px", borderRadius: "3px" }}>
                        {imgItem.dimensions}
                      </span>
                      <span style={{ color: "#38bdf8", fontWeight: "600" }}>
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
                        background: isSelected ? "#0284c7" : "#334155",
                        color: "#ffffff",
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
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #334155", paddingTop: "12px" }}>
              <span style={{ fontSize: "12px", color: "#94a3b8" }}>
                 Click any screen above to load it into the engine preview.
              </span>
              <button
                type="button"
                onClick={() => setIsZipModalOpen(false)}
                style={{
                  background: "#334155",
                  border: "none",
                  color: "#f8fafc",
                  padding: "7px 16px",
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
      )}
    </>
  );
}
