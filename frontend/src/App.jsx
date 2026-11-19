import React, { useState, useEffect, useMemo, useRef } from "react";
import axios from "axios";
import JSZip from "jszip";

// Figma Workspace Specific Imports
import { collectPages, createPageLevelJson, generateCodeForPage } from "./utils/figmaToCode";

// API configuration (VITE_API_URL / VITE_API_KEY come from .env at build time)
import { API, apiHeaders, pollJob, saveApiUrl } from "./config";
import { AppCtx } from "./context/AppCtx";
import { Header } from "./components/Header";
import { ControlPanel } from "./components/ControlPanel";
import { OutputPanel } from "./components/OutputPanel";
import { ZipGalleryModal } from "./components/modals/ZipGalleryModal";
import { MatchModal } from "./components/modals/MatchModal";
import { KnowledgeBaseModal } from "./components/modals/KnowledgeBaseModal";
import { EngineModal } from "./components/modals/EngineModal";
import { FigmaWorkspace } from "./components/workspaces/FigmaWorkspace";
import { JiraWorkspace } from "./components/workspaces/JiraWorkspace";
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

  // ==========================================
  // WORKSPACE A: SCREENSHOT / IMAGE TO CODE STATES
  // ==========================================
  const [selectedFile, setSelectedFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [isUiLoading, setIsUiLoading] = useState(false);

  // ZIP Ingestion & Selection Modal States
  const [zipFileName, setZipFileName] = useState("");
  const [zipImages, setZipImages] = useState([]); // [{ name, path, file, previewUrl, dimensions, sizeFormatted }]
  const [isZipModalOpen, setIsZipModalOpen] = useState(false);
  const [isUnzipping, setIsUnzipping] = useState(false);
  const [zipSearchQuery, setZipSearchQuery] = useState("");
 
  // Output Main Tabs & Sub-Tabs
  const [activeUiTab, setActiveUiTab] = useState("analysis"); // "analysis" | "generated_code"
  const [activeAnalysisSubTab, setActiveAnalysisSubTab] = useState("sam"); // "sam" | "ocr" | "colors" | "json" | "similarity"
  const [activeCodeSubTab, setActiveCodeSubTab] = useState("html"); // "html" | "flutter"
  const [isSideBySidePreview, setIsSideBySidePreview] = useState(true); // Toggle Code + Live Preview split
 
  const [uiStatus, setUiStatus] = useState("System Ready. Please upload a UI layout image or a .zip archive to begin.");
  const [uiPerformanceMetrics, setUiPerformanceMetrics] = useState(null);
 
  // Model Engine & Elaborate Telemetry State + Popup Modal Control
  const [selectedModelEngine, setSelectedModelEngine] = useState("gemini-3.5-flash");
  const [modelSelectionReason, setModelSelectionReason] = useState(
    "Synthesis Engine: Multi-Modal AST layout parsing and responsive DOM generation with Gemini 3.5 Flash."
  );
  const [isEngineModalOpen, setIsEngineModalOpen] = useState(false);

  // Knowledge Base Modal State (With Local SQLite / SQL support)
  const [isKnowledgeBaseOpen, setIsKnowledgeBaseOpen] = useState(false);
  const [kbTab, setKbTab] = useState("zip"); // "zip" | "doc" | "github" | "sql"
  const [kbLoading, setKbLoading] = useState(false);
  const [kbMessage, setKbMessage] = useState(null);
  const [githubUrl, setGithubUrl] = useState("");

  // IR Match Popup State (Non-blocking popup for PARTIAL_MATCH / NO_MATCH)
  const [irEvaluationResult, setIrEvaluationResult] = useState(null);
  const [isMatchModalOpen, setIsMatchModalOpen] = useState(false);

  // Real-time rendering tracker for pipeline steps (SAM to Code Synthesis)
  const [liveSteps, setLiveSteps] = useState([]);

  // Screenshot Pipeline Outputs
  const [samPreview, setSamPreview] = useState("");
  const [ocrOutput, setOcrOutput] = useState(null);
  const [colorsOutput, setColorsOutput] = useState([]);
  const [similarityOutput, setSimilarityOutput] = useState("");
  const [uiJsonOutput, setUiJsonOutput] = useState("");
  const [uiFlutterOutput, setUiFlutterOutput] = useState("");
  const [uiHtmlOutput, setUiHtmlOutput] = useState("");
 
  // Visual alignment validation metrics
  const [htmlRenderPreview, setHtmlRenderPreview] = useState("");
  const [clipSimilarity, setClipSimilarity] = useState(null);

  // Helper Labels for active tabs
  const analysisSubTabNames = {
    sam: "1. UI Elements",
    ocr: "2. Extracted Text",
    colors: "3. Color Palette",
    json: "4. UI Structure",
    similarity: "5. Accuracy Check"
  };

  // Helper: Format bytes to human readable string
  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  };

  // Helper: Load image dimensions asynchronously
  const getImageDimensions = (url) => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(`${img.naturalWidth} × ${img.naturalHeight}px`);
      img.onerror = () => resolve("Unknown dim");
      img.src = url;
    });
  };

  // Helper: Reset pipeline outputs on new image selection
  const resetPipelineOutputs = () => {
    setSamPreview("");
    setOcrOutput(null);
    setColorsOutput([]);
    setSimilarityOutput("");
    setUiJsonOutput("");
    setUiFlutterOutput("");
    setUiHtmlOutput("");
    setHtmlRenderPreview("");
    setClipSimilarity(null);
    setUiPerformanceMetrics(null);
    setLiveSteps([]);
    setIrEvaluationResult(null);
    setIsMatchModalOpen(false);
  };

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

  const detectedPagesDebugJson = useMemo(() => {
    return JSON.stringify(figmaPages.map(createPageLevelJson), null, 2);
  }, [figmaPages]);

  // ==========================================
  // WORKSPACE A: SCREENSHOT & ZIP PIPELINE LOGIC
  // ==========================================
  const handleUiFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const isZip = lowerName.endsWith(".zip") || file.type === "application/zip" || file.type === "application/x-zip-compressed";

    // ----------------------------------------------------
    // CASE A: User selected a .ZIP archive
    // ----------------------------------------------------
    if (isZip) {
      setZipFileName(file.name);
      setIsUnzipping(true);
      setZipImages([]);
      setZipSearchQuery("");
      setUiStatus(`Unpacking ZIP archive "${file.name}" in background...`);

      try {
        const zip = new JSZip();
        const contents = await zip.loadAsync(file);
        const extracted = [];
        const supportedExtensions = [".png", ".jpg", ".jpeg", ".webp", ".svg", ".bmp"];

        for (const [relativePath, zipEntry] of Object.entries(contents.files)) {
          // 1. Skip directories
          if (zipEntry.dir) continue;

          // 2. Filter out OS hidden files and metadata (__MACOSX, .DS_Store, .* files)
          const fileName = relativePath.split("/").pop() || "";
          if (
            relativePath.includes("__MACOSX") ||
            fileName.startsWith(".") ||
            fileName.toLowerCase() === "thumbs.db"
          ) {
            continue;
          }

          // 3. Match image extensions
          const entryLower = fileName.toLowerCase();
          const hasImageExt = supportedExtensions.some((ext) => entryLower.endsWith(ext));

          if (hasImageExt) {
            const blob = await zipEntry.async("blob");
           
            // Detect MIME type
            let mimeType = "image/png";
            if (entryLower.endsWith(".jpg") || entryLower.endsWith(".jpeg")) mimeType = "image/jpeg";
            else if (entryLower.endsWith(".webp")) mimeType = "image/webp";
            else if (entryLower.endsWith(".svg")) mimeType = "image/svg+xml";
            else if (entryLower.endsWith(".bmp")) mimeType = "image/bmp";

            const previewUrl = URL.createObjectURL(blob);
            const dimensions = await getImageDimensions(previewUrl);
            const imgFile = new File([blob], fileName, { type: mimeType });

            extracted.push({
              name: fileName,
              path: relativePath,
              file: imgFile,
              previewUrl,
              dimensions,
              sizeBytes: blob.size,
              sizeFormatted: formatFileSize(blob.size),
            });
          }
        }

        if (extracted.length === 0) {
          setUiStatus("Warning: No valid image files (.png, .jpg, .webp, .svg) found in the selected ZIP archive.");
          alert("No valid images (.png, .jpg, .webp, .svg) were detected inside this zip archive.");
        } else {
          setZipImages(extracted);
          setIsZipModalOpen(true);
          setUiStatus(`Loaded ${extracted.length} screens from "${file.name}". Please pick an image.`);
        }
      } catch (err) {
        console.error("Failed to unpack zip:", err);
        setUiStatus("Error: Unable to unpack ZIP folder. Please ensure file is valid.");
        alert("Failed to unpack ZIP archive. Please verify the archive is not corrupted.");
      } finally {
        setIsUnzipping(false);
        e.target.value = ""; // Reset input so same file can be picked again if desired
      }
      return;
    }

    // ----------------------------------------------------
    // CASE B: User selected a single image (.png, .jpg, etc.)
    // ----------------------------------------------------
    if (file.type.startsWith("image/")) {
      setSelectedFile(file);
      setImagePreview(URL.createObjectURL(file));
      resetPipelineOutputs();
      setUiStatus(`Loaded "${file.name}". Click 'Run Code Engine Pipeline' to evaluate.`);
      e.target.value = "";
    }
  };

  // Called when user clicks an image card in the Zip Selection Modal
  const handleSelectImageFromZip = (imageItem) => {
    setSelectedFile(imageItem.file);
    setImagePreview(imageItem.previewUrl);
    resetPipelineOutputs();
    setIsZipModalOpen(false);
    setUiStatus(`Selected "${imageItem.name}" from zip (${imageItem.dimensions}, ${imageItem.sizeFormatted}). Ready to run.`);
  };

  const handleProcessUiPipeline = async (forceAi = false) => {
    if (!selectedFile) return;
    setIsUiLoading(true);
    setUiPerformanceMetrics(null);
    setUiStatus(forceAi ? "Synthesizing code layout with AI Orchestration..." : "Evaluating IR Retrieval against Knowledge Repo...");

    const initialSteps = [
      { id: 1, name: "Element Detection", status: "processing", duration: null },
      { id: 2, name: "Text Extraction", status: "waiting", duration: null },
      { id: 3, name: "Color Palette Extraction", status: "waiting", duration: null },
      { id: 4, name: "Accuracy & Knowledge Verification", status: "waiting", duration: null },
      { id: 5, name: "Intelligent Synthesis Orchestration", status: "waiting", duration: null },
      { id: 6, name: "Visual Alignment Check", status: "waiting", duration: null },
      { id: 7, name: "Codebase Promotion Governance", status: "waiting", duration: null },
    ];
    setLiveSteps(initialSteps);

    const applyLiveProgress = (backendSteps, stageLabel) => {
      const steps = backendSteps || [];
      setLiveSteps(initialSteps.map((step, idx) => {
        const done = steps.find((s) => s.stage === idx + 1);
        if (done) return { ...step, status: "completed", duration: `${done.duration}s` };
        if (steps.length === idx) return { ...step, status: "processing" };
        return step;
      }));
      if (stageLabel) setUiStatus(stageLabel);
    };

    const formData = new FormData();
    formData.append("file", selectedFile);
    if (forceAi) formData.append("force_ai", "true");

    try {
      const res = await axios.post(`${API}/api/process_ui`, formData, {
        headers: apiHeaders({ "Content-Type": "multipart/form-data" }),
        timeout: 300000,
      });

      const job = await pollJob(res.data.job_id, (snapshot) => {
        applyLiveProgress(snapshot.steps, snapshot.stage);
      });

      const result = job.result || {};
     
      // Populate Tab Outputs
      if (result.sam_preview) setSamPreview(`data:image/png;base64,${result.sam_preview}`);
      if (result.json || result.ui_json) setUiJsonOutput(result.json || result.ui_json);

      const extractedOcr = result.ocr_text || result.ocrText || null;
      setOcrOutput(extractedOcr);
      setColorsOutput(result.colors || []);
      setUiFlutterOutput(result.flutter || result.flutter_code || result.flutterOutput || "");
      setUiHtmlOutput(result.html || result.html_code || result.html_css || result.htmlCssOutput || "");
      setSimilarityOutput(result.similarity || result.similarity_logs || result.similarityLogs || "Analysis complete.");

      if (result.html_render_preview) {
        setHtmlRenderPreview(`data:image/png;base64,${result.html_render_preview}`);
      }
      setClipSimilarity(result.clip_similarity !== undefined ? result.clip_similarity : null);

      if (result.model_engine) {
        setSelectedModelEngine(result.model_engine);
        setModelSelectionReason(result.model_reason || "Automated multi-modal routing determined by synthesis orchestrator.");
      }

      const matchStatus = result.ir_match_status || "NO_MATCH";
      setIrEvaluationResult({
        status: matchStatus,
        relevance: result.relevance_score || 0,
        coverage: result.coverage_score || 0,
        unresolved: result.unresolved_requirements || [],
      });

      if (!forceAi && (matchStatus === "PARTIAL_MATCH" || matchStatus === "NO_MATCH")) {
        setIsMatchModalOpen(true);
        setUiStatus(`Accuracy Engine Flagged: ${matchStatus}. Review outputs or enrich repository.`);
      } else {
        setUiStatus(result.status || "Pipeline Execution Completed");
      }

      if (result.performance_metrics) {
        const backendSteps = result.performance_metrics.steps || [];
        const mappedSteps = initialSteps.map((step, idx) => {
          const correspondingStage = backendSteps.find(s => s.stage === idx + 1);
          return {
            ...step,
            status: "completed",
            duration: correspondingStage ? `${correspondingStage.duration}s` : "0.5s"
          };
        });
        setLiveSteps(mappedSteps);
        setUiPerformanceMetrics(result.performance_metrics);
      }

    } catch (err) {
      console.error(err);
      setUiStatus(`Error: ${err.response?.data?.detail || err.message || "Pipeline execution failed."}`);

      setLiveSteps((prevSteps) =>
        prevSteps.map((step) =>
          step.status === "processing" || step.status === "waiting"
            ? { ...step, status: "failed", duration: "Failed" }
            : step
        )
      );
    } finally {
      setIsUiLoading(false);
    }
  };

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

  const openInDartPad = () => {
    if (!uiFlutterOutput) return;
    const dartpadWindow = window.open("https://dartpad.dev/embed-flutter.html", "_blank");
    if (dartpadWindow) {
      setTimeout(() => {
        dartpadWindow.postMessage({ source: uiFlutterOutput, type: "sourceCode" }, "*");
      }, 2500);
    }
  };

  // Filtered zip images list based on search query
  const filteredZipImages = useMemo(() => {
    if (!zipSearchQuery.trim()) return zipImages;
    const q = zipSearchQuery.toLowerCase();
    return zipImages.filter((img) => img.name.toLowerCase().includes(q));
  }, [zipImages, zipSearchQuery]);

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

  const copyToClipboard = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    alert("Copied successfully.");
  };

  const getActiveConnectorLabel = () => {
    switch (workspace) {
      case "image":
      case "screenshot":
        return " Image";
      case "figma":
        return " Figma";
      case "jira":
      case "storyforge":
        return " Jira";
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
    selectedFile,
    setSelectedFile,
    imagePreview,
    setImagePreview,
    isUiLoading,
    setIsUiLoading,
    zipFileName,
    setZipFileName,
    zipImages,
    setZipImages,
    isZipModalOpen,
    setIsZipModalOpen,
    isUnzipping,
    setIsUnzipping,
    zipSearchQuery,
    setZipSearchQuery,
    activeUiTab,
    setActiveUiTab,
    activeAnalysisSubTab,
    setActiveAnalysisSubTab,
    activeCodeSubTab,
    setActiveCodeSubTab,
    isSideBySidePreview,
    setIsSideBySidePreview,
    uiStatus,
    setUiStatus,
    uiPerformanceMetrics,
    setUiPerformanceMetrics,
    selectedModelEngine,
    setSelectedModelEngine,
    modelSelectionReason,
    setModelSelectionReason,
    isEngineModalOpen,
    setIsEngineModalOpen,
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
    irEvaluationResult,
    setIrEvaluationResult,
    isMatchModalOpen,
    setIsMatchModalOpen,
    liveSteps,
    setLiveSteps,
    samPreview,
    setSamPreview,
    ocrOutput,
    setOcrOutput,
    colorsOutput,
    setColorsOutput,
    similarityOutput,
    setSimilarityOutput,
    uiJsonOutput,
    setUiJsonOutput,
    uiFlutterOutput,
    setUiFlutterOutput,
    uiHtmlOutput,
    setUiHtmlOutput,
    htmlRenderPreview,
    setHtmlRenderPreview,
    clipSimilarity,
    setClipSimilarity,
    analysisSubTabNames,
    formatFileSize,
    getImageDimensions,
    resetPipelineOutputs,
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
    handleKbFileUpload,
    handleGithubIngest,
    detectedPagesDebugJson,
    handleUiFileChange,
    handleSelectImageFromZip,
    handleProcessUiPipeline,
    handleDecisionEnrichRepo,
    handleDecisionContinueAi,
    handleIngestionCompleteAutoRerun,
    openInDartPad,
    filteredZipImages,
    setFigmaCodeCache,
    normalizeFigmaFileKey,
    handleExtractSubmit,
    handlePastedJsonChange,
    extractImageAssetsForFigmaJson,
    generateCodeWithGemini,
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
        {(workspace === "image" || workspace === "screenshot") && (
          <main className="workspace-grid" style={{ gridTemplateColumns: "420px 1fr" }}>
         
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
            WORKSPACE 3: JIRA CONNECTOR WORKSPACE
            ======================================================= */}
        {workspace === "jira" && (
          <JiraWorkspace />
        )}

        {/* =======================================================
            WORKSPACE 4: STORYFORGE (converted from public/typ.html)
            ======================================================= */}
        {workspace === "storyforge" && (
          <StoryForgeApp />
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
      </div>
    </AppCtx.Provider>
  );
}

export default App