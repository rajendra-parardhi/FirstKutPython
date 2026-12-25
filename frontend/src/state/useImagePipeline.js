import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import JSZip from "jszip";
import { API, apiHeaders, pollJob, checkHealth, cancelJob, fetchModelSettings } from "../config";
import { DEFAULT_TARGET, getTarget } from "../targets";

// Stage labels mirror the backend registry (app.py stage entries) — the
// backend's `name` wins at runtime, these are only pre-run placeholders.
export const DEFAULT_STEPS = [
  { id: 1, name: "Knowledge Ingestion", status: "waiting", duration: null },
  { id: 2, name: "Knowledge Foundry", status: "waiting", duration: null },
  { id: 3, name: "Structuring & Indexing", status: "waiting", duration: null },
  { id: 4, name: "IR Retrieval & Verification", status: "waiting", duration: null },
  { id: 5, name: "Intelligent Orchestration", status: "waiting", duration: null },
  { id: 6, name: "Visual Alignment Check", status: "waiting", duration: null },
  { id: 7, name: "Promotion Governance", status: "waiting", duration: null },
];

function freshSteps() {
  return DEFAULT_STEPS.map((s) => ({ ...s }));
}

// T1: adopt the backend's authoritative stage labels from /health.
function applyStageNames(stages) {
  if (!Array.isArray(stages) || !stages.length) return false;
  stages.slice(0, DEFAULT_STEPS.length).forEach((name, idx) => {
    if (name) DEFAULT_STEPS[idx].name = name;
  });
  return true;
}

// Shared status mapping for a finished/failed job's stage list.
function mapBackendSteps(backendSteps, { failedMissing = false } = {}) {
  const steps = backendSteps || [];
  return DEFAULT_STEPS.map((step, idx) => {
    const done = steps.find((s) => s.stage === idx + 1);
    if (done) {
      return { ...step, name: done.name || step.name, status: "completed", duration: `${done.duration}s` };
    }
    if (failedMissing) return { ...step, status: "failed", duration: "—" };
    return { ...step, duration: "0.5s" };
  });
}

/**
 * T5: image-to-code pipeline state + handlers, extracted from App.jsx.
 * Owns everything for the Image workspace: upload/ZIP ingestion, single run,
 * batch run + cancel, health probe, run history, partial results, live steps,
 * outputs and workspace tabs. Exposed to consumers via AppCtx in App.jsx.
 */
export function useImagePipeline() {
  // ==========================================
  // WORKSPACE A: SCREENSHOT / IMAGE TO CODE STATES
  // ==========================================
  const [selectedFile, setSelectedFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [isUiLoading, setIsUiLoading] = useState(false);

  // T4: compile target (first control), batch state, health, run history
  const [target, setTarget] = useState(DEFAULT_TARGET); // flutter | react_native | react_js
  const [zipSourceFile, setZipSourceFile] = useState(null); // original .zip File for batch runs
  const [batchState, setBatchState] = useState(null); // { jobId, status, stage, progress, error, result }
  const [health, setHealth] = useState({ status: "checking" }); // checking | ok | down
  const [runHistory, setRunHistory] = useState([]); // last runs persisted in localStorage
  const [toast, setToast] = useState(null); // non-blocking notification { id, text, kind }
  const batchCancelRef = useRef(false);
  const toastTimerRef = useRef(null);

  const showToast = (text, kind = "info") => {
    if (!text) return;
    setToast({ id: Date.now(), text, kind });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  };

  const refreshModelSettings = async () => {
    try {
      const data = await fetchModelSettings();
      setModelSettings(data);
      return data;
    } catch {
      return null;
    }
  };

  const recheckHealth = async () => {
    setHealth({ status: "checking" });
    const res = await checkHealth();
    if (res.ok && applyStageNames(res.data?.stages)) {
      setLiveSteps((prev) => prev.map((s, i) => ({ ...s, name: DEFAULT_STEPS[i]?.name || s.name })));
    }
    setHealth({ status: res.ok ? "ok" : "down", error: res.error, data: res.data });
    if (res.ok) refreshModelSettings();
  };

  // ZIP Ingestion & Selection Modal States
  const [zipFileName, setZipFileName] = useState("");
  const [zipImages, setZipImages] = useState([]); // [{ name, path, file, previewUrl, dimensions, sizeFormatted }]
  const [isZipModalOpen, setIsZipModalOpen] = useState(false);
  const [isUnzipping, setIsUnzipping] = useState(false);
  const [zipSearchQuery, setZipSearchQuery] = useState("");

  // Output Main Tabs & Sub-Tabs
  const [activeUiTab, setActiveUiTab] = useState("workspace"); // "workspace" (first tab) | "analysis"
  const [activeAnalysisSubTab, setActiveAnalysisSubTab] = useState("sam"); // "sam" | "ocr" | "colors" | "json" | "similarity"
  const [activeCodeSubTab, setActiveCodeSubTab] = useState("flutter"); // target code | legacy "html"
  const [isSideBySidePreview, setIsSideBySidePreview] = useState(true); // Toggle Code + Live Preview split

  // Batch workspace selection shared with the Analysis tab + left System Logs panel.
  // BatchWorkspace stays mounted while hidden so this focus follows the selected screen.
  const [workspaceScreenIndex, setWorkspaceScreenIndex] = useState(null);
  const [batchScreenFocus, setBatchScreenFocus] = useState(null); // { projectId, target, total, screen, irContent, ocr, loading }
  const [batchScreenList, setBatchScreenList] = useState([]); // [{ index, filename, status }]

  // T7: runtime model configuration (provider/model; keys stay server-side)
  const [modelSettings, setModelSettings] = useState(null);
  const [isModelSettingsOpen, setIsModelSettingsOpen] = useState(false);

  const [uiStatus, setUiStatus] = useState("System Ready. Please upload a UI layout image or a .zip archive to begin.");
  const [uiPerformanceMetrics, setUiPerformanceMetrics] = useState(null);

  // Model Engine & Elaborate Telemetry State + Popup Modal Control
  const [selectedModelEngine, setSelectedModelEngine] = useState("gemini-3.5-flash");
  const [modelSelectionReason, setModelSelectionReason] = useState(
    "Synthesis Engine: Multi-Modal AST layout parsing and responsive DOM generation with Gemini 3.5 Flash."
  );
  const [isEngineModalOpen, setIsEngineModalOpen] = useState(false);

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
    similarity: "5. Accuracy Check",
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
    // Single-image analysis overrides any previous batch screen focus.
    setWorkspaceScreenIndex(null);
    setBatchScreenFocus(null);
    setBatchScreenList([]);
  };

  const recordRun = (entry) => {
    const item = { id: `${Date.now()}`, at: new Date().toISOString(), ...entry };
    setRunHistory((prev) => {
      const next = [item, ...prev].slice(0, 12);
      try { localStorage.setItem("firstkut_run_history", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  // Shared result applier (used by live runs and resumed jobs after a reload).
  // T5 canonical result schema: one field per artifact (json/code/html/...).
  const applyPipelineResult = (result) => {
    if (result.sam_preview) setSamPreview(`data:image/png;base64,${result.sam_preview}`);
    if (result.json) setUiJsonOutput(result.json);

    setOcrOutput(result.ocr_text || null);
    setColorsOutput(result.colors || []);
    setUiFlutterOutput(result.code || "");
    setUiHtmlOutput(result.html || "");
    setSimilarityOutput(result.similarity || "Analysis complete.");

    if (result.html_render_preview) {
      setHtmlRenderPreview(`data:image/png;base64,${result.html_render_preview}`);
    }
    setClipSimilarity(result.clip_similarity !== undefined ? result.clip_similarity : null);

    if (result.model_used) {
      setSelectedModelEngine(result.model_used);
      setModelSelectionReason(result.reasoning || "Automated multi-modal routing determined by synthesis orchestrator.");
    }

    const matchStatus = result.ir_match_status || "NO_MATCH";
    setIrEvaluationResult({
      status: matchStatus,
      relevance: result.relevance_score || 0,
      coverage: result.coverage_score || 0,
      unresolved: result.unresolved_requirements || [],
      coverage_details: result.coverage_details || null,
      target_matched: result.target_matched,
      retrieval_distance: result.retrieval_distance,
    });

    if (result.performance_metrics) {
      setLiveSteps(mapBackendSteps(result.performance_metrics.steps));
      setUiPerformanceMetrics(result.performance_metrics);
    }
    return matchStatus;
  };

  // ==========================================
  // ZIP / IMAGE INGESTION HANDLERS
  // ==========================================
  const handleUiFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const isZip = lowerName.endsWith(".zip") || file.type === "application/zip" || file.type === "application/x-zip-compressed";

    // CASE A: User selected a .ZIP archive
    if (isZip) {
      setZipFileName(file.name);
      setZipSourceFile(file);
      setIsUnzipping(true);
      setZipImages((prev) => {
        prev.forEach((img) => { try { URL.revokeObjectURL(img.previewUrl); } catch { /* ignore */ } });
        return [];
      });
      setZipSearchQuery("");
      setUiStatus(`Unpacking ZIP archive "${file.name}" in background...`);

      try {
        const zip = new JSZip();
        const contents = await zip.loadAsync(file);
        const extracted = [];
        const supportedExtensions = [".png", ".jpg", ".jpeg", ".webp", ".svg", ".bmp"];

        for (const [relativePath, zipEntry] of Object.entries(contents.files)) {
          if (zipEntry.dir) continue;

          const fileName = relativePath.split("/").pop() || "";
          if (
            relativePath.includes("__MACOSX") ||
            fileName.startsWith(".") ||
            fileName.toLowerCase() === "thumbs.db"
          ) {
            continue;
          }

          const entryLower = fileName.toLowerCase();
          const hasImageExt = supportedExtensions.some((ext) => entryLower.endsWith(ext));

          if (hasImageExt) {
            const blob = await zipEntry.async("blob");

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
        } else {
          setZipImages(extracted);
          setIsZipModalOpen(true);
          setUiStatus(`Loaded ${extracted.length} screens from "${file.name}". Please pick an image.`);
        }
      } catch (err) {
        console.error("Failed to unpack zip:", err);
        setUiStatus("Error: Unable to unpack ZIP folder. Please ensure file is valid.");
      } finally {
        setIsUnzipping(false);
        e.target.value = "";
      }
      return;
    }

    // CASE B: User selected a single image (.png, .jpg, etc.)
    if (file.type.startsWith("image/")) {
      if (imagePreview && imagePreview.startsWith("blob:")) {
        try { URL.revokeObjectURL(imagePreview); } catch { /* ignore */ }
      }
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

  // ==========================================
  // SINGLE-IMAGE PIPELINE RUN
  // ==========================================
  const handleProcessUiPipeline = async (forceAi = false) => {
    if (!selectedFile || isUiLoading) return; // double-click guard
    // Single-image results are viewed in Image Analysis (the main tab hidden now is Code & Preview).
    setActiveUiTab("analysis");
    setIsUiLoading(true);
    setUiPerformanceMetrics(null);
    setUiStatus(forceAi ? "Synthesizing code layout with AI Orchestration..." : "Evaluating IR Retrieval against Knowledge Repo...");

    const initialSteps = freshSteps();
    initialSteps[0].status = "processing";
    setLiveSteps(initialSteps);

    const applyLiveProgress = (backendSteps, stageLabel) => {
      const steps = backendSteps || [];
      setLiveSteps(initialSteps.map((step, idx) => {
        const done = steps.find((s) => s.stage === idx + 1);
        if (done) return { ...step, name: done.name || step.name, status: "completed", duration: `${done.duration}s` };
        if (steps.length === idx) return { ...step, status: "processing" };
        return step;
      }));
      if (stageLabel) setUiStatus(stageLabel);
    };

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("target", target);
    if (forceAi) formData.append("force_ai", "true");

    let activeJobId = null;
    try {
      const res = await axios.post(`${API}/api/process_ui`, formData, {
        headers: apiHeaders({ "Content-Type": "multipart/form-data" }),
        timeout: 300000,
      });
      activeJobId = res.data.job_id;
      try {
        localStorage.setItem("firstkut_active_single", JSON.stringify({
          jobId: activeJobId,
          target,
          filename: selectedFile.name,
          forceAi: Boolean(forceAi),
        }));
      } catch { /* ignore */ }

      const job = await pollJob(activeJobId, (snapshot) => {
        applyLiveProgress(snapshot.steps, snapshot.stage);
      });

      const result = job.result || {};
      const matchStatus = applyPipelineResult(result);

      if (!forceAi && (matchStatus === "PARTIAL_MATCH" || matchStatus === "NO_MATCH")) {
        setIsMatchModalOpen(true);
        setUiStatus(`Accuracy Engine Flagged: ${matchStatus}. Review outputs or enrich repository.`);
      } else {
        setUiStatus(result.status || "Pipeline Execution Completed");
      }

      recordRun({
        kind: "single",
        target: result.target || target,
        status: "completed",
        filename: selectedFile.name,
        clip: result.clip_similarity,
      });
    } catch (err) {
      console.error(err);
      const partial = err?.job?.result;
      if (partial && (partial.json || partial.code || partial.html || partial.sam_preview || partial.ocr_text)) {
        // T4: surface outputs produced by stages that completed before the failure.
        applyPipelineResult(partial);
        if (partial.performance_metrics) {
          setLiveSteps(mapBackendSteps(partial.performance_metrics.steps, { failedMissing: true }));
          setUiPerformanceMetrics(partial.performance_metrics);
        }
        setUiStatus(`Partial result — ${partial.error || err.message || "Pipeline failed in a later stage."}`);
        recordRun({
          kind: "single",
          target: partial.target || target,
          status: "partial",
          filename: selectedFile.name,
          clip: partial.clip_similarity,
        });
      } else {
        setUiStatus(`Error: ${err.response?.data?.detail || err.message || "Pipeline execution failed."}`);
        setLiveSteps((prevSteps) =>
          prevSteps.map((step) =>
            step.status === "processing" || step.status === "waiting"
              ? { ...step, status: "failed", duration: "Failed" }
              : step
          )
        );
      }
    } finally {
      if (activeJobId) {
        try {
          const stored = JSON.parse(localStorage.getItem("firstkut_active_single") || "null");
          if (stored?.jobId === activeJobId) localStorage.removeItem("firstkut_active_single");
        } catch { /* ignore */ }
      }
      setIsUiLoading(false);
    }
  };

  const openInDartPad = () => {
    if (!uiFlutterOutput) return;
    const dartpadWindow = window.open("https://dartpad.dev/embed-flutter.html", "_blank");
    if (!dartpadWindow) return;
    const send = () => dartpadWindow.postMessage({ source: uiFlutterOutput, type: "sourceCode" }, "*");
    // DartPad's embed iframe posts a "ready" message once loaded; also resend on
    // an interval so a slow load still receives the source.
    let timer = setInterval(send, 700);
    const stop = () => {
      clearInterval(timer);
      window.removeEventListener("message", onMsg);
    };
    const onMsg = (ev) => {
      if (ev.data && ev.data.type === "ready") {
        send();
        stop();
      }
    };
    window.addEventListener("message", onMsg);
    setTimeout(stop, 10000);
  };

  // ==========================================
  // T4 BATCH PIPELINE (all screens in ZIP)
  // ==========================================
  const handleRunBatch = async () => {
    if (!zipSourceFile || batchState?.status === "running" || batchState?.status === "starting") return;
    batchCancelRef.current = false;
    setIsZipModalOpen(false);
    setActiveUiTab("workspace");
    setWorkspaceScreenIndex(null);
    setBatchScreenFocus(null);
    setBatchScreenList([]);
    setBatchState({ status: "starting", stage: "Uploading archive...", progress: null });
    setUiStatus(`Starting batch (target=${getTarget(target).label})...`);

    const formData = new FormData();
    formData.append("file", zipSourceFile);
    formData.append("target", target);

    try {
      const res = await axios.post(`${API}/api/process_zip`, formData, {
        headers: apiHeaders({ "Content-Type": "multipart/form-data" }),
        timeout: 300000,
      });
      const jobId = res.data.job_id;
      try { localStorage.setItem("firstkut_active_batch", JSON.stringify({ jobId, target })); } catch { /* ignore */ }
      setBatchState({ jobId, status: "running", stage: "Batch queued...", progress: null });

      const job = await pollJob(jobId, (snapshot) => {
        setBatchState((prev) => ({
          ...(prev || { jobId }),
          jobId,
          status: snapshot.status,
          stage: batchCancelRef.current
            ? "Cancelling after current screen..."
            : snapshot.stage,
          progress: snapshot.progress,
          error: snapshot.error,
        }));
        if (snapshot.stage && !batchCancelRef.current) setUiStatus(snapshot.stage);
      });

      const result = job.result || {};
      const wasCancelled = Boolean(result.summary?.cancelled);
      setBatchState({
        jobId,
        status: wasCancelled ? "cancelled" : "completed",
        stage: wasCancelled ? "Cancelled" : "Completed",
        result,
        progress: job.progress,
      });
      try { localStorage.removeItem("firstkut_active_batch"); } catch { /* ignore */ }
      recordRun({
        kind: "batch",
        target: result.target || target,
        status: wasCancelled ? "cancelled" : "completed",
        projectId: result.project_id || jobId,
        screens: result.summary?.completed,
      });
      setUiStatus(result.status || "Batch complete");
      if (wasCancelled) showToast("Batch cancelled — partial results kept");
    } catch (err) {
      console.error(err);
      const detail = err.response?.data?.detail || err.message || "Batch failed";
      setBatchState((prev) => ({ ...(prev || {}), status: "failed", error: detail }));
      try { localStorage.removeItem("firstkut_active_batch"); } catch { /* ignore */ }
      setUiStatus(`Batch error: ${detail}`);
    }
  };

  const handleCancelBatch = async () => {
    if (!batchState?.jobId) return;
    if (batchState.status !== "running" && batchState.status !== "starting") return;
    batchCancelRef.current = true;
    setBatchState((prev) => (prev ? { ...prev, stage: "Cancelling after current screen..." } : prev));
    await cancelJob(batchState.jobId);
    showToast("Cancel requested — stopping after the current screen");
  };

  const openInWorkspace = (projectId) => {
    if (projectId) {
      setBatchState((prev) => {
        if (prev?.jobId === projectId && prev?.result) return prev;
        return { jobId: projectId, status: "completed", stage: "Completed" };
      });
    }
    setWorkspaceScreenIndex(null);
    setBatchScreenFocus(null);
    setBatchScreenList([]);
    setActiveUiTab("workspace");
  };

  // Filtered zip images list based on search query
  const filteredZipImages = useMemo(() => {
    if (!zipSearchQuery.trim()) return zipImages;
    const q = zipSearchQuery.toLowerCase();
    return zipImages.filter((img) => img.name.toLowerCase().includes(q));
  }, [zipImages, zipSearchQuery]);

  // ==========================================
  // BOOT: health check, run-history restore, resume in-flight jobs
  // ==========================================
  useEffect(() => {
    let cancelled = false;

    checkHealth().then((res) => {
      if (cancelled) return;
      if (res.ok && applyStageNames(res.data?.stages)) {
        setLiveSteps((prev) => prev.map((s, i) => ({ ...s, name: DEFAULT_STEPS[i]?.name || s.name })));
      }
      setHealth({ status: res.ok ? "ok" : "down", error: res.error, data: res.data });
      if (res.ok) refreshModelSettings();
    });

    try {
      const saved = JSON.parse(localStorage.getItem("firstkut_run_history") || "[]");
      if (Array.isArray(saved)) setRunHistory(saved.slice(0, 12));
    } catch { /* ignore */ }

    // Resume an in-flight batch job (stored job_id) so a reload / pod blip does not lose a run.
    try {
      const active = JSON.parse(localStorage.getItem("firstkut_active_batch") || "null");
      if (active?.jobId) {
        setBatchState({ jobId: active.jobId, status: "running", stage: "Resuming batch...", progress: null });
        pollJob(active.jobId, (snap) => {
          if (cancelled) return;
          setBatchState((prev) => ({
            ...(prev || {}),
            jobId: active.jobId,
            status: snap.status,
            stage: snap.stage,
            progress: snap.progress,
            error: snap.error,
          }));
        })
          .then((job) => {
            if (cancelled) return;
            setBatchState({
              jobId: active.jobId,
              status: "completed",
              stage: "Completed",
              result: job.result || {},
              progress: job.progress,
            });
            localStorage.removeItem("firstkut_active_batch");
            recordRun({
              kind: "batch",
              target: active.target || job.result?.target,
              status: "completed",
              projectId: job.result?.project_id || active.jobId,
              screens: job.result?.summary?.completed,
            });
          })
          .catch((err) => {
            if (!cancelled) {
              setBatchState((prev) => ({ ...(prev || {}), status: "failed", error: err.message }));
              localStorage.removeItem("firstkut_active_batch");
            }
          });
      }
    } catch { /* ignore */ }

    // Resume an in-flight single-image run too.
    try {
      const activeBatch = JSON.parse(localStorage.getItem("firstkut_active_batch") || "null");
      const activeSingle = JSON.parse(localStorage.getItem("firstkut_active_single") || "null");
      if (!activeBatch?.jobId && activeSingle?.jobId) {
        setIsUiLoading(true);
        setUiStatus(`Resuming run for ${activeSingle.filename || "image"}…`);
        setLiveSteps(freshSteps().map((s, i) => ({ ...s, status: i === 0 ? "processing" : "waiting" })));
        pollJob(activeSingle.jobId, (snap) => {
          if (cancelled) return;
          const steps = snap.steps || [];
          setLiveSteps(DEFAULT_STEPS.map((step, idx) => {
            const done = steps.find((s) => s.stage === idx + 1);
            if (done) return { ...step, name: done.name || step.name, status: "completed", duration: `${done.duration}s` };
            if (steps.length === idx) return { ...step, status: "processing" };
            return step;
          }));
          if (snap.stage) setUiStatus(snap.stage);
        })
          .then((job) => {
            if (cancelled) return;
            const result = job.result || {};
            const resumedMatch = applyPipelineResult(result);
            localStorage.removeItem("firstkut_active_single");
            setIsUiLoading(false);
            setActiveUiTab("analysis");
            if (!activeSingle.forceAi && (resumedMatch === "PARTIAL_MATCH" || resumedMatch === "NO_MATCH")) {
              setIsMatchModalOpen(true);
              setUiStatus(`Retrieval match flagged: ${resumedMatch}. Review outputs or enrich repository.`);
            } else {
              setUiStatus(result.status || "Pipeline Execution Completed");
            }
            recordRun({
              kind: "single",
              target: result.target || activeSingle.target,
              status: "completed",
              filename: activeSingle.filename,
              clip: result.clip_similarity,
            });
          })
          .catch((err) => {
            if (cancelled) return;
            localStorage.removeItem("firstkut_active_single");
            setIsUiLoading(false);
            setUiStatus(`Error: ${err.message || "Pipeline resume failed"}`);
          });
      }
    } catch { /* ignore */ }

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Everything the AppCtx provider / consumers need.
  return {
    selectedFile, setSelectedFile,
    imagePreview, setImagePreview,
    isUiLoading, setIsUiLoading,
    target, setTarget,
    zipSourceFile, setZipSourceFile,
    batchState, setBatchState,
    health, setHealth,
    runHistory, setRunHistory,
    toast, setToast,
    showToast,
    recheckHealth,
    recordRun,
    zipFileName, setZipFileName,
    zipImages, setZipImages,
    isZipModalOpen, setIsZipModalOpen,
    isUnzipping, setIsUnzipping,
    zipSearchQuery, setZipSearchQuery,
    activeUiTab, setActiveUiTab,
    activeAnalysisSubTab, setActiveAnalysisSubTab,
    activeCodeSubTab, setActiveCodeSubTab,
    isSideBySidePreview, setIsSideBySidePreview,
    workspaceScreenIndex, setWorkspaceScreenIndex,
    batchScreenFocus, setBatchScreenFocus,
    batchScreenList, setBatchScreenList,
    modelSettings, setModelSettings,
    isModelSettingsOpen, setIsModelSettingsOpen,
    refreshModelSettings,
    uiStatus, setUiStatus,
    uiPerformanceMetrics, setUiPerformanceMetrics,
    selectedModelEngine, setSelectedModelEngine,
    modelSelectionReason, setModelSelectionReason,
    isEngineModalOpen, setIsEngineModalOpen,
    irEvaluationResult, setIrEvaluationResult,
    isMatchModalOpen, setIsMatchModalOpen,
    liveSteps, setLiveSteps,
    samPreview, setSamPreview,
    ocrOutput, setOcrOutput,
    colorsOutput, setColorsOutput,
    similarityOutput, setSimilarityOutput,
    uiJsonOutput, setUiJsonOutput,
    uiFlutterOutput, setUiFlutterOutput,
    uiHtmlOutput, setUiHtmlOutput,
    htmlRenderPreview, setHtmlRenderPreview,
    clipSimilarity, setClipSimilarity,
    analysisSubTabNames,
    formatFileSize,
    getImageDimensions,
    resetPipelineOutputs,
    applyPipelineResult,
    handleUiFileChange,
    handleSelectImageFromZip,
    handleProcessUiPipeline,
    openInDartPad,
    handleRunBatch,
    handleCancelBatch,
    openInWorkspace,
    filteredZipImages,
  };
}
