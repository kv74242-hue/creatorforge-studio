import re
import subprocess
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from .config import find_ffmpeg


def measure_audio_loudness(media_path: Path) -> tuple[float | None, float | None]:
    """Measure integrated LUFS and true peak dBFS via FFmpeg ebur128."""
    proc = subprocess.run(
        [find_ffmpeg(), "-hide_banner", "-i", str(media_path), "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    tail = proc.stderr[proc.stderr.rfind("Summary:"):] if "Summary:" in proc.stderr else proc.stderr
    lufs_m = re.findall(r"I:\s+(-?[\d.]+)\s+LUFS", tail)
    peak_m = re.findall(r"Peak:\s+(-?[\d.]+)\s+dBFS", tail)
    lufs = float(lufs_m[-1]) if lufs_m else None
    peak = float(peak_m[-1]) if peak_m else None
    return lufs, peak


def _build_crop_x_expr(keyframes: list[tuple[float, int]], max_x: int) -> str | int | None:
    """Build a smooth piecewise-linear FFmpeg crop x(t) expression from tracked subject keyframes."""
    if not keyframes or max_x <= 0:
        return None
    xs = [k[1] for k in keyframes]
    if max(xs) - min(xs) < 28:
        return int(np.median(xs))
    # Smooth with a 3-point moving average and clamp to [0, max_x]
    smoothed: list[tuple[float, int]] = []
    for i, (t, x) in enumerate(keyframes):
        lo = max(0, i - 1)
        hi = min(len(keyframes), i + 2)
        avg_x = int(max(0, min(max_x, round(sum(keyframes[j][1] for j in range(lo, hi)) / (hi - lo)))))
        if not smoothed or t > smoothed[-1][0] + 0.25:
            smoothed.append((round(t, 2), avg_x))
    if len(smoothed) == 1:
        return smoothed[0][1]

    # Cap to <= 8 knots for compact FFmpeg expression
    if len(smoothed) > 8:
        idxs = np.linspace(0, len(smoothed) - 1, num=8, dtype=int)
        smoothed = [smoothed[i] for i in idxs]

    expr = str(smoothed[-1][1])
    for i in range(len(smoothed) - 2, -1, -1):
        t0, x0 = smoothed[i]
        t1, x1 = smoothed[i + 1]
        dt = max(0.05, t1 - t0)
        seg_expr = f"{x0}+({x1-x0})*clip((t-{t0:.2f})/{dt:.2f},0,1)"
        expr = f"if(lt(t,{t1:.2f}),{seg_expr},{expr})"
    return expr


def analyze_clip_vision(video_path: Path, start: float, end: float, out_w: int, out_h: int) -> dict[str, Any]:
    """
    Computer-vision hit-and-trial analyzer for video clipping & caption placement:
    - Detects faces (Haar cascade) + motion saliency centers across sampled frames.
    - Scores framing options (center crop vs tracked pan vs blurred full-frame).
    - Inspects lower-third brightness & edge clutter to optimize caption placement/contrast.
    """
    cascade_path = Path(cv2.data.haarcascades) / "haarcascade_frontalface_default.xml"
    profile_path = Path(cv2.data.haarcascades) / "haarcascade_profileface.xml"
    face_cascade = cv2.CascadeClassifier(str(cascade_path)) if cascade_path.exists() else None
    profile_cascade = cv2.CascadeClassifier(str(profile_path)) if profile_path.exists() else None
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        return {"recommended_aspect": "9:16_crop", "crop_x": None, "crop_x_expr": None, "caption_overrides": {}, "notes": []}

    try:
        src_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)) or 1280
        src_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)) or 720
        n_samples = min(14, max(5, int((end - start) / 1.5)))
        timestamps = np.linspace(start + 0.1, max(start + 0.15, end - 0.1), num=n_samples)

        face_xs: list[tuple[float, float]] = []
        face_spreads: list[float] = []
        motion_xs: list[tuple[float, float]] = []
        lower_edge_scores: list[float] = []
        lower_luma_scores: list[float] = []
        prev_gray = None

        for t in timestamps:
            rel_t = float(t) - start
            cap.set(cv2.CAP_PROP_POS_MSEC, float(t) * 1000.0)
            ok, frame = cap.read()
            if not ok or frame is None:
                continue
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)

            # Dual face detection (frontal + profile fallback for side-angled speakers)
            faces = []
            if face_cascade is not None:
                f_det = face_cascade.detectMultiScale(gray, scaleFactor=1.15, minNeighbors=4, minSize=(36, 36))
                if len(f_det) > 0:
                    faces = list(f_det)
            if not faces and profile_cascade is not None:
                p_det = profile_cascade.detectMultiScale(gray, scaleFactor=1.15, minNeighbors=4, minSize=(36, 36))
                if len(p_det) > 0:
                    faces = list(p_det)
                else:
                    flipped = cv2.flip(gray, 1)
                    pf_det = profile_cascade.detectMultiScale(flipped, scaleFactor=1.15, minNeighbors=4, minSize=(36, 36))
                    faces = [(src_w - (x + w), y, w, h) for (x, y, w, h) in pf_det]
            if faces:
                xs = [x + w / 2.0 for (x, y, w, h) in faces]
                big = max(faces, key=lambda f: f[2] * f[3])
                face_xs.append((rel_t, big[0] + big[2] / 2.0))
                if len(xs) >= 2:
                    face_spreads.append(max(xs) - min(xs))

            # Motion saliency center
            if prev_gray is not None and prev_gray.shape == gray.shape:
                diff = cv2.absdiff(gray, prev_gray)
                _, mask = cv2.threshold(diff, 22, 255, cv2.THRESH_BINARY)
                col_energy = mask.sum(axis=0).astype(float)
                if col_energy.sum() > 500:
                    cx = float(np.sum(np.arange(len(col_energy)) * col_energy) / col_energy.sum())
                    motion_xs.append((rel_t, cx))
            prev_gray = gray

            # Caption zone (72% - 88% height) edge clutter & brightness
            y0, y1 = int(src_h * 0.72), int(src_h * 0.88)
            x0, x1 = int(src_w * 0.2), int(src_w * 0.8)
            roi = gray[y0:y1, x0:x1]
            if roi.size > 0:
                edges = cv2.Canny(roi, 80, 180)
                lower_edge_scores.append(float((edges > 0).mean()))
                lower_luma_scores.append(float(roi.mean()))

        notes: list[str] = []
        recommended = "9:16_crop"
        crop_x: int | None = None
        crop_x_expr: str | int | None = None

        scaled_w = src_w * (out_h / src_h)
        max_x = int(max(0, scaled_w - out_w))
        if face_spreads and float(np.median(face_spreads)) > src_w * 0.42:
            recommended = "9:16_blur"
            notes.append("Wide multi-subject framing detected -> selected 9:16 blurred full-frame")
        elif face_xs:
            kfs = [(rt, int(max(0, min(max_x, cx * (out_h / src_h) - out_w / 2.0)))) for rt, cx in face_xs]
            crop_x_expr = _build_crop_x_expr(kfs, max_x)
            crop_x = int(np.median([k[1] for k in kfs]))
            recommended = "9:16_smart"
            notes.append("Dynamic speaker-tracking crop enabled" if isinstance(crop_x_expr, str) else f"Locked framing to primary speaker center (x={crop_x}px)")
        elif motion_xs:
            kfs = [(rt, int(max(0, min(max_x, cx * (out_h / src_h) - out_w / 2.0)))) for rt, cx in motion_xs]
            crop_x_expr = _build_crop_x_expr(kfs, max_x)
            crop_x = int(np.median([k[1] for k in kfs]))
            recommended = "9:16_smart"
            notes.append("Dynamic motion-tracking crop enabled" if isinstance(crop_x_expr, str) else f"Tracked active motion center (x={crop_x}px)")

        cap_overrides: dict[str, Any] = {}
        avg_edge = float(np.mean(lower_edge_scores)) if lower_edge_scores else 0.0
        avg_luma = float(np.mean(lower_luma_scores)) if lower_luma_scores else 120.0
        if avg_edge > 0.14:
            cap_overrides["position"] = "center"
            cap_overrides["outline"] = 9
            notes.append("Detected dense lower-third graphics -> lifted captions for clean separation")
        elif avg_luma > 185:
            cap_overrides["outline"] = 9
            cap_overrides["shadow"] = 4
            notes.append("Bright lower background -> boosted caption outline & shadow contrast")

        return {
            "recommended_aspect": recommended,
            "crop_x": crop_x,
            "crop_x_expr": crop_x_expr,
            "caption_overrides": cap_overrides,
            "notes": notes,
        }
    finally:
        cap.release()


def audit_rendered_video(mp4_path: Path, storyboard: dict[str, Any] | None = None) -> dict[str, Any]:
    """
    Frame-level + audio-level quality critic inspired by audit.py.
    Measures motion energy per scene, brightness bounds, caption-band balance, and LUFS.
    Preserves landscape/portrait aspect ratio so 16:9 audits aren't squashed.
    Returns score (0-100), issues, and actionable refinement hints.
    """
    is_land = False
    try:
        sb_aspect = str((storyboard or {}).get("aspect") or (storyboard or {}).get("aspect_ratio") or "")
        if "16:9" in sb_aspect:
            is_land = True
        else:
            cap_p = cv2.VideoCapture(str(mp4_path))
            if cap_p.isOpened():
                vw = float(cap_p.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
                vh = float(cap_p.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
                is_land = vw > vh * 1.15
                cap_p.release()
    except Exception:
        pass
    aw, ah = (320, 180) if is_land else (180, 320)

    raw = subprocess.run(
        [find_ffmpeg(), "-v", "error", "-i", str(mp4_path), "-vf", f"scale={aw}:{ah},format=gray", "-f", "rawvideo", "-"],
        capture_output=True,
    ).stdout

    issues: list[str] = []
    score = 100
    min_motion = 0.0
    mean_luma = 128.0
    low_motion_scenes: list[int] = []
    caption_clutter = False

    if raw:
        frame_sz = aw * ah
        n_f = len(raw) // frame_sz
        frames = np.frombuffer(raw[: n_f * frame_sz], np.uint8).reshape(n_f, ah, aw).astype(float)
        if len(frames) > 2:
            diffs = np.abs(np.diff(frames, axis=0)).mean(axis=(1, 2))
            mean_luma = float(frames.mean())
            if mean_luma < 32:
                issues.append("dark_exposure")
                score -= 18
            elif mean_luma > 235:
                issues.append("overexposed")
                score -= 14

            fps = int((storyboard or {}).get("fps") or 24)
            scenes = (storyboard or {}).get("scenes") or []
            if scenes:
                for idx, sc in enumerate(scenes):
                    f0 = max(0, int(float(sc["start"]) * fps))
                    f1 = min(len(diffs), int(float(sc["end"]) * fps))
                    if f1 > f0 + 2:
                        sc_motion = float(diffs[f0:f1].mean())
                        if sc_motion < 0.14:
                            low_motion_scenes.append(idx)
                if low_motion_scenes:
                    issues.append(f"low_motion_scenes:{low_motion_scenes}")
                    score -= min(24, len(low_motion_scenes) * 8)

            # Lowest 1s window motion
            win = max(2, min(len(diffs), fps))
            win_means = [float(diffs[i:i + win].mean()) for i in range(0, max(1, len(diffs) - win + 1), max(1, win // 2))]
            min_motion = round(min(win_means) if win_means else float(diffs.mean()), 3)

            # Check mid-frame edge clutter around caption band (y=78%..89%)
            mid_f = frames[len(frames) // 2].astype(np.uint8)
            pad_x = max(8, int(aw * 0.11))
            band = mid_f[int(ah * 0.78):int(ah * 0.89), pad_x:aw - pad_x]
            if band.size > 0 and float(band.std()) > 68:
                caption_clutter = True

    lufs, peak = measure_audio_loudness(mp4_path)
    if lufs is not None:
        if lufs < -22.0 or lufs > -11.5:
            issues.append(f"loudness_off_target:{lufs:.1f}")
            score -= 10
    if peak is not None and peak > -0.2:
        issues.append(f"audio_clipping:{peak:.1f}")
        score -= 10

    score = max(40, min(100, score))
    return {
        "score": score,
        "issues": issues,
        "low_motion_scenes": low_motion_scenes,
        "mean_luma": round(mean_luma, 1),
        "min_motion": min_motion,
        "caption_clutter": caption_clutter,
        "lufs": lufs,
        "peak_db": peak,
    }


def mutate_storyboard_for_quality(storyboard: dict[str, Any], audit: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
    """Apply targeted hit-and-trial refinements to storyboard based on audit findings."""
    refinements: list[str] = []
    scenes = storyboard.get("scenes") or []
    cam_cycle = ["orbit", "pan_right", "pull", "pan_left"]

    for idx in audit.get("low_motion_scenes") or []:
        if 0 <= idx < len(scenes):
            sc = scenes[idx]
            sc["camera"] = cam_cycle[idx % len(cam_cycle)]
            for ch in sc.get("characters") or []:
                if ch.get("action") in ("idle", "sit", "talk"):
                    ch["action"] = "point" if idx % 2 == 0 else "walk"
            refinements.append(f"Boosted Scene {idx+1} camera & character motion")

    if "dark_exposure" in audit.get("issues", []):
        for sc in scenes:
            if sc.get("background") == "city_night":
                sc["background"] = "street"
        refinements.append("Brightened dark scene lighting")

    return storyboard, refinements
