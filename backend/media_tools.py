import json
import math
import os
import re
import subprocess
import sys
import threading
from pathlib import Path
from typing import Any

import cv2
import numpy as np
import yt_dlp

from .config import CAPTIONED_DIR, CLIPS_DIR, STATIC_DIR, TEMP_DIR, UPLOADS_DIR, find_ffmpeg, find_ffprobe
from .jobs import jobs

_WHISPER_LOCK = threading.Lock()
_WHISPER_MODEL: Any = None
_PROBE_LOCK = threading.Lock()
_PROBE_CACHE: dict[tuple[str, int, int], dict[str, Any]] = {}

CAPTION_PRESETS: dict[str, dict[str, Any]] = {
    "volt_cinema": {
        "name": "Acid Volt Cinema (NEW)",
        "font": "Arial Black",
        "font_size": 74,
        "primary_color": "&H00ECF3F6",
        "highlight_color": "&H003EFFD7",
        "outline_color": "&H000A0A0B",
        "back_color": "&HC0000000",
        "outline": 6,
        "shadow": 4,
        "margin_v": 285,
        "uppercase": True,
        "words_per_chunk": 3,
        "pop": True,
        "anim_style": "pop",
    },
    "hormozi": {
        "name": "Hormozi Gold Pop",
        "font": "Arial Black",
        "font_size": 76,
        "primary_color": "&H00FFFFFF",
        "highlight_color": "&H0000E5FF",
        "outline_color": "&H00000000",
        "back_color": "&HB8000000",
        "outline": 6,
        "shadow": 4,
        "margin_v": 280,
        "uppercase": True,
        "words_per_chunk": 3,
        "pop": True,
        "anim_style": "pop",
    },
    "editorial_serif": {
        "name": "A24 Editorial Clean",
        "font": "Georgia",
        "font_size": 68,
        "primary_color": "&H00F6F3EC",
        "highlight_color": "&H003EFFD7",
        "outline_color": "&H900A0A0B",
        "back_color": "&HC8000000",
        "outline": 3,
        "shadow": 5,
        "margin_v": 265,
        "uppercase": False,
        "words_per_chunk": 4,
        "pop": False,
        "anim_style": "fade",
    },
    "rick": {
        "name": "Rick Clips Bold",
        "font": "Impact",
        "font_size": 84,
        "primary_color": "&H00FFFFFF",
        "highlight_color": "&H0000D4FF",
        "outline_color": "&H00000000",
        "back_color": "&HA0000000",
        "outline": 7,
        "shadow": 4,
        "margin_v": 240,
        "uppercase": True,
        "words_per_chunk": 3,
        "pop": True,
    },
    "zachd": {
        "name": "Zach D Clean",
        "font": "Arial Black",
        "font_size": 74,
        "primary_color": "&H00FFFFFF",
        "highlight_color": "&H0055AAFF",
        "outline_color": "&H00000000",
        "back_color": "&H80000000",
        "outline": 7,
        "shadow": 2,
        "margin_v": 250,
        "uppercase": False,
        "words_per_chunk": 3,
        "pop": True,
    },
    "neon": {
        "name": "Neon Cyber",
        "font": "Arial Black",
        "font_size": 76,
        "primary_color": "&H00FFFFFF",
        "highlight_color": "&H00FFF000",
        "outline_color": "&H00220A2A",
        "back_color": "&H80000000",
        "outline": 8,
        "shadow": 4,
        "margin_v": 260,
        "uppercase": True,
        "words_per_chunk": 2,
        "pop": True,
    },
    "minimal": {
        "name": "Minimal Crisp",
        "font": "Segoe UI",
        "font_size": 64,
        "primary_color": "&H00FFFFFF",
        "highlight_color": "&H0000E5FF",
        "outline_color": "&H00101010",
        "back_color": "&H60000000",
        "outline": 5,
        "shadow": 2,
        "margin_v": 220,
        "uppercase": False,
        "words_per_chunk": 4,
        "pop": False,
    },
    "rick_center": {
        "name": "Rick Clips Story (Word Pop)",
        "font": "Arial Black",
        "font_size": 56,
        "primary_color": "&H00FFFFFF",
        "highlight_color": "&H00FFFFFF",
        "outline_color": "&H00000000",
        "back_color": "&H00000000",
        "outline": 5,
        "shadow": 1,
        "margin_v": 430,
        "uppercase": False,
        "words_per_chunk": 2,
        "pop": True,
    },
}

HOOK_PATTERNS = re.compile(
    r"\b(why|how|secret|never|always|nobody|everyone|truth|mistake|actually|wait|stop|crazy|insane|million|billion|thousand|dollar|percent|hack|trick|rule|warning|imagine|what if)\b",
    re.I,
)


def get_whisper_model() -> Any:
    global _WHISPER_MODEL
    with _WHISPER_LOCK:
        if _WHISPER_MODEL is None:
            from faster_whisper import WhisperModel
            default_model = "base.en" if sys.platform == "win32" else "tiny.en"
            model_name = os.environ.get("CREATORFORGE_WHISPER_MODEL", default_model).strip() or default_model
            _WHISPER_MODEL = WhisperModel(
                model_name,
                device="cpu",
                compute_type="int8",
                cpu_threads=max(1, min(4 if sys.platform == "win32" else 2, os.cpu_count() or 2)),
            )
        return _WHISPER_MODEL


def release_whisper_model() -> None:
    """Free cached Whisper model weights before launching memory-heavy Chromium/FFmpeg renders."""
    global _WHISPER_MODEL
    with _WHISPER_LOCK:
        if _WHISPER_MODEL is not None:
            _WHISPER_MODEL = None
    try:
        import gc
        gc.collect()
    except Exception:
        pass


def probe_media(path: Path) -> dict[str, Any]:
    st = path.stat()
    cache_key = (str(path), st.st_mtime_ns, st.st_size)
    with _PROBE_LOCK:
        cached = _PROBE_CACHE.get(cache_key)
        if cached is not None:
            return dict(cached)
    cmd = [
        find_ffprobe(),
        "-v", "error",
        "-show_format",
        "-show_streams",
        "-of", "json",
        str(path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    info = json.loads(res.stdout)
    fmt = info.get("format", {})
    vstream = next((s for s in info.get("streams", []) if s.get("codec_type") == "video"), None)
    astream = next((s for s in info.get("streams", []) if s.get("codec_type") == "audio"), None)
    fps = 30.0
    if vstream and vstream.get("r_frame_rate") and "/" in vstream["r_frame_rate"]:
        num, den = vstream["r_frame_rate"].split("/")
        if float(den) > 0:
            fps = round(float(num) / float(den), 2)
    meta = {
        "filename": path.name,
        "path": str(path),
        "duration": round(float(fmt.get("duration") or (vstream or {}).get("duration") or 0.0), 3),
        "size_bytes": int(fmt.get("size") or st.st_size),
        "width": int(vstream["width"]) if vstream else 0,
        "height": int(vstream["height"]) if vstream else 0,
        "vcodec": vstream.get("codec_name", "") if vstream else "",
        "acodec": astream.get("codec_name", "") if astream else "",
        "fps": fps,
        "has_video": vstream is not None,
        "has_audio": astream is not None,
    }
    with _PROBE_LOCK:
        if len(_PROBE_CACHE) > 256:
            _PROBE_CACHE.clear()
        _PROBE_CACHE[cache_key] = dict(meta)
    return meta


def ensure_browser_mp4(path: Path) -> Path:
    """Guarantee downloaded or uploaded video is H.264/AAC MP4 with faststart for smooth HTML5 playback."""
    meta = probe_media(path)
    needs_video_encode = meta["has_video"] and meta["vcodec"] not in ("h264", "avc1")
    needs_audio_encode = meta["has_audio"] and meta["acodec"] not in ("aac", "mp3")
    if path.suffix.lower() == ".mp4" and not needs_video_encode and not needs_audio_encode:
        return path

    out_mp4 = path.with_name(path.stem + "_ready.mp4")
    cmd = [find_ffmpeg(), "-y", "-v", "error", "-i", str(path)]
    cmd += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p"] if needs_video_encode else ["-c:v", "copy"]
    if meta["has_audio"]:
        cmd += ["-c:a", "aac", "-b:a", "192k"] if needs_audio_encode else ["-c:a", "copy"]
    cmd += ["-movflags", "+faststart", str(out_mp4)]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode == 0 and out_mp4.exists():
        path.unlink(missing_ok=True)
        final_mp4 = out_mp4.with_name(path.stem + ".mp4")
        out_mp4.replace(final_mp4)
        return final_mp4
    return path


def sanitize_stem(name: str) -> str:
    clean = re.sub(r"[^a-zA-Z0-9_-]+", "_", name).strip("_")
    return (clean[:48] or "video")


def _hex_to_ass_color(hex_str: str) -> str | None:
    s = str(hex_str or "").strip().lstrip("#")
    if len(s) == 3:
        s = "".join(ch * 2 for ch in s)
    if len(s) != 6 or not re.fullmatch(r"[0-9a-fA-F]{6}", s):
        return None
    r, g, b = s[0:2], s[2:4], s[4:6]
    return f"&H00{b.upper()}{g.upper()}{r.upper()}"


def _download_direct_video_url(job_id: str, url: str) -> Path | None:
    """Stream direct MP4/MOV/WebM URLs cleanly without invoking yt-dlp."""
    import httpx
    clean_path = url.split("?")[0].lower()
    looks_direct = clean_path.endswith((".mp4", ".mov", ".webm", ".mkv", ".m4v"))
    try:
        with httpx.Client(timeout=httpx.Timeout(12.0, read=90.0), follow_redirects=True, headers={"User-Agent": "Mozilla/5.0"}) as cli:
            if not looks_direct:
                hr = cli.head(url)
                ctype = (hr.headers.get("content-type") or "").lower()
                if not ctype.startswith("video/"):
                    return None
            jobs.update(job_id, progress=14, message="Streaming direct video link...")
            ext = Path(clean_path).suffix if looks_direct else ".mp4"
            out_path = UPLOADS_DIR / f"direct_{job_id}{ext}"
            max_bytes = max(20, int(os.environ.get("CREATORFORGE_MAX_UPLOAD_MB", "500"))) * 1024 * 1024
            written = 0
            with cli.stream("GET", url) as resp:
                if resp.status_code != 200:
                    return None
                ctype = (resp.headers.get("content-type") or "").lower()
                if not looks_direct and not ctype.startswith("video/") and "octet-stream" not in ctype:
                    return None
                total = int(resp.headers.get("content-length") or 0)
                with out_path.open("wb") as fh:
                    for chunk in resp.iter_bytes(256 * 1024):
                        written += len(chunk)
                        if written > max_bytes:
                            out_path.unlink(missing_ok=True)
                            raise ValueError("Direct video link exceeds maximum upload size.")
                        fh.write(chunk)
                        if total > 0:
                            pct = 14 + int((written / total) * 70)
                            jobs.update(job_id, progress=min(84, pct), message=f"Downloading direct video ({int(written / total * 100)}%)...")
            if written < 10240:
                out_path.unlink(missing_ok=True)
                return None
            return out_path
    except ValueError:
        raise
    except Exception:
        return None


def _friendly_download_error(exc: Exception, url: str) -> str:
    raw = str(exc or "")
    low = raw.lower()
    if "not a bot" in low or "sign in to confirm" in low or "bot detection" in low:
        return (
            "YouTube blocked downloads from this cloud server IP ('Sign in to confirm you're not a bot'). "
            "Fix: Upload the MP4 file directly (now supports up to 500 MB with live progress!), "
            "paste a direct .mp4 video link, or run CreatorForge locally on your PC where link fetch works directly."
        )
    if "login required" in low or "cookies" in low or "private" in low or "instagram" in low and ("empty" in low or "rate" in low or "403" in low):
        return (
            "This platform requires login/cookies to fetch from a cloud server. "
            "Download the clip to your device and drop/upload it directly into Clipper (supports up to 500 MB)."
        )
    if "unsupported url" in low:
        return "That link isn't supported. Paste a YouTube, Instagram, X, Reddit, or direct .mp4 video link — or upload a file directly."
    return (raw.split("\n")[0][:240] or f"Could not fetch video from {url[:60]}.")


def download_video_job(job_id: str, url: str) -> dict[str, Any]:
    jobs.update(job_id, progress=8, message="Connecting to video source...")

    # Fast path: direct .mp4 / .mov / .webm / video CDN URLs work 100% on cloud servers
    direct_path = _download_direct_video_url(job_id, url)
    if direct_path is not None and direct_path.exists():
        jobs.update(job_id, progress=90, message="Optimizing video stream for browser...")
        out_path = ensure_browser_mp4(direct_path)
        meta = probe_media(out_path)
        meta["title"] = out_path.stem
        meta["source_url"] = url
        meta["platform"] = "direct"
        meta["url"] = f"/media/uploads/{out_path.name}"
        return meta

    def _hook(d: dict[str, Any]) -> None:
        if d.get("status") == "downloading":
            total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            done = d.get("downloaded_bytes") or 0
            if total > 0:
                pct = 12 + int((done / total) * 68)
                jobs.update(job_id, progress=pct, message=f"Downloading video ({int(done/total*100)}%)...")
        elif d.get("status") == "finished":
            jobs.update(job_id, progress=84, message="Finalizing MP4 for smooth playback...")

    base_opts: dict[str, Any] = {
        "format": "bv*[height<=1080][vcodec^=avc1]+ba[acodec^=mp4a]/bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*[height<=1080]+ba/b",
        "merge_output_format": "mp4",
        "outtmpl": str(UPLOADS_DIR / "%(id)s_%(title).40s.%(ext)s"),
        "restrictfilenames": True,
        "noplaylist": True,
        "socket_timeout": 20,
        "retries": 2,
        "fragment_retries": 2,
        "js_runtimes": {"node": {}},
        "remote_components": ["ejs:github"],
        "quiet": True,
        "no_warnings": True,
        "progress_hooks": [_hook],
    }

    cookie_file: Path | None = None
    env_cookies_txt = os.environ.get("YOUTUBE_COOKIES_TXT", "").strip()
    env_cookies_path = os.environ.get("YTDLP_COOKIES_FILE", "").strip()
    if env_cookies_path and Path(env_cookies_path).exists():
        base_opts["cookiefile"] = env_cookies_path
    elif env_cookies_txt:
        cookie_file = TEMP_DIR / f"yt_cookies_{job_id}.txt"
        cookie_file.write_text(env_cookies_txt, encoding="utf-8")
        base_opts["cookiefile"] = str(cookie_file)

    strategies: list[dict[str, Any]] = [
        dict(base_opts),
        {**base_opts, "extractor_args": {"youtube": {"player_client": ["ios", "android_vr", "tv_embedded"]}}},
    ]

    info = None
    out_path: Path | None = None
    last_exc: Exception | None = None
    try:
        for idx, opts in enumerate(strategies):
            try:
                if idx > 0:
                    jobs.update(job_id, progress=10, message="Retrying fetch with alternate player profile...")
                with yt_dlp.YoutubeDL(opts) as ydl:
                    info = ydl.extract_info(url, download=True)
                    cand_path = Path(ydl.prepare_filename(info))
                    if not cand_path.exists():
                        for ext in (".mp4", ".mkv", ".webm"):
                            c2 = cand_path.with_suffix(ext)
                            if c2.exists():
                                cand_path = c2
                                break
                    out_path = cand_path
                    break
            except Exception as exc:
                last_exc = exc
                for p_file in UPLOADS_DIR.glob("*.part"):
                    p_file.unlink(missing_ok=True)
        if out_path is None or not out_path.exists():
            raise RuntimeError(_friendly_download_error(last_exc or RuntimeError("Download failed"), url))
    finally:
        if cookie_file:
            cookie_file.unlink(missing_ok=True)

    jobs.update(job_id, progress=92, message="Optimizing video stream for browser...")
    out_path = ensure_browser_mp4(out_path)
    meta = probe_media(out_path)
    meta["title"] = (info or {}).get("title") or out_path.stem
    meta["source_url"] = url
    meta["platform"] = "instagram" if "instagram.com" in url.lower() else ("youtube" if ("youtube.com" in url.lower() or "youtu.be" in url.lower()) else "web")
    meta["url"] = f"/media/uploads/{out_path.name}"
    return meta


def clean_words(raw_words: list[dict[str, Any]]) -> list[dict[str, Any]]:
    merged: list[dict[str, Any]] = []
    i = 0
    while i < len(raw_words):
        cur = {
            "word": str(raw_words[i]["word"]).strip(),
            "start": float(raw_words[i]["start"]),
            "end": float(raw_words[i]["end"]),
        }
        if not cur["word"]:
            i += 1
            continue
        i += 1
        while i < len(raw_words):
            nxt_txt = str(raw_words[i]["word"]).strip()
            if nxt_txt and nxt_txt.startswith((",", ".", "!", "?", ";", ":", "-", "'", "\u2019", "n't")):
                cur["word"] += nxt_txt
                cur["end"] = max(cur["end"], float(raw_words[i]["end"]))
                i += 1
            else:
                break
        merged.append(cur)

    min_dur = 0.09
    for idx, w in enumerate(merged):
        if w["end"] - w["start"] < min_dur:
            w["end"] = w["start"] + min_dur
        if idx + 1 < len(merged) and w["end"] > merged[idx + 1]["start"]:
            nxt = merged[idx + 1]
            if nxt["start"] - w["start"] >= 0.07:
                w["end"] = nxt["start"]
            else:
                mid = round(w["start"] + 0.08, 3)
                w["end"] = mid
                nxt["start"] = mid
                if nxt["end"] - nxt["start"] < min_dur:
                    nxt["end"] = nxt["start"] + min_dur
    return merged


def transcribe_media(
    path: Path,
    offset: float = 0.0,
    duration: float | None = None,
    initial_prompt: str | None = None,
) -> dict[str, Any]:
    cmd = [find_ffmpeg(), "-v", "error"]
    if offset > 0:
        cmd += ["-ss", f"{offset:.3f}"]
    if duration is not None and duration > 0:
        cmd += ["-t", f"{duration:.3f}"]
    cmd += ["-i", str(path), "-f", "f32le", "-acodec", "pcm_f32le", "-ac", "1", "-ar", "16000", "-"]

    proc = subprocess.run(cmd, capture_output=True)
    if proc.returncode != 0 or not proc.stdout:
        return {"duration": 0.0, "segments": [], "words": [], "audio_rms": []}

    audio_np = np.frombuffer(proc.stdout, dtype=np.float32)
    if len(audio_np) == 0:
        return {"duration": 0.0, "segments": [], "words": [], "audio_rms": []}

    # Compute 1-second RMS energy envelope for clip highlight scoring
    sr = 16000
    rms_per_sec = []
    for i in range(0, len(audio_np), sr):
        chunk = audio_np[i:i + sr]
        rms_per_sec.append(float(np.sqrt(np.mean(chunk ** 2))))

    model = get_whisper_model()
    kw: dict[str, Any] = {
        "word_timestamps": True,
        "vad_filter": True,
        "condition_on_previous_text": False,
    }
    if initial_prompt and initial_prompt.strip():
        kw["initial_prompt"] = initial_prompt.strip()[:160]
    segments_gen, _ = model.transcribe(audio_np, **kw)

    segments = []
    all_words = []
    for seg in segments_gen:
        seg_words = []
        for w in (seg.words or []):
            item = {
                "word": w.word.strip(),
                "start": round(float(w.start), 3),
                "end": round(float(w.end), 3),
            }
            if item["word"]:
                seg_words.append(item)
                all_words.append(item)
        segments.append({
            "start": round(float(seg.start), 3),
            "end": round(float(seg.end), 3),
            "text": seg.text.strip(),
        })

    cleaned = clean_words(all_words)
    return {
        "duration": round(len(audio_np) / sr, 3),
        "segments": segments,
        "words": cleaned,
        "audio_rms": rms_per_sec,
    }


def find_best_clips(transcript: dict[str, Any], target_min: float = 20.0, target_max: float = 55.0, top_k: int = 4) -> list[dict[str, Any]]:
    """Score sliding windows across speech segments + audio energy to find viral short candidates."""
    segs = transcript.get("segments") or []
    rms = transcript.get("audio_rms") or []
    total_dur = float(transcript.get("duration") or 0.0)
    if not segs or total_dur <= 1.0:
        return []

    if total_dur <= target_max:
        text = " ".join(s["text"] for s in segs).strip()
        return [{
            "start": 0.0,
            "end": round(total_dur, 2),
            "duration": round(total_dur, 2),
            "score": 95,
            "title": (text[:48] + "...") if len(text) > 48 else (text or "Full Clip"),
            "reason": "Full short-form segment",
            "preview_text": text[:160],
        }]

    candidates = []
    max_rms = max(rms) if rms else 1.0
    for i in range(len(segs)):
        s_start = float(segs[i]["start"])
        combined_text = []
        for j in range(i, len(segs)):
            s_end = float(segs[j]["end"])
            dur = s_end - s_start
            combined_text.append(segs[j]["text"])
            if dur < target_min:
                continue
            if dur > target_max:
                break
            text = " ".join(combined_text).strip()
            words_count = len(text.split())
            wpm = words_count / max(1.0, dur) * 60.0
            hooks = len(HOOK_PATTERNS.findall(text))
            punct = text.count("?") * 2 + text.count("!") * 1.5 + len(re.findall(r"\d+", text))
            i0, i1 = int(s_start), min(len(rms), int(math.ceil(s_end)))
            avg_e = (sum(rms[i0:i1]) / max(1, i1 - i0)) / max(1e-5, max_rms) if rms else 0.5
            ideal_dur_bonus = 1.0 - abs(dur - 35.0) / 35.0

            # Clean-boundary scoring: prefer clips that open on a strong complete thought & end on punctuation!
            first_word = re.sub(r"[^a-zA-Z]", "", (text.split() or [""])[0]).lower()
            weak_openers = {"and", "but", "so", "because", "then", "also", "well", "yeah", "um", "uh", "or", "like"}
            boundary_bonus = -12 if first_word in weak_openers else (6 if first_word in {"why", "how", "what", "when", "wait", "stop", "never", "imagine", "secret", "nobody", "everyone"} else 2)
            last_text = str(segs[j]["text"] or "").strip()
            clean_end = last_text.endswith((".", "?", "!"))
            if clean_end:
                boundary_bonus += 5
            else:
                boundary_bonus -= 4

            raw_score = 45 + min(20, hooks * 5 + punct * 2.5) + min(15, max(0.0, (wpm - 100) / 6.0)) + avg_e * 12 + ideal_dur_bonus * 8 + boundary_bonus
            score = int(min(99, max(45, round(raw_score))))
            reasons = []
            if hooks >= 2:
                reasons.append("Strong hook phrasing")
            if first_word not in weak_openers and clean_end:
                reasons.append("Clean hook & ending")
            if "?" in text:
                reasons.append("Curiosity question")
            if avg_e > 0.55:
                reasons.append("High vocal energy")
            if wpm >= 145:
                reasons.append("Fast pacing")
            if not reasons:
                reasons.append("Cohesive story arc")
            candidates.append({
                "start": round(max(0.0, s_start - 0.15), 2),
                "end": round(min(total_dur, s_end + 0.2), 2),
                "duration": round(min(total_dur, s_end + 0.2) - max(0.0, s_start - 0.15), 2),
                "score": score,
                "title": (segs[i]["text"][:46] + "...") if len(segs[i]["text"]) > 46 else segs[i]["text"],
                "reason": " • ".join(reasons[:2]),
                "preview_text": text[:180],
            })

    candidates.sort(key=lambda c: c["score"], reverse=True)
    chosen: list[dict[str, Any]] = []
    for cand in candidates:
        overlaps = any(not (cand["end"] <= c["start"] + 2.0 or cand["start"] >= c["end"] - 2.0) for c in chosen)
        if not overlaps:
            chosen.append(cand)
        if len(chosen) >= top_k:
            break
    chosen.sort(key=lambda c: c["start"])
    return chosen


def group_caption_chunks(words: list[dict[str, Any]], max_words: int = 3) -> list[list[dict[str, Any]]]:
    chunks: list[list[dict[str, Any]]] = []
    cur: list[dict[str, Any]] = []
    for w in words:
        if not cur:
            cur.append(w)
            continue
        prev = cur[-1]
        gap = w["start"] - prev["end"]
        punct_break = prev["word"][-1:] in ".!?,;:"
        total_chars = sum(len(x["word"]) for x in cur) + len(w["word"]) + len(cur)
        if punct_break or gap > 0.24 or len(cur) >= max_words or total_chars > 20:
            chunks.append(cur)
            cur = [w]
        else:
            cur.append(w)
    if cur:
        chunks.append(cur)
    return chunks


def _ass_time(t: float) -> str:
    cs = max(0, int(round(t * 100)))
    h = cs // 360000
    m = (cs % 360000) // 6000
    s = (cs % 6000) // 100
    c = cs % 100
    return f"{h}:{m:02d}:{s:02d}.{c:02d}"


def _esc_ass(text: str) -> str:
    return text.replace("{", "(").replace("}", ")")


def generate_srt_file(words: list[dict[str, Any]], out_srt: Path) -> Path:
    """Export clean grouped .srt subtitles alongside rendered MP4s."""
    def _ts(t: float) -> str:
        t = max(0.0, t)
        h = int(t // 3600)
        m = int((t % 3600) // 60)
        s = t % 60
        return f"{h:02d}:{m:02d}:{s:06.3f}".replace(".", ",")

    clean_list = [w for w in words if str(w.get("word") or "").strip()]
    chunks = group_caption_chunks(clean_list, max_words=4)
    cues = []
    for idx, ch in enumerate(chunks, 1):
        txt = " ".join(w["word"] for w in ch)
        st_t = ch[0]["start"]
        en_t = max(st_t + 0.08, ch[-1]["end"])
        if idx < len(chunks):
            next_st = chunks[idx][0]["start"]
            if en_t >= next_st:
                en_t = max(st_t + 0.05, next_st - 0.01)
        cues.append(f"{idx}\n{_ts(st_t)} --> {_ts(en_t)}\n{txt}\n")
    out_srt.write_text("\n".join(cues), encoding="utf-8")
    return out_srt


def save_media_sidecar(mp4_path: Path, *, quality: dict[str, Any] | None = None, words: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    meta_out: dict[str, Any] = {}
    if quality:
        meta_out["quality"] = quality
    if words:
        srt_path = mp4_path.with_suffix(".srt")
        generate_srt_file(words, srt_path)
        folder = mp4_path.parent.name
        meta_out["srt_url"] = f"/media/{folder}/{srt_path.name}"
    if meta_out:
        mp4_path.with_suffix(".meta.json").write_text(json.dumps(meta_out, indent=2), encoding="utf-8")
    return meta_out


def generate_ass_captions(
    words: list[dict[str, Any]],
    total_duration: float,
    out_ass: Path,
    *,
    preset_id: str = "hormozi",
    play_res_x: int = 1080,
    play_res_y: int = 1920,
    overrides: dict[str, Any] | None = None,
) -> Path:
    cfg = dict(CAPTION_PRESETS.get(preset_id, CAPTION_PRESETS["hormozi"]))
    if overrides:
        for k, v in overrides.items():
            if v is not None:
                cfg[k] = v

    # Map display presets to bundled cross-platform OFL fonts in static/fonts/ (100% parity Windows <-> Linux!)
    font_name = str((overrides or {}).get("font") or cfg["font"])
    fonts_dir = STATIC_DIR / "fonts"
    if (fonts_dir / "Anton-Regular.ttf").exists() and font_name in ("Impact", "Arial Black", "Anton"):
        font_name = "Anton"
    elif (fonts_dir / "PlayfairDisplay.ttf").exists() and font_name in ("Georgia", "Playfair Display"):
        font_name = "Playfair Display"
    elif (fonts_dir / "JetBrainsMono.ttf").exists() and font_name in ("Consolas", "Courier New", "JetBrains Mono"):
        font_name = "JetBrains Mono"
    elif sys.platform.startswith("linux"):
        if font_name in ("Arial Black", "Segoe UI"):
            font_name = "Liberation Sans"
        elif font_name == "Impact":
            font_name = "Liberation Sans Narrow"
        elif font_name == "Georgia":
            font_name = "Liberation Serif"
        elif font_name in ("Consolas", "Courier New", "JetBrains Mono"):
            font_name = "DejaVu Sans Mono"
    if overrides and overrides.get("highlight_color_hex"):
        ass_hi = _hex_to_ass_color(str(overrides["highlight_color_hex"]))
        if ass_hi:
            cfg["highlight_color"] = ass_hi
    if overrides and overrides.get("primary_color_hex"):
        ass_pr = _hex_to_ass_color(str(overrides["primary_color_hex"]))
        if ass_pr:
            cfg["primary_color"] = ass_pr
    scale_y = play_res_y / 1920.0
    scale_res = min(play_res_x / 1080.0, 1.0) if play_res_y >= play_res_x else min(play_res_y / 1080.0, 1.0)
    font_size = max(24, int(round(cfg["font_size"] * scale_res * (0.78 if play_res_x > play_res_y else 1.0))))
    margin_lr = max(24, int(round(50 * (play_res_x / 1080.0))))
    outline_px = max(2, int(round(cfg["outline"] * scale_res)))
    shadow_px = max(1, int(round(cfg["shadow"] * scale_res)))
    margin_v = int(round(cfg["margin_v"] * scale_y))
    if overrides and overrides.get("y_pct") is not None:
        yp = max(5.0, min(88.0, float(overrides["y_pct"])))
        margin_v = int(play_res_y * (yp / 100.0))
    elif overrides and overrides.get("position"):
        pos = overrides["position"]
        if pos == "top":
            margin_v = int(play_res_y * 0.78)
        elif pos == "center":
            margin_v = int(play_res_y * 0.515)
        elif pos == "lower":
            margin_v = int(play_res_y * 0.14)
        elif pos == "bottom":
            margin_v = int(play_res_y * 0.07)

    anim_style = str((overrides or {}).get("anim_style") or cfg.get("anim_style") or ("pop" if cfg.get("pop", True) else "static")).lower()

    clean_list = [w for w in words if str(w.get("word") or "").strip()]
    chunks = group_caption_chunks(clean_list, max_words=int(cfg.get("words_per_chunk", 3)))
    header = f"""[Script Info]
Title: CreatorForge Captions
ScriptType: v4.00+
PlayResX: {play_res_x}
PlayResY: {play_res_y}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{font_name},{font_size},{cfg['primary_color']},{cfg['highlight_color']},{cfg['outline_color']},{cfg['back_color']},-1,0,0,0,100,100,1,0,1,{outline_px},{shadow_px},2,{margin_lr},{margin_lr},{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines: list[str] = []
    hi = cfg["highlight_color"]
    pop = bool(cfg.get("pop", True)) and anim_style != "static"
    upper = bool(cfg.get("uppercase", True))

    for ci, chunk in enumerate(chunks):
        next_start = chunks[ci + 1][0]["start"] if ci + 1 < len(chunks) else total_duration
        gap = next_start - chunk[-1]["end"]
        chunk_end = next_start if gap <= 0.25 else min(total_duration, chunk[-1]["end"] + 0.14)

        for wi, w in enumerate(chunk):
            ev_start = w["start"]
            ev_end = chunk[wi + 1]["start"] if wi + 1 < len(chunk) else chunk_end
            if ev_end <= ev_start:
                ev_end = ev_start + 0.08

            parts = []
            for j, cw in enumerate(chunk):
                txt = _esc_ass(cw["word"].upper() if upper else cw["word"])
                if j == wi:
                    use_hi = (len(chunk) > 1) or (ci % 2 == 0) or anim_style in ("glow", "karaoke")
                    is_emph = bool(re.search(r"[\d$%!]", cw["word"]))
                    col_tag = f"\\c{hi}&" if use_hi else ""
                    if anim_style == "pop":
                        sc_peak = 126 if is_emph else 120
                        tag = f"{col_tag}\\fscx106\\fscy106\\t(0,70,\\fscx{sc_peak}\\fscy{sc_peak})"
                    elif anim_style == "glow":
                        glow_bord = max(3, outline_px + 2)
                        tag = f"{col_tag}\\bord{glow_bord}\\blur2.2\\fscx108\\fscy108"
                    elif anim_style == "karaoke":
                        tag = f"{col_tag}\\fscx{114 if is_emph else 108}\\fscy{114 if is_emph else 108}"
                    elif anim_style == "fade":
                        tag = f"{col_tag}\\fad(85,40)"
                    else:
                        sc_peak = 124 if is_emph else 118
                        tag = f"{col_tag}\\fscx106\\fscy106\\t(0,65,\\fscx{sc_peak}\\fscy{sc_peak})" if pop else col_tag
                    parts.append(("{" + tag + "}" + txt + r"{\r}") if tag else txt)
                elif anim_style == "karaoke" and j < wi:
                    parts.append("{" + f"\\c{hi}&" + "}" + txt + r"{\r}")
                else:
                    parts.append(txt)
            lines.append(f"Dialogue: 0,{_ass_time(ev_start)},{_ass_time(ev_end)},Default,,0,0,0,,{' '.join(parts)}")

    out_ass.write_text(header + "\n".join(lines) + "\n", encoding="utf-8")
    return out_ass


def detect_smart_crop_x(video_path: Path, start: float, end: float, out_w: int, out_h: int) -> int | None:
    """Estimate horizontal face/subject center for smart 9:16 cropping using OpenCV Haar cascade."""
    cascade_path = Path(cv2.data.haarcascades) / "haarcascade_frontalface_default.xml"
    if not cascade_path.exists():
        return None
    face_cascade = cv2.CascadeClassifier(str(cascade_path))
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        return None

    try:
        src_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        src_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        if src_w <= 0 or src_h <= 0:
            return None
        centers = []
        samples = np.linspace(start + 0.1, max(start + 0.15, end - 0.1), num=min(16, max(4, int((end - start) / 1.5))))
        for t in samples:
            cap.set(cv2.CAP_PROP_POS_MSEC, float(t) * 1000.0)
            ok, frame = cap.read()
            if not ok:
                continue
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            faces = face_cascade.detectMultiScale(gray, scaleFactor=1.15, minNeighbors=4, minSize=(40, 40))
            if len(faces) > 0:
                x, y, w, h = max(faces, key=lambda f: f[2] * f[3])
                centers.append(x + w / 2.0)
        if not centers:
            return None
        avg_cx = float(np.median(centers))
        scaled_w = src_w * (out_h / src_h)
        scaled_cx = avg_cx * (out_h / src_h)
        crop_x = int(max(0, min(scaled_w - out_w, scaled_cx - out_w / 2.0)))
        return crop_x
    finally:
        cap.release()


def _aspect_dims(aspect: str) -> tuple[int, int]:
    if aspect.startswith("9:16"):
        return 1080, 1920
    if aspect == "4:5":
        return 1080, 1350
    if aspect == "1:1":
        return 1080, 1080
    return 1920, 1080


def render_clip_job(
    job_id: str,
    *,
    source_path: Path,
    start: float,
    end: float,
    aspect: str = "9:16_auto",
    add_captions: bool = True,
    caption_preset: str = "hormozi",
    caption_overrides: dict[str, Any] | None = None,
    custom_words: list[dict[str, Any]] | None = None,
    out_dir: Path | None = None,
    title_hint: str = "clip",
    auto_optimize: bool = True,
    speed: float = 1.0,
    hook_zoom: bool = False,
    enhance_audio: bool = True,
) -> dict[str, Any]:
    from .optimizer import analyze_clip_vision, audit_rendered_video

    speed = max(0.75, min(1.5, float(speed or 1.0)))
    meta = probe_media(source_path)
    total_dur = meta["duration"]
    start = max(0.0, float(start))
    end = min(total_dur, float(end)) if end > 0 else total_dur
    if end <= start + 0.2:
        raise ValueError("Clip end time must be greater than start time.")
    clip_dur = end - start
    out_dur = clip_dur / speed

    vision_notes: list[str] = []
    effective_aspect = aspect
    merged_overrides = dict(caption_overrides or {})
    smart_crop_x: str | int | None = None

    if auto_optimize or aspect == "9:16_auto":
        jobs.update(job_id, progress=12, message="Running ML/Vision framing & contrast analysis...")
        target_w, target_h = _aspect_dims("9:16_crop" if aspect == "9:16_auto" else aspect)
        vis = analyze_clip_vision(source_path, start, end, target_w, target_h)
        vision_notes = vis.get("notes", [])
        if aspect == "9:16_auto":
            effective_aspect = vis.get("recommended_aspect", "9:16_crop")
        if vis.get("crop_x_expr") is not None and effective_aspect in ("9:16_smart", "9:16_crop"):
            smart_crop_x = vis["crop_x_expr"]
        elif vis.get("crop_x") is not None and effective_aspect in ("9:16_smart", "9:16_crop"):
            smart_crop_x = vis["crop_x"]
        for k, v in (vis.get("caption_overrides") or {}).items():
            merged_overrides.setdefault(k, v)

    out_w, out_h = _aspect_dims(effective_aspect)

    words: list[dict[str, Any]] = []
    if add_captions:
        jobs.update(job_id, progress=25, message="Extracting word-level timestamps...")
        if custom_words:
            words = clean_words([
                {
                    "word": w["word"],
                    "start": max(0.0, float(w["start"]) - start),
                    "end": min(clip_dur, float(w["end"]) - start),
                }
                for w in custom_words
                if float(w["end"]) > start and float(w["start"]) < end
            ])
        else:
            tr = transcribe_media(source_path, offset=start, duration=clip_dur)
            words = tr["words"]

    jobs.update(job_id, progress=48, message=f"Reframing ({effective_aspect})...")
    vf_parts: list[str] = []
    fc_str: str | None = None

    if effective_aspect == "9:16_blur":
        fc_str = (
            f"[0:v]split=2[bg][fg];"
            f"[bg]scale={out_w}:{out_h}:force_original_aspect_ratio=increase,crop={out_w}:{out_h},boxblur=24:4,eq=brightness=-0.08[bgb];"
            f"[fg]scale={out_w}:{out_h}:force_original_aspect_ratio=decrease[fgb];"
            f"[bgb][fgb]overlay=(W-w)/2:(H-h)/2[base]"
        )
    elif effective_aspect == "9:16_smart":
        crop_x = smart_crop_x if smart_crop_x is not None else detect_smart_crop_x(source_path, start, end, out_w, out_h)
        if crop_x is not None:
            x_arg = f"'{crop_x}'" if isinstance(crop_x, str) else str(crop_x)
            vf_parts.append(f"scale=-2:{out_h}:flags=lanczos,crop={out_w}:{out_h}:{x_arg}:0")
        else:
            vf_parts.append(f"scale={out_w}:{out_h}:force_original_aspect_ratio=increase,crop={out_w}:{out_h}")
    elif effective_aspect in ("9:16_crop", "4:5", "1:1", "16:9"):
        vf_parts.append(f"scale={out_w}:{out_h}:force_original_aspect_ratio=increase,crop={out_w}:{out_h}")

    if abs(speed - 1.0) > 0.01:
        words = [
            {"word": w["word"], "start": round(w["start"] / speed, 3), "end": round(w["end"] / speed, 3)}
            for w in words
        ]
        if fc_str:
            fc_str += f";[base]setpts=PTS/{speed:.4f}[base_spd]"
            base_lbl = "base_spd"
        else:
            vf_parts.append(f"setpts=PTS/{speed:.4f}")
            base_lbl = None
    else:
        base_lbl = "base" if fc_str else None

    if hook_zoom:
        if not fc_str:
            vf_parts.append(f"scale=w='trunc(iw*(1+0.09*max(0,1-t/1.8))/2)*2':h='trunc(ih*(1+0.09*max(0,1-t/1.8))/2)*2':eval=frame,crop={out_w}:{out_h}")
        else:
            fc_str += f";[{base_lbl}]scale=w='trunc(iw*(1+0.09*max(0,1-t/1.8))/2)*2':h='trunc(ih*(1+0.09*max(0,1-t/1.8))/2)*2':eval=frame,crop={out_w}:{out_h}[base_hz]"
            base_lbl = "base_hz"

    ass_path: Path | None = None
    if add_captions and words:
        ass_path = TEMP_DIR / f"{job_id}_captions.ass"
        generate_ass_captions(
            words,
            out_dur,
            ass_path,
            preset_id=caption_preset,
            play_res_x=out_w,
            play_res_y=out_h,
            overrides=merged_overrides,
        )
        ass_esc = str(ass_path).replace("\\", "/").replace(":", "\\:")
        fonts_dir = STATIC_DIR / "fonts"
        fonts_opt = f":fontsdir='{str(fonts_dir).replace(chr(92), '/').replace(':', chr(92) + ':')}'" if fonts_dir.exists() else ""
        if fc_str:
            fc_str += f";[{base_lbl}]unsharp=3:3:0.28,ass='{ass_esc}'{fonts_opt},setsar=1[vout]"
        else:
            vf_parts.append("unsharp=3:3:0.28")
            vf_parts.append(f"ass='{ass_esc}'{fonts_opt}")
    elif fc_str:
        fc_str += f";[{base_lbl}]setsar=1[vout]"

    if not fc_str:
        vf_parts.append("setsar=1")

    target_dir = out_dir or CLIPS_DIR
    slug = sanitize_stem(title_hint)
    out_file = target_dir / f"{slug}_{job_id}.mp4"

    jobs.update(job_id, progress=68, message="Rendering MP4 with FFmpeg...")
    cmd = [
        find_ffmpeg(), "-y",
        "-ss", f"{start:.3f}",
        "-t", f"{clip_dur:.3f}",
        "-i", str(source_path),
    ]
    if fc_str:
        cmd += ["-filter_complex", fc_str, "-map", "[vout]"]
        if meta["has_audio"]:
            cmd += ["-map", "0:a"]
    else:
        cmd += ["-vf", ",".join(vf_parts)]

    cmd += [
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
    ]
    if meta["has_audio"]:
        af_parts: list[str] = []
        if abs(speed - 1.0) > 0.01:
            af_parts.append(f"atempo={speed:.4f}")
        if enhance_audio:
            af_parts += [
                "highpass=f=80",
                "equalizer=f=185:t=q:w=1.1:g=1.6",
                "equalizer=f=3200:t=q:w=1.2:g=2.0",
                "acompressor=threshold=-20dB:ratio=2.4:attack=12:release=140",
                "loudnorm=I=-16:TP=-1.5:LRA=8",
                "alimiter=limit=0.95",
            ]
        else:
            af_parts.append("anull")
        cmd += ["-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-af", ",".join(af_parts)]
    else:
        cmd += ["-an"]
    cmd += ["-movflags", "+faststart", str(out_file)]

    try:
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            raise RuntimeError(f"FFmpeg clip render failed: {proc.stderr[-1000:]}")
    finally:
        if ass_path:
            ass_path.unlink(missing_ok=True)

    jobs.update(job_id, progress=92, message="Running final quality audit...")
    audit = audit_rendered_video(out_file)
    res = probe_media(out_file)
    folder_rel = "captioned" if target_dir == CAPTIONED_DIR else "clips"
    res["url"] = f"/media/{folder_rel}/{out_file.name}"
    res["words"] = words
    res["quality"] = {
        "score": audit["score"],
        "aspect_used": effective_aspect,
        "refinements": vision_notes,
        "lufs": audit["lufs"],
        "peak_db": audit["peak_db"],
    }
    sidecar = save_media_sidecar(out_file, quality=res["quality"], words=words)
    if sidecar.get("srt_url"):
        res["srt_url"] = sidecar["srt_url"]
    return res


def sync_video_voiceover_job(
    job_id: str,
    *,
    video_path: Path,
    audio_path: Path,
    add_captions: bool = True,
    caption_preset: str = "hormozi",
    caption_overrides: dict[str, Any] | None = None,
    custom_words: list[dict[str, Any]] | None = None,
    sync_offset: float = 0.0,
    enhance_audio: bool = True,
) -> dict[str, Any]:
    """Detect scenes in video, stretch/map them smoothly to voiceover duration, mix SFX, and add captions."""
    from .optimizer import audit_rendered_video

    jobs.update(job_id, progress=15, message="Analyzing voiceover & video scenes...")
    v_meta = probe_media(video_path)
    a_meta = probe_media(audio_path)
    vo_dur = a_meta["duration"]
    if vo_dur <= 0.2:
        raise ValueError("Voiceover audio is empty or unreadable.")

    raw_words = clean_words(custom_words) if custom_words else (transcribe_media(audio_path)["words"] if add_captions else [])
    off = max(-5.0, min(5.0, float(sync_offset or 0.0)))
    if off and raw_words:
        raw_words = [
            {
                "word": w["word"],
                "start": max(0.0, float(w["start"]) + off),
                "end": max(0.08, float(w["end"]) + off),
            }
            for w in raw_words
        ]
    tr = {"words": raw_words}

    # Detect scene boundaries in source video
    sc_cmd = [
        find_ffmpeg(), "-i", str(video_path),
        "-filter:v", "select='gt(scene,0.32)',showinfo",
        "-f", "null", "-",
    ]
    sc_proc = subprocess.run(sc_cmd, capture_output=True, text=True)
    cuts = [0.0]
    for m in re.finditer(r"pts_time:([\d.]+)", sc_proc.stderr):
        t = float(m.group(1))
        if t - cuts[-1] >= 0.8 and t < v_meta["duration"] - 0.5:
            cuts.append(t)
    cuts.append(v_meta["duration"])

    jobs.update(job_id, progress=45, message=f"Syncing {len(cuts)-1} scenes to {vo_dur:.1f}s voiceover...")
    scale = vo_dur / max(0.1, v_meta["duration"])
    fps = 24
    fc = []
    v_lbls = []
    a_lbls = []
    total_target_frames = max(1, round(vo_dur * fps))
    frame_cursor = 0

    for i in range(len(cuts) - 1):
        ss, se = cuts[i], cuts[i + 1]
        src_d = max(0.1, se - ss)
        if i == len(cuts) - 2:
            tf = max(1, total_target_frames - frame_cursor)
        else:
            tf = max(1, round(src_d * scale * fps))
            frame_cursor += tf
        dst_d = tf / fps
        pts_s = dst_d / src_d
        fc.append(
            f"[0:v]trim=start={ss:.3f}:end={se:.3f},setpts=(PTS-STARTPTS)*{pts_s:.6f},fps={fps},"
            f"tpad=stop_mode=clone:stop_duration=0.15,trim=end_frame={tf},setpts=PTS-STARTPTS,setsar=1[v{i}]"
        )
        v_lbls.append(f"[v{i}]")
        if v_meta["has_audio"]:
            rate = src_d / dst_d
            at = []
            r = rate
            while r < 0.5:
                at.append("atempo=0.5")
                r /= 0.5
            while r > 2.0:
                at.append("atempo=2.0")
                r /= 2.0
            at.append(f"atempo={r:.6f}")
            fc.append(
                f"[0:a]atrim=start={ss:.3f}:end={se:.3f},asetpts=PTS-STARTPTS,{','.join(at)},"
                f"apad=whole_dur={dst_d:.3f},atrim=duration={dst_d:.3f}[a{i}]"
            )
            a_lbls.append(f"[a{i}]")

    n = len(cuts) - 1
    out_w = v_meta["width"] or 1080
    out_h = v_meta["height"] or 1920
    v_chain = f"{''.join(v_lbls)}concat=n={n}:v=1:a=0"
    ass_path: Path | None = None
    if add_captions and tr["words"]:
        ass_path = TEMP_DIR / f"{job_id}_sync.ass"
        generate_ass_captions(
            tr["words"], vo_dur, ass_path,
            preset_id=caption_preset, play_res_x=out_w, play_res_y=out_h, overrides=caption_overrides,
        )
        ass_esc = str(ass_path).replace("\\", "/").replace(":", "\\:")
        f_dir = STATIC_DIR / "fonts"
        fonts_opt = f":fontsdir='{str(f_dir).replace(chr(92), '/').replace(':', chr(92) + ':')}'" if f_dir.exists() else ""
        v_chain += f",ass='{ass_esc}'{fonts_opt}"
    fc.append(v_chain + "[vout]")

    vo_chain = "[1:a]aresample=48000,aformat=channel_layouts=stereo"
    if enhance_audio:
        vo_chain += ",highpass=f=80,equalizer=f=185:t=q:w=1.1:g=1.6,equalizer=f=3200:t=q:w=1.2:g=2.0,acompressor=threshold=-20dB:ratio=2.4:attack=12:release=140"
    vo_chain += ",loudnorm=I=-16:TP=-1.5:LRA=7,asplit=2[vo_sc][vo_mix]"
    fc.append(vo_chain)
    if v_meta["has_audio"] and a_lbls:
        fc.append(f"{''.join(a_lbls)}concat=n={n}:v=0:a=1,aresample=48000,aformat=channel_layouts=stereo,volume=0.4[sfx]")
        fc.append("[sfx][vo_sc]sidechaincompress=threshold=0.025:ratio=3.5:attack=15:release=220[sfxd]")
        fc.append(f"[vo_mix][sfxd]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.95,atrim=duration={vo_dur:.3f}[aout]")
    else:
        fc.append(f"[vo_mix]atrim=duration={vo_dur:.3f}[aout]")

    out_file = CAPTIONED_DIR / f"synced_{job_id}.mp4"
    jobs.update(job_id, progress=70, message="Encoding synced video...")
    cmd = [
        find_ffmpeg(), "-y",
        "-i", str(video_path),
        "-i", str(audio_path),
        "-filter_complex", ";".join(fc),
        "-map", "[vout]", "-map", "[aout]",
        "-c:v", "libx264", "-preset", "fast" if sys.platform == "win32" else "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-movflags", "+faststart", str(out_file),
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            raise RuntimeError(f"Sync render failed: {proc.stderr[-1000:]}")
    finally:
        if ass_path:
            ass_path.unlink(missing_ok=True)

    audit = audit_rendered_video(out_file)
    res = probe_media(out_file)
    res["url"] = f"/media/captioned/{out_file.name}"
    res["words"] = tr["words"]
    res["quality"] = {"score": audit["score"], "lufs": audit["lufs"], "peak_db": audit["peak_db"]}
    sidecar = save_media_sidecar(out_file, quality=res["quality"], words=tr["words"])
    if sidecar.get("srt_url"):
        res["srt_url"] = sidecar["srt_url"]
    return res


def remove_silences_jumpcut_job(
    job_id: str,
    *,
    source_path: Path,
    noise_db: int = -35,
    min_silence: float = 0.45,
    pad_sec: float = 0.08,
) -> dict[str, Any]:
    """Detect dead pauses with FFmpeg silencedetect and stitch smooth jump-cuts."""
    meta = probe_media(source_path)
    total_dur = float(meta["duration"] or 0.0)
    if total_dur <= 1.2 or not meta.get("has_audio"):
        raise ValueError("Video needs an audio track longer than 1.2s for silence removal.")

    jobs.update(job_id, progress=18, message="Scanning audio for dead pauses...")
    det = subprocess.run(
        [
            find_ffmpeg(), "-hide_banner", "-i", str(source_path),
            "-af", f"silencedetect=noise={int(noise_db)}dB:d={float(min_silence):.2f}",
            "-f", "null", "-",
        ],
        capture_output=True, text=True,
    )
    sil_starts: list[float] = []
    sil_ends: list[float] = []
    for line in (det.stderr or "").splitlines():
        ms = re.search(r"silence_start:\s*([\d.]+)", line)
        me = re.search(r"silence_end:\s*([\d.]+)", line)
        if ms:
            sil_starts.append(float(ms.group(1)))
        if me:
            sil_ends.append(float(me.group(1)))

    # Build keep-intervals (non-silent speech segments with small natural breath pad)
    silences: list[tuple[float, float]] = []
    for i, s0 in enumerate(sil_starts):
        s1 = sil_ends[i] if i < len(sil_ends) else total_dur
        if s1 - s0 >= min_silence:
            silences.append((max(0.0, s0 + pad_sec), min(total_dur, s1 - pad_sec)))

    keep: list[tuple[float, float]] = []
    cur = 0.0
    for s0, s1 in silences:
        if s0 > cur + 0.14:
            keep.append((cur, s0))
        cur = max(cur, s1)
    if total_dur > cur + 0.14:
        keep.append((cur, total_dur))

    # Cap segments to avoid oversized filter graphs on very long clips
    if len(keep) <= 1:
        raise ValueError("No long dead pauses detected — this clip is already tightly paced!")
    if len(keep) > 60:
        keep = sorted(sorted(keep, key=lambda x: x[1] - x[0], reverse=True)[:60], key=lambda x: x[0])

    kept_dur = sum(b - a for a, b in keep)
    removed_sec = max(0.0, total_dur - kept_dur)
    jobs.update(job_id, progress=52, message=f"Cutting {len(keep)-1} dead pauses ({removed_sec:.1f}s saved)...")

    fc: list[str] = []
    cat_in = ""
    for i, (a, b) in enumerate(keep):
        seg_d = max(0.05, b - a)
        fade_out_st = max(0.0, seg_d - 0.012)
        fc.append(f"[0:v]trim=start={a:.3f}:end={b:.3f},setpts=PTS-STARTPTS[v{i}]")
        fc.append(
            f"[0:a]atrim=start={a:.3f}:end={b:.3f},asetpts=PTS-STARTPTS,"
            f"afade=t=in:st=0:d=0.012,afade=t=out:st={fade_out_st:.3f}:d=0.012[a{i}]"
        )
        cat_in += f"[v{i}][a{i}]"
    fc.append(f"{cat_in}concat=n={len(keep)}:v=1:a=1[vc][ac]")
    fc.append("[ac]loudnorm=I=-16:TP=-1.5:LRA=8,alimiter=limit=0.95,aresample=48000[aout]")

    slug = sanitize_stem(source_path.stem)
    out_file = CLIPS_DIR / f"{slug}_tight_{job_id}.mp4"
    proc = subprocess.run(
        [
            find_ffmpeg(), "-y", "-v", "error", "-i", str(source_path),
            "-filter_complex", ";".join(fc),
            "-map", "[vc]", "-map", "[aout]",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-movflags", "+faststart",
            str(out_file),
        ],
        capture_output=True, text=True,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Jump-cut render failed: {proc.stderr[-600:]}")

    from .optimizer import audit_rendered_video
    audit = audit_rendered_video(out_file)
    res = probe_media(out_file)
    res["url"] = f"/media/clips/{out_file.name}"
    res["removed_seconds"] = round(removed_sec, 2)
    res["cuts_count"] = len(keep) - 1
    res["quality"] = {"score": audit["score"], "lufs": audit["lufs"], "peak_db": audit["peak_db"]}
    save_media_sidecar(out_file, quality=res["quality"])
    return res
