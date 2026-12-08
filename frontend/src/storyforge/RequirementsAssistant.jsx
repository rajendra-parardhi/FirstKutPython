import React, { useEffect, useReducer, useRef, useState } from "react";
import { useSF } from "./SFCtx";
import { nextKey } from "./data";
import { MOCK_AI } from "./mockAi";
import { sleep } from "./utils";
import { jiraCreateIssue } from "./api";

/* =============================================================================
   [FEATURE 8] REQUIREMENTS ASSISTANT (v1.1 reference) — chat session →
   Intent Workbook (6 dimensions) → generate → Create in Jira.
   Faithful port of the prototype's FEATURE 8 block (Jira Studio.html).
   The prototype's "real impl" contract (POST /session, SSE streaming,
   PUT /session/{id}/workbook) is intentionally NOT wired in v1: the capture
   flow is mocked exactly like Design Import / the wizards, while publish
   follows the app's live+mock dual path (POST /jira/issue when live).
   ============================================================================= */

const IA_DIMS = [
  { key: "what", label: "What", q: "What is the product / project about?" },
  { key: "why", label: "Why", q: "Why is it needed? (business driver)" },
  { key: "value", label: "Value", q: "What is the business value or impact?" },
  { key: "okr", label: "OKRs", q: "What are the objectives / goals / key results?" },
  { key: "scope", label: "Out of scope", q: "What is out of scope or gated by dependencies?" },
  { key: "when", label: "Timing & priority", q: "What is the recommended timing / priority?" },
];

const IA_PATHS = [
  {
    id: "idea",
    label: "Idea → Epics → Features → Stories",
    ex: "I have an idea for a refund orchestration platform for Payments Operations — let’s create the epics.",
  },
  {
    id: "req",
    label: "Requirements → Epics → Features → Stories",
    ex: "Here is a list of product requirements for the refund approval workflow; let’s create the epics.",
  },
  {
    id: "epics",
    label: "Epics → Features → Stories",
    ex: "We already defined our core epics for wallet sync — break them down into features.",
  },
  {
    id: "stories",
    label: "Features → Stories",
    ex: "I have a feature spec for ‘One-Click Checkout’ and need sprint-ready user stories with acceptance criteria.",
  },
];

/* canned workbook content (stands in for the document-summary LLM call) */
const IA_SAMPLE = {
  what: [
    ["Project", "Payments Ops Refund Platform"],
    [
      "Core concept",
      "Unified refund orchestration, chargeback rule evaluation and wallet sync for Payments Operations.",
    ],
  ],
  why: [
    [
      "Business driver",
      "Refunds run on one synchronous path and rules are evaluated nightly, so ops decisions are stale and exceptions hide until the end-of-day file.",
    ],
  ],
  value: [
    [
      "Value / impact",
      "A single controlled view of refund status, blockers and approvals — plus audit and governance compliance (nothing closes without reconciliation and a named approver).",
    ],
  ],
  okr: [
    ["KR1 — routing", "Threshold refunds reach an approver queue within 60s for 99% of submissions."],
    ["KR2 — visibility", "Tracker covers 100% of scenario objectives, pass criteria, blockers and retained evidence."],
    ["KR3 — signoff", "100% of items mapped to named owners and approvers before signoff."],
  ],
  scope: [
    ["Out of scope", "Card-network contract changes; front-office authorisation routing."],
    [
      "Gated dependency",
      "End-to-end parallel runs are gated on the bank sandbox releasing production-format files.",
    ],
  ],
  when: [
    ["Priority", "Critical / Immediate"],
    [
      "Phasing",
      "Phase 1 — threshold routing + approver queues · Phase 2 — dashboards + UAT mirror · Phase 3 — end-to-end parallel runs.",
    ],
  ],
};

/* Session state lives at module scope (the prototype's global IA) so hopping
   between rail modules never discards an in-progress dialogue. */
const hex = (n) =>
  Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");
const newSid = () => `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}`;

const IA = {
  sid: newSid(),
  started: false,
  busy: false,
  stopped: false,
  publishing: false,
  path: "",
  msgs: [],
  wb: {},
  dim: 0,
  attach: null,
  generated: null,
  published: null,
  publishedId: null,
  draft: "",
  msgId: 0,
};

/* Minimal subscription so module state can drive React re-renders. */
const iaSubs = new Set();
const bump = () => iaSubs.forEach((fn) => fn());

/* Collapsible "Execution details" block inside the second assistant message. */
function ExecDetails({ sid, path }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="exec">
      <button className="link-btn" type="button" onClick={() => setOpen(!open)}>
        {open ? "▾" : "▸"} Execution details
      </button>
      {open ? (
        <div className="body">
          {"session: " +
            sid +
            "\npath: " +
            path +
            "\nplan: ideation → 6 dimensions → generate → publish\nmodel: storyforge-large · 1.3s"}
        </div>
      ) : null}
    </div>
  );
}

export function RequirementsAssistant() {
  const { toast, live, jira, db, prependIssues, refreshJira, go } = useSF();
  const [, forceUpdate] = useReducer((x) => x + 1, 0);
  const boxRef = useRef(null);
  const inputRef = useRef(null);
  const [ctxOpen, setCtxOpen] = useState(false);

  useEffect(() => {
    iaSubs.add(forceUpdate);
    return () => {
      iaSubs.delete(forceUpdate);
    };
  }, [forceUpdate]);

  /* Escape stops a streaming reply (prototype binding). */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && IA.busy && !IA.publishing) iaStop();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Close the context menu on outside clicks (StoryForge menu convention). */
  useEffect(() => {
    if (!ctxOpen) return undefined;
    const onDoc = (e) => {
      if (e.target.closest && !e.target.closest(".composer")) setCtxOpen(false);
    };
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, [ctxOpen]);

  /* Pin the transcript to the bottom when the conversation grows; refocus the
     composer when a reply finishes (prototype renderIntent behaviour). */
  const msgCount = IA.msgs.length;
  useEffect(() => {
    const box = boxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [msgCount]);
  useEffect(() => {
    if (!IA.busy && inputRef.current) inputRef.current.focus();
  }, [IA.busy]);

  /* ---------- conversation flow (prototype ia* functions, 1:1) ---------- */
  const push = (m) => {
    IA.msgs = [...IA.msgs, { id: ++IA.msgId, ...m }];
    bump();
  };

  /* shared mock "streaming" wait — pushes a pending bubble, honours Stop */
  const iaWait = async (text, ms) => {
    IA.busy = true;
    IA.stopped = false;
    push({ kind: "pending", text });
    await sleep(ms || 1400);
    const stopped = IA.stopped;
    IA.msgs = IA.msgs.slice(0, -1);
    if (stopped) IA.msgs = [...IA.msgs, { id: ++IA.msgId, kind: "stopped" }];
    IA.busy = false;
    bump();
    return !stopped;
  };

  const iaStop = () => {
    if (!IA.busy || IA.publishing) return;
    IA.stopped = true;
    toast("Stopping…", "(mock) the stream cancels at the next tick", "");
  };

  const iaSend = async (text) => {
    if (IA.busy || IA.publishing || !text) return;
    IA.draft = "";
    push({ kind: "user", text });
    await iaRespond(text);
  };

  const iaComposerSend = () => {
    if (IA.busy || IA.publishing) return;
    const t = (IA.draft || "").trim();
    if (!t) return;
    IA.draft = "";
    iaSend(t);
  };

  const iaPath = (id) => {
    if (IA.busy || IA.started) {
      toast("Session already under way", "(mock) use New session to restart a dialogue", "");
      return;
    }
    IA.path = id;
    iaSend(IA_PATHS.find((p) => p.id === id).ex);
  };

  const filledKeys = () => IA_DIMS.filter((d) => IA.wb[d.key]).map((d) => d.key);

  const iaRespond = async (text) => {
    if (!(await iaWait("Processing prompt", 1300))) return;
    if (!IA.started) {
      IA.started = true;
      IA.path =
        IA.path ||
        (/stories/i.test(text) && /feature/i.test(text)
          ? "stories"
          : /break|down/i.test(text) && /epic/i.test(text)
          ? "epics"
          : "req");
      /* intent is enough to seed What + Why */
      IA.wb = { ...IA.wb, what: IA_SAMPLE.what, why: IA_SAMPLE.why };
      IA.dim = 2;
      push({ kind: "intro2", sid: IA.sid, path: IA.path, filled: filledKeys(), qIndex: IA.dim });
    } else if (IA.dim < 6) {
      const d = IA_DIMS[IA.dim];
      IA.wb = { ...IA.wb, [d.key]: [[d.label, text]] };
      IA.dim += 1;
      push({
        kind: "captured",
        label: d.label,
        text,
        next:
          IA.dim < 6
            ? { n: IA.dim + 1, label: IA_DIMS[IA.dim].label, q: IA_DIMS[IA.dim].q }
            : null,
      });
    } else {
      push({ kind: "complete" });
    }
  };

  const iaAutofill = () => {
    if (IA.busy || IA.publishing) return;
    const added = [];
    const wb = { ...IA.wb };
    IA_DIMS.forEach((d) => {
      if (!wb[d.key]) {
        wb[d.key] = IA_SAMPLE[d.key];
        added.push(d.label);
      }
    });
    const was = IA.dim;
    IA.wb = wb;
    IA.dim = 6;
    push({ kind: "autofill", added, showGen: was < 6 });
  };

  const iaDetach = () => {
    IA.attach = null;
    bump();
  };

  const iaAttach = async (kind) => {
    if (IA.busy || IA.publishing) return;
    const names = {
      file: "refund-platform-requirements.pdf",
      jira: "PAYOPS-104",
      figma: "SF-PAYOPS-Demo · scr-queue",
    };
    const name = names[kind];
    IA.attach = name;
    setCtxOpen(false);
    push({ kind: "user", attach: name });
    if (!(await iaWait(`Reading ${name}…`, 1500))) return;
    IA.started = true;
    IA.dim = 6;
    const wb = {};
    IA_DIMS.forEach((d) => {
      wb[d.key] = IA_SAMPLE[d.key];
    });
    IA.wb = wb;
    push({ kind: "attached", name, rows: IA_DIMS.map((d) => [d.label, wb[d.key][0][1]]) });
    toast("Workbook auto-filled", `6/6 dimensions from ${name}`, "ok");
  };

  const iaGenerate = async (type) => {
    if (IA.busy || IA.publishing) return;
    const label =
      type === "epics"
        ? "Drafting Epics…"
        : type === "features"
        ? "Splitting into Features…"
        : "Breaking down into Stories…";
    if (!(await iaWait(label, 1500))) return;
    const parent = {
      key: "NEW",
      summary: (IA.wb.what && IA.wb.what[0][1]) || "Requirements Assistant intent",
    };
    let items, tag;
    if (type === "epics") {
      items = [MOCK_AI.createEpic(parent.summary)];
      tag = "Epic";
    } else if (type === "features") {
      items = MOCK_AI.splitEpic(parent);
      tag = "Feature";
    } else {
      items = MOCK_AI.breakDown(parent);
      tag = "Story";
    }
    IA.generated = { type, tag, items };
    push({ kind: "generated", type, tag, items });
  };

  /* Publish: live → one POST /jira/issue per item (Feature 4 route) + re-sync;
     mock → prepend to the local db with the ai-draft marker (nextKey threaded). */
  const iaPublish = async (m) => {
    if (IA.busy || IA.publishing || !m || IA.publishedId === m.id) return;
    const { type, tag, items } = m;
    const bucket = type === "epics" ? "epics" : type === "features" ? "features" : "stories";
    IA.busy = true;
    IA.publishing = true;
    bump();
    try {
      let keys;
      if (live) {
        keys = [];
        for (const it of items) {
          const payload =
            type === "epics"
              ? {
                  issuetype: "epic",
                  summary: it.title,
                  description: it.description,
                  successCriteria: it.successCriteria,
                  value: it.value,
                }
              : type === "features"
              ? {
                  issuetype: "feature",
                  summary: it.title,
                  description: it.value,
                  successCriteria: it.successCriteria,
                  value: it.value,
                }
              : {
                  issuetype: "story",
                  summary: it.story,
                  description: it.story,
                  successCriteria: it.ac,
                };
          const res = await jiraCreateIssue({ ...payload, labels: ["ai-draft"], assignee: "" });
          keys.push(res.key);
        }
        await refreshJira();
      } else {
        await sleep(900);
        keys = [];
        const rows = [];
        let running = db[bucket];
        for (const it of items) {
          const key = nextKey(running);
          const row = {
            key,
            type: tag,
            status: "Backlog",
            assignee: "Unassigned",
            updated: "2026-11-09 10:15",
            score: 5,
            before: null,
            marker: "ai-draft",
          };
          if (type === "epics") {
            row.summary = it.title;
            row.fields = {
              summary: it.title,
              description: it.description,
              successCriteria: it.successCriteria,
              value: it.value,
            };
          } else if (type === "features") {
            row.summary = it.title;
            row.fields = {
              summary: it.title,
              description: it.value,
              successCriteria: it.successCriteria,
              value: it.value,
            };
          } else {
            row.summary = it.story;
            row.fields = {
              summary: it.story,
              description: it.story,
              successCriteria: it.ac,
              value: "",
            };
          }
          running = [row, ...running];
          rows.push(row);
          keys.push(key);
        }
        prependIssues(bucket, rows);
      }
      IA.busy = false;
      IA.publishing = false;
      IA.published = keys;
      IA.publishedId = m.id;
      IA.generated = null;
      push({
        kind: "published",
        tag,
        count: items.length,
        keys,
        bucket,
        project: (jira && jira.projectKey) || "PAYOPS",
      });
      toast(
        `${items.length} ${tag}s created in Jira`,
        `label 'ai-draft' · session ${IA.sid}`,
        "ok"
      );
    } catch (err) {
      IA.busy = false;
      IA.publishing = false;
      bump();
      toast("Publish to Jira failed", err.message, "err");
      if (live) refreshJira();
    }
  };

  const iaReset = (notify) => {
    IA.started = false;
    IA.busy = false;
    IA.stopped = false;
    IA.publishing = false;
    IA.path = "";
    IA.msgs = [];
    IA.wb = {};
    IA.dim = 0;
    IA.attach = null;
    IA.generated = null;
    IA.published = null;
    IA.publishedId = null;
    IA.draft = "";
    IA.sid = newSid();
    setCtxOpen(false);
    bump();
    if (notify) toast("New session started", "(mock) previous session archived", "ok");
  };

  /* ---------- message parts ---------- */
  const genDefault = () =>
    IA.path === "stories" ? "stories" : IA.path === "epics" ? "features" : "epics";

  const doneBlock = () => {
    const def = genDefault();
    const b = (t, label) => (
      <button
        key={t}
        className={"btn" + (t === def ? " primary" : "")}
        type="button"
        onClick={() => iaGenerate(t)}
      >
        {label}
      </button>
    );
    return (
      <>
        <div style={{ marginTop: 8 }}>
          All 6 dimensions captured — what should I generate first?
        </div>
        <div className="gen-btns">
          {b("epics", "✦ Generate Epics")}
          {b("features", "◇ Generate Features")}
          {b("stories", "☐ Generate Stories")}
        </div>
      </>
    );
  };

  const renderMsg = (m) => {
    if (m.kind === "user") {
      return (
        <div className="msg user" key={m.id}>
          <span className="who">You</span>
          {m.attach ? (
            <>
              📎 Attached <b>{m.attach}</b> — review this and create the epics.
            </>
          ) : (
            m.text
          )}
        </div>
      );
    }

    if (m.kind === "pending") {
      return (
        <div className="msg bot" key={m.id}>
          <span className="who">Assistant</span>
          <span
            className="spin sm"
            style={{ display: "inline-block", verticalAlign: "-3px", marginRight: 7 }}
          />
          {m.text}
        </div>
      );
    }

    if (m.kind === "stopped") {
      return (
        <div className="msg bot" key={m.id}>
          <span className="who">Assistant</span>⏹ Stopped — nothing was written to Jira.
        </div>
      );
    }

    if (m.kind === "intro2") {
      return (
        <div className="msg bot" key={m.id}>
          <span className="who">Assistant</span>
          <b>Great — let’s structure that.</b> Before generating anything I’ll capture your
          intent across <b>6 dimensions</b>. Answer them one at a time in the composer, or
          attach a document with <b>＋</b> to auto-fill all six.
          <ExecDetails sid={m.sid} path={m.path} />
          <ol className="q-list">
            {IA_DIMS.map((d) => (
              <li key={d.key}>
                <b>{d.label}</b> — {d.q}
                {m.filled.indexOf(d.key) >= 0 ? " ✓" : ""}
              </li>
            ))}
          </ol>
          <div style={{ marginTop: 8 }}>
            <b>Question {m.qIndex + 1}/6 —</b> {IA_DIMS[m.qIndex].q}
          </div>
          <div className="gen-btns">
            <button className="btn sm" type="button" onClick={iaAutofill}>
              ✨ Fill all 6 with sample answers
            </button>
          </div>
        </div>
      );
    }

    if (m.kind === "captured") {
      return (
        <div className="msg bot" key={m.id}>
          <span className="who">Assistant</span>
          <b>Captured ✓</b> — added to <b>{m.label}</b> to the Intent Workbook.
          <div style={{ marginTop: 6, color: "var(--text-2)" }}>{m.text}</div>
          {m.next ? (
            <>
              <div style={{ marginTop: 8 }}>
                <b>Question {m.next.n}/6 —</b> {m.next.q}
              </div>
              <div className="gen-btns">
                <button className="btn sm" type="button" onClick={iaAutofill}>
                  ✨ Fill the rest with sample answers
                </button>
              </div>
            </>
          ) : (
            doneBlock()
          )}
        </div>
      );
    }

    if (m.kind === "complete") {
      return (
        <div className="msg bot" key={m.id}>
          <span className="who">Assistant</span>
          The Intent Workbook is complete (6/6). Generate whenever you’re ready.
          {doneBlock()}
        </div>
      );
    }

    if (m.kind === "autofill") {
      return (
        <div className="msg bot" key={m.id}>
          <span className="who">Assistant</span>
          <b>Workbook updated</b>
          {m.added.length ? (
            <>
              {" "}
              — filled <b>{m.added.join(", ")}</b> from the demo set.
            </>
          ) : (
            " — nothing left to fill."
          )}
          {m.showGen ? doneBlock() : null}
        </div>
      );
    }

    if (m.kind === "attached") {
      return (
        <div className="msg bot" key={m.id}>
          <span className="who">Assistant</span>
          Reviewed <b>{m.name}</b> — I’ve populated the Intent Workbook across all{" "}
          <b>6 dimensions</b>:
          <ol className="q-list">
            {m.rows.map(([label, val]) => (
              <li key={label}>
                <b>{label}</b> — {val}
              </li>
            ))}
          </ol>
          {doneBlock()}
        </div>
      );
    }

    if (m.kind === "generated") {
      const locked = IA.busy || IA.publishing;
      return (
        <div className="msg bot" key={m.id}>
          <span className="who">Assistant</span>
          Generated <b>
            {m.tag}s ({m.items.length})
          </b>{" "}
          from the Intent Workbook — review below, then create them in Jira.
          <div style={{ marginTop: 9 }}>
            {m.items.map((it, ix) => (
              <div className="gen" key={ix}>
                <span className="tg">
                  {m.tag} {ix + 1}
                </span>
                <span className="ttl">
                  {it.title}
                  {m.type === "stories" ? (
                    <>
                      {" "}
                      <span className="muted">· {it.points} pts</span>
                    </>
                  ) : null}
                  <span className="sub">{m.type === "stories" ? it.story : it.value}</span>
                </span>
              </div>
            ))}
          </div>
          <div className="gen-btns">
            <button
              className="btn primary"
              type="button"
              disabled={locked || IA.publishedId === m.id}
              onClick={() => iaPublish(m)}
            >
              {IA.publishing ? (
                <>
                  <span className="spin sm" /> Creating in Jira…
                </>
              ) : (
                `Create in Jira (${m.items.length})`
              )}
            </button>
            <button
              className="btn"
              type="button"
              disabled={locked}
              onClick={() => iaGenerate(m.type)}
            >
              ↻ Regenerate
            </button>
          </div>
        </div>
      );
    }

    if (m.kind === "published") {
      return (
        <div className="msg bot" key={m.id}>
          <span className="who">Assistant</span>✅ Created{" "}
          <b>
            {m.count} {m.tag}s
          </b>{" "}
          in <b>{m.project}</b>:{" "}
          {m.keys.map((k, i) => (
            <React.Fragment key={k}>
              <b>{k}</b>
              {i < m.keys.length - 1 ? ", " : ""}
            </React.Fragment>
          ))}
          <div className="gen-btns">
            <button className="btn" type="button" onClick={() => iaReset(true)}>
              ＋ New session
            </button>
            <button className="btn" type="button" onClick={() => go(m.bucket)}>
              View in backlog ➜
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  /* ---------- panes ---------- */
  const introMsg = (
    <div className="msg bot">
      <span className="who">Assistant</span>
      <b>Welcome to the Requirements Assistant.</b> Tell me what you want to build — I’ll
      capture it in the <b>Intent Workbook</b>, ask <b>6 quick questions</b>, then generate
      Jira work items you review before anything is created.
      <div className="path-chips">
        {IA_PATHS.map((p) => (
          <button key={p.id} className="path-chip" type="button" onClick={() => iaPath(p.id)}>
            {p.label}
          </button>
        ))}
      </div>
      <div style={{ marginTop: 10 }}>
        <b>Starter prompts</b>
        {IA_PATHS.map((p) => (
          <button key={p.id} className="ex" type="button" onClick={() => iaSend(p.ex)}>
            “{p.ex}”
          </button>
        ))}
      </div>
      <div style={{ marginTop: 9 }}>Where would you like to begin?</div>
    </div>
  );

  const chat = (
    <div className="chat">
      <div className="chat-head">
        <b>Requirements Assistant</b>
        <span className="cid">Session: {IA.sid}</span>
        <span className="live">● connected</span>
        <div className="right">
          <button
            className="btn sm"
            type="button"
            disabled={IA.busy || IA.publishing}
            onClick={() => iaReset(true)}
          >
            New session ＋
          </button>
        </div>
      </div>
      <div className="msgs" ref={boxRef}>
        {IA.msgs.length ? IA.msgs.map((m) => renderMsg(m)) : introMsg}
      </div>
      <div className="composer">
        <div className="ctx-row">
          {IA.attach ? (
            <span className="filepill">
              📎 {IA.attach}
              <button
                className="icon-btn"
                style={{ width: 17, height: 17, padding: 0 }}
                type="button"
                onClick={iaDetach}
              >
                ✕
              </button>
            </span>
          ) : null}
        </div>
        <div className={"ctx-menu" + (ctxOpen ? " show" : "")}>
          <div className="head">Add context</div>
          <button type="button" onClick={() => iaAttach("file")}>
            📄 Attach file
          </button>
          <button type="button" onClick={() => iaAttach("jira")}>
            🎫 Attach Jira issue
          </button>
          <button type="button" onClick={() => iaAttach("figma")}>
            ⬚ Attach Figma design
          </button>
        </div>
        <button
          className="add-ctx"
          title="Add context"
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setCtxOpen((o) => !o);
          }}
        >
          ＋
        </button>
        <input
          ref={inputRef}
          type="text"
          value={IA.draft}
          placeholder={
            IA.busy ? "Type while the assistant responds…" : "What do you want to build?"
          }
          onChange={(e) => {
            IA.draft = e.target.value;
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") iaComposerSend();
          }}
        />
        <button
          className={"send" + (IA.busy ? " stop" : "")}
          title={IA.busy ? "Stop streaming (Esc)" : "Send"}
          type="button"
          onClick={IA.busy ? iaStop : iaComposerSend}
        >
          {IA.busy ? "■" : "➤"}
        </button>
      </div>
    </div>
  );

  const done = IA_DIMS.filter((d) => IA.wb[d.key]).length;

  const wb = (
    <div className="wb">
      <div className="wb-head">
        <b>Intent Workbook</b>
        <span className="live">● connected</span>
        <span className="cnt">{done}/6</span>
      </div>
      {done === 0 ? (
        <div className="wb-empty">
          No workbook content yet
          <br />
          <span style={{ fontSize: 11.5 }}>answers from the chat land here</span>
        </div>
      ) : (
        IA_DIMS.map((d, i) => {
          const v = IA.wb[d.key];
          return (
            <div className="wb-sec" key={d.key}>
              <h5>
                <span className="n">{i + 1}</span>
                {d.label}
              </h5>
              {v ? (
                v.map((p, j) => (
                  <React.Fragment key={j}>
                    <div className="wb-k">{p[0]}</div>
                    <div className="wb-v">{p[1]}</div>
                  </React.Fragment>
                ))
              ) : (
                <div className="wb-pend">To be determined / pending user input</div>
              )}
            </div>
          );
        })
      )}
      {IA.published ? (
        <div className="wb-sec">
          <h5>
            <span className="n">✓</span>
            Created in Jira
          </h5>
          <div className="wb-done">
            {IA.published.map((k, i) => (
              <React.Fragment key={k}>
                <b>{k}</b>
                {i < IA.published.length - 1 ? ", " : ""}
              </React.Fragment>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Requirements Assistant</h1>
          <p>
            State an idea or requirement → capture it in the <b>Intent Workbook</b> (6
            dimensions) → generate Epics / Features / Stories → <b>Create in Jira</b>.
          </p>
        </div>
        <div className="actions">
          <span
            className="chip"
            style={{
              background: "var(--accent-soft)",
              color: "var(--accent-strong)",
              border: "1px solid var(--accent-border)",
            }}
          >
            v1.1 reference
          </span>
        </div>
      </div>
      <div className="ia">
        {chat}
        {wb}
      </div>
    </>
  );
}
