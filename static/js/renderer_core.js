// Unified Animation Controller used by BOTH live UI preview and headless Chrome renderer
import { render2DScene, drawCalloutPill } from "/js/engine_2d.js";
import { Zach3DEngine } from "/js/engine_3d.js";
import { RickHybridEngine } from "/js/engine_rick.js";
import { renderKineticScene } from "/js/engine_kinetic.js";

export class StoryboardPlayer {
  constructor(canvas2d, canvas3d, hudCanvas = null) {
    this.c2d = canvas2d;
    this.c3d = canvas3d;
    this.hud = hudCanvas;
    this.ctx2d = canvas2d.getContext("2d");
    this.hudCtx = hudCanvas ? hudCanvas.getContext("2d") : null;
    this.zach3d = null;
    this.rick3d = null;
    this._use2dFallback = false;
    this.storyboard = null;
  }

  setStoryboard(sb, targetW = null, targetH = null) {
    this.storyboard = sb;
    const aspect = sb.aspect || "9:16";
    const W = targetW || (aspect === "9:16" ? 720 : 1280);
    const H = targetH || (aspect === "9:16" ? 1280 : 720);
    for (const c of [this.c2d, this.c3d, this.hud]) {
      if (!c) continue;
      if (c.width !== W || c.height !== H) {
        c.width = W;
        c.height = H;
        if (c === this.c3d) {
          if (this.zach3d && this.zach3d.dispose) this.zach3d.dispose();
          if (this.rick3d && this.rick3d.dispose) this.rick3d.dispose();
          this.zach3d = null;
          this.rick3d = null;
        }
      }
    }
    this._use2dFallback = false;
    if (sb.style === "zach_3d") {
      this.c2d.style.display = "none";
      this.c3d.style.display = "block";
      if (!this.zach3d) this.zach3d = new Zach3DEngine(this.c3d, W, H);
    } else if (sb.style === "rick_2d" || !sb.style) {
      try {
        if (!this.rick3d) this.rick3d = new RickHybridEngine(this.c3d, W, H);
        this.c2d.style.display = "none";
        this.c3d.style.display = "block";
      } catch (e) {
        this._use2dFallback = true;
        this.c3d.style.display = "none";
        this.c2d.style.display = "block";
      }
    } else {
      this.c3d.style.display = "none";
      this.c2d.style.display = "block";
    }
  }

  findSceneAt(t) {
    const scenes = (this.storyboard && this.storyboard.scenes) || [];
    if (!scenes.length) return null;
    for (const s of scenes) {
      if (t >= s.start && t <= s.end) return s;
    }
    return t < scenes[0].start ? scenes[0] : scenes[scenes.length - 1];
  }

  renderAt(t) {
    if (!this.storyboard) return;
    const scene = this.findSceneAt(t);
    if (!scene) return;
    const dur = Math.max(0.1, (scene.end - scene.start) || scene.duration || 3.0);
    const localT = Math.max(0, t - scene.start);
    const progress = Math.min(1, localT / dur);

    if (this.hudCtx) {
      this.hudCtx.clearRect(0, 0, this.hud.width, this.hud.height);
    }

    if (this.storyboard.style === "zach_3d") {
      this.zach3d.render(scene, localT, progress);
      if (this.hudCtx && scene.callout) {
        drawCalloutPill(this.hudCtx, this.hud.width, this.hud.height, scene.callout, localT);
      }
    } else if ((this.storyboard.style === "rick_2d" || !this.storyboard.style) && !this._use2dFallback && this.rick3d) {
      this.rick3d.render(scene, localT, progress);
      if (this.hudCtx && scene.callout) {
        drawCalloutPill(this.hudCtx, this.hud.width, this.hud.height, scene.callout, localT);
      }
    } else if (this.storyboard.style === "kinetic") {
      renderKineticScene(this.ctx2d, this.c2d.width, this.c2d.height, scene, localT, progress);
    } else if (this.storyboard.style === "realistic_doc") {
      const ctx = this.ctx2d;
      const W = this.c2d.width, H = this.c2d.height;
      const D = Math.min(W, H);
      const scenes = (this.storyboard && this.storyboard.scenes) || [];
      const scNum = scene.id || (scenes.indexOf(scene) + 1) || 1;
      const totalSc = scenes.length || 1;

      // Obsidian cinema editorial backdrop with subtle Acid-Volt top glow
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#141418"); g.addColorStop(0.5, "#0d0d10"); g.addColorStop(1, "#070709");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      const glow = ctx.createRadialGradient(W * 0.5, H * 0.34, 10, W * 0.5, H * 0.34, W * 0.62);
      glow.addColorStop(0, "rgba(215,255,62,0.12)");
      glow.addColorStop(0.55, "rgba(215,255,62,0.03)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

      // Subtle dot grid
      ctx.fillStyle = "rgba(246,243,236,0.065)";
      for (let gx = 32; gx < W; gx += 38) {
        for (let gy = 32; gy < H; gy += 38) {
          ctx.fillRect(gx, gy, 2, 2);
        }
      }

      // Animated motion frame (visualizes zoom/pan path live while scrubbing!)
      const mType = String(scene.motion || "zoom_in").toLowerCase();
      let panX = 0, panY = 0, scale = 1.0;
      if (mType.includes("zoom_in")) scale = 1.0 + progress * 0.08;
      else if (mType.includes("zoom_out")) scale = 1.08 - progress * 0.08;
      else if (mType.includes("pan_right")) panX = (progress - 0.5) * 28;
      else if (mType.includes("pan_left")) panX = (0.5 - progress) * 28;
      else if (mType.includes("tilt_up")) panY = (0.5 - progress) * 24;
      else { panX = Math.sin(progress * Math.PI) * 14; scale = 1.02 + progress * 0.03; }

      const pad = Math.round(D * 0.075);
      const fw = W - pad * 2, fh = H - pad * 2;
      ctx.save();
      ctx.translate(W / 2 + panX, H / 2 + panY);
      ctx.scale(scale, scale);
      ctx.translate(-W / 2, -H / 2);
      ctx.strokeStyle = "rgba(246,243,236,0.16)";
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, pad, fw, fh);

      // Acid-Volt viewfinder corner brackets
      const br = 28;
      ctx.strokeStyle = "#d7ff3e";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pad, pad + br); ctx.lineTo(pad, pad); ctx.lineTo(pad + br, pad);
      ctx.moveTo(pad + fw - br, pad); ctx.lineTo(pad + fw, pad); ctx.lineTo(pad + fw, pad + br);
      ctx.moveTo(pad, pad + fh - br); ctx.lineTo(pad, pad + fh); ctx.lineTo(pad + br, pad + fh);
      ctx.moveTo(pad + fw - br, pad + fh); ctx.lineTo(pad + fw, pad + fh); ctx.lineTo(pad + fw, pad + fh - br);
      ctx.stroke();
      ctx.restore();

      // Top HUD pill
      const pillText = `SCENE ${String(scNum).padStart(2, "0")} / ${String(totalSc).padStart(2, "0")}  ·  DEPTH V2 2.5D`;
      ctx.font = `700 ${Math.round(D * 0.025)}px "JetBrains Mono", Consolas, monospace`;
      const pillW = Math.min(fw - 24, ctx.measureText(pillText).width + 38);
      const pillH = Math.round(D * 0.056);
      ctx.fillStyle = "rgba(215,255,62,0.12)";
      ctx.strokeStyle = "rgba(215,255,62,0.48)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(W / 2 - pillW / 2, H * 0.19, pillW, pillH, 999); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#d7ff3e";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(pillText, W / 2, H * 0.19 + pillH / 2 + 1);

      // Motion label
      ctx.fillStyle = "#a6a197";
      ctx.font = `600 ${Math.round(D * 0.024)}px "JetBrains Mono", Consolas, monospace`;
      ctx.fillText(`CAMERA: ${mType.replace(/_/g, " ").toUpperCase()}  ·  ${dur.toFixed(1)}S`, W / 2, H * 0.285);

      // Word-wrapped narration preview card
      const rawNarr = String(scene.narration || "").trim();
      if (rawNarr) {
        ctx.fillStyle = "#f6f3ec";
        const fSz = Math.round(D * 0.041);
        ctx.font = `700 ${fSz}px "Inter", "Segoe UI", Arial, sans-serif`;
        const maxW = fw - 64;
        const words = rawNarr.split(/\s+/);
        const lines = [];
        let cur = "";
        for (const w of words) {
          const test = cur ? `${cur} ${w}` : w;
          if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; }
          else cur = test;
        }
        if (cur) lines.push(cur);
        const shown = lines.slice(0, 5);
        const lh = Math.round(fSz * 1.32);
        const startY = H * 0.44 - ((shown.length - 1) * lh) / 2;
        shown.forEach((ln, i) => ctx.fillText(ln, W / 2, startY + i * lh));
      }

      // Photo query chip (positioned cleanly above live caption band)
      const qTxt = String(scene.image_query || "").split("|")[0].trim().slice(0, 34) || "auto photo search";
      const qLbl = `PHOTO: ${qTxt}`;
      ctx.font = `700 ${Math.round(D * 0.026)}px "JetBrains Mono", Consolas, monospace`;
      const qW = Math.min(fw - 24, ctx.measureText(qLbl).width + 38);
      const qH = Math.round(D * 0.058);
      ctx.fillStyle = "rgba(255,255,255,0.065)";
      ctx.strokeStyle = "rgba(246,243,236,0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(W / 2 - qW / 2, H * 0.585, qW, qH, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#f6f3ec";
      ctx.fillText(qLbl, W / 2, H * 0.585 + qH / 2 + 1);

      ctx.fillStyle = "#a6a197";
      ctx.font = `500 ${Math.round(D * 0.023)}px "Inter", "Segoe UI", Arial, sans-serif`;
      ctx.fillText("HD photo + Depth Anything V2 renders on export", W / 2, H * 0.665);
      ctx.textBaseline = "alphabetic";
    } else {
      render2DScene(this.ctx2d, this.c2d.width, this.c2d.height, scene, localT, progress);
    }
  }
}
