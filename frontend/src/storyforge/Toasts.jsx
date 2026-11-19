import React from "react";

export function Toasts({ toasts }) {
  return (
    <div id="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={"toast " + (t.kind || "")}>
          <span>{t.kind === "ok" ? "✅" : t.kind === "err" ? "⛔" : "ℹ️"}</span>
          <span>
            <b>{t.title}</b>
            {t.sub}
          </span>
        </div>
      ))}
    </div>
  );
}
