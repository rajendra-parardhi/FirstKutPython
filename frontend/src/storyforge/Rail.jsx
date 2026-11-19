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
          {m.label}
          <span className="badge">{db[m.id].length}</span>
        </div>
      ))}

      <div className="grp">New from design</div>
      <div
        className={"rail-item" + (moduleName === "figma" ? " on" : "")}
        onClick={() => go("figma")}
      >
        <span className="ico">⬚</span>
        Design Import
      </div>

      <div className="grp">Library</div>
      <div className="rail-item" onClick={() => openModal({ type: "templates" })}>
        <span className="ico">⌘</span>
        Template Library
      </div>
      <div className="rail-item" onClick={() => openModal({ type: "connections" })}>
        <span className="ico">⚙</span>
        Connections
        <span className="badge">2</span>
      </div>
    </nav>
  );
}
