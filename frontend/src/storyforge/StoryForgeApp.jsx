import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./storyforge.css";
import { SFCtx } from "./SFCtx";
import { createDb, findIssue } from "./data";
import { jiraIssues, jiraStatus } from "./api";
import { TopBar } from "./TopBar";
import { Rail } from "./Rail";
import { FinderTable } from "./FinderTable";
import { DesignImport } from "./DesignImport";
import { RequirementsAssistant } from "./RequirementsAssistant";
import { ConnectionsSheet, TemplatesSheet } from "./sheets";
import { QueryBuilder } from "./QueryBuilder";
import { ScoreCard } from "./ScoreCard";
import { Wizard } from "./Wizard";
import { BatchPanel } from "./BatchPanel";
import { Toasts } from "./Toasts";

/* =============================================================================
   StoryForge — React conversion of public/typ.html (Features 1–6).
   Owns all workspace state: mock Jira db, finder selection/filters, modal
   orchestration and toasts; leaf components consume it through SFCtx.
   ============================================================================= */
export function StoryForgeApp() {
  const [db, setDb] = useState(createDb);
  const [moduleName, setModuleName] = useState("epics");
  const [sel, setSel] = useState(() => new Set());
  const [filters, setFilters] = useState({ status: "", assignee: "" });
  const [jql, setJql] = useState("");
  const [modal, setModal] = useState(null); // {type, ...props}
  const [toasts, setToasts] = useState([]);
  const [menuKey, setMenuKey] = useState(null); // open row-actions menu
  const [live, setLive] = useState(false); // backend reports mode:"live"
  const [jira, setJira] = useState(null); // /jira/status payload (config display)
  const toastId = useRef(0);
  const booted = useRef(false);
  const loadSeq = useRef(0); // drop stale /jira/issues responses
  const prevJql = useRef(""); // refetch only when the JQL chip actually changes

  /* ---------- toasts ---------- */
  const toast = useCallback((title, sub = "", kind = "") => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, title, sub, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4600);
  }, []);

  /* ---------- mock-db mutations (immutable updates) ---------- */
  const updateIssue = useCallback((key, mutate) => {
    setDb((prev) => {
      for (const bucket of ["epics", "features", "stories"]) {
        const idx = prev[bucket].findIndex((i) => i.key === key);
        if (idx >= 0) {
          const list = [...prev[bucket]];
          const issue = { ...list[idx], fields: list[idx].fields ? { ...list[idx].fields } : null };
          mutate(issue);
          list[idx] = issue;
          return { ...prev, [bucket]: list };
        }
      }
      return prev;
    });
  }, []);

  const prependIssues = useCallback((bucket, items) => {
    setDb((prev) => ({ ...prev, [bucket]: [...items, ...prev[bucket]] }));
  }, []);

  /* ---------- live Jira data (backend /jira/* proxy) ----------
     With a custom JQL we only replace the current module's bucket (the
     server answers with that module key); otherwise reload all three. */
  const loadLive = useCallback(async ({ jql: q = "", module: m = "" } = {}) => {
    const seq = ++loadSeq.current;
    const useJql = Boolean(q) && m && m !== "figma";
    const data = await jiraIssues({ module: useJql ? m : "all", jql: useJql ? q : "" });
    if (seq !== loadSeq.current) return; // a newer fetch superseded this one
    if (useJql) {
      setDb((prev) => ({ ...prev, [m]: data[m] || [] }));
    } else {
      setDb({ epics: data.epics || [], features: data.features || [], stories: data.stories || [] });
    }
  }, []);

  /* Re-sync from Jira after a write. Swallows its own errors (writes may
     have succeeded even if the refetch didn't) so callers can await it. */
  const refreshJira = useCallback(async () => {
    if (!live) return;
    try {
      await loadLive({ jql, module: moduleName });
    } catch (e) {
      toast("Jira refresh failed", e.message, "err");
    }
  }, [live, jql, moduleName, loadLive, toast]);

  /* ---------- navigation / modal ---------- */
  const go = useCallback((m) => {
    setModuleName(m);
    setSel(new Set());
    setJql("");
    setFilters({ status: "", assignee: "" });
    setMenuKey(null);
  }, []);

  const clearJql = useCallback(() => {
    setJql("");
    setFilters({ status: "", assignee: "" });
  }, []);

  const openModal = useCallback((o) => {
    setMenuKey(null);
    setModal(o);
  }, []);

  const closeModal = useCallback(() => setModal(null), []);

  const clearSel = useCallback(() => setSel(new Set()), []);

  /* Close the row-actions menu on any outside click (prototype behaviour). */
  useEffect(() => {
    const close = () => setMenuKey(null);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  /* Boot: toast (once per mount), then discover the Jira mode. */
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    toast("Prototype ready", "Try: Epics → ⋮ → Polish with AI, or Design Import", "");
    jiraStatus()
      .then((s) => {
        setJira(s);
        if (s.mode === "live") {
          setLive(true);
          toast("Live Jira connected", `${s.projectKey} · scored by ${s.gemini ? s.geminiModel || "Gemini" : "rules"}`, "ok");
          return loadLive({}).catch((e) => toast("Jira fetch failed", e.message, "err"));
        }
        toast("Jira mock mode", "Set JIRA_* env in backend/.env to connect a real instance", "");
        return undefined;
      })
      .catch((e) => toast("Backend unreachable", e.message, "err"));
  }, [toast, loadLive]);

  /* Re-fetch when the Query Builder applies or clears a JQL chip (live only). */
  useEffect(() => {
    if (!live || prevJql.current === jql) return;
    prevJql.current = jql;
    loadLive({ jql, module: moduleName }).catch((e) => toast("Jira fetch failed", e.message, "err"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, jql, moduleName]);

  const ctx = useMemo(
    () => ({
      db,
      moduleName,
      sel,
      setSel,
      filters,
      setFilters,
      jql,
      setJql,
      clearJql,
      clearSel,
      modal,
      openModal,
      closeModal,
      toast,
      menuKey,
      setMenuKey,
      go,
      updateIssue,
      prependIssues,
      findIssue: (key) => findIssue(db, key),
      live,
      jira,
      loadLive,
      refreshJira,
    }),
    [
      db, moduleName, sel, filters, jql, clearJql, clearSel, modal,
      openModal, closeModal, toast, menuKey, go, updateIssue, prependIssues,
      live, jira, loadLive, refreshJira,
    ]
  );

  const renderModal = () => {
    switch (modal.type) {
      case "connections":
        return <ConnectionsSheet />;
      case "templates":
        return <TemplatesSheet />;
      case "query":
        return <QueryBuilder />;
      case "scorecard":
        return <ScoreCard issueKey={modal.key} />;
      case "wizard":
        return <Wizard kind={modal.kind} issueKey={modal.key} />;
      case "batch":
        return <BatchPanel keys={modal.keys} />;
      default:
        return null;
    }
  };

  return (
    <SFCtx.Provider value={ctx}>
      <div className="sf-root">
        <TopBar />
        <div className="shell">
          <Rail />
          <main id="main">
            {moduleName === "intent" ? (
              <RequirementsAssistant />
            ) : moduleName === "figma" ? (
              <DesignImport />
            ) : (
              <FinderTable />
            )}
          </main>
        </div>

        {modal ? (
          <div
            id="modal-root"
            className="show"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeModal();
            }}
          >
            {renderModal()}
          </div>
        ) : null}

        <Toasts toasts={toasts} />
      </div>
    </SFCtx.Provider>
  );
}
