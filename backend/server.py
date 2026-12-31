import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid
from pathlib import Path
from typing import Any

import httpx
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .anim_renderer import render_animation_job
from .byok_engine import CAMERA_MOTION_PRESETS, CINEMA_MODEL_CATALOG, CINEMA_STYLE_PRESETS, LENS_PRESETS, extract_byok_from_headers, test_provider_key
from .config import (
    ANIMATIONS_DIR,
    CAPTIONED_DIR,
    CLIPS_DIR,
    DATA_DIR,
    STATIC_DIR,
    TEMP_DIR,
    UPLOADS_DIR,
    find_browser_executable,
    find_ffmpeg,
)
from .jobs import jobs
from .media_tools import (
    CAPTION_PRESETS,
    download_video_job,
    ensure_browser_mp4,
    find_best_clips,
    probe_media,
    remove_silences_jumpcut_job,
    render_clip_job,
    sanitize_stem,
    sync_video_voiceover_job,
    transcribe_media,
)
from .social_upload import (
    connect_instagram,
    connect_youtube_oauth_job,
    disconnect_instagram,
    disconnect_youtube,
    get_accounts_status,
    save_youtube_secrets,
    save_youtube_token,
    upload_instagram_job,
    upload_youtube_job,
)
from .story_compiler import SFX_MAP, compile_storyboard, generate_social_metadata
from .tts_tools import FREE_VOICES

app = FastAPI(title="CreatorForge Studio", version="2.2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


_PRUNE_LOCK = threading.Lock()
_LAST_PRUNE_TS = 0.0


def _prune_stale_files(*, force: bool = False) -> None:
    global _LAST_PRUNE_TS
    now = time.time()
    with _PRUNE_LOCK:
        if not force and (now - _LAST_PRUNE_TS) < 1800:
            return
        _LAST_PRUNE_TS = now
    if os.environ.get("CREATORFORGE_KEEP_TEMP") != "1":
        cutoff = now - 6 * 3600
        for item in TEMP_DIR.iterdir():
            try:
                if item.stat().st_mtime < cutoff:
                    if item.is_dir():
                        shutil.rmtree(item, ignore_errors=True)
                    else:
                        item.unlink(missing_ok=True)
            except OSError:
                pass
    ret_hours = int(os.environ.get("CREATORFORGE_RETENTION_HOURS", "0") or "0")
    if ret_hours > 0:
        media_cutoff = now - ret_hours * 3600
        for d in (UPLOADS_DIR, CLIPS_DIR, ANIMATIONS_DIR, CAPTIONED_DIR):
            for f in d.iterdir():
                try:
                    if f.is_file() and f.suffix.lower() not in (".json", ".srt") and f.stat().st_mtime < media_cutoff:
                        f.unlink(missing_ok=True)
                        f.with_suffix(".meta.json").unlink(missing_ok=True)
                        f.with_suffix(".srt").unlink(missing_ok=True)
                except OSError:
                    pass


@app.on_event("startup")
def _cleanup_stale_temp() -> None:
    _prune_stale_files(force=True)


@app.middleware("http")
async def _saas_access_guard(request: Request, call_next: Any) -> Any:
    req_key = os.environ.get("CREATORFORGE_ACCESS_KEY", "").strip()
    path = request.url.path
    if req_key and path.startswith("/api/") and path != "/api/health":
        supplied = request.headers.get("X-API-Key") or request.query_params.get("key") or ""
        if supplied != req_key:
            return JSONResponse({"detail": "Valid access key required."}, status_code=401)
    return await call_next(request)

FOLDER_MAP = {
    "uploads": UPLOADS_DIR,
    "clips": CLIPS_DIR,
    "animations": ANIMATIONS_DIR,
    "captioned": CAPTIONED_DIR,
    "temp": TEMP_DIR,
}

SERVER_PORT = int(os.environ.get("PORT") or os.environ.get("CREATORFORGE_PORT", "8765"))


def _resolve_media(folder: str, filename: str) -> Path:
    base = FOLDER_MAP.get(folder)
    if not base:
        raise HTTPException(status_code=404, detail="Unknown media folder")
    target = (base / filename).resolve()
    if not str(target).startswith(str(base.resolve())) or not target.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return target


def _resolve_media_url(media_url: str) -> Path:
    clean = media_url.split("?")[0].strip()
    if clean.startswith("/media/"):
        parts = clean[len("/media/"):].split("/", 1)
        if len(parts) == 2:
            return _resolve_media(parts[0], parts[1])
    raise HTTPException(status_code=404, detail=f"Media not found: {media_url}")


# ---- Request Models ----
class DownloadReq(BaseModel):
    url: str


class AnalyzeReq(BaseModel):
    media_url: str


class ClipRenderReq(BaseModel):
    media_url: str
    start: float
    end: float
    aspect: str = "9:16_auto"
    add_captions: bool = True
    caption_preset: str = "hormozi"
    caption_overrides: dict[str, Any] | None = None
    custom_words: list[dict[str, Any]] | None = None
    title: str = "clip"
    auto_optimize: bool = True
    speed: float = 1.0
    hook_zoom: bool = False
    enhance_audio: bool = True


class CaptionRenderReq(BaseModel):
    media_url: str
    voiceover_url: str | None = None
    caption_preset: str = "hormozi"
    caption_overrides: dict[str, Any] | None = None
    custom_words: list[dict[str, Any]] | None = None
    title: str = "captioned"
    sync_offset: float = 0.0
    enhance_audio: bool = True


class StoryboardReq(BaseModel):
    prompt: str = ""
    script: str = ""
    style: str = "rick_2d"
    aspect: str = "9:16"
    target_seconds: int = 35
    script_engine: str = "ai_free"
    use_ollama: bool = False
    use_opencode: bool = False


class SocialMetaReq(BaseModel):
    title_hint: str = ""
    transcript: str = ""
    media_url: str | None = None


class VoiceSampleReq(BaseModel):
    voice: str = "en-US-AndrewNeural"
    text: str = "This is how your story voiceover will sound in CreatorForge Studio."


class TestKeyReq(BaseModel):
    provider: str
    api_key: str


class AnimRenderReq(BaseModel):
    storyboard: dict[str, Any]
    voice: str = "en-US-AndrewNeural"
    voice_rate: int | str = 4
    custom_audio_url: str | None = None
    reference_image_url: str | None = None
    add_captions: bool = True
    caption_preset: str = "hormozi"
    caption_overrides: dict[str, Any] | None = None
    music_bed: str = "warm"
    auto_optimize: bool = True


class YTSecretsReq(BaseModel):
    secrets_json: str


class YTTokenReq(BaseModel):
    token_json: str


class IGConnectReq(BaseModel):
    ig_user_id: str
    access_token: str


class PublishYTReq(BaseModel):
    media_url: str
    title: str
    description: str = ""
    tags: list[str] = []
    privacy: str = "private"
    is_short: bool = True


class PublishIGReq(BaseModel):
    media_url: str
    caption: str = ""


# ---- Endpoints ----
@app.get("/api/health")
def api_health() -> dict[str, Any]:
    ollama_ok = False
    try:
        r = httpx.get("http://127.0.0.1:11434/api/tags", timeout=0.5, trust_env=False)
        ollama_ok = r.status_code == 200
    except Exception:
        pass
    counts = jobs.active_counts()
    return {
        "ok": True,
        "ffmpeg": bool(shutil.which("ffmpeg") or find_ffmpeg()),
        "browser": find_browser_executable(),
        "ollama": ollama_ok,
        "opencode": bool(shutil.which("opencode")),
        "active_jobs": counts["running"],
        "queued_jobs": counts["queued"],
        "max_workers": jobs.max_workers,
        "auth_enabled": bool(os.environ.get("CREATORFORGE_ACCESS_KEY", "").strip()),
        "version": "2.3.0",
        "engine": "motion_v4",
        "music_beds": ["none", "tense", "warm", "cyber"],
        "mode": "hybrid_local_byok",
        "byok_providers": ["fal", "runway", "replicate", "openai", "gemini", "groq", "pollinations"],
        "cinema_models": CINEMA_MODEL_CATALOG,
        "cinema_lenses": LENS_PRESETS,
        "cinema_styles": CINEMA_STYLE_PRESETS,
        "cinema_cameras": CAMERA_MOTION_PRESETS,
        "presets": CAPTION_PRESETS,
    }


@app.post("/api/settings/test-key")
def api_test_key(req: TestKeyReq) -> dict[str, Any]:
    return test_provider_key(req.provider, req.api_key)


@app.get("/api/demo/video")
def api_demo_video() -> FileResponse:
    candidates = [
        STATIC_DIR / "demo.mp4",
        *sorted(ANIMATIONS_DIR.glob("What_if_USA_didnt_exist*.mp4"), key=lambda p: p.stat().st_mtime, reverse=True),
        *sorted(ANIMATIONS_DIR.glob("*.mp4"), key=lambda p: p.stat().st_mtime, reverse=True),
        Path(r"C:\Users\ketan\Downloads\What_If_USA_Didnt_Exist_Stickman.mp4"),
    ]
    for c in candidates:
        if c.exists() and c.stat().st_size > 100000:
            return FileResponse(c, media_type="video/mp4")
    raise HTTPException(status_code=404, detail="No demo video available yet.")


@app.get("/api/jobs")
def api_jobs() -> list[dict[str, Any]]:
    return jobs.list_recent()


@app.get("/api/jobs/{job_id}")
def api_job(job_id: str) -> dict[str, Any]:
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


def _extract_workspace(request: Request | None) -> str:
    if request is None:
        return "default"
    raw = (request.headers.get("X-Workspace") or request.query_params.get("ws") or "").strip()
    clean = re.sub(r"[^a-zA-Z0-9_-]", "", raw)[:32]
    return clean or "default"


def _saas_isolated() -> bool:
    return os.environ.get("CREATORFORGE_SAAS_ISOLATE", "0") == "1"


def _tag_workspace_sidecar(media_path: Path, ws: str) -> None:
    if not media_path or not media_path.exists():
        return
    meta_file = media_path.with_suffix(".meta.json")
    try:
        side = json.loads(meta_file.read_text(encoding="utf-8")) if meta_file.exists() else {}
    except Exception:
        side = {}
    side["ws"] = ws
    meta_file.write_text(json.dumps(side, indent=2), encoding="utf-8")


def _run_with_workspace(job_id: str, ws: str, fn: Any, *args: Any, **kwargs: Any) -> Any:
    def _wrapped(jid: str) -> Any:
        res = fn(jid, *args, **kwargs)
        if isinstance(res, dict) and res.get("path"):
            _tag_workspace_sidecar(Path(res["path"]), ws)
        return res

    jobs.run_async(job_id, _wrapped)


@app.get("/api/library")
def api_library(request: Request) -> list[dict[str, Any]]:
    req_ws = _extract_workspace(request)
    isolate = _saas_isolated()
    items: list[dict[str, Any]] = []
    for folder_name in ("clips", "animations", "captioned", "uploads"):
        d = FOLDER_MAP[folder_name]
        for f in sorted(d.glob("*"), key=lambda x: x.stat().st_mtime, reverse=True):
            if f.suffix.lower() not in (".mp4", ".mov", ".webm", ".mkv"):
                continue
            try:
                meta_file = f.with_suffix(".meta.json")
                side: dict[str, Any] = {}
                if meta_file.exists():
                    try:
                        side = json.loads(meta_file.read_text(encoding="utf-8"))
                    except Exception:
                        side = {}
                if isolate and side.get("ws", "default") != req_ws:
                    continue
                m = probe_media(f)
                m["folder"] = folder_name
                m["url"] = f"/media/{folder_name}/{f.name}"
                m["modified_at"] = f.stat().st_mtime
                if side.get("quality"):
                    m["quality"] = side["quality"]
                if side.get("srt_url"):
                    m["srt_url"] = side["srt_url"]
                items.append(m)
            except Exception:
                continue
    items.sort(key=lambda x: x["modified_at"], reverse=True)
    return items


@app.post("/api/library/open-folder")
def api_open_folder() -> dict[str, Any]:
    if sys.platform == "win32" and os.environ.get("CREATORFORGE_HOST", "127.0.0.1") != "0.0.0.0":
        subprocess.Popen(["explorer.exe", str(DATA_DIR)])
        return {"path": str(DATA_DIR), "headless": False}
    return {"path": str(DATA_DIR), "headless": True}


@app.delete("/api/library/{folder}/{filename}")
def api_delete_media(folder: str, filename: str, request: Request) -> dict[str, bool]:
    target = _resolve_media(folder, filename)
    meta_file = target.with_suffix(".meta.json")
    if _saas_isolated():
        req_ws = _extract_workspace(request)
        side_ws = "default"
        if meta_file.exists():
            try:
                side_ws = json.loads(meta_file.read_text(encoding="utf-8")).get("ws", "default")
            except Exception:
                side_ws = "default"
        if side_ws != req_ws:
            raise HTTPException(status_code=403, detail="Cannot delete media owned by another workspace.")
    target.unlink(missing_ok=True)
    meta_file.unlink(missing_ok=True)
    target.with_suffix(".srt").unlink(missing_ok=True)
    return {"deleted": True}


@app.post("/api/clipper/upload")
async def api_upload(request: Request, file: UploadFile = File(...)) -> dict[str, Any]:
    ws = _extract_workspace(request)
    raw_name = file.filename or "video.mp4"
    ext = Path(raw_name).suffix.lower() or ".mp4"
    video_exts = {".mp4", ".mov", ".webm", ".mkv", ".avi", ".m4v"}
    audio_exts = {".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac", ".opus"}
    image_exts = {".jpg", ".jpeg", ".png", ".webp"}
    if ext not in video_exts and ext not in audio_exts and ext not in image_exts:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Upload MP4, MOV, WebM, MKV, MP3, WAV, M4A, JPG, PNG, or WebP.",
        )
    stem = sanitize_stem(Path(raw_name).stem)
    out_path = UPLOADS_DIR / f"{stem}_{uuid.uuid4().hex[:6]}{ext}"
    max_bytes = max(10, int(os.environ.get("CREATORFORGE_MAX_UPLOAD_MB", "500"))) * 1024 * 1024
    written = 0
    try:
        with out_path.open("wb") as f:
            while chunk := await file.read(1024 * 1024):
                written += len(chunk)
                if written > max_bytes:
                    raise HTTPException(status_code=413, detail=f"Upload exceeds limit of {max_bytes // (1024 * 1024)} MB.")
                f.write(chunk)
        if ext in image_exts:
            if written == 0:
                raise HTTPException(status_code=400, detail="Uploaded image is empty.")
            _tag_workspace_sidecar(out_path, ws)
            return {
                "filename": out_path.name,
                "url": f"/media/uploads/{out_path.name}",
                "size_bytes": written,
                "is_image": True,
                "has_video": False,
                "has_audio": False,
                "duration": 0.0,
            }
        if written == 0:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")
        if ext in video_exts:
            out_path = ensure_browser_mp4(out_path)
        meta = probe_media(out_path)
    except HTTPException:
        out_path.unlink(missing_ok=True)
        raise
    except Exception as exc:
        out_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=400,
            detail=f"Could not read media file '{raw_name}'. Make sure it is a valid video or audio file.",
        ) from exc
    if not meta.get("has_video") and not meta.get("has_audio"):
        out_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="Uploaded file contains no valid video or audio stream.")
    _tag_workspace_sidecar(out_path, ws)
    meta["title"] = stem
    meta["platform"] = "local"
    meta["url"] = f"/media/uploads/{out_path.name}"
    return meta


_RATE_LOCK = threading.Lock()
_RATE_BUCKETS: dict[str, list[float]] = {}


def _enforce_rate_limit(request: Request | None) -> None:
    rpm = int(os.environ.get("CREATORFORGE_RATE_LIMIT_RPM", "30") or "30")
    if rpm <= 0 or request is None:
        return
    ip = (request.headers.get("X-Forwarded-For", "").split(",")[0].strip() or (request.client.host if request.client else "local"))
    now = time.time()
    cutoff = now - 60.0
    with _RATE_LOCK:
        hits = [t for t in _RATE_BUCKETS.get(ip, []) if t >= cutoff]
        if len(hits) >= rpm:
            raise HTTPException(status_code=429, detail="Rate limit exceeded; please wait a moment before starting another job.")
        hits.append(now)
        _RATE_BUCKETS[ip] = hits


def _enforce_queue_capacity(request: Request | None = None) -> None:
    _enforce_rate_limit(request)
    threading.Thread(target=_prune_stale_files, daemon=True).start()
    max_q = max(1, int(os.environ.get("CREATORFORGE_MAX_QUEUE", "12")))
    if jobs.active_counts()["active_total"] >= max_q:
        raise HTTPException(status_code=429, detail="Render queue is busy right now; please wait and retry.")


@app.post("/api/clipper/download")
def api_download(req: DownloadReq, request: Request) -> dict[str, str]:
    if not req.url.strip().startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="Enter a valid YouTube or Instagram URL.")
    _enforce_queue_capacity(request)
    job_id = jobs.create("download", f"Download {req.url[:40]}")
    _run_with_workspace(job_id, _extract_workspace(request), download_video_job, req.url.strip())
    return {"job_id": job_id}


@app.post("/api/clipper/analyze")
def api_analyze(req: AnalyzeReq, request: Request) -> dict[str, str]:
    src = _resolve_media_url(req.media_url)
    _enforce_queue_capacity(request)
    job_id = jobs.create("analyze", f"Analyze {src.name}")

    def _task(jid: str) -> dict[str, Any]:
        jobs.update(jid, progress=25, message="Transcribing speech with local Whisper...")
        tr = transcribe_media(src)
        jobs.update(jid, progress=75, message="Scoring best viral moments...")
        suggestions = find_best_clips(tr)
        return {"transcript": tr, "suggestions": suggestions}

    jobs.run_async(job_id, _task)
    return {"job_id": job_id}


class JumpCutReq(BaseModel):
    media_url: str
    noise_db: int = -35
    min_silence: float = 0.45


@app.post("/api/clipper/jumpcut")
def api_clipper_jumpcut(req: JumpCutReq, request: Request) -> dict[str, str]:
    src = _resolve_media_url(req.media_url)
    _enforce_queue_capacity(request)
    job_id = jobs.create("jumpcut", f"Jump-cut {src.name}")
    _run_with_workspace(
        job_id,
        _extract_workspace(request),
        remove_silences_jumpcut_job,
        source_path=src,
        noise_db=req.noise_db,
        min_silence=req.min_silence,
    )
    return {"job_id": job_id}


@app.post("/api/clipper/render")
def api_clip_render(req: ClipRenderReq, request: Request) -> dict[str, str]:
    src = _resolve_media_url(req.media_url)
    if float(req.end) <= float(req.start) + 0.1:
        raise HTTPException(status_code=400, detail="Clip End time must be greater than Start time.")
    _enforce_queue_capacity(request)
    job_id = jobs.create("clip", f"Render clip {req.title}")
    _run_with_workspace(
        job_id,
        _extract_workspace(request),
        render_clip_job,
        source_path=src,
        start=req.start,
        end=req.end,
        aspect=req.aspect,
        add_captions=req.add_captions,
        caption_preset=req.caption_preset,
        caption_overrides=req.caption_overrides,
        custom_words=req.custom_words,
        title_hint=req.title,
        auto_optimize=req.auto_optimize,
        speed=req.speed,
        hook_zoom=req.hook_zoom,
        enhance_audio=req.enhance_audio,
    )
    return {"job_id": job_id}


@app.post("/api/captions/transcribe")
def api_captions_transcribe(req: AnalyzeReq, request: Request) -> dict[str, str]:
    src = _resolve_media_url(req.media_url)
    _enforce_queue_capacity(request)
    job_id = jobs.create("transcribe", f"Transcribe {src.name}")

    def _task(jid: str) -> dict[str, Any]:
        jobs.update(jid, progress=30, message="Extracting word-level timestamps...")
        return transcribe_media(src)

    jobs.run_async(job_id, _task)
    return {"job_id": job_id}


@app.post("/api/captions/render")
def api_captions_render(req: CaptionRenderReq, request: Request) -> dict[str, str]:
    src = _resolve_media_url(req.media_url)
    ws = _extract_workspace(request)
    off = max(-5.0, min(5.0, float(req.sync_offset or 0.0)))
    shifted_words = None
    if req.custom_words:
        shifted_words = [
            {
                "word": w["word"],
                "start": max(0.0, float(w["start"]) + off),
                "end": max(0.08, float(w["end"]) + off),
            }
            for w in req.custom_words
            if str(w.get("word") or "").strip()
        ]
    if req.voiceover_url:
        vo_path = _resolve_media_url(req.voiceover_url)
        _enforce_queue_capacity(request)
        job_id = jobs.create("sync_caption", f"Sync & caption {src.name}")
        _run_with_workspace(
            job_id,
            ws,
            sync_video_voiceover_job,
            video_path=src,
            audio_path=vo_path,
            add_captions=True,
            caption_preset=req.caption_preset,
            caption_overrides=req.caption_overrides,
            custom_words=shifted_words,
            sync_offset=0.0 if shifted_words is not None else off,
            enhance_audio=req.enhance_audio,
        )
        return {"job_id": job_id}

    meta = probe_media(src)
    w, h = int(meta.get("width") or 0), int(meta.get("height") or 0)
    ar = (w / h) if h > 0 else 0.5625
    if 0.72 <= ar <= 0.88:
        aspect = "4:5"
    elif h > w:
        aspect = "9:16_crop"
    elif w == h:
        aspect = "1:1"
    else:
        aspect = "16:9"
    _enforce_queue_capacity(request)
    job_id = jobs.create("caption", f"Caption {src.name}")
    _run_with_workspace(
        job_id,
        ws,
        render_clip_job,
        source_path=src,
        start=0.0,
        end=meta["duration"],
        aspect=aspect,
        add_captions=True,
        caption_preset=req.caption_preset,
        caption_overrides=req.caption_overrides,
        custom_words=shifted_words,
        out_dir=CAPTIONED_DIR,
        title_hint=req.title or src.stem,
        enhance_audio=req.enhance_audio,
    )
    return {"job_id": job_id}


@app.get("/api/anim/voices")
def api_anim_voices() -> dict[str, Any]:
    return {"voices": FREE_VOICES, "sfx": list(SFX_MAP.keys())}


@app.post("/api/anim/voice-sample")
def api_voice_sample(req: VoiceSampleReq) -> dict[str, str]:
    from .tts_tools import synthesize_line

    safe_voice = sanitize_stem(req.voice)
    out_wav = TEMP_DIR / f"sample_{safe_voice}.wav"
    if not out_wav.exists():
        synthesize_line(req.text, out_wav, voice=req.voice, rate_pct=4)
    return {"url": f"/media/temp/{out_wav.name}"}


@app.post("/api/anim/storyboard")
def api_anim_storyboard(req: StoryboardReq, request: Request) -> dict[str, Any]:
    if not req.prompt.strip() and not req.script.strip():
        raise HTTPException(status_code=400, detail="Enter a prompt/topic or script first.")
    byok = extract_byok_from_headers(request.headers)
    eng = req.script_engine
    if byok["render_mode"] == "byok" and (byok["openai_key"] or byok["gemini_key"] or byok["groq_key"]):
        eng = "ai_free"
    return compile_storyboard(
        prompt=req.prompt,
        script=req.script,
        style=req.style,
        aspect=req.aspect,
        target_seconds=req.target_seconds,
        script_engine=eng,
        use_ollama=req.use_ollama,
        use_opencode=req.use_opencode,
        byok_keys=byok,
    )


@app.post("/api/publish/generate-meta")
def api_generate_meta(req: SocialMetaReq) -> dict[str, Any]:
    transcript = req.transcript.strip()
    if not transcript and req.media_url:
        try:
            srt = _resolve_media_url(req.media_url).with_suffix(".srt")
            if srt.exists():
                lines = [
                    ln.strip()
                    for ln in srt.read_text(encoding="utf-8", errors="ignore").splitlines()
                    if ln.strip() and not ln.strip().isdigit() and "-->" not in ln
                ]
                transcript = " ".join(lines)[:900]
        except Exception:
            pass
    return generate_social_metadata(req.title_hint, transcript)


@app.post("/api/anim/render")
def api_anim_render(req: AnimRenderReq, request: Request) -> dict[str, str]:
    scenes = req.storyboard.get("scenes") if isinstance(req.storyboard, dict) else None
    if not scenes or not isinstance(scenes, list):
        raise HTTPException(status_code=400, detail="Storyboard must contain at least one scene before rendering.")
    custom_audio = _resolve_media_url(req.custom_audio_url) if req.custom_audio_url else None
    ref_image = _resolve_media_url(req.reference_image_url) if req.reference_image_url else None
    _enforce_queue_capacity(request)
    job_id = jobs.create("animation", f"Animate {req.storyboard.get('title', 'short')}")
    raw_rate = str(req.voice_rate).strip().rstrip("%")
    try:
        parsed_rate = max(-35, min(50, int(raw_rate)))
    except ValueError:
        parsed_rate = 4
    _run_with_workspace(
        job_id,
        _extract_workspace(request),
        render_animation_job,
        storyboard=req.storyboard,
        voice=req.voice,
        voice_rate=parsed_rate,
        custom_audio_path=custom_audio,
        add_captions=req.add_captions,
        caption_preset=req.caption_preset,
        caption_overrides=req.caption_overrides,
        music_bed=req.music_bed,
        auto_optimize=req.auto_optimize,
        server_port=SERVER_PORT,
        byok=extract_byok_from_headers(request.headers),
        reference_image_path=ref_image,
    )
    return {"job_id": job_id}


def _acct_ws(request: Request | None) -> str:
    return _extract_workspace(request) if _saas_isolated() else "default"


@app.get("/api/accounts")
def api_accounts(request: Request) -> dict[str, Any]:
    return get_accounts_status(_acct_ws(request))


@app.post("/api/accounts/youtube/secrets")
def api_yt_secrets(req: YTSecretsReq, request: Request) -> dict[str, bool]:
    try:
        save_youtube_secrets(req.secrets_json, _acct_ws(request))
    except (ValueError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"saved": True}


@app.post("/api/accounts/youtube/token")
def api_yt_token(req: YTTokenReq, request: Request) -> dict[str, bool]:
    try:
        save_youtube_token(req.token_json, _acct_ws(request))
    except (ValueError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"saved": True}


@app.post("/api/accounts/youtube/connect")
def api_yt_connect(request: Request) -> dict[str, str]:
    job_id = jobs.create("oauth_yt", "Connect YouTube OAuth")
    jobs.run_async(job_id, connect_youtube_oauth_job, _acct_ws(request))
    return {"job_id": job_id}


@app.post("/api/accounts/youtube/disconnect")
def api_yt_disconnect(request: Request) -> dict[str, bool]:
    disconnect_youtube(_acct_ws(request))
    return {"disconnected": True}


@app.post("/api/accounts/instagram/connect")
def api_ig_connect(req: IGConnectReq, request: Request) -> dict[str, Any]:
    return connect_instagram(req.ig_user_id, req.access_token, _acct_ws(request))


@app.post("/api/accounts/instagram/disconnect")
def api_ig_disconnect(request: Request) -> dict[str, bool]:
    disconnect_instagram(_acct_ws(request))
    return {"disconnected": True}


@app.post("/api/publish/youtube")
def api_publish_yt(req: PublishYTReq, request: Request) -> dict[str, str]:
    src = _resolve_media_url(req.media_url)
    job_id = jobs.create("upload_yt", f"Upload to YouTube: {req.title}")
    jobs.run_async(
        job_id,
        upload_youtube_job,
        video_path=src,
        title=req.title,
        description=req.description,
        tags=req.tags,
        privacy=req.privacy,
        is_short=req.is_short,
        ws=_acct_ws(request),
    )
    return {"job_id": job_id}


@app.post("/api/publish/instagram")
def api_publish_ig(req: PublishIGReq, request: Request) -> dict[str, str]:
    src = _resolve_media_url(req.media_url)
    job_id = jobs.create("upload_ig", f"Upload to Instagram Reel")
    jobs.run_async(job_id, upload_instagram_job, video_path=src, caption=req.caption, ws=_acct_ws(request))
    return {"job_id": job_id}


@app.get("/media/{folder}/{filename:path}")
def serve_media(folder: str, filename: str) -> FileResponse:
    target = _resolve_media(folder, filename)
    return FileResponse(target)


@app.get("/render.html")
def serve_render_page() -> FileResponse:
    return FileResponse(STATIC_DIR / "render.html")


app.mount("/", StaticFiles(directory=str(STATIC_DIR), html=True), name="static")
