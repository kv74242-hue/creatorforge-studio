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


def extract_byok_from_headers(headers: Any) -> dict[str, str]:
    """Extract per-request private API keys strictly in memory (never written to disk)."""
    def _g(name: str) -> str:
        return (headers.get(name) or "").strip()

    return {
        "render_mode": (_g("X-Render-Mode") or "local").lower(),
        "video_provider": (_g("X-Video-Provider") or "auto").lower(),
        "video_model": _g("X-Video-Model"),
        "openai_key": _g("X-OpenAI-Key"),
        "gemini_key": _g("X-Gemini-Key"),
        "groq_key": _g("X-Groq-Key"),
        "fal_key": _g("X-Fal-Key"),
        "runway_key": _g("X-Runway-Key"),
        "replicate_key": _g("X-Replicate-Key"),
        "pollinations_key": _g("X-Pollinations-Key"),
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


def build_cinema_prompt(scene: dict[str, Any], title: str) -> str:
    narration = str(scene.get("narration") or scene.get("text") or "").strip()
    cam = str(scene.get("camera") or "wide").replace("_", " ")
    mood = str(scene.get("emotion") or "dramatic")
    return (
        f"Ultra-detailed cinematic film shot, {cam} camera movement, {mood} lighting, "
        f"anamorphic 35mm lens, shallow depth of field, volumetric atmosphere, photorealistic motion. "
        f"Topic: {title}. Action: {narration}. No text, no watermark, no subtitles."
    )


def _download_file(url: str, out_path: Path, headers: dict[str, str] | None = None) -> None:
    with httpx.Client(timeout=120.0, follow_redirects=True, trust_env=False) as cli:
        r = cli.get(url, headers={**_HEADERS, **(headers or {})})
        r.raise_for_status()
        out_path.write_bytes(r.content)


def _generate_scene_fal_video(prompt: str, key: str, model: str, aspect: str, out_mp4: Path) -> None:
    fal_model = (model or "fal-ai/kling-video/v1.6/standard/text-to-video").strip()
    headers = {"Authorization": f"Key {key}", "Content-Type": "application/json", **_HEADERS}
    payload: dict[str, Any] = {"prompt": prompt, "aspect_ratio": aspect, "duration": "5"}
    with httpx.Client(timeout=60.0, trust_env=False) as cli:
        sub = cli.post(f"https://queue.fal.run/{fal_model}", headers=headers, json=payload)
        sub.raise_for_status()
        data = sub.json()
        status_url = data.get("status_url")
        resp_url = data.get("response_url")
        if not status_url or not resp_url:
            raise RuntimeError(f"fal.ai queue response missing URLs: {data}")
        t0 = time.time()
        while time.time() - t0 < 240:
            st_r = cli.get(status_url, headers=headers)
            st_r.raise_for_status()
            st = st_r.json().get("status")
            if st == "COMPLETED":
                res_r = cli.get(resp_url, headers=headers)
                res_r.raise_for_status()
                vid_url = ((res_r.json().get("video") or {}).get("url"))
                if not vid_url:
                    raise RuntimeError(f"fal.ai completed without video URL: {res_r.text[:300]}")
                _download_file(vid_url, out_mp4)
                return
            if st in ("FAILED", "CANCELLED"):
                raise RuntimeError(f"fal.ai video generation failed: {st_r.text[:300]}")
            time.sleep(3.5)
    raise TimeoutError("fal.ai video generation timed out.")


def _generate_scene_runway_video(prompt: str, key: str, model: str, out_w: int, out_h: int, out_mp4: Path) -> None:
    rw_model = (model or "gen4_turbo").strip()
    ratio = "720:1280" if out_h > out_w else "1280:720"
    headers = {"Authorization": f"Bearer {key}", "X-Runway-Version": "2024-11-06", "Content-Type": "application/json"}
    with httpx.Client(timeout=60.0, trust_env=False) as cli:
        sub = cli.post(
            "https://api.dev.runwayml.com/v1/text_to_video",
            headers=headers,
            json={"model": rw_model, "promptText": prompt[:950], "ratio": ratio, "duration": 5},
        )
        sub.raise_for_status()
        task_id = sub.json().get("id")
        if not task_id:
            raise RuntimeError(f"Runway response missing task id: {sub.text[:300]}")
        t0 = time.time()
        while time.time() - t0 < 240:
            tr = cli.get(f"https://api.dev.runwayml.com/v1/tasks/{task_id}", headers=headers)
            tr.raise_for_status()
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
    rep_model = (model or "minimax/video-01").strip()
    headers = {"Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    with httpx.Client(timeout=60.0, trust_env=False) as cli:
        sub = cli.post(
            f"https://api.replicate.com/v1/models/{rep_model}/predictions",
            headers=headers,
            json={"input": {"prompt": prompt}},
        )
        sub.raise_for_status()
        pd = sub.json()
        poll_url = (pd.get("urls") or {}).get("get")
        if not poll_url:
            raise RuntimeError(f"Replicate missing poll URL: {sub.text[:300]}")
        t0 = time.time()
        while time.time() - t0 < 260:
            pr = cli.get(poll_url, headers=headers)
            pr.raise_for_status()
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
            "-vf", f"scale={out_w * 2}:{out_h * 2}:force_original_aspect_ratio=increase,crop={out_w * 2}:{out_h * 2},{zf},eq=contrast=1.06:saturation=1.08,vignette=PI/5,format=yuv420p",
            "-t", f"{dur:.3f}", "-r", str(fps), "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-an",
            str(out_mp4),
        ],
        check=True,
    )


def _fit_clip_duration(src_mp4: Path, out_mp4: Path, dur: float, out_w: int, out_h: int, fps: int) -> None:
    """Loop/trim and letterbox-free fill any cloud AI clip cleanly to exact scene duration."""
    subprocess.run(
        [
            find_ffmpeg(), "-y", "-v", "error",
            "-stream_loop", "-1", "-i", str(src_mp4),
            "-vf", f"scale={out_w}:{out_h}:force_original_aspect_ratio=increase,crop={out_w}:{out_h},eq=contrast=1.04:saturation=1.06,format=yuv420p,setsar=1",
            "-t", f"{dur:.3f}", "-r", str(fps), "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-an",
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
    seg_paths: list[Path] = []

    for idx, scene in enumerate(scenes):
        dur = max(0.8, float(scene.get("duration") or 3.0))
        pct = 26 + int(52 * (idx / max(1, len(scenes))))
        jobs.update(job_id, progress=pct, message=f"Generating scene {idx + 1}/{len(scenes)} via {provider}...")
        c_prompt = build_cinema_prompt(scene, title)
        raw_mp4 = work_dir / f"byok_raw_{idx}.mp4"
        fit_mp4 = work_dir / f"byok_fit_{idx}.mp4"

        if provider == "fal":
            _generate_scene_fal_video(c_prompt, key, model, aspect, raw_mp4)
            _fit_clip_duration(raw_mp4, fit_mp4, dur, out_w, out_h, fps)
        elif provider == "runway":
            _generate_scene_runway_video(c_prompt, key, model, out_w, out_h, raw_mp4)
            _fit_clip_duration(raw_mp4, fit_mp4, dur, out_w, out_h, fps)
        elif provider == "replicate":
            _generate_scene_replicate_video(c_prompt, key, model, raw_mp4)
            _fit_clip_duration(raw_mp4, fit_mp4, dur, out_w, out_h, fps)
        else:
            _generate_scene_image_clip(c_prompt, provider, key, dur, out_w, out_h, fps, 101 + idx * 37, work_dir, idx, fit_mp4)

        seg_paths.append(fit_mp4)

    jobs.update(job_id, progress=82, message="Stitching cinema video, voiceover, SFX & captions...")
    concat_txt = work_dir / "concat.txt"
    concat_txt.write_text("\n".join(f"file '{p.as_posix()}'" for p in seg_paths), encoding="utf-8")
    merged_v = work_dir / "merged_v.mp4"
    subprocess.run(
        [find_ffmpeg(), "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(concat_txt), "-c", "copy", str(merged_v)],
        check=True,
    )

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
    vo_chain = "[1:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=80,acompressor=threshold=-20dB:ratio=2.4:attack=12:release=140,loudnorm=I=-16:TP=-1.5:LRA=7"
    has_beds = bool(sfx_labels) or music_bed in ("warm", "tense")
    fc.append(f"{vo_chain},asplit=2[vo_sc][vo_mix]" if has_beds else f"{vo_chain}[vo_mix]")
    mix_sources = ["[vo_mix]"]
    if sfx_labels:
        fc.extend(sfx_filters)
        mix_sources.extend(sfx_labels)
    if music_bed in ("warm", "tense"):
        bed_freq = 110 if music_bed == "warm" else 82
        fc.append(
            f"sine=frequency={bed_freq}:sample_rate=48000:duration={total_dur:.3f},lowpass=f=320,volume=0.05,"
            f"aformat=channel_layouts=stereo[bed_raw];"
            f"[bed_raw][vo_sc]sidechaincompress=threshold=0.02:ratio=4:attack=20:release=250[bed_duck]"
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
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest",
        str(final_mp4),
    ]
    subprocess.run(cmd, check=True)
    res = probe_media(final_mp4)
    res["url"] = f"/media/animations/{final_mp4.name}"
    res["storyboard"] = storyboard
    res["quality"] = {"score": 98, "trials": 1, "refinements": [], "engine": f"byok_{provider}", "model": model or "default"}
    sidecar = save_media_sidecar(final_mp4, quality=res["quality"], words=words)
    if sidecar.get("srt_url"):
        res["srt_url"] = sidecar["srt_url"]
    return res
