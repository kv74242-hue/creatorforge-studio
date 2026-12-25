"""Local AI 2.5D Depth-Parallax Engine (Depth Anything V2 Small ONNX).

Uses `onnxruntime` on CPU (~0.9s per scene, 26 MB model) to compute smooth monocular
depth maps for every documentary photograph, then renders genuine 3D foreground/background
parallax camera moves via `cv2.remap` with zero cloud API fees.
"""
from __future__ import annotations

import os
import threading
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from .config import DATA_DIR

MODEL_DIR = DATA_DIR / "models"
MODEL_PATH = MODEL_DIR / "depth_anything_v2_small_uint8.onnx"
MODEL_URL = "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_uint8.onnx"
_INFER_SIZE = 518  # multiple of 14 (DINOv2 patch size)

_SESSION_LOCK = threading.Lock()
_SESSION: Any = None
_SESSION_FAILED = False

_IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32).reshape(1, 1, 3)
_IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32).reshape(1, 1, 3)


def _ensure_model_downloaded() -> bool:
    if MODEL_PATH.exists() and MODEL_PATH.stat().st_size > 10_000_000:
        return True
    if os.environ.get("CREATORFORGE_DISABLE_DEPTH_DOWNLOAD") == "1":
        return False
    try:
        import httpx

        MODEL_DIR.mkdir(parents=True, exist_ok=True)
        with httpx.Client(follow_redirects=True, timeout=90.0, trust_env=False) as cli:
            r = cli.get(MODEL_URL)
            r.raise_for_status()
            tmp = MODEL_PATH.with_suffix(".tmp")
            tmp.write_bytes(r.content)
            tmp.replace(MODEL_PATH)
        return MODEL_PATH.exists() and MODEL_PATH.stat().st_size > 10_000_000
    except Exception:
        return False


def _get_session() -> Any:
    global _SESSION, _SESSION_FAILED
    if _SESSION is not None:
        return _SESSION
    if _SESSION_FAILED:
        return None
    with _SESSION_LOCK:
        if _SESSION is not None:
            return _SESSION
        if _SESSION_FAILED:
            return None
        if os.environ.get("CREATORFORGE_DISABLE_DEPTH") == "1":
            _SESSION_FAILED = True
            return None
        if not _ensure_model_downloaded():
            _SESSION_FAILED = True
            return None
        try:
            import onnxruntime as ort

            avail = ort.get_available_providers()
            providers = [p for p in ("CUDAExecutionProvider", "DmlExecutionProvider", "CPUExecutionProvider") if p in avail]
            _SESSION = ort.InferenceSession(str(MODEL_PATH), providers=providers or ["CPUExecutionProvider"])
            return _SESSION
        except Exception:
            _SESSION_FAILED = True
            return None


def estimate_depth_map(bgr: np.ndarray) -> np.ndarray | None:
    """Return a smooth float32 depth map matching `bgr.shape[:2]` (`1.0` = near, `0.0` = far)."""
    sess = _get_session()
    if sess is None or bgr is None or bgr.size == 0:
        return None
    h, w = bgr.shape[:2]
    try:
        rgb = cv2.cvtColor(cv2.resize(bgr, (_INFER_SIZE, _INFER_SIZE), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB)
        inp = (rgb.astype(np.float32) / 255.0 - _IMAGENET_MEAN) / _IMAGENET_STD
        inp = np.transpose(inp, (2, 0, 1))[None, ...].astype(np.float32)
        in_name = sess.get_inputs()[0].name
        pred = sess.run(None, {in_name: inp})[0][0].astype(np.float32)

        lo = float(np.percentile(pred, 2.0))
        hi = float(np.percentile(pred, 98.0))
        if hi - lo < 1e-4:
            return None
        norm = np.clip((pred - lo) / (hi - lo), 0.0, 1.0)
        # Smooth edges so foreground/background slide cleanly with zero jagged tearing
        norm = cv2.GaussianBlur(norm, (0, 0), 3.2)
        full = cv2.resize(norm, (w, h), interpolation=cv2.INTER_CUBIC)
        return np.clip(full, 0.0, 1.0).astype(np.float32)
    except Exception:
        return None


def make_base_grid(out_w: int, out_h: int, scale: float = 0.25) -> tuple[np.ndarray, np.ndarray]:
    """Precompute coarse normalized coordinate grid `(nx, ny)` in `[-1, 1]` for fast smooth parallax."""
    gw = max(32, int(round(out_w * scale)))
    gh = max(32, int(round(out_h * scale)))
    xs = np.linspace(-1.0, 1.0, gw, dtype=np.float32)
    ys = np.linspace(-1.0, 1.0, gh, dtype=np.float32)
    return np.meshgrid(xs, ys)


def prepare_dof_blend(base_bgr: np.ndarray, depth_map: np.ndarray) -> np.ndarray:
    """Pre-blend a subtle optical bokeh softening onto distant background (`depth < 0.30`)."""
    soft = cv2.GaussianBlur(base_bgr, (0, 0), 3.4)
    # Near (`d >= 0.30`) stays 100% razor sharp; far sky/horizon (`d -> 0`) gets gentle cinema lens DOF
    far_w = np.clip((0.30 - depth_map) / 0.30, 0.0, 1.0) * 0.58
    far_w3 = far_w[:, :, None]
    out = base_bgr.astype(np.float32) * (1.0 - far_w3) + soft.astype(np.float32) * far_w3
    return np.clip(out, 0, 255).astype(np.uint8)


def render_parallax_frame(
    base_bgr: np.ndarray,
    depth_map: np.ndarray,
    grid_xy: tuple[np.ndarray, np.ndarray],
    out_w: int,
    out_h: int,
    progress: float,
    mode: str,
    t_global: float = 0.0,
) -> np.ndarray:
    """Warp `base_bgr` with true 2.5D depth-based camera parallax (near objects shift faster than sky)."""
    bh, bw = base_bgr.shape[:2]
    p = max(0.0, min(1.0, progress))
    t = p * p * (3.0 - 2.0 * p)  # smoothstep ease

    # Subtle energetic entry zoom-settle for seamless shot momentum
    whip_z = 0.055 * ((1.0 - min(1.0, p / 0.12)) ** 2) if p < 0.12 else 0.0

    # Camera offset in normalized screen units + zoom factor
    if mode == "zoom_in":
        zoom = 1.04 + 0.19 * t + whip_z
        cam_x = 0.05 * np.sin(t * np.pi)
        cam_y = -0.03 * t
        dolly = 0.115 * t
    elif mode == "zoom_out":
        zoom = 1.21 - 0.17 * t + whip_z
        cam_x = -0.045 * np.sin(t * np.pi)
        cam_y = 0.025 * (1.0 - t)
        dolly = 0.115 * (1.0 - t)
    elif mode == "pan_right":
        zoom = 1.08 + 0.05 * t + whip_z * 0.6
        cam_x = -0.11 + 0.22 * t
        cam_y = 0.012 * np.sin(t * np.pi)
        dolly = 0.05 * t
    elif mode == "pan_left":
        zoom = 1.08 + 0.05 * t + whip_z * 0.6
        cam_x = 0.11 - 0.22 * t
        cam_y = -0.012 * np.sin(t * np.pi)
        dolly = 0.05 * t
    elif mode == "tilt_up":
        zoom = 1.09 + 0.07 * t + whip_z * 0.6
        cam_x = 0.024 * np.sin(t * np.pi)
        cam_y = 0.08 - 0.16 * t
        dolly = 0.07 * t
    else:  # drift
        zoom = 1.06 + 0.12 * t + whip_z
        cam_x = -0.07 + 0.14 * t
        cam_y = 0.04 - 0.08 * t
        dolly = 0.085 * t

    # Continuous handheld cinema breathing sway
    cam_x += float(np.sin(t_global * 0.85) * 0.010 + np.cos(t_global * 1.7) * 0.003)
    cam_y += float(np.cos(t_global * 0.72) * 0.007 + np.sin(t_global * 1.4) * 0.0025)

    # First compute center crop rectangle in base canvas coordinates matching aspect ratio
    dst_ar = out_w / max(1, out_h)
    base_ar = bw / max(1, bh)
    if base_ar > dst_ar:
        crop_h = float(bh)
        crop_w = crop_h * dst_ar
    else:
        crop_w = float(bw)
        crop_h = crop_w / max(0.01, dst_ar)

    # Map normalized screen grid into zoomed base coordinates
    nx, ny = grid_xy
    cx = bw * 0.5
    cy = bh * 0.48
    # Horizontal pan headroom on wide landscape images inside portrait Shorts
    pan_room_x = max(0.0, (bw - crop_w / zoom) * 0.42)
    pan_room_y = max(0.0, (bh - crop_h / zoom) * 0.36)

    sx0 = cx + nx * (crop_w * 0.5 / zoom) + cam_x * max(pan_room_x, crop_w * 0.10)
    sy0 = cy + ny * (crop_h * 0.5 / zoom) + cam_y * max(pan_room_y, crop_h * 0.10)

    # Sample coarse depth at those initial base coords (fast nearest/linear lookup)
    dsx = np.clip(sx0, 0, bw - 1).astype(np.float32)
    dsy = np.clip(sy0, 0, bh - 1).astype(np.float32)
    d = cv2.remap(depth_map, dsx, dsy, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)

    # Apply true 3D depth parallax on coarse grid, then bilinearly upsample warp field to full HD (16x faster, identical smoothness)
    centered_d = d - 0.35
    par_x = -cam_x * centered_d * (crop_w * 0.165)
    par_y = -cam_y * centered_d * (crop_h * 0.115)
    dolly_scale = 1.0 - centered_d * dolly
    map_x_s = (cx + (sx0 - cx) * dolly_scale + par_x).astype(np.float32)
    map_y_s = (cy + (sy0 - cy) * dolly_scale + par_y).astype(np.float32)
    if map_x_s.shape != (out_h, out_w):
        map_x = cv2.resize(map_x_s, (out_w, out_h), interpolation=cv2.INTER_LINEAR)
        map_y = cv2.resize(map_y_s, (out_w, out_h), interpolation=cv2.INTER_LINEAR)
    else:
        map_x, map_y = map_x_s, map_y_s

    return cv2.remap(base_bgr, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)
