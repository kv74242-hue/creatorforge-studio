"""CreatorForge V3 Broadcast Motion Cinema Compositor.

Combines:
  1. Real keyless HD moving video B-roll (NASA Video API, optional Pexels/Pixabay, Internet Archive)
  2. Multi-photo curated collage cards (2-3 unique real photos per scene for Vox/Johnny Harris depth)
  3. Frame-accurate Playwright Chromium HTML5 + CSS3D + SVG rendering (motion_render.html)
     - Alpha-transparent PNG overlay composited cleanly over real moving HD MP4 B-roll when present
     - Full tactile 12fps posterized collage / dossier / split-screen / stat / route graphics otherwise
  4. Event-synced studio SFX choreography (bass drop on hook, whoosh on cuts, shutter on polaroids,
     marker swoosh on highlights, rubber stamp thud, ticks on rolling counters) + cinematic pulsing bed
"""
from __future__ import annotations

import base64
import json
import os
import re
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

from playwright.sync_api import sync_playwright

from .broll_fetcher import fetch_scene_video_broll
from .config import ANIMATIONS_DIR, MUSIC_DIR, SFX_DIR, find_browser_executable, find_ffmpeg
from .jobs import jobs
from .media_tools import probe_media, sanitize_stem, save_media_sidecar
from .realistic_renderer import _try_pexels_photo, _try_wikimedia_photo, _try_wikipedia_lead_photo

_SECONDARY_SUFFIXES = ("detail", "aerial", "night", "history", "interior", "close up", "map", "sunset")
_V4_MUSIC_BEDS = {
    "tense": "cf_bed_tense.ogg",
    "warm": "cf_bed_warm.ogg",
    "cyber": "cf_bed_cyber.ogg",
}


def _file_to_data_uri(path: Path, max_side: int = 1080) -> str:
    if not path.exists() or path.stat().st_size < 400:
        return ""
    try:
        import cv2
        img = cv2.imread(str(path), cv2.IMREAD_COLOR)
        if img is not None:
            h, w = img.shape[:2]
            if max(h, w) > max_side:
                sc = max_side / float(max(h, w))
                img = cv2.resize(img, (max(1, int(w * sc)), max(1, int(h * sc))), interpolation=cv2.INTER_AREA)
            ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 86])
            if ok:
                return f"data:image/jpeg;base64,{base64.b64encode(buf.tobytes()).decode('ascii')}"
    except Exception:
        pass
    ext = path.suffix.lower()
    mime = "image/png" if ext == ".png" else ("image/webp" if ext == ".webp" else "image/jpeg")
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode('ascii')}"


def _image_dhash(img_path: Path) -> int | None:
    """Fast 64-bit difference hash for rejecting near-duplicate photos inside the same collage/split scene."""
    try:
        import cv2
        img = cv2.imread(str(img_path), cv2.IMREAD_GRAYSCALE)
        if img is None:
            return None
        small = cv2.resize(img, (9, 8), interpolation=cv2.INTER_AREA)
        bits = (small[:, 1:] > small[:, :-1]).flatten()
        val = 0
        for b in bits:
            val = (val << 1) | int(bool(b))
        return val
    except Exception:
        return None


def _is_near_duplicate(h1: int | None, h2: int | None, max_dist: int = 10) -> bool:
    if h1 is None or h2 is None:
        return False
    return (h1 ^ h2).bit_count() <= max_dist


def _collect_collage_photos(
    scene: dict[str, Any],
    idx: int,
    work_dir: Path,
    *,
    out_w: int,
    out_h: int,
    used_urls: set[str],
    target_count: int = 2,
) -> list[str]:
    """Fetch 1-2 distinct high-res real photographs for a scene (perceptually deduplicated)."""
    raw_q = scene.get("image_query") or ""
    if isinstance(raw_q, list):
        queries = [str(x).strip() for x in raw_q if str(x).strip()]
    else:
        queries = [x.strip() for x in str(raw_q).split("|") if x.strip()]
    narr = str(scene.get("narration") or scene.get("text") or "").strip()
    if not queries and narr:
        words = [w for w in re.sub(r"[^\w\s]", "", narr).split() if len(w) > 3]
        queries = [" ".join(words[:3])]

    # Build diverse search terms so Photo A and Photo B are genuinely different shots!
    expanded = list(queries)
    if queries:
        base = queries[0]
        expanded.append(f"{base} {_SECONDARY_SUFFIXES[idx % len(_SECONDARY_SUFFIXES)]}")
        core = [w for w in base.split() if len(w) > 2][:2]
        if core:
            expanded.append(" ".join(core))

    out_uris: list[str] = []
    seen_hashes: list[int] = []
    for k in range(target_count):
        img_p = work_dir / f"v3_s{idx + 1:02d}_img{k + 1}.jpg"
        got = False
        q_slice = expanded[k:] + expanded[:k]
        for q in q_slice[:5]:
            if _try_pexels_photo(q, img_p, out_w, out_h, used_urls):
                got = True
            elif k == 0 and _try_wikipedia_lead_photo(q, img_p, used_urls):
                got = True
            elif _try_wikimedia_photo(q, img_p, out_w, out_h, used_urls):
                got = True
            if got:
                dh = _image_dhash(img_p)
                if seen_hashes and any(_is_near_duplicate(dh, prev) for prev in seen_hashes):
                    img_p.unlink(missing_ok=True)
                    got = False
                    continue
                if dh is not None:
                    seen_hashes.append(dh)
                break
        if got and img_p.exists() and img_p.stat().st_size > 8000:
            uri = _file_to_data_uri(img_p)
            if uri:
                out_uris.append(uri)
    return out_uris


def _build_event_sfx_list(scenes: list[dict[str, Any]], total_dur: float) -> list[tuple[Path, float, float]]:
    """Build millisecond-accurate (sfx_path, delay_sec, volume) hits tied to V6 animations.

    Prioritizes structural cues (hook bass drop, finale hit, scene-cut whooshes, stamps, dings)
    over subtle ticks so the 28-event FFmpeg cap never drops important beats on longer videos.
    """
    prioritized: list[tuple[int, float, Path, float]] = []

    def add(name: str, t_sec: float, vol: float, prio: int = 2) -> None:
        p = SFX_DIR / name
        if p.exists() and 0.0 <= t_sec < total_dur:
            prioritized.append((prio, round(t_sec, 3), p, vol))

    for idx, sc in enumerate(scenes):
        st = float(sc.get("start") or 0.0)
        en = float(sc.get("end") or total_dur)
        dur = max(0.4, en - st)
        tpl = str(sc.get("v3_template") or "")

        if idx == 0:
            add("cf_bass_drop.wav", 0.04, 0.58, prio=0)
            add("cf_marker.wav", 0.24, 0.34, prio=1)
        else:
            add("cf_whoosh.wav", max(0.0, st - 0.08), 0.42, prio=0)

        if tpl == "doc_collage":
            add("cf_paper_flip.wav", st + 0.08, 0.34, prio=2)
            add("cf_shutter.wav", st + 0.16, 0.36, prio=1)
            add("cf_shutter.wav", st + 0.46, 0.32, prio=2)
            add("cf_marker.wav", st + 0.62, 0.28, prio=3)
        elif tpl == "dossier_highlight":
            add("cf_paper_flip.wav", st + 0.06, 0.32, prio=2)
            add("cf_marker.wav", st + 0.38, 0.36, prio=2)
            add("cf_stamp.wav", st + 0.98, 0.52, prio=1)
        elif tpl == "news_headline_card":
            add("cf_paper_flip.wav", st + 0.05, 0.34, prio=2)
            add("cf_typewriter.wav", st + 0.22, 0.28, prio=1)
            add("cf_stamp.wav", st + 0.88, 0.48, prio=1)
        elif tpl == "node_network":
            add("cf_pop_ui.wav", st + 0.16, 0.30, prio=1)
            add("cf_pop_ui.wav", st + 0.52, 0.28, prio=2)
            add("cf_pop_ui.wav", st + 0.88, 0.28, prio=2)
            add("cf_ding.wav", st + 1.18, 0.30, prio=2)
        elif tpl == "big_stat_counter":
            for k in range(4):
                add("cf_tick.wav", st + 0.16 + k * 0.16, 0.22, prio=3)
            add("cf_ding.wav", st + 0.92, 0.32, prio=1)
        elif tpl == "split_compare":
            add("cf_shutter.wav", st + 0.18, 0.35, prio=1)
            add("cf_stamp.wav", st + 0.38, 0.38, prio=1)
        elif tpl == "timeline_route":
            add("cf_tick.wav", st + 0.18, 0.24, prio=3)
            add("cf_tick.wav", st + 0.56, 0.24, prio=3)
            add("cf_ding.wav", st + 0.92, 0.28, prio=1)
        elif tpl == "quote_cinematic":
            add("cf_typewriter.wav", st + 0.12, 0.24, prio=1)
            add("cf_typewriter.wav", st + 0.46, 0.20, prio=2)
            add("cf_riser.wav", st + 0.05, 0.20, prio=2)
        elif tpl == "chapter_flip":
            add("cf_glitch.wav", st + 0.02, 0.30, prio=1)
            add("cf_bass_drop.wav", st + 0.06, 0.44, prio=0)
        elif tpl == "checklist_reveal":
            add("cf_pop_ui.wav", st + 0.20, 0.30, prio=1)
            add("cf_pop_ui.wav", st + 0.62, 0.30, prio=2)
            add("cf_pop_ui.wav", st + 1.04, 0.30, prio=2)
        elif tpl == "finale_punch":
            add("cf_bass_drop.wav", st + 0.04, 0.48, prio=0)
            add("cf_ding.wav", st + 0.35, 0.34, prio=1)

        # Subtle mid-scene retention interrupt ping on longer beats
        if dur > 2.8:
            add("cf_tick.wav", st + dur * 0.48, 0.16, prio=4)

    # Keep highest-priority 28 hits, then re-sort chronologically for clean FFmpeg graph
    prioritized.sort(key=lambda item: (item[0], item[1]))
    kept = prioritized[:28]
    kept.sort(key=lambda item: item[1])
    return [(p, t_sec, vol) for _, t_sec, p, vol in kept]


def _build_base_video_track(
    scenes: list[dict[str, Any]],
    scene_videos: dict[int, Path],
    *,
    out_w: int,
    out_h: int,
    fps: int,
    total_dur: float,
    work_dir: Path,
) -> Path | None:
    """Concatenate moving HD B-roll clips (or dark matte gaps for photo-collage scenes) into a single base track."""
    if not scene_videos:
        return None
    ff = find_ffmpeg()
    seg_paths: list[Path] = []
    for idx, sc in enumerate(scenes):
        st = float(sc.get("start") or 0.0)
        en = float(sc.get("end") or total_dur)
        dur = max(0.2, en - st)
        seg_out = work_dir / f"v3_bg_{idx + 1:02d}.mp4"
        if idx in scene_videos and scene_videos[idx].exists():
            seg_paths.append(scene_videos[idx])
        else:
            subprocess.run(
                [
                    ff, "-y", "-v", "error",
                    "-f", "lavfi", "-i", f"color=c=#07090b:s={out_w}x{out_h}:r={fps}:d={dur:.3f}",
                    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "24", "-pix_fmt", "yuv420p",
                    str(seg_out),
                ],
                check=True,
                timeout=30,
            )
            seg_paths.append(seg_out)

    concat_txt = work_dir / "v3_bg_concat.txt"
    concat_txt.write_text("\n".join(f"file '{p.as_posix()}'" for p in seg_paths), encoding="utf-8")
    merged_bg = work_dir / "v3_bg_master.mp4"
    subprocess.run(
        [
            ff, "-y", "-v", "error",
            "-f", "concat", "-safe", "0", "-i", str(concat_txt),
            "-t", f"{total_dur:.3f}",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
            str(merged_bg),
        ],
        check=True,
        timeout=90,
    )
    return merged_bg


def render_motion_v3_pipeline(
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
    music_bed: str,
    server_port: int,
    work_dir: Path,
    caption_preset: str = "volt_cinema",
    caption_overrides: dict[str, Any] | None = None,
    reference_image_path: Path | None = None,
    pexels_key: str = "",
    pixabay_key: str = "",
    allow_archive_broll: bool = False,
) -> dict[str, Any]:
    """Render a full CreatorForge V4 broadcast motion video (parallel B-roll + 10 HTML5/CSS3D/SVG templates + studio audio)."""
    browser_exe = find_browser_executable()
    if not browser_exe:
        raise RuntimeError("No Chromium/Chrome executable found for V4 Motion rendering.")

    used_urls: set[str] = set()
    url_lock = threading.Lock()
    scene_videos: dict[int, Path] = {}
    sources: list[str] = [""] * len(scenes)
    eff_pexels = pexels_key or os.environ.get("PEXELS_API_KEY", "")
    eff_pixabay = pixabay_key or os.environ.get("PIXABAY_API_KEY", "")

    # Step 1: Parallel B-roll & multi-photo curated collage sourcing (3-4x faster!)
    # Skip heavy NASA MP4 download/transcode spikes on <=1GB cloud containers unless Pexels/Pixabay key is configured
    allow_remote_video = bool(eff_pexels or eff_pixabay) or (sys.platform == "win32") or (os.environ.get("CREATORFORGE_ENABLE_NASA_BROLL", "").strip() == "1")
    jobs.update(job_id, progress=26, message=f"Sourcing B-roll & visuals in parallel ({len(scenes)} scenes)...")

    def _source_one(i: int, sc: dict[str, Any]) -> tuple[int, Path | None, bool, str, list[str]]:
        dur = max(0.5, float(sc.get("end") or total_dur) - float(sc.get("start") or 0.0))
        vid_out = work_dir / f"v3_broll_{i + 1:02d}.mp4"
        local_used: set[str] = set()
        vid_src = (
            fetch_scene_video_broll(
                sc, vid_out,
                width=out_w, height=out_h, duration=dur,
                used_urls=local_used,
                pexels_key=eff_pexels,
                pixabay_key=eff_pixabay,
                allow_archive=allow_archive_broll,
            )
            if allow_remote_video
            else None
        )
        with url_lock:
            used_urls.update(local_used)
            snapshot = set(used_urls)
        if vid_src and vid_out.exists():
            imgs = _collect_collage_photos(sc, i, work_dir, out_w=out_w, out_h=out_h, used_urls=snapshot, target_count=1)
            with url_lock:
                used_urls.update(snapshot)
            return i, vid_out, True, vid_src, imgs
        imgs = _collect_collage_photos(sc, i, work_dir, out_w=out_w, out_h=out_h, used_urls=snapshot, target_count=2)
        with url_lock:
            used_urls.update(snapshot)
        return i, None, False, f"collage:{len(imgs)}_photos", imgs

    done_cnt = 0
    # Use 2 workers on Linux containers so FastAPI's event loop stays responsive on 1-2 vCPU hosts
    max_w = min(4 if sys.platform == "win32" else 2, max(1, len(scenes)))
    with ThreadPoolExecutor(max_workers=max_w) as ex:
        futs = [ex.submit(_source_one, i, sc) for i, sc in enumerate(scenes)]
        for fut in as_completed(futs):
            idx_r, vid_p, has_vid, src_tag, imgs = fut.result()
            sc = scenes[idx_r]
            if has_vid and vid_p:
                scene_videos[idx_r] = vid_p
            sc["has_video_bg"] = has_vid
            sc["media_images"] = imgs
            sc["visual_source"] = src_tag
            sources[idx_r] = src_tag
            done_cnt += 1
            pct = 26 + int((done_cnt / max(1, len(scenes))) * 20)
            jobs.update(job_id, progress=pct, message=f"Sourced visuals {done_cnt}/{len(scenes)}...")

    if scenes and reference_image_path and reference_image_path.exists():
        ref_uri = _file_to_data_uri(reference_image_path)
        if ref_uri:
            scenes[0]["media_images"] = [ref_uri] + (scenes[0].get("media_images") or [])[:1]

    # Step 2: Persist V4 storyboard with exact word-level timestamps, caption preset & 10 unique templates
    v3_sb = {
        **storyboard,
        "duration": total_dur,
        "scenes": scenes,
        "words": words if add_captions else [],
        "show_captions": bool(add_captions),
        "caption_preset": caption_preset or "volt_cinema",
        "caption_overrides": caption_overrides or {},
    }
    sb_path = work_dir / "v3_storyboard.json"
    sb_path.write_text(json.dumps(v3_sb), encoding="utf-8")

    # Pre-assign template names deterministically across 12 viral templates (zero back-to-back repeats!)
    pool = [
        "doc_collage", "news_headline_card", "node_network", "dossier_highlight",
        "timeline_route", "split_compare", "quote_cinematic", "checklist_reveal",
        "chapter_flip", "big_stat_counter",
    ]
    last_tpl = ""
    used_tpls: set[str] = set()
    for i, sc in enumerate(scenes):
        if sc.get("v3_template"):
            last_tpl = str(sc["v3_template"])
            used_tpls.add(last_tpl)
            continue
        txt = re.sub(r"^\s*(?:fact|number|reason|rule|step|myth|tip|point)\s*#?\d+\s*[:.)\-–—]\s*", "", str(sc.get("narration") or sc.get("text") or ""), flags=re.I)
        has_stat = bool(re.search(r"\d+(?:[.,]\d+)?\s*(?:%|×|x\b|°[CF]|km/h|mi/h|m/s|km|mph|min|million|billion|thousand|years?|times)", txt, re.I))
        if i == 0:
            tpl = "hook_slam"
        elif i == len(scenes) - 1 and len(scenes) >= 4:
            tpl = "finale_punch"
        else:
            preferred: list[str] = []
            if has_stat:
                preferred.append("big_stat_counter")
            if re.search(r"\b(breaking|news|headline|announced|published|paper|journal|white paper|press|crash|surge|record|launched|released)\b", txt, re.I):
                preferred.append("news_headline_card")
            if re.search(r"\b(network|connect\w*|system|chain|blockchain|internet|brain|neuron\w*|ecosystem|algorithm|protocol|nodes?|links?|works? together|decentralized|powered by)\b", txt, re.I):
                preferred.append("node_network")
            if re.search(r"\b(three|3|rules?|reasons?|steps?|tips?|ways?|things?|secrets?)\b", txt, re.I):
                preferred.append("checklist_reveal")
            if re.search(r"\b(quote|said|told|truth is|realize|remember|lesson|turns out)\b", txt, re.I):
                preferred.append("quote_cinematic")
            if re.search(r"\b(secret|hidden|truth|shocking|proof|fact|scientist|discovered|report|study|banned|myth|still stands|concrete|engineers?|survive\w*)\b", txt, re.I):
                preferred.append("dossier_highlight")
            if re.search(r"\b(first|then|next|travel|path|route|year|century|km|miles|steps?|phase|timeline|history|map|spread|roads?|across|built)\b", txt, re.I):
                preferred.append("timeline_route")
            if re.search(r"\b(vs|versus|compare|instead|but|however|while|unlike|modern|ancient|today|then|now)\b", txt, re.I):
                preferred.append("split_compare")
            if i == len(scenes) // 2 and len(scenes) >= 6:
                preferred.append("chapter_flip")
            if len(sc.get("media_images") or []) >= 2:
                preferred.append("doc_collage")

            candidates = [p for p in preferred + pool if p != last_tpl and (p != "big_stat_counter" or has_stat)]
            unused = [p for p in candidates if p not in used_tpls]
            tpl = unused[0] if unused else (candidates[0] if candidates else "doc_collage")
        sc["v3_template"] = tpl
        last_tpl = tpl
        used_tpls.add(tpl)
    v3_sb["scenes"] = scenes
    sb_path.write_text(json.dumps(v3_sb), encoding="utf-8")

    # Step 3: Build base moving HD B-roll video track (if any scene has real video footage)
    has_any_video_bg = bool(scene_videos)
    bg_master = _build_base_video_track(
        scenes, scene_videos,
        out_w=out_w, out_h=out_h, fps=fps, total_dur=total_dur, work_dir=work_dir,
    )

    # Step 4: Build event-synced SFX + cinematic pulsing underscore + FFmpeg composite command
    low_mem = (sys.platform != "win32") or (os.environ.get("CREATORFORGE_LOW_MEM", "").strip() == "1")
    cap_w = max(360, (out_w // 2) // 2 * 2) if (low_mem and max(out_w, out_h) > 960) else out_w
    cap_h = max(360, (out_h // 2) // 2 * 2) if (low_mem and max(out_w, out_h) > 960) else out_h
    cap_fps = min(fps, 12) if low_mem else fps

    sfx_events = _build_event_sfx_list(scenes, total_dur)
    total_frames = max(1, int(round(total_dur * cap_fps)))
    slug = sanitize_stem(storyboard.get("title") or "motion_v3")
    final_mp4 = ANIMATIONS_DIR / f"{slug}_{job_id}.mp4"
    ff_log = work_dir / "ffmpeg_v3.log"
    ff = find_ffmpeg()

    inputs: list[str] = []
    use_disk_frames = bool(low_mem)
    frames_dir = work_dir / "v5_frames"
    frame_ext = "png" if (has_any_video_bg and bg_master) else "jpg"
    if has_any_video_bg and bg_master:
        # 0: moving B-roll base MP4, 1: Chromium RGBA PNG overlay, 2: voiceover WAV
        inputs += ["-i", str(bg_master)]
        if use_disk_frames:
            inputs += ["-framerate", str(cap_fps), "-i", str(frames_dir / f"f_%05d.{frame_ext}")]
        else:
            inputs += ["-f", "image2pipe", "-framerate", str(cap_fps), "-c:v", "png", "-i", "-"]
        vo_idx = 2
    else:
        # 0: Chromium JPEG full-frame stream, 1: voiceover WAV
        if use_disk_frames:
            inputs += ["-framerate", str(cap_fps), "-i", str(frames_dir / f"f_%05d.{frame_ext}")]
        else:
            inputs += ["-f", "image2pipe", "-framerate", str(cap_fps), "-c:v", "mjpeg", "-i", "-"]
        vo_idx = 1
    inputs += ["-i", str(vo_wav)]

    sfx_filters: list[str] = []
    sfx_labels: list[str] = []
    in_idx = vo_idx + 1
    for s_i, (sp, delay_s, vol) in enumerate(sfx_events):
        delay_ms = max(0, int(round(delay_s * 1000)))
        inputs += ["-i", str(sp)]
        sfx_filters.append(f"[{in_idx}:a]aresample=48000,aformat=channel_layouts=stereo,volume={vol:.2f},adelay={delay_ms}|{delay_ms}[sx{s_i}]")
        sfx_labels.append(f"[sx{s_i}]")
        in_idx += 1

    bed_name = _V4_MUSIC_BEDS.get(music_bed, "")
    bed_path = (MUSIC_DIR / bed_name) if bed_name else None
    has_bed_file = bool(bed_path and bed_path.exists())
    bgm_idx: int | None = None
    if has_bed_file and bed_path:
        bgm_idx = in_idx
        inputs += ["-stream_loop", "-1", "-i", str(bed_path)]
        in_idx += 1

    fc: list[str] = []
    scale_expr = f"scale={out_w}:{out_h}:flags=lanczos," if (cap_w != out_w or cap_h != out_h) else ""
    if has_any_video_bg and bg_master:
        fc.append("[0:v]eq=contrast=1.08:saturation=1.14:brightness=-0.04,setsar=1[bgv]")
        fc.append(f"[bgv][1:v]overlay=0:0:shortest=1:format=auto,{scale_expr}unsharp=3:3:0.35,setsar=1[vout]")
    else:
        fc.append(f"[0:v]{scale_expr}fps={fps},unsharp=3:3:0.35,setsar=1[vout]")

    # Punchy broadcast vocal chain
    vo_chain = (
        f"[{vo_idx}:a]aresample=48000,aformat=channel_layouts=stereo,"
        "highpass=f=85,equalizer=f=180:t=q:w=1.1:g=2.2,equalizer=f=3200:t=q:w=1.2:g=2.6,"
        "equalizer=f=6800:t=q:w=1.4:g=1.4,"
        "acompressor=threshold=-20dB:ratio=2.8:attack=10:release=120,"
        "loudnorm=I=-15.5:TP=-1.4:LRA=6,aresample=48000"
    )
    has_beds = bool(sfx_labels) or has_bed_file or (music_bed in ("warm", "tense", "cyber"))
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

    if bgm_idx is not None:
        fc.append(
            f"[{bgm_idx}:a]aresample=48000,aformat=channel_layouts=stereo,"
            f"atrim=duration={total_dur:.3f},volume=0.16,"
            f"afade=t=in:st=0:d=0.45,afade=t=out:st={max(0, total_dur - 0.8):.3f}:d=0.8[bgm]"
        )
        mix_sources.append("[bgm]")
    elif music_bed in ("warm", "tense", "cyber"):
        expr = "0.14*sin(2*PI*110*t)*(0.55+0.45*sin(2*PI*0.35*t))+0.08*sin(2*PI*220*t)*exp(-6.5*mod(t,0.50))"
        fc.append(
            f"aevalsrc='{expr}':s=48000:d={total_dur:.3f},lowpass=f=880,"
            f"aformat=channel_layouts=stereo,volume=0.07,afade=t=in:st=0:d=0.45,afade=t=out:st={max(0, total_dur - 0.8):.3f}:d=0.8[bgm]"
        )
        mix_sources.append("[bgm]")

    if len(mix_sources) > 1:
        beds = mix_sources[1:]
        if len(beds) == 1:
            fc.append(f"{beds[0]}[vo_sc]sidechaincompress=threshold=0.025:ratio=3.5:attack=12:release=200[bed_duck]")
        else:
            fc.append(f"{''.join(beds)}amix=inputs={len(beds)}:duration=longest:normalize=0[bed_mix]")
            fc.append("[bed_mix][vo_sc]sidechaincompress=threshold=0.025:ratio=3.5:attack=12:release=200[bed_duck]")
        fc.append(f"[vo_mix][bed_duck]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.95,atrim=duration={total_dur:.3f}[aout]")
    else:
        fc.append(f"[vo_mix]atrim=duration={total_dur:.3f}[aout]")

    ff_cmd = [
        ff, "-y", "-v", "error",
        *inputs,
        "-filter_complex", ";".join(fc),
        "-map", "[vout]", "-map", "[aout]",
        "-c:v", "libx264", "-preset", "fast" if sys.platform == "win32" else "veryfast", "-crf", "17" if sys.platform == "win32" else "20", "-threads", "0" if sys.platform == "win32" else "2", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-movflags", "+faststart",
        str(final_mp4),
    ]

    if use_disk_frames:
        # Two-phase sequential cloud render: capture JPEGs -> CLOSE CHROMIUM (-320MB RAM!) -> encode via FFmpeg
        import gc
        import shutil
        if frames_dir.exists():
            shutil.rmtree(frames_dir, ignore_errors=True)
        frames_dir.mkdir(parents=True, exist_ok=True)
        try:
            with sync_playwright() as p:
                gl_args = (
                    ["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist", "--no-sandbox"]
                    if sys.platform == "win32"
                    else ["--disable-dev-shm-usage", "--no-sandbox", "--disable-gpu", "--renderer-process-limit=1", "--js-flags=--max-old-space-size=192"]
                )
                browser = p.chromium.launch(executable_path=browser_exe, headless=True, args=gl_args)
                page = browser.new_page(viewport={"width": cap_w, "height": cap_h}, device_scale_factor=1)
                page_errors: list[str] = []
                page.on("pageerror", lambda err: page_errors.append(str(err)))
                fast_q = "&fast=1" if low_mem else ""
                page.goto(f"http://127.0.0.1:{server_port}/motion_render.html?sb=/media/temp/anim_{job_id}/v3_storyboard.json&w={cap_w}&h={cap_h}{fast_q}")
                page.wait_for_function("() => window.MOTION_V3_READY === true", timeout=25000)
                if page_errors:
                    raise RuntimeError(f"Motion V5 page error: {page_errors[0]}")
                for fn in range(total_frames):
                    t = fn / cap_fps
                    page.evaluate("(t) => window.renderAt(t)", t)
                    ss_kwargs = (
                        {"type": "png", "omit_background": True, "animations": "allow", "timeout": 60000}
                        if (has_any_video_bg and bg_master)
                        else {"type": "jpeg", "quality": 86, "omit_background": False, "animations": "allow", "timeout": 60000}
                    )
                    try:
                        buf = page.screenshot(**ss_kwargs)
                    except Exception:
                        page.wait_for_timeout(120)
                        buf = page.screenshot(**ss_kwargs)
                    (frames_dir / f"f_{fn:05d}.{frame_ext}").write_bytes(buf)
                    if fn % max(1, cap_fps * 2) == 0:
                        pct = 48 + int((fn / total_frames) * 34)
                        jobs.update(job_id, progress=pct, message=f"Capturing V5 frames ({fn}/{total_frames})...")
                browser.close()
            gc.collect()
            jobs.update(job_id, progress=85, message="Encoding final 1080p MP4 with FFmpeg...")
            with ff_log.open("w", encoding="utf-8", errors="ignore") as log_fh:
                proc = subprocess.run(ff_cmd, stderr=log_fh, timeout=240)
            if proc.returncode != 0:
                err = ff_log.read_text(encoding="utf-8", errors="ignore") if ff_log.exists() else ""
                raise RuntimeError(f"Motion V5 FFmpeg render failed: {err[-1000:]}")
        finally:
            shutil.rmtree(frames_dir, ignore_errors=True)
    else:
        log_fh = ff_log.open("w", encoding="utf-8", errors="ignore")
        ff_proc = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE, stderr=log_fh)
        try:
            with sync_playwright() as p:
                gl_args = (
                    ["--use-gl=angle", "--use-angle=d3d11", "--ignore-gpu-blocklist", "--no-sandbox"]
                    if sys.platform == "win32"
                    else ["--disable-dev-shm-usage", "--no-sandbox", "--disable-gpu", "--renderer-process-limit=1", "--js-flags=--max-old-space-size=256"]
                )
                browser = p.chromium.launch(executable_path=browser_exe, headless=True, args=gl_args)
                page = browser.new_page(viewport={"width": cap_w, "height": cap_h}, device_scale_factor=1)
                page_errors: list[str] = []
                page.on("pageerror", lambda err: page_errors.append(str(err)))
                fast_q = "&fast=1" if low_mem else ""
                page.goto(f"http://127.0.0.1:{server_port}/motion_render.html?sb=/media/temp/anim_{job_id}/v3_storyboard.json&w={cap_w}&h={cap_h}{fast_q}")
                page.wait_for_function("() => window.MOTION_V3_READY === true", timeout=25000)
                if page_errors:
                    raise RuntimeError(f"Motion V3 page error: {page_errors[0]}")

                for fn in range(total_frames):
                    t = fn / cap_fps
                    page.evaluate("(t) => window.renderAt(t)", t)
                    assert ff_proc.stdin is not None
                    ss_kwargs = (
                        {"type": "png", "omit_background": True, "animations": "allow", "timeout": 60000}
                        if (has_any_video_bg and bg_master)
                        else {"type": "jpeg", "quality": 88 if low_mem else 92, "omit_background": False, "animations": "allow", "timeout": 60000}
                    )
                    try:
                        buf = page.screenshot(**ss_kwargs)
                    except Exception:
                        page.wait_for_timeout(120)
                        buf = page.screenshot(**ss_kwargs)
                    ff_proc.stdin.write(buf)
                    if fn % max(1, cap_fps * 2) == 0:
                        pct = 48 + int((fn / total_frames) * 46)
                        jobs.update(job_id, progress=pct, message=f"Compositing V5 Motion frames ({fn}/{total_frames})...")
                browser.close()
        finally:
            if ff_proc.stdin:
                ff_proc.stdin.close()
            ret = ff_proc.wait()
            log_fh.close()
            if ret != 0:
                err = ff_log.read_text(encoding="utf-8", errors="ignore") if ff_log.exists() else ""
                raise RuntimeError(f"Motion V3 FFmpeg render failed: {err[-1000:]}")

    from .optimizer import audit_rendered_video
    audit = audit_rendered_video(final_mp4, storyboard=storyboard)
    res = probe_media(final_mp4)
    res["url"] = f"/media/animations/{final_mp4.name}"
    res["storyboard"] = storyboard
    res["sources"] = sources
    res["engine"] = "motion_v6"
    res["quality"] = {
        "score": audit["score"],
        "trials": 1,
        "engine": "motion_v6",
        "video_broll_scenes": len(scene_videos),
        "total_scenes": len(scenes),
        "templates": [s.get("v3_template") for s in scenes],
        "music_bed": music_bed,
        "refinements": [],
        "lufs": audit["lufs"],
        "peak_db": audit["peak_db"],
        "min_motion": audit["min_motion"],
    }
    sidecar = save_media_sidecar(final_mp4, quality=res["quality"], words=words)
    if sidecar.get("srt_url"):
        res["srt_url"] = sidecar["srt_url"]
    return res
