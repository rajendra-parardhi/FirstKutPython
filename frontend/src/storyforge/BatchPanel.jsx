import React, { useMemo, useState } from "react";
import { useSF } from "./SFCtx";
import { Sheet } from "./Sheet";
import { findIssue } from "./data";
import { sleep } from "./utils";
import { jiraAiPolish, jiraWritePolish } from "./api";

/* [FEATURE 5] BATCH POLISH — multi-select run. Live mode: real AI draft +
   write-back per issue (failures never block the queue). Mock mode keeps the
   deterministic partial failure (every 4th issue fails schema validation).
   Max 10 per run. */
export function BatchPanel({ keys }) {
  const { db, updateIssue, toast, closeModal, live } = useSF();

  const [statuses, setStatuses] = useState(() =>
    Object.fromEntries(keys.map((k) => [k, { cls: "q", text: "Queued" }]))
  );
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState(0);
  const [phase, setPhase] = useState("idle"); // idle | running | done

  /* Snapshot of the issues as they were when the dialog opened (the prototype
     rendered the scores into static HTML). */
  const initial = useMemo(
    () => Object.fromEntries(keys.map((k) => [k, findIssue(db, k)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  /* Live path: AI draft for one issue, write it back, apply the server's
     re-scored result locally. Throws on failure (caller marks the row). */
  const polishLive = async (k) => {
    const issue = initial[k];
    const before = issue.score;
    const draft = await jiraAiPolish({
      issue,
      fields: { summary: true, description: true, successCriteria: true, value: true },
      extra: "",
      template: "",
    });
    const res = await jiraWritePolish(k, { fields: draft.proposal.fields, label: "ai-polished" });
    updateIssue(k, (i) => {
      i.before = before;
      i.fields = { ...(i.fields || {}), ...res.fields };
      if (res.fields.summary) i.summary = res.fields.summary;
      if (res.criteria) i.criteria = res.criteria;
      if (res.engine) i.engine = res.engine;
      i.score = res.score;
      i.marker = "ai-polished";
    });
    return { before, after: res.score };
  };

  const run = async () => {
    setPhase("running");
    let d = 0;
    let f = 0;
    for (let n = 0; n < keys.length; n++) {
      const k = keys[n];
      setStatuses((s) => ({ ...s, [k]: { cls: "r", text: "Polishing…" } }));
      try {
        if (live) {
          const { before, after } = await polishLive(k);
          d++;
          setStatuses((s) => ({ ...s, [k]: { cls: "d", text: `Synced ✓ ${before} → ${after}` } }));
        } else {
          await sleep(600);
          /* deterministic mock failure: every 4th issue fails schema validation */
          const fail = (n + 1) % 4 === 0;
          if (fail) {
            f++;
            d++;
            setStatuses((s) => ({ ...s, [k]: { cls: "f", text: "Failed — schema validation" } }));
          } else {
            const before = initial[k].score;
            updateIssue(k, (i) => {
              i.before = before;
              i.score = 5;
              i.marker = "ai-polished";
            });
            d++;
            setStatuses((s) => ({ ...s, [k]: { cls: "d", text: `Synced ✓ ${before} → 5` } }));
          }
        }
      } catch (err) {
        f++;
        d++;
        setStatuses((s) => ({ ...s, [k]: { cls: "f", text: `Failed — ${err.message}`.slice(0, 72) } }));
      }
      setProgress(Math.round((d / keys.length) * 100));
      setDone(d);
      setFailed(f);
    }
    setPhase("done");
    toast("Batch finished", `${d - f} polished · ${f} failed`, f ? "err" : "ok");
  };

  const retryFailed = async () => {
    if (live) {
      const todo = keys.filter((k) => statuses[k].cls === "f");
      let ok = 0;
      let still = 0;
      for (const k of todo) {
        setStatuses((s) => ({ ...s, [k]: { cls: "r", text: "Retrying…" } }));
        try {
          const { before, after } = await polishLive(k);
          ok++;
          setStatuses((s) => ({ ...s, [k]: { cls: "d", text: `Synced ✓ ${before} → ${after}` } }));
        } catch (err) {
          still++;
          setStatuses((s) => ({ ...s, [k]: { cls: "f", text: `Failed — ${err.message}`.slice(0, 72) } }));
        }
      }
      setFailed(still);
      toast(
        still ? "Retry finished with failures" : "Retry succeeded",
        `${ok} of ${todo.length} recovered`,
        still ? "err" : "ok"
      );
      if (!still) closeModal();
      return;
    }
    toast("Retrying failed items", "(mock) retry succeeded on second attempt", "ok");
    keys.forEach((k, n) => {
      if ((n + 1) % 4 === 0) {
        updateIssue(k, (i) => {
          i.before = i.score;
          i.score = 5;
          i.marker = "ai-polished";
        });
      }
    });
    closeModal();
  };

  return (
    <Sheet
      title="Batch Polish"
      sub={`${keys.length} issue${keys.length > 1 ? "s" : ""} · max 10 per run`}
      foot={
        <>
          <button className="btn" type="button" onClick={closeModal}>
            Close
          </button>
          {phase !== "done" ? (
            <button
              className="btn primary"
              id="bp-run"
              type="button"
              disabled={phase === "running"}
              onClick={run}
            >
              {phase === "running" ? "Running…" : "Run Batch Polish"}
            </button>
          ) : failed > 0 ? (
            <button className="btn primary" type="button" onClick={retryFailed}>
              Retry failed ({failed})
            </button>
          ) : (
            <button className="btn primary" type="button" onClick={closeModal}>
              Done ✓
            </button>
          )}
        </>
      }
    >
      <p className="hint">
        Each issue is refined with Standard Instructions, re-scored, then synced. Failures never block the rest
        of the queue. <i>(Real impl: server-side queue + rate limiting.)</i>
      </p>
      <div className="bar">
        <i style={{ width: progress + "%" }}></i>
      </div>
      <div className="muted" style={{ fontSize: 12.5 }}>
        {phase === "idle"
          ? "Waiting to start…"
          : `${done} of ${keys.length} processed${failed ? ` · ${failed} failed` : ""}`}
      </div>

      <div style={{ marginTop: 12 }}>
        {keys.map((k) => {
          const issue = initial[k];
          const st = statuses[k];
          return (
            <div className="batch-row" key={k}>
              <b>{k}</b>
              <span
                className="muted"
                style={{
                  fontSize: 12.5,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  maxWidth: "46%",
                }}
              >
                {issue.summary}
              </span>
              <span className="muted" style={{ fontSize: 12.5 }}>
                {issue.score}/5
              </span>
              <span className={"stt " + st.cls}>{st.text}</span>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}
