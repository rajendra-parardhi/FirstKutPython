# Version-2 Plan — Image Workflow (LOCKED)

- **Branch:** `Version-2` (cut from `Jira` @ `fb81a5b`)
- **Locked:** 2026-12-25
- **Scope:** Jira integration is 100% done — this plan covers the **image-to-code workflow** only.
- **Status:** plan locked; implementation not started.

---

## 1. Locked decision log

| # | Decision |
|---|---|
| 1 | **Contract:** image → JSON → LLM → code. The JSON (DesignIR) is the **source of truth** — perceive once, compile many; retries/regeneration/switching targets run from stored JSON without re-running perception. |
| 2 | **Tier 4 compile (locked):** input = **DesignIR JSON (wire format) + original screenshot**; output = **code** + **conditional refined IR** (`[IR_START]/[IR_END]` only when the model finds something to fix). Fallback to input JSON on missing/invalid refined IR — the optional part can never fail a compile. |
| 3 | **Targets v1:** Flutter · React Native (**bare**) · React.js. **HTML/CSS is internal-only** — generated as the companion artifact for stage-6 verification and visual preview, never a user-facing target. |
| 4 | **Batch:** zip upload loops **all** images through the **full 7-stage pipeline per image**, with per-screen failure isolation, `{current_file, processed, total}` progress, and a v1 cap (~20 screens, configurable). |
| 5 | **Final output = project scaffold** per target (deterministic templates + glue: screen routes/nav, shared theme from DesignIR colors), served via files API + `scaffold.zip` download. |
| 6 | **Workspace:** target selector is the **first** control → run → **originals gallery** linked to analysis ↔ **Monaco editor** (per-target auto-suggestions, live React preview, save/reset). |
| 7 | **Knowledge Base gets a query endpoint** — `documents_kb` / `code_repo_kb` are write-only today; ingestion becomes retrievable. |
| 8 | Verification loop (render + CLIP) stays; quality gates govern what enters memory. |

---

## 2. Workstreams

### T0 — Source of truth (JSON)
- Persist every run's DesignIR to `ui_jsons/` (dir exists, never written) with `image_ref` + `ir_version` + `source: capture | llm_refined` + timestamp.
- **Two serializations, one source:** compact *wire format* (LLM input, token-efficient) and pretty *display format* (UI).
- Schema slimming: drop `rgb_color`, `visual_features`, `id`; positional typography tuples (target 2–4× smaller).
- **Validation gate** both directions: input IR before spending a Gemini call; refined IR post-compile (schema + sanity, e.g. element count ≥ ~50% of input).
- **Refined IR becomes canonical** for future recompiles; capture original never deleted ("reset to capture" always possible).
- Golden set (10–20 screens) + `tokens_per_json` metric in logs.
- Retrieval/embedding keys off the refined (canonical) source.

### T1 — Trust loop (prerequisite for batch)
- Fix `step_6_code` sentinel (`app.py:842` vs callers `:1347`/`:1411`) — ingest stops storing empty code.
- One-off Chroma migration: prune existing empty/placeholder entries.
- **Write-side guard:** placeholder/failed text (`Code synthesis failed`, `Failed to extract`, `<100 chars`) can never enter memory.
- Layout embedding normalization ÷ actual image dimensions (fix `app.py:219` `/1024,/1000`).
- Empty SAM masks → stage **failure**, not silent `{}` result.
- Shared stage registry — kills the FE/BE stage-label mismatch (`App.jsx:414-434` vs `app.py:1111-1139`).
- `ingest_folder` `processed` counter fix (`app.py:1325/1351/1365`).

### T2 — Compile hardening
- **Tier 4 implementation:** Gemini call receives image part + wire JSON; env flag `COMPILE_IMAGE_CONTEXT` (default on) for A/B.
- **Dual-output contract:** `[TARGET_START/END]` (selected target) + `[IR_START/END]` (conditional refined IR) + companion `[HTML_START/END]`.
- **Per-target system prompts:** Flutter (compile-ready widget), React Native (RN primitives only, no DOM tags), React.js (JSX component w/ hooks).
- Canonical result `{code, target, ...}` — first slice of alias cleanup.
- Output validation (delimiters/parse/size) → **retry once** → fail loud (job status carries the real error).
- Gemini **timeout + retry** (none today); do not hold `PIPELINE_LOCK` across network calls; fix `running`-set-before-lock (`app.py:1050-1053`).
- **`compile_from_ir` endpoint:** regenerate from stored JSON (target switch / retry without perception) — the JSON-as-source payoff.

### T3 — Batch & Scaffold
- `process_zip` job: server receives ZIP → per image full pipeline → per-image `try/except` (one bad screen ≠ batch failure) → progress `{current_file, processed, total}` + ETA.
- Result returns **refs + summary only** — never N× base64 previews.
- Persist originals even on cache-hit runs (today FULL_MATCH saves nothing).
- Storage: `DATA_DIR/projects/<job_id>/screens/<n>/{original.png, ir.json, code files, render.png}`.
- Files API: `GET /api/projects/{job_id}/files`, `GET/PUT .../file?path=`, `GET .../scaffold.zip`.
- **Three scaffold templates** (glue = deterministic templates, not LLM):
  - `flutter_app/` → `pubspec.yaml`, `lib/main.dart` (routes), `lib/theme.dart`, `lib/screens/*.dart`
  - `react_native_app/` (bare) → `package.json`, `App.js`, `index.js`, `metro/babel.config`, `src/screens/*.js`
  - `react_js_app/` (Vite) → `package.json`, `vite.config.js`, `index.html`, `src/main.jsx`, `src/App.jsx`, `src/screens/*.jsx`

### T4 — Workspace UX
- **Target selector (Flutter / RN / React.js) as first control** — required before Run.
- Zip gallery + **Run all** + per-image progress/ETA (single-image run stays).
- **Images panel:** originals + rendered previews as thumbnails; click ⇄ links image ↔ analysis ↔ scaffold file (keyed by screen id).
- **Scaffold file tree → Monaco editor** (`@monaco-editor/react`):
  - completion providers per target (Dart widget snippets; RN `View/Text/StyleSheet`; React hooks/JSX) + word-based suggestions
  - live editable React preview (babel-standalone iframe)
  - Save (writes back to scaffold; download reflects edits) + "Reset to generated"
- Partial results on failure (surface step outputs even when a later stage fails).
- Real spinner CSS (`btn-loading` has no rule today), boot-time health check + "pod asleep" friendly state.
- `job_id` retention + poll resume/backoff (pod blip no longer kills a run), cancel, run history (localStorage), download buttons.
- DartPad timing/`origin:"*"` fix, object-URL revocation, double-click guard, blocking `alert()` removal.

### T5 — Debt cleanup
- Delete dead code: `step_4_and_orchestrate`, `calculate_hybrid_similarity`, FAISS layer (`build_faiss_index`/`add_to_index`/`memory_metadata`), `JiraWorkspace.jsx` (unreachable), result aliases, `resetApiUrl`, `detectedPagesDebugJson`, `"screenshot"` workspace alias.
- Canonical result schema both sides (kill html×6 / flutter×5 / json×3 duplication); consolidate poll boilerplate (×3).
- Extract image-pipeline state out of `App.jsx` god component (~70 `useState`, 150-key context) → reducer/provider.
- Deps: remove `easyocr` (never imported), add `rapidocr` to requirements, unused imports (`shutil`, `RedirectResponse`, `embedding_functions`, duplicate `UploadFile/File`), untrack `backend/ecommerce.db`.
- `google-generativeai` → `google-genai` migration (deprecation warning at boot).

### T6 — Knowledge Base query endpoint
- Search endpoints over `documents_kb` + `code_repo_kb` (currently write-only — uploads are unretrievable).
- `POST /api/kb/search {query, collection, top_k}` using existing `text_model` embeddings.
- Wire into `KnowledgeBaseModal.jsx` (search box + results list).

### T7 — Model configuration settings (DONE, multi-provider placeholders)
- **Backend:** runtime config persisted in `DATA_DIR/settings.json` (gitignored locally; `/data`
  on the pod) with `GEMINI_MODEL`/`CODE_MODEL` env fallback; `GET /api/settings/model`,
  `PUT /api/settings/model`, `DELETE /api/settings/model` (reset to Gemini env default).
  Provider registry: **Google Gemini (supported)**, **OpenAI**, **Anthropic Claude**,
  **OpenRouter**, **Mistral AI**, **Groq**, **Ollama (local)** — the non-Gemini providers are
  selectable configuration placeholders with suggested model lists and env-key status, but
  compilation is wired only for Gemini. `get_compile_model()` fails loudly with a clear message
  when an unsupported provider is active; `get_code_model()` / `/health` expose
  `provider`, `provider_label`, `provider_supported`, `code_model`, `code_model_source`.
  `PUT` validates provider id + model id per provider (Gemini ids must start with `gemini`);
  `GET` returns providers list `{id,label,supported,models,key_env,key_configured}` without
  ever exposing key values.
- **Frontend:** **Model Settings** card/button in Control Panel shows saved provider/model,
  `custom`/`env default` or `config only` badge; modal (`ModelSettingsModal.jsx`) has a
  provider dropdown, per-provider key status, active model card with unsupported warning,
  config-only banner, provider model chips + free input, Save, Reset to env default, validation
  errors and toast feedback. A touched guard prevents a late settings fetch from overwriting a
  provider/model the user just selected.

---

## 3. Sequencing

```
M1: T0 core + T1 + T2 quick wins (Tier 4 + per-target prompts)   ← correctness foundation, ships alone
M2: T3 batch + scaffold                                          ← depends on T1
M3: T4 workspace (selector, gallery, Monaco)                     ← depends on T3 output shape
M4: T5 debt + T6 KB query (T6 independent — can slip earlier)
```

## 4. Risks / watch items

- **T1 must land before T3** — batch multiplies the empty-code bug ×N.
- Token budget: Tier 4 (+~1K input) + companion HTML output vs wire-format savings — `tokens_per_json` metric (T0) tells us where we land.
- Monaco bundle size (default CDN loader; self-host via vite plugin only if offline matters).
- RunPod A5000 capacity for long batches (host was full for A40; A5000 currently up: pod `k6ldvp360t6at8`).
- **Standing pod policy:** start/create only **A5000 (24 GB) or smaller/cheaper GPUs** in CA-MTL-1 (avoid A40+ unless explicitly approved); stop pods between runs; if the pod id changes, rebuild/redeploy Netlify with the new URL.
- Batch cap (~20) protects the queue; `PIPELINE_LOCK` redesign (T2) improves it further.

## 5. Deferred / out of scope (v1)

- Verify→repair loop (re-prompt with render diff) — candidate after M4.
- LLM ghost-text autocomplete in editor.
- LLM-polished scaffold glue; Expo-managed RN; HTML/Tailwind/Vue targets.
- Image+JSON A/B golden-set study beyond the T0 baseline (full perception-producer comparison: SAM vs VLM capture).
- Local `main` sync (5 commits ahead), container image rebuild (bake rapidocr), `podconsole/` and temp-script cleanup.

## 6. Key findings reference (analysis evidence)

- Ingest empty-code bug: `app.py:842` guard vs `:1347`/`:1411` callers → `("", "")` cached.
- Placeholder caching: `app.py:630-636` → saved at `:1197-1198`; evidence: `ui_html/build_1795253748.html` (358 B of error text).
- Layout normalization: `app.py:219` (`x/1024 … h/1000` on original coords).
- Stage mismatch: `App.jsx:414-434` vs `app.py:1111-1139`.
- Dead code: `step_4_and_orchestrate:675`, `calculate_hybrid_similarity:320`, FAISS `:168-256`.
- Lock: `:95` + `:1050-1053` (`running` before lock; held across Gemini call).
- KB write-only: collections `:109-110`, no query endpoint.
- `easyocr` dead dep: `requirements.txt:30`; no spinner CSS: `index.css` (zero `@keyframes`).
- `ui_jsons/` created (`app.py:19,31`) but never written — the intended source store.

---

## 7. Progress log

### M1 — T0 + T1 + T2 (DONE, not yet runtime-tested)
- **T0:** IR persisted to `ui_jsons/` (`<base>.capture.json` / `<base>.refined.json` with `ir_version`, `source`, `image_ref`); wire-format serializer; validation gate pre-compile + post-refine; `tokens_per_json` log line.
- **T1:** `step_6_code` sentinel fixed; write-side guard `_code_usable`; layout normalized by real image dims; empty SAM masks -> stage failure; FE stage labels aligned to backend `name`; ingest progress counters advance on failure too; `backend/scripts/prune_empty_repo_entries.py` written (dry-run: 32/87 entries broken; **--apply NOT run** — user decision).
- **T2:** Tier 4 image context (`COMPILE_IMAGE_CONTEXT`); per-target prompts (flutter/react_native/react_js) + internal companion HTML; canonical `code`/`target`/`refined_ir`/`artifact_ref`; timeout 180s; lock redesign (`MODEL_LOCK` + `REPO_LOCK`, no lock across Gemini, uuid save ids); `POST /api/compile_from_ir`; `target` form field on `/api/process_ui`.
- **Bug fixed:** stage 7 referenced removed `flutter` var (NameError swallowed -> code never persisted). Now writes `ui_code/build_<ts>_<uuid>.{dart,js,jsx}`.

### M2 — T3 Batch & Scaffold backend (DONE, not yet runtime-tested)
- `POST /api/process_zip` -> `_process_zip_pipeline`: full 7-stage pipeline per image (reuses `_process_ui_pipeline` with an isolated sub-job), per-image try/except, cap `BATCH_MAX_SCREENS` (default 20), progress `{current_file, processed, total, eta_sec}`, result = refs + summary only (no base64).
- Storage: `DATA_DIR/projects/<job_id>/screens/<nn>/{original.*, screen.<ext>, ir.json, ir.refined.json, render_source.html, render.png, sam.png}` + `manifest.json` + `scaffold/`.
- Deterministic scaffold templates: `flutter_app/` (pubspec, main.dart routes, theme.dart from DesignIR seed color, screens), `react_native_app/` bare (package.json, App.js, index.js, app.json, babel/metro config, screens), `react_js_app/` Vite (package.json, vite.config.js, index.html, src/main.jsx, src/App.jsx, screens). Duplicate component names aliased (`Screen2`, dart `as screen_02`).
- Files API: `GET /api/projects/{id}/files`, `GET/PUT /api/projects/{id}/file?path=`, `GET /api/projects/{id}/scaffold.zip` (path-traversal guarded).
- Verified: py_compile OK; offline scaffold harness passes for all 3 targets.
- **Remaining for M2:** none backend-side. FE gallery/run-all is M3 (T4).

### M3 — T4 Workspace UX (DONE, browser smoke-tested against mock backend)
- **Target selector first** in ControlPanel (Flutter / React Native / React.js; HTML/CSS demoted to internal companion); target flows into single run, batch run and CodeView labels.
- **Batch UX:** `▶ Run All` in ControlPanel + ZipGalleryModal, progress bar with `current_file` + ETA, Cancel button (`POST /api/jobs/{id}/cancel`, cooperative stop between screens), `cancelled` badge in workspace.
- **Project Workspace tab** (`BatchWorkspace.jsx`): project bar (target badge, completed/failed/skipped/elapsed), screens gallery with originals + renders + OK/FAIL badges, analysis links (scaffold / generated / DesignIR / refined IR / companion HTML / artifact ref / CLIP / colors), scaffold file tree, screen artifact tree, Monaco editor (per-target completion providers), Save / Reset to generated / Copy / download file, download `scaffold.zip`.
- **Live React preview** (lazy-loaded `@babel/standalone` iframe + React 18 UMD CDN); verified interactive (button click updates state); falls back to rendered snapshot for Flutter / RN / failed screens.
- **Reset to generated survives reloads:** backend snapshots the pristine content of a project file on first PUT under `.originals/` (hidden from file listing); `GET .../file?original=1` returns it; workspace reset fetches it.
- **Resilience:** `pollJob` exponential backoff + `err.job` partial payload; boot health check + "pod asleep" banner/header dot; `firstkut_active_batch` / `firstkut_active_single` resume on reload; run history in localStorage with click-to-open project; non-blocking toast replaces `alert()`.
- **Partial results:** `_process_ui_pipeline` keeps stage 1–6 outputs; failed job's `result` carries them; FE surfaces partial outputs + step statuses.
- Verified: `py -3.14 -m py_compile backend/app.py` OK; `npm run build` OK (main bundle 534 kB, React preview lazy chunk 2.99 MB); browser E2E against mock backend passed (target switch, batch, workspace load, failed screen, Monaco edit → save → reload → reset, live React preview interactivity, toast, run history).
- **Remaining for M3:** none known.

### M4 — T5 debt cleanup + T6 KB query (DONE; KB endpoint + modal browser-tested)

**T5 — debt cleanup**
- **Dead code removed:** `step_4_and_orchestrate`, `calculate_hybrid_similarity`, the unused FAISS layer (`import faiss`, `index`, `memory_metadata`, `build_faiss_index`, `add_to_index`), `JiraWorkspace.jsx` (unreachable; import + render branch removed), `resetApiUrl`, `detectedPagesDebugJson`, and the `"screenshot"` workspace alias (App/Header).
- **Canonical result schema (backend + frontend):** `_process_ui_pipeline` and `_compile_from_ir_job` now return one field per artifact (`code`, `target`, `html`, `json`, `refined_ir`, `artifact_ref`, `sam_preview`, `ocr_text`, `colors`, `html_render_preview`, `clip_similarity`, `model_used`, `reasoning`, `similarity`, `performance_metrics`); all `flutter*` / `html*` / `ui_json*` / `model_engine` / `similarity_logs` / `samPreview` / `ocrText` aliases removed. `_save_screen_artifacts` and the frontend `applyPipelineResult` / partial-result handling read the canonical fields.
- **Pipeline state extracted:** `App.jsx` (1174 → 605 lines) now consumes `frontend/src/state/useImagePipeline.js`, which owns image/ZIP upload, single & batch runs, cancel, resume, health probe, run history, toast, live steps, outputs and tabs; shared `mapBackendSteps` consolidates stage mapping. Polling goes through the single backoff-aware `pollJob` helper.
- **Deps / hygiene:** `easyocr` removed, `rapidocr` added, `faiss-cpu` removed, `google-generativeai` replaced by `google-genai` in `requirements.txt`; unused imports removed (`shutil`, `embedding_functions`, `RedirectResponse`, duplicate `UploadFile/File`, `faiss`); `backend/ecommerce.db` untracked (`git rm --cached`, local file kept) and added to `.gitignore`.
- **Gemini SDK migration:** `_gemini_generate_content` / `_gemini_parts` prefer `google-genai` (`genai.Client` + `GenerateContentConfig` / `HttpOptions`, `types.Part.from_bytes`) and fall back to legacy `google-generativeai` when only that package is installed (current local pod environment). Both compile and Figma generate use the shared adapter; 180s timeout preserved.

**T6 — Knowledge Base query endpoint**
- `POST /api/kb/search` `{query, collection, top_k}` over `documents_kb` / `code_repo_kb` (+ aliases `documents`/`code`/`repo`), `text_model` embeddings under `MODEL_LOCK`, `top_k` clamped 1–50, returns `{query, collection, count, total_indexed, results:[{id, document, metadata, distance, similarity}]}`; empty query / bad collection → 400; empty collection → `[]`.
- `KnowledgeBaseModal.jsx` gained a **Search** tab (query box, collection selector, result count, results with source metadata + match % + snippet); `.tabs-5` grid CSS added; `searchKb` helper in `config.js`.

**Verified:** `py -3.14 -m py_compile backend/app.py` OK; offline KB search harness (`KB_SEARCH_OK` incl. 400 paths, alias mapping, top_k clamp, similarity math); `npm run build` OK; browser smoke test (mock backend) covers target switch → ZIP batch → workspace → edit/save/reload/reset → live React preview interactivity → KB search (documents + code collections, empty-query error) → Figma nav round-trip, with a clean console (only favicon 404).
- **Noted fix during smoke tests:** React live preview now guards empty/loading code and rejects modules without a valid component export (previously an empty `{}` module threw a React "Element type is invalid" error).

### T0–T2 conformance pass (backend gaps closed after plan audit)
- **T0 schema slimming (now implemented):** `step_5_json` drops `id`, `rgb_color`, `visual_features`; typography items are positional tuples `[text, font_size_est, alignment, bbox]`; `classify` understands tuples; compile prompt documents the tuple format.
- **T0 validation gate:** refined IR must pass `_validate_ir` **and** keep ≥ 50% of the input IR element count (`_count_ir_elements`), otherwise the refined IR is rejected and capture IR is kept.
- **T0 golden set + metric:** `docs/golden-set.md` lists the fixed 12-screen baseline (`ui_images/ui_1..12.png`); compile log now emits `tokens_per_json~...`.
- **T1 shared stage registry:** `PIPELINE_STAGES` is the backend source of truth and is exposed via `/health`; frontend `useImagePipeline` adopts those names at boot and on health re-check.
- **T2 retry / fail-loud (now implemented):** `generate_code_with_gemini_model` validates delimiters/parse/size via `_compile_output_problem`, retries **once** on invalid output or API/timeout error, then raises a real `RuntimeError` (no placeholder writes; job status carries the error, partial stage outputs preserved). Missing key now raises too (ingest paths already catch per-file).
- Verified offline: `COMPILE_HARDENING_OK` harness (happy path, invalid→retry→success, invalid×2→fail, API error→retry→success, API error×2→fail, refined-IR count gate, placeholder rejection, slim schema/typography tuples); `py_compile` OK; `npm run build` OK.

### Post-test UI fixes (after user single + batch testing)
- **Render preview sync:** opening a screen-scoped file from the scaffold tree now also selects that screen, so the rendered snapshot/live preview follows it (previously only screen thumbnails changed the selection). Preview image/iframe keyed per screen.
- **Per-screen System Logs + Image Analysis:** backend manifest now stores per-screen `steps`, `performance_metrics`, `ocr_text`, `sam_file`, `html_file`, `similarity`, `reasoning`, `relevance_score`, `coverage_score`, `unresolved_requirements`. The workspace stays mounted while hidden and publishes the selected screen (`batchScreenFocus`, `batchScreenList`, `workspaceScreenIndex`) to shared context; the left System Logs panel shows that screen's 7 stages/meta/runtime/engine/reasoning (with fallback message for older runs), and the Analysis tab shows per-screen SAM/OCR/Colors/JSON/Accuracy + side-by-side original/render with a screen dropdown (and kept selection across tabs).
- **React live preview:** Babel now includes `preset-typescript` (`isTSX/allExtensions`) so generated TS-ish code (e.g. an `interface` found in screen 2 of the live test) previews instead of failing; JS targets are also prompted to avoid TypeScript syntax.
- **UI cleanup:** removed duplicated “Selected screen — analysis” arrow links in the workspace left panel (replaced by compact summary + “Open Image Analysis →”), removed the manifest/project file tree, dropped the internal HTML companion entry from the Code & Preview dropdown (HTML stays available as an internal workspace artifact), removed Copy HTML button; default Code & Preview sub-tab is now target code.
- **Model config tracking:** added **T7 — Model configuration settings (planned)** to the plan (Settings UI/endpoint to view/change active compile model/provider; env fallback; not in current run).
- Verified: backend deployed to pod `5dvmxgtgw6lfeo` and `/health` OK; fresh 2-screen live batch (`00f588a49c17`) stored 7 steps + 6–10 OCR groups + sam_file per screen; local browser test confirmed file-tree switching updates render hash + `SCREEN 02` logs, Analysis per-screen tabs/selector work, and TS screen 2 live preview renders; Netlify redeployed (live asset contains SCREEN ANALYSIS + 5dvm pod URL).

### T7 — Model settings (implemented + deployed)
- Backend `GET/PUT/DELETE /api/settings/model` + `DATA_DIR/settings.json` + `get_code_model()` wired into every compile path; `/health` reports `code_model` + `code_model_source`.
- Live verification on pod `5dvmxgtgw6lfeo`: GET env default `gemini-3.8-flash`; invalid model/provider → 400; PUT `gemini-2.5-flash` → override + health source `override`; DELETE → env default restored.
- Frontend modal deployed to Netlify; browser test confirmed open modal, key status, save (`custom` badge + toast), reset (`env default` + toast), panel button reflects active model.
- Multi-provider follow-up verified live: GET returns 7 providers; PUT OpenAI `gpt-4o` saved and surfaced (`OpenAI • runtime override`, `config only` badge, health `provider_supported:false`); `compile_from_ir` fails loudly with “Provider 'OpenAI' is not supported for compilation yet…”; PUT Anthropic accepted; unknown provider → 400; DELETE resets to Gemini env default `gemini-3.8-flash`. UI provider dropdown, config-only warning, OpenAI save (`config only` badge/toast), and reset all verified in browser after fixing the late-fetch overwrite race.

### Retrieval scoring upgrade + match prompt restore
- **Target-aware reuse:** `_component_usable_for_target()` is the single source of truth for stage-4 classification and stage-5 cache reuse (usable HTML + target code marker-free + matching stored target). Candidate selection prefers reusable target candidates, then target-matching usable HTML, then usable HTML, then parseable IR, then nearest; `json_data` parsing is guarded. `FULL_MATCH` now requires `reusable && target_matched && similarity>=0.85 && coverage>=0.90`; target mismatch can no longer show FULL_MATCH/telemetry divergence.
- **Coverage upgrade:** recursive tree comparison using multiset type F1 (70%) + text-token Jaccard from labels/typography (20%) + hex-color Jaccard (10%), with count-aware unresolved element messages and `coverage_details` breakdown stored in results/manifest. UI renamed to **Retrieval Match Telemetry** (Retrieval Similarity / Design Coverage + breakdown), clearly separate from **CLIP Visual Similarity**.
- **Golden-set eval:** added `backend/scripts/eval_golden_set.py` (`evaluate_only`, no Gemini). Live run on pod `el08qhkldixv5l` (target `react_js`, 12 screens): `ui_1`/`ui_2` (actually stored) → FULL_MATCH 1.0/1.0; other 10 → 8 PARTIAL + 2 NO, 0 errors; average similarity 0.722 / coverage 0.581 — no false-positive FULL_MATCH among unrelated screens.
- **PARTIAL_MATCH prompt:** verified live end-to-end with a non-stored golden screen (`ui_3.png`): modal appeared after the single run with PARTIAL_MATCH, Retrieval Similarity 64%, Design Coverage 60%, target-mismatch note and missing element type; **Yes, Build/Update Repo** opened the Knowledge Base modal, **No, Continue with AI** closed it and reran with `force_ai`. Also added resume-path modal trigger for in-flight single jobs (stores `forceAi` with the active job) and accessibility labels.
- Verified: py_compile OK, offline retrieval unit tests OK (FULL/PARTIAL, target mismatch, recursive/multiset coverage, malformed json, empty repo, target-preferring selection), frontend build OK, backend deployed to pod `el08qhkldixv5l` + Netlify redeployed.

### UI review polish
- Control Panel reordered (CSS order) so primary actions come first: Compile Target → Model Settings → Health → File Input → Uploaded preview → Run → Batch → Recent Runs (collapsible, persisted) → Knowledge Base → System Logs. Upload/Run are now above the fold on first load.
- Project Workspace responsive classes (`.ws-layout/.ws-left/.ws-tree/.ws-main/.ws-editor/.ws-preview/.ws-screens`): narrower desktop widths shrink the side columns/preview; ≤1100px stacks the workspace vertically with a horizontal screen strip, bounded file tree, full-width editor (420px min) and preview below — no more squeezed editor column.
- App title renamed to **FirstKutAI Studio** (header + document title); added **Custom** entry to Connectors dropdown with a Custom Connector workspace (local name/endpoint save); Netlify "Powered by Netlify" badge/HUD hidden via CSS + MutationObserver/removal.
