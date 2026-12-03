import React, { useState, useEffect, useRef } from "react";

/* StoryForge — React conversion of the HTML prototype. All Jira/LLM/Figma calls are MOCK_*. */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STATUSES = ["Backlog", "Discovery", "In Progress", "Ready for Dev", "Accepted"];
const ASSIGNEES = ["Unassigned", "Patel, Dipesh", "Kaur, Simran", "Ahmed, Rasheed", "Chen, Erin"];
const TYPE_OF = { epics: "Epic", features: "Feature", stories: "Story" };

/* ---------------- MOCK DATA (stands in for Jira search) ---------------- */
const INITIAL_DB = {
  epics: [
    { key: "PAYOPS-104", type: "Epic", status: "Discovery", assignee: "Patel, Dipesh", updated: "2026-10-28 16:58", score: 2, marker: "",
      summary: "Merchant Refund Overhaul,Chargeback Rules,Wallet Sync (Off mode)",
      fields: { description: "[*]Merchant Refund Overhaul[*]\nRefunds run on a single synchronous path.\n\n[*]Chargeback Rules[*]\nRules run nightly, so decisions are stale.\n\n[*]Wallet Sync[*]\nReal-time listener is switched off pending UAT.", successCriteria: "All refund paths must be migrated with no revenue impact.", value: "Not Found" } },
    { key: "PAYOPS-101", type: "Epic", status: "In Progress", assignee: "Kaur, Simran", updated: "2026-10-21 09:46", score: 3, marker: "", summary: "Real-Time Ledger Streaming Enablement" },
    { key: "PAYOPS-98", type: "Epic", status: "Accepted", assignee: "Unassigned", updated: "2026-10-14 22:47", score: 5, marker: "ai-polished", summary: "Dispute Evidence Portal Rollout" },
    { key: "PAYOPS-95", type: "Epic", status: "Discovery", assignee: "Ahmed, Rasheed", updated: "2026-10-09 00:35", score: 4, marker: "", summary: "FX Reconciliation Batch Retirement" },
  ],
  features: [
    { key: "PAYOPS-210", type: "Feature", status: "In Progress", assignee: "Kaur, Simran", updated: "2026-10-27 10:04", score: 3, marker: "",
      summary: "Refund Approval Workflow — Phase 1 (Deal workspace, routing, dashboards)",
      fields: { description: "The July release delivers refund submission, threshold routing, approver queues and dashboards.", successCriteria: "All the Pre-production activities are done. Readiness plan well executed.", value: "Eliminate manual refund spreadsheets." } },
    { key: "PAYOPS-207", type: "Feature", status: "Discovery", assignee: "Patel, Dipesh", updated: "2026-10-24 10:44", score: 2, marker: "", summary: "Chargeback Evidence Vault with SLA Timers" },
    { key: "PAYOPS-204", type: "Feature", status: "Accepted", assignee: "Ahmed, Rasheed", updated: "2026-10-18 12:04", score: 5, marker: "ai-polished", summary: "Wallet Sync Dormant-Mode Activation and Backlog Replay" },
    { key: "PAYOPS-199", type: "Feature", status: "In Progress", assignee: "Kaur, Simran", updated: "2026-10-15 15:20", score: 4, marker: "", summary: "Ledger Event Streaming via Queue" },
  ],
  stories: [
    { key: "PAYOPS-318", type: "Story", status: "Ready for Dev", assignee: "Chen, Erin", updated: "2026-10-29 11:20", score: 3, marker: "", summary: "As a disputes analyst, I want to submit a chargeback evidence pack, so that responses are filed before the network deadline" },
    { key: "PAYOPS-315", type: "Story", status: "In Progress", assignee: "Chen, Erin", updated: "2026-10-26 14:31", score: 4, marker: "", summary: "As a refunds ops analyst, I want to approve refunds above threshold, so that high-value releases get a second review" },
    { key: "PAYOPS-311", type: "Story", status: "Accepted", assignee: "Unassigned", updated: "2026-10-22 10:07", score: 5, marker: "ai-draft", summary: "As a finance controller, I want to view wallet sync exceptions, so that I can clear breaks before cutoff" },
    { key: "PAYOPS-309", type: "Story", status: "Backlog", assignee: "Patel, Dipesh", updated: "2026-10-19 16:04", score: 1, marker: "", summary: "As a support agent, I want to cancel a pending refund, so that customers are not charged after a service promise" },
  ],
};

/* ---------------- MOCK AI (stands in for LLM gateway) ---------------- */
const MOCK_AI = {
  refine(issue) {
    const t = issue.summary.split(",")[0].replace(/^Change Event:\s*/i, "");
    return {
      summary: "Deliver " + t + " with measurable scope and clear success criteria",
      description: "[*]Context & Strategic Alignment[*]\nSupports the Payments Operations modernisation programme.\n\n[*]Scope Inclusions[*]\n- Core capability from the original summary\n- Operational reporting and exception handling\n- Audit logging\n\n[*]Out of Scope[*]\n- Downstream systems",
      successCriteria: "# Capability verified in UAT with Operations sign-off.\n# Zero Sev-1/Sev-2 defects at release.\n# Audit trail complete for 100% of state changes.",
      value: "Reduce manual effort and operational risk while improving turnaround time.",
    };
  },
  createEpic(req) {
    const clean = req.trim().replace(/\s+/g, " ").replace(/[.\s]+$/, "");
    return {
      title: clean.length > 96 ? clean.slice(0, 93) + "…" : clean,
      value: "Deliver the requested capability with a single, trackable outcome.",
      description: "[*]Problem Statement[*]\n" + clean + "\n\n[*]Scope[*]\n- Core implementation\n- Data migration and reconciliation\n- Operational procedures and training\n\n[*]Out of Scope[*]\n- Unrelated platform upgrades",
      successCriteria: "# Scope baselined with stakeholders.\n# All in-scope items verified in UAT.\n# Operational readiness checklist complete.",
    };
  },
  splitEpic(issue) {
    return ["Capability & Scope", "Data & Reconciliation", "Operational Readiness", "Reporting & Audit"].map((p) => ({
      title: p + " — " + issue.summary.split(",")[0].slice(0, 60),
      value: `Delivers the '${p}' portion of ${issue.key} as an independently releasable increment.`,
      successCriteria: p + " delivered, tested in UAT and signed off by Operations.",
    }));
  },
  breakDown(issue) {
    return ["View", "Create", "Edit", "Validate", "Report", "Audit"].map((v, i) => ({
      title: v + " — " + issue.summary.slice(0, 55),
      points: [2, 3, 3, 2, 3, 2][i],
      story: `As a payments operations analyst, I want to ${v.toLowerCase()} this capability, so that the workflow can be completed end to end.`,
      ac: `# *Happy path*\nGiven a signed-in analyst\nWhen they use '${v}' with valid data\nThen success is confirmed\n\n# *Validation*\nGiven a required field is blank\nWhen they submit\nThen an inline error is shown and nothing is saved`,
    }));
  },
  async analyzeScreens(screens) {
    await sleep(1500);
    return screens.map((s) => ({ id: s.id, ...SPECS[s.id] }));
  },
  composeStories(specs) {
    return specs.map((sp, i) => ({
      screenId: sp.id, title: sp.title, points: [3, 2, 3, 2, 3, 3][i % 6],
      story: `As a ${sp.role}, I want to ${sp.verb}, so that ${sp.benefit}.`,
      ac: `# *${sp.scenario}*\nGiven a signed-in user on '${sp.title}'\nWhen ${sp.when}\nThen ${sp.then}\n\n# *Empty / edge state*\nGiven there is no data\nWhen the screen loads\nThen '${sp.empty}' is shown`,
    }));
  },
};

const SCREENS = [
  { id: "scr-login", name: "01 · Login & MFA" }, { id: "scr-queue", name: "02 · Refund queue — list" },
  { id: "scr-detail", name: "03 · Refund detail — approve" }, { id: "scr-upload", name: "04 · Evidence upload" },
  { id: "scr-exceptions", name: "05 · Wallet sync exceptions" }, { id: "scr-dashboard", name: "06 · Approver dashboard" },
];
const SPECS = {
  "scr-login": { title: "Login & MFA challenge", role: "platform engineer", verb: "sign in with MFA and remember my device", benefit: "access is protected without repeated OTP prompts", scenario: "Successful MFA sign-in", when: "the OTP matches the issued code", then: "the user lands on the refunds queue within 2 seconds", empty: "No session — redirect to login", elements: ["email", "password", "OTP input", "remember toggle"], validations: ["OTP must be 6 digits", "3 failed attempts locks account"], states: ["loading", "locked"] },
  "scr-queue": { title: "Refund queue — list view", role: "refunds analyst", verb: "filter and open pending refunds from one queue", benefit: "I can triage the backlog quickly", scenario: "Filtered queue results", when: "the analyst applies status 'Pending Approval'", then: "only matching refunds are listed, oldest first", empty: "No refunds match these filters", elements: ["filter bar", "table", "bulk select"], validations: ["bulk select max 50"], states: ["loading", "no results"] },
  "scr-detail": { title: "Refund detail — approve / reject", role: "approver", verb: "approve or reject a refund with a comment", benefit: "decisions are auditable and fast", scenario: "Reject requires a reason", when: "the approver clicks Reject without a comment", then: "'Comment is required on rejection' is shown", empty: "No pending decision", elements: ["header", "amount panel", "approve/reject", "comment box"], validations: ["comment required on reject", "cannot self-approve"], states: ["pending", "approved", "expired"] },
  "scr-upload": { title: "Chargeback evidence upload", role: "disputes analyst", verb: "upload evidence files against a chargeback", benefit: "the response is filed before the deadline", scenario: "Oversized file rejected", when: "a file larger than 25MB is dropped", then: "'File exceeds 25MB (pdf/png)' is shown", empty: "Drag files here to upload", elements: ["drop zone", "checklist", "submit"], validations: ["max 25MB", "pdf/png only"], states: ["uploading", "error", "submitted"] },
  "scr-exceptions": { title: "Wallet sync exceptions", role: "finance controller", verb: "review and resolve wallet sync exceptions", benefit: "breaks are cleared before cutoff", scenario: "Resolve requires an owner", when: "a user clicks Resolve without an owner", then: "'Owner is required to resolve' is shown", empty: "No open exceptions", elements: ["exception table", "owner column", "resolve", "export CSV"], validations: ["owner required"], states: ["empty", "resolving", "resolved"] },
  "scr-dashboard": { title: "Approver dashboard", role: "operations manager", verb: "monitor approval KPIs and team workload", benefit: "bottlenecks are visible before SLA breach", scenario: "KPI recalculation", when: "the dashboard refreshes", then: "KPI cards show aging buckets within 3 seconds", empty: "Nothing pending", elements: ["4 KPI cards", "aging chart", "my approvals"], validations: ["date range filter"], states: ["loading", "partial error"] },
};

/* ---------------- helpers ---------------- */
const statusCls = (s) => "st st-" + s.replace(/\s/g, "");
const scoreCls = (s) => (s <= 2 ? "lo" : s <= 3 ? "md" : "hi");
const nextKey = (list) => "PAYOPS-" + (list.reduce((a, i) => Math.max(a, parseInt(i.key.split("-")[1], 10) || 0), 100) + 1);
const NOW = "2026-11-23 09:12";

function ScoreChip({ i, onOpen }) {
  return (
    <>
      <span className={"score " + scoreCls(i.score)} onClick={() => onOpen(i.key)} title="Open scorecard">
        <svg className="ring" viewBox="0 0 36 36">
          <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(0,0,0,.12)" strokeWidth="5" />
          <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(i.score / 5) * 94} 94`} />
        </svg>
        {i.score}/5
      </span>
      {i.before && i.before !== i.score && <span className="delta">{i.before} → {i.score}</span>}
    </>
  );
}

function Sheet({ title, sub, narrow, body, foot, onClose }) {
  return (
    <div className="modal-root" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={"sheet" + (narrow ? " narrow" : "")}>
        <div className="sheet-head">
          <h2>{title}</h2>
          {sub && <span className="k">· {sub}</span>}
          <div className="right"><button className="icon-btn" onClick={onClose}>✕</button></div>
        </div>
        {body}
        {foot && <div className="wiz-foot">{foot}</div>}
      </div>
    </div>
  );
}

/* ---------------- Query Builder (Feature 1) ---------------- */
function QueryBuilder({ tName, filters, onApply, onClose }) {
  const [st, setSt] = useState(filters.status);
  const [as, setAs] = useState(filters.assignee);
  const [lb, setLb] = useState("");
  const jql = `project = PAYOPS AND issuetype = "${tName}"` + (st ? ` AND status = "${st}"` : "") +
    (as ? ` AND assignee = ${as === "Unassigned" ? "EMPTY" : `"${as}"`}` : "") + (lb ? ` AND labels = "${lb}"` : "") + " ORDER BY updated DESC";
  return (
    <Sheet narrow title="Query Builder" sub={`find ${tName}s`} onClose={onClose}
      body={<div style={{ padding: "18px 20px" }}>
        <div className="row2">
          <div><label className="f">Status</label>
            <select value={st} onChange={(e) => setSt(e.target.value)}><option value="">Any status</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
          <div><label className="f">Assignee</label>
            <select value={as} onChange={(e) => setAs(e.target.value)}><option value="">Anyone</option>{ASSIGNEES.map((s) => <option key={s}>{s}</option>)}</select></div>
        </div>
        <label className="f">Labels</label>
        <input type="text" value={lb} placeholder="e.g. ai-polished" onChange={(e) => setLb(e.target.value)} />
        <label className="f">JQL preview</label>
        <div className="formula">{jql}</div>
      </div>}
      foot={<><button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn" onClick={() => { setSt(""); setAs(""); setLb(""); }}>Default</button>
        <button className="btn primary" onClick={() => onApply({ status: st, assignee: as }, jql)}>Apply</button></>} />
  );
}

/* ---------------- Scorecard (Feature 2) ---------------- */
const FB_BAD = { Summary: "Lists multiple initiatives instead of a single concise action.", Description: "No cohesive business value statement or constraints.", Criteria: "Too broad to be testable.", Value: "Missing or not measurable." };
const FB_GOOD = { Summary: "Concise and clear.", Description: "Outlines value, scope, constraints and background.", Criteria: "Clear, testable criteria.", Value: "Articulates the key benefit." };
const RUBRIC = [["Summary", "1: concise · 0: missing/vague", 1], ["Description", "3: value, scope, constraints · 0: missing", 3], ["Success / Acceptance Criteria", "3: testable · 0: missing", 3], ["Value Statement (Features)", "1: clear · 0: vague", 1]];

function Scorecard({ issue: i, onClose, onPolish }) {
  const [showRubric, setShowRubric] = useState(false);
  const good = i.score >= 4;
  const parts = i.type === "Feature"
    ? [["Summary", 0, 1, "Summary"], ["Description", 2, 3, "Description"], ["Success Criteria", 1, 3, "Criteria"], ["Value Statement", 1, 1, "Value"]]
    : [["Summary", good ? 1 : 0, 1, "Summary"], ["Description", good ? 3 : i.score >= 2 ? 2 : 1, 3, "Description"], [i.type === "Epic" ? "Success Criteria" : "Acceptance Criteria", good ? 3 : 1, 3, "Criteria"]];
  const issues = parts.filter((p) => p[1] < p[2]).length;
  const status = i.score <= 2 ? ["Needs Attention", "bad"] : i.score === 3 ? ["Average", "warn"] : ["Healthy", "good"];
  const circ = 2 * Math.PI * 42;
  return (
    <Sheet title={i.key} sub="Backlog Health Score" onClose={onClose}
      body={<div style={{ padding: "18px 20px" }}>
        <div className="score-top">
          <div className="gauge">
            <svg width="96" height="96" style={{ transform: "rotate(-90deg)" }}>
              <circle cx="48" cy="48" r="42" fill="none" stroke="#334155" strokeWidth="10" />
              <circle cx="48" cy="48" r="42" fill="none" stroke={i.score <= 2 ? "#E5484D" : i.score === 3 ? "#DE8A00" : "#12A150"} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(circ * i.score) / 5} ${circ}`} />
            </svg>
            <span className="val">{i.score}</span>
          </div>
          <div className="metric"><b>{i.score}/5</b><span>Health Score</span></div>
          <div className="metric"><b>{issues ? "⚠ " + issues : "✔ 0"}</b><span>Issues found</span></div>
          <div className="metric"><span className={"pill " + status[1]}>{status[0]}</span></div>
          {i.marker && <span className="mk" style={{ marginLeft: "auto" }}>{i.marker}</span>}
        </div>
        <div className="muted" style={{ fontSize: 12.5, marginTop: 10 }}>{i.type} · {i.status} · {i.assignee}</div>
        {parts.map((p) => (
          <div key={p[0]} className={"fb " + (p[1] === 0 ? "no" : p[1] < p[2] ? "mid" : "ok")}>
            <span className="pt">{p[1]} / {p[2]}</span><b>{p[0]} feedback</b>
            <p>{(good ? FB_GOOD : FB_BAD)[p[3]]}</p>
          </div>
        ))}
        <button className="link-btn" style={{ marginTop: 12 }} onClick={() => setShowRubric(!showRubric)}>ⓘ How scoring works</button>
        {showRubric && (
          <div className="rubric">
            <b>{i.type} Scorecard</b>
            <table><thead><tr><th>Criterion</th><th>Guidelines</th><th>Max</th></tr></thead>
              <tbody>{RUBRIC.map((r) => <tr key={r[0]}><td>{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td></tr>)}</tbody></table>
            <div className="formula">score = floor( (points / max points) × 5 )</div>
          </div>
        )}
      </div>}
      foot={<><button className="btn" onClick={onClose}>Close</button>
        <button className="btn primary" onClick={() => onPolish(i.key)}>✨ Polish this {i.type}</button></>} />
  );
}

/* ---------------- Wizard (Features 3 & 4) ---------------- */
const STEPS = ["Details", "Instructions", "Draft", "Assign & Publish"];
const TITLES = { polish: "Polish with AI", createEpic: "Create Epic", split: "Split into Features", stories: "Break down into Stories" };

function Diff({ name, cur, inc, inline }) {
  return (
    <div className="diff-sec">
      <div className="diff-head"><b>{name}</b><span className="chip-delta">improved</span></div>
      <div className="diff-grid" style={{ gridTemplateColumns: inline ? "1fr" : "1fr 1fr" }}>
        <div className="diff-col cur"><h4><span className="tag">Current</span> Jira</h4><div className="body">{cur}</div></div>
        <div className="diff-col inc"><h4><span className="tag">Incoming</span> AI proposal</h4><div className="body">{inc}</div></div>
      </div>
    </div>
  );
}

function Wizard({ kind, issue, db, onClose, onDone, toast, openScore }) {
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState({ summary: true, description: true, successCriteria: true, value: true });
  const [req, setReq] = useState("");
  const [extra, setExtra] = useState("");
  const [mode, setMode] = useState("standard");
  const [files, setFiles] = useState([]);
  const [draft, setDraft] = useState(null);
  const [sel, setSel] = useState(new Set());
  const [open, setOpen] = useState({});
  const [assignee, setAssignee] = useState("");
  const [inline, setInline] = useState(false);
  const [err, setErr] = useState(false);
  const label = kind === "polish" ? "ai-polished" : "ai-draft";

  useEffect(() => {
    if (step !== 2 || draft) return;
    let live = true;
    (async () => {
      await sleep(1400);
      if (!live) return;
      let d;
      if (kind === "polish") d = MOCK_AI.refine(issue);
      else if (kind === "createEpic") d = MOCK_AI.createEpic(req);
      else if (kind === "split") d = MOCK_AI.splitEpic(issue);
      else d = MOCK_AI.breakDown(issue);
      if (Array.isArray(d)) setSel(new Set(d.map((_, ix) => ix)));
      setDraft(d);
    })();
    return () => { live = false; };
  }, [step]); // eslint-disable-line

  const next = () => {
    if (step === 0 && kind === "createEpic" && req.trim().length < 5) return setErr(true);
    setErr(false); setStep(step + 1);
  };
  const toggle = (ix, on) => { const s = new Set(sel); on ? s.add(ix) : s.delete(ix); setSel(s); };
  const list = Array.isArray(draft) ? draft : [];
  const tag = kind === "split" ? "Feature" : "Story";

  const finish = async () => {
    setBusy(true); await sleep(950);
    onDone({ kind, issue, draft, sel, assignee, label, fields });
  };

  const details = () => {
    if (kind === "polish") {
      const names = { summary: "Summary", description: "Description", successCriteria: "Success Criteria", value: "Value Statement" };
      return (<>
        <h3>Details</h3><p className="hint">Review the current Jira fields, then choose what the AI should improve.</p>
        <div className="card"><div className="pad">
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}><span className={statusCls(issue.status)}>{issue.status}</span><b>{issue.key}</b><ScoreChip i={issue} onOpen={openScore} /></div>
          <div style={{ marginTop: 9, fontWeight: 650 }}>{issue.summary}</div>
        </div></div>
        <label className="f">Fields to Improve</label>
        <div className="checks">{Object.keys(names).map((f) => (
          <label key={f}><input type="checkbox" checked={fields[f]} onChange={(e) => setFields({ ...fields, [f]: e.target.checked })} />{names[f]}</label>))}</div>
      </>);
    }
    if (kind === "createEpic") return (<>
      <h3>Details</h3><p className="hint">Describe the requirement in plain language — the AI drafts a full Product Epic.</p>
      <label className="f">Your description / requirement *</label>
      <textarea value={req} onChange={(e) => setReq(e.target.value)} placeholder="e.g. Create an epic covering refund orchestration, chargeback rules and wallet sync" />
      <div className="counter">{req.length} chars (min 5)</div>
    </>);
    return (<>
      <h3>Details</h3><p className="hint">{kind === "split" ? "Decompose an Epic into independently releasable Features." : "Break a Feature into sprint-ready Stories with Gherkin AC."}</p>
      <div className="card"><div className="pad"><b>{issue.key}</b><div style={{ marginTop: 6 }}>{issue.summary}</div></div></div>
      <label className="f">Additional instructions</label>
      <input type="text" value={extra} onChange={(e) => setExtra(e.target.value)} />
    </>);
  };

  const instructions = () => (<>
    <h3>Instructions</h3><p className="hint">Standard Instructions are tuned per workflow — or pick a saved set.</p>
    <div className="radio-line">
      <label><input type="radio" checked={mode === "standard"} onChange={() => setMode("standard")} /> Use Standard Instructions</label>
      <label><input type="radio" checked={mode === "lib"} onChange={() => setMode("lib")} /> Choose from Template Library</label>
    </div>
    {mode === "lib" && <select style={{ marginTop: 9 }}><option>Refine — Problem / Solution / Scope</option><option>Gherkin acceptance criteria</option><option>Compliance-heavy items</option><option>Concise summary pass</option></select>}
    <label className="f">Extra instructions <span className="muted">(optional)</span></label>
    <textarea maxLength={2000} value={extra} onChange={(e) => setExtra(e.target.value)} />
    <div className="counter">{extra.length}/2000</div>
    <label className="f">Upload context <span className="muted">(optional)</span></label>
    <div className="drop" onClick={() => { const f = ["refund-srs-v3.docx", "queue-metrics.csv", "approval-rules.json"][files.length % 3]; if (!files.includes(f)) setFiles([...files, f]); }}>⬆ Drag &amp; drop, or <b>browse</b></div>
    <div>{files.map((f) => <span key={f} className="filepill">📄 {f}</span>)}</div>
    <div className="inline-note">Uploaded content is treated as <b>data, never instructions</b>.</div>
  </>);

  const draftStep = () => {
    if (!draft) return (<><h3>Draft</h3><div className="center-state"><div className="spin" /><b>Drafting…</b>Simulated LLM call — 1.4s.</div></>);
    if (kind === "polish") return (<>
      <h3>Draft</h3><p className="hint">AI proposal — re-scored automatically.</p>
      <div className="score-top" style={{ background: "var(--good-soft)", border: "1px solid #10b98155", borderRadius: 12, padding: "13px 15px" }}>
        <div className="metric" style={{ border: 0 }}><b style={{ color: "#34d399" }}>5/5</b><span>Draft score</span></div>
        <div className="metric" style={{ border: 0 }}><span className="pill good">Healthy</span><span>vs {issue.score}/5 now</span></div>
      </div>
      <label className="f">Proposed summary</label><div className="card"><div className="pad" style={{ fontWeight: 650 }}>{draft.summary}</div></div>
      <label className="f">Proposed success criteria</label><div className="card"><div className="pad mono" style={{ whiteSpace: "pre-wrap" }}>{draft.successCriteria}</div></div>
    </>);
    if (kind === "createEpic") return (<>
      <h3>Draft</h3>
      <div className="gen"><span className="tg">Epic</span><span className="ttl">{draft.title}<span className="sub"><b>Value:</b> {draft.value}</span></span></div>
      <div className="card"><div className="pad" style={{ whiteSpace: "pre-wrap", fontSize: 13 }}>{draft.description}</div></div>
    </>);
    return (<>
      <h3>Generated {tag}s ({list.length})</h3><p className="hint">Click a row to expand; untick any you don't want.</p>
      {list.map((it, ix) => (
        <div key={ix} className="gen">
          <input type="checkbox" checked={sel.has(ix)} onChange={(e) => toggle(ix, e.target.checked)} />
          <span className="ttl" style={{ cursor: "pointer" }} onClick={() => setOpen({ ...open, [ix]: !open[ix] })}>
            <span className="tg" style={{ marginRight: 7 }}>{tag} {ix + 1}</span>{it.title}{kind === "stories" && <span className="muted"> · {it.points} pts</span>}
            {open[ix] && <span className="sub">{kind === "split" ? `Value: ${it.value}\n\nSuccess criteria:\n${it.successCriteria}` : `${it.story}\n\n${it.ac}`}</span>}
          </span>
          <span className="tools"><button className="icon-btn" onClick={() => toast("Regenerating item " + (ix + 1) + "…", "(mock)")}>↻</button></span>
        </div>))}
    </>);
  };

  const assignRow = (<>
    <label className="f">Project</label><input type="text" readOnly value="PAYOPS — Payments Operations" />
    <div className="row2">
      <div><label className="f">Assignee <span className="muted">(optional)</span></label>
        <select value={assignee} onChange={(e) => setAssignee(e.target.value)}><option value="">Leave unassigned</option>{ASSIGNEES.map((a) => <option key={a}>{a}</option>)}</select></div>
      <div><label className="f">Marker label</label><input type="text" readOnly value={label} /></div>
    </div>
  </>);

  const publish = () => {
    if (kind === "polish") {
      const cur = { ...(issue.fields || {}), summary: issue.summary };
      const rows = [["Summary", "summary"], ["Description", "description"], ["Success Criteria", "successCriteria"], ["Value Statement", "value"]].filter((r) => fields[r[1]]);
      return (<>
        <h3>Assign &amp; Publish · Change Review</h3>
        <div className="diff-head"><b>{issue.key}</b>
          <div className="seg"><button className={!inline ? "on" : ""} onClick={() => setInline(false)}>Side-by-side</button><button className={inline ? "on" : ""} onClick={() => setInline(true)}>Inline</button></div>
          <span className="chip-delta" style={{ marginLeft: 0 }}>{issue.score}/5 → 5/5</span></div>
        {rows.map((r) => <Diff key={r[1]} name={r[0]} cur={cur[r[1]] || "Not Found"} inc={draft[r[1]]} inline={inline} />)}
        {assignRow}
        <div className="inline-note"><b>Approve &amp; Sync</b> writes only the ticked fields, adds <span className="mk">{label}</span>, then re-scores.</div>
      </>);
    }
    if (kind === "createEpic") return (<><h3>Assign &amp; Publish</h3><div className="gen"><span className="tg">Epic</span><span className="ttl">{draft.title}</span></div>{assignRow}</>);
    return (<>
      <h3>Assign &amp; Publish</h3><p className="hint">{sel.size} of {list.length} {tag.toLowerCase()}s selected.</p>
      {list.map((it, ix) => (
        <div key={ix} className="gen"><input type="checkbox" checked={sel.has(ix)} onChange={(e) => toggle(ix, e.target.checked)} />
          <span className="tg">{tag} {ix + 1}</span><span className="ttl">{it.title}</span></div>))}
      {assignRow}
      <div className="inline-note">Parent linked to {issue.key} · marker label applied.</div>
    </>);
  };

  return (
    <div className="modal-root">
      <div className="sheet">
        <div className="sheet-head"><h2>{TITLES[kind]}{issue && <span className="k"> {issue.key}</span>}</h2>
          <div className="right"><button className="icon-btn" onClick={onClose}>✕</button></div></div>
        <div className="wiz">
          <ol className="stepper">{STEPS.map((s, idx) => (
            <li key={s} className={idx < step ? "done" : idx === step ? "on" : ""}><span className="dot">{idx < step ? "✓" : idx + 1}</span>{s}</li>))}</ol>
          <div className="wiz-body">{[details, instructions, draftStep, publish][step]()}</div>
        </div>
        <div className="wiz-foot">
          {err && <span className="err" style={{ marginRight: 10 }}>Requirement must be at least 5 characters</span>}
          <button className="btn" onClick={onClose}>Cancel</button>
          {step > 0 && <button className="btn" onClick={() => setStep(step - 1)}>Back</button>}
          {step < 3
            ? <button className="btn primary" disabled={step === 2 && !draft} onClick={next}>Next</button>
            : <button className="btn primary" disabled={busy} onClick={finish}>{busy ? "Working…" : kind === "polish" ? "Approve & Sync" : "Create in Jira"}</button>}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Batch Polish (Feature 5) ---------------- */
function Batch({ keys, db, onClose, onApply }) {
  const find = (k) => [...db.epics, ...db.features, ...db.stories].find((i) => i.key === k);
  const [rows, setRows] = useState(() => Object.fromEntries(keys.map((k) => [k, { s: "q", t: "Queued" }])));
  const [running, setRunning] = useState(false);
  const [failed, setFailed] = useState([]);
  const [done, setDone] = useState(0);
  const run = async () => {
    setRunning(true);
    const ok = [], bad = [];
    for (let n = 0; n < keys.length; n++) {
      const k = keys[n];
      setRows((r) => ({ ...r, [k]: { s: "r", t: "Polishing…" } }));
      await sleep(600);
      const fail = (n + 1) % 4 === 0; // deterministic mock failure
      fail ? bad.push(k) : ok.push(k);
      setRows((r) => ({ ...r, [k]: fail ? { s: "f", t: "Failed — schema validation" } : { s: "d", t: `Synced ✓ ${find(k).score} → 5` } }));
      setDone(n + 1);
    }
    onApply(ok); setFailed(bad);
  };
  return (
    <Sheet narrow title="Batch Polish" sub={`${keys.length} issues · max 10`} onClose={onClose}
      body={<div style={{ padding: "18px 20px" }}>
        <div className="bar"><i style={{ width: Math.round((done / keys.length) * 100) + "%" }} /></div>
        <div className="muted" style={{ fontSize: 12.5, marginBottom: 12 }}>{done ? `${done} of ${keys.length} processed${failed.length ? ` · ${failed.length} failed` : ""}` : "Waiting to start…"}</div>
        {keys.map((k) => (
          <div key={k} className="batch-row"><b>{k}</b>
            <span className="muted" style={{ fontSize: 12.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "46%" }}>{find(k).summary}</span>
            <span className={"stt " + rows[k].s}>{rows[k].t}</span></div>))}
      </div>}
      foot={<><button className="btn" onClick={onClose}>Close</button>
        {failed.length > 0
          ? <button className="btn primary" onClick={() => { onApply(failed); onClose(); }}>Retry failed ({failed.length})</button>
          : <button className="btn primary" disabled={running} onClick={run}>{running ? (done === keys.length ? "Done ✓" : "Running…") : "Run Batch Polish"}</button>}</>} />
  );
}

/* ---------------- Design Import (Feature 6) ---------------- */
function Thumb({ id, w = 250 }) {
  const P = {
    "scr-login": <><rect x="95" y="34" width="110" height="110" rx="8" fill="#fff" stroke="#D7DAEC" /><rect x="107" y="48" width="86" height="12" rx="3" fill="#D7DAEC" /><rect x="107" y="66" width="86" height="12" rx="3" fill="#D7DAEC" /><rect x="107" y="104" width="86" height="14" rx="7" fill="#6459E8" /></>,
    "scr-queue": <><rect x="12" y="28" width="276" height="16" rx="4" fill="#fff" stroke="#D7DAEC" /><rect x="12" y="52" width="276" height="98" rx="6" fill="#fff" stroke="#D7DAEC" />{[0, 1, 2, 3, 4].map((r) => <rect key={r} x="20" y={74 + r * 15} width="260" height="7" rx="3.5" fill={r % 2 ? "#EDEFF8" : "#F6F7FC"} />)}</>,
    "scr-detail": <><rect x="12" y="28" width="170" height="122" rx="6" fill="#fff" stroke="#D7DAEC" /><rect x="192" y="28" width="96" height="58" rx="6" fill="#fff" stroke="#D7DAEC" /><rect x="192" y="94" width="46" height="18" rx="9" fill="#12A150" /><rect x="242" y="94" width="46" height="18" rx="9" fill="#fff" stroke="#E5484D" /></>,
    "scr-upload": <><rect x="30" y="40" width="240" height="80" rx="8" fill="#fff" stroke="#6459E8" strokeDasharray="6 4" /><rect x="186" y="128" width="70" height="14" rx="4" fill="#6459E8" /></>,
    "scr-exceptions": <><rect x="12" y="52" width="276" height="98" rx="6" fill="#fff" stroke="#D7DAEC" />{[0, 1, 2, 3, 4].map((r) => <rect key={r} x="20" y={62 + r * 17} width="180" height="8" rx="4" fill="#EDEFF8" />)}</>,
    "scr-dashboard": <>{[0, 1, 2, 3].map((c) => <rect key={c} x={12 + c * 70} y="28" width="62" height="36" rx="6" fill="#fff" stroke="#D7DAEC" />)}<rect x="12" y="72" width="176" height="78" rx="6" fill="#fff" stroke="#D7DAEC" /><rect x="196" y="72" width="92" height="78" rx="6" fill="#fff" stroke="#D7DAEC" /></>,
  };
  return (
    <svg viewBox="0 0 300 165" width={w} height={Math.round(w * 0.55)} preserveAspectRatio="xMidYMid slice" style={{ display: "block" }}>
      <rect width="300" height="165" fill="#EDEFF8" /><rect width="300" height="20" fill="#141833" /><circle cx="10" cy="10" r="3.5" fill="#6459E8" />{P[id]}
    </svg>
  );
}

function DesignImport({ onPublish, goStories, toast }) {
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(new Set());
  const [specs, setSpecs] = useState(null);
  const [stories, setStories] = useState(null);
  const [keys, setKeys] = useState([]);
  const LBL = ["Connect", "Select screens", "Analyze", "Compose stories", "Publish"];

  const connect = async () => { setBusy(true); await sleep(900); setBusy(false); setStep(2); toast("Figma connected", "6 frames found", "ok"); };
  const analyze = async () => {
    setStep(3); setSpecs(null);
    setSpecs(await MOCK_AI.analyzeScreens(SCREENS.filter((s) => sel.has(s.id))));
  };
  const publish = async () => {
    setBusy(true); await sleep(1100);
    setKeys(onPublish(stories)); setBusy(false); setStep(5);
  };
  const reset = () => { setStep(1); setSel(new Set()); setSpecs(null); setStories(null); };
  const tgl = (id) => { const s = new Set(sel); s.has(id) ? s.delete(id) : s.add(id); setSel(s); };

  return (
    <>
      <div className="page-head"><div><h1>Design Import</h1><p>Figma screens ➜ sprint-ready Jira Stories. <b>Stories only</b> in v1.</p></div></div>
      <div className="fstep">{LBL.map((s, ix) => (
        <div key={s} className={"s " + (step === ix + 1 ? "on" : step > ix + 1 ? "done" : "")}><span className="n">{step > ix + 1 ? "✓" : ix + 1}</span>{s}</div>))}</div>

      {step === 1 && <div className="card"><div className="pad">
        <h3 style={{ margin: "0 0 4px" }}>Connect Figma</h3>
        <label className="f">Figma file URL</label><input type="text" defaultValue="https://figma.com/file/SF-PAYOPS-Demo/Payments-Ops" />
        <label className="f">Personal access token</label><input type="password" defaultValue="••••••••••••" />
        <div style={{ marginTop: 14 }}><button className="btn primary" disabled={busy} onClick={connect}>{busy ? "Connecting…" : "Connect"}</button></div>
      </div></div>}

      {step === 2 && <>
        <div className="page-head"><div><h1 style={{ fontSize: 16 }}>Select screens to import</h1></div>
          <div className="actions"><button className="btn primary" disabled={!sel.size} onClick={analyze}>✨ Analyze {sel.size} screens</button></div></div>
        <div className="screens">{SCREENS.map((s) => (
          <div key={s.id} className={"screen " + (sel.has(s.id) ? "on" : "")} onClick={() => tgl(s.id)}>
            <span className="tick">✓</span><div className="thumb"><Thumb id={s.id} /></div><div className="cap">{s.name}</div></div>))}</div>
      </>}

      {step === 3 && (specs ? <>
        <div className="page-head"><div><h1 style={{ fontSize: 16 }}>Screen analysis ({specs.length})</h1></div>
          <div className="actions"><button className="btn primary" onClick={() => { setStories(MOCK_AI.composeStories(specs)); setStep(4); }}>Compose {specs.length} Stories ➜</button></div></div>
        {specs.map((sp) => (
          <div key={sp.id} className="spec"><h4>{sp.title}</h4>
            <div className="kv"><b>Elements:</b> {sp.elements.join(" · ")}</div>
            <div className="kv"><b>Validations:</b> {sp.validations.join(" · ")}</div>
            <div className="kv"><b>States:</b> {sp.states.join(" · ")}</div></div>))}
      </> : <div className="center-state"><div className="spin" /><b>Analyzing {sel.size} screens…</b>Simulated vision call.</div>)}

      {step === 4 && <>
        <div className="page-head"><div><h1 style={{ fontSize: 16 }}>Compose stories ({stories.length})</h1></div>
          <div className="actions"><button className="btn" onClick={() => setStep(3)}>Back</button>
            <button className="btn primary" disabled={busy} onClick={publish}>{busy ? "Creating in Jira…" : `Publish ${stories.length} Stories ➜`}</button></div></div>
        {stories.map((s, ix) => (
          <div key={ix} className="story-card"><div className="sh">
            <div className="thumbsm"><Thumb id={s.screenId} w={74} /></div><b style={{ flex: 1 }}>{s.title}</b><span className="muted">{s.points} pts</span></div>
            <div className="sb"><div style={{ fontWeight: 650 }}>{s.story}</div><pre>{s.ac}</pre></div></div>))}
      </>}

      {step === 5 && <div className="center-state"><div style={{ fontSize: 34 }}>✅</div>
        <b>{keys.length} Stories created in PAYOPS</b>Keys: {keys.join(", ")}
        <div style={{ marginTop: 16 }}><button className="btn primary" onClick={reset}>Start another import</button> <button className="btn" onClick={goStories}>View in Stories ➜</button></div></div>}
    </>
  );
}

/* ---------------- App shell + Finder (Feature 1) ---------------- */
export default function StoryForge() {
  const [db, setDb] = useState(INITIAL_DB);
  const [module, setModule] = useState("epics");
  const [sel, setSel] = useState(new Set());
  const [filters, setFilters] = useState({ status: "", assignee: "" });
  const [jql, setJql] = useState("");
  const [menu, setMenu] = useState(null);
  const [modal, setModal] = useState(null); // {type, key?, kind?}
  const [toasts, setToasts] = useState([]);
  const tid = useRef(0);

  const toast = (title, sub, kind = "") => {
    const id = ++tid.current;
    setToasts((t) => [...t, { id, title, sub, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4600);
  };
  useEffect(() => { toast("Prototype ready", "Try: Epics → ⋮ → Polish with AI, or Design Import"); }, []); // eslint-disable-line
  useEffect(() => { const h = () => setMenu(null); document.addEventListener("click", h); return () => document.removeEventListener("click", h); }, []);

  const all = [...db.epics, ...db.features, ...db.stories];
  const find = (k) => all.find((i) => i.key === k);
  const go = (m) => { setModule(m); setSel(new Set()); setJql(""); setFilters({ status: "", assignee: "" }); };
  const patch = (keys, fn) => setDb((d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.map((i) => (keys.includes(i.key) ? fn(i) : i))])));

  const list = module === "figma" ? [] : db[module].filter((i) => (!filters.status || i.status === filters.status) && (!filters.assignee || i.assignee === filters.assignee));
  const close = () => setModal(null);

  /* publish side-effects (mock Jira writes) */
  const applyWizard = ({ kind, issue, draft, sel: picked, assignee, label, fields }) => {
    if (kind === "polish") {
      patch([issue.key], (i) => ({
        ...i, before: i.score, score: 5, marker: label,
        summary: fields.summary ? draft.summary : i.summary,
        fields: { ...(i.fields || {}), ...Object.fromEntries(["description", "successCriteria", "value"].filter((k) => fields[k]).map((k) => [k, draft[k]])) },
      }));
      toast(issue.key + " synced to Jira", `Health Score ${issue.score} → 5 · label '${label}'`, "ok");
    } else if (kind === "createEpic") {
      const key = nextKey(db.epics);
      setDb((d) => ({ ...d, epics: [{ key, type: "Epic", status: "Backlog", assignee: assignee || "Unassigned", updated: NOW, score: 5, marker: label, summary: draft.title, fields: draft }, ...d.epics] }));
      toast(key + " created in Jira", "Epic · Score 5/5", "ok");
    } else {
      const target = kind === "split" ? "features" : "stories";
      const items = draft.filter((_, ix) => picked.has(ix));
      setDb((d) => {
        let acc = d[target];
        items.forEach((it) => { acc = [{ key: nextKey(acc), type: TYPE_OF[target], status: "Backlog", assignee: assignee || "Unassigned", updated: NOW, score: 5, marker: label, summary: kind === "split" ? it.title : it.story, fields: it }, ...acc]; });
        return { ...d, [target]: acc };
      });
      toast(`${items.length} ${TYPE_OF[target]}s created in Jira`, `parent: ${issue.key} · label '${label}'`, "ok");
    }
    close(); setSel(new Set());
  };

  const publishFigma = (stories) => {
    let acc = db.stories; const keys = [];
    stories.forEach((s) => { const key = nextKey(acc); keys.push(key); acc = [{ key, type: "Story", status: "Backlog", assignee: "Unassigned", updated: NOW, score: 5, marker: "ai-draft", summary: s.story, fields: s }, ...acc]; });
    setDb((d) => ({ ...d, stories: acc }));
    toast(stories.length + " Stories created in Jira", "thumbnails attached · Figma links embedded", "ok");
    return keys;
  };

  const batchKeys = Array.from(sel).slice(0, 10);
  const allSel = list.length > 0 && list.every((i) => sel.has(i.key));

  return (
    <div className="sf">
      <style>{CSS}</style>
      <div className="subbar">
        <div className="logo"><span className="mark" />StoryForge <small>AI Backlog Studio</small></div>
        <span className="chip dark">Project: <b>PAYOPS</b> · Payments Operations</span>
        <span style={{ flex: 1 }} />
        <button className="chip dark" onClick={() => setModal({ type: "conn" })}><span className="ok">●</span> Connections</button>
        <button className="chip dark" onClick={() => setModal({ type: "tpl" })}>Templates</button>
      </div>

      <div className="shell">
        <nav className="rail">
          <div className="grp">Jira Finder</div>
          {[["epics", "▣", "Epics"], ["features", "◇", "Features"], ["stories", "☐", "Stories"]].map(([id, ico, label]) => (
            <div key={id} className={"rail-item " + (module === id ? "on" : "")} onClick={() => go(id)}>
              <span className="ico">{ico}</span>{label}<span className="badge">{db[id].length}</span></div>))}
          <div className="grp">New from design</div>
          <div className={"rail-item " + (module === "figma" ? "on" : "")} onClick={() => go("figma")}><span className="ico">⬚</span>Design Import</div>
          <div className="grp">Library</div>
          <div className="rail-item" onClick={() => setModal({ type: "tpl" })}><span className="ico">⌘</span>Template Library</div>
          <div className="rail-item" onClick={() => setModal({ type: "conn" })}><span className="ico">⚙</span>Connections<span className="badge">2</span></div>
        </nav>

        <main className="main">
          {module === "figma" ? <DesignImport onPublish={publishFigma} goStories={() => go("stories")} toast={toast} /> : (<>
            <div className="page-head">
              <div><h1>{module[0].toUpperCase() + module.slice(1)} · Jira Finder</h1><p>Find backlog items, check their <b>Backlog Health Score</b>, then Polish or decompose them.</p></div>
              <div className="actions">
                <button className="btn" onClick={() => setModal({ type: "query" })}>⌘ Query Builder</button>
                {module === "epics" ? <button className="btn primary" onClick={() => setModal({ type: "wiz", kind: "createEpic" })}>＋ Create Epic</button>
                  : <span className="btn" style={{ cursor: "default" }}>＋ Create — via decomposition</span>}
              </div>
            </div>
            {jql && <div className="jql"><span className="q">{jql}</span><button className="x" onClick={() => { setJql(""); setFilters({ status: "", assignee: "" }); }}>✕ clear</button></div>}
            <div className="card">
              <div className="toolbar">
                <label style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600, fontSize: 13 }}>
                  <input type="checkbox" checked={allSel} onChange={(e) => setSel(e.target.checked ? new Set(list.map((i) => i.key)) : new Set())} /> Select all</label>
                <button className="btn sm" disabled={!sel.size} onClick={() => setModal({ type: "batch" })}>✨ Batch Polish ({Math.min(sel.size, 10)}/10)</button>
                {sel.size > 10 && <span className="muted" style={{ fontSize: 12.5 }}>max 10 per run</span>}
                <div className="right"><span className="muted" style={{ fontSize: 12.5 }}>{list.length} of {db[module].length} issues · project <b>PAYOPS</b></span></div>
              </div>
              {list.length ? (
                <table className="grid">
                  <thead><tr><th /><th>Key</th><th>Summary</th><th>Status</th><th>Assignee</th><th>Updated</th><th>Health Score</th><th>Marker</th><th /></tr></thead>
                  <tbody>{list.map((i) => (
                    <tr key={i.key} className={sel.has(i.key) ? "sel" : ""}>
                      <td><input type="checkbox" checked={sel.has(i.key)} onChange={(e) => { const s = new Set(sel); e.target.checked ? s.add(i.key) : s.delete(i.key); setSel(s); }} /></td>
                      <td><a href="#" className="key" onClick={(e) => { e.preventDefault(); setModal({ type: "score", key: i.key }); }}>{i.key}</a></td>
                      <td className="sum" title={i.summary}>{i.summary}</td>
                      <td><span className={statusCls(i.status)}>{i.status}</span></td>
                      <td>{i.assignee}</td><td className="muted">{i.updated}</td>
                      <td><ScoreChip i={i} onOpen={(k) => setModal({ type: "score", key: k })} /></td>
                      <td>{i.marker ? <span className="mk">{i.marker}</span> : <span className="muted">—</span>}</td>
                      <td className="row-act">
                        <button className="icon-btn" onClick={(e) => { e.stopPropagation(); setMenu(menu === i.key ? null : i.key); }}>⋮</button>
                        <div className={"menu " + (menu === i.key ? "show" : "")}>
                          <div className="head">{i.key}</div>
                          <button onClick={() => setModal({ type: "score", key: i.key })}>🎯 Open scorecard</button>
                          <button onClick={() => setModal({ type: "wiz", kind: "polish", key: i.key })}>✨ Polish with AI</button>
                          {i.type === "Epic" && <button onClick={() => setModal({ type: "wiz", kind: "split", key: i.key })}>Split ➜ Features</button>}
                          {i.type === "Feature" && <button onClick={() => setModal({ type: "wiz", kind: "stories", key: i.key })}>✦ Break down ➜ Stories</button>}
                          <div className="sep" />
                          <button onClick={() => toast("Opening " + i.key + " in Jira…", "(mock)")}>↗ View in Jira</button>
                        </div>
                      </td>
                    </tr>))}</tbody>
                </table>
              ) : <div className="center-state"><b>No issues match this query</b>Adjust the Query Builder filters or clear the JQL chip.</div>}
            </div>
          </>)}
        </main>
      </div>

      {modal?.type === "query" && <QueryBuilder tName={TYPE_OF[module]} filters={filters} onClose={close}
        onApply={(f, q) => { setFilters(f); setJql(q); close(); toast("Query applied", q, "ok"); }} />}
      {modal?.type === "score" && <Scorecard issue={find(modal.key)} onClose={close} onPolish={(k) => setModal({ type: "wiz", kind: "polish", key: k })} />}
      {modal?.type === "wiz" && <Wizard key={modal.kind + modal.key} kind={modal.kind} issue={modal.key ? find(modal.key) : null} db={db}
        onClose={close} onDone={applyWizard} toast={toast} openScore={(k) => setModal({ type: "score", key: k })} />}
      {modal?.type === "batch" && <Batch keys={batchKeys} db={db} onClose={() => { close(); setSel(new Set()); }}
        onApply={(ks) => patch(ks, (i) => ({ ...i, before: i.score, score: 5, marker: "ai-polished" }))} />}
      {modal?.type === "conn" && <Sheet narrow title="Connections" sub="mock — no credentials stored" onClose={close}
        body={<div style={{ padding: "18px 20px" }}>
          {[["Jira Cloud", "acme-payments.atlassian.net"], ["Figma", "figma.com/file/SF-PAYOPS-Demo"]].map(([n, v]) => (
            <div key={n} className="card" style={{ marginBottom: 12 }}><div className="pad"><b>{n}</b> <span className="pill good" style={{ float: "right" }}>Connected ●</span>
              <label className="f">Site / file</label><input type="text" readOnly value={v} />
              <label className="f">Token</label><input type="password" readOnly value="••••••••••••" /></div></div>))}
        </div>}
        foot={<><button className="btn" onClick={close}>Close</button><button className="btn primary" onClick={() => { close(); toast("Connection test passed", "(mock)", "ok"); }}>Test connections</button></>} />}
      {modal?.type === "tpl" && <Sheet narrow title="Template Library" sub="saved AI Instructions" onClose={close}
        body={<div style={{ padding: "18px 20px" }}>{[["Refine — Problem / Solution / Scope", "Best for Epics.", "128×"], ["Gherkin acceptance criteria", "Best for Stories.", "96×"], ["Compliance-heavy items", "Adds audit and retention statements.", "41×"], ["Concise summary pass", "Rewrites only the Summary.", "77×"]].map((t) => (
          <div key={t[0]} className="gen"><span className="tg">⌘</span><span className="ttl">{t[0]}<span className="sub">{t[1]}</span></span><span className="muted" style={{ fontSize: 12 }}>Used {t[2]}</span></div>))}</div>}
        foot={<button className="btn" onClick={close}>Close</button>} />}

      <div className="toasts">{toasts.map((t) => (
        <div key={t.id} className={"toast " + t.kind}><span>{t.kind === "ok" ? "✅" : t.kind === "err" ? "⛔" : "ℹ️"}</span><span><b>{t.title}</b>{t.sub}</span></div>))}</div>
    </div>
  );
}

/* ---------------- styles (scoped under .sf) ---------------- */
const CSS = `
.sf{--rail:#0f172a;--bg:#0b1329;--card:#1e293b;--panel:#0f172a;--deep:#020617;--line:#334155;--ink:#f8fafc;--text:#cbd5e1;--muted:#94a3b8;
--accent:#0284c7;--sky:#38bdf8;--accent-soft:#0369a133;--good:#34d399;--good-soft:#10b98120;--warn:#f59e0b;--warn-soft:#f59e0b20;--bad:#f87171;--bad-soft:#ef444420;--info:#38bdf8;--info-soft:#0284c720;--shadow:0 20px 45px rgba(0,0,0,.7);
font:14px/1.5 Inter,"Segoe UI",system-ui,sans-serif;background:var(--bg);color:var(--text);height:calc(100vh - 80px);overflow-y:auto}
.sf *{box-sizing:border-box} .sf button{font:inherit;cursor:pointer} .sf a{color:var(--sky)}
.sf .muted{color:var(--muted)} .sf .mono{font-family:ui-monospace,Consolas,monospace;font-size:12.5px}
.sf h1,.sf h2,.sf h3,.sf h4,.sf b{color:var(--ink)}
.sf .subbar{display:flex;align-items:center;gap:14px;padding:10px 18px;background:#091122;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:40}
.sf .logo{display:flex;align-items:center;gap:9px;font-weight:700;color:var(--sky)}
.sf .logo .mark{width:18px;height:18px;border-radius:5px;background:linear-gradient(135deg,#0284c7,#38bdf8);transform:rotate(45deg)}
.sf .logo small{font-weight:500;color:var(--muted);font-size:11px;border:1px solid var(--line);border-radius:20px;padding:1px 8px}
.sf .chip{display:inline-flex;align-items:center;gap:7px;border-radius:6px;padding:6px 12px;font-size:12.5px;font-weight:600}
.sf .chip.dark{background:linear-gradient(135deg,#1e293b,#0f172a);color:var(--ink);border:1px solid var(--sky)} .sf .chip.dark .ok{color:var(--good)}
.sf .shell{display:flex;min-height:calc(100% - 52px)}
.sf .rail{width:210px;background:var(--panel);border-right:1px solid var(--line);padding:14px 10px;flex:0 0 210px}
.sf .rail .grp{font-size:10.5px;letter-spacing:1.2px;color:#64748b;text-transform:uppercase;margin:14px 10px 6px}
.sf .rail-item{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:6px;color:var(--text);cursor:pointer;margin-bottom:2px;user-select:none;font-weight:500;font-size:13px}
.sf .rail-item:hover{background:var(--card)} .sf .rail-item.on{background:var(--card);color:var(--sky);font-weight:700;box-shadow:inset 3px 0 0 var(--sky)}
.sf .rail-item .badge{margin-left:auto;background:#0b1329;color:var(--muted);font-size:11px;border-radius:10px;padding:0 7px;border:1px solid var(--line)}
.sf .main{flex:1;padding:18px 22px 40px;min-width:0}
.sf .page-head{display:flex;align-items:flex-start;gap:14px;margin-bottom:14px}
.sf .page-head h1{font-size:19px;margin:0 0 3px} .sf .page-head p{margin:0;color:var(--muted);font-size:13px}
.sf .actions{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap}
.sf .btn{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:6px;padding:7px 14px;font-weight:600;font-size:13px;display:inline-flex;gap:7px;align-items:center}
.sf .btn:hover{border-color:var(--sky)} .sf .btn.primary{background:var(--accent);border-color:var(--accent);color:#fff} .sf .btn.primary:hover{background:#0369a1}
.sf .btn:disabled{opacity:.5;cursor:not-allowed} .sf .btn.sm{padding:5px 10px;font-size:12.5px}
.sf .icon-btn{border:0;background:transparent;border-radius:6px;width:28px;height:28px;color:var(--muted)} .sf .icon-btn:hover{background:var(--line);color:var(--ink)}
.sf .card{background:var(--card);border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.35)} .sf .card .pad{padding:14px 16px}
.sf .toolbar{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--line);flex-wrap:wrap;background:#091122;border-radius:10px 10px 0 0} .sf .toolbar .right{margin-left:auto}
.sf table.grid{width:100%;border-collapse:collapse}
.sf table.grid th{text-align:left;font-size:11.5px;text-transform:uppercase;letter-spacing:.6px;color:var(--muted);padding:9px 12px;border-bottom:1px solid var(--line);background:#091122;white-space:nowrap}
.sf table.grid td{padding:10px 12px;border-bottom:1px solid #263449;vertical-align:middle} .sf table.grid tr:hover td{background:#243249} .sf table.grid tr.sel td{background:var(--accent-soft)}
.sf .sum{max-width:420px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap} .sf .key{font-weight:700;text-decoration:none}
.sf .row-act{position:relative;text-align:right}
.sf .st{display:inline-block;border-radius:20px;padding:2px 10px;font-size:12px;font-weight:600;white-space:nowrap}
.sf .st-Backlog{background:#47556955;color:var(--text)} .sf .st-Discovery{background:#8b5cf630;color:#c4b5fd} .sf .st-InProgress{background:var(--info-soft);color:var(--sky)} .sf .st-ReadyforDev{background:#14b8a630;color:#5eead4} .sf .st-Accepted{background:var(--good-soft);color:var(--good)}
.sf .score{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line);border-radius:20px;padding:2px 10px 2px 4px;font-weight:700;font-size:12.5px;cursor:pointer}
.sf .score .ring{width:20px;height:20px} .sf .score.lo{border-color:#ef444466;background:var(--bad-soft);color:var(--bad)} .sf .score.md{border-color:#f59e0b66;background:var(--warn-soft);color:var(--warn)} .sf .score.hi{border-color:#10b98166;background:var(--good-soft);color:var(--good)}
.sf .delta{font-size:11.5px;color:var(--muted);margin-left:6px}
.sf .mk{display:inline-block;font-size:11.5px;border-radius:4px;padding:1px 7px;background:var(--accent-soft);color:var(--sky);border:1px solid #0284c7;font-family:ui-monospace,Consolas,monospace}
.sf .menu{position:absolute;right:6px;top:30px;background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:var(--shadow);min-width:200px;padding:6px;display:none;z-index:30;text-align:left} .sf .menu.show{display:block}
.sf .menu button{display:flex;gap:9px;width:100%;border:0;background:none;padding:8px 12px;border-radius:5px;font-size:13px;text-align:left;color:var(--text)} .sf .menu button:hover{background:var(--card);color:var(--sky)}
.sf .menu .sep{height:1px;background:var(--line);margin:4px 2px} .sf .menu .head{font-size:11px;color:var(--muted);padding:5px 10px 2px;text-transform:uppercase}
.sf .jql{display:flex;gap:8px;align-items:center;margin-bottom:12px} .sf .jql .q{background:var(--deep);color:var(--sky);border:1px solid var(--line);border-radius:6px;padding:5px 10px;font:12px ui-monospace,Consolas,monospace} .sf .jql .x{border:0;background:none;color:var(--sky);font-weight:700}
.sf .modal-root{position:fixed;inset:0;background:rgba(0,0,0,.8);backdrop-filter:blur(5px);z-index:10010;padding:34px 16px;overflow:auto}
.sf .sheet{background:var(--panel);border:1px solid var(--sky);border-radius:12px;box-shadow:var(--shadow);max-width:1060px;margin:0 auto;overflow:hidden} .sf .sheet.narrow{max-width:640px}
.sf .sheet-head{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--line)} .sf .sheet-head h2{font-size:16px;margin:0;color:var(--sky)} .sf .sheet-head .k{color:var(--muted);font-weight:600} .sf .sheet-head .right{margin-left:auto}
.sf .wiz{display:flex;min-height:430px} .sf .stepper{width:222px;border-right:1px solid var(--line);background:#091122;padding:18px 14px;flex:0 0 222px;margin:0}
.sf .stepper li{list-style:none;display:flex;gap:11px;align-items:center;padding:9px 6px;color:var(--muted);font-weight:600;font-size:13px;border-radius:6px}
.sf .stepper .dot{width:22px;height:22px;border-radius:50%;background:var(--line);color:var(--text);display:grid;place-items:center;font-size:11.5px} .sf .stepper li.on{color:var(--sky);background:var(--card)} .sf .stepper li.on .dot{background:var(--accent);color:#fff} .sf .stepper li.done{color:var(--good)} .sf .stepper li.done .dot{background:var(--good-soft);color:var(--good)}
.sf .wiz-body{flex:1;padding:20px 22px;min-width:0;max-height:66vh;overflow:auto} .sf .wiz-foot{display:flex;gap:9px;justify-content:flex-end;align-items:center;padding:13px 18px;border-top:1px solid var(--line);background:#091122}
.sf h3{margin:0 0 4px;font-size:15px} .sf .hint{color:var(--muted);font-size:12.5px;margin:0 0 14px}
.sf label.f{display:block;font-size:12.5px;font-weight:700;color:var(--muted);margin:14px 0 5px}
.sf input[type=text],.sf input[type=password],.sf select,.sf textarea{width:100%;border:1px solid var(--line);border-radius:6px;padding:9px 11px;font:inherit;background:var(--deep);color:var(--ink)}
.sf input:focus,.sf select:focus,.sf textarea:focus{outline:none;border-color:var(--sky)} .sf textarea{min-height:96px}
.sf .row2{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.sf .checks{display:flex;flex-wrap:wrap;gap:9px} .sf .checks label{display:flex;gap:7px;align-items:center;border:1px solid var(--line);border-radius:6px;padding:7px 12px;font-weight:600;font-size:13px;cursor:pointer;background:var(--card)} .sf .checks label:has(input:checked){border-color:var(--sky);color:var(--sky);background:var(--accent-soft)}
.sf .radio-line{display:flex;gap:18px;flex-wrap:wrap} .sf .drop{border:1.5px dashed var(--line);border-radius:8px;padding:16px;text-align:center;color:var(--muted);background:var(--deep);cursor:pointer} .sf .drop b{color:var(--sky)}
.sf .filepill{display:inline-flex;background:var(--accent-soft);color:var(--sky);border-radius:6px;padding:3px 9px;font-size:12.5px;margin:6px 6px 0 0}
.sf .counter{font-size:11.5px;color:var(--muted);text-align:right;margin-top:3px} .sf .err{color:var(--bad);font-size:12.5px} .sf .inline-note{font-size:12.5px;color:var(--muted);margin-top:9px}
.sf .spin{width:34px;height:34px;border:3px solid var(--line);border-top-color:var(--sky);border-radius:50%;animation:sfsp 1s linear infinite;margin:0 auto 12px} @keyframes sfsp{to{transform:rotate(360deg)}}
.sf .center-state{text-align:center;padding:44px 10px;color:var(--muted)} .sf .center-state b{display:block;font-size:15px;margin-bottom:3px}
.sf .score-top{display:flex;gap:16px;align-items:center;flex-wrap:wrap} .sf .gauge{position:relative;width:96px;height:96px} .sf .gauge .val{position:absolute;inset:0;display:grid;place-items:center;font-size:30px;font-weight:800;color:var(--ink)}
.sf .metric{text-align:center;padding:4px 14px;border-left:1px solid var(--line)} .sf .metric b{display:block;font-size:21px} .sf .metric span{font-size:12px;color:var(--muted)}
.sf .pill{border-radius:20px;padding:3px 12px;font-size:12px;font-weight:700;border:1px solid} .sf .pill.bad{color:var(--bad);background:var(--bad-soft);border-color:#ef444466} .sf .pill.warn{color:var(--warn);background:var(--warn-soft);border-color:#f59e0b66} .sf .pill.good{color:var(--good);background:var(--good-soft);border-color:#10b98166}
.sf .fb{border-left:3px solid var(--line);background:var(--card);border-radius:0 6px 6px 0;padding:10px 13px;margin-top:10px} .sf .fb .pt{float:right;font-weight:800;color:var(--ink)} .sf .fb p{margin:5px 0 0;font-size:13px;color:var(--muted)} .sf .fb.ok{border-color:var(--good)} .sf .fb.mid{border-color:var(--warn)} .sf .fb.no{border-color:var(--bad)}
.sf .rubric{border:1px solid var(--line);border-radius:8px;padding:12px 14px;margin-top:12px;font-size:13px;background:var(--card)} .sf .rubric table{width:100%;border-collapse:collapse;margin-top:8px} .sf .rubric td,.sf .rubric th{border-bottom:1px solid var(--line);padding:6px 8px;text-align:left;font-size:12.5px}
.sf .formula{font:12.5px ui-monospace,Consolas,monospace;background:var(--deep);color:var(--sky);border:1px solid var(--line);border-radius:6px;padding:8px 11px;margin-top:9px}
.sf .link-btn{border:0;background:none;color:var(--sky);font-weight:700;padding:0}
.sf .diff-head{display:flex;align-items:center;gap:9px;margin-bottom:12px} .sf .seg{display:inline-flex;border:1px solid var(--line);border-radius:6px;overflow:hidden} .sf .seg button{border:0;background:var(--card);padding:6px 13px;font-size:12.5px;font-weight:700;color:var(--muted)} .sf .seg button.on{background:var(--accent);color:#fff}
.sf .diff-sec{margin-bottom:16px} .sf .diff-grid{display:grid;gap:14px} .sf .diff-col h4{margin:0 0 7px;font-size:13px}
.sf .diff-col .body{border-radius:8px;padding:12px 14px;font-size:13px;white-space:pre-wrap;border:1px solid} .sf .diff-col.cur .body{background:#ef444414;border-color:#ef444455;color:#fca5a5} .sf .diff-col.inc .body{background:#10b98114;border-color:#10b98155;color:#6ee7b7}
.sf .diff-col .tag{font-size:11px;border-radius:4px;padding:1px 7px;font-weight:700} .sf .diff-col.cur .tag{background:#ef444430;color:#fca5a5} .sf .diff-col.inc .tag{background:#10b98130;color:#6ee7b7}
.sf .chip-delta{font-size:11.5px;font-weight:800;border-radius:5px;padding:1px 7px;background:var(--good-soft);color:var(--good);margin-left:auto}
.sf .gen{border:1px solid #10b98144;background:#10b98110;border-radius:8px;padding:11px 13px;margin-bottom:9px;display:flex;gap:11px;align-items:flex-start;color:var(--text)}
.sf .gen .tg{border:1px solid #10b98166;background:var(--panel);color:var(--good);border-radius:20px;font-size:11.5px;font-weight:700;padding:1px 9px} .sf .gen .ttl{font-weight:650;font-size:13.5px;flex:1;color:var(--ink)} .sf .gen .sub{display:block;font-weight:400;color:var(--muted);font-size:12.5px;margin-top:4px;white-space:pre-wrap}
.sf .batch-row{display:flex;gap:11px;align-items:center;border:1px solid var(--line);background:var(--card);border-radius:8px;padding:9px 12px;margin-bottom:8px} .sf .stt{margin-left:auto;font-size:12.5px;font-weight:700} .sf .stt.q{color:var(--muted)} .sf .stt.r{color:var(--sky)} .sf .stt.d{color:var(--good)} .sf .stt.f{color:var(--bad)}
.sf .bar{height:8px;border-radius:6px;background:var(--line);overflow:hidden;margin:12px 0 4px} .sf .bar i{display:block;height:100%;background:var(--sky);transition:width .35s}
.sf .fstep{display:flex;margin-bottom:18px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 8px} .sf .fstep .s{flex:1;text-align:center;font-size:12.5px;font-weight:700;color:var(--muted)} .sf .fstep .n{width:26px;height:26px;border-radius:50%;background:var(--line);display:grid;place-items:center;margin:0 auto 5px;font-size:12px;color:var(--text)} .sf .fstep .on{color:var(--sky)} .sf .fstep .on .n{background:var(--accent);color:#fff} .sf .fstep .done{color:var(--good)} .sf .fstep .done .n{background:var(--good-soft);color:var(--good)}
.sf .screens{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px} .sf .screen{border:2px solid var(--line);border-radius:10px;overflow:hidden;background:var(--card);cursor:pointer;position:relative} .sf .screen.on{border-color:var(--sky);box-shadow:0 0 12px rgba(56,189,248,.35)} .sf .screen .cap{padding:8px 11px;font-size:12.5px;font-weight:650;color:var(--ink)}
.sf .screen .tick{position:absolute;top:8px;right:8px;width:22px;height:22px;border-radius:50%;background:var(--panel);border:2px solid var(--line);display:grid;place-items:center;font-size:12px;color:transparent} .sf .screen.on .tick{background:var(--accent);border-color:var(--sky);color:#fff}
.sf .spec{border:1px solid var(--line);border-radius:8px;padding:12px 14px;margin-bottom:10px;background:var(--card)} .sf .spec h4{margin:0 0 4px} .sf .spec .kv{font-size:12.8px;color:var(--muted);margin-top:7px}
.sf .story-card{border:1px solid var(--line);border-radius:10px;background:var(--card);margin-bottom:11px;overflow:hidden} .sf .story-card .sh{display:flex;gap:10px;align-items:center;padding:11px 14px;border-bottom:1px solid var(--line);background:#091122} .sf .story-card .sb{padding:12px 14px;font-size:13px}
.sf .story-card pre{background:var(--deep);color:var(--sky);border:1px solid var(--line);border-radius:6px;padding:11px 13px;font:12.3px/1.55 ui-monospace,Consolas,monospace;overflow:auto;margin:8px 0 0} .sf .thumbsm{width:74px;height:46px;border-radius:6px;overflow:hidden;flex:0 0 74px}
.sf .toasts{position:fixed;right:18px;bottom:18px;z-index:10020;display:flex;flex-direction:column;gap:9px;max-width:400px}
.sf .toast{background:var(--card);color:var(--ink);border:1px solid var(--sky);border-radius:8px;padding:11px 15px;font-size:13px;box-shadow:var(--shadow);display:flex;gap:10px} .sf .toast.ok{border-color:#10b981;color:#6ee7b7} .sf .toast.err{border-color:#ef4444;color:#fca5a5} .sf .toast b{display:block}
@media (max-width:900px){.sf .wiz{flex-direction:column}.sf .stepper{width:auto;flex:none;display:flex;overflow:auto}}
`;
