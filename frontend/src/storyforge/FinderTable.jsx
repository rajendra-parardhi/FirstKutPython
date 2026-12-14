import React from "react";
import { useSF } from "./SFCtx";
import { MODULES, rowsFor, statusClass } from "./data";
import { ScoreChip } from "./ScoreChip";

/* [FEATURE 1] Jira Finder: query results table + toolbar + row actions. */
export function FinderTable() {
  const { db, moduleName, sel, setSel, filters, jql, clearJql, openModal, toast, menuKey, setMenuKey, live, jira } = useSF();

  const meta = MODULES.find((m) => m.id === moduleName);
  const list = rowsFor(db, moduleName, filters);
  const n = sel.size;
  const allSelected = list.length > 0 && list.every((i) => sel.has(i.key));

  const toggleSel = (key, on) => {
    const s = new Set(sel);
    if (on) s.add(key);
    else s.delete(key);
    setSel(s);
  };

  const toggleAll = (on) => {
    const s = new Set(sel);
    list.forEach((i) => (on ? s.add(i.key) : s.delete(i.key)));
    setSel(s);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{meta.label} · Jira Finder</h1>
          <p>
            Find backlog items with a query, check their <b>Backlog Health Score</b>, then Polish or decompose
            them.
          </p>
        </div>
        <div className="actions">
          <button className="btn" type="button" onClick={() => openModal({ type: "query" })}>
            ⌘ Query Builder
          </button>
          {moduleName === "epics" ? (
            <button
              className="btn primary"
              type="button"
              onClick={() => openModal({ type: "wizard", kind: "createEpic", key: null })}
            >
              ＋ Create Epic
            </button>
          ) : (
            <span
              className="btn"
              style={{ cursor: "default" }}
              title="Features & Stories are created by decomposition in v1"
            >
              ＋ Create — via decomposition
            </span>
          )}
        </div>
      </div>

      {jql ? (
        <div className="jql">
          <span className="q">{jql}</span>
          <button className="x" type="button" onClick={clearJql} title="Clear filter">
            ✕ clear
          </button>
        </div>
      ) : null}

      <div className="card">
        <div className="toolbar">
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600, fontSize: 13 }}>
            <input type="checkbox" checked={allSelected} onChange={(e) => toggleAll(e.target.checked)} />{" "}
            Select all
          </label>
          <button
            className="btn sm"
            type="button"
            disabled={n === 0}
            onClick={() => openModal({ type: "batch", keys: Array.from(sel).slice(0, 10) })}
          >
            ✨ Batch Polish ({Math.min(n, 10)}/10)
          </button>
          {n > 10 ? (
            <span className="muted" style={{ fontSize: 12.5 }}>
              max 10 per run
            </span>
          ) : null}
          <div className="right">
            <span className="muted" style={{ fontSize: 12.5 }}>
              {list.length} of {db[moduleName].length} issues · project <b>{(jira && jira.projectKey) || "PAYOPS"}</b>
            </span>
          </div>
        </div>

        {list.length ? (
          <div className="tbl-scroll">
          <table className="grid">
            <thead>
              <tr>
                <th></th>
                <th>Key</th>
                <th>Summary</th>
                <th>Status</th>
                <th>Assignee</th>
                <th>Updated</th>
                <th>Health Score</th>
                <th>Marker</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.map((i) => (
                <tr key={i.key} className={sel.has(i.key) ? "sel" : ""}>
                  <td style={{ width: 34 }}>
                    <input
                      type="checkbox"
                      checked={sel.has(i.key)}
                      onChange={(e) => toggleSel(i.key, e.target.checked)}
                    />
                  </td>
                  <td style={{ width: 118 }}>
                    <a
                      href="#"
                      className="key"
                      onClick={(e) => {
                        e.preventDefault();
                        openModal({ type: "scorecard", key: i.key });
                      }}
                    >
                      {i.key}
                    </a>
                  </td>
                  <td className="sum" title={i.summary}>
                    {i.summary}
                  </td>
                  <td style={{ width: 130 }}>
                    <span className={"st " + statusClass(i.status)}>{i.status}</span>
                  </td>
                  <td style={{ width: 150 }}>{i.assignee}</td>
                  <td style={{ width: 140 }} className="muted">
                    {i.updated}
                  </td>
                  <td style={{ width: 140 }}>
                    <ScoreChip issue={i} />
                  </td>
                  <td style={{ width: 96 }}>
                    {i.marker ? <span className="mk">{i.marker}</span> : <span className="muted">—</span>}
                  </td>
                  <td className="row-act" style={{ width: 52 }}>
                    <button
                      className="icon-btn"
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuKey(menuKey === i.key ? null : i.key);
                      }}
                    >
                      ⋮
                    </button>
                    <div className={"menu" + (menuKey === i.key ? " show" : "")}>
                      <div className="head">{i.key}</div>
                      <button type="button" onClick={() => openModal({ type: "scorecard", key: i.key })}>
                        🎯 Open scorecard
                      </button>
                      <button type="button" onClick={() => openModal({ type: "wizard", kind: "polish", key: i.key })}>
                        ✨ Polish with AI
                      </button>
                      {i.type === "Epic" ? (
                        <button
                          type="button"
                          onClick={() => openModal({ type: "wizard", kind: "split", key: i.key })}
                        >
                          SplitOptions ➜ Features
                        </button>
                      ) : null}
                      {i.type === "Feature" ? (
                        <button
                          type="button"
                          onClick={() => openModal({ type: "wizard", kind: "stories", key: i.key })}
                        >
                          ✦ Break down ➜ Stories
                        </button>
                      ) : null}
                      <div className="sep"></div>
                      <button
                        type="button"
                        onClick={() => {
                          if (live && jira && jira.baseUrl) {
                            window.open(`${jira.baseUrl}/browse/${i.key}`, "_blank", "noopener");
                          } else {
                            toast(`Opening ${i.key} in Jira…`, "(mock — real impl opens atlassian.net)");
                          }
                        }}
                      >
                        ↗ View in Jira
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        ) : (
          <div className="center-state">
            <b>No issues match this query</b>
            Adjust the Query Builder filters or clear the JQL chip.
          </div>
        )}
      </div>
    </>
  );
}
