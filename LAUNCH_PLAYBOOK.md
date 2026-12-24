# CreatorForge Studio v2.0 — Launch & Multi-Platform Ad Playbook

## 1. Go Live on the Internet in 5 Minutes (Render.com Docker)
1. Push `creator-studio/` to a GitHub repository.
2. Open [Render.com](https://render.com) → **New → Blueprint** → connect the repo (it auto-reads `render.yaml` + `Dockerfile`).
3. **CRITICAL Environment Variables check:**
   - `CREATORFORGE_SAAS_ISOLATE=1` (keeps every user's videos & OAuth tokens isolated)
   - `CREATORFORGE_RETENTION_HOURS=24` (prevents disk from filling up)
   - `CREATORFORGE_WORKERS=2`, `CREATORFORGE_MAX_QUEUE=12`, `CREATORFORGE_RATE_LIMIT_RPM=30`
   - `CREATORFORGE_ACCESS_KEY`: **Leave BLANK for open public ad traffic** (otherwise visitors get `401`).
   - Users can bring their **own private API keys** directly inside the browser UI (`fal.ai`, `Runway`, `Replicate`, `OpenAI`, `Gemini`, `Groq`, `Pollinations`) — keys stay in `localStorage` and are never written to server disk.
4. Before scaling paid ads, replace the support email line in `static/privacy.html` and add your **Stripe / Razorpay Payment Link** to the `Cloud Team ($19/mo)` button in `static/landing.html`.
5. Point your custom domain to Render, then set ad URLs to `https://yourdomain.com/landing.html?utm_source=x` (or `reddit` / `ig`).

---

## 2. X.com (Twitter) Launch Post & Paid Ad Copy
### Organic Launch Post (Attach `What_If_USA_Didnt_Exist_Stickman.mp4` or a live BYOK Kling/Runway render!)
> Most AI video apps lock you into expensive credits.
>
> So I built **CreatorForge v2.0** — a Hybrid AI Video Studio that runs **100% free locally** (3D physics stickman explainers) OR on **your own private API keys** (fal.ai Kling, Runway Gen-4 Turbo, Replicate Video-01, OpenAI, Gemini).
>
> Voiceover, SFX, word-level captions, viral clipper & publishing included — zero key storage on disk.
>
> Try it live: https://yourdomain.com/landing.html?utm_source=x
> #AI #VideoAI #IndieHacker #CreatorEconomy #BYOK

### X Paid Ad Copy
- **Hook:** *"Run free locally — or plug in your own Kling / Runway API key with $0 markup."*
- **Body:** *"Script → AI video / 3D physics stickman → neural voiceover → SFX → word captions → YouTube/IG publish in one studio."*
- **CTA Button:** `Launch Free →`

---

## 3. Reddit Launch Posts (Authentic Maker Tone)
### `r/SideProject` / `r/SaaS` / `r/LocalLLaMA`
- **Title:** `I built CreatorForge v2 — an open hybrid AI video studio: run free locally or bring your own fal.ai / Runway / Replicate / OpenAI keys ($0 markup)`
- **Body:**
  > Hey everyone! I built **CreatorForge v2.0** because I wanted one clean workspace for short-form video without paying bloated credit markups:
  > - **Local Free Mode:** 3D physics stickman explainer engine (gravity, dominoes, rockets), Edge TTS, faster-whisper word captions, FFmpeg
  > - **BYOK Cinema AI Mode:** Paste your own private key for fal.ai (Kling / Hailuo), Runway Gen-4 Turbo, Replicate Video-01, OpenAI, Gemini, or Groq — stored strictly in browser `localStorage` and forwarded per-request (never saved to server disk)
  > - Built-in **Viral Clipper**, **Caption & Voiceover Sync**, **Media Library**, and **YouTube/IG publishing**
  >
  > Would love feedback on the new UI, BYOK workflow, and which model adapters to add next!
  > Link: https://yourdomain.com/landing.html?utm_source=reddit

---

## 4. Instagram Reels, Bio & Paid Meta Ad Copy
- **Reels Hook (On-Screen Text):** *"Stop paying 3× markup for AI video credits."*
- **Caption:**
  > Run free locally OR plug in your own Kling / Runway / Replicate / OpenAI API key straight in the browser. Voiceover, SFX, captions & publishing built in.
  >
  > Link in bio to try CreatorForge v2.0 free.
  >
  > #AIVideo #ContentCreator #YouTubeShorts #ReelsCreator #AITools #CreatorEconomy
- **Bio:**
  > Hybrid AI Video Studio (Local Free + BYOK)
  > Kling / Runway / Replicate + Auto Captions & Voiceover
  > Try CreatorForge v2.0 below

---

## 5. YouTube Shorts Upload Copy (`What_If_USA_Didnt_Exist_Stickman.mp4`)
- **Title:** `What If the USA Never Existed? (3D Physics Explainer) #Shorts`
- **Description:**
  > From 1750 colonies to the Space Race, Internet, and the US Dollar — watch how removing one domino in 1776 rewrites modern history in 43 seconds!
  >
  > Made with CreatorForge Studio v2.0.
  > #Shorts #History #WhatIf #AlternateHistory #Animation

---

## 6. Product Hunt Launch Snippets
- **Tagline (≤60 chars):** `Hybrid AI video studio: run free locally or BYOK cloud AI`
- **Maker Comment:** Explain honestly why local WebGL works great for zero-cost explainers while BYOK unlocks true cloud diffusion video (Kling, Runway Gen-4, Replicate) at $0 platform markup with browser-only key privacy.

---

## 7. Pre-Ad Launch Checklist (Before Spending $1 on Ads)
- [ ] Live HTTPS URL responds `200 OK` on `/landing.html`, `/`, `/privacy.html`, `/terms.html`, `/api/health` (`version: "2.0.0"`)
- [ ] `CREATORFORGE_ACCESS_KEY` left empty for open beta
- [ ] Support email updated in `static/privacy.html`
- [ ] Payment link (Stripe / Razorpay) wired on `Cloud Team ($19/mo)` in `static/landing.html`
- [ ] Test at least one live private key (`fal.ai` / `Runway` / `Replicate`) in **Private API Keys → Test**
- [ ] Confirm YouTube/Instagram OAuth redirect domains match your live HTTPS domain
