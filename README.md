# CreatorForge Studio v2.0

A **Hybrid Dual-Engine AI Video Studio** that runs **100% locally for free** (3D physics stickman explainer engine + Edge TTS + Whisper + FFmpeg) **OR on the user's own private API keys (BYOK)** for diffusion-grade cloud cinema video (`fal.ai` Kling/Hailuo/Wan, `Runway` Gen-4 Turbo, `Replicate` MiniMax Video-01) plus LLM scripts (`OpenAI`, `Gemini`, `Groq`).

## Local Quick Start
Double-click `start_creator_studio.bat` or run:
```powershell
py -3.12 run.py
```
Then open `http://127.0.0.1:8765` in your browser.

## Features
- **Video Clipper**: Download YouTube/Instagram videos via `yt-dlp` or upload local files, auto-detect highlight clips with local `faster-whisper`, and reframe to `9:16` (center crop, OpenCV smart face focus, or blurred backdrop), `16:9`, or `1:1`.
- **Caption & Sync Studio**: Extract editable word-level timestamps, style word-by-word ASS captions (`Rick Clips Story`, `Hormozi Gold Pop`, `Rick Clips Bold`, `Zach D Clean`, `Neon Cyber`, `Minimal Crisp`), or sync video with separate voiceover.
- **Animation Studio (Hybrid Local Free / BYOK Cinema AI)**:
  - **Local Free Mode**: Live-previewed 3D physics stickman explainer Shorts (`rick_2d`) from any prompt or script — ballistic shatters, domino cascades, rocket launches, spring physics, ACESFilmic bloom/grading, Edge TTS voiceover, and local CC0 SFX.
  - **BYOK Cloud AI Mode**: Plug in private API keys in browser `localStorage` (sent per-request over HTTPS, never saved to server disk) to generate cinema diffusion clips via **fal.ai**, **Runway**, or **Replicate** (or Flux/DALL-E motion keyframes), automatically stitched with studio voiceover, SFX, music bed, and word-level captions.
- **Publish & Accounts**: Link YouTube (`client_secrets.json`) and Instagram Business/Creator accounts for direct publishing.

## Cloud / Docker SaaS Deployment
Build and run cleanly anywhere Docker runs (Railway, Render, Fly.io, Cloud Run, AWS ECS, Linux VM):
```bash
docker build -t creatorforge-studio .
docker run -d -p 8765:8765 \
  -e CREATORFORGE_WORKERS=2 \
  -e CREATORFORGE_ACCESS_KEY=your-secret-key \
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
| `CREATORFORGE_RATE_LIMIT_RPM` | `30` | Per-IP rate limit (requests/min) across heavy job endpoints |
| `CREATORFORGE_ACCESS_KEY` | *(unset / empty)* | When set, protects all `/api/*` endpoints (except `/api/health`) via `X-API-Key` or `?key=`. Leave empty for open public traffic |
| `CREATORFORGE_SAAS_ISOLATE` | `0` | Set `1` in multi-user SaaS mode to isolate library media, accounts, and upload history per `X-Workspace` session |
| `CREATORFORGE_MAX_UPLOAD_MB` | `500` | Maximum video upload size in MB |
| `CREATORFORGE_RETENTION_HOURS` | `0` *(disabled)* | Auto-deletes older uploaded/rendered files (and sidecars) on startup and every 30 min when `> 0` |
| `CREATORFORGE_WHISPER_MODEL` | `base.en` | Whisper transcription model (`tiny.en`, `base.en`, `small.en`, `base`) |
| `CREATORFORGE_KEEP_TEMP` | `0` | Set `1` to retain per-job intermediate temp folders |
| `GEMINI_API_KEY` / `GROQ_API_KEY` / `OPENAI_API_KEY` / `POLLINATIONS_API_KEY` | *(unset)* | Optional server-side LLM/image defaults (users can also supply their own private keys per-request in the UI) |
| `FAL_KEY` / `RUNWAYML_API_SECRET` / `REPLICATE_API_TOKEN` | *(unset)* | Optional server-side cinema video defaults (BYOK keys from browser headers always take priority) |
