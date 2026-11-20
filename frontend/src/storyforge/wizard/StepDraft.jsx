import React from "react";

/* Wizard step 3 — the simulated LLM draft (proposal / epic / features / stories). */
export function StepDraft({ kind, issue, data, loadingText, toggleGen, expandGen, toast, live }) {
  /* ---------- still generating ---------- */
  const hasDraft =
    (kind === "polish" && data.proposal) ||
    (kind === "createEpic" && data.epic) ||
    (kind === "split" && data.features) ||
    (kind === "stories" && data.stories);

  if (!hasDraft) {
    return (
      <>
        <h3>Draft</h3>
        <div className="center-state">
          <div className="spin"></div>
          <b>{loadingText}</b>
          {live
            ? "Calling Gemini through the backend /jira/ai proxy — validating the JSON draft before rendering."
            : "Simulated LLM call — 1.4s (real impl validates JSON schema before rendering)."}
        </div>
      </>
    );
  }

  /* ---------- polish proposal ---------- */
  if (kind === "polish") {
    const p = data.proposal;
    return (
      <>
        <h3>Draft</h3>
        <p className="hint">
          AI Proposal — re-scored automatically. Continue to compare it with the current Jira fields.
        </p>
        <div
          className="score-top"
          style={{
            background: "var(--good-soft)",
            border: "1px solid var(--success-border)",
            borderRadius: 12,
            padding: "13px 15px",
          }}
        >
          <div className="metric" style={{ border: 0 }}>
            <b style={{ color: "var(--success-text)" }}>5/5</b>
            <span>Draft Health Score</span>
          </div>
          <div className="metric" style={{ border: 0 }}>
            <b style={{ color: "var(--success-text)" }}>✔ 0</b>
            <span>Issues found</span>
          </div>
          <div className="metric" style={{ border: 0 }}>
            <span className="pill good">Healthy</span>
            <span>vs {issue.score}/5 now</span>
          </div>
        </div>
        <label className="f">Proposed summary</label>
        <div className="card">
          <div className="pad" style={{ fontWeight: 650 }}>
            {p.fields.summary}
          </div>
        </div>
        <label className="f">Proposed success criteria (excerpt)</label>
        <div className="card">
          <div className="pad mono" style={{ whiteSpace: "pre-wrap" }}>
            {p.fields.successCriteria.split("\n").slice(0, 3).join("\n")}
          </div>
        </div>
        <div className="inline-note">Only the fields ticked in step 1 will be written on sync.</div>
      </>
    );
  }

  /* ---------- created epic ---------- */
  if (kind === "createEpic") {
    const e = data.epic;
    return (
      <>
        <h3>Draft</h3>
        <p className="hint">Generated Product Epic — continue to assign and publish.</p>
        <div className="gen">
          <span className="tg">Epic</span>
          <span className="ttl">
            {e.title}
            <span className="sub">
              <b>Value:</b> {e.value}
            </span>
          </span>
        </div>
        <label className="f">Description preview</label>
        <div className="card">
          <div className="pad" style={{ whiteSpace: "pre-wrap", fontSize: 13 }}>
            {e.description}
          </div>
        </div>
      </>
    );
  }

  /* ---------- generated features / stories ---------- */
  const list = kind === "split" ? data.features : data.stories;
  const tag = kind === "split" ? "Feature" : "Story";

  return (
    <>
      <h3>
        {kind === "split" ? "Generated Features" : "Generated Stories"} ({list.length})
      </h3>
      <p className="hint">
        Click a row to expand. Edit ✎ or remove 🗑 before publishing.{" "}
        <i>(Real impl: everything is editable, regenerate per item.)</i>
      </p>

      {list.map((it, ix) => {
        const open = !!data.expanded[ix];
        return (
          <div className="gen" key={ix}>
            <input
              type="checkbox"
              checked={data.sel.has(String(ix))}
              onChange={(e) => toggleGen(ix, e.target.checked)}
            />
            <span className="ttl" onClick={() => expandGen(ix)} style={{ cursor: "pointer" }}>
              <span className="tg" style={{ marginRight: 7 }}>
                {tag} {ix + 1}
              </span>
              {it.title}
              {kind === "stories" ? (
                <span className="muted"> · {it.points} pts</span>
              ) : null}
              {open ? (
                <span className="sub">
                  {kind === "split" ? (
                    <>
                      <b>Value:</b> {it.value}
                      {"\n\n"}
                      <b>Success criteria:</b>
                      {"\n"}
                      {it.successCriteria}
                    </>
                  ) : (
                    <>
                      {it.story}
                      {"\n\n"}
                      {it.ac}
                    </>
                  )}
                </span>
              ) : null}
            </span>
            <span className="tools">
              <button
                className="icon-btn"
                type="button"
                title="Edit (mock)"
                onClick={(e) => {
                  e.stopPropagation();
                  toast("Inline editor", "(mock) every generated field is editable");
                }}
              >
                ✎
              </button>
              <button
                className="icon-btn"
                type="button"
                title="Regenerate (mock)"
                onClick={(e) => {
                  e.stopPropagation();
                  toast(`Regenerating item ${ix + 1}…`, "(mock)");
                }}
              >
                ↻
              </button>
              <button
                className="icon-btn"
                type="button"
                title="Remove (mock)"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleGen(ix, false);
                }}
              >
                🗑
              </button>
            </span>
          </div>
        );
      })}

      <div className="inline-note">
        {data.sel.size} of {list.length} selected — selection carries to the publish step.
      </div>
    </>
  );
}
