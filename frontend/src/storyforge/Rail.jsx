import React from "react";
import { useSF } from "./SFCtx";
import { MODULES } from "./data";

export function Rail() {
  const { db, moduleName, go, openModal } = useSF();

  return (
    <nav id="rail">
      <div className="grp">Jira Finder</div>
      {MODULES.slice(0, 3).map((m) => (
        <div
          key={m.id}
          className={"rail-item" + (moduleName === m.id ? " on" : "")}
          onClick={() => go(m.id)}
        >
          <span className="ico">{m.ico}</span>
          <span className="lbl">{m.label}</span>
          <span className="badge">{db[m.id].length}</span>
        </div>
      ))}

      <div className="grp">New from scratch</div>
      <div
        className={"rail-item" + (moduleName === "intent" ? " on" : "")}
        onClick={() => go("intent")}
        title="Requirements Assistant"
      >
        <span className="ico">✦</span>
        <span className="lbl">Requirements Assistant</span>
      </div>

      <div className="grp">New from design</div>
      <div
        className={"rail-item" + (moduleName === "figma" ? " on" : "")}
        onClick={() => go("figma")}
        title="Design Import"
      >
        <span className="ico">⬚</span>
        <span className="lbl">Design Import</span>
      </div>

      <div className="grp">Library</div>
      <div className="rail-item" onClick={() => openModal({ type: "templates" })} title="Template Library">
        <span className="ico">⌘</span>
        <span className="lbl">Template Library</span>
      </div>
      <div className="rail-item" onClick={() => openModal({ type: "connections" })} title="Connections">
        <span className="ico">⚙</span>
        <span className="lbl">Connections</span>
        <span className="badge">2</span>
      </div>
    </nav>
  );
}
