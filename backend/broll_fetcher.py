"""Keyless real HD video B-roll fetcher + multi-photo collage collector for CreatorForge V3."""
from __future__ import annotations

import hashlib
import re
import shutil
import subprocess
import time
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx

from .config import TEMP_DIR, find_ffmpeg

_BROLL_CACHE_DIR = TEMP_DIR / "broll_cache"
_BROLL_CACHE_MAX_BYTES = 80_000_000

_HEADERS = {
    "User-Agent": "CreatorForgeStudio/3.0 (https://creatorforge-studio.vercel.app; ks665951@gmail.com)"
}

_SPACE_SCIENCE_RE = re.compile(
    r"\b(sun|solar|flare|earth|planet|mars|jupiter|saturn|venus|mercury|moon|orbit|space|galaxy|"
    r"nebula|black hole|rocket|nasa|satellite|iss|astronaut|cosmos|universe|star|asteroid|comet|eclipse|gravity|"
    r"light|photon|telescope|supernova|astronomy|aurora|volcano|eruption|hurricane|lightning|ocean|glacier|wildfire)\b",
    re.I,
)
_BAD_ARCHIVE_RE = re.compile(
    r"\b(audio|podcast|radio|lecture|interview|talk show|sermon|meeting|council|hearing|webinar|slideshow|pdf)\b",
    re.I,
)


def _prune_broll_cache() -> None:
    try:
        if not _BROLL_CACHE_DIR.exists():
            return
        files = sorted(_BROLL_CACHE_DIR.glob("*.mp4"), key=lambda p: p.stat().st_mtime)
        total = sum(f.stat().st_size for f in files)
        while files and total > _BROLL_CACHE_MAX_BYTES:
            old = files.pop(0)
            total -= old.stat().st_size
            old.unlink(missing_ok=True)
    except OSError:
        pass


def _download_stream(
    url: str,
    out_path: Path,
    max_bytes: int = 16_000_000,
    timeout: float = 12.0,
    max_seconds: float = 18.0,
) -> bool:
    """Safely stream-download a remote video clip with LRU disk cache, size & deadline caps."""
    cache_key = hashlib.sha1(url.encode("utf-8", "ignore")).hexdigest()[:16]
    cached = _BROLL_CACHE_DIR / f"{cache_key}.mp4"
    try:
        if cached.exists() and cached.stat().st_size > 100_000:
            shutil.copy2(cached, out_path)
            return True
    except OSError:
        pass

    deadline = time.monotonic() + max_seconds
    try:
        with httpx.Client(timeout=timeout, follow_redirects=True, headers=_HEADERS, trust_env=False) as cli:
            with cli.stream("GET", url) as resp:
                if resp.status_code != 200:
                    return False
                ct = (resp.headers.get("content-type") or "").lower()
                if "html" in ct or "json" in ct or "text" in ct:
                    return False
                cl = int(resp.headers.get("content-length") or 0)
                if cl > max_bytes:
                    return False
                total = 0
                with out_path.open("wb") as fh:
                    for chunk in resp.iter_bytes(chunk_size=131072):
                        if time.monotonic() > deadline:
                            fh.close()
                            out_path.unlink(missing_ok=True)
                            return False
                        total += len(chunk)
                        if total > max_bytes:
                            fh.close()
                            out_path.unlink(missing_ok=True)
                            return False
                        fh.write(chunk)
        ok = out_path.exists() and out_path.stat().st_size > 100_000
        if ok:
            try:
                _BROLL_CACHE_DIR.mkdir(parents=True, exist_ok=True)
                shutil.copy2(out_path, cached)
                _prune_broll_cache()
            except OSError:
                pass
        return ok
    except Exception:
        out_path.unlink(missing_ok=True)
        return False


def _trim_and_normalize_clip(raw_mp4: Path, out_mp4: Path, duration: float, width: int, height: int, fps: int = 24) -> bool:
    """Center-crop & normalize a downloaded B-roll clip to exact target aspect, fps & duration."""
    ff = find_ffmpeg()
    try:
        # Probe clip duration first to pick an engaging mid-clip offset (skips black/title intros!)
        ff_p = Path(ff)
        probe_bin = str(ff_p.with_name(ff_p.name.replace("ffmpeg", "ffprobe"))) if "ffmpeg" in ff_p.name.lower() else "ffprobe"
        if not Path(probe_bin).exists() and shutil.which("ffprobe"):
            probe_bin = shutil.which("ffprobe") or "ffprobe"
        pr = subprocess.run(
            [probe_bin,
             "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(raw_mp4)],
            capture_output=True, text=True, timeout=10,
        )
        src_dur = float((pr.stdout or "0").strip() or 0.0)
        start_off = 0.0
        if src_dur > duration + 4.0:
            start_off = min(src_dur * 0.25, src_dur - duration - 1.0)
        elif src_dur > duration + 1.5:
            start_off = 1.0

        vf = (
            f"scale={width}:{height}:force_original_aspect_ratio=increase:flags=lanczos,"
            f"crop={width}:{height},fps={fps},format=yuv420p"
        )
        cmd = [
            ff, "-y", "-v", "error",
            "-ss", f"{start_off:.2f}",
            "-stream_loop", "-1",
            "-i", str(raw_mp4),
            "-t", f"{duration:.3f}",
            "-an",
            "-vf", vf,
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
            str(out_mp4),
        ]
        subprocess.run(cmd, check=True, timeout=45, capture_output=True)
        return out_mp4.exists() and out_mp4.stat().st_size > 25_000
    except Exception:
        out_mp4.unlink(missing_ok=True)
        return False


def try_pexels_video(query: str, out_mp4: Path, width: int, height: int, duration: float, used_urls: set[str], api_key: str = "") -> bool:
    """Optional high-quality vertical/landscape moving video via Pexels API."""
    key = (api_key or "").strip()
    if not key:
        import os
        key = os.environ.get("PEXELS_API_KEY", "").strip()
    if not key or not query.strip():
        return False
    orientation = "portrait" if height > width else "landscape"
    try:
        with httpx.Client(timeout=14.0, headers={"Authorization": key, **_HEADERS}, follow_redirects=True, trust_env=False) as cli:
            r = cli.get(
                "https://api.pexels.com/videos/search",
                params={"query": query, "per_page": 6, "orientation": orientation, "size": "medium"},
            )
            if r.status_code != 200:
                return False
            for vid in r.json().get("videos") or []:
                files = sorted(
                    [f for f in (vid.get("video_files") or []) if f.get("file_type") == "video/mp4" and int(f.get("width") or 0) >= 640],
                    key=lambda x: abs(int(x.get("width") or 1080) - width),
                )
                for vf in files:
                    u = str(vf.get("link") or "")
                    if not u or u in used_urls:
                        continue
                    raw = out_mp4.with_suffix(".raw.mp4")
                    if _download_stream(u, raw, max_bytes=35_000_000):
                        ok = _trim_and_normalize_clip(raw, out_mp4, duration, width, height)
                        raw.unlink(missing_ok=True)
                        if ok:
                            used_urls.add(u)
                            return True
    except Exception:
        pass
    return False


def try_pixabay_video(query: str, out_mp4: Path, width: int, height: int, duration: float, used_urls: set[str], api_key: str = "") -> bool:
    """Optional moving stock video via Pixabay API."""
    key = (api_key or "").strip()
    if not key:
        import os
        key = os.environ.get("PIXABAY_API_KEY", "").strip()
    if not key or not query.strip():
        return False
    try:
        with httpx.Client(timeout=14.0, headers=_HEADERS, follow_redirects=True, trust_env=False) as cli:
            r = cli.get(
                "https://pixabay.com/api/videos/",
                params={"key": key, "q": query[:95], "per_page": 6, "safesearch": "true"},
            )
            if r.status_code != 200:
                return False
            for hit in r.json().get("hits") or []:
                vids = hit.get("videos") or {}
                for tier in ("large", "medium", "small"):
                    u = str((vids.get(tier) or {}).get("url") or "")
                    if not u or u in used_urls:
                        continue
                    raw = out_mp4.with_suffix(".raw.mp4")
                    if _download_stream(u, raw, max_bytes=32_000_000):
                        ok = _trim_and_normalize_clip(raw, out_mp4, duration, width, height)
                        raw.unlink(missing_ok=True)
                        if ok:
                            used_urls.add(u)
                            return True
    except Exception:
        pass
    return False


def try_nasa_video(
    query: str,
    out_mp4: Path,
    width: int,
    height: int,
    duration: float,
    used_urls: set[str],
    deadline: float | None = None,
) -> bool:
    """Free keyless HD real video footage from NASA Images & Video API with strict wall-clock cap."""
    q = (query or "").strip()
    if not q:
        return False
    end_at = deadline if deadline is not None else (time.monotonic() + 14.0)
    if time.monotonic() >= end_at:
        return False
    try:
        with httpx.Client(timeout=8.0, headers=_HEADERS, follow_redirects=True, trust_env=False) as cli:
            r = cli.get(
                "https://images-api.nasa.gov/search",
                params={"q": q, "media_type": "video", "page_size": 4},
            )
            if r.status_code != 200:
                return False
            items = (r.json().get("collection") or {}).get("items") or []
            for it in items[:2]:
                if time.monotonic() >= end_at:
                    return False
                data = (it.get("data") or [{}])[0]
                title = str(data.get("title") or "")
                nasa_id = str(data.get("nasa_id") or "")
                if not nasa_id or nasa_id in used_urls:
                    continue
                if re.search(r"\b(press conference|briefing|panel|interview|q&a|town hall|podcast|hearing)\b", title, re.I):
                    continue
                href = str(it.get("href") or "")
                if not href:
                    continue
                ar = cli.get(href)
                if ar.status_code != 200:
                    continue
                assets = ar.json() if isinstance(ar.json(), list) else []
                # Prefer fast ~preview / ~mobile MP4 (1.6-6 MB) so renders stay snappy globally
                mp4s = [
                    str(u).replace("http://", "https://")
                    for u in assets
                    if isinstance(u, str) and u.lower().endswith(".mp4") and "orig" not in u.lower() and "large" not in u.lower() and "medium" not in u.lower()
                ]
                mp4s.sort(key=lambda u: 0 if "~preview" in u else (1 if "~mobile" in u else 2))
                for u in mp4s[:1]:
                    if u in used_urls or time.monotonic() >= end_at:
                        continue
                    rem = max(2.0, end_at - time.monotonic())
                    raw = out_mp4.with_suffix(".raw.mp4")
                    if _download_stream(u, raw, max_bytes=8_000_000, timeout=min(6.0, rem), max_seconds=min(10.0, rem)):
                        ok = _trim_and_normalize_clip(raw, out_mp4, duration, width, height)
                        raw.unlink(missing_ok=True)
                        if ok:
                            used_urls.add(u)
                            used_urls.add(nasa_id)
                            return True
    except Exception:
        pass
    return False


def try_archive_video(query: str, out_mp4: Path, width: int, height: int, duration: float, used_urls: set[str]) -> bool:
    """Free keyless archival/documentary MP4 B-roll search via Internet Archive."""
    q = re.sub(r"[^\w\s]", " ", query or "").strip()
    if len(q) < 3:
        return False
    tokens = [t for t in q.split() if len(t) > 2][:3]
    if not tokens:
        return False
    lucene = "mediatype:movies AND (" + " AND ".join(tokens) + ")"
    try:
        with httpx.Client(timeout=14.0, headers=_HEADERS, follow_redirects=True, trust_env=False) as cli:
            r = cli.get(
                "https://archive.org/advancedsearch.php",
                params={"q": lucene, "fl[]": ["identifier", "title"], "rows": 6, "output": "json"},
            )
            if r.status_code != 200:
                return False
            docs = (r.json().get("response") or {}).get("docs") or []
            for d in docs:
                ident = str(d.get("identifier") or "")
                title = str(d.get("title") or "")
                if not ident or ident in used_urls or _BAD_ARCHIVE_RE.search(title):
                    continue
                mr = cli.get(f"https://archive.org/metadata/{quote(ident)}/files")
                if mr.status_code != 200:
                    continue
                files = (mr.json().get("result") or [])
                mp4s = [
                    f for f in files
                    if str(f.get("name") or "").lower().endswith(".mp4")
                    and 400_000 < int(f.get("size") or 0) < 35_000_000
                ]
                mp4s.sort(key=lambda f: int(f.get("size") or 0))
                for f in mp4s[:1]:
                    fname = str(f.get("name"))
                    u = f"https://archive.org/download/{quote(ident)}/{quote(fname)}"
                    if u in used_urls:
                        continue
                    raw = out_mp4.with_suffix(".raw.mp4")
                    if _download_stream(u, raw, max_bytes=36_000_000, timeout=24.0):
                        ok = _trim_and_normalize_clip(raw, out_mp4, duration, width, height)
                        raw.unlink(missing_ok=True)
                        if ok:
                            used_urls.add(u)
                            used_urls.add(ident)
                            return True
    except Exception:
        pass
    return False


def fetch_scene_video_broll(
    scene: dict[str, Any],
    out_mp4: Path,
    *,
    width: int,
    height: int,
    duration: float,
    used_urls: set[str],
    pexels_key: str = "",
    pixabay_key: str = "",
    allow_archive: bool = False,
) -> str | None:
    """Fetch a real moving HD video clip for a scene. Returns source tag or None."""
    narr = str(scene.get("narration") or scene.get("text") or "")
    raw_q = str(scene.get("image_query") or scene.get("search_query") or "").strip()
    queries = [q.strip() for q in raw_q.split("|") if q.strip()]
    if not queries:
        queries = [re.sub(r"[^\w\s]", " ", narr)[:48].strip()]

    for q in queries[:2]:
        if try_pexels_video(q, out_mp4, width, height, duration, used_urls, api_key=pexels_key):
            return "pexels_video"
        if try_pixabay_video(q, out_mp4, width, height, duration, used_urls, api_key=pixabay_key):
            return "pixabay_video"

    # NASA keyless HD video is phenomenal for space, Earth, solar, physics, rockets, weather!
    if _SPACE_SCIENCE_RE.search(narr + " " + raw_q):
        nasa_terms = []
        # Extract strongest space subject terms for crisp NASA hits
        for kw in [
            ("solar flare", "solar flare sun"),
            ("sun", "sun solar dynamics"),
            ("black hole", "black hole simulation"),
            ("venus", "venus planet"),
            ("jupiter", "jupiter planet"),
            ("mars", "mars planet"),
            ("saturn", "saturn rings"),
            ("moon", "moon orbit"),
            ("earth", "earth orbit iss"),
            ("rocket", "rocket launch"),
            ("galaxy", "galaxy hubble"),
            ("nebula", "nebula webb"),
            ("light", "sunlight earth space"),
            ("photon", "light speed space nasa"),
            ("gravity", "zero gravity iss"),
            ("aurora", "aurora borealis earth iss"),
            ("volcano", "volcano eruption iss earth"),
            ("hurricane", "hurricane eye iss earth"),
            ("lightning", "lightning storm earth iss"),
            ("ocean", "earth ocean orbit nasa"),
            ("glacier", "glacier antarctica nasa"),
        ]:
            if kw[0] in (narr + " " + raw_q).lower():
                nasa_terms.append(kw[1])
        deadline = time.monotonic() + 14.0
        for nq in (nasa_terms + queries)[:2]:
            if time.monotonic() >= deadline:
                break
            if try_nasa_video(nq, out_mp4, width, height, duration, used_urls, deadline=deadline):
                return "nasa_video"

    if allow_archive:
        for q in queries[:1]:
            if try_archive_video(q, out_mp4, width, height, duration, used_urls):
                return "archive_video"

    return None
