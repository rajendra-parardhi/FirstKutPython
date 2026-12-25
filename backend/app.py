import os
import sys
from pathlib import Path
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# ---------------------------------------------------------------------------
# Storage layout.
#   Local dev  -> repo root (keeps the historic ui_images/ ui_html/ layout)
#   Container   -> set DATA_DIR=/data (all artefacts then land on a volume)
# ---------------------------------------------------------------------------
_REPO_ROOT = Path(__file__).resolve().parent.parent
_DATA_DIR_ENV = os.environ.get("DATA_DIR")

DATA_DIR = Path(_DATA_DIR_ENV).resolve() if _DATA_DIR_ENV else _REPO_ROOT
IMAGES_DIR = DATA_DIR / "ui_images"
JSONS_DIR = DATA_DIR / "ui_jsons"
HTML_DIR = DATA_DIR / "ui_html"
DART_DIR = DATA_DIR / "ui_images_flutter_code"
# Generated target code (stage-7 promotion) lands here, per-target extension.
CODE_DIR = DATA_DIR / "ui_code"
ASSETS_DIR = DATA_DIR / "assets"

if _DATA_DIR_ENV:
    # Container: everything (including ChromaDB) lives under DATA_DIR
    CHROMA_DIR = Path(os.environ.get("CHROMA_DIR", DATA_DIR / "ui_vector_db")).resolve()
else:
    # Local: preserve the legacy backend/ui_vector_db location
    CHROMA_DIR = Path(os.environ.get("CHROMA_DIR", Path(__file__).resolve().parent / "ui_vector_db")).resolve()

for _folder in (IMAGES_DIR, JSONS_DIR, HTML_DIR, DART_DIR, CODE_DIR, ASSETS_DIR, CHROMA_DIR):
    _folder.mkdir(parents=True, exist_ok=True)

os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE") # Prevents MKL/OMP crashes on Windows
os.environ.setdefault("OMP_NUM_THREADS", "1")         # Limits CPU thread usage for stability

import cv2, json, torch, re, io, base64, time, traceback, asyncio, threading, uuid
import zipfile, tempfile, subprocess, sqlite3
from collections import Counter
from urllib.parse import urlparse
import numpy as np
import chromadb
import pandas as pd
from PIL import Image
from pypdf import PdfReader

# Diagnostic Wrapper for CLIP and Torchvision compatibility
try:
    import torchvision
    import clip
except RuntimeError as re_err:
    if "torchvision::nms" in str(re_err):
        print("\n" + "="*80)
        print("CRITICAL ENVIRONMENT ERROR DETECTED")
        print("Your 'torch' and 'torchvision' versions are incompatible.")
        print("To fix this, please run one of the following commands in your terminal:")
        print("\nFor CPU environments:")
        print("  pip uninstall torch torchvision torchaudio -y")
        print("  pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cpu")
        print("\nFor GPU (CUDA 12.1) environments:")
        print("  pip uninstall torch torchvision torchaudio -y")
        print("  pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu121")
        print("="*80 + "\n")
    raise re_err

from sentence_transformers import SentenceTransformer
from segment_anything import sam_model_registry, SamAutomaticMaskGenerator

# FastAPI Imports
from fastapi import FastAPI, File, UploadFile, Form, HTTPException, Header, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import httpx

# --- SERVER CONFIGURATION (all env-driven) ---------------------------------
# DEVICE: "cuda" when a GPU is present, force with DEVICE=cuda|cpu
DEVICE = os.environ.get("DEVICE") or ("cuda" if torch.cuda.is_available() else "cpu")

PORT = int(os.environ.get("PORT", "8000"))
# Absolute base used when returning asset URLs to the frontend
PUBLIC_BASE_URL = (os.environ.get("PUBLIC_BASE_URL") or f"http://localhost:{PORT}").rstrip("/")
# Comma separated allowlist, e.g. "https://myapp.netlify.app,https://myapp.com"
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
# When set, every /api/* route requires an "x-api-key" header
API_KEY = os.environ.get("API_KEY", "").strip()
# Model tier used for screenshot -> code synthesis
CODE_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash")
# Tier 4 (locked): attach the source screenshot to the compile call (JSON + image -> code + refined IR)
COMPILE_IMAGE_CONTEXT = os.environ.get("COMPILE_IMAGE_CONTEXT", "1").strip().lower() not in ("0", "false", "no", "")
# Compile targets (v1): Flutter, bare React Native, React.js.
# HTML is an internal companion artifact for stage-6 verification/preview, never a user-facing target.
COMPILE_TARGETS = ("flutter", "react_native", "react_js")
# T1: single stage registry, exposed via /health so FE and BE labels cannot drift.
PIPELINE_STAGES = [
    "Knowledge Ingestion",
    "Knowledge Foundry",
    "Structuring & Indexing",
    "IR Retrieval & Verification",
    "Intelligent Orchestration",
    "Visual Alignment Check",
    "Promotion Governance",
]

# ── T7: runtime model settings ───────────────────────────────────────────────
# Persisted in DATA_DIR/settings.json (gitignored locally; /data on the pod) with
# the env var (GEMINI_MODEL / CODE_MODEL) as fallback. Keys never leave the server.
SETTINGS_FILE = DATA_DIR / "settings.json"
SETTINGS_LOCK = threading.RLock()
MODEL_PROVIDER = "gemini"
MODEL_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$")

# Provider registry. Only Google Gemini is wired for compilation today; the
# others are selectable/configuration-only placeholders (compile fails loudly
# with a clear message while they are active).
MODEL_PROVIDERS = {
    "gemini": {
        "label": "Google Gemini",
        "supported": True,
        "key_env": "GEMINI_API_KEY",
        "models": [
            "gemini-3.5-flash",
            "gemini-3.8-flash",
            "gemini-2.5-flash",
            "gemini-2.5-pro",
            "gemini-2.0-flash",
        ],
    },
    "openai": {
        "label": "OpenAI",
        "supported": False,
        "key_env": "OPENAI_API_KEY",
        "models": ["gpt-5", "gpt-4.1", "gpt-4o", "o3", "o4-mini"],
    },
    "anthropic": {
        "label": "Anthropic Claude",
        "supported": False,
        "key_env": "ANTHROPIC_API_KEY",
        "models": [
            "claude-sonnet-4-5",
            "claude-opus-4-1",
            "claude-3-7-sonnet-latest",
            "claude-3-5-haiku-latest",
        ],
    },
    "openrouter": {
        "label": "OpenRouter",
        "supported": False,
        "key_env": "OPENROUTER_API_KEY",
        "models": [
            "openai/gpt-4o",
            "anthropic/claude-3.7-sonnet",
            "google/gemini-2.5-flash",
        ],
    },
    "mistral": {
        "label": "Mistral AI",
        "supported": False,
        "key_env": "MISTRAL_API_KEY",
        "models": ["mistral-large-latest", "codestral-latest", "pixtral-large-latest"],
    },
    "groq": {
        "label": "Groq",
        "supported": False,
        "key_env": "GROQ_API_KEY",
        "models": ["llama-3.3-70b-versatile", "qwen-2.5-coder-32b"],
    },
    "ollama": {
        "label": "Ollama (local)",
        "supported": False,
        "key_env": "OLLAMA_HOST",
        "models": ["qwen2.5-coder:32b", "codestral:latest", "llava:latest"],
    },
}


def _read_settings() -> dict:
    try:
        if SETTINGS_FILE.exists():
            data = json.loads(SETTINGS_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
    except Exception as err:
        print(f"WARNING: could not read settings file: {err}")
    return {}


def _write_settings(data: dict) -> None:
    SETTINGS_FILE.parent.mkdir(parents=True, exist_ok=True)
    tmp = SETTINGS_FILE.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, SETTINGS_FILE)


def _normalize_model_id(value) -> Optional[str]:
    if value is None:
        return None
    model = str(value).strip()
    if model.startswith("models/"):
        model = model[len("models/"):]
    return model


def _valid_model_id(model: Optional[str], provider_id: str = "gemini") -> bool:
    if not model or not MODEL_ID_RE.match(model):
        return False
    if provider_id == "gemini":
        return model.lower().startswith("gemini")
    return True


def _provider_models(provider_id: str) -> list:
    info = MODEL_PROVIDERS.get(provider_id) or {}
    models = list(info.get("models") or [])
    if provider_id == "gemini":
        models = list(dict.fromkeys([CODE_MODEL] + models))
    return models


def _provider_key_configured(provider_id: str) -> bool:
    if provider_id == "gemini":
        return bool(GEMINI_API_KEY and GEMINI_API_KEY != "YOUR_API_KEY_HERE" and GEMINI_AVAILABLE)
    key_env = (MODEL_PROVIDERS.get(provider_id) or {}).get("key_env", "")
    return bool(key_env and os.environ.get(key_env, "").strip())


def _resolve_model_state(data: dict) -> dict:
    provider = str(data.get("provider") or MODEL_PROVIDER).strip().lower()
    if provider not in MODEL_PROVIDERS:
        provider = MODEL_PROVIDER
    info = MODEL_PROVIDERS[provider]
    saved = _normalize_model_id(data.get("code_model"))
    default_model = CODE_MODEL if provider == "gemini" else _provider_models(provider)[0]
    override = saved if _valid_model_id(saved, provider) else None
    return {
        "provider": provider,
        "provider_label": info["label"],
        "provider_supported": info["supported"],
        "code_model": override or default_model,
        "env_default": default_model,
        "override": override,
        "source": "override" if override else "env",
        "key_env": info["key_env"],
    }


def get_model_config() -> dict:
    with SETTINGS_LOCK:
        data = _read_settings()
    return _resolve_model_state(data)


def get_code_model() -> str:
    """Active model name (provider-aware; use get_compile_model for compile)."""
    return get_model_config()["code_model"]


def get_compile_model() -> str:
    """Model for compilation: only Gemini is wired right now; fail loudly otherwise."""
    cfg = get_model_config()
    if not cfg["provider_supported"]:
        raise RuntimeError(
            f"Provider '{cfg['provider_label']}' is not supported for compilation yet. "
            "Open Model Settings and select Google Gemini (or reset to env default)."
        )
    return cfg["code_model"]


def get_model_settings() -> dict:
    with SETTINGS_LOCK:
        data = _read_settings()
    state = _resolve_model_state(data)
    provider = state["provider"]
    models = list(dict.fromkeys(
        ([state["override"]] if state["override"] else [])
        + _provider_models(provider)
    ))
    providers = [
        {
            "id": pid,
            "label": info["label"],
            "supported": info["supported"],
            "models": _provider_models(pid),
            "key_env": info["key_env"],
            "key_configured": _provider_key_configured(pid),
        }
        for pid, info in MODEL_PROVIDERS.items()
    ]
    return {
        **state,
        "gemini_env_default": CODE_MODEL,
        "available_models": [m for m in models if m],
        "providers": providers,
        "key_configured": _provider_key_configured(provider),
        "sdk": GENAI_SDK,
        "supported_note": (
            "Compilation is wired for Google Gemini only right now; "
            "other providers are configuration placeholders."
            if not state["provider_supported"]
            else "Ready for compilation."
        ),
        "updated_at": data.get("updated_at"),
    }

# T2 lock redesign: the old PIPELINE_LOCK was held across the whole pipeline,
# including the Gemini network call, so every job (and every HTTP poll behind it)
# serialized behind one slow LLM request. Locks are now split by what is actually
# shared and non-thread-safe:
#   MODEL_LOCK  -> GPU/model inference (SAM, RapidOCR, CLIP embedding) - short holds
#   REPO_LOCK   -> ChromaDB writes + REPO_REVISION bump - short holds
# Gemini calls and Chroma reads run unlocked, so perception-heavy jobs overlap on
# the network-bound stages instead of queueing behind each other.
MODEL_LOCK = threading.Lock()
REPO_LOCK = threading.Lock()
# In-memory job registry: job_id -> {status, stage, steps, progress, result, error}
JOBS = {}
JOBS_MAX_HISTORY = 50

# Knowledge Repo revision tracker for automatic reruns after indexing
REPO_REVISION = 1

# Initialize Models and databases
text_model = SentenceTransformer('all-MiniLM-L6-v2')
nemotron_model = SentenceTransformer('nvidia/Nemotron-3-Embed-1B-BF16', device=DEVICE)

client = chromadb.PersistentClient(path=str(CHROMA_DIR))
collection = client.get_or_create_collection(name="ui_components")
documents_collection = client.get_or_create_collection(name="documents_kb")
code_collection = client.get_or_create_collection(name="code_repo_kb")

SAM_CHECKPOINT = os.environ.get("SAM_CHECKPOINT", "sam_vit_b_01ec64.pth")

# T5: prefer the current google-genai SDK, fall back to the deprecated
# google-generativeai package on older environments / existing pod images.
try:
    from google import genai as genai_new
    GENAI_SDK = "google-genai"
except ImportError:
    genai_new = None
    GENAI_SDK = None

try:
    import google.generativeai as genai_legacy
    if GENAI_SDK is None:
        GENAI_SDK = "google-generativeai"
except ImportError:
    genai_legacy = None

GEMINI_AVAILABLE = GENAI_SDK is not None

# Retrieve key from environment only (never hardcode secrets)
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()

# Verify if the API key is present
if not GEMINI_API_KEY or GEMINI_API_KEY == "YOUR_API_KEY_HERE":
    print("\n" + "!"*80)
    print("WARNING: MISSING GEMINI API KEY")
    print("Please check your .env file or your environment variable configurations.")
    print("!"*80 + "\n")

# Configure Gemini
_genai_client = None
if GEMINI_AVAILABLE and GEMINI_API_KEY and GEMINI_API_KEY != "YOUR_API_KEY_HERE":
    if GENAI_SDK == "google-genai":
        _genai_client = genai_new.Client(api_key=GEMINI_API_KEY)
    else:
        genai_legacy.configure(api_key=GEMINI_API_KEY)
    print(f"--- Connected to Gemini API successfully ({GENAI_SDK}) ---")


def _gemini_parts(text: str, image_png: bytes = None) -> list:
    """Build SDK-appropriate content parts (text + optional inline PNG)."""
    parts = [text]
    if image_png:
        if GENAI_SDK == "google-genai":
            parts.append(genai_new.types.Part.from_bytes(data=image_png, mime_type="image/png"))
        else:
            parts.append({"inline_data": {
                "mime_type": "image/png",
                "data": base64.b64encode(image_png).decode("utf-8"),
            }})
    return parts


def _gemini_generate_content(model_name: str, system_instruction: str, parts: list, timeout: int = 180) -> str:
    """Single Gemini entry point across both supported SDKs."""
    if not GEMINI_AVAILABLE or not GEMINI_API_KEY or GEMINI_API_KEY == "YOUR_API_KEY_HERE":
        raise RuntimeError("Gemini API is not configured")
    if GENAI_SDK == "google-genai":
        try:
            config = genai_new.types.GenerateContentConfig(
                system_instruction=system_instruction,
                http_options=genai_new.types.HttpOptions(timeout=timeout * 1000),  # ms
            )
        except Exception:
            config = {
                "system_instruction": system_instruction,
                "http_options": {"timeout": timeout * 1000},
            }
        response = _genai_client.models.generate_content(
            model=model_name,
            contents=parts,
            config=config,
        )
        return getattr(response, "text", "") or ""
    model = genai_legacy.GenerativeModel(model_name=model_name, system_instruction=system_instruction)
    try:
        response = model.generate_content(parts, request_options={"timeout": timeout})
    except TypeError:
        # Older google-generativeai builds don't accept request_options.
        response = model.generate_content(parts)
    return getattr(response, "text", "") or ""

# Initialize Vision & OCR Models
print(f"--- System Initializing Backend on {DEVICE} ---")
_rapid_ocr = None

def _get_ocr():
    """Lazily initialize RapidOCR.

    rapidocr is an optional dependency (not installed in the backend image),
    so it must not be imported at module load — a missing package would take
    the whole API down. OCR endpoints fail individually until it is installed.
    """
    global _rapid_ocr
    if _rapid_ocr is None:
        # In production the package lives on the RunPod volume (installed with
        # `pip install --target /data/pylibs`) so it survives container
        # restarts; append it to sys.path rather than relying on env vars.
        if os.path.isdir("/data/pylibs") and "/data/pylibs" not in sys.path:
            sys.path.append("/data/pylibs")
        from rapidocr import RapidOCR
        _rapid_ocr = RapidOCR()
    return _rapid_ocr

# Load segment anything model
model_type = "vit_b"
if "vit_h" in SAM_CHECKPOINT:
    model_type = "vit_h"

sam = sam_model_registry[model_type](checkpoint=SAM_CHECKPOINT).to(DEVICE)
mask_generator = SamAutomaticMaskGenerator(model=sam, points_per_side=12, pred_iou_thresh=0.88, min_mask_region_area=500)
clip_model, clip_preprocess = clip.load("ViT-B/32", device=DEVICE)

# --- UTILITY & CLEANING FUNCTIONS ---

def standardize_for_sam(img_np):
    target_size = 512
    h, w = img_np.shape[:2]
    scale = target_size / max(h, w)
    new_h, new_w = int(h * scale), int(w * scale)
    resized = cv2.resize(img_np, (new_w, new_h))
    pad_h, pad_w = target_size - new_h, target_size - new_w
    top, left = pad_h // 2, pad_w // 2
    padded = cv2.copyMakeBorder(resized, top, pad_h - top, left, pad_w - left,
                                cv2.BORDER_CONSTANT, value=[0, 0, 0])
    return padded, {"top": top, "left": left, "scale": scale, "orig_h": h, "orig_w": w}

def clean_text(text: str) -> str:
    """Removes special characters and normalizes spaces."""
    cleaned = re.sub(r'[^a-zA-Z0-9\s]', '', text)
    return " ".join(cleaned.split())

def extract_flat_text_from_ocr_data(ocr_texts):
    """Safely extracts plain strings whether ocr_texts contains dicts or strings."""
    flat_strings = []
    for sublist in ocr_texts:
        for item in sublist:
            if isinstance(item, dict):
                text_val = item.get("text", "")
                if text_val:
                    flat_strings.append(text_val)
            elif isinstance(item, str) and item:
                flat_strings.append(item)
    return flat_strings

def create_composite_embedding(img_np, ocr_texts, masks):
    # 1. Visual (CLIP) - Output: 512 dim
    img_t = clip_preprocess(Image.fromarray(img_np)).unsqueeze(0).to(DEVICE)
    with torch.no_grad():
        vis_emb = clip_model.encode_image(img_t).cpu().numpy()[0]
   
    # 2. Text/Structural (Nemotron-3-Embed)
    flat_text_list = extract_flat_text_from_ocr_data(ocr_texts)
    combined_text = " ".join(flat_text_list)
    full_text_emb = nemotron_model.encode(combined_text if combined_text else "empty")
    text_emb = full_text_emb[:324]
   
    # 3. Layout (Normalized BBox centers) - Output: 60 dim
    # Normalize by ACTUAL image dimensions: mask bboxes live in original-image
    # coordinates, so the old hardcoded /1024 skewed retrieval for >1024px screenshots.
    img_h, img_w = img_np.shape[:2]
    layout_features = []
    for m in masks[:15]:
        x, y, w, h = m['bbox']
        layout_features.extend([x / img_w, y / img_h, w / img_w, h / img_h])
    while len(layout_features) < 60:
        layout_features.append(0)
    layout_emb = np.array(layout_features[:60])
   
    # 4. Concatenate: 512 + 324 + 60 = 896
    composite = np.concatenate([vis_emb, text_emb, layout_emb])
   
    # Return normalized vector
    norm = np.linalg.norm(composite)
    if norm == 0:
        return composite
    return composite / norm

def _code_marker_free(code: str) -> bool:
    code = str(code or "")
    if len(code) < 100:
        return False
    return not any(marker in code for marker in (
        'Code synthesis failed', 'Failed to extract', 'synthesis offline'))


def _code_usable(flutter: str, html: str, target: str) -> bool:
    """T1 write-side guard: failed/placeholder compilations must never enter the repo."""
    if _code_marker_free(html):
        return True
    return target == "flutter" and _code_marker_free(flutter)


def _wire_ir(ui_json_str: str) -> str:
    """Compact JSON for LLM prompts (the pretty display format stays UI-only)."""
    try:
        return json.dumps(json.loads(ui_json_str), separators=(",", ":"), ensure_ascii=False)
    except Exception:
        return str(ui_json_str)


def _validate_ir(ui_json_str: str) -> dict:
    """T0 gate: reject malformed DesignIR BEFORE spending a Gemini call."""
    ir = json.loads(ui_json_str) if isinstance(ui_json_str, str) else ui_json_str
    if not isinstance(ir, dict) or not isinstance(ir.get("root_components"), list) or not ir["root_components"]:
        raise ValueError("DesignIR validation failed: missing or empty root_components")
    return ir


def _count_ir_elements(ir: dict) -> int:
    """T0 sanity metric: total elements in the DesignIR tree (roots + descendants)."""
    def count(node) -> int:
        if not isinstance(node, dict):
            return 0
        return 1 + sum(count(child) for child in (node.get("children") or []))

    return sum(count(root) for root in ((ir or {}).get("root_components") or []))


def _write_ir_file(base_name: str, ui_json_str: str, source: str, image_ref: str) -> None:
    """T0: every run's IR lands in ui_jsons/ as a durable, versioned source artifact."""
    try:
        try:
            design_ir = json.loads(ui_json_str)
        except Exception:
            design_ir = {"raw": str(ui_json_str)}
        record = {
            "ir_version": design_ir.get("ir_version", "1.0") if isinstance(design_ir, dict) else "1.0",
            "source": source,  # capture (heuristic pipeline) | llm_refined (compile step)
            "image_ref": image_ref,
            "created_at": time.time(),
            "design_ir": design_ir,
        }
        suffix = ".capture.json" if source == "capture" else ".refined.json"
        with open(JSONS_DIR / f"{base_name}{suffix}", "w", encoding="utf-8") as fh:
            json.dump(record, fh, ensure_ascii=False, indent=2)
    except Exception as ir_err:
        print(f"WARNING: IR persistence failed: {ir_err}")


def save_to_memory(img_np, ui_json_str, code, html, ocr_texts, masks,
                   target: str = "flutter", refined_ir: str = None):
    global REPO_REVISION
    try:
        # uuid suffix: jobs now run concurrently, so time.time() alone could
        # collide (and silently overwrite) on two saves in the same second.
        base_name = f"ui_{int(time.time())}_{uuid.uuid4().hex[:8]}"
        image_name = f"{base_name}.png"

        # Image + IR source files survive even when code generation failed,
        # so the screen can be re-compiled later from its JSON (compile_from_ir).
        img_path = str(IMAGES_DIR / image_name)
        cv2.imwrite(img_path, cv2.cvtColor(img_np, cv2.COLOR_RGB2BGR))
        _write_ir_file(base_name, ui_json_str, "capture", image_name)
        if refined_ir:
            _write_ir_file(base_name, refined_ir, "llm_refined", image_name)

        # T1 write-side guard: never persist placeholder/empty code into the repo.
        if not _code_usable(code, html, target):
            print("WARNING: compile output unusable (empty or failure placeholder) — "
                  f"image/IR saved as {base_name}, knowledge-repo write skipped.")
            return base_name

        # Lock order is always REPO_LOCK -> MODEL_LOCK (never reversed) so the
        # embedding model + Chroma write + revision bump stay atomic together.
        with REPO_LOCK:
            with MODEL_LOCK:
                embedding = create_composite_embedding(img_np, ocr_texts, masks)
            collection.add(
                ids=[base_name],
                embeddings=[embedding.tolist()],
                metadatas=[{
                    "json_data": refined_ir or ui_json_str,
                    "flutter_code": code if target == "flutter" else "",
                    "html_code": html,
                    "code": code,
                    "target": target,
                    "filename": image_name,
                }]
            )
            REPO_REVISION += 1
        print(f"INFO: Saved {base_name} to knowledge repo (target={target}, Rev: {REPO_REVISION}).")
        return base_name
    except Exception as db_err:
        print(f"WARNING: save_to_memory encountered an error: {str(db_err)}")
        return None

# --- HELPER UTILS ---
def bytes_to_numpy(image_bytes: bytes) -> np.ndarray:
    nparr = np.frombuffer(image_bytes, np.uint8)
    img_bgr = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    return cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)

def numpy_to_base64(img_np: np.ndarray) -> str:
    img_bgr = cv2.cvtColor(img_np, cv2.COLOR_RGB2BGR)
    _, buffer = cv2.imencode('.png', img_bgr)
    return base64.b64encode(buffer).decode('utf-8')

def find_image_refs_recursive(obj, refs_set):
    if isinstance(obj, dict):
        if obj.get("type") == "IMAGE" and "imageRef" in obj:
            refs_set.add(obj["imageRef"])
        for val in obj.values():
            find_image_refs_recursive(val, refs_set)
    elif isinstance(obj, list):
        for item in obj:
            find_image_refs_recursive(item, refs_set)

def replace_image_paths_recursive(obj, ref_mapping):
    if isinstance(obj, dict):
        if obj.get("type") == "IMAGE" and "imageRef" in obj:
            ref = obj["imageRef"]
            if ref in ref_mapping:
                obj["src"] = ref_mapping[ref]
        for val in obj.values():
            replace_image_paths_recursive(val, ref_mapping)
    elif isinstance(obj, list):
        for item in obj:
            replace_image_paths_recursive(item, ref_mapping)

# --- ENHANCED IR EVALUATION & COVERAGE ENGINE ---
def _component_html_usable(md) -> bool:
    """True when a Knowledge-Repo component carries renderable HTML code.

    The repo also holds entries written by failed runs (empty strings or
    '<!-- Code synthesis failed ... -->' placeholders). Serving one of those
    as a FULL_MATCH would hand the UI an empty page, so retrieval and the
    stage-5 cache branch must skip them.
    """
    if not isinstance(md, dict):
        return False
    html = str(md.get('html_code') or '').strip()
    if len(html) < 100:
        return False
    return not any(marker in html for marker in (
        'Code synthesis failed', 'Failed to extract', 'synthesis offline'))


def _component_usable_for_target(md, target: Optional[str] = None) -> bool:
    """A candidate can be reused for `target` only when it has usable HTML,
    usable target code AND a matching stored target (single source of truth for
    both stage-4 classification and stage-5 cache reuse)."""
    if not isinstance(md, dict) or not _component_html_usable(md):
        return False
    if target and str(md.get("target") or "flutter") != target:
        return False
    code = str(md.get("code") or md.get("flutter_code") or "").strip()
    return _code_marker_free(code)


def _parse_candidate_ir(md: dict) -> dict:
    """Safely parse candidate metadata's stored DesignIR (old rows may be bad)."""
    try:
        parsed = json.loads((md or {}).get("json_data") or "{}")
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def _flatten_ir_nodes(ir: dict) -> list:
    nodes = []

    def walk(items):
        for node in items or []:
            if not isinstance(node, dict):
                continue
            nodes.append(node)
            walk(node.get("children") or [])

    if isinstance(ir, dict):
        walk(ir.get("root_components") or [])
    return nodes


def _ir_text_tokens(nodes: list) -> set:
    labels = []
    for node in nodes:
        label = node.get("label")
        if isinstance(label, str) and label.strip():
            labels.append(label)
        for item in node.get("typography") or []:
            if isinstance(item, (list, tuple)) and item and isinstance(item[0], str):
                labels.append(item[0])
            elif isinstance(item, dict) and isinstance(item.get("text"), str):
                labels.append(item["text"])
    tokens = set()
    for label in labels:
        tokens.update(re.findall(r"[a-z0-9]{2,}", label.lower()))
    return tokens


def _ir_colors(nodes: list) -> set:
    colors = set()
    for node in nodes:
        color = str(node.get("hex_color") or "").strip().upper()
        if re.fullmatch(r"#[0-9A-F]{6}", color):
            colors.add(color)
    return colors


def _jaccard(a: set, b: set) -> float:
    if not a and not b:
        return 1.0
    union = a | b
    return len(a & b) / len(union) if union else 1.0


def _coverage_from_irs(current_ir: dict, candidate_ir: dict):
    """Recursive, count-aware coverage score in [0, 1].

    0.70 * type F1 (multiset precision+recall over all recursive nodes)
  + 0.20 * text token Jaccard (labels + typography)
  + 0.10 * hex color Jaccard
    Returns (coverage, unresolved_requirements, details).
    """
    current_nodes = _flatten_ir_nodes(current_ir)
    candidate_nodes = _flatten_ir_nodes(candidate_ir)
    if not current_nodes:
        return 0.0, ["No elements in DesignIR"], {
            "type_f1": 0.0, "type_precision": 0.0, "type_recall": 0.0,
            "text_similarity": 0.0, "color_similarity": 0.0,
            "required_elements": 0, "candidate_elements": len(candidate_nodes),
        }

    required_types = Counter(str(n.get("type") or "container") for n in current_nodes)
    candidate_types = Counter(str(n.get("type") or "container") for n in candidate_nodes)
    required_total = sum(required_types.values())
    candidate_total = sum(candidate_types.values())
    matched = sum(min(count, candidate_types.get(t, 0)) for t, count in required_types.items())
    recall = matched / max(required_total, 1)
    precision = matched / max(candidate_total, 1) if candidate_total else 0.0
    type_f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0

    text_similarity = _jaccard(_ir_text_tokens(current_nodes), _ir_text_tokens(candidate_nodes))
    color_similarity = _jaccard(_ir_colors(current_nodes), _ir_colors(candidate_nodes))

    coverage = 0.70 * type_f1 + 0.20 * text_similarity + 0.10 * color_similarity
    coverage = max(0.0, min(1.0, coverage))

    unresolved = []
    for req_type, need in required_types.items():
        have = candidate_types.get(req_type, 0)
        if have < need:
            unresolved.append(f"Unmatched element type: {req_type} (required {need}, found {have})")
    details = {
        "type_f1": round(type_f1, 3),
        "type_precision": round(precision, 3),
        "type_recall": round(recall, 3),
        "text_similarity": round(text_similarity, 3),
        "color_similarity": round(color_similarity, 3),
        "required_elements": required_total,
        "candidate_elements": candidate_total,
    }
    return coverage, unresolved, details


def _no_match_result(req_types, summary, message_key=None):
    return {
        "relevance_score": 0.0,
        "coverage_score": 0.0,
        "retrieval_distance": None,
        "target_matched": False,
        "reusable_match": False,
        "coverage_details": None,
        "classification": "NO_MATCH",
        "candidate": None,
        "unresolved_requirements": req_types if req_types else (["UI Components Blueprint"] if message_key == "empty" else []),
        "summary": summary,
        "repo_revision": REPO_REVISION,
    }


def evaluate_ir_coverage_and_relevance(query_emb: np.ndarray, ui_json_str: str,
                                       target: Optional[str] = None) -> Dict[str, Any]:
    try:
        current_ir = json.loads(ui_json_str) if isinstance(ui_json_str, str) else ui_json_str
    except Exception:
        current_ir = {}
    if not isinstance(current_ir, dict):
        current_ir = {}

    root_components = current_ir.get("root_components", [])
    req_types = [c.get("type", "container") for c in root_components if isinstance(c, dict)]

    # Verify if collection has indexed data
    count = collection.count()
    if count == 0:
        return _no_match_result(req_types, "Knowledge Repo has 0 indexed components.", message_key="empty")

    # Fetch a few more candidates so target filtering still has options.
    results = collection.query(query_embeddings=[query_emb.tolist()], n_results=min(8, count))
    if not results or not results.get("metadatas") or not results["metadatas"][0]:
        return _no_match_result(req_types, "No matching candidate vectors found in Knowledge Repo.")

    metadatas = [m for m in results["metadatas"][0] if m]
    raw_distances = results.get("distances") or [[]]
    distances = raw_distances[0] if raw_distances and raw_distances[0] else [2.0] * len(metadatas)
    if not metadatas:
        return _no_match_result(req_types, "No candidate with usable metadata found in Knowledge Repo.")
    if len(distances) < len(metadatas):
        distances = list(distances) + [2.0] * (len(metadatas) - len(distances))
    hits = list(zip(metadatas, [float(d) for d in distances]))

    # Candidate selection priority (distance order preserved within each tier):
    # 1) reusable for this target (usable HTML + target code + matching target)
    # 2) target-matching usable HTML (code may need attention)
    # 3) usable HTML from any target
    # 4) nearest candidate with parseable DesignIR
    # 5) nearest candidate at all (relevance/coverage stay honest -> Gemini path)
    candidate, distance = None, 2.0
    selectors = (
        lambda md: _component_usable_for_target(md, target) and bool(_parse_candidate_ir(md).get("root_components")),
        lambda md: _component_html_usable(md) and (not target or str(md.get("target") or "flutter") == target) and bool(_parse_candidate_ir(md).get("root_components")),
        lambda md: _component_html_usable(md) and bool(_parse_candidate_ir(md).get("root_components")),
        lambda md: bool(_parse_candidate_ir(md).get("root_components")),
        lambda md: True,
    )
    for predicate in selectors:
        for md, dist in hits:
            if predicate(md):
                candidate, distance = md, dist
                break
        if candidate is not None:
            break

    # Normalized similarity: embeddings are L2-normalized so squared-L2 d = 2 - 2*cos
    relevance_score = max(0.0, min(1.0, 1.0 - (float(distance) / 2.0)))

    candidate_ir = _parse_candidate_ir(candidate)
    coverage_score, unresolved, coverage_details = _coverage_from_irs(current_ir, candidate_ir)
    target_matched = (not target) or (str(candidate.get("target") or "flutter") == target)
    reusable = _component_usable_for_target(candidate, target)

    # FULL_MATCH requires a genuinely reusable, target-matching candidate.
    if reusable and target_matched and relevance_score >= 0.85 and coverage_score >= 0.90:
        classification = "FULL_MATCH"
    elif relevance_score >= 0.60 or coverage_score >= 0.50:
        classification = "PARTIAL_MATCH"
    else:
        classification = "NO_MATCH"

    return {
        "relevance_score": round(relevance_score, 3),
        "coverage_score": round(coverage_score, 3),
        "retrieval_distance": round(float(distance), 4),
        "target_matched": bool(target_matched),
        "reusable_match": bool(reusable),
        "coverage_details": coverage_details,
        "classification": classification,
        "candidate": candidate,
        "unresolved_requirements": unresolved,
        "repo_revision": REPO_REVISION,
        "summary": (
            f"Retrieval: {classification} "
            f"(Similarity: {round(relevance_score * 100, 1)}%, "
            f"Coverage: {round(coverage_score * 100, 1)}%)"
        ),
    }

def step_1_sam(input_img):
    print("DEBUG: Starting SAM segmentation...")
    img_np = np.array(input_img)
    padded_img, meta = standardize_for_sam(img_np)
    print("DEBUG: Generating masks...")
   
    masks = mask_generator.generate(padded_img)
    print(f"DEBUG: SAM completed with {len(masks)} masks.")
    import gc
    gc.collect()
   
    for m in masks:
        x, y, w, h = m['bbox']
        m['bbox'] = [
            max(0, int((x - meta['left']) / meta['scale'])),
            max(0, int((y - meta['top']) / meta['scale'])),
            int(w / meta['scale']),
            int(h / meta['scale'])
        ]
   
    return padded_img, masks, img_np, meta

def step_2_ocr(masks, ocr_img):
    """
    RapidOCR text extraction: accurately preserves geometry coordinates,
    confidence metrics, and calculates proportional font size estimates.
    """
    if not masks:
        return [], [], "No masks found."
    if ocr_img is None:
        return [], [], "No OCR image found."
       
    ocr_img_np = np.array(ocr_img)
    result = _get_ocr()(ocr_img_np)
   
    assigned_text_objects = [[] for _ in range(len(masks))]
   
    if not result or result.boxes is None or not result.txts:
        return assigned_text_objects, assigned_text_objects, "Step 2 Done: No text detected"
   
    # Iterate through exact detection boxes, text lines, and confidence values
    for bbox, text, prob in zip(result.boxes, result.txts, result.scores):
        xs = [pt[0] for pt in bbox]
        ys = [pt[1] for pt in bbox]
        tx_min, tx_max = int(min(xs)), int(max(xs))
        ty_min, ty_max = int(min(ys)), int(max(ys))
        tw = max(1, tx_max - tx_min)
        th = max(1, ty_max - ty_min)
        text_area = tw * th
       
        cleaned = clean_text(text)
        if not cleaned:
            continue

        text_item = {
            "text": cleaned,
            "bbox": [tx_min, ty_min, tw, th],
            "font_size_est": max(8, int(th * 0.82)),
            "confidence": round(float(prob), 2)
        }
       
        best_idx = -1
        min_mask_area = float('inf')
       
        # 1. Match against SAM segment masks via Intersection over Area
        for idx, m in enumerate(masks):
            mx, my, mw, mh = m['bbox']
           
            ix_min = max(tx_min, mx)
            iy_min = max(ty_min, my)
            ix_max = min(tx_max, mx + mw)
            iy_max = min(ty_max, my + mh)
           
            if ix_max > ix_min and iy_max > iy_min:
                overlap_area = (ix_max - ix_min) * (iy_max - iy_min)
                if overlap_area > (text_area * 0.35):
                    mask_area = mw * mh
                    if mask_area < min_mask_area:
                        min_mask_area = mask_area
                        best_idx = idx
                       
        if best_idx != -1:
            assigned_text_objects[best_idx].append(text_item)
        else:
            # 2. Geometric fallback: pair to the closest mask center
            t_cx = tx_min + tw / 2.0
            t_cy = ty_min + th / 2.0
            min_dist = float('inf')
            closest_idx = 0
            for idx, m in enumerate(masks):
                mx, my, mw, mh = m['bbox']
                m_cx = mx + mw / 2.0
                m_cy = my + mh / 2.0
                dist = (t_cx - m_cx)**2 + (t_cy - m_cy)**2
                if dist < min_dist:
                    min_dist = dist
                    closest_idx = idx
            assigned_text_objects[closest_idx].append(text_item)

    return assigned_text_objects, assigned_text_objects, "Step 2 Done: RapidOCR Finished"

def step_3_color(masks, img_np):
    colors_hex = []
    colors_rgb_str = []
    img_h, img_w = img_np.shape[:2]
   
    for m in masks:
        x, y, w, h = [int(v) for v in m["bbox"]]
        x1, y1, x2, y2 = max(0, x), max(0, y), min(img_w, x + w), min(img_h, y + h)
        crop = img_np[y1:y2, x1:x2]

        if crop.size == 0:
            colors_hex.append("#FFFFFF")
            colors_rgb_str.append("rgb(255, 255, 255)")
            continue

        if len(crop.shape) == 2:
            crop = cv2.cvtColor(crop, cv2.COLOR_GRAY2RGB)
        elif crop.shape[2] == 4:
            crop = cv2.cvtColor(crop, cv2.COLOR_RGBA2RGB)

        mean = crop.mean(axis=(0,1)).astype(int)
       
        r = mean[0] if len(mean) > 0 else 255
        g = mean[1] if len(mean) > 1 else 255
        b = mean[2] if len(mean) > 2 else 255
       
        colors_hex.append('#{:02x}{:02x}{:02x}'.format(r, g, b))
        colors_rgb_str.append(f"rgb({r}, {g}, {b})")

    return colors_hex, colors_rgb_str, "Step 3 Done: Color Extraction Finished"

# --- GEMINI DYNAMIC MODEL GENERATION STAGE (ELABORATE SYNTHESIS ENGINE) ---

def _compile_output_problem(code_part: str, html_part: str):
    """T2 output validation (delimiters / parse / size) before accepting a response."""
    if not code_part:
        return "missing [TARGET_START]...[TARGET_END] code block"
    if not html_part:
        return "missing [HTML_START]...[HTML_END] companion block"
    if len(code_part.strip()) < 40:
        return f"target code too short ({len(code_part.strip())} chars)"
    if len(html_part.strip()) < 20:
        return f"companion HTML too short ({len(html_part.strip())} chars)"
    for marker in ("Code synthesis failed", "Failed to extract", "synthesis offline"):
        if marker in code_part or marker in html_part:
            return f"failure placeholder in output ({marker})"
    return None


def _parse_compile_response(response_text: str, target: str):
    """Extract (target_code, companion_html, refined_ir_or_None) from a Gemini response."""
    def _extract(open_tag: str, close_tag: str) -> str:
        m = re.search(rf"\[{open_tag}\](.*?)\[{close_tag}\]", response_text, re.DOTALL | re.IGNORECASE)
        return m.group(1).strip() if m else ""

    code_part = _extract("TARGET_START", "TARGET_END")
    html_part = _extract("HTML_START", "HTML_END")
    refined_ir = _extract("IR_START", "IR_END") or None

    if not code_part and target == "flutter":
        # Legacy delimiter fallback (older prompts emitted [FLUTTER_START]).
        code_part = _extract("FLUTTER_START", "FLUTTER_END")

    if not code_part or not html_part:
        code_blocks = re.findall(r"```(?:dart|javascript|jsx|tsx|html|css|xml)?\s*(.*?)\s*```", response_text, re.DOTALL)
        if len(code_blocks) >= 2:
            first, second = code_blocks[0], code_blocks[1]
            target_keywords = ("import", "Widget", "BuildContext", "StyleSheet", "export default")
            if any(kw in first for kw in target_keywords):
                code_part = code_part or first
                html_part = html_part or second
            else:
                html_part = html_part or first
                code_part = code_part or second
        elif len(code_blocks) == 1:
            block = code_blocks[0]
            if any(kw in block for kw in ("Widget", "BuildContext", "StyleSheet", "export default")):
                code_part = code_part or block
            else:
                html_part = html_part or block

    code_part = re.sub(r"^```(?:dart|javascript|jsx|tsx|flutter)?\s*", "", code_part or "")
    code_part = re.sub(r"\s*```$", "", code_part).strip()
    html_part = re.sub(r"^```(?:html|xml)?\s*", "", html_part or "")
    html_part = re.sub(r"\s*```$", "", html_part).strip()
    return code_part, html_part, refined_ir


def generate_code_with_gemini_model(model_name: str, ui_json_str: str, unresolved: list = None,
                                    image_np: np.ndarray = None, target: str = "flutter") -> tuple:
    """T2 compile step: DesignIR JSON (+ source screenshot, Tier 4) -> target code +
    companion HTML (internal verification artifact) + conditional refined IR.
    Validation failure / API error retries ONCE, then fails loudly (raises) so the
    job status carries the real error instead of persisting a placeholder.
    Returns (code, html, refined_ir_or_None)."""
    if not GEMINI_AVAILABLE or not GEMINI_API_KEY or GEMINI_API_KEY == "YOUR_API_KEY_HERE":
        raise RuntimeError("Gemini API key is not configured on the server")

    target = target if target in COMPILE_TARGETS else "flutter"
    target_rules = {
        "flutter": (
            "The TARGET code is Flutter: a compile-ready StatelessWidget or StatefulWidget with all "
            "necessary imports, translating the hierarchy into Column, Row, Stack, Container and Padding "
            "trees, with InkWell/Ink interactions."
        ),
        "react_native": (
            "The TARGET code is a bare React Native component: a functional component using only RN "
            "primitives (View, Text, ScrollView, TouchableOpacity, StyleSheet.create) — NEVER HTML tags "
            "or CSS — styled via StyleSheet with exact hex colors. Use plain JavaScript only — no "
            "TypeScript syntax, interfaces, or type annotations."
        ),
        "react_js": (
            "The TARGET code is a React.js functional component (hooks allowed, export default) with "
            "self-contained styling (style objects or a scoped <style> block) and semantic HTML elements "
            "inside JSX, using exact hex colors. Use plain JavaScript/JSX only — no TypeScript syntax, "
            "interfaces, or type annotations (the file extension is .jsx)."
        ),
    }[target]

    wire_ir = _wire_ir(ui_json_str)
    print(f"INFO: compile target={target} tokens_per_json~{len(wire_ir) // 4} "
          f"image_context={'on' if (COMPILE_IMAGE_CONTEXT and image_np is not None) else 'off'}")

    unresolved_note = f"\nUnresolved specifications to satisfy:\n{', '.join(unresolved)}" if unresolved else ""

    system_instruction = (
        "You are an Elite Frontend Architect specializing in pixel-accurate, "
        "production-ready UI reverse-engineering from hierarchical DesignIR specifications.\n\n"
        "CORE ARCHITECTURAL DIRECTIVES:\n"
        "1. STRICT HIERARCHICAL INTEGRITY:\n"
        "   - The input JSON is a nested Tree where parent containers encompass their child elements.\n"
        "   - Never flatten the component hierarchy. Reflect the parent-child container relationships directly.\n\n"
        "2. VISUAL STYLING & TYPOGRAPHY RESOLUTION:\n"
        "   - Use exact 'hex_color' attributes for backgrounds, text colors, and borders.\n"
        "   - Use 'bbox' coordinate boxes to derive proportions, margins, alignments, and aspect ratios. "
        "     NEVER use fragile fixed pixel heights on overall viewports; use flexible, fluid responsive units.\n"
        "   - Honor 'typography' items: positional tuples [text, font_size_est, alignment, bbox] where "
        "alignment is 'left'|'center'|'right'. Reproduce the exact wording, estimated size and alignment.\n"
        "   - Buttons must have interactive hover/focus states or InkWell ripple handlers.\n"
        "   - Inputs must include proper placeholder texts, borders, rounded radii, and focus outlines.\n\n"
        "3. TARGET-SPECIFIC OUTPUT:\n"
        f"   - {target_rules}\n\n"
        "4. MANDATORY DELIMITER FORMATTING (no conversational text outside these blocks):\n"
        "   - Wrap the TARGET code strictly between [TARGET_START] and [TARGET_END].\n"
        "   - Also produce a self-contained HTML+CSS reference render of the SAME design, strictly "
        "between [HTML_START] and [HTML_END] (used only for internal visual verification; keep it faithful).\n"
        "   - SCREENSHOT GROUND TRUTH: when an image is attached, it is authoritative. If the DesignIR "
        "JSON is wrong or incomplete relative to it (missing elements, wrong hierarchy/types/labels, or "
        "visual attributes JSON cannot express such as corner radius, shadows, gradients, icons), output a "
        "corrected DesignIR — same schema, keep ir_version — strictly between [IR_START] and [IR_END]. "
        "If the JSON already matches the screenshot, output NOTHING between those markers.\n"
        "   - The [TARGET] and [HTML] blocks are mandatory; the [IR] block is optional."
    )
    user_prompt = (
        f"Translate the following Enriched DesignIR JSON blueprint into production-ready code for the "
        f"selected target:{unresolved_note}\n\n"
        f"DesignIR JSON Blueprint (compact):\n{wire_ir}"
    )

    png_bytes = None
    if COMPILE_IMAGE_CONTEXT and image_np is not None:
        try:
            png_bytes = cv2.imencode(".png", cv2.cvtColor(image_np, cv2.COLOR_RGB2BGR))[1].tobytes()
        except Exception as img_err:
            print(f"WARNING: could not attach image context: {img_err}")

    response_text = ""
    last_error = None
    code_part = html_part = refined_ir = None
    for attempt in range(2):
        prompt_text = user_prompt
        if attempt == 1:
            prompt_text = (
                user_prompt
                + f"\n\nIMPORTANT: A previous attempt was rejected ({last_error}). "
                "Reply with ONLY the required delimited blocks: [TARGET_START]...[/TARGET_END], "
                "[HTML_START]...[/HTML_END], and optionally [IR_START]...[/IR_END]. "
                "No text outside the blocks; both TARGET and HTML blocks are mandatory."
            )
        parts = _gemini_parts(prompt_text, png_bytes)
        try:
            response_text = _gemini_generate_content(model_name, system_instruction, parts, timeout=180)
            if not (response_text or "").strip():
                raise ValueError("Empty response received from Google Generative AI gateway.")
        except Exception as gemini_err:
            last_error = str(gemini_err)
            print(f"WARNING: Gemini synthesis attempt {attempt + 1}/2 failed on '{model_name}': {last_error}")
            if attempt == 0:
                continue
            raise RuntimeError(
                f"Gemini synthesis failed on model tier '{model_name}' after retry: {last_error}"
            ) from gemini_err

        code_part, html_part, refined_ir = _parse_compile_response(response_text, target)
        problem = _compile_output_problem(code_part, html_part)
        if problem is None:
            break
        last_error = problem
        print(f"WARNING: Gemini output attempt {attempt + 1}/2 rejected: {problem}")
        if attempt == 1:
            raise RuntimeError(f"Compile output validation failed after retry: {problem}")

    # Optional refined IR: accept only when it passes the T0 validation gate
    # (schema + element count >= ~50% of the input IR).
    if refined_ir:
        try:
            refined_obj = _validate_ir(refined_ir)
            source_obj = json.loads(ui_json_str) if isinstance(ui_json_str, str) else ui_json_str
            source_count = _count_ir_elements(source_obj) if isinstance(source_obj, dict) else 0
            refined_count = _count_ir_elements(refined_obj)
            if source_count and refined_count < max(1, int(source_count * 0.5)):
                raise ValueError(
                    f"refined IR too small ({refined_count} vs {source_count} input elements)"
                )
            refined_ir = json.dumps(refined_obj, ensure_ascii=False)
        except Exception as refine_err:
            print(f"NOTE: refined IR rejected by validation gate ({refine_err}); keeping capture IR.")
            refined_ir = None

    return code_part, html_part, refined_ir

def step_5_json(masks, texts, colors_hex, colors_rgb_str, img_np):
    """
    Constructs the Enriched DesignIR JSON AST with precise typography coordinates,
    font sizes, color mappings, and parent-child container hierarchy.
    """
    if not masks:
        return "{}", "{}", "No elements generated."
   
    components = []
   
    for i in range(len(masks)):
        bbox = masks[i]['bbox']
        raw_text_items = texts[i] if i < len(texts) else []
       
        # Build normalized typography objects
        typography_list = []
        label_parts = []
        for t in raw_text_items:
            if isinstance(t, dict):
                label_parts.append(t.get("text", ""))
                # Compute alignment relative to this component's horizontal center
                comp_x, _, comp_w, _ = bbox
                tx, _, tw, _ = t.get("bbox", [comp_x, 0, comp_w, 0])
                if comp_w > 0:
                    t_center = tx + tw / 2.0
                    c_center = comp_x + comp_w / 2.0
                    offset = abs(t_center - c_center)
                    if offset < (comp_w * 0.16):
                        align_str = "center"
                    elif tx < (comp_x + comp_w * 0.35):
                        align_str = "left"
                    else:
                        align_str = "right"
                else:
                    align_str = "left"
               
                # T0 schema slimming: positional tuple [text, font_size_est, alignment, bbox].
                typography_list.append([
                    t.get("text", ""),
                    t.get("font_size_est"),
                    align_str,
                    t.get("bbox"),
                ])
            elif isinstance(t, str) and t.strip():
                label_parts.append(t)
                typography_list.append([t, None, "left", None])

        joined_label = " ".join([lp for lp in label_parts if lp])

        components.append({
            "type": "container",
            "bbox": [int(v) for v in bbox],
            "label": joined_label,
            "typography": typography_list,
            "hex_color": colors_hex[i] if i < len(colors_hex) else "#FFFFFF",
            "children": []
        })

    components.sort(key=lambda c: (c['bbox'][2] * c['bbox'][3]), reverse=True)
   
    root_elements = []
    for i in range(len(components)):
        is_child = False
        for j in range(len(components)):
            if i == j: continue
            b1 = components[i]['bbox']
            b2 = components[j]['bbox']
            if (b1[0] >= b2[0] and b1[1] >= b2[1] and
                (b1[0]+b1[2]) <= (b2[0]+b2[2]) and
                (b1[1]+b1[3]) <= (b2[1]+b2[3])):
                components[j]['children'].append(components[i])
                is_child = True
                break
        if not is_child:
            root_elements.append(components[i])

    def _typo_alignment(entry):
        if isinstance(entry, dict):
            return entry.get("alignment")
        if isinstance(entry, (list, tuple)) and len(entry) >= 3:
            return entry[2]
        return None

    def classify(comp):
        lower_text = comp['label'].lower()
        has_center_typo = any(_typo_alignment(t) == "center" for t in comp.get("typography", []))
       
        if any(kw in lower_text for kw in ["login", "submit", "button", "next", "sign in", "sign up", "continue"]):
            comp['type'] = "button"
        elif any(kw in lower_text for kw in ["email", "password", "input", "search", "enter "]):
            comp['type'] = "input"
        elif has_center_typo and len(comp.get("children", [])) == 0 and comp["bbox"][3] < 70:
            comp['type'] = "button"
        elif comp['label']:
            comp['type'] = "text"
           
        for child in comp['children']:
            classify(child)

    for root in root_elements:
        classify(root)

    design_ir = {
        "ir_type": "DesignIR_Enriched",
        "ir_version": "1.0",
        "metadata": {
            "total_elements": len(components),
            "image_size": [img_np.shape[1], img_np.shape[0]],
            "ocr_engine": "RapidOCR-ONNX"
        },
        "root_components": root_elements
    }
   
    return json.dumps(design_ir, indent=2), json.dumps(design_ir), "Step 5 Done: Enriched Hierarchical JSON"

def step_6_code(ui_json_str, img_np, texts, masks, target: str = "flutter"):
    """Ingest-time compile: ALWAYS generate. The old match_id sentinel made every
    folder/zip ingest take the cache branch and store empty code (T1 fix);
    save_to_memory (with its write-side guard) runs inside this call."""
    active_model = get_compile_model()
    code, html, refined = generate_code_with_gemini_model(
        active_model, ui_json_str, None, image_np=img_np, target=target)
    try:
        save_to_memory(img_np, ui_json_str, code, html, texts, masks,
                       target=target, refined_ir=refined)
    except Exception as save_err:
        print(f"Database Cache Write Warning: {save_err}")

    return code, html, f"Synthesized with Gemini API ({active_model})"

# --- HYBRID RENDERING ENGINE ---

def render_html_to_image(html_code: str, ui_json_str: str) -> np.ndarray:
    if "synthesis failed" in html_code or "synthesis offline" in html_code or "Failed to extract" in html_code:
        print("HTML Code Generation Failed. Showing generation failure canvas in comparison tab...")
       
        err_canvas = np.zeros((1024, 512, 3), dtype=np.uint8) + 245
        cv2.putText(err_canvas, "[HTML Synthesis Failed]", (50, 450), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (50, 50, 200), 2)
        cv2.putText(err_canvas, "Similarity comparison is suspended", (50, 500), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (100, 110, 120), 1)
        cv2.putText(err_canvas, "until code generates successfully.", (50, 530), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (100, 110, 120), 1)
        return err_canvas

    temp_html = str(DATA_DIR / "temp_render.html")
    temp_png = str(DATA_DIR / "temp_render.png")
   
    styled_html = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <style>
            body {{
                margin: 0;
                padding: 0;
                background-color: #ffffff;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
                width: 512px;
                height: 1024px;
                overflow: hidden;
            }}
        </style>
    </head>
    <body>
        {html_code}
    </body>
    </html>
    """

    # Stage 1: Playwright rendering
    try:
        from playwright.sync_api import sync_playwright
        with open(temp_html, "w", encoding="utf-8") as f:
            f.write(styled_html)
           
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page()
            page.set_viewport_size({"width": 512, "height": 1024})
            abs_path = os.path.abspath(temp_html)
            page.goto(f"file://{abs_path}")
            page.screenshot(path=temp_png, full_page=False)
            browser.close()
           
        if os.path.exists(temp_png):
            rendered_bgr = cv2.imread(temp_png)
            if rendered_bgr is not None:
                if os.path.exists(temp_html): os.remove(temp_html)
                if os.path.exists(temp_png): os.remove(temp_png)
                return cv2.cvtColor(rendered_bgr, cv2.COLOR_BGR2RGB)
    except Exception as pw_err:
        print(f"Playwright rendering execution bypassed or failed: {str(pw_err)}. Trying fallback...")

    # Stage 2: html2image rendering
    try:
        from html2image import Html2Image
        hti = Html2Image(custom_flags=['--no-sandbox', '--disable-gpu', '--headless', '--default-background-color=ffffff'])
        with open(temp_html, "w", encoding="utf-8") as f:
            f.write(styled_html)
           
        hti.screenshot(html_file=temp_html, save_as=temp_png, size=(512, 1024))
       
        if os.path.exists(temp_png):
            rendered_bgr = cv2.imread(temp_png)
            if rendered_bgr is not None:
                if os.path.exists(temp_html): os.remove(temp_html)
                if os.path.exists(temp_png): os.remove(temp_png)
                return cv2.cvtColor(rendered_bgr, cv2.COLOR_BGR2RGB)
    except Exception as h2i_err:
        print(f"html2image rendering execution bypassed or failed: {str(h2i_err)}")

    # Cleanup
    if os.path.exists(temp_html): os.remove(temp_html)
    if os.path.exists(temp_png): os.remove(temp_png)

    empty_canvas = np.zeros((1024, 512, 3), dtype=np.uint8) + 245
    cv2.putText(empty_canvas, "[Awaiting HTML Render Output]", (50, 450), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (100, 110, 120), 1)
    return empty_canvas

def compare_images_clip(img1_np: np.ndarray, img2_np: np.ndarray) -> float:
    try:
        img1_pil = Image.fromarray(img1_np)
        img2_pil = Image.fromarray(img2_np)
       
        t1 = clip_preprocess(img1_pil).unsqueeze(0).to(DEVICE)
        t2 = clip_preprocess(img2_pil).unsqueeze(0).to(DEVICE)
       
        with torch.no_grad():
            f1 = clip_model.encode_image(t1)
            f2 = clip_model.encode_image(t2)
           
            f1 /= f1.norm(dim=-1, keepdim=True)
            f2 /= f2.norm(dim=-1, keepdim=True)
           
            cosine_similarity = (f1 @ f2.T).item()
            percentage_similarity = round(cosine_similarity * 100.0, 2)
            return max(0.0, min(100.0, percentage_similarity))
    except Exception as clip_err:
        print(f"CLIP calculation engine exception: {str(clip_err)}")
        return 0.0

# --- FASTAPI SERVER DEFINITIONS ---

app = FastAPI(title="FirstKutAI Integrated Synthesis Engine", version="4.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# StoryForge <-> Jira Cloud proxy (see jira_api.py / .env.example)
from jira_api import router as jira_router  # noqa: E402

app.include_router(jira_router)

class AssetExtractionPayload(BaseModel):
    fileKey: str
    token: str
    figmaJson: dict

class FigmaGeneratePayload(BaseModel):
    format: str            # html | flutter | react
    componentName: str = "FigmaExport"
    pageJson: dict

class GitRepoPayload(BaseModel):
    repo_url: str
    branch: str = "main"

def require_api_key(x_api_key: Optional[str] = Header(None)):
    if not API_KEY:
        return
    if x_api_key != API_KEY:
        raise HTTPException(status_code=401, detail="Missing or invalid x-api-key header")

# Serve downloaded Figma assets back to the frontend
app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")

class ModelSettingsPayload(BaseModel):
    code_model: Optional[str] = None
    provider: Optional[str] = MODEL_PROVIDER


@app.get("/api/settings/model")
async def get_model_settings_endpoint(_=Depends(require_api_key)):
    return get_model_settings()


@app.put("/api/settings/model")
async def update_model_settings(payload: ModelSettingsPayload, _=Depends(require_api_key)):
    provider = (payload.provider or MODEL_PROVIDER).strip().lower()
    if provider not in MODEL_PROVIDERS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported provider '{provider}'. Choose one of: {', '.join(MODEL_PROVIDERS)}",
        )
    model = _normalize_model_id(payload.code_model)
    if not model:
        models = _provider_models(provider)
        model = models[0] if models else None
    if not _valid_model_id(model, provider):
        raise HTTPException(
            status_code=400,
            detail=(
                f"Invalid model id for provider '{provider}'. "
                + ("Gemini model ids must start with 'gemini'." if provider == "gemini" else "")
            ).strip(),
        )
    with SETTINGS_LOCK:
        data = _read_settings()
        data["provider"] = provider
        data["code_model"] = model
        data["updated_at"] = time.time()
        _write_settings(data)
    return {**get_model_settings(), "saved": True}


@app.delete("/api/settings/model")
async def reset_model_settings(_=Depends(require_api_key)):
    with SETTINGS_LOCK:
        data = _read_settings()
        data.pop("code_model", None)
        data.pop("provider", None)
        data["updated_at"] = time.time()
        _write_settings(data)
    return {**get_model_settings(), "saved": True}


@app.get("/health")
def health():
    active_jobs = sum(1 for j in JOBS.values() if j.get("status") in ("queued", "running"))
    model_info = get_model_settings()
    return {
        "status": "ok",
        "device": DEVICE,
        "models_loaded": True,
        "active_jobs": active_jobs,
        "repo_revision": REPO_REVISION,
        "indexed_components": collection.count(),
        "gemini_configured": bool(GEMINI_API_KEY and GEMINI_AVAILABLE),
        "provider": model_info["provider"],
        "provider_label": model_info["provider_label"],
        "provider_supported": model_info["provider_supported"],
        "code_model": model_info["code_model"],
        "code_model_source": model_info["source"],
        "stages": PIPELINE_STAGES,
    }

ingestion_status = {"current_file": "", "processed": 0, "total": 0}

@app.get("/api/ingestion_status")
async def get_ingestion_status(_=Depends(require_api_key)):
    return ingestion_status

# --- JOB RUNTIME -----------------------------------------------------------
def _prune_jobs():
    if len(JOBS) <= JOBS_MAX_HISTORY:
        return
    finished = sorted(
        (j for j in JOBS.values() if j.get("status") in ("completed", "failed")),
        key=lambda j: j.get("created_at", 0),
    )
    for job in finished[: max(0, len(JOBS) - JOBS_MAX_HISTORY)]:
        JOBS.pop(job["job_id"], None)

def _create_job(kind: str) -> dict:
    job = {
        "job_id": uuid.uuid4().hex[:12],
        "kind": kind,
        "status": "queued",
        "stage": "Queued for execution",
        "steps": [],
        "progress": {"current_file": "", "processed": 0, "total": 0},
        "result": None,
        "error": None,
        "partial": None,
        "cancel_requested": False,
        "created_at": time.time(),
    }
    _prune_jobs()
    JOBS[job["job_id"]] = job
    return job

def _run_job(job: dict, fn, *args):
    """Run a job worker in its own thread. No global pipeline lock: shared GPU
    models and repo writes are guarded inside the pipeline itself (MODEL_LOCK /
    REPO_LOCK), so the network-bound compile stage never blocks other jobs."""
    job["status"] = "running"
    job["stage"] = "Starting"
    try:
        job["result"] = fn(job, *args)
        job["status"] = "completed"
        job["stage"] = "Completed"
    except Exception as err:
        traceback.print_exc()
        job["status"] = "failed"
        job["stage"] = "Failed"
        job["error"] = str(err)
        # T4: surface whatever earlier stages produced instead of losing it.
        if job.get("partial"):
            job["result"] = job["partial"]

def _spawn_job(job: dict, fn, *args):
    threading.Thread(target=_run_job, args=(job, fn, *args), daemon=True).start()

def _job_view(job: dict) -> dict:
    view = dict(job)
    # T4: include partial/final result once available (also on failure).
    if job["status"] != "completed" and not job.get("result"):
        view = {k: v for k, v in view.items() if k not in ("result", "partial")}
    else:
        view.pop("partial", None)
    return view

@app.get("/api/jobs/{job_id}")
async def get_job(job_id: str, _=Depends(require_api_key)):
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Unknown job id")
    return _job_view(job)


@app.post("/api/jobs/{job_id}/cancel")
async def cancel_job(job_id: str, _=Depends(require_api_key)):
    """Request cooperative cancellation (checked between pipeline stages/screens)."""
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Unknown job id")
    if job["status"] in ("queued", "running"):
        job["cancel_requested"] = True
        job["stage"] = "Cancelling..."
    return _job_view(job)

class _StageLog(list):
    def __init__(self, job):
        super().__init__()
        self._job = job

    def append(self, entry):
        super().append(entry)
        self._job["steps"] = [dict(s) for s in self]
        self._job["stage"] = f"Stage {entry.get('stage', '?')}: {entry.get('name', '')}"

# --- Process UI Pipeline ---
def _process_ui_pipeline(job, contents: bytes, force_ai: bool = False, evaluate_only: bool = False,
                         target: str = "flutter") -> dict:
    # T4: collected progressively so a later-stage failure still returns what we have.
    partial = {"status": "Partial pipeline result", "target": target}
    first_kut_logs = []
    try:
        first_kut_logs = _StageLog(job)
        total_start_time = time.perf_counter()
        job["stage"] = "Stage 1/7: Knowledge Ingestion (SAM segmentation)"
       
        # --- STAGE 1: KNOWLEDGE INGESTION ---
        t_start = time.perf_counter()
        img_np = bytes_to_numpy(contents)
        pil_img = Image.fromarray(img_np)

        with MODEL_LOCK:  # SAM is a shared GPU model - serialize only the inference
            viz, masks, raw_np, _ = step_1_sam(pil_img)
        t_duration = time.perf_counter() - t_start
        first_kut_logs.append({
            "stage": 1,
            "name": "Knowledge Ingestion",
            "desc": "Raw source ingestion. Executing SAM Layout Segmentation.",
            "duration": round(t_duration, 3),
            "status": "Success",
            "meta": f"Identified {len(masks)} structural mask regions."
        })

        if not masks:
            raise RuntimeError(
                "SAM segmentation produced no masks for this image — cannot build DesignIR. "
                "Try a sharper or larger screenshot."
            )
        partial["sam_preview"] = numpy_to_base64(viz)

        # --- STAGE 2: KNOWLEDGE FOUNDRY (RAPIDOCR) ---
        t_start = time.perf_counter()
        with MODEL_LOCK:  # RapidOCR onnx session is not thread-safe
            texts, _, _ = step_2_ocr(masks, pil_img)
        colors_hex, colors_rgb_str, _ = step_3_color(masks, raw_np)
        t_duration = time.perf_counter() - t_start
       
        total_text_blocks = sum(len(sub) for sub in texts)
        first_kut_logs.append({
            "stage": 2,
            "name": "Knowledge Foundry",
            "desc": "RapidOCR polygon detection & Color extraction into unified parameters.",
            "duration": round(t_duration, 3),
            "status": "Success",
            "meta": f"Extracted {total_text_blocks} typography nodes and color properties."
        })
        partial["ocr_text"] = texts
        partial["colors"] = colors_hex
       
        # --- STAGE 3: KNOWLEDGE STRUCTURING & INDEXING ---
        t_start = time.perf_counter()
        ui_json, _, _ = step_5_json(masks, texts, colors_hex, colors_rgb_str, raw_np)
        with MODEL_LOCK:  # CLIP + text embedding models are shared globals
            comp_emb = create_composite_embedding(raw_np, texts, masks)
        t_duration = time.perf_counter() - t_start
        first_kut_logs.append({
            "stage": 3,
            "name": "Structuring & Indexing",
            "desc": "Compiling DesignIR JSON Blueprint and multi-modal feature vector.",
            "duration": round(t_duration, 3),
            "status": "Success",
            "meta": f"Formulated embedding coordinates: dim={len(comp_emb)}."
        })
        partial["json"] = ui_json
       
        # --- STAGE 4: IR ENGINE EVALUATION & CLASSIFICATION ---
        t_start = time.perf_counter()
        ir_eval = evaluate_ir_coverage_and_relevance(comp_emb, ui_json, target=target)
        match_status = ir_eval["classification"]
        relevance_score = ir_eval["relevance_score"]
        coverage_score = ir_eval["coverage_score"]
        unresolved = ir_eval["unresolved_requirements"]
        candidate = ir_eval["candidate"]
        coverage_details = ir_eval.get("coverage_details")
        target_matched = ir_eval.get("target_matched")
        retrieval_distance = ir_eval.get("retrieval_distance")

        t_duration = time.perf_counter() - t_start
        first_kut_logs.append({
            "stage": 4,
            "name": "IR Retrieval & Verification",
            "desc": ir_eval["summary"],
            "duration": round(t_duration, 3),
            "status": "Success",
            "meta": f"Result: {match_status} | Sim: {int(relevance_score*100)}% | Cov: {int(coverage_score*100)}%"
        })
        partial.update({
            "ir_match_status": match_status,
            "relevance_score": relevance_score,
            "coverage_score": coverage_score,
            "unresolved_requirements": unresolved,
            "coverage_details": coverage_details,
            "target_matched": target_matched,
            "retrieval_distance": retrieval_distance,
        })

        if evaluate_only:
            return {
                "status": f"IR Evaluation: {match_status}",
                "ir_match_status": match_status,
                "relevance_score": relevance_score,
                "coverage_score": coverage_score,
                "unresolved_requirements": unresolved,
                "coverage_details": coverage_details,
                "target_matched": target_matched,
                "retrieval_distance": retrieval_distance,
                "target": target,
                "json": ui_json,
                "sam_preview": numpy_to_base64(viz),
                "performance_metrics": {
                    "steps": first_kut_logs,
                    "total_duration_sec": round(time.perf_counter() - total_start_time, 3)
                }
            }

        # --- STAGE 5: INTELLIGENT ORCHESTRATION & SYNTHESIS ---
        t_start = time.perf_counter()
        refined_ir = None
        artifact_ref = None
        if (match_status == "FULL_MATCH" and candidate and not force_ai
                and _component_usable_for_target(candidate, target)
                and ir_eval.get("target_matched")):
            code = candidate.get("code") or candidate.get("flutter_code", "")
            html = candidate.get("html_code", "")
            model_used = "Knowledge-Repo-VectorDB"
            artifact_ref = Path(str(candidate.get("filename") or "")).stem or None
            reasoning = (
                f"Synthesis Engine Resolution: Certified Full Match (Relevance: {round(relevance_score*100, 1)}%, "
                f"Coverage: {round(coverage_score*100, 1)}%). Direct retrieval of verified components from ChromaDB."
            )
            similarity_logs = f"Cache Hit | Similarity Score: {round(relevance_score*100, 1)}%"
            cache_hit = True
        else:
            model_used = get_compile_model()
            reasoning = (
                f"Synthesis Engine Resolution: Routed to {model_used} based on {match_status} "
                f"(Relevance: {round(relevance_score*100, 1)}%, Coverage: {round(coverage_score*100, 1)}%). "
                f"Compiling target={target} from wire-format DesignIR with screenshot ground truth (Tier 4)."
            )
            _validate_ir(ui_json)  # T0: reject malformed IR before spending the call
            code, html, refined_ir = generate_code_with_gemini_model(
                model_used, ui_json, unresolved, image_np=raw_np, target=target)
            similarity_logs = f"Synthesized with Gemini ({model_used}) | Match: {match_status} | target={target}"
            cache_hit = False
            try:
                artifact_ref = save_to_memory(raw_np, ui_json, code, html, texts, masks,
                                              target=target, refined_ir=refined_ir)
            except Exception as save_err:
                print(f"Database Cache Write Warning: {save_err}")

        t_duration = time.perf_counter() - t_start
        first_kut_logs.append({
            "stage": 5,
            "name": "Intelligent Orchestration",
            "desc": f"Routing: {model_used}. Reasoning: {reasoning}",
            "duration": round(t_duration, 3),
            "status": "Success",
            "meta": f"Engine: {model_used}"
        })
        partial.update({
            "code": code,
            "html": html,
            "refined_ir": refined_ir,
            "artifact_ref": artifact_ref,
            "model_used": model_used,
            "reasoning": reasoning,
        })
       
        # --- STAGE 6: HTML VISUAL RENDERING AND CLIP ALIGNMENT CHECK ---
        t_start = time.perf_counter()
        rendered_np = render_html_to_image(html, ui_json)
       
        resized_original = cv2.resize(raw_np, (512, 1024))
        clip_visual_similarity = compare_images_clip(resized_original, rendered_np)
        rendered_b64 = numpy_to_base64(rendered_np)
        t_duration = time.perf_counter() - t_start
       
        first_kut_logs.append({
            "stage": 6,
            "name": "Visual Alignment Check",
            "desc": "HTML design rendered and evaluated using CLIP against source.",
            "duration": round(t_duration, 3),
            "status": "Success",
            "meta": f"Calculated visual reconstruction alignment score: {clip_visual_similarity}%"
        })
        partial.update({
            "html_render_preview": rendered_b64,
            "clip_similarity": clip_visual_similarity,
        })
       
        # --- STAGE 7: PROMOTION GOVERNANCE ---
        t_start = time.perf_counter()
        if not cache_hit and (len(code) > 100 or len(html) > 100):
            try:
                # uuid suffix: batch screens can compile within the same second
                timestamp = f"{int(time.time())}_{uuid.uuid4().hex[:6]}"
                with open(HTML_DIR / f"build_{timestamp}.html", "w", encoding="utf-8") as f_html:
                    f_html.write(html)
                # NOTE: this used to reference a removed `flutter` variable, so the
                # NameError was swallowed and every run reported "Skipped".
                code_ext = {"flutter": ".dart", "react_native": ".js", "react_js": ".jsx"}.get(target, ".js")
                with open(CODE_DIR / f"build_{timestamp}{code_ext}", "w", encoding="utf-8") as f_code:
                    f_code.write(code)
                promotion_msg = f"Promoted component into target codebase directory (target={target})."
            except Exception as fe:
                promotion_msg = f"Skipped local file storage: {str(fe)}"
        else:
            promotion_msg = "Asset exists in codebase directory. Skipped duplicate build export."
           
        t_duration = time.perf_counter() - t_start
        first_kut_logs.append({
            "stage": 7,
            "name": "Promotion Governance",
            "desc": "Registering certified implementation components into the reusable system library.",
            "duration": round(t_duration, 3),
            "status": "Success",
            "meta": promotion_msg
        })
       
        total_duration = time.perf_counter() - total_start_time
        sam_preview_b64 = numpy_to_base64(viz)
        return {
            "status": "Completed FirstKutAI Pipeline Integration",
            "ir_match_status": match_status,
            "relevance_score": relevance_score,
            "coverage_score": coverage_score,
            "coverage_details": coverage_details,
            "target_matched": target_matched,
            "retrieval_distance": retrieval_distance,
            "unresolved_requirements": unresolved,
            "model_used": model_used,
            "reasoning": reasoning,
            "similarity": similarity_logs,
            # T5 canonical result schema (single field per artifact).
            "code": code,
            "target": target,
            "refined_ir": refined_ir,
            "artifact_ref": artifact_ref,
            "json": ui_json,
            "html": html,
            "sam_preview": sam_preview_b64,
            "ocr_text": texts,
            "colors": colors_hex,
            "html_render_preview": rendered_b64,
            "clip_similarity": clip_visual_similarity,
            "performance_metrics": {
                "steps": first_kut_logs,
                "total_duration_sec": round(total_duration, 3)
            }
        }
    except Exception as e:
        traceback.print_exc()
        partial["error"] = str(e)
        partial["performance_metrics"] = {
            "steps": list(first_kut_logs) if first_kut_logs else [],
            "total_duration_sec": round(time.perf_counter() - total_start_time, 3) if "total_start_time" in locals() else 0,
        }
        job["partial"] = partial
        raise RuntimeError(f"Visual code synthesis pipeline failed: {str(e)}") from e

@app.post("/api/process_ui")
async def process_ui(
    file: UploadFile = File(...),
    force_ai: Optional[bool] = Form(False),
    evaluate_only: Optional[bool] = Form(False),
    target: Optional[str] = Form("flutter"),
    _=Depends(require_api_key)
):
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Empty file upload")

    target = (target or "flutter").strip().lower().replace("-", "_")
    if target not in COMPILE_TARGETS:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown target '{target}'. Choose one of: {', '.join(COMPILE_TARGETS)}",
        )

    job = _create_job("process_ui")
    _spawn_job(job, _process_ui_pipeline, contents, force_ai, evaluate_only, target)
    return {
        "job_id": job["job_id"],
        "status": job["status"],
        "target": target,
        "message": "Pipeline started. Poll /api/jobs/" + job["job_id"],
    }

# --- T2: recompile from persisted DesignIR (perceive once, compile many) -----
def _resolve_ir_record(ir_ref: str):
    """Load a persisted DesignIR record from ui_jsons/. Prefers the LLM-refined
    source (canonical) and falls back to the original capture."""
    name = Path(str(ir_ref)).name  # never trust a path from the client
    for suffix in (".refined.json", ".capture.json", ".json"):
        if name.endswith(suffix):
            name = name[: -len(suffix)]
            break
    for suffix in (".refined.json", ".capture.json"):
        path = JSONS_DIR / f"{name}{suffix}"
        if path.exists():
            with open(path, "r", encoding="utf-8") as fh:
                return json.load(fh), name
    raise HTTPException(status_code=404, detail=f"No persisted DesignIR found for '{ir_ref}'")


def _load_ir_image(image_ref: str):
    """Tier 4 source screenshot for a stored IR (None if it is gone)."""
    if not image_ref:
        return None
    path = IMAGES_DIR / Path(str(image_ref)).name
    if not path.exists():
        return None
    try:
        return bytes_to_numpy(path.read_bytes())
    except Exception as img_err:
        print(f"NOTE: could not load IR source image: {img_err}")
        return None


def _compile_from_ir_job(job, record: dict, base_name: str, image_np, target: str) -> dict:
    logs = _StageLog(job)
    total_start = time.perf_counter()

    design_ir = record.get("design_ir", record)
    ui_json = design_ir if isinstance(design_ir, str) else json.dumps(design_ir, ensure_ascii=False)

    job["stage"] = "Stage 1/2: DesignIR validation"
    _validate_ir(ui_json)  # raises before spending a Gemini call
    logs.append({
        "stage": 1,
        "name": "DesignIR Validation",
        "desc": "Loaded stored source-of-truth IR and validated its schema.",
        "duration": 0.0,
        "status": "Success",
        "meta": f"source={record.get('source', 'unknown')} "
                f"image_context={'on' if image_np is not None else 'off'}",
    })

    job["stage"] = "Stage 2/2: Compiling target code"
    active_model = get_compile_model()
    t_start = time.perf_counter()
    code, html, refined = generate_code_with_gemini_model(
        active_model, ui_json, None, image_np=image_np, target=target)
    duration = time.perf_counter() - t_start
    logs.append({
        "stage": 2,
        "name": "Compile (JSON -> code)",
        "desc": f"Compiled target={target} from stored DesignIR without re-running perception.",
        "duration": round(duration, 3),
        "status": "Success" if _code_usable(code, html, target) else "Failed",
        "meta": f"model={active_model}",
    })

    if refined and base_name:
        # The refined IR becomes the canonical source for the next recompile.
        _write_ir_file(base_name, refined, "llm_refined", record.get("image_ref", ""))

    return {
        "status": f"Compiled target={target} from stored DesignIR",
        "code": code,
        "target": target,
        "html": html,
        "json": ui_json,
        "refined_ir": refined,
        "model_used": active_model,
        "reasoning": "Recompile from persisted DesignIR (perception stages skipped).",
        "performance_metrics": {
            "steps": logs,
            "total_duration_sec": round(time.perf_counter() - total_start, 3),
        },
    }


class CompileFromIRPayload(BaseModel):
    ir_ref: Optional[str] = None   # base name from a previous run, e.g. ui_1712..._ab12cd34
    ir: Optional[Any] = None       # or pass the DesignIR directly
    target: Optional[str] = "flutter"


@app.post("/api/compile_from_ir")
async def compile_from_ir(payload: CompileFromIRPayload, _=Depends(require_api_key)):
    target = (payload.target or "flutter").strip().lower().replace("-", "_")
    if target not in COMPILE_TARGETS:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown target '{target}'. Choose one of: {', '.join(COMPILE_TARGETS)}",
        )

    if payload.ir_ref:
        record, base_name = _resolve_ir_record(payload.ir_ref)
    elif payload.ir is not None:
        record, base_name = {"design_ir": payload.ir, "source": "upload"}, ""
    else:
        raise HTTPException(status_code=400, detail="Provide ir_ref (a stored run) or ir (raw DesignIR)")

    image_np = _load_ir_image(record.get("image_ref", ""))
    job = _create_job("compile_from_ir")
    _spawn_job(job, _compile_from_ir_job, record, base_name, image_np, target)
    return {
        "job_id": job["job_id"],
        "status": job["status"],
        "target": target,
        "message": "Compile started. Poll /api/jobs/" + job["job_id"],
    }

INGEST_TMP_DIR = DATA_DIR / "tmp_ingest"

def _ingest_folder_pipeline(job, entries):
    global ingestion_status
    results = {"processed": 0, "errors": []}

    ingestion_status = {"current_file": "Initializing...", "processed": 0, "total": len(entries)}
    job["progress"] = dict(ingestion_status)

    try:
        for filename, path in entries:
            ingestion_status["current_file"] = filename
            job["progress"] = dict(ingestion_status)
            job["stage"] = f"Ingesting {filename}"
            try:
                with open(path, "rb") as fh:
                    contents = fh.read()
                img_np = bytes_to_numpy(contents)

                pil_img = Image.fromarray(img_np)
                with MODEL_LOCK:  # shared SAM + RapidOCR globals (lock redesign)
                    viz, masks, raw_np, _ = step_1_sam(pil_img)
                    texts, _, _ = step_2_ocr(masks, pil_img)
                colors_hex, colors_rgb_str, _ = step_3_color(masks, raw_np)

                ui_json, _, _ = step_5_json(masks, texts, colors_hex, colors_rgb_str, raw_np)

                # T1: compile + guarded save happen inside step_6_code (the old
                # external save_to_memory call persisted empty code from the
                # broken cache branch).
                step_6_code(ui_json, raw_np, texts, masks)

                results["processed"] += 1
            except Exception as e:
                print(f"Error processing {filename}: {e}")
                results["errors"].append({"filename": filename, "error": str(e)})
            finally:
                # Advance the progress counter for EVERY attempt (success or
                # failure) so a run of bad files can't freeze the progress bar.
                ingestion_status["processed"] += 1
                try:
                    os.remove(path)
                except OSError:
                    pass
            job["progress"] = dict(ingestion_status)
    finally:
        ingestion_status["current_file"] = "Completed"
        job["progress"] = dict(ingestion_status)

    return {"status": "Done", "details": results}

@app.post("/api/ingest_folder")
async def ingest_folder(files: List[UploadFile] = File(...), _=Depends(require_api_key)):
    INGEST_TMP_DIR.mkdir(parents=True, exist_ok=True)
    entries = []
    for upload in files:
        safe_name = Path(upload.filename or "image.png").name
        staging = INGEST_TMP_DIR / f"{uuid.uuid4().hex}_{safe_name}"
        staging.write_bytes(await upload.read())
        entries.append((safe_name, str(staging)))

    if not entries:
        raise HTTPException(status_code=400, detail="No files uploaded")

    job = _create_job("ingest_folder")
    job["progress"] = {"current_file": "Initializing...", "processed": 0, "total": len(entries)}
    _spawn_job(job, _ingest_folder_pipeline, entries)
    return {"job_id": job["job_id"], "status": job["status"], "details": {"total": len(entries)}}

def _ingest_zip_pipeline(job, contents):
    results = {"processed": 0, "errors": []}
    with zipfile.ZipFile(io.BytesIO(contents)) as archive:
        entries = [
            info for info in archive.infolist()
            if not info.is_dir()
            and info.filename.lower().endswith((".png", ".jpg", ".jpeg", ".webp"))
            and not info.filename.startswith("__MACOSX/")
            and not Path(info.filename).name.startswith(".")
        ]
        if not entries:
            raise ValueError("The ZIP archive contains no supported images")

        job["progress"] = {"current_file": "", "processed": 0, "total": len(entries)}
        attempted = 0
        for info in entries[:500]:
            filename = Path(info.filename).name
            job["progress"] = {"current_file": filename, "processed": attempted, "total": len(entries)}
            if info.file_size > 20 * 1024 * 1024:
                results["errors"].append({"file": filename, "error": "Image exceeds 20 MB"})
                attempted += 1
                continue
            try:
                image = Image.fromarray(bytes_to_numpy(archive.read(info)))
                with MODEL_LOCK:  # shared SAM + RapidOCR globals (lock redesign)
                    _, masks, raw_np, _ = step_1_sam(image)
                    texts, _, _ = step_2_ocr(masks, image)
                colors_hex, colors_rgb_str, _ = step_3_color(masks, raw_np)
                ui_json, _, _ = step_5_json(masks, texts, colors_hex, colors_rgb_str, raw_np)
                # T1: compile + guarded save happen inside step_6_code (no more empty-code writes).
                step_6_code(ui_json, raw_np, texts, masks)
                results["processed"] += 1
            except Exception as err:
                results["errors"].append({"file": filename, "error": str(err)})
            # Count every attempt, not just successes, so the progress bar can
            # never stall on a run of failures.
            attempted += 1
            job["progress"] = {"current_file": filename, "processed": attempted, "total": len(entries)}

    if len(entries) > 500:
        results["errors"].append({"file": "archive", "error": "Only the first 500 images were processed"})
    return {"status": "Success", "category": "UI_IMAGE_ZIP", "details": results}

@app.post("/api/kb/ingest_zip")
async def ingest_zip(file: UploadFile = File(...), _=Depends(require_api_key)):
    filename = Path(file.filename or "").name
    if Path(filename).suffix.lower() != ".zip":
        raise HTTPException(status_code=400, detail="Upload a ZIP archive")
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="The uploaded ZIP archive is empty")
    try:
        with zipfile.ZipFile(io.BytesIO(contents)) as archive:
            if not any(info.filename.lower().endswith((".png", ".jpg", ".jpeg", ".webp")) for info in archive.infolist()):
                raise HTTPException(status_code=400, detail="The ZIP archive contains no supported images")
    except zipfile.BadZipFile as err:
        raise HTTPException(status_code=400, detail="The uploaded file is not a valid ZIP archive") from err

    job = _create_job("ingest_zip")
    _spawn_job(job, _ingest_zip_pipeline, contents)
    return {"job_id": job["job_id"], "status": job["status"]}

def _ingest_document_pipeline(job, filename, contents):
    extension = Path(filename).suffix.lower()
    chunks = []
    if extension == ".pdf":
        for page_number, page in enumerate(PdfReader(io.BytesIO(contents)).pages, start=1):
            text = page.extract_text() or ""
            if text.strip():
                chunks.append((text, {"source": filename, "type": "pdf", "page": page_number}))
    elif extension == ".csv":
        table = pd.read_csv(io.BytesIO(contents))
        text = table.to_string(index=False)
        chunks.extend((text[index:index + 4000], {"source": filename, "type": "spreadsheet"}) for index in range(0, len(text), 4000))
    else:
        workbook = pd.read_excel(io.BytesIO(contents))
        text = workbook.to_string(index=False)
        chunks.extend((text[index:index + 4000], {"source": filename, "type": "spreadsheet", "rows": len(workbook)}) for index in range(0, len(text), 4000))

    chunks = [(text, metadata) for text, metadata in chunks if text.strip()]
    if not chunks:
        raise ValueError("No readable text or data found in the document")

    job["progress"] = {"current_file": filename, "processed": 0, "total": len(chunks)}
    for index, (text, metadata) in enumerate(chunks):
        documents_collection.add(
            ids=[uuid.uuid4().hex],
            embeddings=[text_model.encode(text[:4000]).tolist()],
            documents=[text[:4000]],
            metadatas=[{**metadata, "category": "DOCUMENTS_KB"}],
        )
        job["progress"] = {"current_file": filename, "processed": index + 1, "total": len(chunks)}
    return {"status": "Success", "category": "DOCUMENTS_KB", "chunks_stored": len(chunks), "filename": filename}

@app.post("/api/kb/ingest_doc")
async def ingest_document(file: UploadFile = File(...), _=Depends(require_api_key)):
    filename = Path(file.filename or "").name
    if Path(filename).suffix.lower() not in {".pdf", ".xlsx", ".xls", ".csv"}:
        raise HTTPException(status_code=400, detail="Supported formats are PDF, XLSX, XLS, and CSV")
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="The uploaded document is empty")

    job = _create_job("ingest_document")
    _spawn_job(job, _ingest_document_pipeline, filename, contents)
    return {"job_id": job["job_id"], "status": job["status"]}

# --- LOCAL DATABASE (SQLITE / SQL DUMP) INGESTION PIPELINE ---

def _ingest_sql_pipeline(job, filename: str, contents: bytes):
    extension = Path(filename).suffix.lower()
    chunks = []
   
    if extension in {".sqlite", ".db", ".sqlite3"}:
        with tempfile.NamedTemporaryFile(suffix=extension, delete=False) as tmp_db:
            tmp_db.write(contents)
            tmp_db_path = tmp_db.name

        try:
            conn = sqlite3.connect(tmp_db_path)
            cursor = conn.cursor()
           
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';")
            tables = [row[0] for row in cursor.fetchall()]
           
            job["progress"] = {"current_file": filename, "processed": 0, "total": len(tables)}
           
            for t_idx, table_name in enumerate(tables):
                cursor.execute(f"PRAGMA table_info({table_name});")
                columns_info = cursor.fetchall()
                col_defs = [f"{col[1]} ({col[2]})" for col in columns_info]
               
                cursor.execute(f"SELECT * FROM {table_name} LIMIT 25;")
                sample_rows = cursor.fetchall()
               
                table_doc = (
                    f"DATABASE SCHEMA & TABLE BLUEPRINT\n"
                    f"Source DB: {filename}\n"
                    f"Table: {table_name}\n"
                    f"Columns: {', '.join(col_defs)}\n\n"
                    f"Sample Records ({len(sample_rows)} rows):\n"
                )
                for r in sample_rows:
                    table_doc += f"{str(r)}\n"
                   
                chunks.append((table_doc, {
                    "source": filename,
                    "type": "database_table",
                    "table": table_name,
                    "category": "DATABASE_KB"
                }))
                job["progress"] = {"current_file": f"Table: {table_name}", "processed": t_idx + 1, "total": len(tables)}
            conn.close()
        finally:
            try:
                os.remove(tmp_db_path)
            except OSError:
                pass
    else:
        text_content = contents.decode("utf-8", errors="ignore")
        statements = [stmt.strip() for stmt in text_content.split(";") if stmt.strip()]
        for stmt in statements:
            if len(stmt) > 20:
                chunks.append((stmt[:4000], {"source": filename, "type": "sql_statement", "category": "DATABASE_KB"}))

    if not chunks:
        raise ValueError("No valid SQL schemas or SQLite tables found in the uploaded file.")

    for index, (text, metadata) in enumerate(chunks):
        documents_collection.add(
            ids=[uuid.uuid4().hex],
            embeddings=[text_model.encode(text[:4000]).tolist()],
            documents=[text[:4000]],
            metadatas=[{**metadata, "category": "DATABASE_KB"}],
        )

    return {"status": "Success", "category": "DATABASE_KB", "chunks_stored": len(chunks), "filename": filename}

@app.post("/api/kb/ingest_sql")
async def ingest_sql_database(file: UploadFile = File(...), _=Depends(require_api_key)):
    filename = Path(file.filename or "").name
    if Path(filename).suffix.lower() not in {".sqlite", ".db", ".sqlite3", ".sql"}:
        raise HTTPException(status_code=400, detail="Supported database formats are .sqlite, .db, and .sql")
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Uploaded database file is empty")

    job = _create_job("ingest_sql")
    _spawn_job(job, _ingest_sql_pipeline, filename, contents)
    return {"job_id": job["job_id"], "status": job["status"]}

def _ingest_github_pipeline(job, repo_url, branch):
    valid_extensions = {".dart", ".html", ".css", ".js", ".jsx", ".ts", ".tsx", ".py", ".json"}
    stored_files = 0
    with tempfile.TemporaryDirectory() as temp_dir:
        subprocess.run(
            ["git", "clone", "--depth", "1", "--branch", branch, repo_url, temp_dir],
            check=True,
            capture_output=True,
            text=True,
            timeout=120,
        )
        files = []
        for root, directories, names in os.walk(temp_dir):
            directories[:] = [name for name in directories if name not in {".git", "node_modules", "build", "dist"}]
            for name in names:
                path = Path(root) / name
                if not path.is_symlink() and path.suffix.lower() in valid_extensions and path.stat().st_size <= 1024 * 1024:
                    files.append(path)

        job["progress"] = {"current_file": "", "processed": 0, "total": min(len(files), 500)}
        for path in files[:500]:
            content = path.read_text(encoding="utf-8", errors="ignore")
            if content.strip():
                relative_path = path.relative_to(temp_dir).as_posix()
                code_collection.add(
                    ids=[uuid.uuid4().hex],
                    embeddings=[text_model.encode(content[:4000]).tolist()],
                    documents=[content[:4000]],
                    metadatas=[{"repo": repo_url, "file": relative_path, "category": "CODE_GITHUB"}],
                )
                stored_files += 1
            job["progress"] = {"current_file": path.name, "processed": stored_files, "total": min(len(files), 500)}

    return {"status": "Success", "category": "CODE_REPO_KB", "files_indexed": stored_files, "repo_url": repo_url}

@app.post("/api/kb/ingest_github")
async def ingest_github_repo(payload: GitRepoPayload, _=Depends(require_api_key)):
    parsed_url = urlparse(payload.repo_url)
    repo_path = parsed_url.path.strip("/").removesuffix(".git")
    if parsed_url.scheme != "https" or parsed_url.hostname != "github.com" or len(repo_path.split("/")) != 2:
        raise HTTPException(status_code=400, detail="Enter a public GitHub repository HTTPS URL")
    if not re.fullmatch(r"[A-Za-z0-9._/-]+", payload.branch) or ".." in payload.branch:
        raise HTTPException(status_code=400, detail="Invalid branch name")

    job = _create_job("ingest_github")
    _spawn_job(job, _ingest_github_pipeline, payload.repo_url, payload.branch)
    return {"job_id": job["job_id"], "status": job["status"]}

# --- T6: KNOWLEDGE BASE QUERY ENDPOINT ---

class KBSearchPayload(BaseModel):
    query: str
    collection: str = "documents_kb"   # documents_kb | code_repo_kb
    top_k: int = 5


_KB_SEARCH_COLLECTIONS = {
    "documents": "documents_kb",
    "doc": "documents_kb",
    "documents_kb": "documents_kb",
    "code": "code_repo_kb",
    "repo": "code_repo_kb",
    "code_repo": "code_repo_kb",
    "code_repo_kb": "code_repo_kb",
}


@app.post("/api/kb/search")
async def kb_search(payload: KBSearchPayload, _=Depends(require_api_key)):
    query = (payload.query or "").strip()
    if not query:
        raise HTTPException(status_code=400, detail="Query must not be empty")
    collection_name = _KB_SEARCH_COLLECTIONS.get((payload.collection or "documents_kb").strip().lower())
    if not collection_name:
        raise HTTPException(status_code=400, detail="collection must be 'documents_kb' or 'code_repo_kb'")
    top_k = max(1, min(int(payload.top_k or 5), 50))
    target_collection = documents_collection if collection_name == "documents_kb" else code_collection

    try:
        total_indexed = target_collection.count()
    except Exception as err:
        raise HTTPException(status_code=500, detail=f"Knowledge base unavailable: {err}") from err
    if total_indexed == 0:
        return {"query": query, "collection": collection_name, "count": 0,
                "total_indexed": 0, "results": []}

    with MODEL_LOCK:  # shared embedding model
        query_embedding = text_model.encode(query[:2000]).tolist()

    try:
        raw = target_collection.query(
            query_embeddings=[query_embedding],
            n_results=min(top_k, total_indexed),
            include=["documents", "metadatas", "distances"],
        )
    except Exception as err:
        raise HTTPException(status_code=500, detail=f"Knowledge base query failed: {err}") from err

    ids = (raw.get("ids") or [[]])[0]
    docs = (raw.get("documents") or [[]])[0]
    metas = (raw.get("metadatas") or [[]])[0]
    dists = (raw.get("distances") or [[]])[0]
    results = []
    for i, rid in enumerate(ids):
        dist = float(dists[i]) if i < len(dists) and dists[i] is not None else None
        results.append({
            "id": rid,
            "document": docs[i] if i < len(docs) else "",
            "metadata": metas[i] if i < len(metas) and metas[i] else {},
            "distance": round(dist, 4) if dist is not None else None,
            "similarity": round(max(0.0, min(1.0, 1.0 - dist / 2.0)), 4) if dist is not None else None,
        })
    return {
        "query": query,
        "collection": collection_name,
        "count": len(results),
        "total_indexed": total_indexed,
        "results": results,
    }


@app.get("/figma-api/v1/files/{file_key}")
async def proxy_figma_file(file_key: str, x_figma_token: Optional[str] = Header(None), _=Depends(require_api_key)):
    if not x_figma_token:
        x_figma_token = os.environ.get("FIGMA_TOKEN", "").strip() or None
    if not x_figma_token:
        raise HTTPException(status_code=400, detail="Missing X-Figma-Token header request parameter")
   
    max_retries = 4
    retry_delay = 10.0
   
    async with httpx.AsyncClient() as client:
        for attempt in range(max_retries):
            try:
                response = await client.get(
                    f"https://api.figma.com/v1/files/{file_key}",
                    headers={"X-Figma-Token": x_figma_token},
                    timeout=30.0
                )
               
                if response.status_code == 429:
                    if attempt < max_retries - 1:
                        print(f"Figma API rate limit hit. Retrying in {retry_delay} seconds...")
                        await asyncio.sleep(retry_delay)
                        retry_delay *= 2
                        continue
               
                if response.status_code != 200:
                    raise HTTPException(status_code=response.status_code, detail=response.text)
                return response.json()
               
            except httpx.RequestError as e:
                if attempt < max_retries - 1:
                    await asyncio.sleep(retry_delay)
                    retry_delay *= 2
                    continue
                raise HTTPException(status_code=500, detail=f"Figma API Proxy call failed: {str(e)}")
       
    raise HTTPException(status_code=429, detail="Figma API Rate Limit exceeded. Please wait a moment before trying again.")

@app.post("/figma-assets/extract")
async def extract_figma_assets(payload: AssetExtractionPayload, _=Depends(require_api_key)):
    try:
        fig_json = payload.figmaJson
        refs = set()
        find_image_refs_recursive(fig_json, refs)
       
        if not refs:
            return {"status": "Success", "figmaJson": fig_json, "assets": [], "imageRefCount": 0}
           
        async with httpx.AsyncClient() as client:
            figma_token = (payload.token or "").strip() or os.environ.get("FIGMA_TOKEN", "").strip()
            if not figma_token:
                raise HTTPException(status_code=400, detail="Missing Figma token (set it in Connections or pass token)")
            img_res = await client.get(
                f"https://api.figma.com/v1/files/{payload.fileKey}/images",
                headers={"X-Figma-Token": figma_token},
                timeout=20.0
            )
            if img_res.status_code != 200:
                raise HTTPException(status_code=img_res.status_code, detail="Unable to retrieve asset URLs from Figma")
               
            image_urls = img_res.json().get("meta", {}).get("images", {})
           
            ref_mapping = {}
            downloaded_assets = []
           
            for ref in refs:
                if ref in image_urls:
                    url = image_urls[ref]
                    try:
                        img_data = (await client.get(url, timeout=15.0)).content
                        local_filename = f"figma_{ref[:12]}.png"
                        local_path = ASSETS_DIR / local_filename
                       
                        with open(local_path, "wb") as f:
                            f.write(img_data)
                           
                        public_web_path = f"{PUBLIC_BASE_URL}/assets/{local_filename}"
                        ref_mapping[ref] = public_web_path
                        downloaded_assets.append({"imageRef": ref, "path": public_web_path})
                    except Exception as e:
                        print(f"Warning: Failed to fetch image ref {ref}: {e}")
                        continue
                   
        replace_image_paths_recursive(fig_json, ref_mapping)
       
        return {
            "status": "Success",
            "figmaJson": fig_json,
            "assets": downloaded_assets,
            "imageRefCount": len(refs),
            "missingRefs": [r for r in refs if r not in ref_mapping]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Image extraction processing failed: {str(e)}")

FIGMA_CODE_MODEL = os.environ.get("FIGMA_GEMINI_MODEL", "gemini-1.5-flash")

def _strip_code_fences(text: str) -> str:
    cleaned = (text or "").strip()
    if cleaned.startswith("```"):
        first_newline = cleaned.index("\n") if "\n" in cleaned else len(cleaned)
        cleaned = cleaned[first_newline + 1:]
        if cleaned.endswith("```"):
            cleaned = cleaned[:-3]
    return cleaned.strip()

@app.post("/api/figma/generate")
def figma_generate(payload: FigmaGeneratePayload, _=Depends(require_api_key)):
    if not GEMINI_AVAILABLE:
        raise HTTPException(status_code=503, detail="No supported Gemini SDK installed (google-genai or google-generativeai)")
    if not GEMINI_API_KEY or GEMINI_API_KEY == "YOUR_API_KEY_HERE":
        raise HTTPException(status_code=503, detail="GEMINI_API_KEY is not configured on the server")

    format_label = {"html": "HTML + CSS", "flutter": "Flutter Widget"}.get(payload.format, "React TS Component")
    prompt_text = (
        f"Convert the following Figma JSON schema to clean, responsive {format_label} code. "
        f"Use relative standard layouts. Clean JSON:\n{json.dumps(payload.pageJson, indent=2)}"
    )

    try:
        response_text = _gemini_generate_content(
            FIGMA_CODE_MODEL,
            "You are an expert frontend engineer. Return ONLY the code, no explanations. "
            "Strip markdown fences if present.",
            [prompt_text],
        )
        code = _strip_code_fences(response_text)
    except Exception as gemini_err:
        traceback.print_exc()
        raise HTTPException(status_code=502, detail=f"Gemini generation failed: {str(gemini_err)}")

    if not code:
        raise HTTPException(status_code=502, detail="Gemini returned an empty response")

    return {"code": code, "model": FIGMA_CODE_MODEL}

# ── T3: BATCH & SCAFFOLD ─────────────────────────────────────────────────────
PROJECTS_DIR = DATA_DIR / "projects"
PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
BATCH_MAX_SCREENS = int(os.environ.get("BATCH_MAX_SCREENS", "20"))
TARGET_CODE_EXT = {"flutter": ".dart", "react_native": ".js", "react_js": ".jsx"}
TEXT_FILE_EXTS = {".dart", ".js", ".jsx", ".json", ".yaml", ".yml", ".html", ".css", ".md", ".txt", ".xml"}

# ---- deterministic scaffold templates (glue is generated, never LLM-written) ----
_FLUTTER_PUBSPEC = """name: generated_ui
description: Generated from DesignIR screens (FirstKutAI)
publish_to: 'none'
version: 1.0.0+1

environment:
  sdk: '>=3.0.0 <4.0.0'

dependencies:
  flutter:
    sdk: flutter

dev_dependencies:
  flutter_test:
    sdk: flutter

flutter:
  uses-material-design: true
"""

_FLUTTER_THEME = """import 'package:flutter/material.dart';

const Color seedColor = Color(0xFF__SEED__);
final ThemeData appTheme = ThemeData(
  colorSchemeSeed: seedColor,
  useMaterial3: true,
);
"""

_FLUTTER_MAIN = """import 'package:flutter/material.dart';
import 'theme.dart';
__IMPORTS__

void main() => runApp(const GeneratedApp());

class GeneratedApp extends StatelessWidget {
  const GeneratedApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Generated UI',
      debugShowCheckedModeBanner: false,
      theme: appTheme,
      home: const ScreenIndex(),
    );
  }
}

class ScreenIndex extends StatelessWidget {
  const ScreenIndex({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Generated Screens')),
      body: ListView(
        children: [
__ROUTES__
        ],
      ),
    );
  }
}
"""

_RN_PACKAGE_JSON = """{
  "name": "GeneratedRNApp",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "android": "react-native run-android",
    "ios": "react-native run-ios",
    "start": "react-native start"
  },
  "dependencies": {
    "react": "18.2.0",
    "react-native": "0.73.6"
  },
  "devDependencies": {
    "@babel/core": "^7.20.0",
    "@babel/preset-env": "^7.20.2",
    "@babel/runtime": "^7.20.0",
    "metro-react-native-babel-preset": "0.77.0"
  },
  "engines": {
    "node": ">=18"
  }
}
"""

_RN_INDEX_JS = """import {AppRegistry} from 'react-native';
import App from './App';
import {name as appName} from './app.json';

AppRegistry.registerComponent(appName, () => App);
"""

_RN_BABEL_JS = """module.exports = {
  presets: ['module:metro-react-native-babel-preset'],
};
"""

_RN_METRO_JS = """module.exports = {
  transformer: {
    getTransformOptions: async () => ({
      transform: {
        experimentalImportSupport: false,
        inlineRequires: true,
      },
    }),
  },
};
"""

_RN_APP_JS = """import React, {useState} from 'react';
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
__IMPORTS__

const SCREENS = [
__SCREEN_ENTRIES__
];

export default function App() {
  const [active, setActive] = useState(null);

  if (active === null) {
    return (
      <SafeAreaView style={styles.root}>
        <ScrollView contentContainerStyle={styles.list}>
          <Text style={styles.title}>Generated Screens</Text>
          {SCREENS.map((screen, index) => (
            <TouchableOpacity
              key={screen.name}
              style={styles.item}
              onPress={() => setActive(index)}>
              <Text style={styles.itemText}>{screen.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </SafeAreaView>
    );
  }

  const ActiveScreen = SCREENS[active].component;
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.screen}>
        <TouchableOpacity style={styles.back} onPress={() => setActive(null)}>
          <Text style={styles.backText}>{'<'} Back</Text>
        </TouchableOpacity>
        <ActiveScreen />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#ffffff'},
  list: {padding: 24},
  title: {fontSize: 24, fontWeight: '700', marginBottom: 16, color: '#111111'},
  item: {paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#e5e5e5'},
  itemText: {fontSize: 16, color: '#111111'},
  screen: {flex: 1},
  back: {padding: 12},
  backText: {fontSize: 16, color: '#2563eb'},
});
"""

_REACT_PACKAGE_JSON = """{
  "name": "generated-react-app",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.3.1",
    "vite": "^5.3.1"
  }
}
"""

_REACT_VITE_CONFIG = """import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
});
"""

_REACT_INDEX_HTML = """<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Generated UI</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
"""

_REACT_MAIN_JSX = """import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
"""

_REACT_APP_JSX = """import React, {useState} from 'react';
__IMPORTS__

const SCREENS = [
__SCREEN_ENTRIES__
];

export default function App() {
  const [active, setActive] = useState(null);
  const ActiveScreen = active === null ? null : SCREENS[active].component;

  if (!ActiveScreen) {
    return (
      <div style={{minHeight: '100vh', background: '#f5f5f7', padding: 24, fontFamily: 'system-ui, sans-serif'}}>
        <h1 style={{fontSize: 24, marginBottom: 16}}>Generated Screens</h1>
        {SCREENS.map((screen, index) => (
          <button
            key={screen.name}
            onClick={() => setActive(index)}
            style={{display: 'block', width: '100%', textAlign: 'left', padding: 14, marginBottom: 8, background: '#ffffff', border: '1px solid #e5e5e5', borderRadius: 8, cursor: 'pointer', fontSize: 16}}
          >
            {screen.name}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div>
      <button onClick={() => setActive(null)} style={{margin: 12, padding: '6px 12px', cursor: 'pointer'}}>
        ← Back
      </button>
      <ActiveScreen />
    </div>
  );
}
"""


def _escape_js(text: str) -> str:
    return str(text or "").replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ").strip()


def _extract_flutter_class(code: str):
    m = re.search(r"class\s+([A-Za-z_]\w*)\s+extends\s+(?:StatelessWidget|StatefulWidget)", code or "")
    return m.group(1) if m else None


def _extract_js_component_name(code: str):
    code = code or ""
    for pattern in (
        r"export\s+default\s+function\s+([A-Z][\w$]*)\s*\(",
        r"function\s+([A-Z][\w$]*)\s*\(",
        r"(?:const|let|var)\s+([A-Z][\w$]*)\s*=\s*(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>",
        r"export\s+default\s+([A-Z][\w$]*)\s*;?",
    ):
        m = re.search(pattern, code)
        if m:
            return m.group(1)
    return None


def _pick_seed_color(screens: list) -> str:
    counts: dict = {}
    for screen in screens:
        for color in (screen.get("colors") or []):
            c = str(color).upper()
            if re.fullmatch(r"#[0-9A-F]{6}", c):
                counts[c] = counts.get(c, 0) + 1
    if not counts:
        return "#6750A4"

    def weight(item):
        c, n = item
        r, g, b = int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16)
        chroma = max(r, g, b) - min(r, g, b)
        return n * (1.0 if chroma > 20 else 0.1)

    return max(counts.items(), key=weight)[0]


def _save_screen_artifacts(project_dir: Path, index: int, filename: str, contents: bytes, result: dict) -> dict:
    """Persist one screen's artifacts to projects/<job_id>/screens/<nn>/ and return
    a lightweight ref (never the base64 preview blobs)."""
    screen_dir = project_dir / "screens" / f"{index:02d}"
    screen_dir.mkdir(parents=True, exist_ok=True)
    orig_ext = Path(filename).suffix.lower() or ".png"
    (screen_dir / f"original{orig_ext}").write_bytes(contents)
    (screen_dir / "filename.txt").write_text(filename, encoding="utf-8")

    target = result.get("target") or "flutter"
    ext = TARGET_CODE_EXT.get(target, ".js")
    code = result.get("code") or ""
    (screen_dir / f"screen{ext}").write_text(code, encoding="utf-8")
    html = result.get("html") or ""
    if html:
        (screen_dir / "render_source.html").write_text(html, encoding="utf-8")
    ui_json = result.get("json") or "{}"
    (screen_dir / "ir.json").write_text(ui_json, encoding="utf-8")
    refined_ir = result.get("refined_ir")
    if refined_ir:
        (screen_dir / "ir.refined.json").write_text(refined_ir, encoding="utf-8")

    for field, name in (("html_render_preview", "render.png"), ("sam_preview", "sam.png")):
        b64 = result.get(field)
        if b64:
            try:
                (screen_dir / name).write_bytes(base64.b64decode(b64))
            except Exception as decode_err:
                print(f"NOTE: could not decode {field}: {decode_err}")

    rel = f"screens/{index:02d}"
    perf = result.get("performance_metrics") or {}
    steps = perf.get("steps") or []
    return {
        "index": index,
        "status": "ok",
        "filename": filename,
        "dir": rel,
        "target": target,
        "code_file": f"{rel}/screen{ext}",
        "ir_file": f"{rel}/ir.json",
        "original_file": f"{rel}/original{orig_ext}",
        "render_file": f"{rel}/render.png" if (screen_dir / "render.png").exists() else None,
        "sam_file": f"{rel}/sam.png" if (screen_dir / "sam.png").exists() else None,
        "html_file": f"{rel}/render_source.html" if (screen_dir / "render_source.html").exists() else None,
        "artifact_ref": result.get("artifact_ref"),
        "match_status": result.get("ir_match_status"),
        "model_used": result.get("model_used"),
        "clip_similarity": result.get("clip_similarity"),
        "colors": result.get("colors") or [],
        # Per-screen analysis + system logs (so the UI can show these for any selected screen).
        "ocr_text": result.get("ocr_text") or [],
        "steps": steps,
        "performance_metrics": {
            "steps": steps,
            "total_duration_sec": perf.get("total_duration_sec"),
        },
        "similarity": result.get("similarity"),
        "reasoning": result.get("reasoning"),
        "relevance_score": result.get("relevance_score"),
        "coverage_score": result.get("coverage_score"),
        "coverage_details": result.get("coverage_details"),
        "target_matched": result.get("target_matched"),
        "retrieval_distance": result.get("retrieval_distance"),
        "unresolved_requirements": result.get("unresolved_requirements") or [],
    }


def _scaffold_flutter(scaffold_dir: Path, screens: list, seed_hex: str) -> None:
    (scaffold_dir / "lib" / "screens").mkdir(parents=True, exist_ok=True)
    (scaffold_dir / "pubspec.yaml").write_text(_FLUTTER_PUBSPEC, encoding="utf-8")
    seed = seed_hex.lstrip("#").upper()
    (scaffold_dir / "lib" / "theme.dart").write_text(_FLUTTER_THEME.replace("__SEED__", seed), encoding="utf-8")

    imports, routes, used = [], [], set()
    for i, screen in enumerate(screens, start=1):
        code = screen["code"].strip()
        if "package:flutter/material.dart" not in code:
            code = "import 'package:flutter/material.dart';\n\n" + code
        fname = f"screen_{i:02d}.dart"
        (scaffold_dir / "lib" / "screens" / fname).write_text(code + "\n", encoding="utf-8")
        cls = _extract_flutter_class(code)
        if cls:
            if cls in used:
                # Duplicate class name: import under a library prefix so both
                # screens coexist in one Dart library.
                prefix = f"screen_{i:02d}"
                imports.append(f"import 'screens/{fname}' as {prefix};")
                call = f"{prefix}.{cls}()"
            else:
                used.add(cls)
                imports.append(f"import 'screens/{fname}';")
                call = f"{cls}()"
            title = _escape_js(screen.get("filename") or f"Screen {i:02d}")
            routes.append(
                "            ListTile(\n"
                f"              title: const Text('{title}'),\n"
                "              trailing: const Icon(Icons.chevron_right),\n"
                "              onTap: () => Navigator.push(\n"
                "                context,\n"
                f"                MaterialPageRoute(builder: (_) => {call}),\n"
                "              ),\n"
                "            ),"
            )
    if not routes:
        routes.append("            const ListTile(title: Text('No screens were compiled.')),")
    main_dart = _FLUTTER_MAIN.replace("__IMPORTS__", "\n".join(imports)).replace("__ROUTES__", "\n".join(routes))
    (scaffold_dir / "lib" / "main.dart").write_text(main_dart, encoding="utf-8")


def _scaffold_react_native(scaffold_dir: Path, screens: list) -> None:
    (scaffold_dir / "src" / "screens").mkdir(parents=True, exist_ok=True)
    (scaffold_dir / "package.json").write_text(_RN_PACKAGE_JSON, encoding="utf-8")
    (scaffold_dir / "app.json").write_text(
        json.dumps({"name": "GeneratedRNApp", "displayName": "GeneratedRNApp"}, indent=2) + "\n",
        encoding="utf-8",
    )
    (scaffold_dir / "index.js").write_text(_RN_INDEX_JS, encoding="utf-8")
    (scaffold_dir / "babel.config.js").write_text(_RN_BABEL_JS, encoding="utf-8")
    (scaffold_dir / "metro.config.js").write_text(_RN_METRO_JS, encoding="utf-8")

    imports, entries, used = [], [], set()
    for i, screen in enumerate(screens, start=1):
        code = screen["code"].strip()
        name = _extract_js_component_name(code)
        if name and "export default" not in code:
            code = code.rstrip() + f"\n\nexport default {name};\n"
        fname = f"screen_{i:02d}.js"
        (scaffold_dir / "src" / "screens" / fname).write_text(code + "\n", encoding="utf-8")
        if name:
            ident = name
            suffix = 2
            while ident in used:
                ident = f"{name}{suffix}"
                suffix += 1
            used.add(ident)
            imports.append(f"import {ident} from './screens/screen_{i:02d}';")
            title = _escape_js(screen.get("filename") or f"Screen {i:02d}")
            entries.append(f"  {{name: '{title}', component: {ident}}},")
    app_js = _RN_APP_JS.replace("__IMPORTS__", "\n".join(imports)).replace("__SCREEN_ENTRIES__", "\n".join(entries))
    (scaffold_dir / "App.js").write_text(app_js, encoding="utf-8")


def _scaffold_react_js(scaffold_dir: Path, screens: list) -> None:
    (scaffold_dir / "src" / "screens").mkdir(parents=True, exist_ok=True)
    (scaffold_dir / "package.json").write_text(_REACT_PACKAGE_JSON, encoding="utf-8")
    (scaffold_dir / "vite.config.js").write_text(_REACT_VITE_CONFIG, encoding="utf-8")
    (scaffold_dir / "index.html").write_text(_REACT_INDEX_HTML, encoding="utf-8")
    (scaffold_dir / "src" / "main.jsx").write_text(_REACT_MAIN_JSX, encoding="utf-8")

    imports, entries, used = [], [], set()
    for i, screen in enumerate(screens, start=1):
        code = screen["code"].strip()
        name = _extract_js_component_name(code)
        if name and "export default" not in code:
            code = code.rstrip() + f"\n\nexport default {name};\n"
        fname = f"screen_{i:02d}.jsx"
        (scaffold_dir / "src" / "screens" / fname).write_text(code + "\n", encoding="utf-8")
        if name:
            ident = name
            suffix = 2
            while ident in used:
                ident = f"{name}{suffix}"
                suffix += 1
            used.add(ident)
            imports.append(f"import {ident} from './screens/screen_{i:02d}.jsx';")
            title = _escape_js(screen.get("filename") or f"Screen {i:02d}")
            entries.append(f"  {{name: '{title}', component: {ident}}},")
    app_jsx = _REACT_APP_JSX.replace("__IMPORTS__", "\n".join(imports)).replace("__SCREEN_ENTRIES__", "\n".join(entries))
    (scaffold_dir / "src" / "App.jsx").write_text(app_jsx, encoding="utf-8")


def _build_scaffold(project_dir: Path, target: str, screens: list, project_id: str) -> list:
    scaffold_dir = project_dir / "scaffold"
    scaffold_dir.mkdir(parents=True, exist_ok=True)

    ok_screens = []
    for screen in screens:
        if screen.get("status") != "ok" or not screen.get("code_file"):
            continue
        code_path = project_dir / screen["code_file"]
        if code_path.is_file():
            ok_screens.append({**screen, "code": code_path.read_text(encoding="utf-8", errors="replace")})

    seed = _pick_seed_color(screens)
    if target == "flutter":
        _scaffold_flutter(scaffold_dir, ok_screens, seed)
        screen_rel = "scaffold/lib/screens/screen_{:02d}.dart"
    elif target == "react_native":
        _scaffold_react_native(scaffold_dir, ok_screens)
        screen_rel = "scaffold/src/screens/screen_{:02d}.js"
    else:
        _scaffold_react_js(scaffold_dir, ok_screens)
        screen_rel = "scaffold/src/screens/screen_{:02d}.jsx"

    # T4: map each manifest screen index -> its scaffold file so the workspace
    # can link an image/analysis panel straight to the generated component.
    scaffold_map = {
        screen["index"]: screen_rel.format(i)
        for i, screen in enumerate(ok_screens, start=1)
    }
    files = sorted(p.relative_to(project_dir).as_posix() for p in scaffold_dir.rglob("*") if p.is_file())
    return files, scaffold_map


def _process_zip_pipeline(job, contents: bytes, target: str = "flutter") -> dict:
    """T3 batch: run the FULL pipeline for every image in a ZIP archive.
    Per-screen failures are isolated; the result carries refs + summary only."""
    total_start = time.perf_counter()
    project_id = job["job_id"]
    project_dir = PROJECTS_DIR / project_id
    project_dir.mkdir(parents=True, exist_ok=True)

    try:
        archive = zipfile.ZipFile(io.BytesIO(contents))
    except zipfile.BadZipFile:
        raise ValueError("The uploaded file is not a valid ZIP archive")

    with archive:
        entries = []
        for info in archive.infolist():
            if info.is_dir():
                continue
            name = info.filename.replace("\\", "/")
            if not name.lower().endswith((".png", ".jpg", ".jpeg", ".webp")):
                continue
            if name.startswith("__MACOSX/") or Path(name).name.startswith("."):
                continue
            entries.append(info)
        entries.sort(key=lambda i: i.filename.lower())
        if not entries:
            raise ValueError("The ZIP archive contains no supported images (png/jpg/webp)")

        skipped = max(0, len(entries) - BATCH_MAX_SCREENS)
        entries = entries[:BATCH_MAX_SCREENS]
        total = len(entries)

        job["stage"] = f"Batch starting: {total} screens (target={target})"
        job["progress"] = {"current_file": "", "processed": 0, "total": total, "eta_sec": None}

        screens, errors = [], []
        t_batch = time.perf_counter()
        cancelled = False

        for idx, info in enumerate(entries, start=1):
            filename = Path(info.filename).name
            if job.get("cancel_requested"):
                cancelled = True
                break
            done_before = idx - 1
            elapsed = time.perf_counter() - t_batch
            eta = round((elapsed / done_before) * (total - done_before), 1) if done_before else None
            job["progress"] = {"current_file": filename, "processed": done_before, "total": total, "eta_sec": eta}
            job["stage"] = f"Screen {idx}/{total}: {filename}"

            try:
                if info.file_size > 25 * 1024 * 1024:
                    raise ValueError("Image exceeds 25 MB")
                raw = archive.read(info)
                sub_job = {"stage": "", "steps": [], "progress": {}}  # isolates per-screen stage logs
                result = _process_ui_pipeline(sub_job, raw, target=target)
                screens.append(_save_screen_artifacts(project_dir, idx, filename, raw, result))
            except Exception as err:
                traceback.print_exc()
                errors.append({"index": idx, "filename": filename, "error": str(err)})
                screens.append({"index": idx, "filename": filename, "status": "failed", "error": str(err)})

            job["progress"] = {
                "current_file": filename,
                "processed": idx,
                "total": total,
                "eta_sec": round((time.perf_counter() - t_batch) / idx * (total - idx), 1),
            }
            if job.get("cancel_requested"):
                cancelled = True
                break

    processed_count = len(screens)
    scaffold_files, scaffold_map = _build_scaffold(project_dir, target, screens, project_id)
    for screen in screens:
        if screen.get("status") == "ok":
            screen["scaffold_file"] = scaffold_map.get(screen["index"])
    elapsed_total = round(time.perf_counter() - total_start, 2)
    summary = {
        "project_id": project_id,
        "target": target,
        "total": total,
        "processed": processed_count,
        "completed": sum(1 for s in screens if s.get("status") == "ok"),
        "failed": sum(1 for s in screens if s.get("status") == "failed"),
        "skipped": skipped,
        "cancelled": cancelled,
        "elapsed_sec": elapsed_total,
        "avg_sec_per_screen": round(elapsed_total / processed_count, 2) if processed_count else 0,
    }
    manifest = {
        "project_id": project_id,
        "target": target,
        "created_at": time.time(),
        "summary": summary,
        "screens": screens,
        "scaffold_files": scaffold_files,
    }
    (project_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    job["progress"] = {"current_file": "", "processed": processed_count, "total": total, "eta_sec": 0}
    if cancelled:
        status_line = (
            f"Batch cancelled: {summary['completed']}/{processed_count} processed screens compiled "
            f"of {total} (target={target})"
        )
    else:
        status_line = f"Batch complete: {summary['completed']}/{total} screens compiled (target={target})"
    return {
        "status": status_line,
        "project_id": project_id,
        "target": target,
        "summary": summary,
        "screens": screens,
        "errors": errors,
        "scaffold": {"files": scaffold_files},
    }


def _project_dir_or_404(project_id: str) -> Path:
    base = (PROJECTS_DIR / Path(str(project_id)).name).resolve()
    if not base.is_dir():
        raise HTTPException(status_code=404, detail=f"Unknown project '{project_id}'")
    return base


def _project_file_path(project_id: str, rel_path: str) -> Path:
    base = _project_dir_or_404(project_id)
    candidate = (base / rel_path).resolve()
    try:
        candidate.relative_to(base)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid path")
    return candidate


def _file_is_text(path: Path) -> bool:
    return path.suffix.lower() in TEXT_FILE_EXTS or path.name in ("pubspec.yaml",)


# T4: first-written snapshot of each project file, so "Reset to generated"
# can restore the originally generated content even after edits + reloads.
ORIGINALS_DIRNAME = ".originals"


def _project_original_path(base: Path, fp: Path) -> Path:
    rel = fp.relative_to(base)
    return (base / ORIGINALS_DIRNAME / rel).resolve()


@app.post("/api/process_zip")
async def process_zip(
    file: UploadFile = File(...),
    target: Optional[str] = Form("flutter"),
    _=Depends(require_api_key)
):
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Empty file upload")
    if Path(file.filename or "").suffix.lower() != ".zip":
        raise HTTPException(status_code=400, detail="Upload a ZIP archive")
    target = (target or "flutter").strip().lower().replace("-", "_")
    if target not in COMPILE_TARGETS:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown target '{target}'. Choose one of: {', '.join(COMPILE_TARGETS)}",
        )

    job = _create_job("process_zip")
    job["progress"] = {"current_file": "", "processed": 0, "total": 0, "eta_sec": None}
    _spawn_job(job, _process_zip_pipeline, contents, target)
    return {
        "job_id": job["job_id"],
        "status": job["status"],
        "target": target,
        "message": "Batch started. Poll /api/jobs/" + job["job_id"],
    }


class ProjectFilePayload(BaseModel):
    content: str


@app.get("/api/projects/{project_id}/files")
async def project_files(project_id: str, _=Depends(require_api_key)):
    base = _project_dir_or_404(project_id)
    files = []
    for p in sorted(base.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(base).as_posix()
        # Hide internal sidecar dirs (e.g. .originals) from the workspace tree.
        if any(part.startswith(".") for part in rel.split("/")):
            continue
        files.append({
            "path": rel,
            "size": p.stat().st_size,
            "text": _file_is_text(p),
            "kind": "scaffold" if rel.startswith("scaffold/") else ("screen" if rel.startswith("screens/") else "meta"),
        })
    manifest = {}
    mpath = base / "manifest.json"
    if mpath.exists():
        try:
            manifest = json.loads(mpath.read_text(encoding="utf-8"))
        except Exception:
            manifest = {}
    return {"project_id": project_id, "files": files, "manifest": manifest}


@app.get("/api/projects/{project_id}/file")
async def project_file_get(
    project_id: str,
    path: str,
    original: bool = False,
    _=Depends(require_api_key)
):
    fp = _project_file_path(project_id, path)
    if not fp.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    if original:
        # T4: return the first-written snapshot so the editor can reset to it.
        base = _project_dir_or_404(project_id)
        snap = _project_original_path(base, fp)
        if snap.is_file():
            fp = snap
    if _file_is_text(fp):
        return {"path": path, "content": fp.read_text(encoding="utf-8", errors="replace")}
    media = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}.get(
        fp.suffix.lower(), "application/octet-stream"
    )
    return Response(content=fp.read_bytes(), media_type=media)


@app.put("/api/projects/{project_id}/file")
async def project_file_put(
    project_id: str,
    path: str,
    payload: ProjectFilePayload,
    _=Depends(require_api_key)
):
    fp = _project_file_path(project_id, path)
    if not _file_is_text(fp):
        raise HTTPException(status_code=400, detail="Only text files can be edited")
    fp.parent.mkdir(parents=True, exist_ok=True)
    # Snapshot the pristine generated content before the first user edit.
    if fp.is_file():
        snap = _project_original_path(_project_dir_or_404(project_id), fp)
        if not snap.exists():
            snap.parent.mkdir(parents=True, exist_ok=True)
            snap.write_bytes(fp.read_bytes())
    fp.write_text(payload.content, encoding="utf-8")
    return {"path": path, "saved": True, "size": fp.stat().st_size}


@app.get("/api/projects/{project_id}/scaffold.zip")
async def project_scaffold_zip(project_id: str, _=Depends(require_api_key)):
    base = _project_dir_or_404(project_id)
    scaffold_dir = base / "scaffold"
    if not scaffold_dir.is_dir():
        raise HTTPException(status_code=404, detail="No scaffold generated for this project")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for p in sorted(scaffold_dir.rglob("*")):
            if p.is_file():
                zf.write(p, p.relative_to(scaffold_dir).as_posix())
    headers = {"Content-Disposition": f'attachment; filename="{Path(project_id).name}-scaffold.zip"'}
    return Response(content=buf.getvalue(), media_type="application/zip", headers=headers)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=PORT)