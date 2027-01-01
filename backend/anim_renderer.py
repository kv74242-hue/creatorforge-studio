import base64
import json
import os
import re
import shutil
import subprocess
import sys
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any

from playwright.sync_api import sync_playwright

from .config import ANIMATIONS_DIR, SFX_DIR, TEMP_DIR, find_browser_executable, find_ffmpeg
from .jobs import jobs
from .media_tools import generate_ass_captions, probe_media, release_whisper_model, sanitize_stem, save_media_sidecar, transcribe_media
from .optimizer import audit_rendered_video, mutate_storyboard_for_quality
from .story_compiler import SFX_MAP
from .tts_tools import synthesize_line


def align_whisper_words_to_script(
    raw_words: list[dict[str, Any]],
    script_tokens: list[str],
) -> tuple[list[dict[str, Any]], dict[int, int]]:
    """Align Whisper tokens to narration script and strip trailing Whisper outro hallucinations."""
    s_to_w: dict[int, int] = {}
    if not raw_words or not script_tokens:
        return raw_words, s_to_w
    norm_w = [re.sub(r"[^\w]", "", str(w.get("word", "")).lower()) for w in raw_words]
    norm_s = [re.sub(r"[^\w]", "", t.lower()) for t in script_tokens]
    sm = SequenceMatcher(None, norm_w, norm_s)
    last_matched_i = 0
    drop_indices: set[int] = set()
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        span_w, span_s = max(1, i2 - i1), max(1, j2 - j1)
        for k in range(j2 - j1):
            s_to_w[j1 + k] = min(len(raw_words) - 1, i1 + int(k * span_w / span_s))
        if tag == "equal" and i2 > i1 and j2 > j1:
            last_matched_i = max(last_matched_i, i2)
        elif tag == "replace" and i2 > i1 and j2 > j1:
            last_matched_i = max(last_matched_i, min(i2, i1 + (j2 - j1) + 1))
        elif tag == "delete":
            for di in range(i1, i2):
                dur_w = float(raw_words[di].get("end", 0.0)) - float(raw_words[di].get("start", 0.0))
                if dur_w <= 0.38:
                    drop_indices.add(di)
        if tag in ("equal", "replace") and (i2 - i1) == (j2 - j1):
            for k in range(i2 - i1):
                raw_words[i1 + k]["word"] = script_tokens[j1 + k]
    if last_matched_i > 0:
        kept: list[dict[str, Any]] = []
        old_to_new: dict[int, int] = {}
        for idx, w in enumerate(raw_words[:last_matched_i]):
            if idx in drop_indices:
                continue
            old_to_new[idx] = len(kept)
            kept.append(w)
        if kept:
            raw_words = kept
            s_to_w = {k: min(len(raw_words) - 1, old_to_new.get(v, len(raw_words) - 1)) for k, v in s_to_w.items()}
    return raw_words, s_to_w


def _capture_and_mux_pass(
    job_id: str,
    *,
    pass_idx: int,
    storyboard: dict[str, Any],
    vo_wav: Path,
    words: list[dict[str, Any]],
    total_dur: float,
    out_w: int,
    out_h: int,
    cap_w: int,
    cap_h: int,
    fps: int,
    add_captions: bool,
    caption_preset: str,
    caption_overrides: dict[str, Any] | None,
    music_bed: str = "none",
    server_port: int,
    work_dir: Path,
    out_mp4: Path,
) -> None:
    sb_file = work_dir / "storyboard.json"
    sb_file.write_text(json.dumps(storyboard, indent=2), encoding="utf-8")

    ass_path: Path | None = None
    if add_captions and words:
        ass_path = work_dir / f"captions_p{pass_idx}.ass"
        generate_ass_captions(
            words,
            total_dur,
            ass_path,
            preset_id=caption_preset,
            play_res_x=out_w,
            play_res_y=out_h,
            overrides=caption_overrides,
        )

    browser_exe = find_browser_executable()
    if not browser_exe:
        raise RuntimeError("No Chrome or Edge executable found on PC for animation rendering.")

    total_frames = max(1, int(round(total_dur * fps)))

    # Build SFX + voiceover + caption + scale filter graph for single-pass encoding
    sfx_inputs: list[str] = []
    sfx_filters: list[str] = []
    sfx_labels: list[str] = []
    in_idx = 2
    for s_idx, s in enumerate(storyboard.get("scenes") or []):
        sfx_name = s.get("sfx_file") or SFX_MAP.get(s.get("sfx", ""), "")
        sfx_path = SFX_DIR / sfx_name if sfx_name else None
        if sfx_path and sfx_path.exists():
            delay_ms = max(0, int(round((float(s["start"]) + 0.12) * 1000)))
            sfx_inputs += ["-i", str(sfx_path)]
            sfx_filters.append(f"[{in_idx}:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.55,adelay={delay_ms}|{delay_ms}[sx{s_idx}]")
            sfx_labels.append(f"[sx{s_idx}]")
            in_idx += 1

    v_steps: list[str] = []
    if cap_w != out_w or cap_h != out_h:
        v_steps.append(f"scale={out_w}:{out_h}:flags=lanczos")
    # Studio finishing grade for Three.js / 2D renders (richer contrast, micro-sharpness, subtle vignette & fine film grain)
    v_steps.append("eq=contrast=1.08:saturation=1.12:gamma=0.97,unsharp=3:3:0.50,vignette=PI/5.6,noise=alls=2:allf=t")
    v_steps.append("setsar=1")
    if ass_path and ass_path.exists():
        from .config import STATIC_DIR
        ass_esc = str(ass_path).replace("\\", "/").replace(":", "\\:")
        f_dir = STATIC_DIR / "fonts"
        fonts_opt = f":fontsdir='{str(f_dir).replace(chr(92), '/').replace(':', chr(92) + ':')}'" if f_dir.exists() else ""
        v_steps.append(f"ass='{ass_esc}'{fonts_opt}")
    fc: list[str] = [f"[0:v]{','.join(v_steps)}[vout]"]

    has_beds = bool(sfx_labels) or (music_bed in ("warm", "tense"))
    vo_chain = "[1:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=80,equalizer=f=185:t=q:w=1.1:g=2.0,equalizer=f=3000:t=q:w=1.2:g=2.2,equalizer=f=6500:t=q:w=1.4:g=1.2,acompressor=threshold=-20dB:ratio=2.4:attack=12:release=140,loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000"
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
        # Multi-harmonic storytelling marimba pluck + warm sub pad (matches @ricksclips3000 underscore)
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
            f"aformat=channel_layouts=stereo,volume=0.052,afade=t=in:st=0:d=0.45,afade=t=out:st={max(0, total_dur-0.7):.3f}:d=0.7[bgm]"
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

    ff_log = work_dir / f"ffmpeg_p{pass_idx}.log"
    ff_cmd = [
        find_ffmpeg(), "-y", "-v", "error",
        "-f", "image2pipe",
        "-framerate", str(fps),
        "-c:v", "mjpeg",
        "-i", "-",
        "-i", str(vo_wav),
        *sfx_inputs,
        "-filter_complex", ";".join(fc),
        "-map", "[vout]",
        "-map", "[aout]",
        "-c:v", "libx264", "-preset", "fast", "-crf", "18", "-threads", "0", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-movflags", "+faststart",
        str(out_mp4),
    ]
    log_fh = ff_log.open("w", encoding="utf-8", errors="ignore")
    ff_proc = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE, stderr=log_fh)

    render_err: Exception | None = None
    try:
        with sync_playwright() as p:
            gl_args = (
                ["--use-gl=angle", "--use-angle=d3d11", "--enable-webgl", "--enable-gpu", "--ignore-gpu-blocklist", "--no-sandbox"]
                if sys.platform == "win32"
                else ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage", "--no-sandbox"]
            )
            browser = p.chromium.launch(
                executable_path=browser_exe,
                headless=True,
                args=gl_args,
            )
            page = browser.new_page(viewport={"width": cap_w, "height": cap_h}, device_scale_factor=1)
            page_errors: list[str] = []
            page.on("pageerror", lambda err: page_errors.append(str(err)))
            page.goto(f"http://127.0.0.1:{server_port}/render.html?sb=/media/temp/anim_{job_id}/storyboard.json&w={cap_w}&h={cap_h}")
            page.wait_for_function("() => window.RENDER_READY === true", timeout=20000)
            if page_errors:
                raise RuntimeError(f"Renderer page error: {page_errors[0]}")

            base_pct = 32 if pass_idx == 1 else 70
            span_pct = 54 if pass_idx == 1 else 22
            for fn in range(total_frames):
                t = fn / fps
                b64 = page.evaluate("(t) => window.renderGrab ? window.renderGrab(t, 0.92) : null", t)
                if b64:
                    jpg_bytes = base64.b64decode(b64)
                else:
                    page.evaluate("(t) => window.renderAt(t)", t)
                    jpg_bytes = page.screenshot(type="jpeg", quality=92, clip={"x": 0, "y": 0, "width": cap_w, "height": cap_h})
                assert ff_proc.stdin is not None
                ff_proc.stdin.write(jpg_bytes)
                if fn % max(1, fps) == 0:
                    pct = base_pct + int((fn / total_frames) * span_pct)
                    label = "Rendering video" if pass_idx == 1 else "Refinement pass"
                    jobs.update(job_id, progress=pct, message=f"{label} ({fn}/{total_frames})...")

            browser.close()
    except Exception as exc:
        render_err = exc
        raise
    finally:
        if ff_proc.stdin:
            ff_proc.stdin.close()
        ret = ff_proc.wait()
        log_fh.close()
        if ret != 0 and render_err is None:
            stderr_out = ff_log.read_text(encoding="utf-8", errors="ignore") if ff_log.exists() else ""
            raise RuntimeError(f"Single-pass FFmpeg render failed: {stderr_out[-800:]}")


def render_animation_job(
    job_id: str,
    *,
    storyboard: dict[str, Any],
    voice: str = "en-US-AndrewNeural",
    voice_rate: int = 4,
    custom_audio_path: Path | None = None,
    add_captions: bool = True,
    caption_preset: str = "hormozi",
    caption_overrides: dict[str, Any] | None = None,
    music_bed: str = "warm",
    auto_optimize: bool = True,
    server_port: int = 8765,
    byok: dict[str, str] | None = None,
    reference_image_path: Path | None = None,
) -> dict[str, Any]:
    """Synthesize voiceover, align scenes, run Chrome render + ML/Vision hit-and-trial quality critic."""
    scenes = storyboard.get("scenes") or []
    if not scenes:
        raise ValueError("Storyboard has no scenes.")

    work_dir = TEMP_DIR / f"anim_{job_id}"
    work_dir.mkdir(parents=True, exist_ok=True)
    try:
        return _execute_render_animation_job(
            job_id,
            work_dir=work_dir,
            storyboard=storyboard,
            scenes=scenes,
            voice=voice,
            voice_rate=voice_rate,
            custom_audio_path=custom_audio_path,
            add_captions=add_captions,
            caption_preset=caption_preset,
            caption_overrides=caption_overrides,
            music_bed=music_bed,
            auto_optimize=auto_optimize,
            server_port=server_port,
            byok=byok,
            reference_image_path=reference_image_path,
        )
    finally:
        if os.environ.get("CREATORFORGE_KEEP_TEMP") != "1":
            shutil.rmtree(work_dir, ignore_errors=True)


def _execute_render_animation_job(
    job_id: str,
    *,
    work_dir: Path,
    storyboard: dict[str, Any],
    scenes: list[dict[str, Any]],
    voice: str,
    voice_rate: int,
    custom_audio_path: Path | None,
    add_captions: bool,
    caption_preset: str,
    caption_overrides: dict[str, Any] | None,
    music_bed: str,
    auto_optimize: bool,
    server_port: int,
    byok: dict[str, str] | None = None,
    reference_image_path: Path | None = None,
) -> dict[str, Any]:
    fps = int(storyboard.get("fps") or 24)
    aspect = storyboard.get("aspect") or "9:16"
    out_w, out_h = (1080, 1920) if aspect == "9:16" else (1920, 1080)
    if os.environ.get("CREATORFORGE_NATIVE_CAPTURE") == "1":
        cap_w, cap_h = out_w, out_h
    else:
        cap_w, cap_h = (720, 1280) if aspect == "9:16" else (1280, 720)

    # Step 1: Voiceover synthesis & exact scene timing alignment
    vo_wav = work_dir / "vo_master.wav"
    if custom_audio_path and custom_audio_path.exists():
        jobs.update(job_id, progress=12, message="Preparing uploaded voiceover...")
        subprocess.run(
            [find_ffmpeg(), "-y", "-v", "error", "-i", str(custom_audio_path), "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(vo_wav)],
            check=True,
        )
        total_dur = probe_media(vo_wav)["duration"]
        orig_dur = sum(float(s.get("duration") or 3.0) for s in scenes) or 1.0
        cursor = 0.0
        for s in scenes:
            d = round(float(s.get("duration") or 3.0) * (total_dur / orig_dur), 3)
            s["start"] = round(cursor, 3)
            s["duration"] = d
            cursor += d
            s["end"] = round(cursor, 3)
    else:
        jobs.update(job_id, progress=10, message="Synthesizing continuous neural voiceover (Edge TTS)...")
        scene_texts = [str(s.get("narration") or s.get("text") or "").strip() for s in scenes]
        full_script = " ".join(t for t in scene_texts if t).strip() or "Hello."
        raw_vo = work_dir / "vo_raw.wav"
        synthesize_line(full_script, raw_vo, voice=voice, rate_pct=voice_rate)

        # Match @ricksclips3000 natural warm baritone (~180Hz) while preserving bright consonants
        is_rick_andrew = (storyboard.get("style") == "rick_2d") and ("andrew" in (voice or "").lower())
        vo_filter = (
            "aresample=48000,asetrate=48000*0.91,aresample=48000,atempo=1.0989,"
            "silenceremove=stop_periods=-1:stop_duration=0.11:stop_threshold=-44dB"
            if is_rick_andrew
            else "silenceremove=stop_periods=-1:stop_duration=0.11:stop_threshold=-44dB"
        )
        subprocess.run(
            [
                find_ffmpeg(), "-y", "-v", "error", "-i", str(raw_vo),
                "-af", vo_filter,
                "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(vo_wav),
            ],
            check=True,
        )
        total_dur = round(max(1.5, float(probe_media(vo_wav)["duration"] or 3.0) + 0.30), 3)
        # Pad tiny tail breath so final frame never cuts abruptly on final syllable
        padded_final = work_dir / "vo_pad.wav"
        subprocess.run(
            [find_ffmpeg(), "-y", "-v", "error", "-i", str(vo_wav), "-af", f"apad=whole_dur={total_dur:.3f}", "-t", f"{total_dur:.3f}", str(padded_final)],
            check=True,
        )
        padded_final.replace(vo_wav)

    storyboard["duration"] = total_dur

    # Step 2: Word-level captions via faster-whisper + acoustic alignment for zero-break scene cuts
    words: list[dict[str, Any]] = []
    raw_words = transcribe_media(vo_wav, initial_prompt=None)["words"]
    script_tokens = [t for t in " ".join(str(s.get("narration") or s.get("text") or "").strip() for s in scenes).split() if t]
    raw_words, s_to_w = align_whisper_words_to_script(raw_words, script_tokens)

    if not (custom_audio_path and custom_audio_path.exists()) and scenes:
        # Map every scene cut directly to the exact start of its first spoken word during continuous narration
        counts = [max(1, len(str(s.get("narration") or s.get("text") or "").split())) for s in scenes]
        total_toks = sum(counts) or 1
        cum = 0
        starts: list[float] = [0.0]
        for c in counts[:-1]:
            cum += c
            if raw_words:
                w_idx = s_to_w.get(cum, min(len(raw_words) - 1, max(1, round(cum * len(raw_words) / total_toks))))
                starts.append(round(max(starts[-1] + 0.65, float(raw_words[w_idx]["start"]) - 0.04), 3))
            else:
                starts.append(round(total_dur * (cum / total_toks), 3))
        for idx, s in enumerate(scenes):
            st_t = starts[idx]
            en_t = starts[idx + 1] if idx + 1 < len(starts) else total_dur
            s["start"] = round(st_t, 3)
            s["end"] = round(max(st_t + 0.4, en_t), 3)
            s["duration"] = round(s["end"] - s["start"], 3)

    if add_captions:
        jobs.update(job_id, progress=24, message="Aligning word-level captions...")
        words = raw_words

    # Free Whisper weights from RAM before launching Chromium/FFmpeg (prevents 1GB container OOM on cloud!)
    if sys.platform != "win32" or os.environ.get("CREATORFORGE_LOW_MEM", "").strip() == "1":
        release_whisper_model()

    if byok and byok.get("render_mode") == "byok":
        from .byok_engine import render_byok_cinema_pipeline
        return render_byok_cinema_pipeline(
            job_id,
            storyboard=storyboard,
            scenes=scenes,
            byok=byok,
            vo_wav=vo_wav,
            words=words,
            total_dur=total_dur,
            out_w=out_w,
            out_h=out_h,
            fps=fps,
            add_captions=add_captions,
            caption_preset=caption_preset,
            caption_overrides=caption_overrides,
            music_bed=music_bed,
            work_dir=work_dir,
            reference_image_path=reference_image_path,
        )

    if storyboard.get("style") in ("realistic_doc", "kinetic", "motion_v3") and not storyboard.get("legacy_renderer"):
        if os.environ.get("CREATORFORGE_LEGACY_RENDER", "").strip() != "1":
            from .motion_v3_renderer import render_motion_v3_pipeline
            return render_motion_v3_pipeline(
                job_id,
                storyboard=storyboard,
                scenes=scenes,
                vo_wav=vo_wav,
                words=words,
                total_dur=total_dur,
                out_w=out_w,
                out_h=out_h,
                fps=fps,
                add_captions=add_captions,
                caption_preset=caption_preset,
                caption_overrides=caption_overrides,
                music_bed=music_bed,
                server_port=server_port,
                work_dir=work_dir,
                reference_image_path=reference_image_path,
                pexels_key=str((byok or {}).get("pexels_key") or ""),
                pixabay_key=str((byok or {}).get("pixabay_key") or ""),
            )

    if storyboard.get("style") == "realistic_doc":
        from .realistic_renderer import render_realistic_doc_pipeline
        return render_realistic_doc_pipeline(
            job_id,
            storyboard=storyboard,
            scenes=scenes,
            vo_wav=vo_wav,
            words=words,
            total_dur=total_dur,
            out_w=out_w,
            out_h=out_h,
            fps=fps,
            add_captions=add_captions,
            caption_preset=caption_preset,
            caption_overrides=caption_overrides,
            music_bed=music_bed,
            work_dir=work_dir,
            reference_image_path=reference_image_path,
        )

    slug = sanitize_stem(storyboard.get("title") or "animation")
    trial1_mp4 = work_dir / f"{slug}_trial1.mp4"
    final_mp4 = ANIMATIONS_DIR / f"{slug}_{job_id}.mp4"

    # Step 3: Trial 1 Render
    _capture_and_mux_pass(
        job_id,
        pass_idx=1,
        storyboard=storyboard,
        vo_wav=vo_wav,
        words=words,
        total_dur=total_dur,
        out_w=out_w,
        out_h=out_h,
        cap_w=cap_w,
        cap_h=cap_h,
        fps=fps,
        add_captions=add_captions,
        caption_preset=caption_preset,
        caption_overrides=caption_overrides,
        music_bed=music_bed,
        server_port=server_port,
        work_dir=work_dir,
        out_mp4=trial1_mp4,
    )

    # Step 4: Hit-and-Trial Quality Critic & Auto-Refinement
    jobs.update(job_id, progress=66, message="Auditing motion, framing & loudness...")
    audit1 = audit_rendered_video(trial1_mp4, storyboard=storyboard)
    chosen_mp4 = trial1_mp4
    best_audit = audit1
    trials = 1
    refinements: list[str] = []

    if auto_optimize and (audit1["score"] < 90 or audit1["caption_clutter"] or audit1["low_motion_scenes"]):
        storyboard, muts = mutate_storyboard_for_quality(storyboard, audit1)
        cap_ovr: dict[str, Any] | None = dict(caption_overrides) if caption_overrides else None
        if audit1["caption_clutter"]:
            cap_ovr = dict(cap_ovr or {})
            cap_ovr.setdefault("position", "lower")
            cap_ovr.update({"outline": 9, "shadow": 4})
            muts.append("Boosted caption contrast against busy background")

        if muts:
            trials = 2
            refinements = muts
            trial2_mp4 = work_dir / f"{slug}_trial2.mp4"
            _capture_and_mux_pass(
                job_id,
                pass_idx=2,
                storyboard=storyboard,
                vo_wav=vo_wav,
                words=words,
                total_dur=total_dur,
                out_w=out_w,
                out_h=out_h,
                cap_w=cap_w,
                cap_h=cap_h,
                fps=fps,
                add_captions=add_captions,
                caption_preset=caption_preset,
                caption_overrides=cap_ovr,
                music_bed=music_bed,
                server_port=server_port,
                work_dir=work_dir,
                out_mp4=trial2_mp4,
            )
            audit2 = audit_rendered_video(trial2_mp4, storyboard=storyboard)
            if audit2["score"] >= audit1["score"]:
                chosen_mp4 = trial2_mp4
                best_audit = audit2

    chosen_mp4.replace(final_mp4)
    res = probe_media(final_mp4)
    res["url"] = f"/media/animations/{final_mp4.name}"
    res["storyboard"] = storyboard
    res["quality"] = {
        "score": best_audit["score"],
        "trials": trials,
        "refinements": refinements,
        "lufs": best_audit["lufs"],
        "peak_db": best_audit["peak_db"],
        "min_motion": best_audit["min_motion"],
    }
    sidecar = save_media_sidecar(final_mp4, quality=res["quality"], words=words)
    if sidecar.get("srt_url"):
        res["srt_url"] = sidecar["srt_url"]
    return res
