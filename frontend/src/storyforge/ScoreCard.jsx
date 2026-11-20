import React, { useState } from "react";
import { useSF } from "./SFCtx";
import { Sheet } from "./Sheet";
import { FEEDBACK, RUBRIC, findIssue } from "./data";

/* [FEATURE 2] Backlog Health Score modal + rubric popover. */
export function ScoreCard({ issueKey }) {
  const { db, openModal, closeModal } = useSF();
  const [showRubric, setShowRubric] = useState(false);

  const issue = findIssue(db, issueKey);
  if (!issue) return null;

  /* Live Jira rows carry the server's scorecard breakdown ([label, pts, max]);
     mock rows fall back to the prototype's heuristic derivation. */
  const parts =
    issue.criteria && issue.criteria.length
      ? issue.criteria.map((r) => [r[0], r[1], r[2]])
      : issue.type === "Feature"
        ? [
            ["Summary", 0, 1],
            ["Description", 2, 3],
            ["Success Criteria", 1, 3],
            ["Value Statement", 1, 1],
          ]
        : [
            ["Summary", issue.score >= 4 ? 1 : 0, 1],
            ["Description", issue.score >= 4 ? 3 : issue.score >= 2 ? 2 : 1, 3],
            [
              issue.type === "Epic" ? "Success Criteria" : "Acceptance Criteria",
              issue.score >= 4 ? 3 : issue.score >= 2 ? 1 : 1,
              3,
            ],
          ];

  const status =
    issue.score <= 2 ? ["Needs Attention", "bad"] : issue.score === 3 ? ["Average", "warn"] : ["Healthy", "good"];
  const issuesFound = parts.reduce((a, p) => a + (p[1] < p[2] ? 1 : 0), 0);
  const circ = 2 * Math.PI * 42;
  const gaugeColor = issue.score <= 2 ? "var(--danger)" : issue.score === 3 ? "var(--warning-text)" : "var(--success)";

  return (
    <Sheet
      title={issue.key}
      sub="Backlog Health Score"
      narrow={false}
      foot={
        <>
          <button className="btn" type="button" onClick={closeModal}>
            Close
          </button>
          <button
            className="btn primary"
            type="button"
            onClick={() => openModal({ type: "wizard", kind: "polish", key: issue.key })}
          >
            ✨ Polish this {issue.type}
          </button>
        </>
      }
    >
      <div className="score-top">
        <div className="gauge">
          <svg width="96" height="96">
            <circle cx="48" cy="48" r="42" fill="none" stroke="var(--neutral-soft)" strokeWidth="10" />
            <circle
              cx="48"
              cy="48"
              r="42"
              fill="none"
              stroke={gaugeColor}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${(circ * issue.score) / 5} ${circ}`}
            />
          </svg>
          <span className="val">{issue.score}</span>
        </div>
        <div className="metric">
          <b>
            {issue.score}/5
          </b>
          <span>Health Score</span>
        </div>
        <div className="metric">
          <b>{issuesFound ? "⚠ " + issuesFound : "✔ 0"}</b>
          <span>Issues found</span>
        </div>
        <div className="metric">
          <span className={"pill " + status[1]}>{status[0]}</span>
          <span>Status</span>
        </div>
        <div style={{ marginLeft: "auto", textAlign: "right" }}>
          {issue.before ? (
            <>
              <span className="mk">
                {issue.before} → {issue.score} after polish
              </span>
              <br />
            </>
          ) : null}
          {issue.marker ? (
            <span className="mk" style={{ marginTop: 6 }}>
              {issue.marker}
            </span>
          ) : null}
        </div>
      </div>

      <div className="muted" style={{ fontSize: 12.5, marginTop: 10 }}>
        {issue.type} · {issue.status} · {issue.assignee}
      </div>

      {parts.map((p) => {
        const cls = p[1] === 0 ? "no" : p[1] < p[2] ? "mid" : "ok";
        const key = p[0].replace("Acceptance Criteria", "Success Criteria");
        const txt = (cls === "ok" ? FEEDBACK.good : FEEDBACK.bad)[key] || FEEDBACK.good.Description;
        return (
          <div className={"fb " + cls} key={p[0]}>
            <span className="pt" style={{ float: "right", fontWeight: 800 }}>
              {p[1]} / {p[2]}
            </span>
            <b>{p[0]} feedback</b>
            <p>{txt}</p>
          </div>
        );
      })}

      <button
        className="link-btn"
        style={{ marginTop: 12 }}
        type="button"
        onClick={() => setShowRubric((v) => !v)}
      >
        ⓘ How scoring works
      </button>

      {showRubric ? (
        <div className="rubric">
          <b>{issue.type} Scorecard</b>
          <table>
            <thead>
              <tr>
                <th>Criterion</th>
                <th>Scoring guidelines</th>
                <th>Max</th>
              </tr>
            </thead>
            <tbody>
              {RUBRIC.map((r) => (
                <tr key={r[0]}>
                  <td>{r[0]}</td>
                  <td>{r[1]}</td>
                  <td>{r[2]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="formula">score = floor( (sum of criterion points / max points) × 5 )</div>
          <div className="inline-note">
            Evaluated by the LLM on every fetch and re-evaluated after each polish so the table can show{" "}
            <b>before → after</b>.
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}
