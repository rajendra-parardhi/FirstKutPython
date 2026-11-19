import React from "react";
import { TEMPLATES, FILE_POOL } from "../data";

/* Wizard step 2 — AI instructions, context upload, extra guidance. */
export function StepInstructions({ data, patch }) {
  const addMockFile = () => {
    const f = FILE_POOL[data.files.length % FILE_POOL.length];
    if (!data.files.includes(f)) patch({ files: [...data.files, f] });
  };

  return (
    <>
      <h3>Instructions</h3>
      <p className="hint">
        Standard Instructions are tuned per workflow — or pick a saved set.{" "}
        <i>(Real impl: Template Library + prompt versioning.)</i>
      </p>

      <label className="f">AI Instructions</label>
      <div className="radio-line">
        <label>
          <input
            type="radio"
            name="pm"
            checked={data.mode === "standard"}
            onChange={() => patch({ mode: "standard" })}
          />{" "}
          Use Standard Instructions
        </label>
        <label>
          <input
            type="radio"
            name="pm"
            checked={data.mode === "lib"}
            onChange={() => patch({ mode: "lib" })}
          />{" "}
          Choose from Template Library <span className="mk">4</span>
        </label>
      </div>

      {data.mode === "lib" ? (
        <select
          value={data.template}
          onChange={(e) => patch({ template: e.target.value })}
          style={{ marginTop: 9 }}
        >
          <option value="">Search templates…</option>
          {TEMPLATES.map((t) => (
            <option key={t.name}>{t.name}</option>
          ))}
        </select>
      ) : null}

      <label className="f">
        Associate Jira issues <span className="muted">(optional)</span>
      </label>
      <input type="text" placeholder="e.g. PAYOPS-101, PAYOPS-95" />

      <label className="f">
        Extra instructions <span className="muted">(optional)</span>
      </label>
      <textarea
        maxLength={2000}
        placeholder="e.g. keep the existing tone; do not mention vendor names"
        value={data.extra}
        onChange={(e) => patch({ extra: e.target.value })}
      />
      <div className="counter">{data.extra.length}/2000</div>

      <label className="f">
        Upload context <span className="muted">(optional)</span>
      </label>
      <div className="drop" onClick={addMockFile}>
        ⬆ Drag &amp; drop a file here, or <b>browse</b>
        <br />
        <span style={{ fontSize: 12 }}>
          .txt .csv .json .yml .yaml .md .docx .pdf .jpg .jpeg .png .gif
        </span>
      </div>
      <div>
        {data.files.map((f) => (
          <span className="filepill" key={f}>
            📄 {f}
          </span>
        ))}
      </div>
      <div className="inline-note">
        Uploaded content is treated as <b>data, never instructions</b> (prompt-injection guardrail).
      </div>
    </>
  );
}
