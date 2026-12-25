# Version-2 golden set (T0 baseline)

Fixed 12-screen sample used for repeatable checks of the capture → compile → verify
path (design IR size, `tokens_per_json`, compile success per target, CLIP alignment).
The files already live in `ui_images/`; no new binaries are added to the repo.

| # | screen | file |
|---|--------|------|
| 1 | `ui_1.png` | `ui_images/ui_1.png` |
| 2 | `ui_2.png` | `ui_images/ui_2.png` |
| 3 | `ui_3.png` | `ui_images/ui_3.png` |
| 4 | `ui_4.png` | `ui_images/ui_4.png` |
| 5 | `ui_5.png` | `ui_images/ui_5.png` |
| 6 | `ui_6.png` | `ui_images/ui_6.png` |
| 7 | `ui_7.png` | `ui_images/ui_7.png` |
| 8 | `ui_8.png` | `ui_images/ui_8.png` |
| 9 | `ui_9.png` | `ui_images/ui_9.png` |
| 10 | `ui_10.png` | `ui_images/ui_10.png` |
| 11 | `ui_11.png` | `ui_images/ui_11.png` |
| 12 | `ui_12.png` | `ui_images/ui_12.png` |

## How to use

- Run the batch endpoint with a ZIP containing these files (cap 20), or run each
  through `POST /api/process_ui` with `target=flutter|react_native|react_js`.
- Compare `result.json` (slim DesignIR) size and the backend log line
  `INFO: compile target=... tokens_per_json~...` between prompt/schema changes.
- Track `summary.completed`, `summary.failed`, `clip_similarity` and
  `summary.elapsed_sec` from the batch manifest.

Scope note: this is the T0 size/quality baseline only. A full image+JSON A/B
perception study (SAM vs VLM capture) remains deferred per the plan.
