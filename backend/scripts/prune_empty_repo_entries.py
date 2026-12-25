"""T1 one-off migration: remove empty / placeholder entries from the UI
knowledge-repo collection (ui_components).

These rows were written by the pre-T1 ingest bug: step_6_code's sentinel never
matched, the cache branch returned ("", ""), and the empty code was persisted.
The T1 write-side guard (app._code_usable) prevents new ones; this cleans the
existing rows.

Safe by default: prints what it WOULD delete. Pass --apply to delete.

Usage (repo root):
    py -3.14 backend/scripts/prune_empty_repo_entries.py
    py -3.14 backend/scripts/prune_empty_repo_entries.py --apply
    # pod: run with DATA_DIR=/data (same env as the container)
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

import chromadb

FAILURE_MARKERS = ("Code synthesis failed", "Failed to extract", "synthesis offline")
MIN_CODE_LEN = 100


def _repo_root() -> Path:
    return Path(__file__).resolve().parents[2]


def _chroma_dir() -> Path:
    """Mirror app.py's CHROMA_DIR resolution (local vs DATA_DIR container)."""
    env = os.environ.get("CHROMA_DIR", "").strip()
    if env:
        return Path(env).resolve()
    data_dir = os.environ.get("DATA_DIR", "").strip()
    if data_dir:
        return (Path(data_dir).resolve() / "ui_vector_db").resolve()
    return (_repo_root() / "backend" / "ui_vector_db").resolve()


def _usable(text: str) -> bool:
    text = str(text or "")
    if len(text) < MIN_CODE_LEN:
        return False
    return not any(marker in text for marker in FAILURE_MARKERS)


def _entry_is_broken(meta: dict) -> bool:
    # Same rule as app._code_usable: keep if either artifact is real code.
    code = meta.get("code") or meta.get("flutter_code") or ""
    html = meta.get("html_code") or ""
    return not (_usable(html) or _usable(code))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--apply", action="store_true", help="actually delete broken entries")
    ap.add_argument("--collection", default="ui_components")
    ap.add_argument("--show", type=int, default=10, help="how many broken ids to print")
    args = ap.parse_args()

    chroma_dir = _chroma_dir()
    if not chroma_dir.exists():
        print(f"No ChromaDB directory at {chroma_dir} - nothing to prune.")
        return 0

    client = chromadb.PersistentClient(path=str(chroma_dir))
    collection = client.get_or_create_collection(name=args.collection)
    total = collection.count()
    print(f"Collection '{args.collection}' at {chroma_dir}: {total} entries")

    if total == 0:
        return 0

    data = collection.get(include=["metadatas"])
    ids = data.get("ids") or []
    metas = data.get("metadatas") or []

    broken = [cid for cid, meta in zip(ids, metas) if _entry_is_broken(meta or {})]
    print(f"Broken (empty/placeholder) entries: {len(broken)}")
    for cid in broken[: max(0, args.show)]:
        print(f"  - {cid}")

    if not broken:
        return 0
    if not args.apply:
        print("Dry run - re-run with --apply to delete these entries.")
        return 0

    batch = 100
    for i in range(0, len(broken), batch):
        collection.delete(ids=broken[i:i + batch])
    print(f"Deleted {len(broken)} broken entries. Remaining: {collection.count()}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
