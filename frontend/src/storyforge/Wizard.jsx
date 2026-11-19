import React, { useEffect, useState } from "react";
import { useSF } from "./SFCtx";
import { findIssue, nextKey } from "./data";
import { MOCK_AI } from "./mockAi";
import { sleep } from "./utils";
import { jiraAiGenerate, jiraAiPolish, jiraCreateIssue, jiraWritePolish } from "./api";
import { StepDetails } from "./wizard/StepDetails";
import { StepInstructions } from "./wizard/StepInstructions";
import { StepDraft } from "./wizard/StepDraft";
import { StepPublish } from "./wizard/StepPublish";

const STEPS = ["Details", "Instructions", "Draft", "Assign & Publish"];
const TITLES = {
  polish: "Polish with AI",
  createEpic: "Create Epic",
  split: "Split into Features",
  stories: "Break down into Stories",
};
const DRAFT_LOADING = {
  polish: "Drafting your proposal…",
  createEpic: "Drafting your Epic…",
  split: "Splitting into Features…",
  stories: "Breaking down into Stories…",
};

/* [FEATURE 3 & 4] WIZARD ENGINE — Details ▸ Instructions ▸ Draft ▸ Publish.
   kind: "polish" | "createEpic" | "split" | "stories" */
export function Wizard({ kind, issueKey }) {
  const { db, updateIssue, prependIssues, toast, closeModal, clearSel, live, refreshJira } = useSF();

  const issue = issueKey ? findIssue(db, issueKey) : null;

  const [step, setStep] = useState(0);
  const [finalizing, setFinalizing] = useState(false);
  const [reqErr, setReqErr] = useState(false);
  const [data, setData] = useState(() => ({
    fields: { summary: true, description: true, successCriteria: true, value: true },
    mode: "standard",
    template: "",
    extra: "",
    files: [],
    requirement: "",
    proposal: null,
    epic: null,
    features: null,
    stories: null,
    assignee: "",
    label: kind === "polish" ? "ai-polished" : "ai-draft",
    sel: kind === "split" || kind === "stories" ? new Set() : null,
    expanded: {},
  }));

  const patch = (p) => setData((d) => ({ ...d, ...p }));

  const draftField =
    kind === "polish" ? "proposal" : kind === "createEpic" ? "epic" : kind === "split" ? "features" : "stories";

  /* Draft call — real Gemini via POST /jira/ai/* in live mode, simulated
     1.4s mock otherwise. Runs once when the Draft step is first shown;
     on failure we drop back to Instructions so Next retries the call. */
  useEffect(() => {
    if (step !== 2 || data[draftField]) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const next = {};
        if (live) {
          const res =
            kind === "polish"
              ? await jiraAiPolish({
                  issue,
                  fields: data.fields,
                  extra: data.extra,
                  template: data.template,
                })
              : await jiraAiGenerate({
                  kind,
                  issue,
                  requirement: data.requirement,
                  extra: data.extra,
                });
          if (cancelled) return;
          if (kind === "polish") next.proposal = res.proposal;
          else if (kind === "createEpic") next.epic = res.epic;
          else if (kind === "split") {
            next.features = res.features;
            next.sel = new Set(res.features.map((_, ix) => String(ix)));
          } else {
            next.stories = res.stories;
            next.sel = new Set(res.stories.map((_, ix) => String(ix)));
          }
        } else {
          await sleep(1400);
          if (cancelled) return;
          if (kind === "polish") next.proposal = MOCK_AI.refine(issue);
          else if (kind === "createEpic") next.epic = MOCK_AI.createEpic(data.requirement);
          else if (kind === "split") {
            next.features = MOCK_AI.splitEpic(issue);
            next.sel = new Set(next.features.map((_, ix) => String(ix)));
          } else {
            next.stories = MOCK_AI.breakDown(issue);
            next.sel = new Set(next.stories.map((_, ix) => String(ix)));
          }
        }
        setData((d) => ({ ...d, ...next }));
      } catch (err) {
        if (cancelled) return;
        toast("AI draft failed", err.message, "err");
        setStep((s) => (s === 2 ? 1 : s));
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, kind]);

  /* ---------- selection helpers for generated items ---------- */
  const toggleGen = (ix, on) => {
    const s = new Set(data.sel);
    if (on) s.add(String(ix));
    else s.delete(String(ix));
    patch({ sel: s });
  };

  const expandGen = (ix) => patch({ expanded: { ...data.expanded, [ix]: !data.expanded[ix] } });

  const selectAllGen = (on, list) =>
    patch({ sel: on ? new Set(list.map((_, ix) => String(ix))) : new Set() });

  /* ---------- navigation ---------- */
  const back = () => setStep((s) => s - 1);

  const next = () => {
    if (step === 0 && kind === "createEpic" && (data.requirement || "").trim().length < 5) {
      setReqErr(true);
      return;
    }
    setReqErr(false);
    setStep((s) => s + 1);
  };

  /* ---------- publish side-effects ---------- */
  const applyPolish = () => {
    const p = data.proposal;
    const before = issue.score;
    updateIssue(issue.key, (i) => {
      i.before = before;
      i.fields = i.fields || {
        summary: i.summary,
        description: "(original description — in the real app this is the Jira description field fetched with the issue)",
        successCriteria: "(original success criteria)",
        value: "(original value statement)",
      };
      if (data.fields.summary) i.summary = p.fields.summary;
      ["description", "successCriteria", "value"].forEach((k) => {
        if (data.fields[k]) i.fields[k] = p.fields[k];
      });
      i.score = 5;
      i.marker = data.label;
    });
    toast(
      `${issue.key} synced to Jira`,
      `Health Score ${before} → 5 · label '${data.label}' added`,
      "ok"
    );
  };

  const applyCreateEpic = () => {
    const e = data.epic;
    const key = nextKey(db.epics);
    prependIssues("epics", [
      {
        key,
        type: "Epic",
        status: "Backlog",
        assignee: data.assignee || "Unassigned",
        updated: "2026-11-06 09:12",
        score: 5,
        before: null,
        marker: data.label,
        summary: e.title,
        fields: {
          summary: e.title,
          description: e.description,
          successCriteria: e.successCriteria,
          value: e.value,
        },
      },
    ]);
    toast(`${key} created in Jira`, `Epic · label '${data.label}' · Score 5/5`, "ok");
  };

  /* New keys must increment per created item (the prototype unshifted one by one),
     so we thread a running list through nextKey(). */
  const applySplit = () => {
    const picked = data.features.filter((_, ix) => data.sel.has(String(ix)));
    let running = db.features;
    const items = picked.map((f) => {
      const key = nextKey(running);
      const item = {
        key,
        type: "Feature",
        status: "Backlog",
        assignee: data.assignee || "Unassigned",
        updated: "2026-11-06 09:12",
        score: 5,
        before: null,
        marker: data.label,
        summary: f.title,
        fields: { summary: f.title, description: f.value, successCriteria: f.successCriteria, value: f.value },
      };
      running = [item, ...running];
      return item;
    });
    prependIssues("features", items);
    toast(
      `${picked.length} Features created in Jira`,
      `parent: ${issue.key} · label '${data.label}'`,
      "ok"
    );
  };

  const applyStories = () => {
    const picked = data.stories.filter((_, ix) => data.sel.has(String(ix)));
    let running = db.stories;
    const items = picked.map((s) => {
      const key = nextKey(running);
      const item = {
        key,
        type: "Story",
        status: "Backlog",
        assignee: data.assignee || "Unassigned",
        updated: "2026-11-06 09:12",
        score: 5,
        before: null,
        marker: data.label,
        summary: s.story,
        fields: { summary: s.story, description: s.story, successCriteria: s.ac, value: "" },
      };
      running = [item, ...running];
      return item;
    });
    prependIssues("stories", items);
    toast(
      `${picked.length} Stories created in Jira`,
      `parent: ${issue.key} · Gherkin AC included · ${data.label}`,
      "ok"
    );
  };

  /* ---------- live publish paths (backend /jira/* proxy) ---------- */
  const warnSuffix = (r) => (r.warnings && r.warnings.length ? " · " + r.warnings[0] : "");

  const publishLive = async () => {
    if (kind === "polish") {
      const p = data.proposal;
      const before = issue.score;
      const fields = {};
      ["summary", "description", "successCriteria", "value"].forEach((k) => {
        if (data.fields[k] && p.fields[k]) fields[k] = p.fields[k];
      });
      const res = await jiraWritePolish(issue.key, { fields, label: data.label });
      updateIssue(issue.key, (i) => {
        i.before = before;
        i.fields = { ...(i.fields || {}), ...res.fields };
        if (res.fields.summary) i.summary = res.fields.summary;
        if (res.criteria) i.criteria = res.criteria;
        if (res.engine) i.engine = res.engine;
        i.score = res.score;
        i.marker = data.label;
      });
      toast(
        `${issue.key} synced to Jira`,
        `Health Score ${before} → ${res.score} · label '${data.label}'${warnSuffix(res)}`,
        "ok"
      );
      return;
    }

    const assignee = data.assignee || "";
    const labels = [data.label];

    if (kind === "createEpic") {
      const e = data.epic;
      const res = await jiraCreateIssue({
        issuetype: "epic",
        summary: e.title,
        description: e.description,
        successCriteria: e.successCriteria,
        value: e.value,
        labels,
        assignee,
      });
      await refreshJira();
      toast(`${res.key} created in Jira`, `Epic · label '${data.label}'${warnSuffix(res)}`, "ok");
      return;
    }

    const picked = (kind === "split" ? data.features : data.stories).filter((_, ix) =>
      data.sel.has(String(ix))
    );
    const keys = [];
    for (const item of picked) {
      const res =
        kind === "split"
          ? await jiraCreateIssue({
              issuetype: "feature",
              summary: item.title,
              description: item.value,
              successCriteria: item.successCriteria,
              value: item.value,
              parent: issue.key,
              labels,
              assignee,
            })
          : await jiraCreateIssue({
              issuetype: "story",
              summary: item.story,
              description: item.story,
              successCriteria: item.ac,
              parent: issue.key,
              labels,
              assignee,
            });
      keys.push(res.key);
    }
    await refreshJira();
    toast(
      `${keys.length} ${kind === "split" ? "Features" : "Stories"} created in Jira`,
      `parent: ${issue.key} · ${keys.join(", ")}`,
      "ok"
    );
  };

  const finish = async () => {
    setFinalizing(true);
    try {
      if (live) {
        await publishLive();
      } else {
        await sleep(950);
        if (kind === "polish") applyPolish();
        else if (kind === "createEpic") applyCreateEpic();
        else if (kind === "split") applySplit();
        else applyStories();
      }
      clearSel();
      closeModal();
    } catch (err) {
      toast(live ? "Sync to Jira failed" : "Publish failed", err.message, "err");
      if (live) refreshJira(); // surface any partially-created issues
      setFinalizing(false); // stay open so the user can retry
    }
  };

  /* ---------- render ---------- */
  return (
    <div className="sheet">
      <div className="sheet-head">
        <h2>
          {TITLES[kind]}
          {issue ? <span className="k"> {issue.key}</span> : null}
        </h2>
        <span className="k">
          · {kind === "polish" ? "improve existing fields" : "generate new Jira issues"}
        </span>
        <div className="right">
          <button className="icon-btn" type="button" onClick={closeModal} aria-label="Close">
            ✕
          </button>
        </div>
      </div>

      <div className="wiz">
        <ol className="stepper">
          {STEPS.map((s, idx) => (
            <li key={s} className={idx < step ? "done" : idx === step ? "on" : ""}>
              <span className="dot">{idx < step ? "✓" : idx + 1}</span>
              {s}
            </li>
          ))}
        </ol>
        <div className="wiz-body">
          {step === 0 && <StepDetails kind={kind} issue={issue} data={data} patch={patch} reqErr={reqErr} />}
          {step === 1 && <StepInstructions data={data} patch={patch} />}
          {step === 2 && (
            <StepDraft
              kind={kind}
              issue={issue}
              data={data}
              loadingText={DRAFT_LOADING[kind]}
              toggleGen={toggleGen}
              expandGen={expandGen}
              toast={toast}
              live={live}
            />
          )}
          {step === 3 && (
            <StepPublish
              kind={kind}
              issue={issue}
              data={data}
              patch={patch}
              toggleGen={toggleGen}
              selectAllGen={selectAllGen}
            />
          )}
        </div>
      </div>

      <div className="wiz-foot">
        <button className="btn" type="button" onClick={closeModal} disabled={finalizing}>
          Cancel
        </button>
        {step > 0 ? (
          <button className="btn" type="button" onClick={back} disabled={finalizing}>
            Back
          </button>
        ) : null}
        {step < 3 ? (
          <button className="btn primary" type="button" onClick={next} disabled={finalizing}>
            Next
          </button>
        ) : (
          <button className="btn primary" type="button" onClick={finish} disabled={finalizing}>
            {finalizing ? (
              <>
                <span
                  className="spin sm"
                  style={{ border: "2px solid rgba(255,255,255,.4)", borderTopColor: "#fff" }}
                />
                {kind === "polish" ? "Syncing to Jira…" : "Creating in Jira…"}
              </>
            ) : kind === "polish" ? (
              "Approve & Sync"
            ) : (
              "Create in Jira"
            )}
          </button>
        )}
        {reqErr ? (
          <span className="err" style={{ marginRight: 10, alignSelf: "center" }}>
            Requirement must be at least 5 characters
          </span>
        ) : null}
      </div>
    </div>
  );
}
