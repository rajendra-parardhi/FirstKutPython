import { sleep } from "./utils";
import { MOCK_SPECS } from "./data";

/* =============================================================================
   [FEATURE 3/4/6] MOCK AI — stands in for the LLM gateway.
   Real impl: POST /refine, POST /decompose, POST /figma/analyze with
   JSON-schema validation (ScoreResult, RefinementProposal, FeatureDraft[],
   StoryDraft[], ScreenSpec[]).
   ============================================================================= */
export const MOCK_AI = {
  /* Polish proposal for an existing issue --------------------------------- */
  refine(issue) {
    if (issue.key === "PAYOPS-104") {
      return {
        score: 5,
        fields: {
          summary: "Modernise Refund Orchestration, Chargeback Rule Evaluation, and Wallet Sync Activation",
          description:
            "[*]Context & Strategic Alignment[*]\nRefund, chargeback and wallet-sync capabilities are managed in silos, " +
            "producing inconsistent states and slow exception resolution for Payments Operations.\n\n" +
            "[*]Problem Statement & Opportunity[*]\nSynchronous refund paths and nightly batch rule evaluation delay " +
            "decisions; the dormant wallet listener hides breaks until the end-of-day file arrives.\n\n" +
            "[*]Scope Inclusions[*]\n- Refund orchestration state machine with webhook ingestion\n- Chargeback rules " +
            "engine with near-real-time evaluation\n- Evidence vault with SLA timers\n- Wallet sync dormant-mode " +
            "activation and replay\n\n[*]Out of Scope[*]\n- Card-network contract changes\n- Front-office authorisation " +
            "routing",
          successCriteria:
            "# *Refund Orchestration:* 100% of refund flows route through the new state machine with zero Sev-1 " +
            "incidents in UAT.\n# *Chargeback Rules:* rule evaluation completes within 5 minutes for 95% of events.\n" +
            "# *Wallet Sync:* dormant-mode replay processes 7 days of backlog with 0 data mismatches.\n" +
            "# *Auditability:* every state transition is logged with actor, timestamp and reason.",
          value:
            "Reduce refund exception-handling effort, accelerate chargeback decisions and restore wallet visibility for " +
            "Operations — without increasing headcount.",
        },
      };
    }
    if (issue.key === "PAYOPS-210") {
      return {
        score: 5,
        fields: {
          summary: "Refund Approval Workflow Phase 1 — Threshold Routing, Approver Queues & Dashboards",
          description:
            "[*]Context & Strategic Alignment[*]\nRelease delivers automated refund submission, threshold routing and " +
            "approver queues for Payments Operations, replacing manual spreadsheet tracking.\n\n" +
            "[*]Scope Inclusions[*]\n- Refund submission form with validation\n- Configurable threshold routing rules\n" +
            "- Approver queue, reassignment and delegation\n- Analyst & manager dashboards (aging, approvals, exceptions)\n\n" +
            "[*]Constraints[*]\n- Thresholds configurable without deployment\n- Full audit trail retained 7 years\n" +
            "- Must not block the existing straight-through refund path",
          successCriteria:
            "# *Routing:* refunds above threshold reach an approver queue within 60 seconds for 99% of submissions.\n" +
            "# *Auto-approval:* below-threshold refunds approve instantly with audit entry.\n" +
            "# *Reassignment:* queue reassignment completes in under 5 minutes when the approver is unavailable.\n" +
            "# *Reporting:* aging report reconciles to 100% of open approvals at cut-off.",
          value:
            "Eliminate manual refund spreadsheets, cut approval cycle time from hours to minutes, and give Operations a " +
            "single auditable approval trail — reducing operational and compliance risk.",
        },
      };
    }
    /* generic fallback for any other row */
    const t = issue.summary.split(",")[0].replace(/^(Change Event:\s*)/i, "");
    return {
      score: 5,
      fields: {
        summary: "Deliver " + t + " with measurable scope and clear success criteria",
        description:
          "[*]Context & Strategic Alignment[*]\nThis item supports the Payments Operations modernisation programme.\n\n" +
          "[*]Problem Statement[*]\nCurrent process is manual, fragmented and error-prone for " + issue.type.toLowerCase() +
          " level work.\n\n[*]Scope Inclusions[*]\n- Core capability described in the original summary\n- Operational " +
          "reporting and exception handling\n- Audit logging\n\n[*]Out of Scope[*]\n- Related downstream systems",
        successCriteria:
          "# Capability delivered and verified in UAT with sign-off from Operations.\n# Zero Sev-1/Sev-2 defects at " +
          "release.\n# Audit trail complete for 100% of state changes.",
        value:
          "Reduce manual effort and operational risk for " + issue.type.toLowerCase() + " handling while " +
          "improving turnaround time.",
      },
    };
  },

  /* Create-Epic draft (echoes the requirement text) ------------------------ */
  createEpic(requirement) {
    const clean = requirement.trim().replace(/\s+/g, " ").replace(/[.\s]+$/, "");
    const title = clean.length > 96 ? clean.slice(0, 93) + "…" : clean;
    return {
      score: 5,
      title,
      value: "Deliver the requested capability with a single, trackable outcome and clear operational metrics.",
      description:
        "[*]Problem Statement[*]\n" + clean + "\n\n[*]Proposed Solution (High Level)*\nThis epic establishes a unified " +
        "workstream covering delivery, operational readiness, reconciliation and reporting for the above requirement.\n\n" +
        "[*]Scope[*]\n- Core capability implementation\n- Data migration and reconciliation\n- Operational procedures " +
        "and training\n\n[*]Out of Scope[*]\n- Unrelated platform upgrades",
      successCriteria:
        "# Scope agreed and baselined with stakeholders.\n# All in-scope items delivered and verified in UAT.\n" +
        "# Operational readiness checklist complete (runbook, training, support).",
    };
  },

  /* Split an Epic into Features ------------------------------------------- */
  splitEpic(issue) {
    if (issue.key === "PAYOPS-104") {
      return [
        {
          title: "Refund Orchestrator — State Machine & Webhook Ingestion",
          value: "Moves refunds off the synchronous path so every refund has a tracked, resumable state.",
          successCriteria: "100% of refund types transition through the state machine; webhook retries are idempotent.",
        },
        {
          title: "Chargeback Rules Engine — Near-Real-Time Evaluation",
          value: "Decisions on chargebacks happen in minutes instead of the nightly batch, cutting dispute losses.",
          successCriteria: "95% of events evaluate in under 5 minutes; rules are versioned and replayable.",
        },
        {
          title: "Evidence Vault — Upload, Classification & SLA Timers",
          value: "Evidence is stored once, classified automatically and tracked against network deadlines.",
          successCriteria: "Zero missed network deadlines over a 30-day pilot; 25MB file cap enforced.",
        },
        {
          title: "Wallet Sync — Dormant-Mode Activation & Backlog Replay",
          value: "Restores real-time wallet visibility and clears the dormant backlog without data loss.",
          successCriteria: "7-day backlog replayed with 0 mismatches; listener runs in real time for 5 days.",
        },
      ];
    }
    return ["Capability & Scope", "Data & Reconciliation", "Operational Readiness", "Reporting & Audit"].map((p) => ({
      title: p + " — " + issue.summary.split(",")[0].slice(0, 60),
      value: "Delivers the '" + p + "' portion of " + issue.key + " as an independently releasable increment.",
      successCriteria: p + " delivered, tested in UAT and signed off by Operations.",
    }));
  },

  /* Break a Feature down into Stories (Gherkin + points) -------------------- */
  breakDown(issue) {
    if (issue.key === "PAYOPS-210") {
      return [
        {
          title: "Submit refund for threshold approval",
          points: 3,
          story:
            "As a refunds operations analyst, I want to submit a refund above the approval threshold for review, so that high-value releases receive a second sign-off.",
          ac:
            "# *High-value refund routed for approval*\nGiven an analyst submits a refund of 15,000 USD on a captured payment\n" +
            "When the amount exceeds the configured threshold\nThen the refund is routed to the approver queue with status 'Pending Approval'\n\n" +
            "# *Missing fields rejected*\nGiven the analyst leaves the reason code empty\nWhen they submit the refund\n" +
            "Then the system shows 'Reason code is required' and no record is created",
        },
        {
          title: "Auto-approve below-threshold refunds",
          points: 2,
          story:
            "As a refunds operations analyst, I want below-threshold refunds approved automatically, so that routine releases are not delayed.",
          ac:
            "# *Below threshold*\nGiven a refund of 500 USD (threshold is 5,000 USD)\nWhen the analyst submits it\n" +
            "Then it is approved immediately and marked 'Scheduled'\n\n# *Exactly at threshold*\nGiven a refund of 5,000 USD\n" +
            "When submitted\nThen it is routed for approval (threshold is inclusive)",
        },
        {
          title: "Reassign approval when approver unavailable",
          points: 3,
          story:
            "As a team lead, I want pending approvals reassigned when the approver is on leave, so that the queue never stalls.",
          ac:
            "# *Reassign on leave*\nGiven approver 'S. Kaur' is marked on leave\nWhen a refund enters her queue\n" +
            "Then it is reassigned to the backup approver within 5 minutes\n\n# *No backup available*\nGiven no backup approver exists\n" +
            "When reassignment is attempted\nThen an alert is raised to the team lead",
        },
        {
          title: "View refund approval queue",
          points: 2,
          story:
            "As an approver, I want to see my pending refunds sorted by age, so that I can work the oldest items first.",
          ac:
            "# *Queue sorted by age*\nGiven 5 pending refunds of different ages\nWhen the approver opens the queue\n" +
            "Then items are sorted oldest-first\n\n# *Empty queue*\nGiven no pending refunds\nWhen the queue opens\nThen 'Nothing to approve' is shown",
        },
        {
          title: "Audit trail for approval decisions",
          points: 3,
          story:
            "As a compliance officer, I want every approval decision recorded with actor and timestamp, so that audits can be evidenced.",
          ac:
            "# *Decision recorded*\nGiven an approver approves a refund\nWhen the decision is committed\n" +
            "Then actor, timestamp and comment are written to the audit log\n\n# *Immutable*\nGiven an audit entry exists\n" +
            "When any user attempts to edit it\nThen the edit is rejected",
        },
        {
          title: "Notify analyst on approval outcome",
          points: 2,
          story:
            "As a refunds operations analyst, I want to be notified when my refund is approved or rejected, so that I can act without polling the queue.",
          ac:
            "# *Approval notification*\nGiven a refund I submitted is approved\nWhen the status changes\n" +
            "Then I receive an in-app and email notification within 60 seconds\n\n# *Rejection notification*\nGiven a refund is rejected with a comment\n" +
            "When the status changes\nThen the notification includes the rejection reason",
        },
      ];
    }
    return ["View", "Create", "Edit", "Validate", "Report", "Audit"].map((v, i) => ({
      title: v + " — " + issue.summary.slice(0, 55),
      points: [2, 3, 3, 2, 3, 2][i],
      story:
        "As a payments operations analyst, I want to " + v.toLowerCase() + " this capability, so that the workflow in '" +
        issue.summary.slice(0, 60) + "' can be completed end to end.",
      ac:
        "# *Happy path*\nGiven a signed-in analyst\nWhen they use the '" + v + "' action with valid data\n" +
        "Then success is confirmed and the record is updated\n\n# *Validation*\nGiven a required field is blank\nWhen they submit\n" +
        "Then an inline error is shown and no change is saved",
    }));
  },

  /* Screen analysis (vision model) ---------------------------------------- */
  async analyzeScreens(screens) {
    await sleep(1500); // simulated vision call
    return screens.map((s) => Object.assign({ id: s.id }, MOCK_SPECS[s.id]));
  },

  /* Compose stories from screen specs ------------------------------------- */
  composeStories(specs) {
    const roles = [
      "platform engineer", "refunds analyst", "disputes analyst",
      "approver", "finance controller", "operations manager",
    ];
    return specs.map((sp, i) => ({
      screenId: sp.id,
      title: sp.title,
      points: [3, 2, 3, 2, 3, 3][i % 6],
      story:
        "As a " + (sp.role || roles[i % roles.length]) + ", I want to " + sp.verb + ", so that " + sp.benefit + ".",
      ac:
        "# *" + sp.scenario + "*\nGiven a signed-in user on '" + sp.title + "'\nWhen " + sp.when +
        "\nThen " + sp.then + "\n\n# *Validation*\nGiven a required input is empty or invalid\nWhen the user submits\n" +
        "Then an inline error is shown and nothing is saved\n\n# *Empty / edge state*\nGiven there is no data to display\n" +
        "When the screen loads\nThen the empty state '" + sp.empty + "' is shown",
    }));
  },
};
