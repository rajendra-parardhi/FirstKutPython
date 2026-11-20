import React from "react";
import { useSF } from "./SFCtx";
import { scoreClass } from "./data";

/* Health-score pill with the little ring — opens the scorecard modal. */
export function ScoreChip({ issue }) {
  const { openModal } = useSF();

  return (
    <>
      <span
        className={"score " + scoreClass(issue.score)}
        onClick={() => openModal({ type: "scorecard", key: issue.key })}
        title="Open scorecard"
      >
        <svg className="ring" viewBox="0 0 36 36">
          <circle cx="18" cy="18" r="15" fill="none" stroke="var(--neutral-border)" strokeWidth="5" />
          <circle
            cx="18"
            cy="18"
            r="15"
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={`${(issue.score / 5) * 94} 94`}
          />
        </svg>
        {issue.score}/5
      </span>
      {issue.before && issue.before !== issue.score ? (
        <span className="delta">
          {issue.before} → {issue.score}
        </span>
      ) : null}
    </>
  );
}
