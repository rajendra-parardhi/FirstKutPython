import React, { useState, useEffect, useMemo, useRef } from "react";
import axios from "axios";

// Figma Workspace Specific Imports
import { collectPages, createPageLevelJson, generateCodeForPage } from "./utils/figmaToCode";

// API configuration (VITE_API_URL / VITE_API_KEY come from .env at build time)
import { API, apiHeaders, pollJob, saveApiUrl } from "./config";
import { AppCtx } from "./context/AppCtx";
import { useImagePipeline } from "./state/useImagePipeline";
import { Header } from "./components/Header";
import { ControlPanel } from "./components/ControlPanel";
import { OutputPanel } from "./components/OutputPanel";
import { ZipGalleryModal } from "./components/modals/ZipGalleryModal";
import { MatchModal } from "./components/modals/MatchModal";
import { KnowledgeBaseModal } from "./components/modals/KnowledgeBaseModal";
import { EngineModal } from "./components/modals/EngineModal";
import { ModelSettingsModal } from "./components/modals/ModelSettingsModal";
import { FigmaWorkspace } from "./components/workspaces/FigmaWorkspace";
import { CustomWorkspace } from "./components/workspaces/CustomWorkspace";
import { StoryForgeApp } from "./storyforge/StoryForgeApp";

const EXAMPLE_FILE_KEY = "8VV8hCa7NJjw68b6dykdXN";

function App() {
  // Navigation State: "image", "figma", "jira", or "storyforge"
  const [workspace, setWorkspace] = useState("image");
  const [isConnectorsOpen, setIsConnectorsOpen] = useState(false);
  const connectorsDropdownRef = useRef(null);

  // Dropdown states for Image to Code Output Panel
  const [isAnalysisDropdownOpen, setIsAnalysisDropdownOpen] = useState(false);
  const [isCodeDropdownOpen, setIsCodeDropdownOpen] = useState(false);
  const analysisDropdownRef = useRef(null);
  const codeDropdownRef = useRef(null);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (connectorsDropdownRef.current && !connectorsDropdownRef.current.contains(event.target)) {
        setIsConnectorsOpen(false);
      }
      if (analysisDropdownRef.current && !analysisDropdownRef.current.contains(event.target)) {
        setIsAnalysisDropdownOpen(false);
      }
      if (codeDropdownRef.current && !codeDropdownRef.current.contains(event.target)) {
        setIsCodeDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Backend URL override (runtime; health-checked before saving)
  const [apiEditing, setApiEditing] = useState(false);
  const [apiDraft, setApiDraft] = useState(API);
  const [apiError, setApiError] = useState("");
  const [apiChecking, setApiChecking] = useState(false);

  const handleSaveApiUrl = async () => {
    setApiChecking(true);
    setApiError("");
    const res = await saveApiUrl(apiDraft);
    setApiChecking(false);
    if (res.ok) {
      window.location.reload();
    } else {
      setApiError(res.error);
    }
  };

  // T5: image-pipeline state lives in its own hook (state/useImagePipeline.js)
  const pipeline = useImagePipeline();
  const {
    selectedFile,
    isZipModalOpen,
    isMatchModalOpen,
    isEngineModalOpen,
    isModelSettingsOpen,
    toast,
    showToast,
    setIsMatchModalOpen,
    setUiStatus,
    handleProcessUiPipeline,
  } = pipeline;

  // Hide Netlify's free-plan injected "Powered by Netlify" badge/HUD frame.
  useEffect(() => {
    const HUD_KEYS = ["nl-hud:public:v1", "nl-hud:owner-private:v1"];
    try {
      HUD_KEYS.forEach((key) => localStorage.setItem(key, "hidden"));
    } catch { /* ignore */ }
    const strip = () => {
      document.getElementById("nl-badge-frame")?.remove();
      document.getElementById("nl-hud-frame")?.remove();
      document.querySelectorAll('iframe[title="Powered by Netlify"]').forEach((el) => el.remove());
    };
    strip();
    const observer = new MutationObserver(strip);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  // IR match modal decisions (KB modal state stays here in App)
  const handleDecisionEnrichRepo = () => {
    setIsMatchModalOpen(false);
    setIsKnowledgeBaseOpen(true);
  };

  const handleDecisionContinueAi = () => {
    setIsMatchModalOpen(false);
    handleProcessUiPipeline(true);
  };

  const handleIngestionCompleteAutoRerun = () => {
    setIsKnowledgeBaseOpen(false);
    setUiStatus("Knowledge Repo enriched. Automatically rerunning retrieval on original request...");
    handleProcessUiPipeline(false);
  };

  // Knowledge Base Modal State (With Local SQLite / SQL support)
  const [isKnowledgeBaseOpen, setIsKnowledgeBaseOpen] = useState(false);
  const [kbTab, setKbTab] = useState("zip"); // "zip" | "doc" | "github" | "sql"
  const [kbLoading, setKbLoading] = useState(false);
  const [kbMessage, setKbMessage] = useState(null);
  const [githubUrl, setGithubUrl] = useState("");

  // ==========================================
  // WORKSPACE B: FIGMA TO CODE STATES
  // ==========================================
  const [figmaToken, setFigmaToken] = useState("");
  const [fileKey, setFileKey] = useState(EXAMPLE_FILE_KEY);
  const [extractedRawJson, setExtractedRawJson] = useState("");
  const [step1Status, setStep1Status] = useState("idle");
  const [step1Message, setStep1Message] = useState("Ready to extract");

  const [pastedJson, setPastedJson] = useState("");
  const [figmaJson, setFigmaJson] = useState(null);
  const [figmaFileName, setFigmaFileName] = useState("");
  const [figmaFormat, setFigmaFormat] = useState("html");
  const [activeFigmaPageId, setActiveFigmaPageId] = useState("");
  const [figmaJsonError, setFigmaJsonError] = useState(null);
  const [imageAssetMessage, setImageAssetMessage] = useState("");

  const [activeFigmaTab, setActiveFigmaTab] = useState("compiler");
  const [figmaCompilerCode, setFigmaCompilerCode] = useState("");
  const [figmaAiCodeCache, setFigmaAiCodeCache] = useState({});
  const [isFigmaAiLoading, setIsFigmaAiLoading] = useState(false);
  const [figmaAiError, setFigmaAiError] = useState(null);

  // Compute Figma values
  const figmaPages = useMemo(() => {
    return figmaJson ? collectPages(figmaJson.document) : [];
  }, [figmaJson]);

  const activeFigmaPage = useMemo(() => {
    if (!figmaPages.length) return null;
    return figmaPages.find((page) => page.id === activeFigmaPageId) || figmaPages[0];
  }, [figmaPages, activeFigmaPageId]);

  // KB File Upload with automatic IR re-evaluation trigger
  const handleKbFileUpload = async (event, endpoint) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setKbLoading(true);
    setKbMessage({ type: "info", text: `Uploading and analyzing ${file.name}...` });
    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await axios.post(`${API}/api/kb/${endpoint}`, formData, {
        headers: apiHeaders(),
        timeout: 120000,
      });
      const job = await pollJob(response.data.job_id, (snapshot) => {
        const progress = snapshot.progress;
        if (progress?.total) {
          setKbMessage({
            type: "info",
            text: `${progress.current_file || "Indexing Knowledge"}: ${progress.processed || 0} of ${progress.total}`,
          });
        }
      });
      const result = job.result || {};
      const details = result.details || {};
     
      let message = "";
      if (endpoint === "ingest_zip") {
        message = `Indexed ${details.processed || 0} images${details.errors?.length ? `; ${details.errors.length} failed` : ""}.`;
      } else if (endpoint === "ingest_sql") {
        message = `Indexed ${result.chunks_stored || 0} SQL schema/table chunks into local vector store.`;
      } else {
        message = `Indexed ${result.chunks_stored || 0} document chunks.`;
      }

      setKbMessage({ type: "success", text: `${message} Auto-rerunning IR retrieval on your request...` });

      if (selectedFile) {
        setTimeout(handleIngestionCompleteAutoRerun, 800);
      }
    } catch (error) {
      setKbMessage({
        type: "error",
        text: error.response?.data?.detail || error.message || "Knowledge-base ingestion failed.",
      });
    } finally {
      setKbLoading(false);
      event.target.value = "";
    }
  };

  const handleGithubIngest = async (event) => {
    event.preventDefault();
    if (!githubUrl.trim()) return;

    setKbLoading(true);
    setKbMessage({ type: "info", text: "Starting repository indexing..." });
    try {
      const response = await axios.post(`${API}/api/kb/ingest_github`, {
        repo_url: githubUrl.trim(),
        branch: "main",
      }, { headers: apiHeaders(), timeout: 120000 });
      const job = await pollJob(response.data.job_id, (snapshot) => {
        const progress = snapshot.progress;
        if (progress?.total) {
          setKbMessage({
            type: "info",
            text: `${progress.current_file || "Indexing repository"}: ${progress.processed || 0} of ${progress.total}`,
          });
        }
      });
      setKbMessage({ type: "success", text: `Indexed ${job.result?.files_indexed || 0} repository files. Auto-rerunning IR retrieval...` });
      setGithubUrl("");

      if (selectedFile) {
        setTimeout(handleIngestionCompleteAutoRerun, 800);
      }
    } catch (error) {
      setKbMessage({
        type: "error",
        text: error.response?.data?.detail || error.message || "Repository indexing failed.",
      });
    } finally {
      setKbLoading(false);
    }
  };

  // ==========================================
  // WORKSPACE B: FIGMA PIPELINE LOGIC
  // ==========================================
  useEffect(() => {
    setFigmaCodeCache({});
  }, [figmaFormat, figmaFileName]);

  const setFigmaCodeCache = (val) => {
    setFigmaAiCodeCache(val);
  };

  useEffect(() => {
    if (!activeFigmaPage) {
      setFigmaCompilerCode("");
      return;
    }
    try {
      const code = generateCodeForPage(activeFigmaPage, {
        format: figmaFormat,
        componentName: figmaFileName || activeFigmaPage.name || "FigmaExport"
      });
      setFigmaCompilerCode(code);
      setFigmaJsonError(null);
    } catch (error) {
      setFigmaJsonError(error.message || "Error compiling standard code");
      setFigmaCompilerCode("");
    }
  }, [activeFigmaPage, figmaFormat, figmaFileName]);

  useEffect(() => {
    if (activeFigmaTab === "ai" && activeFigmaPage && !figmaAiCodeCache[activeFigmaPage.id] && !isFigmaAiLoading) {
      generateCodeWithGemini(activeFigmaPage);
    }
  }, [activeFigmaTab, activeFigmaPage]);

  const normalizeFigmaFileKey = (value) => {
    const trimmed = value.trim();
    if (!trimmed) return "";
    const fileMatch = trimmed.match(/figma\.com\/(?:file|design)\/([a-zA-Z0-9]+)/);
    if (fileMatch?.[1]) return fileMatch[1];
    return trimmed.replace(/^\/+|\/+$/g, "");
  };

  const handleExtractSubmit = async (e) => {
    e.preventDefault();
    setStep1Status("loading");
    setStep1Message("Fetching from Figma API...");
    setExtractedRawJson("");

    try {
      const cleanKey = normalizeFigmaFileKey(fileKey);
      const cleanToken = figmaToken.trim();

      if (!cleanKey || !cleanToken) {
        throw new Error("Enter a valid Figma file key and personal token");
      }

      const res = await axios.get(`${API}/figma-api/v1/files/${encodeURIComponent(cleanKey)}`, {
        headers: apiHeaders({ "X-Figma-Token": cleanToken }),
        timeout: 60000,
      });

      const stringified = JSON.stringify(res.data, null, 2);
      setExtractedRawJson(stringified);
      setStep1Status("ready");
      setStep1Message("Figma JSON loaded & auto-parsed!");

      handlePastedJsonChange(stringified);
    } catch (error) {
      setStep1Status("error");
      setStep1Message(error.response?.data?.detail || error.message || "Unable to extract Figma JSON");
    }
  };

  const handlePastedJsonChange = async (value) => {
    setPastedJson(value);
    if (!value.trim()) {
      setFigmaJson(null);
      setFigmaCompilerCode("");
      setActiveFigmaPageId("");
      setFigmaAiCodeCache({});
      setFigmaJsonError(null);
      setImageAssetMessage("");
      return;
    }

    try {
      const parsed = JSON.parse(value);
      setFigmaJson(parsed);
      setFigmaJsonError(null);
      if (parsed.name && !figmaFileName) {
        setFigmaFileName(parsed.name);
      }

      const foundPages = collectPages(parsed.document);
      if (foundPages.length > 0) {
        setActiveFigmaPageId(foundPages[0].id);
      }

      const processed = await extractImageAssetsForFigmaJson(parsed);
      setFigmaJson(processed);
    } catch (err) {
      setFigmaJson(null);
      setFigmaCompilerCode("");
      setActiveFigmaPageId("");
      setFigmaAiCodeCache({});
      setImageAssetMessage("");
      setFigmaJsonError("Invalid JSON structure format.");
    }
  };

  const extractImageAssetsForFigmaJson = async (parsed) => {
    const cleanKey = normalizeFigmaFileKey(fileKey);
    const cleanToken = figmaToken.trim();

    if (!cleanKey || !cleanToken) {
      setImageAssetMessage("Image extraction skipped: No Figma parameters provided.");
      return parsed;
    }

    setImageAssetMessage("Extracting assets from Figma API...");

    try {
      const res = await axios.post(`${API}/figma-assets/extract`, {
        fileKey: cleanKey,
        token: cleanToken,
        figmaJson: parsed
      }, {
        headers: apiHeaders(),
        timeout: 60000,
      });

      const count = res.data.assets?.length ?? 0;
      const imageRefCount = res.data.imageRefCount ?? 0;

      if (count > 0) {
        setImageAssetMessage(`✓ Downloaded ${count}/${imageRefCount} images to the backend asset store.`);
      } else {
        setImageAssetMessage("✓ No graphic asset references found in this schema.");
      }

      return res.data.figmaJson;
    } catch (error) {
      setImageAssetMessage(`Asset mapping skipped: ${error.message}`);
      return parsed;
    }
  };

  const generateCodeWithGemini = async (pageNode) => {
    if (!pageNode) return;
    setIsFigmaAiLoading(true);
    setFigmaAiError(null);

    const pageLevelJson = createPageLevelJson(pageNode);

    try {
      const res = await axios.post(`${API}/api/figma/generate`, {
        format: figmaFormat,
        componentName: figmaFileName || pageNode.name || "FigmaExport",
        pageJson: pageLevelJson,
      }, {
        headers: apiHeaders(),
        timeout: 120000,
      });

      const code = res.data?.code || "";
      if (!code) throw new Error("The server returned an empty code sample");

      setFigmaAiCodeCache((prev) => ({ ...prev, [pageNode.id]: code }));
    } catch (err) {
      setFigmaAiError(err.response?.data?.detail || err.message || "Error contacting the code synthesis endpoint");
    } finally {
      setIsFigmaAiLoading(false);
    }
  };

  const copyToClipboard = async (text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast("Copied to clipboard");
    } catch {
      showToast("Clipboard not available");
    }
  };

  const getActiveConnectorLabel = () => {
    switch (workspace) {
      case "image":
        return " Image";
      case "figma":
        return " Figma";
      case "storyforge":
        return " Jira";
      case "custom":
        return " Custom";
      default:
        return "Connectors";
    }
  };

  const ctx = {
    workspace,
    setWorkspace,
    isConnectorsOpen,
    setIsConnectorsOpen,
    connectorsDropdownRef,
    isAnalysisDropdownOpen,
    setIsAnalysisDropdownOpen,
    isCodeDropdownOpen,
    setIsCodeDropdownOpen,
    analysisDropdownRef,
    codeDropdownRef,
    apiEditing,
    setApiEditing,
    apiDraft,
    setApiDraft,
    apiError,
    setApiError,
    apiChecking,
    setApiChecking,
    handleSaveApiUrl,
    // T5: image-pipeline state, outputs and handlers (state/useImagePipeline.js)
    ...pipeline,
    // Knowledge Base modal
    isKnowledgeBaseOpen,
    setIsKnowledgeBaseOpen,
    kbTab,
    setKbTab,
    kbLoading,
    setKbLoading,
    kbMessage,
    setKbMessage,
    githubUrl,
    setGithubUrl,
    handleKbFileUpload,
    handleGithubIngest,
    // Figma workspace
    figmaToken,
    setFigmaToken,
    fileKey,
    setFileKey,
    extractedRawJson,
    setExtractedRawJson,
    step1Status,
    setStep1Status,
    step1Message,
    setStep1Message,
    pastedJson,
    setPastedJson,
    figmaJson,
    setFigmaJson,
    figmaFileName,
    setFigmaFileName,
    figmaFormat,
    setFigmaFormat,
    activeFigmaPageId,
    setActiveFigmaPageId,
    figmaJsonError,
    setFigmaJsonError,
    imageAssetMessage,
    setImageAssetMessage,
    activeFigmaTab,
    setActiveFigmaTab,
    figmaCompilerCode,
    setFigmaCompilerCode,
    figmaAiCodeCache,
    setFigmaAiCodeCache,
    isFigmaAiLoading,
    setIsFigmaAiLoading,
    figmaAiError,
    setFigmaAiError,
    figmaPages,
    activeFigmaPage,
    setFigmaCodeCache,
    normalizeFigmaFileKey,
    handleExtractSubmit,
    handlePastedJsonChange,
    extractImageAssetsForFigmaJson,
    generateCodeWithGemini,
    // cross-workspace helpers
    handleDecisionEnrichRepo,
    handleDecisionContinueAi,
    handleIngestionCompleteAutoRerun,
    copyToClipboard,
    getActiveConnectorLabel,
  };

  return (
    <AppCtx.Provider value={ctx}>
      <div className="app-container">
        {/* Universal Dashboard Header */}
        <Header />

        {/* =======================================================
            WORKSPACE 1: IMAGE (SCREENSHOT) TO CODE PIPELINE
            ======================================================= */}
        {workspace === "image" && (
          <main className="workspace-grid">
         
            {/* LEFT CONTROL PANEL */}
            <ControlPanel />

            {/* Right Tabbed Output Panel */}
            <OutputPanel />
          </main>
        )}

        {/* =======================================================
            MODAL: ZIP ARCHIVE IMAGE SELECTION GALLERY
            ======================================================= */}
        {isZipModalOpen && (
          <ZipGalleryModal />
        )}

        {/* =======================================================
            WORKSPACE 2: FIGMA TO CODE COMPILER WORKSPACE
            ======================================================= */}
        {workspace === "figma" && (
          <FigmaWorkspace />
        )}

        {/* =======================================================
            WORKSPACE 3: STORYFORGE (converted from public/typ.html)
            ======================================================= */}
        {workspace === "storyforge" && (
          <StoryForgeApp />
        )}

        {/* =======================================================
            WORKSPACE 4: CUSTOM CONNECTOR
            ======================================================= */}
        {workspace === "custom" && (
          <CustomWorkspace />
        )}

        {/* =======================================================
            NON-BLOCKING MODAL: INSUFFICIENT RETRIEVAL COVERAGE
            ======================================================= */}
        {isMatchModalOpen && (
          <MatchModal />
        )}

        {/* =======================================================
            MODAL 1: INGESTED KNOWLEDGE BASE INSPECTOR
            ======================================================= */}
        {isKnowledgeBaseOpen && (
          <KnowledgeBaseModal />
        )}

        {/* =======================================================
            MODAL 2: SYNTHESIS ENGINE DETAILS (ELABORATED TELEMETRY)
            ======================================================= */}
        {isEngineModalOpen && (
          <EngineModal />
        )}

        {/* =======================================================
            MODAL 3: MODEL SETTINGS (T7 runtime provider/model config)
            ======================================================= */}
        {isModelSettingsOpen && (
          <ModelSettingsModal />
        )}

        {/* Non-blocking toast (replaces blocking alert() calls) */}
        {toast && (
          <div
            role="status"
            style={{
              position: "fixed",
              right: 20,
              bottom: 20,
              zIndex: 20000,
              padding: "10px 16px",
              borderRadius: 8,
              background: "var(--surface)",
              border: `1px solid ${toast.kind === "error" ? "var(--danger)" : "var(--accent-border)"}`,
              color: "var(--text)",
              fontSize: 12.5,
              fontWeight: 600,
              boxShadow: "var(--shadow-3)",
              maxWidth: 360,
            }}
          >
            {toast.text}
          </div>
        )}
      </div>
    </AppCtx.Provider>
  );
}

export default App