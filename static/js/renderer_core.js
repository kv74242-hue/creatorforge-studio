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
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#1c1917"); g.addColorStop(0.55, "#292524"); g.addColorStop(1, "#0c0a09");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const scale = 1.0 + progress * 0.08;
      ctx.save();
      ctx.translate(W / 2, H / 2); ctx.scale(scale, scale); ctx.translate(-W / 2, -H / 2);
      ctx.strokeStyle = "rgba(245,158,11,0.45)"; ctx.lineWidth = 4;
      ctx.strokeRect(48, 84, W - 96, H - 168);
      ctx.restore();
      ctx.fillStyle = "#f59e0b"; ctx.font = `900 ${Math.round(Math.min(W, H) * 0.055)}px "Segoe UI", Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(`SCENE ${scene.id || 1} · CINEMATIC REAL`, W / 2, H * 0.36);
      ctx.fillStyle = "#f8fafc"; ctx.font = `700 ${Math.round(Math.min(W, H) * 0.036)}px "Segoe UI", Arial, sans-serif`;
      ctx.fillText((scene.motion || "zoom_in").replace(/_/g, " ").toUpperCase(), W / 2, H * 0.43);
      ctx.fillStyle = "#bae6fd"; ctx.font = `600 ${Math.round(Math.min(W, H) * 0.028)}px Consolas, monospace`;
      const qTxt = String(scene.image_query || "").split("|")[0].slice(0, 38);
      ctx.fillText(`📷 ${qTxt}`, W / 2, H * 0.51);
      ctx.fillStyle = "#e7e5e4"; ctx.font = `600 ${Math.round(Math.min(W, H) * 0.026)}px "Segoe UI", Arial, sans-serif`;
      ctx.fillText("Real HD photo/AI fetched fresh on render", W / 2, H * 0.57);
    } else {
      render2DScene(this.ctx2d, this.c2d.width, this.c2d.height, scene, localT, progress);
    }
  }
}
