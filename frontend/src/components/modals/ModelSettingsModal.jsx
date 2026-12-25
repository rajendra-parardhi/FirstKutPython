import React, { useContext, useEffect, useRef, useState } from "react";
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

  const [provider, setProvider] = useState("gemini");
  const [codeModel, setCodeModel] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState(null);
  const touchedRef = useRef(false);

  useEffect(() => {
    if (!isModelSettingsOpen) return undefined;
    touchedRef.current = false;
    setError(null);
    setProvider(modelSettings?.provider || "gemini");
    setCodeModel(modelSettings?.code_model || "");
    setLoading(true);
    fetchModelSettings()
      .then((data) => {
        setModelSettings(data);
        // Don't overwrite fields the user already edited while the fetch was in flight.
        if (!touchedRef.current) {
          setProvider(data.provider || "gemini");
          setCodeModel(data.code_model || "");
        }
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
  const providers = Array.isArray(settings.providers) ? settings.providers : [];
  const selectedProvider =
    providers.find((p) => p.id === provider)
    || providers.find((p) => p.id === settings.provider)
    || {
      id: provider || "gemini",
      label: provider ? provider.charAt(0).toUpperCase() + provider.slice(1) : "Google Gemini",
      supported: provider === "gemini",
      models: settings.available_models || [],
      key_env: "GEMINI_API_KEY",
      key_configured: Boolean(settings.key_configured),
    };
  const providerModels = selectedProvider.models || [];
  const selectedUnsupported = selectedProvider.supported === false;
  const envDefault = settings.gemini_env_default || settings.env_default || "GEMINI_MODEL";

  const handleProviderChange = (event) => {
    touchedRef.current = true;
    const nextId = event.target.value;
    setProvider(nextId);
    const next = providers.find((p) => p.id === nextId);
    const savedModel = settings.provider === nextId && settings.code_model ? settings.code_model : null;
    setCodeModel(savedModel || (next?.models && next.models[0]) || "");
    setError(null);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const value = codeModel.trim();
    if (!value) {
      setError("Enter a model id (e.g. gemini-2.5-flash).");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const data = await saveModelSettings({ codeModel: value, provider });
      setModelSettings(data);
      setProvider(data.provider || provider);
      setCodeModel(data.code_model || value);
      showToast(
        `Model updated: ${data.provider_label || provider} / ${data.code_model}${data.provider_supported === false ? " (config only)" : ""}`,
      );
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
      setProvider(data.provider || "gemini");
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
          width: 600,
          maxWidth: "92vw",
          maxHeight: "88vh",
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

        {loading && !settings.code_model && !providers.length ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-3)", fontSize: 12 }}>
            <span className="spin-ring" /> Loading settings…
          </div>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div style={{ backgroundColor: "var(--surface-2)", padding: 10, borderRadius: 6, border: "1px solid var(--border-strong)" }}>
                <span style={{ fontSize: 10.5, color: "var(--text-3)", textTransform: "uppercase" }}>Provider</span>
                <select
                  id="model-provider-select"
                  aria-label="Model provider"
                  value={provider}
                  onChange={handleProviderChange}
                  disabled={saving || resetting}
                  style={{
                    marginTop: 4, width: "100%", padding: "5px 6px", borderRadius: 5,
                    border: "1px solid var(--border-strong)", background: "var(--bg)",
                    color: "var(--text)", fontSize: 12.5, fontWeight: 600,
                  }}
                >
                  {(providers.length ? providers : [selectedProvider]).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}{p.supported === false ? " — config only" : ""}
                    </option>
                  ))}
                </select>
                <div style={{ fontSize: 10.5, color: selectedProvider.key_configured ? "var(--success)" : "var(--text-3)", marginTop: 5 }}>
                  {selectedProvider.key_env || "API key"}: {selectedProvider.key_configured ? "configured ✓" : "not configured"}
                  {selectedProvider.id === "gemini" && settings.sdk ? ` • ${settings.sdk}` : ""}
                </div>
              </div>
              <div style={{ backgroundColor: "var(--surface-2)", padding: 10, borderRadius: 6, border: "1px solid var(--border-strong)" }}>
                <span style={{ fontSize: 10.5, color: "var(--text-3)", textTransform: "uppercase" }}>Saved active model</span>
                <div style={{ fontSize: 12.5, color: "var(--accent)", fontWeight: 700, marginTop: 4, fontFamily: "monospace", wordBreak: "break-all" }}>
                  {settings.code_model || "—"}
                </div>
                <div style={{ fontSize: 10.5, color: "var(--text-3)", marginTop: 2 }}>
                  {(settings.provider_label || settings.provider || "—")} • {settings.source === "override" ? "runtime override" : "env default"}
                </div>
                {settings.provider_supported === false && (
                  <div style={{ fontSize: 10.5, color: "var(--warning)", marginTop: 3, fontWeight: 700 }}>
                    Not wired for compilation yet
                  </div>
                )}
              </div>
            </div>

            {selectedUnsupported && (
              <div
                style={{
                  padding: "9px 12px", borderRadius: 6, border: "1px solid var(--warning)",
                  background: "var(--bg)", color: "var(--text-2)", fontSize: 11.5, lineHeight: 1.45,
                }}
              >
                <strong style={{ color: "var(--warning)" }}>{selectedProvider.label} is configuration-only right now.</strong>{" "}
                Compilation currently works only with Google Gemini. You can save this provider/model, but
                new single/batch compile runs will fail with a clear message until you switch back to Gemini.
              </div>
            )}

            <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label htmlFor="code-model-input" style={{ fontSize: 12, color: "var(--text-2)" }}>
                {selectedProvider.label} model id <span style={{ color: "var(--text-3)" }}>(server-side only; keys are never shown)</span>
              </label>
              <input
                id="code-model-input"
                type="text"
                list="model-suggestions"
                value={codeModel}
                onChange={(e) => { touchedRef.current = true; setCodeModel(e.target.value); }}
                placeholder={providerModels[0] || "Enter model id"}
                disabled={saving || resetting}
                style={{
                  padding: "9px 10px", borderRadius: 5, border: "1px solid var(--text-2)",
                  background: "var(--bg)", color: "var(--text)", fontFamily: "monospace", fontSize: 12.5,
                }}
              />
              <datalist id="model-suggestions">
                {providerModels.map((m) => <option key={m} value={m} />)}
              </datalist>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {providerModels.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => { touchedRef.current = true; setCodeModel(m); }}
                    style={{
                      padding: "3px 8px", borderRadius: 4, fontSize: 10.5, cursor: "pointer",
                      border: codeModel === m ? "1px solid var(--accent)" : "1px solid var(--border-strong)",
                      background: codeModel === m ? "var(--accent-soft)" : "var(--surface-2)",
                      color: codeModel === m ? "var(--accent-strong)" : "var(--text-2)",
                      fontFamily: "monospace",
                    }}
                  >
                    {m}{selectedProvider.id === "gemini" && m === envDefault ? " (env)" : ""}
                  </button>
                ))}
              </div>

              {error && (
                <p role="alert" style={{ margin: 0, color: "var(--danger)", fontSize: 12 }}>{typeof error === "string" ? error : JSON.stringify(error)}</p>
              )}

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", borderTop: "1px solid var(--border-strong)", paddingTop: 12 }}>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={saving || resetting}
                  title={`Reset override to Gemini env default (${envDefault})`}
                  style={{
                    padding: "8px 12px", borderRadius: 6, cursor: saving || resetting ? "wait" : "pointer", fontSize: 12,
                    border: "1px solid var(--border-strong)", background: "var(--surface-2)", color: "var(--text-2)",
                  }}
                >
                  {resetting ? "Resetting…" : `Reset to env default (${envDefault})`}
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
              Compilation currently uses Google Gemini. OpenAI, Anthropic, OpenRouter, Mistral, Groq and
              Ollama are selectable configuration placeholders for upcoming support; API keys stay in
              server environment variables and are never sent to the browser.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
