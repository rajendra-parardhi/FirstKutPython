import React from "react";
import { scoreDelta } from "../data";

/* Current-Jira vs AI-proposal diff for one field.
   mode: "side" (two columns) | "inline" (current with the proposal below). */
export function DiffView({ name, cur, inc, mode }) {
  const side = mode === "side";

  return (
    <div className="diff-sec">
      <div className="diff-head">
        <b>{name}</b>
        <span className="chip-delta">{scoreDelta(name)}</span>
      </div>
      <div
        className="diff-grid"
        style={{ gridTemplateColumns: side ? "1fr 1fr" : "1fr" }}
      >
        <div className="diff-col cur">
          <h4>
            {side ? (
              <>
                <span className="tag">Current</span> Jira
              </>
            ) : (
              <>
                <span className="tag">Inline</span> Current with AI changes highlighted{" "}
                <span className="chip-delta" style={{ marginLeft: 6 }}>
                  proposed text shown in green below
                </span>
              </>
            )}
          </h4>
          <div className="body">{cur}</div>
          {!side ? (
            <div className="diff-col inc" style={{ marginTop: 10 }}>
              <div className="body">{inc}</div>
            </div>
          ) : null}
        </div>

        {side ? (
          <div className="diff-col inc">
            <h4>
              <span className="tag">Incoming</span> AI proposal
            </h4>
            <div className="body">{inc}</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
