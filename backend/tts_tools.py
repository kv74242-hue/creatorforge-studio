import asyncio
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

import edge_tts

from .config import find_ffmpeg, find_ffprobe

FREE_VOICES: list[dict[str, str]] = [
    {"id": "en-US-AndrewNeural", "label": "Andrew (US Male - Warm Storyteller)", "lang": "en-US"},
    {"id": "en-US-BrianNeural", "label": "Brian (US Male - Punchy Explainer)", "lang": "en-US"},
    {"id": "en-US-GuyNeural", "label": "Guy (US Male - Energetic)", "lang": "en-US"},
    {"id": "en-GB-RyanNeural", "label": "Ryan (UK Male - Documentary)", "lang": "en-GB"},
    {"id": "en-IN-PrabhatNeural", "label": "Prabhat (Indian English Male)", "lang": "en-IN"},
    {"id": "en-US-AriaNeural", "label": "Aria (US Female - Expressive)", "lang": "en-US"},
    {"id": "en-US-JennyNeural", "label": "Jenny (US Female - Clear)", "lang": "en-US"},
    {"id": "en-IN-NeerjaNeural", "label": "Neerja (Indian English Female)", "lang": "en-IN"},
]


async def _synth_async(text: str, voice: str, rate: str, out_mp3: Path) -> None:
    comm = edge_tts.Communicate(text=text, voice=voice, rate=rate)
    await comm.save(str(out_mp3))


def _offline_tts_fallback(clean_text: str, raw_wav: Path, rate_pct: int) -> bool:
    """Offline fallback synthesizer (Windows SAPI or Linux espeak-ng) when Edge TTS is unreachable."""
    try:
        if sys.platform == "win32":
            sapi_rate = max(-10, min(10, round(rate_pct / 8)))
            safe_txt = clean_text.replace("'", "''")
            ps_cmd = (
                "Add-Type -AssemblyName System.Speech; "
                "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
                f"$s.Rate = {sapi_rate}; "
                f"$s.SetOutputToWaveFile('{str(raw_wav)}'); "
                f"$s.Speak('{safe_txt}'); "
                "$s.Dispose()"
            )
            proc = subprocess.run(["powershell", "-NoProfile", "-Command", ps_cmd], capture_output=True, text=True, timeout=30)
            return proc.returncode == 0 and raw_wav.exists() and raw_wav.stat().st_size > 400
        espeak = shutil.which("espeak-ng") or shutil.which("espeak")
        if espeak:
            proc = subprocess.run([espeak, "-w", str(raw_wav), clean_text], capture_output=True, text=True, timeout=30)
            return proc.returncode == 0 and raw_wav.exists() and raw_wav.stat().st_size > 400
    except Exception:
        return False
    return False


def synthesize_line(text: str, out_wav: Path, voice: str = "en-US-AndrewNeural", rate_pct: int = 4) -> float:
    """Synthesize a single narration line with Edge TTS, falling back cleanly offline if needed."""
    rate_str = f"{rate_pct:+d}%"
    tmp_mp3 = out_wav.with_suffix(".mp3")
    tmp_raw_wav = out_wav.with_suffix(".raw.wav")
    clean_text = " ".join((text or "").split()) or "."
    voice_candidates = [voice] + [v for v in ("en-US-AndrewNeural", "en-US-GuyNeural") if v != voice]
    last_err: Exception | None = None
    src_audio: Path | None = None
    for v_try in voice_candidates:
        for attempt in range(2):
            try:
                tmp_mp3.unlink(missing_ok=True)
                asyncio.run(_synth_async(clean_text, v_try, rate_str, tmp_mp3))
                if tmp_mp3.exists() and tmp_mp3.stat().st_size > 200:
                    last_err = None
                    src_audio = tmp_mp3
                    break
            except Exception as exc:
                last_err = exc
                time.sleep(0.25 * (attempt + 1))
        if last_err is None:
            break
    if last_err is not None or src_audio is None:
        if _offline_tts_fallback(clean_text, tmp_raw_wav, rate_pct):
            src_audio = tmp_raw_wav
        elif last_err is not None:
            raise last_err
        else:
            raise RuntimeError("TTS synthesis produced empty audio.")

    cmd = [
        find_ffmpeg(), "-y", "-v", "error",
        "-i", str(src_audio),
        "-af", "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse",
        "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le",
        str(out_wav),
    ]
    subprocess.run(cmd, check=True)
    tmp_mp3.unlink(missing_ok=True)
    tmp_raw_wav.unlink(missing_ok=True)

    probe = subprocess.run(
        [find_ffprobe(), "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(out_wav)],
        capture_output=True, text=True, check=True,
    )
    return float(probe.stdout.strip() or 0.0)
