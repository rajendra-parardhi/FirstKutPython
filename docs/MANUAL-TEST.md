# Manual test checklist — Version 2

Last updated: 2026-12-25

## Live environment (current)

- **Frontend:** https://firstkut-ui.netlify.app
- **Backend (RunPod proxy):** https://el08qhkldixv5l-8000.proxy.runpod.net (Netlify is currently baked to this URL).
- **Pod status:**
  - `el08qhkldixv5l` (`firstkut-api-a5000`, NVIDIA RTX A5000 24 GB, CA-MTL-1, ~$0.27/hr) — **RUNNING now**
  - `5dvmxgtgw6lfeo` (`firstkut-api-v3`, NVIDIA A40) — EXITED
  - `k6ldvp360t6at8` (`firstkut-api`, NVIDIA RTX A5000 24 GB) — EXITED (host full)
  - `n0rvh23tr8v35g` (`firstkut-api-v2`, NVIDIA A40) — EXITED
- **Health check:** https://el08qhkldixv5l-8000.proxy.runpod.net/health → JSON with `"status":"ok"`, `"device":"cuda"`, `"gemini_configured":true`, `"provider":"gemini"`, `"code_model":"gemini-3.8-flash"`, and the 7 `stages` names.

> **Pod GPU policy (standing instruction):** next time the pod is started/created, use
> **NVIDIA RTX A5000 (24 GB) or smaller/cheaper** in CA-MTL-1 (prefer starting the existing
> A5000 pod `k6ldvp360t6at8` when its host has capacity; otherwise try A5000 / RTX 4090 / L4 /
> 16 GB cards). Do **not** start or create an A40 or larger GPU unless the user explicitly
> approves. If the active pod id differs from `5dvmxgtgw6lfeo`, the frontend must be rebuilt /
> redeployed with the new pod URL (Netlify URL is baked at build time).

> Cost note: pods bill while RUNNING. Stop the pod from the RunPod console when you are done
> (or ask the assistant).

If the site shows **“pod asleep?” / backend unreachable**, start the pod in the RunPod
console (or ask the assistant), wait until `/health` is OK, then click the red status dot
(or **Retry health check** in the control panel).

The frontend URL is baked at build time. If a different pod becomes active, the site must be
rebuilt/redeployed with the new `VITE_API_URL`.

---

## 1. Boot & health

1. Open https://firstkut-ui.netlify.app in a fresh tab (hard-refresh if you tested before).
2. **Expected:** header status dot is **green** (hover shows “Backend online”).
3. Click the dot → it re-checks health.
4. Optional: stop the pod, click the dot → dot turns **red**, header shows “pod asleep?”,
   control panel shows the backend-unreachable banner with **Retry health check**.
5. Browser console should have no app errors (a `favicon.ico` 404 is harmless).

## 2. Target selector

1. In the left panel, confirm **COMPILE TARGET** is the first control: Flutter / React Native / React.js.
2. Switch between them:
   - Run button label updates: `Run <Target> Pipeline` and `▶ Run All N Screens as <Target>`.
   - Analysis/Tab labels stay generic; **Code & Preview** dropdown shows `Flutter` / `React Native` / `React.js`
     and `HTML / CSS (internal companion)`.
3. The selected target is applied to single runs and batch runs.

## 3. Single-image run

1. Upload one PNG/JPG via **Input**.
2. Select a target (start with **React.js** for the richest preview), click **Run React.js Pipeline**.
3. **Expected live steps:** 7 stages complete in order with durations (Knowledge Ingestion →
   Knowledge Foundry → Structuring & Indexing → IR Retrieval & Verification → Intelligent
   Orchestration → Visual Alignment Check → Promotion Governance).
4. **Image Analysis tab:**
   - `1. UI Elements` shows the SAM segmented image.
   - `2. Extracted Text` shows OCR text blocks.
   - `3. Color Palette` shows extracted hex colors.
   - `4. UI Structure` shows the slim DesignIR JSON (typography entries are 4-item arrays
     `[text, font_size_est, alignment, bbox]`; no `id` / `rgb_color` / `visual_features`).
   - `5. Accuracy Check` shows the IR match status.
5. **Code & Preview tab:**
   - Code pane shows generated JSX for React.js (or Dart / RN code for other targets).
   - For **React.js**, the right pane renders a **live preview** inside the app; editing the
     generated code (before packaging) is not in this tab, but the preview must render your
     screen (no blank/compile-error box).
   - For **Flutter**, **Open in Live Playground** opens DartPad and sends the source.
   - `HTML / CSS` sub-tab shows the internal companion HTML used only for verification.
6. **Copy** buttons show a small toast (“Copied to clipboard”) instead of a browser alert.
7. **PARTIAL_MATCH / NO_MATCH prompt:** if the retrieval match is not full, an **Insufficient
   Retrieval Match** modal appears after the run with Status, Retrieval Similarity, Design
   Coverage, target-mismatch note (when applicable), and missing element types.
   - **Yes, Build/Update Repo** closes it and opens the Knowledge Base modal for enrichment.
   - **No, Continue with AI** closes it and reruns with `force_ai` (skips repo reuse).
   - Accuracy Check now labels these as **Retrieval Match Telemetry** (Retrieval Similarity vs
     Design Coverage) plus a coverage breakdown (types precision/recall, text, colors, element
     counts) and clearly separates them from **CLIP Visual Similarity**.
8. **Partial results:** if a run fails at a later stage (e.g. temporarily stop network/use a
   bad image), earlier outputs (SAM/OCR/JSON) should still appear and the status bar should
   say “Partial result — …”. (Optional; only if you can trigger a failure.)

## 4. Batch ZIP run + workspace (main flow)

Prepare a ZIP with 2–5 PNG/JPG screenshots (max 20 per run; extra screens are skipped and
reported as `skipped`).

1. Upload the ZIP via **Input**. The ZIP gallery modal opens with thumbnails.
2. Choose a target, then click **▶ Run all N screens as <Target>** (modal footer or control panel).
3. **Expected:** UI switches to the **Project Workspace** tab; progress card shows
   `processed/total`, current file and ETA. Optional: click **Cancel batch**; it should stop
   after the current screen and show a **CANCELLED** badge with partial results kept.
4. When complete, verify the workspace:
   - **Top bar:** project id, target badge, summary (`completed/total compiled`, failed/skipped,
     elapsed, avg per screen), **↻ Run again** (if ZIP still loaded), **⬇ Download scaffold.zip**.
   - **Left column — SCREENS:** each screen has original + rendered thumbnails and an OK/FAIL
     badge. Click a failed screen → error text is shown and the editor does not keep the
     previous screen's file. Clicking a screen opens its scaffold component.
   - **SELECTED SCREEN — ANALYSIS:** links to Scaffold component, Generated code, DesignIR
     capture, DesignIR refined, Companion HTML; artifact ref; match status/CLIP %; engine;
     color swatches.
   - **Middle column — SCAFFOLD FILES / SCREEN ARTIFACTS / PROJECT:** file tree lists scaffold
     files (`scaffold/...`), per-screen artifacts (originals, renders, IR, HTML, SAM) and
     `manifest.json` / `project.json`.
   - **Editor:** select `src/screens/screen_01.jsx` (React.js). Monaco should load with syntax
     highlighting and target completions (typing `use` / `View` etc. suggests snippets).
   - **Maximize / minimize windows:** the code window header has **⤢ Maximize** / **⤡ Minimize**
     (hides screens/tree/preview so code fills the workspace); the preview header has
     **⤢ Max** / **⤡ Min** to expand the preview the same way. **Esc** restores the normal layout.
   - **Live preview (React.js):** right panel shows “Live React” preview (default) rendered
     from the editor content, and an interactive iframe (click a button inside if it is in the
     generated code). Toggle **Snapshot** to see the stage-6 rendered image; for Flutter/RN the
     preview is the rendered/original snapshot.
   - **Switching screens:** clicking a screen thumbnail OR a screen file in the file tree
     (e.g. `src/screens/screen_02.jsx`) must update the editor, the rendered snapshot / live
     preview, the **System Logs** panel (shows `SCREEN 02 — PIPELINE EXECUTION STAGES` with that
     screen's 7 stages/meta/total runtime), and the **Image Analysis** tab.
   - **Per-screen Image Analysis:** open the Image Analysis tab (or **Open Image Analysis →** in
     the left panel). The bar at the top shows **SCREEN ANALYSIS** with a screen dropdown; SAM,
     OCR, Colors, JSON and Accuracy Check (with original vs rendered side-by-side) all follow
     the selected screen. Changing the dropdown updates the left System Logs badge too.
   - **Logs availability note:** projects created before the per-screen-manifest update show a
     message in System Logs (“Per-screen stage logs were not stored for this older batch”) and
     fall back to deriving OCR from the DesignIR. Re-run the batch to get stored per-screen logs.
   - **Edit → Live preview:** change a visible text in the generated JSX (e.g. heading);
     within ~0.5s the live preview updates; the header shows `● unsaved` and **Save** enables.
   - **Save:** click **Save** → toast “Saved <file>”; unsaved marker clears.
   - **Reload persistence:** reload the page, open the project from **RECENT RUNS** (or
     Workspace tab), wait for the file to load, click **Reset to generated** → the original
     generated content comes back (not your saved edit) and persists after reload.
   - **Downloads:** **⬇ File** downloads current editor content (including unsaved edits);
     **⬇ Image** downloads images; **⬇ Download scaffold.zip** downloads the scaffold with
     saved edits applied.
   - **Run history:** **RECENT RUNS** lists runs with status icon, kind (Single/Batch), target,
     screen count/time; clicking a batch run opens its project in the workspace.
5. **Navigation safety:** during a running batch you can switch tabs; returning/resuming works.
   Reload the page mid-batch → control panel resumes polling `/api/jobs/<id>` and the workspace
   updates when finished (test with a larger ZIP if needed).

## 5. Failed / edge cases (optional)

- ZIP with no images → clear error status (no crash).
- Corrupt/unsupported image inside the ZIP → batch still completes, that screen marked FAIL
  and the rest succeed.
- Run batch as **Flutter** and **React Native**:
  - Workspace still has scaffold tree, editable files, rendered/original snapshots, and
    `Download scaffold.zip`.
  - Flutter scaffold: `lib/main.dart`, `lib/theme.dart`, `lib/screens/*.dart`.
  - RN scaffold: `App.js`, `index.js`, `src/screens/*.js`.
  - React.js scaffold: `src/App.jsx`, `src/main.jsx`, `src/screens/*.jsx`.

## 6. Knowledge Base

1. Open **Knowledge Base Update** in the control panel.
2. Click the **Search** tab.
3. Try **Documents KB** with a query (e.g. `login screen`), Top 5 → results list shows source
   name, match %, category and snippet. If nothing has been ingested into `documents_kb` yet,
   it should show an empty result message rather than an error.
4. Switch collection to **Code Repo KB** and search (e.g. `login component`) → returns indexed
   repo files if any.
5. Empty query + Search → inline error “Enter a search query.” (no request fired).
6. Other tabs (UI Images / Documents / GitHub / SQL) still ingest as before; after ingestion,
   Search should return the newly indexed content.

## 7. Model settings (T7)

1. In the left control panel, find the **MODEL SETTINGS** card (shows the active Gemini model
   and `env default` / `custom` badge).
2. Click it → the Model Settings modal opens:
   - **Provider** dropdown lists: Google Gemini, OpenAI, Anthropic Claude, OpenRouter,
     Mistral AI, Groq, Ollama (local). Only **Google Gemini** is wired for compilation;
     the others are marked `— config only` and show a warning banner when selected.
   - Key status shows the env variable for the selected provider (e.g. `GEMINI_API_KEY:
     configured ✓` or `OPENAI_API_KEY: not configured`); key values are never shown.
   - Saved active model card shows provider, model, source (`env default` / `runtime override`),
     and `Not wired for compilation yet` when the saved provider is non-Gemini.
   - The model input has suggestion chips per provider (Gemini env default marked `(env)`);
     you can also type a custom model id.
3. Gemini: pick `gemini-2.5-flash` → **Save model**:
   - Toast `Model updated: Google Gemini / gemini-2.5-flash`; source switches to
     `runtime override`; left panel card shows `Google Gemini · gemini-2.5-flash` + `custom`.
   - `GET /health` returns provider/provider_supported/code_model/code_model_source fields.
4. Other providers (config-only): choose **OpenAI** → warning banner appears, input/chips
   switch to OpenAI models (`gpt-5`, `gpt-4.1`, `gpt-4o`, `o3`, `o4-mini`). Pick `gpt-4o` →
   **Save model** → toast `Model updated: OpenAI / gpt-4o (config only)`; left panel shows
   `OpenAI · gpt-4o` + `config only` badge.
   - If you run a compile while a non-Gemini provider is active, the job fails loudly with
     `Provider 'OpenAI' is not supported for compilation yet…` (by design; switch back to
     Gemini to compile). Same checks exist for Anthropic/OpenRouter/Mistral/Groq/Ollama.
5. Click **Reset to env default** → toast `Reset to env default: <env model>`;
   modal/panel/card return to Google Gemini env default (pod env default `gemini-3.8-flash`).
6. Try an invalid model id (e.g. `foo` for Gemini, or empty) → inline error (no setting
   saved); invalid provider ids are rejected by the API (`400`).
7. Close with Cancel / ✕ / Esc. After changing back to a Gemini model, optionally run a new
   single or batch compile and confirm System Logs / result `engine` shows that model.

## 8. Direct API checks (optional; use your backend API key)

The UI automatically sends the API key (`VITE_API_KEY`). For direct calls, use the key from
the pod env (`API_KEY`) as header `x-api-key`; **never paste it into chat or commit it.**

```powershell
$API = "https://5dvmxgtgw6lfeo-8000.proxy.runpod.net"
$KEY = "<pod API_KEY>"

# health
Invoke-RestMethod "$API/health"

# KB search
Invoke-RestMethod "$API/api/kb/search" -Method Post `
  -Headers @{ "x-api-key" = $KEY } `
  -ContentType "application/json" `
  -Body '{"query":"login screen","collection":"documents_kb","top_k":5}'

# sample batch (2-screen ZIP) — returns job_id, poll /api/jobs/{id}
# (use curl/Invoke-WebRequest with form field file=@screens.zip and target=react_js)
```

## 9. Known notes / non-blocking

- **Live baseline:** 2-screen ZIP (`ui_images/ui_1.png`, `ui_images/ui_2.png`), target
  `react_js`: 2/2 compiled, ~128s total, CLIP 73.68% / 86.47%, 22 project files, 7 scaffold
  files. Numbers vary per run/image.
- **Gemini SDK:** the pod currently uses the legacy `google-generativeai` package (the new
  `google-genai` adapter is in code but not installed/tested live). `google-genai` is listed
  in `backend/requirements.txt` for future image rebuilds.
- **Knowledge DB:** local `backend/ui_vector_db` was pruned (32 broken entries removed, 55
  left). The pod volume DB `/data/ui_vector_db` (135+ entries) is separate and **not yet pruned**;
  retrieval already skips unusable entries via `_component_html_usable`, but a prune can be run
  on next maintenance.
- **Pod capacity:** RunPod hosts sometimes report “not enough free GPUs” when restarting a
  stopped pod. If that happens, ask the assistant to spin up a fresh pod on a similar GPU in
  `CA-MTL-1` and redeploy Netlify with its URL.
- **Local testing (optional):** backend `uvicorn app:app` on `127.0.0.1:8000` (local
  `backend/.env` has Gemini/Jira keys), frontend `npm run dev` from `frontend/` (`.env` points
  to localhost). The site header has an API URL editor, and `?api=<url>` can override the
  backend URL in the browser.
