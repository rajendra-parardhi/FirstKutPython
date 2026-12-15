import React from "react";
import { statusClass } from "../data";
import { ScoreChip } from "../ScoreChip";

const FIELD_NAMES = [
  { id: "summary", name: "Summary" },
  { id: "description", name: "Description" },
  { id: "successCriteria", name: "Success Criteria" },
  { id: "value", name: "Value Statement" },
];

/* Wizard step 1 — pick what the AI should touch / describe the requirement. */
export function StepDetails({ kind, issue, data, patch }) {
  if (kind === "polish") {
    return (
      <>
        <h3>Details</h3>
        <p className="hint">
          Review the current Jira fields, then choose what the AI should improve.{" "}
          <i>(Real impl: GET /rest/api/3/issue/{issue.key})</i>
        </p>
        <div className="card">
          <div className="pad">
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <span className={"st " + statusClass(issue.status)}>{issue.status}</span>
              <b>{issue.key}</b>
              <ScoreChip issue={issue} />
            </div>
            <div style={{ marginTop: 9, fontWeight: 650 }}>{issue.summary}</div>
            <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
              {issue.type} · {issue.assignee} · updated {issue.updated}
            </div>
          </div>
        </div>
        <label className="f">Fields to Improve</label>
        <div className="checks">
          {FIELD_NAMES.map((f) => (
            <label key={f.id}>
              <input
                type="checkbox"
                checked={!!data.fields[f.id]}
                onChange={(e) => patch({ fields: { ...data.fields, [f.id]: e.target.checked } })}
              />
              {f.name}
            </label>
          ))}
        </div>
        <div className="inline-note">
          Value Statement is not a Jira field for Epics — the real impl hides it unless the project has a custom
          field mapped.
        </div>
      </>
    );
  }

  if (kind === "createEpic") {
    return (
      <>
        <h3>Details</h3>
        <p className="hint">
          Describe the requirement in plain language — the AI drafts a full Product Epic.
        </p>
        <label className="f">Issue type</label>
        <input type="text" value="Epic" disabled title="This wizard always creates an Epic" />
        <label className="f">Your description / requirement *</label>
        <textarea
          placeholder="e.g. Create an epic for Payments Ops covering refund orchestration, chargeback rules and wallet sync"
          value={data.requirement}
          onChange={(e) => patch({ requirement: e.target.value })}
        />
        <div className="counter">{data.requirement.length} chars (min 5)</div>
      </>
    );
  }

  if (kind === "split") {
    return (
      <>
        <h3>Details</h3>
        <p className="hint">Decompose an Epic into independently releasable Features.</p>
        <div className="card">
          <div className="pad">
            <b>{issue.key}</b>
            <div style={{ marginTop: 6 }}>{issue.summary}</div>
            <div className="muted" style={{ fontSize: 12.5, marginTop: 5 }}>
              Health Score {issue.score}/5
            </div>
          </div>
        </div>
        <label className="f">Additional description / instructions</label>
        <input
          type="text"
          value={data.extra}
          onChange={(e) => patch({ extra: e.target.value })}
          placeholder="e.g. analysis and generate features"
        />
      </>
    );
  }

  /* stories */
  return (
    <>
      <h3>Details</h3>
      <p className="hint">Break a Feature into sprint-ready Stories with Gherkin acceptance criteria.</p>
      <div className="card">
        <div className="pad">
          <b>{issue.key}</b>
          <div style={{ marginTop: 6 }}>{issue.summary}</div>
        </div>
      </div>
      <label className="f">Additional description / instructions</label>
      <input
        type="text"
        value={data.extra}
        onChange={(e) => patch({ extra: e.target.value })}
        placeholder="e.g. keep stories under 5 points"
      />
    </>
  );
}
