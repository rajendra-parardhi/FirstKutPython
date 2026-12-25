import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppCtx } from "../../context/AppCtx";
import { getTarget, languageForPath } from "../../targets";
import {
  fetchProjectFiles,
  fetchProjectFile,
  fetchProjectBlob,
  saveProjectFile,
  downloadScaffoldZip,
  downloadTextFile,
} from "../../config";
import { ProjectImage } from "./ProjectImage";
import { CodeEditor } from "./CodeEditor";
import { LazyReactLivePreview } from "./LazyReactLivePreview";

const IMAGE_EXTS = [".png", ".jpg", ".jpeg", ".webp"];

function isImagePath(path = "") {
  const p = path.toLowerCase();
  return IMAGE_EXTS.some((ext) => p.endsWith(ext));
}

function fileBase(path = "") {
  return path.split("/").pop() || path;
}

const ARTIFACT_LABELS = {
  "original.png": "Original image",
  "original.jpg": "Original image",
  "original.jpeg": "Original image",
  "original.webp": "Original image",
  "screen.dart": "Generated Dart",
  "screen.js": "Generated JS",
  "screen.jsx": "Generated JSX",
  "ir.json": "DesignIR (capture)",
  "ir.refined.json": "DesignIR (refined)",
  "render_source.html": "Companion HTML",
  "render.png": "Rendered preview",
  "sam.png": "SAM segmentation",
  "filename.txt": "Source filename",
};

function formatEta(sec) {
  if (sec === null || sec === undefined || Number.isNaN(Number(sec))) return "calculating…";
  const s = Math.max(0, Math.round(Number(sec)));
  if (s < 60) return `~${s}s`;
  return `~${Math.floor(s / 60)}m ${s % 60}s`;
}

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

// Older project manifests (before per-screen OCR was stored) can still show OCR
// text derived from the slim DesignIR typography tuples/labels.
function deriveOcrFromIr(irText) {
  try {
    const ir = JSON.parse(irText);
    const out = [];
    const walk = (nodes) => {
      for (const node of nodes || []) {
        const typo = node.typography || [];
        for (const t of typo) {
          if (Array.isArray(t) && t[0]) {
            out.push({ text: t[0], font_size_est: t[1] ?? null, alignment: t[2] ?? null, bbox: t[3] ?? null });
          } else if (t && typeof t === "object" && t.text) {
            out.push(t);
          }
        }
        if (!typo.length && node.label) out.push({ text: node.label });
        walk(node.children);
      }
    };
    walk(ir.root_components);
    return out;
  } catch {
    return [];
  }
}

function ScreenThumb({ projectId, screen, active, onClick, targetLabel }) {
  const failed = screen.status === "failed";
  return (
    <button
      type="button"
      onClick={onClick}
      title={screen.filename}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 6,
        width: "100%",
        textAlign: "left",
        padding: 8,
        borderRadius: 8,
        cursor: "pointer",
        background: active ? "var(--accent-soft)" : "var(--surface)",
        border: active ? "1px solid var(--accent)" : "1px solid var(--border-strong)",
        color: "var(--text)",
      }}
    >
      <div style={{ display: "flex", gap: 6 }}>
        <div style={{ flex: 1, height: 70, background: "var(--bg)", borderRadius: 5, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", border: "1px solid var(--border-strong)" }}>
          {screen.original_file ? (
            <ProjectImage
              projectId={projectId}
              path={screen.original_file}
              alt={`${screen.filename} original`}
              style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
              fallback="—"
            />
          ) : (
            <span style={{ fontSize: 10, color: "var(--text-3)" }}>failed</span>
          )}
        </div>
        <div style={{ flex: 1, height: 70, background: "var(--bg)", borderRadius: 5, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", border: "1px solid var(--border-strong)" }}>
          {screen.render_file ? (
            <ProjectImage
              projectId={projectId}
              path={screen.render_file}
              alt={`${screen.filename} rendered`}
              style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
              fallback="no render"
            />
          ) : (
            <span style={{ fontSize: 10, color: failed ? "var(--danger)" : "var(--text-3)" }}>
              {failed ? "✗" : "no render"}
            </span>
          )}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
        <span style={{ fontSize: 11.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {String(screen.index).padStart(2, "0")}. {screen.filename}
        </span>
        <span
          title={failed ? screen.error : `compiled for ${targetLabel}`}
          style={{
            flexShrink: 0,
            fontSize: 9.5,
            fontWeight: 700,
            padding: "1px 5px",
            borderRadius: 4,
            background: failed ? "var(--danger)" : "var(--success)",
            color: "#fff",
          }}
        >
          {failed ? "FAIL" : "OK"}
        </span>
      </div>
      {failed && screen.error && (
        <span style={{ fontSize: 10, color: "var(--danger)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={screen.error}>
          {screen.error}
        </span>
      )}
    </button>
  );
}

export function BatchWorkspace() {
  const {
    batchState,
    target,
    setTarget,
    handleRunBatch,
    handleCancelBatch,
    setBatchState,
    zipSourceFile,
    zipImages,
    showToast,
    workspaceScreenIndex,
    setWorkspaceScreenIndex,
    setBatchScreenFocus,
    setBatchScreenList,
    setActiveUiTab,
    setActiveAnalysisSubTab,
  } = useContext(AppCtx);

  const status = batchState?.status || "idle";
  const running = status === "starting" || status === "running";
  const projectId = batchState?.result?.project_id || batchState?.jobId || null;

  const [project, setProject] = useState(null);
  const [projectError, setProjectError] = useState(null);
  const [loadingProject, setLoadingProject] = useState(false);

  // Shared with the Analysis tab + System Logs panel (kept in AppCtx so it
  // survives switching tabs while this workspace stays mounted).
  const selectedScreenIndex = workspaceScreenIndex;
  const setSelectedScreenIndex = setWorkspaceScreenIndex;
  const [selectedPath, setSelectedPath] = useState(null);
  const [loadedContents, setLoadedContents] = useState({});
  const [drafts, setDrafts] = useState({});
  const [loadingFile, setLoadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewMode, setPreviewMode] = useState("live"); // react_js: live | snapshot
  const [snapshotMode, setSnapshotMode] = useState("render"); // generic: render | original
  const [maximizedPane, setMaximizedPane] = useState(null); // null | "editor" | "preview"
  const editorMaximized = maximizedPane === "editor";
  const previewMaximized = maximizedPane === "preview";
  const showSideColumns = !editorMaximized && !previewMaximized;

  const fileCacheRef = useRef({});
  const generatedRef = useRef({});

  // Load project files + manifest once the batch is no longer running.
  useEffect(() => {
    if (!projectId) {
      setProject(null);
      return undefined;
    }
    if (running) return undefined;
    let cancelled = false;
    setLoadingProject(true);
    fetchProjectFiles(projectId)
      .then((data) => {
        if (cancelled) return;
        setProject(data);
        setProjectError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setProject(null);
        setProjectError(err.response?.data?.detail || err.message || "Could not load project files");
      })
      .finally(() => {
        if (!cancelled) setLoadingProject(false);
      });
    return () => { cancelled = true; };
  }, [projectId, running, status]);

  // Reset per-project local editor state when switching projects.
  useEffect(() => {
    fileCacheRef.current = {};
    generatedRef.current = {};
    setLoadedContents({});
    setDrafts({});
    setSelectedPath(null);
    setSelectedScreenIndex(null);
    setBatchScreenFocus(null);
    setBatchScreenList([]);
    setProject(null);
    setProjectError(null);
    setPreviewMode("live");
    setSnapshotMode("render");
    setMaximizedPane(null);
  }, [projectId]);

  // Esc restores the normal workspace layout from a maximized window.
  useEffect(() => {
    if (!maximizedPane) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setMaximizedPane(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [maximizedPane]);

  const screens = useMemo(
    () => project?.manifest?.screens || batchState?.result?.screens || [],
    [project, batchState],
  );
  const projectTarget = project?.manifest?.target || batchState?.result?.target || target;
  const projectTargetMeta = getTarget(projectTarget);
  const summary = project?.manifest?.summary || batchState?.result?.summary || null;

  const files = project?.files || [];
  const scaffoldFiles = useMemo(
    () => files.filter((f) => f.kind === "scaffold"),
    [files],
  );

  const screenPrefix = selectedScreenIndex
    ? `screens/${String(selectedScreenIndex).padStart(2, "0")}/`
    : null;
  const screenFiles = useMemo(
    () => (screenPrefix ? files.filter((f) => f.path.startsWith(screenPrefix)) : []),
    [files, screenPrefix],
  );

  // Pick the first successful screen (or first) once screens are available.
  useEffect(() => {
    if (!screens.length) return;
    setSelectedScreenIndex((prev) => {
      if (prev && screens.some((s) => s.index === prev)) return prev;
      const firstOk = screens.find((s) => s.status === "ok") || screens[0];
      return firstOk.index;
    });
  }, [screens]);

  const openFile = async (path, pid = projectId) => {
    if (!path || !pid) return;
    // Opening a screen-scoped file from any tree/link must also move the
    // selected screen so the preview + analysis follow it (not stay on screen 1).
    const screenForPath = screens.find(
      (s) => s.scaffold_file === path || (s.dir && path.startsWith(`${s.dir}/`)),
    );
    if (screenForPath && screenForPath.index !== selectedScreenIndex) {
      setSelectedScreenIndex(screenForPath.index);
    }
    setSelectedPath(path);
    if (isImagePath(path)) return;
    if (fileCacheRef.current[path] !== undefined) return;
    setLoadingFile(true);
    try {
      const data = await fetchProjectFile(pid, path);
      const content = typeof data === "string" ? data : (data.content ?? "");
      fileCacheRef.current[path] = content;
      if (generatedRef.current[path] === undefined) generatedRef.current[path] = content;
      setLoadedContents((prev) => ({ ...prev, [path]: content }));
    } catch (err) {
      showToast(`Could not load ${path}: ${err.response?.data?.detail || err.message}`);
    } finally {
      setLoadingFile(false);
    }
  };

  // Auto-open the selected screen's generated component the first time.
  useEffect(() => {
    if (!project || !selectedScreenIndex || selectedPath) return;
    const screen = screens.find((s) => s.index === selectedScreenIndex);
    if (!screen) return;
    const initial = screen.scaffold_file || screen.code_file || screen.ir_file;
    if (initial) openFile(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, selectedScreenIndex, selectedPath]);

  const selectScreen = (index) => {
    setSelectedScreenIndex(index);
    setSnapshotMode("render");
    if (!projectId) return;
    const screen = screens.find((s) => s.index === index);
    if (!screen) return;
    const initial = screen.scaffold_file || screen.code_file || screen.ir_file || screen.original_file;
    if (initial) openFile(initial);
    else setSelectedPath(null); // failed screen without artifacts: don't show another screen's file
  };

  const selectedScreen = useMemo(
    () => screens.find((s) => s.index === selectedScreenIndex) || null,
    [screens, selectedScreenIndex],
  );

  // Publish the screen list + selected-screen analysis data for the Analysis
  // tab and the System Logs panel (per-screen logs / OCR / IR / images).
  useEffect(() => {
    setBatchScreenList(
      screens.map((s) => ({ index: s.index, filename: s.filename, status: s.status })),
    );
  }, [screens, setBatchScreenList]);

  useEffect(() => {
    if (!project || !projectId || !selectedScreen) {
      setBatchScreenFocus(null);
      return undefined;
    }
    const dir = selectedScreen.dir || `screens/${String(selectedScreen.index).padStart(2, "0")}`;
    const samPath = selectedScreen.sam_file
      || (files.some((f) => f.path === `${dir}/sam.png`) ? `${dir}/sam.png` : null);
    const renderPath = selectedScreen.render_file
      || (files.some((f) => f.path === `${dir}/render.png`) ? `${dir}/render.png` : null);
    const screenData = { ...selectedScreen, dir, sam_file: samPath, render_file: renderPath };
    const base = { projectId, target: projectTarget, total: screens.length, screen: screenData };
    const storedOcr = Array.isArray(selectedScreen.ocr_text) && selectedScreen.ocr_text.length
      ? selectedScreen.ocr_text
      : null;
    let cancelled = false;
    setBatchScreenFocus({ ...base, loading: true, irContent: "", ocr: storedOcr });
    (async () => {
      let irContent = "";
      let ocr = storedOcr;
      if (selectedScreen.ir_file) {
        try {
          const data = await fetchProjectFile(projectId, selectedScreen.ir_file);
          irContent = typeof data === "string" ? data : (data.content ?? "");
          if (!ocr) ocr = deriveOcrFromIr(irContent);
        } catch { /* keep nulls */ }
      }
      if (!cancelled) setBatchScreenFocus({ ...base, loading: false, irContent, ocr });
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, selectedScreen, projectTarget, files]);

  const selectedIsImage = isImagePath(selectedPath || "");
  const currentLoaded = selectedPath ? loadedContents[selectedPath] : undefined;
  const currentValue =
    selectedPath && drafts[selectedPath] !== undefined
      ? drafts[selectedPath]
      : (currentLoaded ?? "");
  const dirty = Boolean(
    selectedPath &&
    drafts[selectedPath] !== undefined &&
    drafts[selectedPath] !== (currentLoaded ?? ""),
  );
  const fileLoading = Boolean(selectedPath && !selectedIsImage && currentLoaded === undefined);

  const handleEditorChange = (next) => {
    if (!selectedPath) return;
    setDrafts((prev) => {
      const base = loadedContents[selectedPath] ?? "";
      const copy = { ...prev };
      if (next === base) delete copy[selectedPath];
      else copy[selectedPath] = next;
      return copy;
    });
  };

  const saveCurrent = async () => {
    if (!selectedPath || selectedIsImage || !projectId) return;
    setSaving(true);
    try {
      await saveProjectFile(projectId, selectedPath, currentValue);
      setLoadedContents((prev) => ({ ...prev, [selectedPath]: currentValue }));
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[selectedPath];
        return copy;
      });
      showToast(`Saved ${fileBase(selectedPath)}`);
    } catch (err) {
      showToast(`Save failed: ${err.response?.data?.detail || err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const resetCurrent = async () => {
    if (!selectedPath || selectedIsImage || !projectId) return;
    // The backend keeps a first-write snapshot of every file, so "reset to
    // generated" works even after a reload (the in-memory copy is only a fallback).
    let original = generatedRef.current[selectedPath];
    try {
      const data = await fetchProjectFile(projectId, selectedPath, { original: true });
      const serverOriginal = typeof data === "string" ? data : data.content;
      if (serverOriginal !== undefined && serverOriginal !== null) original = serverOriginal;
    } catch {
      /* fall back to the in-memory copy */
    }
    if (original === undefined || original === null) {
      showToast("No generated baseline available for this file");
      return;
    }
    setDrafts((prev) => {
      const copy = { ...prev };
      delete copy[selectedPath];
      return copy;
    });
    setLoadedContents((prev) => ({ ...prev, [selectedPath]: original }));
    generatedRef.current[selectedPath] = original;
    try {
      await saveProjectFile(projectId, selectedPath, original);
      showToast("Reset to generated content");
    } catch (err) {
      showToast(`Reset failed: ${err.response?.data?.detail || err.message}`);
    }
  };

  const downloadCurrent = async () => {
    if (!selectedPath || !projectId) return;
    if (selectedIsImage) {
      try {
        const url = await fetchProjectBlob(projectId, selectedPath);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileBase(selectedPath);
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      } catch (err) {
        showToast(`Download failed: ${err.message}`);
      }
      return;
    }
    downloadTextFile(fileBase(selectedPath), currentValue);
  };

  const copyCurrent = async () => {
    if (!selectedPath || selectedIsImage) return;
    try {
      await navigator.clipboard.writeText(currentValue);
      showToast("Copied to clipboard");
    } catch {
      showToast("Clipboard not available");
    }
  };

  const handleDownloadScaffold = async () => {
    if (!projectId) return;
    try {
      await downloadScaffoldZip(projectId);
    } catch (err) {
      showToast(`Scaffold download failed: ${err.response?.data?.detail || err.message}`);
    }
  };

  // ── running / idle / error panels ──────────────────────────────────────────
  const progress = batchState?.progress || {};
  const processed = Number(progress.processed || 0);
  const total = Number(progress.total || 0);
  const pct = total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : 0;
  const isReactScreenFile =
    projectTarget === "react_js" &&
    Boolean(selectedPath) &&
    (selectedPath === selectedScreen?.scaffold_file ||
      /^screens\/\d+\/screen\.jsx$/.test(selectedPath) ||
      /^scaffold\/src\/screens\/[^/]+\.jsx$/.test(selectedPath));
  const isHtmlFile = (selectedPath || "").toLowerCase().endsWith(".html");

  if (!batchState) {
    return (
      <div style={{ flex: 1, overflowY: "auto", padding: 24 }}>
        <div style={{ maxWidth: 640, margin: "24px auto", background: "var(--surface)", border: "1px solid var(--border-strong)", borderRadius: 12, padding: 24 }}>
          <h3 style={{ margin: "0 0 8px 0", color: "var(--accent)", fontSize: 16 }}>Project Workspace</h3>
          <p style={{ margin: "0 0 16px 0", color: "var(--text-2)", fontSize: 13, lineHeight: 1.55 }}>
            Upload a ZIP archive of UI screens in the control panel, pick a target framework, then run the batch.
            Every screen goes through the full pipeline and lands here as a project with editable scaffold files,
            analysis artifacts and visual previews.
          </p>

          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-3)", letterSpacing: "0.6px", marginBottom: 8 }}>
              COMPILE TARGET
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {["flutter", "react_native", "react_js"].map((id) => {
                const meta = getTarget(id);
                const active = target === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTarget(id)}
                    style={{
                      padding: "8px 12px",
                      borderRadius: 7,
                      cursor: "pointer",
                      fontSize: 12,
                      fontWeight: active ? 700 : 500,
                      background: active ? "var(--accent-soft)" : "var(--surface-2)",
                      color: active ? "var(--accent-strong)" : "var(--text-2)",
                      border: active ? "1px solid var(--accent)" : "1px solid var(--border-strong)",
                    }}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {zipSourceFile ? (
            <button
              type="button"
              onClick={handleRunBatch}
              className="process-button"
              style={{ width: "100%" }}
            >
              ▶ Run all {zipImages.length || "screens"} screens as {getTarget(target).label}
            </button>
          ) : (
            <p style={{ margin: 0, color: "var(--text-3)", fontSize: 12 }}>
              No ZIP archive loaded yet — upload one with the Input control to start a batch.
            </p>
          )}
        </div>
      </div>
    );
  }

  if (running) {
    return (
      <div style={{ flex: 1, overflowY: "auto", padding: 24 }}>
        <div style={{ maxWidth: 720, margin: "24px auto", background: "var(--surface)", border: "1px solid var(--border-strong)", borderRadius: 12, padding: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 14 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, color: "var(--accent)" }}>
                Batch running — {projectTargetMeta.label}
              </h3>
              <span style={{ fontSize: 12, color: "var(--text-3)" }}>
                {batchState.stage || "Working…"}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCancelBatch}
              style={{
                padding: "7px 14px", borderRadius: 6, cursor: "pointer", fontSize: 12, fontWeight: 700,
                background: "var(--danger)", color: "#fff", border: "none",
              }}
            >
              Cancel batch
            </button>
          </div>

          <div style={{ height: 10, background: "var(--bg)", border: "1px solid var(--border-strong)", borderRadius: 999, overflow: "hidden", marginBottom: 12 }}>
            <div
              style={{
                width: total > 0 ? `${pct}%` : "35%",
                height: "100%",
                background: "linear-gradient(90deg, var(--accent), var(--accent-hover))",
                transition: "width 0.4s ease",
                animation: total > 0 ? "none" : "pulseBar 1.2s ease-in-out infinite",
              }}
            />
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", fontSize: 12, color: "var(--text-2)" }}>
            <span>
              <strong>{processed}</strong> / <strong>{total || "?"}</strong> screens processed
              {progress.current_file ? ` • current: ${progress.current_file}` : ""}
            </span>
            <span>ETA: {formatEta(progress.eta_sec)}</span>
          </div>

          <p style={{ margin: "16px 0 0 0", fontSize: 11.5, color: "var(--text-3)", lineHeight: 1.5 }}>
            Each screen runs the full 7-stage pipeline (SAM → OCR/colors → DesignIR → retrieval → compile → alignment → promotion).
            You can leave this tab; the run keeps going on the server and this page resumes polling if reloaded.
          </p>
        </div>
      </div>
    );
  }

  if (status === "failed") {
    return (
      <div style={{ flex: 1, overflowY: "auto", padding: 24 }}>
        <div style={{ maxWidth: 620, margin: "24px auto", background: "var(--surface)", border: "1px solid var(--danger)", borderRadius: 12, padding: 24 }}>
          <h3 style={{ margin: "0 0 8px 0", color: "var(--danger)", fontSize: 16 }}>Batch failed</h3>
          <p style={{ margin: "0 0 16px 0", fontSize: 13, color: "var(--text-2)", whiteSpace: "pre-wrap" }}>
            {batchState.error || "Unknown error"}
          </p>
          <div style={{ display: "flex", gap: 8 }}>
            {zipSourceFile && (
              <button type="button" className="process-button" style={{ width: "auto", padding: "9px 16px" }} onClick={handleRunBatch}>
                Retry batch
              </button>
            )}
            <button
              type="button"
              onClick={() => setBatchState?.(null)}
              style={{ padding: "9px 14px", borderRadius: 6, border: "1px solid var(--border-strong)", background: "var(--surface-2)", color: "var(--text-2)", cursor: "pointer", fontSize: 12 }}
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loadingProject && !project) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-3)", fontSize: 13, gap: 10 }}>
        <span className="spin-ring" />
        Loading project {projectId}…
      </div>
    );
  }

  if (projectError && !project) {
    return (
      <div style={{ flex: 1, overflowY: "auto", padding: 24 }}>
        <div style={{ maxWidth: 560, margin: "24px auto", background: "var(--surface)", border: "1px solid var(--danger)", borderRadius: 12, padding: 24 }}>
          <h3 style={{ margin: "0 0 8px 0", color: "var(--danger)", fontSize: 15 }}>Could not load project</h3>
          <p style={{ margin: 0, fontSize: 13, color: "var(--text-2)" }}>{projectError}</p>
        </div>
      </div>
    );
  }

  if (!project) return null;

  const cancelled = Boolean(summary?.cancelled);

  // ── main workspace ─────────────────────────────────────────────────────────
  return (
    <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
      {/* Project top bar */}
      <div
        style={{
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          padding: "10px 14px",
          borderBottom: "1px solid var(--border-strong)",
          background: "var(--bg)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text)" }}>Project {projectId}</span>
          <span style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 7px", borderRadius: 4, background: "var(--accent-soft)", color: "var(--accent-strong)", border: "1px solid var(--accent-border)" }}>
            {projectTargetMeta.label}
          </span>
          {cancelled && (
            <span style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 7px", borderRadius: 4, background: "var(--warning)", color: "#111" }}>
              CANCELLED
            </span>
          )}
          {summary && (
            <span style={{ fontSize: 11.5, color: "var(--text-2)" }}>
              {summary.completed}/{summary.processed ?? summary.total} compiled
              {summary.failed ? ` • ${summary.failed} failed` : ""}
              {summary.skipped ? ` • ${summary.skipped} skipped (cap)` : ""}
              {" • "}{summary.elapsed_sec}s total
              {summary.avg_sec_per_screen ? ` (~${summary.avg_sec_per_screen}s/screen)` : ""}
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {zipSourceFile && (
            <button
              type="button"
              onClick={handleRunBatch}
              title={`Re-run the loaded archive as ${getTarget(target).label}`}
              style={{
                padding: "6px 11px", borderRadius: 6, cursor: "pointer", fontSize: 11.5, fontWeight: 600,
                background: "var(--surface)", color: "var(--text-2)", border: "1px solid var(--border-strong)",
              }}
            >
              ↻ Run again
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadScaffold}
            disabled={!project?.manifest?.scaffold_files?.length}
            style={{
              padding: "6px 11px", borderRadius: 6, fontSize: 11.5, fontWeight: 700,
              cursor: project?.manifest?.scaffold_files?.length ? "pointer" : "not-allowed",
              opacity: project?.manifest?.scaffold_files?.length ? 1 : 0.5,
              background: "var(--accent)", color: "#fff", border: "none",
            }}
          >
            ⬇ Download scaffold.zip
          </button>
        </div>
      </div>

      {/* Main 3-column area */}
      <div className="ws-layout" style={{ flex: 1, minHeight: 0, display: "flex", overflow: "hidden" }}>
        {/* LEFT: screens gallery + analysis artifacts */}
        {showSideColumns && (
        <div className="ws-left" style={{ width: 236, flexShrink: 0, borderRight: "1px solid var(--border-strong)", overflowY: "auto", padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--text-3)", letterSpacing: "0.6px" }}>
            SCREENS ({screens.length})
          </div>
          <div className="ws-screens">
            {screens.map((screen) => (
              <ScreenThumb
                key={screen.index}
                projectId={projectId}
                screen={screen}
                active={screen.index === selectedScreenIndex}
                onClick={() => selectScreen(screen.index)}
                targetLabel={projectTargetMeta.label}
              />
            ))}
          </div>

          {selectedScreen && (
            <div style={{ marginTop: 10, borderTop: "1px solid var(--border-strong)", paddingTop: 10 }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--text-3)", letterSpacing: "0.6px", marginBottom: 6 }}>
                SELECTED SCREEN
              </div>
              {selectedScreen.status === "ok" ? (
                <>
                  {selectedScreen.artifact_ref && (
                    <div style={{ fontSize: 10.5, color: "var(--text-3)", wordBreak: "break-all" }}>
                      artifact: {selectedScreen.artifact_ref}
                    </div>
                  )}
                  {selectedScreen.match_status && (
                    <div style={{ marginTop: 4, fontSize: 10.5, color: "var(--text-3)" }}>
                      match: {selectedScreen.match_status}
                      {selectedScreen.clip_similarity !== null && selectedScreen.clip_similarity !== undefined
                        ? ` • CLIP ${selectedScreen.clip_similarity}%`
                        : ""}
                    </div>
                  )}
                  {selectedScreen.model_used && (
                    <div style={{ marginTop: 2, fontSize: 10.5, color: "var(--text-3)", wordBreak: "break-all" }}>
                      engine: {selectedScreen.model_used}
                    </div>
                  )}
                  {selectedScreen.colors?.length > 0 && (
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 8 }}>
                      {selectedScreen.colors.slice(0, 10).map((c, i) => (
                        <span
                          key={`${c}-${i}`}
                          title={c}
                          style={{ width: 16, height: 16, borderRadius: 4, background: c, border: "1px solid var(--border-strong)" }}
                        />
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveAnalysisSubTab("sam");
                      setActiveUiTab("analysis");
                    }}
                    style={{
                      marginTop: 10, width: "100%", padding: "6px 8px", borderRadius: 5, cursor: "pointer",
                      fontSize: 11, fontWeight: 600, border: "1px solid var(--accent-strong)",
                      background: "var(--surface)", color: "var(--accent-strong)",
                    }}
                  >
                    Open Image Analysis →
                  </button>
                </>
              ) : (
                <div style={{ fontSize: 11, color: "var(--danger)", whiteSpace: "pre-wrap" }}>
                  {selectedScreen.error || "Screen failed"}
                </div>
              )}
            </div>
          )}
        </div>
        )}

        {/* MIDDLE: file tree */}
        {showSideColumns && (
        <div className="ws-tree" style={{ width: 224, flexShrink: 0, borderRight: "1px solid var(--border-strong)", overflowY: "auto", padding: 10, display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--text-3)", letterSpacing: "0.6px", marginBottom: 6 }}>
              SCAFFOLD FILES ({scaffoldFiles.length})
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              {scaffoldFiles.map((f) => {
                const active = selectedPath === f.path;
                const rel = f.path.replace(/^scaffold\//, "");
                return (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => openFile(f.path)}
                    title={f.path}
                    style={{
                      textAlign: "left", padding: "5px 7px", borderRadius: 5, cursor: "pointer",
                      fontSize: 11, fontFamily: "monospace",
                      border: active ? "1px solid var(--accent)" : "1px solid transparent",
                      background: active ? "var(--accent-soft)" : "transparent",
                      color: active ? "var(--accent-strong)" : "var(--text-2)",
                      overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                    }}
                  >
                    {rel}
                  </button>
                );
              })}
            </div>
          </div>

          {screenFiles.length > 0 && (
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--text-3)", letterSpacing: "0.6px", marginBottom: 6 }}>
                SCREEN ARTIFACTS
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {screenFiles.map((f) => {
                  const active = selectedPath === f.path;
                  const base = fileBase(f.path);
                  const label = ARTIFACT_LABELS[base] || base;
                  const icon = isImagePath(f.path) ? "▣" : "≡";
                  return (
                    <button
                      key={f.path}
                      type="button"
                      onClick={() => openFile(f.path)}
                      title={f.path}
                      style={{
                        textAlign: "left", padding: "5px 7px", borderRadius: 5, cursor: "pointer",
                        fontSize: 11,
                        border: active ? "1px solid var(--accent)" : "1px solid transparent",
                        background: active ? "var(--accent-soft)" : "transparent",
                        color: active ? "var(--accent-strong)" : "var(--text-2)",
                        display: "flex", alignItems: "center", gap: 6,
                      }}
                    >
                      <span style={{ opacity: 0.75 }}>{icon}</span>
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

        </div>
        )}

        {/* RIGHT: editor + preview */}
        <div className="ws-main" style={{ flex: 1, minWidth: 0, display: "flex", minHeight: 0 }}>
          {/* Editor column */}
          {!previewMaximized && (
          <div className="ws-editor" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", minHeight: 0 }}>
            <div style={{ flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", padding: "7px 12px", borderBottom: "1px solid var(--border-strong)", background: "var(--surface)", fontSize: 11.5 }}>
              <span style={{ fontFamily: "monospace", color: "var(--text-2)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 320 }} title={selectedPath || ""}>
                {selectedPath || "Select a file"}
                {dirty && <span style={{ color: "var(--warning)", marginLeft: 6, fontWeight: 700 }}>● unsaved</span>}
              </span>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                {!selectedIsImage && selectedPath && (
                  <>
                    <button
                      type="button"
                      onClick={copyCurrent}
                      style={{ padding: "4px 8px", borderRadius: 5, border: "1px solid var(--border-strong)", background: "var(--surface-2)", color: "var(--text-2)", cursor: "pointer", fontSize: 11 }}
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={downloadCurrent}
                      style={{ padding: "4px 8px", borderRadius: 5, border: "1px solid var(--border-strong)", background: "var(--surface-2)", color: "var(--text-2)", cursor: "pointer", fontSize: 11 }}
                      title="Download the current editor content (includes unsaved edits)"
                    >
                      ⬇ File
                    </button>
                    <button
                      type="button"
                      onClick={resetCurrent}
                      disabled={saving}
                      title="Restore the originally generated content and save it"
                      style={{ padding: "4px 8px", borderRadius: 5, border: "1px solid var(--border-strong)", background: "var(--surface-2)", color: "var(--text-2)", cursor: "pointer", fontSize: 11 }}
                    >
                      Reset to generated
                    </button>
                    <button
                      type="button"
                      onClick={saveCurrent}
                      disabled={!dirty || saving}
                      style={{
                        padding: "4px 10px", borderRadius: 5, border: "none", fontSize: 11, fontWeight: 700,
                        cursor: dirty && !saving ? "pointer" : "not-allowed",
                        background: dirty ? "var(--accent)" : "var(--border-strong)",
                        color: dirty ? "#fff" : "var(--text-3)",
                      }}
                    >
                      {saving ? "Saving…" : "Save"}
                    </button>
                  </>
                )}
                {selectedIsImage && selectedPath && (
                  <button
                    type="button"
                    onClick={downloadCurrent}
                    style={{ padding: "4px 8px", borderRadius: 5, border: "1px solid var(--border-strong)", background: "var(--surface-2)", color: "var(--text-2)", cursor: "pointer", fontSize: 11 }}
                  >
                    ⬇ Image
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMaximizedPane(editorMaximized ? null : "editor")}
                  title={editorMaximized ? "Minimize code window (Esc)" : "Maximize code window"}
                  style={{
                    padding: "4px 8px", borderRadius: 5, cursor: "pointer", fontSize: 11, fontWeight: 600,
                    border: editorMaximized ? "1px solid var(--accent)" : "1px solid var(--border-strong)",
                    background: editorMaximized ? "var(--accent-soft)" : "var(--surface-2)",
                    color: editorMaximized ? "var(--accent-strong)" : "var(--text-2)",
                  }}
                >
                  {editorMaximized ? "⤡ Minimize" : "⤢ Maximize"}
                </button>
              </div>
            </div>

            <div style={{ flex: 1, minHeight: 0, background: "var(--bg)" }}>
              {!selectedPath ? (
                <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-3)", fontSize: 12, padding: 20, textAlign: "center" }}>
                  Pick a screen or a file from the tree to open it here.
                </div>
              ) : selectedIsImage ? (
                <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, overflow: "auto" }}>
                  <ProjectImage
                    projectId={projectId}
                    path={selectedPath}
                    alt={fileBase(selectedPath)}
                    style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", borderRadius: 6, border: "1px solid var(--border-strong)" }}
                  />
                </div>
              ) : fileLoading ? (
                <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, color: "var(--text-3)", fontSize: 12 }}>
                  <span className="spin-ring" /> Loading {fileBase(selectedPath)}…
                </div>
              ) : (
                <CodeEditor
                  value={currentValue}
                  onChange={handleEditorChange}
                  language={languageForPath(selectedPath)}
                  target={projectTarget}
                  height="100%"
                />
              )}
            </div>
          </div>
          )}

          {/* Preview column */}
          {!editorMaximized && (
          <div className="ws-preview" style={{
            width: previewMaximized ? "auto" : "40%",
            flex: previewMaximized ? 1 : undefined,
            minWidth: previewMaximized ? 0 : 250,
            maxWidth: previewMaximized ? "none" : 520,
            flexShrink: previewMaximized ? 1 : 0,
            borderLeft: previewMaximized ? "none" : "1px solid var(--border-strong)",
            display: "flex", flexDirection: "column", minHeight: 0, background: "var(--bg)"
          }}>
            <div style={{ flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "7px 12px", borderBottom: "1px solid var(--border-strong)", background: "var(--surface)", fontSize: 11 }}>
              <span style={{ fontWeight: 700, color: "var(--text-3)", letterSpacing: "0.5px" }}>PREVIEW</span>
              <div style={{ display: "flex", gap: 4 }}>
                {isReactScreenFile && (
                  <>
                    {["live", "snapshot"].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setPreviewMode(mode)}
                        style={{
                          padding: "3px 8px", borderRadius: 4, fontSize: 10.5, cursor: "pointer",
                          fontWeight: previewMode === mode ? 700 : 500,
                          background: previewMode === mode ? "var(--accent-soft)" : "transparent",
                          color: previewMode === mode ? "var(--accent-strong)" : "var(--text-3)",
                          border: previewMode === mode ? "1px solid var(--accent)" : "1px solid transparent",
                        }}
                      >
                        {mode === "live" ? "Live React" : "Snapshot"}
                      </button>
                    ))}
                  </>
                )}
                {!isReactScreenFile && !isHtmlFile && !selectedIsImage && (
                  <>
                    {["render", "original"].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setSnapshotMode(mode)}
                        style={{
                          padding: "3px 8px", borderRadius: 4, fontSize: 10.5, cursor: "pointer",
                          fontWeight: snapshotMode === mode ? 700 : 500,
                          background: snapshotMode === mode ? "var(--accent-soft)" : "transparent",
                          color: snapshotMode === mode ? "var(--accent-strong)" : "var(--text-3)",
                          border: snapshotMode === mode ? "1px solid var(--accent)" : "1px solid transparent",
                        }}
                      >
                        {mode === "render" ? "Rendered" : "Original"}
                      </button>
                    ))}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setMaximizedPane(previewMaximized ? null : "preview")}
                  title={previewMaximized ? "Minimize preview window (Esc)" : "Maximize preview window"}
                  style={{
                    padding: "3px 8px", borderRadius: 4, fontSize: 10.5, cursor: "pointer", fontWeight: 600,
                    border: previewMaximized ? "1px solid var(--accent)" : "1px solid var(--border-strong)",
                    background: previewMaximized ? "var(--accent-soft)" : "var(--surface-2)",
                    color: previewMaximized ? "var(--accent-strong)" : "var(--text-2)",
                  }}
                >
                  {previewMaximized ? "⤡ Min" : "⤢ Max"}
                </button>
              </div>
            </div>

            <div style={{ flex: 1, minHeight: 0, overflow: "auto", padding: 12 }}>
              {isReactScreenFile && previewMode === "live" ? (
                fileLoading ? (
                  <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, color: "var(--text-3)", fontSize: 12 }}>
                    <span className="spin-ring" /> Loading preview…
                  </div>
                ) : (
                  <div style={{ height: "100%", minHeight: 360, borderRadius: 8, overflow: "hidden", border: "1px solid var(--border-strong)", background: "#fff" }}>
                    <LazyReactLivePreview code={currentValue} height="100%" />
                  </div>
                )
              ) : isHtmlFile ? (
                <iframe
                  title="Companion HTML Preview"
                  srcDoc={currentValue}
                  sandbox="allow-scripts"
                  style={{ width: "100%", height: "100%", minHeight: 360, border: "1px solid var(--border-strong)", borderRadius: 8, background: "#fff" }}
                />
              ) : selectedIsImage ? (
                <div style={{ fontSize: 11, color: "var(--text-3)", textAlign: "center" }}>
                  Viewing {fileBase(selectedPath)}
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {selectedScreen?.status === "ok" ? (
                    <>
                      <div style={{ background: "var(--surface)", border: "1px solid var(--border-strong)", borderRadius: 8, padding: 10, textAlign: "center" }}>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--accent-strong)", letterSpacing: "0.5px", marginBottom: 8 }}>
                          {snapshotMode === "render" ? "RENDERED SNAPSHOT (CLIP ALIGNMENT)" : "ORIGINAL SCREEN"}
                        </div>
                        {snapshotMode === "render" ? (
                          selectedScreen.render_file ? (
                            <ProjectImage
                              key={`render-${selectedScreen.index}`}
                              projectId={projectId}
                              path={selectedScreen.render_file}
                              alt="Rendered preview"
                              style={{ maxWidth: "100%", borderRadius: 5, display: "block", margin: "0 auto" }}
                              fallback="No rendered preview for this screen"
                            />
                          ) : (
                            <div style={{ fontSize: 11, color: "var(--text-3)", padding: 20 }}>No rendered preview available</div>
                          )
                        ) : (
                          <ProjectImage
                            key={`original-${selectedScreen.index}`}
                            projectId={projectId}
                            path={selectedScreen.original_file}
                            alt="Original screen"
                            style={{ maxWidth: "100%", borderRadius: 5, display: "block", margin: "0 auto" }}
                            fallback="No original image"
                          />
                        )}
                      </div>
                      {projectTarget === "react_native" && (
                        <p style={{ margin: 0, fontSize: 11, color: "var(--text-3)", lineHeight: 1.5 }}>
                          React Native screens need a simulator/device to render live; use the snapshot above to check visual alignment.
                        </p>
                      )}
                      {projectTarget === "flutter" && (
                        <p style={{ margin: 0, fontSize: 11, color: "var(--text-3)", lineHeight: 1.5 }}>
                          Flutter widgets compile natively; the rendered snapshot above shows the visual alignment check from stage 6.
                        </p>
                      )}
                    </>
                  ) : (
                    <div style={{ fontSize: 12, color: "var(--danger)", whiteSpace: "pre-wrap" }}>
                      This screen failed during the pipeline{selectedScreen?.error ? `: ${selectedScreen.error}` : "."}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          )}
        </div>
      </div>
    </div>
  );
}
