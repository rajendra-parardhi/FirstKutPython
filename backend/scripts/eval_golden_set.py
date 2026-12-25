"""Evaluate the stage-4 retrieval match on the T0 golden set (no Gemini calls).

Runs `POST /api/process_ui` with `evaluate_only=true` for each of the 12 golden
screens (ui_images/ui_1.png .. ui_12.png) against a running backend and prints
retrieval similarity / design coverage / classification plus a summary.

Usage:
    set API_KEY=<backend API key>            (omit if backend has no API_KEY)
    py -3.14 backend/scripts/eval_golden_set.py --api https://<pod>-8000.proxy.runpod.net
    py -3.14 backend/scripts/eval_golden_set.py --api ... --target flutter --limit 12

This is a calibration aid: run it before/after changing retrieval weights or
thresholds to see the distribution / false-positive FULL_MATCH rate.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GOLDEN = [ROOT / "ui_images" / f"ui_{i}.png" for i in range(1, 13)]


def _request(url, method="GET", body=None, headers=None, timeout=60):
    h = {"User-Agent": "curl/8.5.0", **(headers or {})}
    data = body
    if isinstance(body, dict):
        data = json.dumps(body).encode("utf-8")
        h.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            try:
                return resp.status, json.loads(raw)
            except Exception:
                return resp.status, raw
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", errors="replace")[:500]
    except Exception as e:
        return 0, str(e)


def _multipart_eval(image_path: Path, target: str):
    boundary = "----fk" + uuid.uuid4().hex
    parts = [
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{image_path.name}\"\r\n"
        f"Content-Type: image/png\r\n\r\n".encode()
        + image_path.read_bytes() + b"\r\n",
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"evaluate_only\"\r\n\r\ntrue\r\n".encode(),
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"target\"\r\n\r\n{target}\r\n".encode(),
        f"--{boundary}--\r\n".encode(),
    ]
    return b"".join(parts), boundary


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--api", required=True, help="Backend base URL (no trailing slash)")
    ap.add_argument("--api-key", default=os.environ.get("API_KEY", ""), help="x-api-key header value")
    ap.add_argument("--target", default="react_js", choices=("flutter", "react_native", "react_js"))
    ap.add_argument("--limit", type=int, default=12)
    ap.add_argument("--timeout", type=int, default=300)
    args = ap.parse_args()

    base = args.api.rstrip("/")
    headers = {"x-api-key": args.api_key} if args.api_key else {}
    rows = []
    for image in GOLDEN[: max(1, args.limit)]:
        if not image.exists():
            print(f"SKIP missing {image}")
            continue
        body, boundary = _multipart_eval(image, args.target)
        st, start = _request(
            f"{base}/api/process_ui", "POST", body,
            {**headers, "Content-Type": f"multipart/form-data; boundary={boundary}"}, 60,
        )
        if st != 200 or not isinstance(start, dict) or not start.get("job_id"):
            print(f"{image.name}: start failed ({st}) {str(start)[:200]}")
            rows.append({"image": image.name, "error": str(start)[:200]})
            continue
        job_id = start["job_id"]
        deadline = time.time() + args.timeout
        job = {}
        while time.time() < deadline:
            time.sleep(2)
            st2, job = _request(f"{base}/api/jobs/{job_id}", "GET", headers=headers, timeout=30)
            if st2 == 200 and isinstance(job, dict) and job.get("status") in ("completed", "failed"):
                break
        result = (job or {}).get("result") or {}
        row = {
            "image": image.name,
            "status": (job or {}).get("status"),
            "classification": result.get("ir_match_status"),
            "relevance": result.get("relevance_score"),
            "coverage": result.get("coverage_score"),
            "target_matched": result.get("target_matched"),
            "coverage_details": result.get("coverage_details"),
            "error": (job or {}).get("error"),
        }
        rows.append(row)
        print(
            f"{image.name:10s} {str(row['classification']):14s} "
            f"sim={row['relevance']} cov={row['coverage']} target={row['target_matched']}"
            + (f" error={row['error']}" if row.get("error") else "")
        )

    ok = [r for r in rows if r.get("classification")]
    full = [r for r in ok if r["classification"] == "FULL_MATCH"]
    partial = [r for r in ok if r["classification"] == "PARTIAL_MATCH"]
    no = [r for r in ok if r["classification"] == "NO_MATCH"]
    print("\nSUMMARY target=%s evaluated=%d FULL=%d PARTIAL=%d NO=%d errors=%d" % (
        args.target, len(ok), len(full), len(partial), len(no), len(rows) - len(ok)))
    if ok:
        avg_sim = sum(float(r.get("relevance") or 0) for r in ok) / len(ok)
        avg_cov = sum(float(r.get("coverage") or 0) for r in ok) / len(ok)
        print(f"avg_similarity={avg_sim:.3f} avg_coverage={avg_cov:.3f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
