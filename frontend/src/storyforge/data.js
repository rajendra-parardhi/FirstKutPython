/* =============================================================================
   [FEATURE 1] MOCK DATA — stands in for Jira Cloud (GET /rest/api/3/search).
   Everything here mirrors public/typ.html 1:1; nothing talks to a real API.
   ============================================================================= */

function epic104fields() {
  return {
    summary: "Merchant Refund Overhaul,Chargeback Rules,Wallet Sync (Off mode)",
    description:
      "[*]Merchant Refund Overhaul[*]\n\nThe refunds service handles captures and refunds on a single synchronous path. " +
      "This epic splits refunds into an orchestrated workflow so ops can track every state.\n\n" +
      "[*]Chargeback Rules[*]\n\nRule evaluation runs nightly in a batch job, so decisions are stale by the time " +
      "analysts review them.\n\n[*]Wallet Sync (Dormant mode)[*]\n\nWallet events are replayed from the nightly " +
      "file; the real-time listener is switched off pending UAT sign-off.",
    successCriteria:
      "All refund paths must be migrated with no revenue impact.\n\nThe goal is to fortify the refunds platform by " +
      "minimising break risk and fixing all Sev 1 defects before release.",
    value: "Not Found",
  };
}

function feature210fields() {
  return {
    summary: "Change Event: Refund Approval Workflow Phase 1",
    description:
      "The July release delivers refund submission, threshold routing, approver queues and dashboards for " +
      "Payments Operations. These capabilities replace manual spreadsheets for managing refunds above the " +
      "approval threshold.\n\nDETAILS:\n- Refund submission form and validation\n- Threshold-based routing rules\n" +
      "- Approver queue and reassignment\n- Operational reports (aging, approvals, exceptions)\n\n" +
      "Success Criteria:\nAll the Pre-production activities are done. Readiness plan well executed. Got consensus " +
      "on the Go Live.",
    successCriteria:
      "All the Pre-production activities are done. Readiness plan well executed. Got consensus on the Go Live. " +
      "Post-Production activities are planned.",
    value: "Eliminate manual refund spreadsheets, reduce operational risk, and improve efficiency.",
  };
}

/* Fresh copy per workspace mount (the prototype mutated one global DB). */
export function createDb() {
  return {
    epics: [
      {
        key: "PAYOPS-104", type: "Epic", status: "Discovery", assignee: "Patel, Dipesh",
        updated: "2026-10-28 16:58", score: 2, before: null, marker: "",
        summary: "Merchant Refund Overhaul,Chargeback Rules,Wallet Sync (Off mode)", fields: epic104fields(),
      },
      {
        key: "PAYOPS-101", type: "Epic", status: "In Progress", assignee: "Kaur, Simran",
        updated: "2026-10-21 09:46", score: 3, before: null, marker: "",
        summary: "Real-Time Ledger Streaming Enablement", fields: null,
      },
      {
        key: "PAYOPS-98", type: "Epic", status: "Accepted", assignee: "Unassigned",
        updated: "2026-10-14 22:47", score: 5, before: null, marker: "ai-polished",
        summary: "Dispute Evidence Portal Rollout", fields: null,
      },
      {
        key: "PAYOPS-95", type: "Epic", status: "Discovery", assignee: "Ahmed, Rasheed",
        updated: "2026-10-09 00:35", score: 4, before: null, marker: "",
        summary: "FX Reconciliation Batch Retirement", fields: null,
      },
    ],
    features: [
      {
        key: "PAYOPS-210", type: "Feature", status: "In Progress", assignee: "Kaur, Simran",
        updated: "2026-10-27 10:04", score: 3, before: null, marker: "",
        summary: "Refund Approval Workflow — Phase 1 (Deal workspace, routing, dashboards)", fields: feature210fields(),
      },
      {
        key: "PAYOPS-207", type: "Feature", status: "Discovery", assignee: "Patel, Dipesh",
        updated: "2026-10-24 10:44", score: 2, before: null, marker: "",
        summary: "Chargeback Evidence Vault with SLA Timers", fields: null,
      },
      {
        key: "PAYOPS-204", type: "Feature", status: "Accepted", assignee: "Ahmed, Rasheed",
        updated: "2026-10-18 12:04", score: 5, before: null, marker: "ai-polished",
        summary: "Wallet Sync Dormant-Mode Activation and Backlog Replay", fields: null,
      },
      {
        key: "PAYOPS-199", type: "Feature", status: "In Progress", assignee: "Kaur, Simran",
        updated: "2026-10-15 15:20", score: 4, before: null, marker: "",
        summary: "Ledger Event Streaming via Queue", fields: null,
      },
    ],
    stories: [
      {
        key: "PAYOPS-318", type: "Story", status: "Ready for Dev", assignee: "Chen, Erin",
        updated: "2026-10-29 11:20", score: 3, before: null, marker: "",
        summary: "As a disputes analyst, I want to submit a chargeback evidence pack, so that responses are filed before the network deadline",
        fields: null,
      },
      {
        key: "PAYOPS-315", type: "Story", status: "In Progress", assignee: "Chen, Erin",
        updated: "2026-10-26 14:31", score: 4, before: null, marker: "",
        summary: "As a refunds ops analyst, I want to approve refunds above threshold, so that high-value releases get a second review",
        fields: null,
      },
      {
        key: "PAYOPS-311", type: "Story", status: "Accepted", assignee: "Unassigned",
        updated: "2026-10-22 10:07", score: 5, before: null, marker: "ai-draft",
        summary: "As a finance controller, I want to view wallet sync exceptions, so that I can clear breaks before cutoff",
        fields: null,
      },
      {
        key: "PAYOPS-309", type: "Story", status: "Backlog", assignee: "Patel, Dipesh",
        updated: "2026-10-19 16:04", score: 1, before: null, marker: "",
        summary: "As a support agent, I want to cancel a pending refund, so that customers are not charged after a service promise",
        fields: null,
      },
    ],
  };
}

export const STATUSES = ["Backlog", "Discovery", "In Progress", "Ready for Dev", "Accepted"];
export const ASSIGNEES = ["Unassigned", "Patel, Dipesh", "Kaur, Simran", "Ahmed, Rasheed", "Chen, Erin"];

export const MODULES = [
  { id: "epics", ico: "▣", label: "Epics" },
  { id: "features", ico: "◇", label: "Features" },
  { id: "stories", ico: "☐", label: "Stories" },
  { id: "figma", ico: "⬚", label: "Design Import" },
];

/* Template Library (saved AI instruction sets) */
export const TEMPLATES = [
  {
    name: "Refine — Problem / Solution / Scope",
    desc: "Rewrites description into Context, Problem Statement, Scope Inclusions, Out of Scope. Best for Epics.",
    usage: "Used 128×",
  },
  {
    name: "Gherkin acceptance criteria",
    desc: "Forces Given/When/Then scenarios incl. validation and edge cases. Best for Stories.",
    usage: "Used 96×",
  },
  {
    name: "Compliance-heavy items",
    desc: "Adds audit, retention and control statements to success criteria. Used in regulated workflows.",
    usage: "Used 41×",
  },
  {
    name: "Concise summary pass",
    desc: "Only rewrites the Summary for a single clear action/purpose. Fastest, lowest-risk polish.",
    usage: "Used 77×",
  },
];

/* [FEATURE 2] scorecard feedback + rubric */
export const FEEDBACK = {
  bad: {
    Summary: "The summary lists multiple distinct initiatives rather than a single, concise action.",
    Description:
      "Details multiple initiatives with their own scope but no cohesive business value statement or constraints.",
    "Success Criteria":
      "Acceptance criteria are vague and too broad to be testable — they do not define what 'done' means.",
    "Value Statement": "Value statement is missing or does not articulate a measurable benefit.",
  },
  good: {
    Summary: "Concise and clearly expresses the purpose of the item.",
    Description: "Outlines business value, scope, constraints and background; details what will be delivered.",
    "Success Criteria": "Clear, testable criteria that cover the key scenarios and edge cases.",
    "Value Statement": "Articulates the key benefit and value proposition clearly.",
  },
};

export const RUBRIC = [
  ["Summary", "1: concise, clear action/purpose · 0: missing/vague", "1"],
  ["Description", "3: value, scope, constraints, background · 2: lacks detail · 1: vague · 0: missing", "3"],
  ["Acceptance Criteria / Success Criteria", "3: clear, testable, covers scenarios · 2: partial · 1: imprecise · 0: missing", "3"],
  ["Value Statement (Features only)", "1: clear articulation of value · 0: missing/vague", "1"],
];

/* [FEATURE 6] Design Import — 6 dummy Figma frames + their vision-model specs */
export const F_STEPS = ["Connect", "Select screens", "Analyze", "Compose stories", "Publish"];

export const SCREENS = [
  { id: "scr-login", name: "01 · Login & MFA" },
  { id: "scr-queue", name: "02 · Refund queue — list" },
  { id: "scr-detail", name: "03 · Refund detail — approve" },
  { id: "scr-upload", name: "04 · Evidence upload" },
  { id: "scr-exceptions", name: "05 · Wallet sync exceptions" },
  { id: "scr-dashboard", name: "06 · Approver dashboard" },
];

export const MOCK_SPECS = {
  "scr-login": {
    title: "Login & MFA challenge", role: "platform engineer",
    verb: "sign in with MFA and remember my device",
    benefit: "access is protected without repeated OTP prompts", scenario: "Successful MFA sign-in",
    when: "the OTP matches the issued code", then: "the user lands on the refunds queue within 2 seconds",
    empty: "No session — redirect to login",
    elements: ["email field", "password field", "6-digit OTP input", "remember-device toggle", "sign-in button"],
    validations: ["email format required", "OTP must be 6 digits", "3 failed attempts locks the account"],
    states: ["loading", "invalid credentials", "account locked"],
  },
  "scr-queue": {
    title: "Refund queue — list view", role: "refunds analyst",
    verb: "filter and open pending refunds from a single queue",
    benefit: "I can triage the backlog quickly", scenario: "Filtered queue results",
    when: "the analyst applies status 'Pending Approval'", then: "only matching refunds are listed, oldest first",
    empty: "No refunds match these filters",
    elements: ["status filter bar", "chip filters", "8-column table", "bulk select", "pagination"],
    validations: ["date range must be valid", "bulk select max 50 rows"],
    states: ["loading rows", "filtered no results", "read-only for non-analysts"],
  },
  "scr-detail": {
    title: "Refund detail — approve / reject", role: "approver",
    verb: "approve or reject a refund with a comment",
    benefit: "decisions are auditable and fast", scenario: "Reject requires a reason",
    when: "the approver clicks Reject without a comment", then: "the error 'Comment is required on rejection' is shown",
    empty: "No pending decision",
    elements: ["refund header", "amount panel (read-only)", "approve button", "reject button", "comment box"],
    validations: ["comment required on reject", "amount is read-only", "cannot self-approve"],
    states: ["pending approval", "already approved", "request expired"],
  },
  "scr-upload": {
    title: "Chargeback evidence upload", role: "disputes analyst",
    verb: "upload evidence files against a chargeback",
    benefit: "the response is filed before the network deadline", scenario: "Oversized file rejected",
    when: "a file larger than 25MB is dropped", then: "the error 'File exceeds 25MB (pdf/png)' is shown",
    empty: "Drag files here to upload",
    elements: ["drag-and-drop zone", "file-type hints", "evidence checklist", "submit button"],
    validations: ["max 25MB", "pdf/png only", "all checklist items ticked before submit"],
    states: ["uploading (progress)", "validation error", "submitted"],
  },
  "scr-exceptions": {
    title: "Wallet sync exceptions", role: "finance controller",
    verb: "review and resolve wallet sync exceptions",
    benefit: "breaks are cleared before the cutoff", scenario: "Resolve requires an owner",
    when: "a user clicks Resolve without an owner", then: "the error 'Owner is required to resolve' is shown",
    empty: "No open exceptions",
    elements: ["exception table", "owner column", "resolve button", "export CSV"],
    validations: ["owner required to resolve", "cannot resolve closed breaks"],
    states: ["no exceptions", "resolving…", "resolved with tick"],
  },
  "scr-dashboard": {
    title: "Approver dashboard", role: "operations manager",
    verb: "monitor approval KPIs and my team's workload",
    benefit: "bottlenecks are visible before they breach SLA", scenario: "KPI recalculation",
    when: "the dashboard refreshes", then: "KPI cards show aging buckets and pending counts within 3 seconds",
    empty: "Nothing pending — you're all caught up",
    elements: ["4 KPI cards", "aging bar chart", "'My approvals' list", "team workload strip"],
    validations: ["date range filter", "min/max KPI thresholds"],
    states: ["loading widgets", "no pending approvals", "partial data error"],
  },
};

/* Mock file pool for the wizard's "Upload context" drop zone */
export const FILE_POOL = ["refund-srs-v3.docx", "queue-metrics.csv", "approval-rules.json"];

/* ---------- helpers ---------- */

export function findIssue(db, key) {
  return db.epics.concat(db.features, db.stories).find((i) => i.key === key);
}

export function rowsFor(db, moduleName, filters) {
  let list = db[moduleName];
  if (filters.status) list = list.filter((i) => i.status === filters.status);
  if (filters.assignee) list = list.filter((i) => i.assignee === filters.assignee);
  return list;
}

/* Next PAYOPS key: one above the highest in the list (floor 100) */
export function nextKey(list) {
  const max = list.reduce((a, i) => Math.max(a, parseInt(i.key.split("-")[1], 10) || 0), 100);
  return "PAYOPS-" + (max + 1);
}

export function statusClass(s) {
  if (s === "In Progress") return "st-InProgress";
  if (s === "Ready for Dev") return "st-Ready";
  return "st-" + s;
}

export function scoreClass(s) {
  return s <= 2 ? "lo" : s <= 3 ? "md" : "hi";
}

export function scoreDelta(name) {
  const map = {
    Summary: "0/1 → 1/1",
    Description: "2/3 → 3/3",
    "Success Criteria": "1/3 → 3/3",
    "Value Statement": "0/1 → 1/1",
  };
  return map[name] || "improved";
}

export function fieldsFromIssue(i) {
  return {
    summary: i.summary,
    description: "(original description — in the real app this is the Jira description field fetched with the issue)",
    successCriteria: "(original success criteria)",
    value: "(original value statement)",
  };
}
