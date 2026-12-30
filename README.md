# CreatorForge Studio v2.1

A **Hybrid Dual-Engine AI Video Studio** focused on **3 flagship vertical-video workflows**: **Video Clipper**, **Captions & Sync**, and **Animation Studio** — running **100% free locally** (Cinema 2.5D via `Depth Anything V2 Small ONNX`, Three.js 3D Physics/Stickman, Kinetic Motion Cards, Edge TTS, Whisper, FFmpeg) **OR on your own private API keys (BYOK)** (`fal.ai` Kling/Hailuo/Wan, `Runway` Gen-4 Turbo, `Replicate` MiniMax Video-01, `OpenAI`, `Gemini`, `Groq`) with **0% markup**.

## Live Production
- **Landing Page:** https://creatorforge-studio.vercel.app/landing.html
- **Video Clipper:** https://creatorforge-studio.vercel.app/?tab=clipper
- **Captions & Sync:** https://creatorforge-studio.vercel.app/?tab=captions
- **Animation Studio:** https://creatorforge-studio.vercel.app/?tab=animate
- **Backend API (Railway Docker):** https://creatorforge-backend-production.up.railway.app (`/api/health`)

## Core Features
### 1. Video Clipper
- **Direct 500 MB uploads** with live `%` / `MB` progress bar (talks directly to Railway on Vercel, bypassing Vercel's `4.5 MB` proxy limit).
- **Direct `.mp4` / `.mov` / `.webm` link streaming** + multi-profile `yt-dlp` fallback (optional `YOUTUBE_COOKIES_TXT` / `YTDLP_COOKIES_FILE`).
- **Live Web Audio Waveform Timeline**, visual Acid-Volt trim range, loop-trim preview (`L`), live clip duration sweet-spot badge, **`↺ Source`** preview toggle, and **`9:16` / `4:5` / `1:1` Crop Safe-Frame Guide**.
- **AI Viral Highlight Finder** (`faster-whisper` + vocal energy scoring) + **`Render Top 3`** batch clipping.
- **Auto Jump-Cut Silence Remover (`Remove Pauses`)** via FFmpeg `silencedetect`.
- **Native `4:5` Instagram Portrait (`1080×1350`)**, **Clip Speed (`1.0×–1.25×`)**, **Hook Zoom**, **Voice EQ (`-16 LUFS`)**, and keyboard shortcuts (`Space`, `I`, `O`, `L`).

### 2. Captions & Sync
- Editable word-level timestamps via `faster-whisper` with **live speaking word highlight**, auto-scrolling active word chip, click-to-seek, and **`.SRT` Import**.
- **8 Studio Presets** (`Acid Volt Cinema`, `Hormozi Gold Pop`, `Rick Clips Bold`, `Rick Story`, `A24 Editorial Clean`, `Zach D Clean`, `Neon Cyber`, `Minimal Crisp`).
- **Font Family picker** (`Arial Black`, `Impact`, `Georgia`, `Segoe UI`, `Consolas`), **Animation Style** (`Pop Bounce`, `Karaoke Sweep`, `Neon Glow`, `Editorial Fade`, `Clean Static`), **custom Highlight Color picker**, **drag-to-reposition**, **Sync Offset (`-2.0s..+2.0s`)**, **Voice EQ** (applied on both original audio & synced voiceover), **`↺ Edit Source`** preview toggle, and **Reels/Shorts Safe-Zone overlay**.
- Transcript tools: **`Undo`**, **`Find & Replace`**, **`Smart Clean`**, **`Strip Fillers`**, **`Copy`**, and exports for **`.SRT`**, **`.VTT`**, styled **`.ASS`**, and **burned MP4 (`-16 LUFS`)**.

### 3. Animation Studio (Hybrid Local Free / BYOK Cinema AI)
- **Local Free Mode**: `Auto (Smart Context AI)`, **`Cinema 2.5D Depth-Parallax`** (`Depth Anything V2 Small INT8 ONNX` with upgraded editorial storyboard preview cards), **`Stickman & 3D Physics`** (`Three.js`), and **`Kinetic Motion Cards`** with continuous 48 kHz Edge TTS voiceover, Whisper alignment, Story Tone chips, Duplicate Scene (`⧉`), live `Smart Route` predictor, and an inline **Rendered Final MP4** output card (`Download MP4`, `SRT`, `Edit Captions`).
- **BYOK Cloud AI Mode**: Keys stay strictly in browser `localStorage` (forwarded per-request over HTTPS, never written to server disk) to generate cinema diffusion clips via **fal.ai**, **Runway**, or **Replicate** with matching vocal EQ & marimba underscore.

## Local Quick Start
```powershell
py -3.12 run.py
```
Then open `http://127.0.0.1:8765`.

## Docker Deployment
```bash
docker build -t creatorforge-studio .
docker run -d -p 8765:8765 \
  -e CREATORFORGE_WORKERS=2 \
  -e CREATORFORGE_MAX_UPLOAD_MB=500 \
  -v creatorforge_data:/app/data \
  creatorforge-studio
```

### Environment Variables
| Variable | Default | Description |
|---|---|---|
| `CREATORFORGE_HOST` | `127.0.0.1` (`0.0.0.0` in Docker) | Bind interface |
| `PORT` / `CREATORFORGE_PORT` | `8765` | HTTP listen port |
| `CREATORFORGE_WORKERS` | `2` | Max concurrent background render jobs |
| `CREATORFORGE_MAX_QUEUE` | `12` | Active + queued job cap (`HTTP 429` backpressure above limit) |
| `CREATORFORGE_RATE_LIMIT_RPM` | `30` | Per-IP rate limit (req/min) on heavy endpoints |
| `CREATORFORGE_ACCESS_KEY` | *(empty)* | Optional API key protection for `/api/*` (except `/api/health`) |
| `CREATORFORGE_SAAS_ISOLATE` | `0` | Set `1` to isolate media per `X-Workspace` session |
| `CREATORFORGE_MAX_UPLOAD_MB` | `500` | Maximum upload size in MB |
| `CREATORFORGE_RETENTION_HOURS` | `0` *(disabled)* | Auto-prune older uploads/renders when `> 0` |
| `CREATORFORGE_WHISPER_MODEL` | `base.en` | Whisper transcription model |
| `YOUTUBE_COOKIES_TXT` / `YTDLP_COOKIES_FILE` | *(unset)* | Optional cookies for `yt-dlp` on cloud server IPs |
| `FAL_KEY` / `RUNWAYML_API_SECRET` / `REPLICATE_API_TOKEN` | *(unset)* | Optional server-side defaults (browser BYOK keys always take priority) |
