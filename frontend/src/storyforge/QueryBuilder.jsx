import React, { useMemo, useState } from "react";
import { useSF } from "./SFCtx";
import { Sheet } from "./Sheet";
import { STATUSES, ASSIGNEES } from "./data";

/* Query Builder — build a JQL query without writing JQL; preview updates live.
   (Real impl: GET /rest/api/3/search/jql) */
export function QueryBuilder() {
  const { moduleName, setFilters, setJql, closeModal, toast, jira, db } = useSF();

  const tName = moduleName === "epics" ? "Epic" : moduleName === "features" ? "Feature" : "Story";

  /* Mock STATUSES plus whatever the live project actually reports, so live
     workflows can filter on their real statuses (To Do, Done, ...). */
  const statusOptions = useMemo(() => {
    const seen = new Set(STATUSES);
    (db[moduleName] || []).forEach((i) => i.status && seen.add(i.status));
    return [...seen];
  }, [db, moduleName]);

  const [status, setStatus] = useState("");
  const [assignee, setAssignee] = useState("");
  const [labels, setLabels] = useState("");
  const [updated, setUpdated] = useState("None");
  const [board, setBoard] = useState("");

  const jql = useMemo(() => {
    const project = (jira && jira.projectKey) || "PAYOPS";
    let q = `project = ${project} AND issuetype = "${tName}"`;
    if (status) q += ` AND status = "${status}"`;
    if (assignee) q += ` AND assignee = ${assignee === "Unassigned" ? "EMPTY" : `"${assignee}"`}`;
    const lb = labels.trim();
    if (lb) q += ` AND labels = "${lb}"`;
    if (updated && updated !== "None") q += ` AND updated >= "-7d"`;
    return q + " ORDER BY updated DESC";
  }, [jira, tName, status, assignee, labels, updated]);

  const apply = () => {
    setFilters({ status, assignee });
    setJql(jql);
    closeModal();
    toast("Query applied", jql, "ok");
  };

  const reset = () => {
    setStatus("");
    setAssignee("");
    setLabels("");
    setUpdated("None");
    setBoard("");
  };

  return (
    <Sheet
      title="Query Builder"
      sub={`find ${tName}s to fetch`}
      foot={
        <>
          <button className="btn" type="button" onClick={closeModal}>
            Cancel
          </button>
          <button className="btn" type="button" onClick={reset}>
            Default
          </button>
          <button className="btn primary" type="button" onClick={apply}>
            Apply
          </button>
        </>
      }
    >
      <p className="hint">
        Build a JQL query without writing JQL — preview updates live. <i>(Real impl: GET /rest/api/3/search/jql)</i>
      </p>

      <div className="row2">
        <div>
          <label className="f">Issue Type</label>
          <input type="text" value={tName} disabled title="Follows the finder you opened it from" />
        </div>
        <div>
          <label className="f">Status</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Any status</option>
            {statusOptions.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="row2">
        <div>
          <label className="f">Assignee</label>
          <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="">Anyone</option>
            {ASSIGNEES.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="f">Updated date</label>
          <select value={updated} onChange={(e) => setUpdated(e.target.value)}>
            <option>None</option>
            <option>Last 7 days</option>
            <option>Last 30 days</option>
          </select>
        </div>
      </div>

      <div className="row2">
        <div>
          <label className="f">Labels</label>
          <input
            type="text"
            placeholder="e.g. ai-polished"
            value={labels}
            onChange={(e) => setLabels(e.target.value)}
          />
        </div>
        <div>
          <label className="f">
            Board <span className="muted">(optional)</span>
          </label>
          <select value={board} onChange={(e) => setBoard(e.target.value)}>
            <option value="">Not included in JQL</option>
            <option>PAYOPS Scrum</option>
            <option>PAYOPS Kanban</option>
          </select>
        </div>
      </div>

      <label className="f">JQL preview</label>
      <div className="formula">{jql}</div>
    </Sheet>
  );
}
