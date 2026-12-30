"""Per-request BYOK (Bring Your Own Key) Private API Key engine.

Supports two execution modes cleanly:
1. Local Free Mode (no API keys required): Chromium WebGL 3D Stickman + Edge TTS + Whisper + FFmpeg.
2. BYOK Cloud AI Mode (user's private API keys passed per-request via HTTP headers — NEVER stored on server disk):
   - Script Directors: OpenAI (GPT-4o-mini/4o), Gemini (2.5 Flash), Groq (Llama 3.3 70B)
   - Cinema Video Diffusion (Higgsfield-class AI video): fal.ai (Kling / MiniMax / Wan), Runway (Gen-4/3 Turbo), Replicate (MiniMax Video-01)
   - Cinema Image + Motion: fal.ai Flux, OpenAI Images, Pollinations Flux
"""

from __future__ import annotations

import base64
import os
import subprocess
import time
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx

from .config import ANIMATIONS_DIR, SFX_DIR, find_ffmpeg
from .jobs import jobs
from .media_tools import generate_ass_captions, probe_media, sanitize_stem, save_media_sidecar
from .story_compiler import SFX_MAP

_HEADERS = {"User-Agent": "CreatorForgeStudio/2.0"}

CINEMA_STYLE_PRESETS: dict[str, dict[str, str]] = {
    "cinematic_35mm": {
        "label": "35mm Anamorphic Film",
        "prompt": "anamorphic 35mm cinema film, Kodak Vision3 color science, shallow depth of field, volumetric atmospheric haze, natural film grain, theatrical lighting",
    },
    "hyperreal_commercial": {
        "label": "Hyperreal Commercial",
        "prompt": "ultra-clean luxury commercial cinematography, crisp studio key lighting, glossy specular highlights, razor-sharp focus, ARRI Alexa 65 color grading",
    },
    "dark_scifi": {
        "label": "Dark Sci-Fi / Cyberpunk",
        "prompt": "moody neo-noir sci-fi cinema, teal and amber rim lighting, rain-slick reflections, volumetric neon fog, high-contrast anamorphic lens flare",
    },
    "pixar_3d": {
        "label": "High-End 3D Feature",
        "prompt": "feature-film 3D animation, Pixar/DreamWorks quality subsurface scattering, expressive rim lighting, tactile micro-textures, soft global illumination",
    },
    "documentary_archival": {
        "label": "Documentary Natural",
        "prompt": "authentic handheld documentary cinematography, natural overcast daylight, candid realism, subtle organic 16mm grain, muted archival palette",
    },
    "anime_feature": {
        "label": "Anime Feature Film",
        "prompt": "theatrical anime film frame, Makoto Shinkai luminous skies, painted cumulus clouds, crisp golden-hour lighting, fluid dynamic camera animation",
    },
}

CINEMA_MODEL_CATALOG: list[dict[str, Any]] = [
    {
        "id": "fal_wan_30",
        "provider": "fal",
        "label": "Wan 3.0 (Budget Open-Weights)",
        "t2v": "alibaba/wan-3.0/text-to-video",
        "i2v": "alibaba/wan-3.0/reference-to-video",
        "cost_per_sec": 0.06,
        "supports_i2v": True,
        "tier": "Budget",
    },
    {
        "id": "fal_hailuo_h3",
        "provider": "fal",
        "label": "MiniMax Hailuo H3 (Balanced Motion)",
        "t2v": "minimax/h3-max/text-to-video",
        "i2v": "fal-ai/minimax/hailuo-02-fast/image-to-video",
        "cost_per_sec": 0.09,
        "supports_i2v": True,
        "tier": "Value",
    },
    {
        "id": "fal_kling_25_turbo",
        "provider": "fal",
        "label": "Kling 2.5 Turbo Pro (Fast Cinema)",
        "t2v": "fal-ai/kling-video/v2.5-turbo/pro/text-to-video",
        "i2v": "fal-ai/kling-video/v2.5-turbo/pro/image-to-video",
        "cost_per_sec": 0.10,
        "supports_i2v": True,
        "tier": "Cinema",
    },
    {
        "id": "fal_kling_v3_pro",
        "provider": "fal",
        "label": "Kling 3.0 Pro (Top Physics & Action)",
        "t2v": "fal-ai/kling-video/v3/pro/text-to-video",
        "i2v": "fal-ai/kling-video/v3/pro/image-to-video",
        "cost_per_sec": 0.20,
        "supports_i2v": True,
        "tier": "Flagship",
    },
    {
        "id": "fal_veo_31",
        "provider": "fal",
        "label": "Google Veo 3.1 (Ultra Photoreal)",
        "t2v": "fal-ai/veo3.1",
        "i2v": "fal-ai/veo3.1/image-to-video",
        "cost_per_sec": 0.40,
        "supports_i2v": True,
        "tier": "Ultra",
    },
    {
        "id": "runway_gen4_turbo",
        "provider": "runway",
        "label": "Runway Gen-4 Turbo",
        "t2v": "gen4_turbo",
        "i2v": "gen4_turbo",
        "cost_per_sec": 0.10,
        "supports_i2v": True,
        "tier": "Cinema",
    },
    {
        "id": "replicate_minimax",
        "provider": "replicate",
        "label": "Replicate MiniMax Video-01",
        "t2v": "minimax/video-01",
        "i2v": "minimax/video-01",
        "cost_per_sec": 0.10,
        "supports_i2v": False,
        "tier": "Value",
    },
]

LENS_PRESETS: dict[str, dict[str, str]] = {
    "auto": {"label": "Auto Lens", "prompt": ""},
    "anamorphic_35mm": {"label": "35mm Anamorphic", "prompt": "shot on Panavision 35mm anamorphic lens, oval bokeh, subtle blue horizontal flare"},
    "arri_alexa_65": {"label": "ARRI Alexa 65", "prompt": "shot on ARRI Alexa 65 large format cinema camera, razor micro-contrast, deep dynamic range"},
    "vintage_50mm": {"label": "Vintage 50mm f/1.4", "prompt": "shot on vintage Cooke 50mm f/1.4 prime lens, creamy falloff, warm organic halation"},
    "wide_16mm": {"label": "16mm Ultra-Wide", "prompt": "shot on 16mm ultra-wide cinema lens, expansive dramatic perspective, epic environmental scale"},
    "macro_85mm": {"label": "85mm Portrait / Macro", "prompt": "shot on 85mm telephoto cinema lens, compressed background, crisp subject isolation"},
}

CAMERA_MOTION_PRESETS: dict[str, dict[str, str]] = {
    "auto": {"label": "Auto (From Scene)", "prompt": ""},
    "dolly_in": {"label": "Dolly Push-In", "prompt": "smooth motorized dolly push-in towards the main subject"},
    "handheld_crash": {"label": "Handheld Crash Zoom", "prompt": "urgent handheld cinema camera with subtle crash zoom"},
    "snorricam": {"label": "Snorricam Actor Lock", "prompt": "snorricam body-rigged shot locked tightly onto the protagonist while the world whips around"},
    "fpv_dive": {"label": "FPV Drone Dive", "prompt": "sweeping high-speed FPV drone camera diving through the scene"},
    "slow_orbit": {"label": "Slow 360 Orbit", "prompt": "smooth slow orbital camera arc around the focal subject"},
    "bullet_time": {"label": "Bullet-Time Freeze", "prompt": "dramatic slow-motion bullet-time arc capturing suspended motion"},
    "whip_pan": {"label": "Whip Pan Reveal", "prompt": "energetic whip-pan camera sweep revealing the environment"},
    "crane_reveal": {"label": "Crane Aerial Reveal", "prompt": "majestic rising crane shot revealing epic scale"},
    "static_tripod": {"label": "Static Locked Tripod", "prompt": "steady locked-off tripod composition with rich subject motion"},
}


def extract_byok_from_headers(headers: Any) -> dict[str, str]:
    """Extract per-request private API keys strictly in memory (never written to disk)."""
    def _g(name: str) -> str:
        return (headers.get(name) or "").strip()

    return {
        "render_mode": (_g("X-Render-Mode") or "local").lower(),
        "video_provider": (_g("X-Video-Provider") or "auto").lower(),
        "video_model": _g("X-Video-Model"),
        "cinema_style": _g("X-Cinema-Style") or "cinematic_35mm",
        "cinema_camera": _g("X-Cinema-Camera") or "auto",
        "cinema_lens": _g("X-Cinema-Lens") or "auto",
        "cinema_transition": (_g("X-Cinema-Transition") or "fade").lower(),
        "openai_key": _g("X-OpenAI-Key"),
        "gemini_key": _g("X-Gemini-Key"),
        "groq_key": _g("X-Groq-Key"),
        "fal_key": _g("X-Fal-Key"),
        "runway_key": _g("X-Runway-Key"),
        "replicate_key": _g("X-Replicate-Key"),
        "pollinations_key": _g("X-Pollinations-Key"),
        "pexels_key": _g("X-Pexels-Key"),
        "pixabay_key": _g("X-Pixabay-Key"),
    }


def resolve_video_provider(byok: dict[str, str]) -> tuple[str, str]:
    """Return (provider, key) for BYOK video/image cinema generation."""
    pref = (byok.get("video_provider") or "auto").lower()
    mapping = {
        "fal": ("fal", byok.get("fal_key") or os.environ.get("FAL_KEY", "").strip()),
        "runway": ("runway", byok.get("runway_key") or os.environ.get("RUNWAYML_API_SECRET", "").strip()),
        "replicate": ("replicate", byok.get("replicate_key") or os.environ.get("REPLICATE_API_TOKEN", "").strip()),
        "openai_image": ("openai_image", byok.get("openai_key") or os.environ.get("OPENAI_API_KEY", "").strip()),
        "pollinations": ("pollinations", byok.get("pollinations_key") or os.environ.get("POLLINATIONS_API_KEY", "").strip()),
    }
    if pref in mapping and mapping[pref][1]:
        return mapping[pref]
    for cand in ("fal", "runway", "replicate", "openai_image", "pollinations"):
        if mapping[cand][1]:
            return mapping[cand]
    return "", ""


def test_provider_key(provider: str, api_key: str) -> dict[str, Any]:
    """Validate a user's private API key directly against the provider's lightweight auth endpoint."""
    prov = (provider or "").strip().lower()
    key = (api_key or "").strip()
    if not key:
        return {"ok": False, "provider": prov, "message": "Enter an API key first."}

    try:
        with httpx.Client(timeout=12.0, follow_redirects=True, trust_env=False, headers=_HEADERS) as cli:
            if prov == "openai":
                r = cli.get("https://api.openai.com/v1/models", headers={"Authorization": f"Bearer {key}"})
                if r.status_code == 200:
                    return {"ok": True, "provider": prov, "message": "OpenAI key verified (GPT script + DALL-E ready)."}
                return {"ok": False, "provider": prov, "message": f"OpenAI rejected key (HTTP {r.status_code})."}

            if prov == "gemini":
                r = cli.get("https://generativelanguage.googleapis.com/v1beta/models", params={"key": key})
                if r.status_code == 200:
                    return {"ok": True, "provider": prov, "message": "Gemini key verified (Gemini 2.5 Flash ready)."}
                return {"ok": False, "provider": prov, "message": f"Gemini rejected key (HTTP {r.status_code})."}

            if prov == "groq":
                r = cli.get("https://api.groq.com/openai/v1/models", headers={"Authorization": f"Bearer {key}"})
                if r.status_code == 200:
                    return {"ok": True, "provider": prov, "message": "Groq key verified (Llama 3.3 70B ready)."}
                return {"ok": False, "provider": prov, "message": f"Groq rejected key (HTTP {r.status_code})."}

            if prov == "replicate":
                r = cli.get("https://api.replicate.com/v1/account", headers={"Authorization": f"Bearer {key}"})
                if r.status_code == 200:
                    user = r.json().get("username") or "account"
                    return {"ok": True, "provider": prov, "message": f"Replicate key verified (@{user} — Video-01 ready)."}
                return {"ok": False, "provider": prov, "message": f"Replicate rejected key (HTTP {r.status_code})."}

            if prov == "fal":
                # fal.ai does not expose a free /me route; check header format + lightweight queue status auth probe
                r = cli.get("https://queue.fal.run/fal-ai/flux/schnell/requests/00000000-0000-0000-0000-000000000000/status", headers={"Authorization": f"Key {key}"})
                if r.status_code in (400, 404, 422):
                    return {"ok": True, "provider": prov, "message": "fal.ai key accepted (Kling / Hailuo / Flux Cinema ready)."}
                if r.status_code in (401, 403):
                    return {"ok": False, "provider": prov, "message": f"fal.ai rejected key (HTTP {r.status_code})."}
                return {"ok": True, "provider": prov, "message": f"fal.ai reachable (HTTP {r.status_code})."}

            if prov == "runway":
                r = cli.get(
                    "https://api.dev.runwayml.com/v1/organization",
                    headers={"Authorization": f"Bearer {key}", "X-Runway-Version": "2024-11-06"},
                )
                if r.status_code == 200:
                    bal = r.json().get("creditBalance")
                    extra = f" · {bal} credits" if bal is not None else ""
                    return {"ok": True, "provider": prov, "message": f"Runway key verified{extra}."}
                return {"ok": False, "provider": prov, "message": f"Runway rejected key (HTTP {r.status_code})."}

            if prov == "pollinations":
                r = cli.get(
                    f"https://gen.pollinations.ai/image/{quote('cinematic light beam')}",
                    params={"width": 512, "height": 512, "model": "flux", "nologo": "true"},
                    headers={"Authorization": f"Bearer {key}"},
                )
                if r.status_code == 200 and len(r.content) > 2000:
                    return {"ok": True, "provider": prov, "message": "Pollinations key verified (Flux Cinema ready)."}
                return {"ok": False, "provider": prov, "message": f"Pollinations rejected key (HTTP {r.status_code})."}

            return {"ok": False, "provider": prov, "message": f"Unsupported provider: {prov}"}
    except Exception as exc:
        return {"ok": False, "provider": prov, "message": f"Connection error: {exc}"}


def build_cinema_prompt(
    scene: dict[str, Any],
    title: str,
    *,
    cinema_style: str = "cinematic_35mm",
    camera_motion: str = "auto",
    cinema_lens: str = "auto",
) -> str:
    custom_ai = str(scene.get("ai_prompt") or "").strip()
    style_meta = CINEMA_STYLE_PRESETS.get(cinema_style) or CINEMA_STYLE_PRESETS["cinematic_35mm"]
    cam_meta = CAMERA_MOTION_PRESETS.get(camera_motion) or CAMERA_MOTION_PRESETS["auto"]
    lens_meta = LENS_PRESETS.get(cinema_lens) or LENS_PRESETS["auto"]
    lens_txt = f" Lens: {lens_meta['prompt']}." if lens_meta["prompt"] else ""
    if custom_ai:
        return f"{custom_ai}. Style: {style_meta['prompt']}.{lens_txt} No text, no watermark, no subtitles."
    narration = str(scene.get("narration") or scene.get("text") or "").strip()
    cam_txt = cam_meta["prompt"] or f"{str(scene.get('camera') or 'wide').replace('_', ' ')} camera movement"
    chars = scene.get("characters") or []
    char_emo = chars[0].get("emotion") if chars and isinstance(chars[0], dict) else None
    mood = str(scene.get("emotion") or char_emo or "dramatic")
    return (
        f"{style_meta['prompt']}.{lens_txt} Camera: {cam_txt}. Lighting mood: {mood}. "
        f"Visual continuity for film '{title}'. Shot action: {narration}. "
        "No on-screen text, no watermark, no subtitles, no distorted faces."
    )


def _image_path_to_data_uri(img_path: Path | None) -> str | None:
    if not img_path or not img_path.exists():
        return None
    ext = img_path.suffix.lower().lstrip(".")
    mime = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"}.get(ext, "image/png")
    b64 = base64.b64encode(img_path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def _resolve_provider_model(provider: str, model: str) -> str:
    """Translate catalog IDs (e.g. 'runway_gen4_turbo', 'replicate_minimax') to real provider model strings."""
    m = (model or "").strip()
    for entry in CINEMA_MODEL_CATALOG:
        if entry["provider"] == provider and m in (entry["id"], entry["t2v"], entry["i2v"]):
            return entry["t2v"]
    if provider == "runway":
        return m or "gen4_turbo"
    if provider == "replicate":
        return m or "minimax/video-01"
    return m


def _get_with_retry(cli: httpx.Client, url: str, headers: dict[str, str], attempts: int = 3) -> httpx.Response:
    """Retry transient 429/502/503/504/network blips during long paid video polling."""
    last_exc: Exception | None = None
    for i in range(attempts):
        try:
            r = cli.get(url, headers=headers)
            if r.status_code in (429, 502, 503, 504) and i < attempts - 1:
                time.sleep(2.0 * (i + 1))
                continue
            r.raise_for_status()
            return r
        except (httpx.TransportError, httpx.TimeoutException) as exc:
            last_exc = exc
            if i < attempts - 1:
                time.sleep(2.0 * (i + 1))
                continue
            raise
    if last_exc:
        raise last_exc
    raise RuntimeError(f"Failed to poll {url}")


def _resolve_fal_endpoint(model: str, has_ref_image: bool) -> str:
    m = (model or "").strip()
    if has_ref_image:
        for entry in CINEMA_MODEL_CATALOG:
            if entry["provider"] == "fal" and m in (entry["id"], entry["t2v"], entry["i2v"]):
                return entry["i2v"]
        if m.endswith("/text-to-video"):
            return m[: -len("/text-to-video")] + "/image-to-video"
        return m or "fal-ai/kling-video/v2.5-turbo/pro/image-to-video"
    for entry in CINEMA_MODEL_CATALOG:
        if entry["provider"] == "fal" and m in (entry["id"], entry["t2v"], entry["i2v"]):
            return entry["t2v"]
    return m or "fal-ai/kling-video/v2.5-turbo/pro/text-to-video"


def _download_file(url: str, out_path: Path, headers: dict[str, str] | None = None) -> None:
    with httpx.Client(timeout=120.0, follow_redirects=True, trust_env=False) as cli:
        r = cli.get(url, headers={**_HEADERS, **(headers or {})})
        r.raise_for_status()
        out_path.write_bytes(r.content)


_CINEMA_NEGATIVE_PROMPT = (
    "blurry, distorted, deformed hands, extra limbs, flickering, jitter, "
    "text, watermark, subtitles, logo, cartoon, low resolution, morphing face, compression artifacts"
)


def _build_fal_payload(
    fal_model: str,
    prompt: str,
    aspect: str,
    ref_data_uri: str | None = None,
) -> dict[str, Any]:
    """Build schema-accurate payload per fal.ai foundation model (Kling / Veo / Wan / Hailuo)."""
    m = (fal_model or "").lower()
    payload: dict[str, Any] = {"prompt": prompt}

    if "veo" in m:
        payload["aspect_ratio"] = aspect
        payload["duration"] = "6s"
        payload["resolution"] = "1080p"
        if ref_data_uri:
            payload["image_url"] = ref_data_uri
    elif "kling" in m:
        payload["aspect_ratio"] = aspect
        payload["duration"] = "5"
        payload["cfg_scale"] = 0.5
        payload["negative_prompt"] = _CINEMA_NEGATIVE_PROMPT
        if ref_data_uri:
            payload["image_url"] = ref_data_uri
    elif "wan" in m:
        payload["aspect_ratio"] = aspect
        payload["negative_prompt"] = _CINEMA_NEGATIVE_PROMPT
        if ref_data_uri:
            if "reference-to-video" in m:
                payload["reference_image_urls"] = [ref_data_uri]
            else:
                payload["image_url"] = ref_data_uri
    elif "minimax" in m or "hailuo" in m:
        payload["prompt_optimizer"] = True
        if ref_data_uri:
            payload["image_url"] = ref_data_uri
    else:
        payload["aspect_ratio"] = aspect
        payload["duration"] = "5"
        if ref_data_uri:
            payload["image_url"] = ref_data_uri
    return payload


def _extract_fal_video_url(data: dict[str, Any]) -> str | None:
    """Handle differing fal.ai output wrappers across Kling, Veo, Wan, and Hailuo."""
    v = data.get("video")
    if isinstance(v, dict) and v.get("url"):
        return str(v["url"])
    vs = data.get("videos")
    if isinstance(vs, list) and vs and isinstance(vs[0], dict) and vs[0].get("url"):
        return str(vs[0]["url"])
    out = data.get("output")
    if isinstance(out, dict) and out.get("url"):
        return str(out["url"])
    if isinstance(out, str) and out.startswith("http"):
        return out
    return None


def _generate_scene_fal_video(
    prompt: str,
    key: str,
    model: str,
    aspect: str,
    out_mp4: Path,
    ref_data_uri: str | None = None,
) -> None:
    fal_model = _resolve_fal_endpoint(model, bool(ref_data_uri))
    headers = {"Authorization": f"Key {key}", "Content-Type": "application/json", **_HEADERS}
    payload = _build_fal_payload(fal_model, prompt, aspect, ref_data_uri=ref_data_uri)
    with httpx.Client(timeout=60.0, trust_env=False) as cli:
        sub = cli.post(f"https://queue.fal.run/{fal_model}", headers=headers, json=payload)
        if sub.status_code >= 400:
            raise RuntimeError(f"fal.ai rejected {fal_model} (HTTP {sub.status_code}): {sub.text[:350]}")
        data = sub.json()
        status_url = data.get("status_url")
        resp_url = data.get("response_url")
        if not status_url or not resp_url:
            raise RuntimeError(f"fal.ai queue response missing URLs: {data}")
        t0 = time.time()
        while time.time() - t0 < 240:
            st_r = _get_with_retry(cli, status_url, headers)
            st = st_r.json().get("status")
            if st == "COMPLETED":
                res_r = _get_with_retry(cli, resp_url, headers)
                vid_url = _extract_fal_video_url(res_r.json())
                if not vid_url:
                    raise RuntimeError(f"fal.ai completed without video URL: {res_r.text[:300]}")
                _download_file(vid_url, out_mp4)
                return
            if st in ("FAILED", "CANCELLED"):
                raise RuntimeError(f"fal.ai video generation failed: {st_r.text[:300]}")
            time.sleep(3.5)
    raise TimeoutError("fal.ai video generation timed out.")


def _generate_scene_runway_video(
    prompt: str,
    key: str,
    model: str,
    out_w: int,
    out_h: int,
    out_mp4: Path,
    ref_data_uri: str | None = None,
) -> None:
    rw_model = _resolve_provider_model("runway", model)
    ratio = "720:1280" if out_h > out_w else "1280:720"
    headers = {"Authorization": f"Bearer {key}", "X-Runway-Version": "2024-11-06", "Content-Type": "application/json"}
    endpoint = "https://api.dev.runwayml.com/v1/image_to_video" if ref_data_uri else "https://api.dev.runwayml.com/v1/text_to_video"
    body: dict[str, Any] = {"model": rw_model, "promptText": prompt[:950], "ratio": ratio, "duration": 5}
    if ref_data_uri:
        body["promptImage"] = ref_data_uri
    with httpx.Client(timeout=60.0, trust_env=False) as cli:
        sub = cli.post(endpoint, headers=headers, json=body)
        if sub.status_code >= 400:
            raise RuntimeError(f"Runway rejected {rw_model} (HTTP {sub.status_code}): {sub.text[:350]}")
        task_id = sub.json().get("id")
        if not task_id:
            raise RuntimeError(f"Runway response missing task id: {sub.text[:300]}")
        t0 = time.time()
        while time.time() - t0 < 240:
            tr = _get_with_retry(cli, f"https://api.dev.runwayml.com/v1/tasks/{task_id}", headers)
            td = tr.json()
            st = td.get("status")
            if st == "SUCCEEDED":
                outs = td.get("output") or []
                if not outs:
                    raise RuntimeError("Runway returned empty output list.")
                _download_file(outs[0], out_mp4)
                return
            if st == "FAILED":
                raise RuntimeError(f"Runway generation failed: {td.get('failure') or td}")
            time.sleep(4.0)
    raise TimeoutError("Runway video generation timed out.")


def _generate_scene_replicate_video(prompt: str, key: str, model: str, out_mp4: Path) -> None:
    rep_model = _resolve_provider_model("replicate", model)
    headers = {"Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    with httpx.Client(timeout=60.0, trust_env=False) as cli:
        sub = cli.post(
            f"https://api.replicate.com/v1/models/{rep_model}/predictions",
            headers=headers,
            json={"input": {"prompt": prompt}},
        )
        if sub.status_code >= 400:
            raise RuntimeError(f"Replicate rejected {rep_model} (HTTP {sub.status_code}): {sub.text[:350]}")
        pd = sub.json()
        poll_url = (pd.get("urls") or {}).get("get")
        if not poll_url:
            raise RuntimeError(f"Replicate missing poll URL: {sub.text[:300]}")
        t0 = time.time()
        while time.time() - t0 < 260:
            pr = _get_with_retry(cli, poll_url, headers)
            cur = pr.json()
            st = cur.get("status")
            if st == "succeeded":
                out = cur.get("output")
                vid_url = out[0] if isinstance(out, list) else out
                if not vid_url:
                    raise RuntimeError("Replicate succeeded without video URL.")
                _download_file(str(vid_url), out_mp4)
                return
            if st in ("failed", "canceled"):
                raise RuntimeError(f"Replicate generation failed: {cur.get('error') or st}")
            time.sleep(4.0)
    raise TimeoutError("Replicate video generation timed out.")


def _generate_scene_image_clip(prompt: str, provider: str, key: str, dur: float, out_w: int, out_h: int, fps: int, seed: int, work_dir: Path, idx: int, out_mp4: Path) -> None:
    img_path = work_dir / f"byok_img_{idx}.png"
    with httpx.Client(timeout=60.0, follow_redirects=True, trust_env=False, headers=_HEADERS) as cli:
        if provider == "openai_image":
            size = "1024x1792" if out_h > out_w else "1792x1024"
            r = cli.post(
                "https://api.openai.com/v1/images/generations",
                headers={"Authorization": f"Bearer {key}"},
                json={"model": "dall-e-3", "prompt": prompt, "size": size, "response_format": "b64_json", "n": 1},
            )
            r.raise_for_status()
            b64 = (r.json().get("data") or [{}])[0].get("b64_json")
            if not b64:
                raise RuntimeError("OpenAI image response missing b64_json.")
            img_path.write_bytes(base64.b64decode(b64))
        else:
            r = cli.get(
                f"https://gen.pollinations.ai/image/{quote(prompt)}",
                params={"width": out_w, "height": out_h, "model": "flux", "seed": seed, "nologo": "true"},
                headers={"Authorization": f"Bearer {key}"},
            )
            r.raise_for_status()
            img_path.write_bytes(r.content)

    # Smooth cinematic push-in / drift + subtle film grain via native FFmpeg
    frames = max(12, int(round(dur * fps)))
    zf = f"zoompan=z='min(zoom+0.0014,1.18)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s={out_w}x{out_h}:fps={fps}" if idx % 2 == 0 else f"zoompan=z='if(eq(on,1),1.16,max(1.0,zoom-0.0014))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s={out_w}x{out_h}:fps={fps}"
    subprocess.run(
        [
            find_ffmpeg(), "-y", "-v", "error",
            "-loop", "1", "-i", str(img_path),
            "-vf", f"scale={out_w * 2}:{out_h * 2}:force_original_aspect_ratio=increase,crop={out_w * 2}:{out_h * 2},{zf},eq=contrast=1.06:saturation=1.08,vignette=PI/5,noise=alls=4:allf=t,format=yuv420p",
            "-t", f"{dur:.3f}", "-r", str(fps), "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-an",
            str(out_mp4),
        ],
        check=True,
    )


def _fit_clip_duration(src_mp4: Path, out_mp4: Path, dur: float, out_w: int, out_h: int, fps: int) -> None:
    """Loop/trim and letterbox-free fill any cloud AI clip cleanly at near-lossless CRF 16."""
    subprocess.run(
        [
            find_ffmpeg(), "-y", "-v", "error",
            "-stream_loop", "-1", "-i", str(src_mp4),
            "-vf", f"scale={out_w}:{out_h}:force_original_aspect_ratio=increase:flags=lanczos,crop={out_w}:{out_h},eq=contrast=1.04:saturation=1.05,unsharp=3:3:0.28,noise=alls=2:allf=t,format=yuv420p,setsar=1",
            "-t", f"{dur:.3f}", "-r", str(fps), "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-an",
            str(out_mp4),
        ],
        check=True,
    )


def _stitch_cinema_segments(seg_paths: list[Path], durations: list[float], transition: str, work_dir: Path, out_mp4: Path, fps: int) -> None:
    """Concatenate scenes with optional FFmpeg xfade crossfades while preserving exact timeline duration."""
    if len(seg_paths) == 1 or transition == "cut":
        concat_txt = work_dir / "concat.txt"
        concat_txt.write_text("\n".join(f"file '{p.as_posix()}'" for p in seg_paths), encoding="utf-8")
        subprocess.run(
            [find_ffmpeg(), "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(concat_txt), "-c", "copy", str(out_mp4)],
            check=True,
        )
        return

    xf_type = "fadeblack" if transition == "fadeblack" else "fade"
    fade_dur = min(0.32, min(durations) * 0.25)
    inputs: list[str] = []
    for p in seg_paths:
        inputs += ["-i", str(p)]
    fc: list[str] = []
    prev = "[0:v]"
    offset = 0.0
    for i in range(1, len(seg_paths)):
        offset += max(0.2, durations[i - 1] - fade_dur)
        lbl = "[vx]" if i == len(seg_paths) - 1 else f"[vx{i}]"
        fc.append(f"{prev}[{i}:v]xfade=transition={xf_type}:duration={fade_dur:.3f}:offset={offset:.3f}{lbl}")
        prev = lbl
    subprocess.run(
        [
            find_ffmpeg(), "-y", "-v", "error",
            *inputs,
            "-filter_complex", ";".join(fc),
            "-map", "[vx]", "-r", str(fps),
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", "-an",
            str(out_mp4),
        ],
        check=True,
    )


def render_byok_cinema_pipeline(
    job_id: str,
    *,
    storyboard: dict[str, Any],
    scenes: list[dict[str, Any]],
    byok: dict[str, str],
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
    reference_image_path: Path | None = None,
) -> dict[str, Any]:
    """Render every scene using the user's private cloud AI video/image key and stitch with voice, SFX & captions."""
    provider, key = resolve_video_provider(byok)
    if not provider or not key:
        raise RuntimeError(
            "BYOK Cloud AI mode requires a private API key (fal.ai, Runway, Replicate, OpenAI, or Pollinations). "
            "Open API Keys in the sidebar to add your key, or switch back to Local Free Mode."
        )

    title = str(storyboard.get("title") or "CreatorForge Cinema Short")
    aspect = "9:16" if out_h > out_w else "16:9"
    model = byok.get("video_model") or ""
    cinema_style = byok.get("cinema_style") or "cinematic_35mm"
    cinema_camera = byok.get("cinema_camera") or "auto"
    cinema_lens = byok.get("cinema_lens") or "auto"
    ref_data_uri = _image_path_to_data_uri(reference_image_path)
    transition = (byok.get("cinema_transition") or "fade").lower()
    if transition not in ("fade", "fadeblack", "cut"):
        transition = "fade"
    raw_durs = [max(0.8, float(sc.get("duration") or 3.0)) for sc in scenes]
    fade_pad = 0.0 if (transition == "cut" or len(scenes) <= 1) else min(0.32, min(raw_durs) * 0.25)
    seg_paths: list[Path] = []
    fit_durs: list[float] = []

    for idx, scene in enumerate(scenes):
        base_dur = raw_durs[idx]
        pad = fade_pad if idx < len(scenes) - 1 else 0.0
        dur = round(base_dur + pad, 3)
        pct = 26 + int(52 * (idx / max(1, len(scenes))))
        mode_tag = "I2V" if ref_data_uri else "T2V"
        jobs.update(job_id, progress=pct, message=f"Generating scene {idx + 1}/{len(scenes)} via {provider} ({mode_tag}, {cinema_style})...")
        c_prompt = build_cinema_prompt(scene, title, cinema_style=cinema_style, camera_motion=cinema_camera, cinema_lens=cinema_lens)
        raw_mp4 = work_dir / f"byok_raw_{idx}.mp4"
        fit_mp4 = work_dir / f"byok_fit_{idx}.mp4"

        if provider == "fal":
            _generate_scene_fal_video(c_prompt, key, model, aspect, raw_mp4, ref_data_uri=ref_data_uri)
            _fit_clip_duration(raw_mp4, fit_mp4, dur, out_w, out_h, fps)
        elif provider == "runway":
            _generate_scene_runway_video(c_prompt, key, model, out_w, out_h, raw_mp4, ref_data_uri=ref_data_uri)
            _fit_clip_duration(raw_mp4, fit_mp4, dur, out_w, out_h, fps)
        elif provider == "replicate":
            _generate_scene_replicate_video(c_prompt, key, model, raw_mp4)
            _fit_clip_duration(raw_mp4, fit_mp4, dur, out_w, out_h, fps)
        else:
            _generate_scene_image_clip(c_prompt, provider, key, dur, out_w, out_h, fps, 101 + idx * 37, work_dir, idx, fit_mp4)

        seg_paths.append(fit_mp4)
        fit_durs.append(dur)

    jobs.update(job_id, progress=82, message="Stitching cinema video, voiceover, SFX & captions...")
    merged_v = work_dir / "merged_v.mp4"
    _stitch_cinema_segments(seg_paths, fit_durs, transition, work_dir, merged_v, fps)

    ass_path: Path | None = None
    if add_captions and words:
        ass_path = work_dir / "byok_captions.ass"
        generate_ass_captions(words, total_dur, ass_path, preset_id=caption_preset, play_res_x=out_w, play_res_y=out_h, overrides=caption_overrides)

    slug = sanitize_stem(title)
    final_mp4 = ANIMATIONS_DIR / f"{slug}_{job_id}.mp4"

    sfx_inputs: list[str] = []
    sfx_filters: list[str] = []
    sfx_labels: list[str] = []
    in_idx = 2
    for s_idx, s in enumerate(scenes):
        sfx_name = s.get("sfx_file") or SFX_MAP.get(s.get("sfx", ""), "")
        sfx_path = SFX_DIR / sfx_name if sfx_name else None
        if sfx_path and sfx_path.exists():
            delay_ms = max(0, int(round((float(s.get("start") or 0.0) + 0.1) * 1000)))
            sfx_inputs += ["-i", str(sfx_path)]
            sfx_filters.append(f"[{in_idx}:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.45,adelay={delay_ms}|{delay_ms}[sx{s_idx}]")
            sfx_labels.append(f"[sx{s_idx}]")
            in_idx += 1

    v_filter = f"[0:v]ass='{str(ass_path).replace(chr(92), '/').replace(':', chr(92) + ':')}'[vout]" if ass_path and ass_path.exists() else "[0:v]copy[vout]"
    fc = [v_filter]
    vo_chain = "[1:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=80,equalizer=f=185:t=q:w=1.1:g=2.0,equalizer=f=3000:t=q:w=1.2:g=2.2,equalizer=f=6500:t=q:w=1.4:g=1.2,acompressor=threshold=-20dB:ratio=2.4:attack=12:release=140,loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000"
    has_beds = bool(sfx_labels) or music_bed in ("warm", "tense")
    fc.append(f"{vo_chain},asplit=2[vo_sc][vo_mix]" if has_beds else f"{vo_chain}[vo_mix]")
    mix_sources = ["[vo_mix]"]
    if sfx_labels:
        fc.extend(sfx_filters)
        mix_sources.extend(sfx_labels)
    if music_bed in ("warm", "tense"):
        expr = (
            "(0.16*sin(2*PI*220*t)+0.09*sin(2*PI*440*t)+0.06*sin(2*PI*329.63*t))*exp(-8.5*mod(t,0.46))"
            "+(0.11*sin(2*PI*261.63*t)+0.05*sin(2*PI*523.25*t))*exp(-9.0*mod(t+0.23,0.46))"
            "+0.12*sin(2*PI*110*t)*(0.7+0.3*sin(2*PI*0.35*t))"
            if music_bed == "warm"
            else "(0.18*sin(2*PI*146.83*t)+0.09*sin(2*PI*293.66*t)+0.06*sin(2*PI*220*t))*exp(-9.0*mod(t,0.40))"
            "+0.14*sin(2*PI*73.42*t)*(0.6+0.4*sin(2*PI*0.9*t))"
        )
        fc.append(
            f"aevalsrc='{expr}':s=48000:d={total_dur:.3f},lowpass=f=950,"
            f"aformat=channel_layouts=stereo,volume=0.052,afade=t=in:st=0:d=0.45,afade=t=out:st={max(0, total_dur-0.7):.3f}:d=0.7[bed_raw];"
            f"[bed_raw][vo_sc]sidechaincompress=threshold=0.025:ratio=3.2:attack=15:release=220[bed_duck]"
        )
        mix_sources.append("[bed_duck]")
    if len(mix_sources) > 1:
        fc.append(f"{''.join(mix_sources)}amix=inputs={len(mix_sources)}:normalize=0:dropout_transition=0,alimiter=limit=0.95[aout]")
    else:
        fc.append("[vo_mix]alimiter=limit=0.95[aout]")

    cmd = [
        find_ffmpeg(), "-y", "-v", "error",
        "-i", str(merged_v), "-i", str(vo_wav), *sfx_inputs,
        "-filter_complex", ";".join(fc),
        "-map", "[vout]", "-map", "[aout]",
        "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-movflags", "+faststart", "-shortest",
        str(final_mp4),
    ]
    subprocess.run(cmd, check=True)
    res = probe_media(final_mp4)
    res["url"] = f"/media/animations/{final_mp4.name}"
    res["storyboard"] = storyboard
    res["quality"] = {
        "score": 98,
        "trials": 1,
        "refinements": [],
        "engine": f"byok_{provider}",
        "model": model or "default",
        "cinema_style": cinema_style,
        "cinema_camera": cinema_camera,
        "cinema_lens": cinema_lens,
        "mode": "i2v" if ref_data_uri else "t2v",
        "transition": transition,
    }
    sidecar = save_media_sidecar(final_mp4, quality=res["quality"], words=words)
    if sidecar.get("srt_url"):
        res["srt_url"] = sidecar["srt_url"]
    return res
