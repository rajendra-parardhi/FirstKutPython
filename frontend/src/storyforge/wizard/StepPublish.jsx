import React, { useState } from "react";
import { ASSIGNEES, fieldsFromIssue } from "../data";
import { useSF } from "../SFCtx";
import { DiffView } from "./DiffView";

/* Wizard step 4 — assign & publish (diff review for polish, selection for decompose). */
export function StepPublish({ kind, issue, data, patch, toggleGen, selectAllGen }) {
  const { jira } = useSF();
  const [diffMode, setDiffMode] = useState("side");

  const assigneeRow = (
    <>
      <label className="f">Project</label>
      <input
        type="text"
        value={(jira && jira.projectKey) || "PAYOPS"}
        disabled
        title="Issues are created in the configured project (backend/.env JIRA_PROJECT_KEY)"
      />
      <div className="row2">
        <div>
          <label className="f">
            Assignee <span className="muted">(optional)</span>
          </label>
          <select value={data.assignee} onChange={(e) => patch({ assignee: e.target.value })}>
            <option value="">Leave unassigned</option>
            {ASSIGNEES.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="f">Marker label</label>
          <input type="text" value={data.label} disabled title="Read-only — applied to every created issue" />
        </div>
      </div>
    </>
  );

  /* ---------- polish: change review ---------- */
  if (kind === "polish") {
    const p = data.proposal;
    const f = issue.fields || fieldsFromIssue(issue);
    const rows = [
      ["Summary", "summary"],
      ["Description", "description"],
      ["Success Criteria", "successCriteria"],
      ["Value Statement", "value"],
    ].filter((r) => data.fields[r[1]]);

    return (
      <>
        <h3>Assign &amp; Publish · Change Review</h3>
        <div className="diff-head">
          <b>{issue.key}</b>
          <div className="seg">
            <button
              type="button"
              className={diffMode === "side" ? "on" : ""}
              onClick={() => setDiffMode("side")}
            >
              Side-by-side
            </button>
            <button
              type="button"
              className={diffMode === "inline" ? "on" : ""}
              onClick={() => setDiffMode("inline")}
            >
              Inline
            </button>
          </div>
          <span className="chip-delta" style={{ marginLeft: 0 }}>
            {issue.score}/5 → 5/5
          </span>
        </div>

        {rows.map((r) => (
          <DiffView
            key={r[1]}
            name={r[0]}
            cur={f[r[1]] || "Not Found"}
            inc={p.fields[r[1]]}
            mode={diffMode}
          />
        ))}

        {assigneeRow}

        <div className="inline-note">
          <b>Approve &amp; Sync</b> writes only the ticked fields (PUT /issue/{issue.key}), adds{" "}
          <span className="mk">{data.label}</span> label, then re-scores.
        </div>
      </>
    );
  }

  /* ---------- create epic ---------- */
  if (kind === "createEpic") {
    const e = data.epic;
    return (
      <>
        <h3>Assign &amp; Publish</h3>
        <p className="hint">1 epic generated — confirm destination fields.</p>
        <div className="gen">
          <input type="checkbox" defaultChecked readOnly />
          <span className="tg">Epic</span>
          <span className="ttl">{e.title}</span>
        </div>
        {assigneeRow}
        <div className="inline-note">
          <b>Create in Jira</b> → POST /rest/api/3/issue (project {(jira && jira.projectKey) || "PAYOPS"}, issuetype Epic).
        </div>
      </>
    );
  }

  /* ---------- split / stories ---------- */
  const list = kind === "split" ? data.features : data.stories;
  const tag = kind === "split" ? "Feature" : "Story";
  const parentLink =
    kind === "split" || kind === "stories" ? ` · parent linked to ${issue.key}` : "";

  return (
    <>
      <h3>Assign &amp; Publish</h3>
      <p className="hint">
        {data.sel.size} of {list.length} {kind === "split" ? "features" : "stories"} selected — unselect any you
        do not want created.
      </p>

      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
        <label style={{ fontSize: 12.5, fontWeight: 700 }}>
          <input
            type="checkbox"
            checked={data.sel.size === list.length}
            onChange={(e) => selectAllGen(e.target.checked, list)}
          />{" "}
          Select all ({data.sel.size}/{list.length})
        </label>
      </div>

      {list.map((it, ix) => (
        <div className="gen" key={ix}>
          <input
            type="checkbox"
            checked={data.sel.has(String(ix))}
            onChange={(e) => toggleGen(ix, e.target.checked)}
          />
          <span className="tg">
            {tag} {ix + 1}
          </span>
          <span className="ttl">
            {it.title}
            {kind === "stories" ? <span className="muted"> · {it.points} pts</span> : null}
          </span>
        </div>
      ))}

      {assigneeRow}

      <div className="inline-note">
        <b>Create in Jira</b> → POST /rest/api/3/issue × {data.sel.size}
        {parentLink} · marker label applied.
      </div>
    </>
  );
}
