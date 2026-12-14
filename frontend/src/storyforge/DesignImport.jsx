import React, { useState } from "react";
import { useSF } from "./SFCtx";
import { SCREENS, F_STEPS } from "./data";
import { MOCK_AI } from "./mockAi";
import { sleep } from "./utils";
import { jiraCreateIssue } from "./api";
import { ScreenSvg } from "./ScreenSvg";

/* [FEATURE 6] DESIGN IMPORT — Figma → Jira Stories (5-step in-page flow). */
export function DesignImport() {
  const { db, prependIssues, toast, go, live, refreshJira, jira } = useSF();

  const [flow, setFlow] = useState({
    step: 1,
    connected: false,
    sel: new Set(),
    specs: null,
    stories: null,
    publishedKeys: null,
  });
  const [connecting, setConnecting] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const patch = (p) => setFlow((f) => ({ ...f, ...p }));

  const toggle = (id) => {
    const s = new Set(flow.sel);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    patch({ sel: s });
  };

  const connect = async () => {
    setConnecting(true);
    await sleep(900);
    setConnecting(false);
    patch({ connected: true, step: 2 });
    toast("Figma connected", "6 frames found in SF-PAYOPS-Demo", "ok");
  };

  const analyze = async () => {
    const picked = SCREENS.filter((s) => flow.sel.has(s.id));
    patch({ step: 3, specs: null });
    const specs = await MOCK_AI.analyzeScreens(picked);
    patch({ specs });
    toast("Analysis complete", `${picked.length} ScreenSpecs ready for review`, "ok");
  };

  const compose = () => {
    patch({ stories: MOCK_AI.composeStories(flow.specs), step: 4 });
  };

  const publish = async () => {
    setPublishing(true);
    try {
      if (live) {
        /* Real Jira: one POST /jira/issue per story (Figma deep link embedded
           in the description), then re-sync the finder from the server. */
        const publishedKeys = [];
        for (const s of flow.stories) {
          const res = await jiraCreateIssue({
            issuetype: "story",
            summary: s.story,
            description:
              `Screen: ${s.screenId}\n` +
              `Source: figma.com/file/SF-PAYOPS-Demo?node-id=${s.screenId}`,
            successCriteria: s.ac,
            labels: ["ai-draft"],
            assignee: "",
          });
          publishedKeys.push(res.key);
        }
        await refreshJira();
        setPublishing(false);
        patch({ step: 5, publishedKeys });
        toast(
          `${publishedKeys.length} Stories created in Jira`,
          "Figma deep links embedded · label 'ai-draft'",
          "ok"
        );
        return;
      }
      await sleep(1100);
      const base = db.stories.reduce((a, i) => Math.max(a, parseInt(i.key.split("-")[1], 10) || 0), 320);
      const publishedKeys = flow.stories.map((_, ix) => "PAYOPS-" + (base + 1 + ix));
      const items = flow.stories.map((s, ix) => ({
        key: publishedKeys[ix],
        type: "Story",
        status: "Backlog",
        assignee: "Unassigned",
        updated: "2026-11-06 09:30",
        score: 5,
        before: null,
        marker: "ai-draft",
        summary: s.story,
        fields: { summary: s.story, description: "Screen: " + s.screenId, successCriteria: s.ac, value: "" },
      }));
      prependIssues("stories", items);
      setPublishing(false);
      patch({ step: 5, publishedKeys });
      toast(
        `${flow.stories.length} Stories created in Jira`,
        "thumbnails attached · Figma links embedded",
        "ok"
      );
    } catch (err) {
      setPublishing(false);
      toast("Publish to Jira failed", err.message, "err");
      if (live) refreshJira();
    }
  };

  const reset = () =>
    setFlow({ step: 1, connected: false, sel: new Set(), specs: null, stories: null, publishedKeys: null });

  /* ---------- step chrome ---------- */
  const stepsBar = (
    <div className="fstep">
      {F_STEPS.map((s, ix) => (
        <div
          key={s}
          className={
            "s" + (flow.step === ix + 1 ? " on" : flow.step > ix + 1 ? " done" : "")
          }
        >
          <span className="n">{flow.step > ix + 1 ? "✓" : ix + 1}</span>
          {s}
        </div>
      ))}
    </div>
  );

  let body = null;

  if (flow.step === 1) {
    body = (
      <div className="card">
        <div className="pad">
          <h3 style={{ margin: "0 0 4px" }}>Connect Figma</h3>
          <p className="hint">
            Paste a file link and token — or use the demo file already shared with the tool.
          </p>
          <label className="f">Figma file URL</label>
          <input
            type="text"
            defaultValue="https://figma.com/file/SF-PAYOPS-Demo/Payments-Ops?node-id=0-1"
          />
          <label className="f">Personal access token</label>
          <input type="password" defaultValue="••••••••••••••••" />
          <div className="inline-note">
            Real impl: <span className="mono">GET /v1/files/:key</span> to validate, then{" "}
            <span className="mono">/v1/images/:key</span> to render frames.
          </div>
          <div style={{ marginTop: 14 }}>
            <button className="btn primary" type="button" disabled={connecting} onClick={connect}>
              {connecting ? (
                <>
                  <span className="spin sm" /> Connecting…
                </>
              ) : (
                "Connect"
              )}
            </button>
          </div>
        </div>
      </div>
    );
  } else if (flow.step === 2) {
    body = (
      <>
        <div className="page-head">
          <div>
            <h1 style={{ fontSize: 16 }}>Select screens to import</h1>
            <p>Pick the frames that should become Jira Stories. Multi-select.</p>
          </div>
          <div className="actions">
            <span className="chip" style={{ background: "var(--accent-soft)", color: "var(--accent-strong)" }}>
              {flow.sel.size} selected
            </span>
            <button
              className="btn primary"
              type="button"
              disabled={flow.sel.size === 0}
              onClick={analyze}
            >
              ✨ Analyze {flow.sel.size} screens
            </button>
          </div>
        </div>
        <div className="screens">
          {SCREENS.map((s) => (
            <div
              key={s.id}
              className={"screen" + (flow.sel.has(s.id) ? " on" : "")}
              onClick={() => toggle(s.id)}
            >
              <span className="tick">✓</span>
              <div className="thumb">
                <ScreenSvg id={s.id} w={250} />
              </div>
              <div className="cap">{s.name}</div>
            </div>
          ))}
        </div>
      </>
    );
  } else if (flow.step === 3) {
    body = flow.specs ? (
      <>
        <div className="page-head">
          <div>
            <h1 style={{ fontSize: 16 }}>Screen analysis ({flow.specs.length})</h1>
            <p>
              Extracted by the Screen Analyst (vision model) — review before composing stories.
            </p>
          </div>
          <div className="actions">
            <button className="btn primary" type="button" onClick={compose}>
              Compose {flow.specs.length} Stories ➜
            </button>
          </div>
        </div>
        {flow.specs.map((sp) => (
          <div className="spec" key={sp.id}>
            <h4>{sp.title}</h4>
            <div className="muted" style={{ fontSize: 12.5 }}>
              {sp.id}
            </div>
            <div className="kv">
              <b>Elements:</b> {sp.elements.join(" · ")}
            </div>
            <div className="kv">
              <b>Validations:</b> {sp.validations.join(" · ")}
            </div>
            <div className="kv">
              <b>States:</b> {sp.states.join(" · ")}
            </div>
          </div>
        ))}
      </>
    ) : (
      <div className="center-state">
        <div className="spin"></div>
        <b>Analyzing {flow.sel.size} screens…</b>
        Simulated vision call — collecting frame renders + node text.
      </div>
    );
  } else if (flow.step === 4) {
    body = (
      <>
        <div className="page-head">
          <div>
            <h1 style={{ fontSize: 16 }}>Compose stories ({flow.stories.length})</h1>
            <p>Edit anything before publishing. Each story keeps its Figma deep link.</p>
          </div>
          <div className="actions">
            <button className="btn primary" type="button" disabled={publishing} onClick={publish}>
              {publishing ? (
                <>
                  <span className="spin sm" /> Creating in Jira…
                </>
              ) : (
                <>
                  Publish {flow.stories.length} Stories ➜
                </>
              )}
            </button>
          </div>
        </div>
        {flow.stories.map((s, ix) => (
          <div className="story-card" key={ix}>
            <div className="sh">
              <div className="thumbsm">
                <ScreenSvg id={s.screenId} w={74} />
              </div>
              <span
                className="tg"
                style={{
                  border: "1px solid var(--success-border)",
                  background: "var(--surface)",
                  color: "var(--success-text)",
                  borderRadius: "20px",
                  fontSize: "11.5px",
                  fontWeight: "700",
                  padding: "1px 9px",
                }}
              >
                Story {ix + 1}
              </span>
              <b style={{ flex: 1 }}>{s.title}</b>
              <select style={{ width: 70 }}>
                <option>{s.points} pts</option>
                <option>1</option>
                <option>2</option>
                <option>3</option>
                <option>5</option>
              </select>
              <button
                className="icon-btn"
                type="button"
                onClick={() => toast("Inline editor", "(mock)")}
              >
                ✎
              </button>
            </div>
            <div className="sb">
              <div style={{ fontWeight: 650 }}>{s.story}</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                ⬚ Source:{" "}
                <span className="mono">figma.com/file/SF-PAYOPS-Demo?node-id={s.screenId}</span>
              </div>
              <pre>{s.ac}</pre>
            </div>
          </div>
        ))}
      </>
    );
  } else {
    body = (
      <div className="center-state">
        <div style={{ fontSize: 34 }}>✅</div>
        <b>
          {flow.stories.length} Stories created in {(jira && jira.projectKey) || "PAYOPS"}
        </b>
        Keys: {(flow.publishedKeys || []).join(", ")}
        <div className="inline-note">
          Each issue has the screen thumbnail attached, the Figma deep link in its description and the{" "}
          <span className="mk">ai-draft</span> label.
        </div>
        <div style={{ marginTop: 16 }}>
          <button className="btn primary" type="button" onClick={reset}>
            Start another import
          </button>{" "}
          <button className="btn" type="button" onClick={() => go("stories")}>
            View in Stories ➜
          </button>
        </div>
      </div>
    );
  }

  const nav =
    flow.step < 5 && flow.step > 1 && flow.step > 2 ? (
      <div style={{ display: "flex", gap: 9, justifyContent: "flex-end", marginTop: 16 }}>
        <button
          className="btn"
          type="button"
          onClick={() => patch({ step: flow.step - 1 })}
        >
          Back
        </button>
      </div>
    ) : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Design Import</h1>
          <p>
            Figma screens ➜ sprint-ready Jira Stories (Gherkin AC + screenshots).{" "}
            <b>Stories only</b> in v1.
          </p>
        </div>
      </div>
      {stepsBar}
      {body}
      {nav}
    </>
  );
}
