import React, { useContext, useEffect, useState } from "react";
import { AppCtx } from "../../context/AppCtx";
import { fetchModelSettings, saveModelSettings, resetModelSettings } from "../../config";

export function ModelSettingsModal() {
  const {
    isModelSettingsOpen,
    setIsModelSettingsOpen,
    modelSettings,
    setModelSettings,
    showToast,
  } = useContext(AppCtx);

  const [codeModel, setCodeModel] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isModelSettingsOpen) return undefined;
    setError(null);
    setCodeModel(modelSettings?.code_model || "");
    setLoading(true);
    fetchModelSettings()
      .then((data) => {
        setModelSettings(data);
        setCodeModel(data.code_model || "");
      })
      .catch((err) => setError(err.response?.data?.detail || err.message || "Could not load settings"))
      .finally(() => setLoading(false));
    const onKeyDown = (event) => {
      if (event.key === "Escape") setIsModelSettingsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isModelSettingsOpen]);

  if (!isModelSettingsOpen) return null;

  const settings = modelSettings || {};
  const models = settings.available_models || [];

  const handleSave = async (event) => {
    event.preventDefault();
    const value = codeModel.trim();
    if (!value) {
      setError("Enter a Gemini model id (e.g. gemini-2.5-flash).");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const data = await saveModelSettings({ codeModel: value, provider: "gemini" });
      setModelSettings(data);
      setCodeModel(data.code_model || value);
      showToast(`Model updated: ${data.code_model}`);
    } catch (err) {
      setError(err.response?.data?.detail || err.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setError(null);
    try {
      const data = await resetModelSettings();
      setModelSettings(data);
      setCodeModel(data.code_model || "");
      showToast(`Reset to env default: ${data.code_model}`);
    } catch (err) {
      setError(err.response?.data?.detail || err.message || "Reset failed");
    } finally {
      setResetting(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "var(--overlay)",
        backdropFilter: "blur(5px)",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        zIndex: 10002,
      }}
      onClick={() => setIsModelSettingsOpen(false)}
    >
      <div
        style={{
          backgroundColor: "var(--surface)",
          border: "1px solid var(--accent)",
          borderRadius: 10,
          width: 560,
          maxWidth: "92vw",
          maxHeight: "85vh",
          padding: 24,
          boxShadow: "var(--shadow-3)",
          display: "flex",
          flexDirection: "column",
          gap: 16,
          color: "var(--text)",
          overflow: "auto",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-strong)", paddingBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 16, color: "var(--accent)" }}>Model Settings</h3>
          <button
            type="button"
            onClick={() => setIsModelSettingsOpen(false)}
            style={{ background: "transparent", border: "none", color: "var(--text-3)", fontSize: 18, cursor: "pointer" }}
            aria-label="Close model settings"
          >
            ✕
          </button>
        </div>

        {loading && !settings.code_model ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-3)", fontSize: 12 }}>
            <span className="spin-ring" /> Loading settings…
          </div>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div style={{ backgroundColor: "var(--surface-2)", padding: 10, borderRadius: 6, border: "1px solid var(--border-strong)" }}>
                <span style={{ fontSize: 10.5, color: "var(--text-3)", textTransform: "uppercase" }}>Provider</span>
                <div style={{ fontSize: 12.5, color: "var(--text)", fontWeight: 700, marginTop: 4 }}>
                  {settings.provider === "gemini" ? "Google Gemini" : (settings.provider || "Gemini")}
                </div>
                <div style={{ fontSize: 10.5, color: "var(--text-3)", marginTop: 2 }}>
                  Gemini API key: {settings.key_configured ? "configured ✓" : "not configured ✕"}
                  {settings.sdk ? ` • SDK: ${settings.sdk}` : ""}
                </div>
              </div>
              <div style={{ backgroundColor: "var(--surface-2)", padding: 10, borderRadius: 6, border: "1px solid var(--border-strong)" }}>
                <span style={{ fontSize: 10.5, color: "var(--text-3)", textTransform: "uppercase" }}>Active code model</span>
                <div style={{ fontSize: 12.5, color: "var(--accent)", fontWeight: 700, marginTop: 4, fontFamily: "monospace", wordBreak: "break-all" }}>
                  {settings.code_model || "—"}
                </div>
                <div style={{ fontSize: 10.5, color: "var(--text-3)", marginTop: 2 }}>
                  Source: {settings.source === "override" ? "runtime override" : "env default"}
                </div>
              </div>
            </div>

            <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label htmlFor="code-model-input" style={{ fontSize: 12, color: "var(--text-2)" }}>
                Gemini model id <span style={{ color: "var(--text-3)" }}>(server-side only; keys are never shown)</span>
              </label>
              <input
                id="code-model-input"
                type="text"
                list="gemini-model-suggestions"
                value={codeModel}
                onChange={(e) => setCodeModel(e.target.value)}
                placeholder="e.g. gemini-2.5-flash"
                disabled={saving || resetting}
                style={{
                  padding: "9px 10px", borderRadius: 5, border: "1px solid var(--text-2)",
                  background: "var(--bg)", color: "var(--text)", fontFamily: "monospace", fontSize: 12.5,
                }}
              />
              <datalist id="gemini-model-suggestions">
                {models.map((m) => <option key={m} value={m} />)}
              </datalist>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {models.slice(0, 6).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCodeModel(m)}
                    style={{
                      padding: "3px 8px", borderRadius: 4, fontSize: 10.5, cursor: "pointer",
                      border: codeModel === m ? "1px solid var(--accent)" : "1px solid var(--border-strong)",
                      background: codeModel === m ? "var(--accent-soft)" : "var(--surface-2)",
                      color: codeModel === m ? "var(--accent-strong)" : "var(--text-2)",
                      fontFamily: "monospace",
                    }}
                  >
                    {m === settings.env_default ? `${m} (env)` : m}
                  </button>
                ))}
              </div>

              {error && (
                <p role="alert" style={{ margin: 0, color: "var(--danger)", fontSize: 12 }}>{error}</p>
              )}

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", borderTop: "1px solid var(--border-strong)", paddingTop: 12 }}>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={saving || resetting}
                  title={`Reset override to env default (${settings.env_default || "GEMINI_MODEL"})`}
                  style={{
                    padding: "8px 12px", borderRadius: 6, cursor: saving || resetting ? "wait" : "pointer", fontSize: 12,
                    border: "1px solid var(--border-strong)", background: "var(--surface-2)", color: "var(--text-2)",
                  }}
                >
                  {resetting ? "Resetting…" : `Reset to env default (${settings.env_default || "env"})`}
                </button>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => setIsModelSettingsOpen(false)}
                    style={{
                      padding: "8px 14px", borderRadius: 6, cursor: "pointer", fontSize: 12,
                      border: "1px solid var(--border-strong)", background: "var(--surface-2)", color: "var(--text-2)",
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || resetting}
                    style={{
                      padding: "8px 16px", borderRadius: 6, border: "none", cursor: saving || resetting ? "wait" : "pointer",
                      fontSize: 12, fontWeight: 700, background: "var(--accent)", color: "#fff",
                    }}
                  >
                    {saving ? "Saving…" : "Save model"}
                  </button>
                </div>
              </div>
            </form>

            <p style={{ margin: 0, fontSize: 10.5, color: "var(--text-3)", lineHeight: 1.45 }}>
              The selected model is used for new single-screen runs, batch runs and recompiles
              (from stored DesignIR). Changes take effect immediately; in-flight jobs keep the model they started with.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
