import os
import re
import subprocess
import time
from pathlib import Path
from typing import Any
from urllib.parse import quote

import cv2
import httpx
import numpy as np

from .config import ANIMATIONS_DIR, SFX_DIR, find_ffmpeg
from .depth_parallax import estimate_depth_map, make_base_grid, prepare_dof_blend, render_parallax_frame
from .jobs import jobs
from .media_tools import generate_ass_captions, probe_media, sanitize_stem, save_media_sidecar
from .story_compiler import SFX_MAP

_BAD_TITLE_WORDS = re.compile(
    r"\b(logo|icon|flag|coat of arms|emblem|seal|stamp|signature|diagram|chart|graph|pdf|svg|locator|silhouette|button|banner|placeholder|collage|montage|newspaper|cover|spacemobile|wordmark|bubo|bubonic|lesion|blister|ulcer|gangrene|autopsy|wound|rash|corpse|screenshot|poster|flyer|album|ticket|receipt|herbarium|specimen|coat_of_arms|flag_of)\b",
    re.I,
)
_HEADERS = {"User-Agent": "CreatorForgeStudio/2.3 (https://creatorforge-studio.vercel.app; ks665951@gmail.com)"}

_MOTION_CYCLE = ("zoom_in", "pan_right", "zoom_out", "pan_left", "tilt_up", "drift")


def is_photo_quality_ok(img_path: Path, *, min_w: int = 420, min_h: int = 300) -> bool:
    """Fast OpenCV quality gate rejecting blank, pitch-black, extreme-banner, blurry, or white-doc scans."""
    try:
        if not img_path.exists() or img_path.stat().st_size < 7000:
            return False
        img = cv2.imread(str(img_path), cv2.IMREAD_COLOR)
        if img is None:
            return False
        h, w = img.shape[:2]
        if w < min_w or h < min_h:
            return False
        ar = w / max(1, h)
        if ar > 3.2 or ar < 0.30:
            return False
        small = cv2.resize(img, (160, 160), interpolation=cv2.INTER_AREA)
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        mean_l = float(np.mean(gray))
        std_l = float(np.std(gray))
        if mean_l < 20.0 or std_l < 16.0:
            return False
        white_frac = float(np.mean(gray > 242))
        if white_frac > 0.74:
            return False
        # Reject flat white UI screenshots / flowchart diagrams / scanned text pages
        hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
        mean_sat = float(np.mean(hsv[:, :, 1]))
        if white_frac > 0.48 and mean_sat < 38.0:
            return False
        lap_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        if lap_var < 26.0:
            return False
        return True
    except Exception:
        return False


def _try_cloud_ai_image(ai_prompt: str, out_path: Path, width: int, height: int, seed: int) -> bool:
    """Optional BYOK AI image generation when deployer sets API keys."""
    if not ai_prompt:
        return False
    polli_key = os.environ.get("POLLINATIONS_API_KEY", "").strip()
    if polli_key:
        try:
            url = f"https://gen.pollinations.ai/image/{quote(ai_prompt)}"
            with httpx.Client(timeout=28.0, follow_redirects=True, trust_env=False) as cli:
                r = cli.get(
                    url,
                    params={"width": width, "height": height, "model": "flux", "seed": seed, "nologo": "true"},
                    headers={"Authorization": f"Bearer {polli_key}", **_HEADERS},
                )
                if r.status_code == 200 and r.headers.get("content-type", "").startswith("image/") and len(r.content) > 8000:
                    out_path.write_bytes(r.content)
                    return True
        except Exception:
            pass

    openai_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if openai_key:
        base_url = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
        size = "1024x1792" if height > width else "1792x1024"
        try:
            import base64
            with httpx.Client(timeout=45.0, trust_env=False) as cli:
                r = cli.post(
                    f"{base_url}/images/generations",
                    headers={"Authorization": f"Bearer {openai_key}"},
                    json={"model": os.environ.get("OPENAI_IMAGE_MODEL", "dall-e-3"), "prompt": ai_prompt, "size": size, "response_format": "b64_json", "n": 1},
                )
                if r.status_code == 200:
                    b64 = (r.json().get("data") or [{}])[0].get("b64_json")
                    if b64:
                        out_path.write_bytes(base64.b64decode(b64))
                        return True
        except Exception:
            pass

    return False


def _try_pexels_photo(query: str, out_path: Path, width: int, height: int, used_urls: set[str]) -> bool:
    pexels_key = os.environ.get("PEXELS_API_KEY", "").strip()
    if not pexels_key or not query.strip():
        return False
    orientation = "portrait" if height > width else "landscape"
    try:
        with httpx.Client(timeout=18.0, follow_redirects=True, trust_env=False) as cli:
            r = cli.get(
                "https://api.pexels.com/v1/search",
                params={"query": query, "per_page": 6, "orientation": orientation},
                headers={"Authorization": pexels_key, **_HEADERS},
            )
            if r.status_code == 200:
                for ph in r.json().get("photos") or []:
                    src = ph.get("src") or {}
                    url = src.get("large2x") or src.get("large") or src.get("original")
                    if url and url not in used_urls:
                        img_r = cli.get(url, headers=_HEADERS)
                        if img_r.status_code == 200 and len(img_r.content) > 10000:
                            out_path.write_bytes(img_r.content)
                            used_urls.add(url)
                            return True
    except Exception:
        pass
    return False


def _try_wikipedia_lead_photo(query: str, out_path: Path, used_urls: set[str]) -> bool:
    """Fetch iconic high-res lead photograph/painting from English Wikipedia pageimages API."""
    q = (query or "").strip()
    if not q:
        return False
    try:
        with httpx.Client(timeout=14.0, follow_redirects=True, trust_env=False, headers=_HEADERS) as cli:
            r = cli.get(
                "https://en.wikipedia.org/w/api.php",
                params={
                    "action": "query",
                    "generator": "search",
                    "gsrsearch": q,
                    "gsrlimit": 5,
                    "prop": "pageimages",
                    "piprop": "thumbnail|original",
                    "pithumbsize": 1280,
                    "format": "json",
                },
            )
            if r.status_code != 200:
                return False
            pages = (r.json().get("query") or {}).get("pages") or {}
            q_tokens = [tok for tok in re.sub(r"[^\w\s]", " ", q.lower()).split() if len(tok) >= 3 and tok not in {"the", "and", "for", "with", "from", "into", "night", "twilight", "sunset", "sunrise", "photo", "view", "skyline", "ruins", "detail", "interior", "exterior"}]
            # Sort by search index so best Wikipedia article matches first
            ordered = sorted(pages.values(), key=lambda p: int(p.get("index") or 99))
            for pg in ordered:
                title = str(pg.get("title") or "")
                if _BAD_TITLE_WORDS.search(title):
                    continue
                t_low = title.lower()
                if q_tokens and not any(tok in t_low for tok in q_tokens):
                    continue
                if re.search(r"\b(actor|actress|politician|footballer|singer|rapper|film|movie|album|episode|season|novel|band|person|premiere)\b", t_low):
                    continue
                th = pg.get("thumbnail") or {}
                url = str(th.get("source") or "")
                if not url or url in used_urls or url.lower().endswith((".svg", ".gif")):
                    continue
                tw = int(th.get("width") or 0)
                th_h = int(th.get("height") or 0)
                if tw < 420 or th_h < 300:
                    continue
                try:
                    img_r = cli.get(url, headers=_HEADERS)
                    if img_r.status_code == 200 and len(img_r.content) > 10000:
                        arr = np.frombuffer(img_r.content, dtype=np.uint8)
                        dec = cv2.imdecode(arr, cv2.IMREAD_COLOR)
                        if dec is not None and dec.shape[1] >= 420 and dec.shape[0] >= 300:
                            out_path.write_bytes(img_r.content)
                            if is_photo_quality_ok(out_path):
                                used_urls.add(url)
                                return True
                            out_path.unlink(missing_ok=True)
                except Exception:
                    continue
    except Exception:
        pass
    return False


def _try_wikimedia_photo(query: str, out_path: Path, width: int, height: int, used_urls: set[str]) -> bool:
    """Free keyless high-resolution photography & historical painting search via Wikimedia Commons."""
    q = (query or "").strip()
    if not q:
        return False
    want_portrait = height > width
    try:
        with httpx.Client(timeout=16.0, follow_redirects=True, trust_env=False, headers=_HEADERS) as cli:
            r = None
            for attempt in range(2):
                r = cli.get(
                    "https://commons.wikimedia.org/w/api.php",
                    params={
                        "action": "query",
                        "generator": "search",
                        "gsrsearch": q,
                        "gsrnamespace": 6,
                        "gsrlimit": 14,
                        "prop": "imageinfo",
                        "iiprop": "url|size|mime",
                        "iiurlwidth": 1280,
                        "format": "json",
                    },
                )
                if r.status_code in (429, 503) and attempt == 0:
                    time.sleep(0.55)
                    continue
                break
            if r is None or r.status_code != 200:
                return False
            pages = (r.json().get("query") or {}).get("pages") or {}
            q_tokens = [tok for tok in re.sub(r"[^\w\s]", " ", q.lower()).split() if len(tok) >= 3 and tok not in {"the", "and", "for", "with", "from", "into", "detail", "aerial", "night", "history", "interior", "close", "map", "sunset", "photo", "view"}]
            candidates: list[tuple[float, str]] = []
            for pg in pages.values():
                title = str(pg.get("title") or "")
                if _BAD_TITLE_WORDS.search(title):
                    continue
                ii = (pg.get("imageinfo") or [{}])[0]
                mime = str(ii.get("mime") or "")
                if mime not in ("image/jpeg", "image/png"):
                    continue
                w = int(ii.get("width") or 0)
                h = int(ii.get("height") or 0)
                if w < 520 or h < 380:
                    continue
                ratio = w / max(1, h)
                if ratio > 2.6 or ratio < 0.35:
                    continue
                url = str(ii.get("thumburl") or ii.get("url") or "")
                if not url or url in used_urls:
                    continue
                t_low = title.lower()
                hits = sum(1 for tok in q_tokens if tok in t_low)
                if q_tokens and hits == 0:
                    continue
                score = min(w * h / 1_000_000.0, 4.0) + hits * 2.8
                if want_portrait and h >= w:
                    score += 3.0
                elif (not want_portrait) and w >= h:
                    score += 2.5
                if mime == "image/jpeg":
                    score += 0.6
                if re.search(r"\b(photo|sunrise|sunset|view|fort|temple|palace|painting|ship|river|market|food|rocket|moon|skyline|hall|square|colosseum|aqueduct|forum|pantheon|road)\b", title, re.I):
                    score += 0.8
                candidates.append((score, url))

            candidates.sort(key=lambda x: x[0], reverse=True)
            for _score, url in candidates[:4]:
                try:
                    img_r = cli.get(url, headers=_HEADERS)
                    if img_r.status_code == 200 and len(img_r.content) > 10000:
                        arr = np.frombuffer(img_r.content, dtype=np.uint8)
                        dec = cv2.imdecode(arr, cv2.IMREAD_COLOR)
                        if dec is not None and dec.shape[1] >= 460 and dec.shape[0] >= 340:
                            out_path.write_bytes(img_r.content)
                            if is_photo_quality_ok(out_path, min_w=460, min_h=340):
                                used_urls.add(url)
                                return True
                            out_path.unlink(missing_ok=True)
                except Exception:
                    continue
    except Exception:
        pass
    return False


def _try_free_pollinations_image(ai_prompt: str, out_path: Path, width: int, height: int, seed: int) -> bool:
    if not ai_prompt:
        return False
    w_req, h_req = (720, 1280) if height > width else (1280, 720)
    url = f"https://image.pollinations.ai/prompt/{quote(ai_prompt)}"
    try:
        with httpx.Client(timeout=18.0, follow_redirects=True, trust_env=False) as cli:
            r = cli.get(url, params={"width": w_req, "height": h_req, "nologo": "true", "seed": seed}, headers=_HEADERS)
            if r.status_code == 200 and r.headers.get("content-type", "").startswith("image/") and len(r.content) > 10000:
                out_path.write_bytes(r.content)
                return True
    except Exception:
        pass
    return False


def _make_procedural_fallback_card(text: str, out_path: Path, width: int, height: int, seed: int) -> None:
    """Offline fallback moody gradient image when no internet or API is available."""
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:height, 0:width].astype(np.float32)
    yn = yy / max(1, height - 1)
    hue_shift = (seed * 37) % 180
    top = np.array([38 + (hue_shift % 40), 28 + (hue_shift % 30), 18 + (hue_shift % 25)], dtype=np.float32)
    bot = np.array([14, 18, 30], dtype=np.float32)
    img = (top[None, None, :] * (1.0 - yn[:, :, None]) + bot[None, None, :] * yn[:, :, None])
    glow = np.exp(-(((xx - width * 0.5) / (width * 0.45)) ** 2 + ((yy - height * 0.42) / (height * 0.32)) ** 2))
    img += glow[:, :, None] * np.array([18.0, 42.0, 68.0], dtype=np.float32)
    noise = rng.normal(0, 2.5, img.shape).astype(np.float32)
    out = np.clip(img + noise, 0, 255).astype(np.uint8)
    cv2.imwrite(str(out_path), out, [cv2.IMWRITE_JPEG_QUALITY, 90])


def fetch_scene_visual(
    scene: dict[str, Any],
    idx: int,
    out_path: Path,
    *,
    out_w: int,
    out_h: int,
    used_urls: set[str],
    topic_seed: int,
) -> str:
    """Fetch a unique high-resolution photorealistic image for one storyboard scene."""
    raw_q = scene.get("image_query") or ""
    if isinstance(raw_q, list):
        queries = [str(x).strip() for x in raw_q if str(x).strip()]
    else:
        queries = [x.strip() for x in str(raw_q).split("|") if x.strip()]
    narr = str(scene.get("narration") or "").strip()
    if not queries and narr:
        words = [w for w in re.sub(r"[^\w\s]", "", narr).split() if len(w) > 3]
        queries = [" ".join(words[:4])]
    ai_prompt = str(scene.get("ai_prompt") or f"photorealistic cinematic documentary shot, {narr}, dramatic lighting, 35mm lens, sharp detail, no text, no watermark").strip()
    seed = topic_seed + idx * 17 + 7

    if _try_cloud_ai_image(ai_prompt, out_path, out_w, out_h, seed):
        return "cloud_ai"
    for q in queries:
        if _try_pexels_photo(q, out_path, out_w, out_h, used_urls):
            return f"pexels:{q}"
    # Wikipedia lead images return iconic curated real photos & historical paintings reliably
    for q in queries:
        if _try_wikipedia_lead_photo(q, out_path, used_urls):
            return f"wikipedia:{q}"
    for q in queries:
        time.sleep(0.18)
        if _try_wikimedia_photo(q, out_path, out_w, out_h, used_urls):
            return f"wikimedia:{q}"
    # Simplify longest query to 2 core keywords as secondary pass
    if queries:
        core_words = [w for w in queries[0].split() if len(w) > 2][:2]
        if len(core_words) >= 2:
            short_q = " ".join(core_words)
            if _try_wikipedia_lead_photo(short_q, out_path, used_urls):
                return f"wikipedia_short:{short_q}"
            if _try_wikimedia_photo(short_q, out_path, out_w, out_h, used_urls):
                return f"wikimedia_short:{short_q}"
    if _try_free_pollinations_image(ai_prompt, out_path, out_w, out_h, seed):
        return "pollinations_free"
    _make_procedural_fallback_card(narr, out_path, out_w, out_h, seed)
    return "procedural_fallback"


def _prepare_oversampled_base(img_path: Path, out_w: int, out_h: int) -> np.ndarray:
    """Load and color-grade source photo onto a supersampled pan/zoom base canvas."""
    raw = cv2.imread(str(img_path), cv2.IMREAD_COLOR)
    if raw is None:
        raw = np.zeros((out_h, out_w, 3), dtype=np.uint8)
    sh, sw = raw.shape[:2]
    src_ar = sw / max(1, sh)
    dst_ar = out_w / max(1, out_h)

    # Extra headroom (1.20x) for smooth Ken Burns zoom/pan without edge reveal
    pad_w = int(round(out_w * 1.22))
    pad_h = int(round(out_h * 1.22))

    # Full-bleed edge-to-edge cover framing for portrait Shorts (horizontal pan across landscape photos!)
    if dst_ar < 0.8 and src_ar > 1.05:
        target_h = pad_h
        target_w = min(int(out_w * 2.45), max(pad_w, int(round(target_h * src_ar))))
        canvas = cv2.resize(raw, (target_w, target_h), interpolation=cv2.INTER_LANCZOS4)
    else:
        scale = max(pad_w / max(1, sw), pad_h / max(1, sh))
        rw, rh = max(pad_w, int(round(sw * scale))), max(pad_h, int(round(sh * scale)))
        resized = cv2.resize(raw, (rw, rh), interpolation=cv2.INTER_LANCZOS4)
        # Smart slight-upper center crop so monuments/faces stay nicely framed
        x0 = (rw - pad_w) // 2
        y0 = max(0, int((rh - pad_h) * 0.38))
        canvas = resized[y0:y0 + pad_h, x0:x0 + pad_w]

    # Hollywood Kodak 2383-inspired cinema grade: rich shadows, micro-clarity, warm gold highlights & clean skin/sky tones
    blur = cv2.GaussianBlur(canvas, (0, 0), 1.3)
    sharp = cv2.addWeighted(canvas, 1.24, blur, -0.24, 0)
    f = sharp.astype(np.float32) / 255.0
    # Filmic S-curve contrast (deeper crushed blacks, lifted crisp mid-highs)
    f = np.clip((f - 0.5) * 1.18 + 0.485, 0.0, 1.0)
    luma = 0.114 * f[:, :, 0] + 0.587 * f[:, :, 1] + 0.299 * f[:, :, 2]
    # Rich natural vibrance boost (protect already-saturated reds/oranges)
    sat_w = (1.0 - np.clip(np.max(f, axis=2) - np.min(f, axis=2), 0.0, 1.0))[:, :, None] * 0.16
    f = np.clip(luma[:, :, None] + (f - luma[:, :, None]) * (1.08 + sat_w), 0.0, 1.0)
    # Split tone: deep teal shadows, luminous warm amber highlights (BGR)
    shadow_w = np.clip(1.0 - luma * 2.1, 0.0, 1.0)[:, :, None]
    hi_w = np.clip((luma - 0.44) * 1.8, 0.0, 1.0)[:, :, None]
    f += shadow_w * np.array([0.042, 0.014, -0.020], dtype=np.float32)[None, None, :]
    f += hi_w * np.array([-0.026, 0.016, 0.048], dtype=np.float32)[None, None, :]
    return np.clip(f * 255.0, 0.0, 255.0).astype(np.uint8)


def _sample_ken_burns(base: np.ndarray, out_w: int, out_h: int, progress: float, mode: str, t_global: float = 0.0) -> np.ndarray:
    """Extract smooth subpixel-interpolated cinema camera crop with organic breathing sway & entry whip-zoom."""
    bh, bw = base.shape[:2]
    p = max(0.0, min(1.0, progress))
    t = p * p * (3.0 - 2.0 * p)

    # Subtle energetic entry zoom-settle for seamless shot momentum
    whip_z = 0.065 * ((1.0 - min(1.0, p / 0.12)) ** 2) if p < 0.12 else 0.0

    if mode == "zoom_in":
        z = 1.01 + 0.18 * t + whip_z
        cw, ch = min(bw, bw / z), min(bh, bh / z)
        cx, cy = bw * 0.5, bh * (0.49 - 0.03 * t)
    elif mode == "zoom_out":
        z = 1.19 - 0.16 * t + whip_z
        cw, ch = min(bw, bw / z), min(bh, bh / z)
        cx, cy = bw * 0.5, bh * 0.47
    elif mode == "pan_right":
        cw, ch = out_w * 1.02, out_h * 1.02
        scale = min(bw / cw, bh / ch)
        if scale < 1.0:
            cw, ch = cw * scale, ch * scale
        cx = cw * 0.5 + (bw - cw) * (0.06 + 0.88 * t)
        cy = bh * 0.47
    elif mode == "pan_left":
        cw, ch = out_w * 1.02, out_h * 1.02
        scale = min(bw / cw, bh / ch)
        if scale < 1.0:
            cw, ch = cw * scale, ch * scale
        cx = cw * 0.5 + (bw - cw) * (0.94 - 0.88 * t)
        cy = bh * 0.47
    elif mode == "tilt_up":
        cw, ch = min(bw, out_w * 1.06), min(bh, out_h * 1.06)
        cx = bw * 0.5
        cy = ch * 0.5 + max(0.0, bh - ch) * (0.92 - 0.84 * t)
    else:  # drift
        z = 1.04 + 0.11 * t + whip_z
        cw, ch = min(bw, bw / z), min(bh, bh / z)
        cx = cw * 0.5 + max(0.0, bw - cw) * (0.22 + 0.56 * t)
        cy = ch * 0.5 + max(0.0, bh - ch) * (0.56 - 0.28 * t)

    # Organic cinema handheld breathing sway (continuous across frames)
    cx += np.sin(t_global * 0.85) * out_w * 0.008 + np.cos(t_global * 1.7) * out_w * 0.0025
    cy += np.cos(t_global * 0.72) * out_h * 0.006 + np.sin(t_global * 1.4) * out_h * 0.002

    # Enforce output aspect ratio inside crop window
    dst_ar = out_w / max(1, out_h)
    if cw / max(1.0, ch) > dst_ar:
        cw = ch * dst_ar
    else:
        ch = cw / max(0.01, dst_ar)
    cw = max(2.0, min(float(bw), cw))
    ch = max(2.0, min(float(bh), ch))
    x0 = max(0.0, min(bw - cw, cx - cw * 0.5))
    y0 = max(0.0, min(bh - ch, cy - ch * 0.5))

    sx = out_w / cw
    sy = out_h / ch
    mat = np.array([[sx, 0.0, -x0 * sx], [0.0, sy, -y0 * sy]], dtype=np.float32)
    return cv2.warpAffine(base, mat, (out_w, out_h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


def _init_cinema_particles(out_w: int, out_h: int, seed: int, count: int = 16) -> list[tuple[float, float, float, float, float, tuple[int, int, int]]]:
    """Generate ultra-subtle fine warm film dust motes (NO giant distracting white polka dots)."""
    rng = np.random.default_rng(seed + 77)
    palette = [(180, 220, 255), (150, 200, 255), (210, 232, 255)]
    parts = []
    for i in range(count):
        bx = float(rng.uniform(0.0, out_w))
        by = float(rng.uniform(0.0, out_h))
        r = float(rng.uniform(1.0, max(1.6, out_w * 0.0022)))
        vx = float(rng.uniform(-9.0, 11.0))
        vy = float(rng.uniform(-22.0, -7.0))
        col = palette[i % len(palette)]
        parts.append((bx, by, r, vx, vy, col))
    return parts


def _build_scrim_lut(out_w: int, out_h: int) -> np.ndarray:
    """Smooth top/bottom cinema scrim multiplier so captions & framing read like Apple TV+ / Netflix."""
    y = np.linspace(0.0, 1.0, out_h, dtype=np.float32)
    top_dark = np.clip((0.14 - y) / 0.14, 0.0, 1.0) ** 1.6 * 0.34
    bot_dark = np.clip((y - 0.58) / 0.42, 0.0, 1.0) ** 1.45 * 0.62
    mult = np.clip(1.0 - top_dark - bot_dark, 0.32, 1.0)[:, None, None]
    return np.repeat(mult, out_w, axis=1)


def _composite_cinema_fx(
    frame: np.ndarray,
    t: float,
    total_dur: float,
    leak_strength: float,
    particles: list[tuple[float, float, float, float, float, tuple[int, int, int]]],
    leak_grad_x: np.ndarray,
    scrim_mult: np.ndarray,
) -> np.ndarray:
    """Apply smooth cinema scrim, ultra-fine ambient motes, transition flare, and sleek progress rail."""
    h, w = frame.shape[:2]
    out = (frame.astype(np.float32) * scrim_mult).astype(np.uint8)

    # Subtle pinpoint dust motes (delicate atmospheric depth, never distracting)
    for bx, by, r, vx, vy, col in particles:
        px = int((bx + vx * t + np.sin(t * 0.8 + by * 0.01) * 10.0) % w)
        py = int((by + vy * t) % h)
        pulse = 0.22 + 0.18 * np.sin(t * 1.9 + bx * 0.02)
        c = (int(col[0] * pulse), int(col[1] * pulse), int(col[2] * pulse))
        cv2.circle(out, (px, py), max(1, int(round(r))), c, -1, lineType=cv2.LINE_AA)

    # Soft warm anamorphic streak right across scene cuts
    if leak_strength > 0.01:
        amp = float(min(1.0, leak_strength)) * 0.34
        leak = (leak_grad_x * amp).astype(np.uint8)
        out = cv2.add(out, leak)

    # Sleek razor-thin Acid-Volt top retention progress rail (4px on 1080p)
    bar_h = max(3, int(round(h * 0.0028)))
    prog_w = int(round(w * max(0.0, min(1.0, t / max(0.1, total_dur)))))
    out[0:bar_h, :] = (out[0:bar_h, :].astype(np.float32) * 0.45).astype(np.uint8)
    if prog_w > 0:
        out[0:bar_h, 0:prog_w] = (62, 255, 215)  # BGR for #d7ff3e Acid-Volt
    return out


def _build_vignette_mask(out_w: int, out_h: int) -> np.ndarray:
    yy, xx = np.mgrid[0:out_h, 0:out_w].astype(np.float32)
    nx = (xx - out_w * 0.5) / (out_w * 0.55)
    ny = (yy - out_h * 0.5) / (out_h * 0.58)
    r2 = nx * nx + ny * ny
    vig = 1.0 - np.clip((r2 - 0.35) * 0.38, 0.0, 0.36)
    return vig[:, :, None].astype(np.float32)


def render_realistic_doc_pipeline(
    job_id: str,
    *,
    storyboard: dict[str, Any],
    scenes: list[dict[str, Any]],
    vo_wav: Path,
    words: list[dict[str, Any]],
    total_dur: float,
    out_w: int,
    out_h: int,
    fps: int,
    add_captions: bool,
    caption_preset: str,
    caption_overrides: dict[str, Any] | None,
    music_bed: str,
    work_dir: Path,
) -> dict[str, Any]:
    """Fetch fresh scene photos and pipe smooth Ken Burns + cross-dissolves directly into FFmpeg."""
    used_urls: set[str] = set()
    topic_seed = abs(hash(str(storyboard.get("title") or ""))) % 10000 + int(time.time()) % 997
    bases: list[np.ndarray] = []
    depths: list[np.ndarray | None] = []
    sources: list[str] = []

    for i, sc in enumerate(scenes):
        pct = 26 + int((i / max(1, len(scenes))) * 24)
        jobs.update(job_id, progress=pct, message=f"Fetching visual & estimating 3D depth {i + 1}/{len(scenes)}...")
        img_p = work_dir / f"scene_{i + 1:02d}.jpg"
        src = fetch_scene_visual(
            sc, i, img_p,
            out_w=out_w, out_h=out_h,
            used_urls=used_urls,
            topic_seed=topic_seed,
        )
        sources.append(src)
        sc["visual_source"] = src
        base_img = _prepare_oversampled_base(img_p, out_w, out_h)
        dm = estimate_depth_map(base_img)
        if dm is not None:
            base_img = prepare_dof_blend(base_img, dm)
        bases.append(base_img)
        depths.append(dm)
        sc["depth_parallax"] = dm is not None

    ass_path: Path | None = None
    if add_captions and words:
        ass_path = work_dir / "captions_doc.ass"
        generate_ass_captions(
            words, total_dur, ass_path,
            preset_id=caption_preset,
            play_res_x=out_w, play_res_y=out_h,
            overrides=caption_overrides,
        )

    sfx_inputs: list[str] = []
    sfx_filters: list[str] = []
    sfx_labels: list[str] = []
    in_idx = 2
    for s_idx, s in enumerate(scenes):
        sfx_name = s.get("sfx_file") or SFX_MAP.get(s.get("sfx", ""), "")
        sfx_path = SFX_DIR / sfx_name if sfx_name else None
        if sfx_path and sfx_path.exists():
            delay_ms = max(0, int(round((float(s["start"]) + 0.08) * 1000)))
            sfx_inputs += ["-i", str(sfx_path)]
            sfx_filters.append(f"[{in_idx}:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.28,adelay={delay_ms}|{delay_ms}[sx{s_idx}]")
            sfx_labels.append(f"[sx{s_idx}]")
            in_idx += 1

    v_steps = ["vignette=PI/5.8", "unsharp=3:3:0.45", "noise=alls=3:allf=t", "setsar=1"]
    if ass_path and ass_path.exists():
        ass_esc = str(ass_path).replace("\\", "/").replace(":", "\\:")
        v_steps.append(f"ass='{ass_esc}'")
    fc: list[str] = [f"[0:v]{','.join(v_steps)}[vout]"]

    has_beds = bool(sfx_labels) or (music_bed in ("warm", "tense"))
    vo_chain = "[1:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=80,equalizer=f=185:t=q:w=1.1:g=2.0,equalizer=f=3000:t=q:w=1.2:g=2.0,acompressor=threshold=-20dB:ratio=2.4:attack=12:release=140,loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000"
    if has_beds:
        fc.append(f"{vo_chain},asplit=2[vo_sc][vo_mix]")
    else:
        fc.append(f"{vo_chain}[vo_mix]")
    mix_sources = ["[vo_mix]"]

    if sfx_labels:
        fc.extend(sfx_filters)
        if len(sfx_labels) == 1:
            fc.append(f"{sfx_labels[0]}apad=whole_dur={total_dur:.3f},atrim=duration={total_dur:.3f}[sfx_bed]")
        else:
            fc.append(f"{''.join(sfx_labels)}amix=inputs={len(sfx_labels)}:duration=longest:normalize=0,apad=whole_dur={total_dur:.3f},atrim=duration={total_dur:.3f}[sfx_bed]")
        mix_sources.append("[sfx_bed]")

    if music_bed in ("warm", "tense"):
        expr = (
            "(0.14*sin(2*PI*146.83*t)+0.08*sin(2*PI*220*t)+0.05*sin(2*PI*293.66*t))*(0.65+0.35*sin(2*PI*0.25*t))"
            "+0.12*sin(2*PI*73.42*t)"
            if music_bed == "warm"
            else "(0.16*sin(2*PI*110*t)+0.09*sin(2*PI*164.81*t))*(0.55+0.45*sin(2*PI*0.5*t))+0.14*sin(2*PI*55*t)"
        )
        fc.append(
            f"aevalsrc='{expr}':s=48000:d={total_dur:.3f},lowpass=f=680,"
            f"aformat=channel_layouts=stereo,volume=0.068,afade=t=in:st=0:d=0.6,afade=t=out:st={max(0, total_dur-0.8):.3f}:d=0.8[bgm]"
        )
        mix_sources.append("[bgm]")

    if len(mix_sources) > 1:
        beds = mix_sources[1:]
        if len(beds) == 1:
            fc.append(f"{beds[0]}[vo_sc]sidechaincompress=threshold=0.025:ratio=3.2:attack=15:release=220[bed_duck]")
        else:
            fc.append(f"{''.join(beds)}amix=inputs={len(beds)}:duration=longest:normalize=0[bed_mix]")
            fc.append("[bed_mix][vo_sc]sidechaincompress=threshold=0.025:ratio=3.2:attack=15:release=220[bed_duck]")
        fc.append(f"[vo_mix][bed_duck]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.95,atrim=duration={total_dur:.3f}[aout]")
    else:
        fc.append(f"[vo_mix]atrim=duration={total_dur:.3f}[aout]")

    slug = sanitize_stem(storyboard.get("title") or "documentary")
    final_mp4 = ANIMATIONS_DIR / f"{slug}_{job_id}.mp4"
    ff_log = work_dir / "ffmpeg_doc.log"
    ff_cmd = [
        find_ffmpeg(), "-y", "-v", "error",
        "-f", "rawvideo", "-pix_fmt", "bgr24",
        "-s", f"{out_w}x{out_h}", "-r", str(fps),
        "-i", "-",
        "-i", str(vo_wav),
        *sfx_inputs,
        "-filter_complex", ";".join(fc),
        "-map", "[vout]", "-map", "[aout]",
        "-c:v", "libx264", "-preset", "fast", "-crf", "17", "-threads", "0", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-movflags", "+faststart",
        str(final_mp4),
    ]
    log_fh = ff_log.open("w", encoding="utf-8", errors="ignore")
    ff_proc = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE, stderr=log_fh)

    total_frames = max(1, int(round(total_dur * fps)))
    fade_sec = 0.38

    # Precompute scene index lookup
    s_bounds = [(float(s["start"]), float(s["end"])) for s in scenes]
    motions = [str(s.get("motion") or _MOTION_CYCLE[idx % len(_MOTION_CYCLE)]) for idx, s in enumerate(scenes)]

    # Precompute scrim, subtle atmospheric dust field, depth grid & warm anamorphic transition flare
    grid_xy = make_base_grid(out_w, out_h)
    scrim_mult = _build_scrim_lut(out_w, out_h)
    particles = _init_cinema_particles(out_w, out_h, topic_seed, count=14)
    gx = np.linspace(0.0, 1.0, out_w, dtype=np.float32)
    gy = np.linspace(0.0, 1.0, out_h, dtype=np.float32)
    flare_m = np.exp(-((gx[None, :] - 0.25) ** 2) / 0.16) * np.exp(-((gy[:, None] - 0.42) ** 2) / 0.12)
    leak_grad_x = (flare_m[:, :, None] * np.array([30.0, 125.0, 255.0], dtype=np.float32)[None, None, :]).astype(np.float32)

    def _sample_scene(idx: int, prog_v: float, t_g: float) -> np.ndarray:
        dm = depths[idx]
        if dm is not None:
            return render_parallax_frame(bases[idx], dm, grid_xy, out_w, out_h, prog_v, motions[idx], t_global=t_g)
        return _sample_ken_burns(bases[idx], out_w, out_h, prog_v, motions[idx], t_global=t_g)

    try:
        for fn in range(total_frames):
            t = fn / fps
            cur_i = len(scenes) - 1
            for idx, (st_t, en_t) in enumerate(s_bounds):
                if t < en_t:
                    cur_i = idx
                    break
            st_t, en_t = s_bounds[cur_i]
            dur = max(0.2, en_t - st_t)
            prog = max(0.0, min(1.0, (t - st_t) / dur))
            frame = _sample_scene(cur_i, prog, t)

            # Smoothstep cross-dissolve into next scene + gentle warm flare pulse across cut
            rem = en_t - t
            leak_s = 0.0
            if cur_i + 1 < len(scenes) and rem < fade_sec:
                lin = max(0.0, min(1.0, 1.0 - rem / fade_sec))
                alpha = lin * lin * (3.0 - 2.0 * lin)
                nxt_frame = _sample_scene(cur_i + 1, 0.04 * lin, t)
                frame = cv2.addWeighted(frame, 1.0 - alpha, nxt_frame, alpha, 0.0)
                leak_s = float(np.sin(lin * np.pi)) * 0.85
            elif cur_i > 0 and (t - st_t) < 0.35:
                leak_s = float(1.0 - (t - st_t) / 0.35) * 0.32

            frame = _composite_cinema_fx(frame, t, total_dur, leak_s, particles, leak_grad_x, scrim_mult)

            assert ff_proc.stdin is not None
            ff_proc.stdin.write(frame.tobytes())

            if fn % max(1, fps * 2) == 0:
                pct = 52 + int((fn / total_frames) * 44)
                jobs.update(job_id, progress=pct, message=f"Rendering cinematic frames ({fn}/{total_frames})...")
    finally:
        if ff_proc.stdin:
            ff_proc.stdin.close()
        ret = ff_proc.wait()
        log_fh.close()
        if ret != 0:
            err = ff_log.read_text(encoding="utf-8", errors="ignore") if ff_log.exists() else ""
            raise RuntimeError(f"Realistic FFmpeg render failed: {err[-800:]}")

    from .optimizer import audit_rendered_video
    audit = audit_rendered_video(final_mp4, storyboard=storyboard)
    res = probe_media(final_mp4)
    res["url"] = f"/media/animations/{final_mp4.name}"
    res["storyboard"] = storyboard
    res["sources"] = sources
    res["quality"] = {
        "score": audit["score"],
        "trials": 1,
        "refinements": [],
        "lufs": audit["lufs"],
        "peak_db": audit["peak_db"],
        "min_motion": audit["min_motion"],
    }
    sidecar = save_media_sidecar(final_mp4, quality=res["quality"], words=words)
    if sidecar.get("srt_url"):
        res["srt_url"] = sidecar["srt_url"]
    return res
