import React from "react";
import { useSF } from "./SFCtx";

/* Shared modal chrome (title bar + body + optional footer) used by every
   sheet-style dialog — the prototype built this markup inline in openSheet(). */
export function Sheet({ title, sub, narrow = true, foot, children }) {
  const { closeModal } = useSF();

  return (
    <div className={"sheet" + (narrow ? " narrow" : "")}>
      <div className="sheet-head">
        <h2>{title}</h2>
        {sub ? <span className="k">· {sub}</span> : null}
        <div className="right">
          <button className="icon-btn" type="button" onClick={closeModal} aria-label="Close">
            ✕
          </button>
        </div>
      </div>
      <div className="body-pad" style={{ padding: "18px 20px" }}>
        {children}
      </div>
      {foot ? <div className="wiz-foot">{foot}</div> : null}
    </div>
  );
}
