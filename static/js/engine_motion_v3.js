/**
 * CreatorForge V3 — Broadcast Editorial Motion Engine (Vox / Johnny Harris / MagnatesMedia style)
 *
 * Frame-accurate deterministic HTML5 + CSS3D + SVG compositor driven by Playwright Chromium.
 * Supports BOTH:
 *   - Full layered animated scenes (multi-photo 3D collages, dossier cards, split-screen, stats, routes)
 *   - Transparent alpha overlay mode (scene.has_video_bg === true) composited over real moving HD MP4 B-roll
 */

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t)));
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
const easeOutBack = (t) => {
  const x = clamp(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const easeSpring = (t) => {
  const x = clamp(t);
  return 1 - Math.exp(-7.2 * x) * Math.cos(x * 13.5);
};
const escapeHtml = (s) =>
  String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Curated editorial color themes rotated across scenes so every cut feels directed
const THEMES = [
  { name: "volt",    bg0: "#0a0c0e", bg1: "#171d18", accent: "#d7ff3e", accent2: "#38bdf8", danger: "#ff4242", text: "#f6f5ef", dim: "rgba(246,245,239,0.58)", paper: "#f2ece0", ink: "#121316" },
  { name: "ember",   bg0: "#0e0808", bg1: "#231110", accent: "#ff5c33", accent2: "#facc15", danger: "#ff3b30", text: "#fdf6ee", dim: "rgba(253,246,238,0.58)", paper: "#f5ecdf", ink: "#171210" },
  { name: "cyan",    bg0: "#061116", bg1: "#0e2630", accent: "#2ee6d6", accent2: "#fde047", danger: "#fb7185", text: "#f0fdfa", dim: "rgba(240,253,250,0.58)", paper: "#eef3f2", ink: "#0f191d" },
  { name: "gold",    bg0: "#0f0d08", bg1: "#241d0f", accent: "#ffd43b", accent2: "#60a5fa", danger: "#ff4d4f", text: "#fffbf0", dim: "rgba(255,251,240,0.58)", paper: "#f6efe1", ink: "#16140f" },
  { name: "crimson", bg0: "#10080d", bg1: "#251120", accent: "#ff4d8d", accent2: "#d7ff3e", danger: "#ff3355", text: "#fff1f5", dim: "rgba(255,241,245,0.58)", paper: "#f4ecef", ink: "#171015" },
];

function stripFactPrefix(s) {
  return String(s || "")
    .replace(/^\s*(?:fact|number|reason|rule|step|myth|tip|point)\s*#?\d+\s*[:.)\-–—]\s*/i, "")
    .trim();
}

function extractHeadline(text, maxWords = 5) {
  const clean = stripFactPrefix(text).replace(/[“”"']/g, "").replace(/\s+/g, " ").trim();
  if (!clean) return "BREAKTHROUGH";
  const words = clean.split(" ").filter(Boolean);
  const weakEdges = new Set([
    "a", "an", "the", "of", "to", "in", "on", "at", "by", "for", "from", "with", "into", "about",
    "that", "this", "and", "or", "but", "yet", "as", "is", "are", "was", "were", "its", "our",
    "your", "their", "so", "no", "not", "only", "also", "even", "still", "just", "very", "more",
    "most", "some", "such", "both", "each", "all", "any", "every", "when", "while", "where", "then", "than",
  ]);
  let picked = [];
  if (words.length <= maxWords) {
    picked = words.slice();
  } else {
    const numIdx = words.findIndex((w) => /\d/.test(w));
    if (numIdx >= 0) {
      const start = Math.max(0, Math.min(numIdx - 1, words.length - maxWords));
      picked = words.slice(start, start + maxWords);
    } else {
      picked = words.slice(0, maxWords);
    }
  }
  while (picked.length > 2 && weakEdges.has(picked[0].toLowerCase().replace(/[^a-z]/g, ""))) picked.shift();
  while (picked.length > 2 && weakEdges.has(picked[picked.length - 1].toLowerCase().replace(/[^a-z]/g, ""))) picked.pop();
  return picked.join(" ").replace(/[.!,;:]+$/, "").toUpperCase() || words.slice(0, 3).join(" ").toUpperCase();
}

function parseStat(text) {
  const clean = stripFactPrefix(text);
  const m = clean.match(/(\$?)(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(%|×|x\b|°[CF]|km\/h|mi\/h|m\/s²?|km\/s|km\b|mph|min(?:utes?)?\b|sec(?:onds?)?\b|dB|Hz|years?|million(?:\s+km)?|billion|thousand|times)?/i);
  if (!m) return null;
  const numStr = m[2].replace(/,/g, "");
  const val = parseFloat(numStr);
  if (!Number.isFinite(val)) return null;
  const hasDecimals = m[2].includes(".");
  const decimals = hasDecimals ? Math.min(2, m[2].split(".")[1].length) : 0;
  const prefix = m[1] || "";
  const unit = (m[3] || "").toUpperCase().replace(/\bTIMES\b/, "×").replace(/\bX\b/, "×").replace(/\bMINUTES?\b/, "MIN").replace(/\bSECONDS?\b/, "SEC");
  return { raw: m[0].trim().toUpperCase(), prefix, val, decimals, unit, hasComma: m[2].includes(",") };
}

function formatCounter(stat, frac) {
  const v = stat.val * frac;
  let body = stat.decimals > 0 ? v.toFixed(stat.decimals) : String(Math.round(v));
  if (stat.hasComma || Math.abs(v) >= 1000) {
    const parts = body.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    body = parts.join(".");
  }
  return `${stat.prefix}${body}${stat.unit ? (stat.unit.length <= 2 ? stat.unit : " " + stat.unit) : ""}`;
}

function chunkWords(words, maxPerChunk = 3) {
  if (!Array.isArray(words) || !words.length) return [];
  const chunks = [];
  let cur = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    cur.push(w);
    const txt = String(w.word || "");
    const pauseNext = i + 1 < words.length && (words[i + 1].start - w.end) > 0.28;
    const punctEnd = /[.?!,;:]/.test(txt);
    if (cur.length >= maxPerChunk || punctEnd || pauseNext) {
      chunks.push({ start: cur[0].start, end: cur[cur.length - 1].end, words: cur });
      cur = [];
    }
  }
  if (cur.length) chunks.push({ start: cur[0].start, end: cur[cur.length - 1].end, words: cur });
  return chunks;
}

// Caption style presets mirrored from backend so user choice applies natively inside V4 Chromium compositor
const CAP_PRESETS = {
  volt_cinema: { accent: "#d7ff3e", ink: "#0a0a0b", upper: true, perChunk: 3, fontCls: "font-display" },
  hormozi: { accent: "#ffe500", ink: "#0a0a0b", upper: true, perChunk: 3, fontCls: "font-display" },
  editorial_serif: { accent: "#d7ff3e", ink: "#0c0c0e", upper: false, perChunk: 4, fontCls: "font-serif" },
  rick: { accent: "#00d4ff", ink: "#050709", upper: true, perChunk: 3, fontCls: "font-display" },
  zachd: { accent: "#55aaff", ink: "#050709", upper: false, perChunk: 3, fontCls: "font-display" },
  neon: { accent: "#00f0ff", ink: "#0c0614", upper: true, perChunk: 2, fontCls: "font-display" },
  minimal: { accent: "#ffffff", ink: "#0b0c0e", upper: false, perChunk: 4, fontCls: "font-mono" },
  rick_center: { accent: "#ffffff", ink: "#0a0a0b", upper: false, perChunk: 2, fontCls: "font-display" },
};

class MotionV3Engine {
  constructor(stage) {
    this.stage = stage;
    this.sb = null;
    this.W = 1080;
    this.H = 1920;
    this.D = 1080;
    this.isLand = false;
    this.chunks = [];
    this.particles = [];
    this.scenes = [];
    this.capCfg = CAP_PRESETS.volt_cinema;
    this.words = [];
  }

  init(sb, w, h) {
    this.sb = sb;
    this.W = w || 1080;
    this.H = h || 1920;
    this.D = Math.min(this.W, this.H);
    this.isLand = this.W > this.H * 1.15;
    this.scenes = Array.isArray(sb.scenes) ? sb.scenes : [];
    const presetKey = String(sb.caption_preset || "volt_cinema");
    const baseCfg = { ...(CAP_PRESETS[presetKey] || CAP_PRESETS.volt_cinema) };
    const ovr = sb.caption_overrides || {};
    if (ovr.highlight_hex && /^#[0-9a-f]{6}$/i.test(ovr.highlight_hex)) baseCfg.accent = ovr.highlight_hex;
    if (typeof ovr.uppercase === "boolean") baseCfg.upper = ovr.uppercase;
    if (Number(ovr.words_per_chunk) >= 1 && Number(ovr.words_per_chunk) <= 5) baseCfg.perChunk = Number(ovr.words_per_chunk);
    this.capCfg = baseCfg;
    this.words = Array.isArray(sb.words) ? sb.words : [];
    this.chunks = chunkWords(this.words, this.isLand ? Math.max(4, baseCfg.perChunk) : baseCfg.perChunk);
    this.totalDur = Math.max(1.0, Number(sb.duration || 10));
    this.showCaptions = sb.show_captions !== false;

    // Seed deterministic floating dust/ember particles
    this.particles = [];
    let seed = 1337;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 24; i++) {
      this.particles.push({
        x: rnd(),
        y: rnd(),
        r: 1.8 + rnd() * 4.2,
        vx: (rnd() - 0.5) * 0.028,
        vy: -(0.02 + rnd() * 0.055),
        a: 0.12 + rnd() * 0.32,
        ph: rnd() * Math.PI * 2,
      });
    }

    // Assign crisp dynamic archetypes (10 total!) so consecutive scenes NEVER repeat
    const pool = ["doc_collage", "dossier_highlight", "timeline_route", "split_compare", "quote_cinematic", "checklist_reveal", "chapter_flip", "big_stat_counter"];
    let lastTpl = "";
    const usedTpls = new Set();
    this.scenes.forEach((sc, idx) => {
      if (sc.v3_template) {
        lastTpl = sc.v3_template;
        usedTpls.add(lastTpl);
        return;
      }
      const txt = stripFactPrefix(sc.narration || sc.text || "");
      const hasStat = Boolean(parseStat(txt));
      const imgs = sc.media_images || [];
      let tpl = "";
      if (idx === 0) {
        tpl = "hook_slam";
      } else if (idx === this.scenes.length - 1 && this.scenes.length >= 4) {
        tpl = "finale_punch";
      } else {
        const pref = [];
        if (hasStat) pref.push("big_stat_counter");
        if (/\b(three|3|rules?|reasons?|steps?|tips?|ways?|things?|secrets?)\b/i.test(txt)) pref.push("checklist_reveal");
        if (/\b(quote|said|told|truth is|realize|remember|lesson|turns out)\b/i.test(txt)) pref.push("quote_cinematic");
        if (/\b(secret|hidden|proof|fact|scientist|discovered|report|study|banned|concrete|verified)\b/i.test(txt)) pref.push("dossier_highlight");
        if (/\b(first|then|next|travel|path|route|year|century|km|miles|timeline|history|map|spread|roads?)\b/i.test(txt)) pref.push("timeline_route");
        if (/\b(vs|versus|compare|instead|but|however|while|unlike|modern|ancient|today|then|now)\b/i.test(txt)) pref.push("split_compare");
        if (idx === Math.floor(this.scenes.length / 2) && this.scenes.length >= 6) pref.push("chapter_flip");
        if (imgs.length >= 2) pref.push("doc_collage");
        const cand = [...pref, ...pool].filter((p) => p !== lastTpl && (p !== "big_stat_counter" || hasStat));
        const unused = cand.filter((p) => !usedTpls.has(p));
        tpl = unused[0] || cand[0] || "doc_collage";
      }
      sc.v3_template = tpl;
      lastTpl = tpl;
      usedTpls.add(tpl);
    });

    this.stage.style.width = `${this.W}px`;
    this.stage.style.height = `${this.H}px`;
    this.renderAt(0);
  }

  findSceneAt(t) {
    if (!this.scenes.length) return { sc: {}, idx: 0 };
    for (let i = 0; i < this.scenes.length; i++) {
      const s = this.scenes[i];
      if (t < Number(s.end || 0) || i === this.scenes.length - 1) {
        return { sc: s, idx: i };
      }
    }
    return { sc: this.scenes[this.scenes.length - 1], idx: this.scenes.length - 1 };
  }

  renderParticles(localT, globalT, th, isOverlay) {
    const mult = isOverlay ? 0.65 : 1.0;
    let out = "";
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const px = ((p.x + p.vx * globalT) % 1 + 1) % 1;
      const py = ((p.y + p.vy * globalT) % 1 + 1) % 1;
      const pulse = 0.6 + 0.4 * Math.sin(globalT * 2.1 + p.ph);
      const color = i % 3 === 0 ? th.accent : "#ffffff";
      out += `<div style="position:absolute;left:${(px * 100).toFixed(2)}%;top:${(py * 100).toFixed(2)}%;width:${p.r * (this.D / 720)}px;height:${p.r * (this.D / 720)}px;border-radius:50%;background:${color};opacity:${(p.a * pulse * mult).toFixed(3)};box-shadow:0 0 ${p.r * 3}px ${color};pointer-events:none;"></div>`;
    }
    return out;
  }

  renderBackdrop(sc, idx, localT, dur, prog, globalT, th) {
    if (sc.has_video_bg) {
      // Transparent center over real moving HD MP4 B-roll — add sleek top/bottom vignette scrims + subtle tint
      return `
        <div style="position:absolute;inset:0;background:
          linear-gradient(180deg, rgba(5,7,10,0.72) 0%, rgba(5,7,10,0.18) 28%, rgba(5,7,10,0.22) 62%, rgba(5,7,10,0.88) 100%),
          radial-gradient(circle at 50% 42%, transparent 35%, rgba(0,0,0,0.52) 100%);
        "></div>
        <div style="position:absolute;inset:0;background:linear-gradient(135deg, ${th.accent}10 0%, transparent 45%, ${th.accent2}0d 100%);mix-blend-mode:screen;"></div>
      `;
    }

    const imgs = sc.media_images || [];
    const bgImg = imgs[0] || "";
    const zoom = 1.05 + 0.14 * easeOutCubic(prog);
    const panX = (idx % 2 === 0 ? -1 : 1) * (prog - 0.5) * 4.5;
    const panY = Math.sin(globalT * 0.6) * 1.1;

    return `
      <div style="position:absolute;inset:0;background:linear-gradient(155deg, ${th.bg1} 0%, ${th.bg0} 62%, #050608 100%);"></div>
      ${bgImg ? `
        <div style="position:absolute;inset:-6%;overflow:hidden;">
          <img src="${bgImg}" style="width:100%;height:100%;object-fit:cover;
            filter:${window.__CF_FAST_MODE ? "saturate(1.12) brightness(0.26)" : `blur(${sc.v3_template === "hook_slam" || sc.v3_template === "finale_punch" ? 2 : 16}px) saturate(1.18) contrast(1.12) brightness(${sc.v3_template === "hook_slam" ? 0.54 : 0.28})`};
            transform:scale(${zoom.toFixed(4)}) translate(${panX.toFixed(2)}%, ${panY.toFixed(2)}%);" />
        </div>
      ` : ""}
      <div style="position:absolute;inset:0;background:
        radial-gradient(ellipse at ${50 + Math.sin(globalT * 0.5) * 14}% ${36 + Math.cos(globalT * 0.4) * 8}%, ${th.accent}24 0%, transparent 56%),
        linear-gradient(180deg, rgba(6,7,10,0.72) 0%, rgba(6,7,10,0.22) 38%, rgba(6,7,10,0.78) 100%);
      "></div>
      <!-- Animated subtle editorial grid -->
      <div style="position:absolute;inset:0;opacity:0.13;
        background-image:linear-gradient(to right, rgba(255,255,255,0.24) 1px, transparent 1px),
                         linear-gradient(to bottom, rgba(255,255,255,0.24) 1px, transparent 1px);
        background-size:${Math.round(this.D * 0.085)}px ${Math.round(this.D * 0.085)}px;
        background-position:0px ${(globalT * 18).toFixed(1)}px;
        mask-image:radial-gradient(circle at 50% 45%, black 15%, transparent 78%);
        -webkit-mask-image:radial-gradient(circle at 50% 45%, black 15%, transparent 78%);
      "></div>
    `;
  }

  renderAmbientFX(sc, globalT, th) {
    if (sc.has_video_bg) return "";
    const D = this.D;
    const allTxt = `${this.sb?.title || ""} ${sc.narration || ""} ${sc.section_tag || ""}`.toLowerCase();
    if (/\b(space|star|sun|solar|light|photon|galaxy|planet|orbit|black hole|cosmos|universe|nasa|moon|mars)\b/.test(allTxt)) {
      // Twinkling starfield + 2 diagonal meteor streaks
      const m1 = (globalT * 0.42) % 1;
      const m2 = ((globalT * 0.31) + 0.52) % 1;
      const stars = Array.from({ length: 18 }, (_, i) => {
        const sx = ((i * 37.3 + 11) % 96) + 2;
        const sy = ((i * 53.7 + 7) % 92) + 4;
        const tw = 0.25 + 0.75 * Math.abs(Math.sin(globalT * (1.8 + (i % 5) * 0.6) + i));
        const sz = (i % 4 === 0 ? 4 : 2.5) * (D / 720);
        return `<div style="position:absolute;left:${sx.toFixed(1)}%;top:${sy.toFixed(1)}%;width:${sz.toFixed(1)}px;height:${sz.toFixed(1)}px;border-radius:50%;background:#fff;opacity:${(tw * 0.55).toFixed(2)};box-shadow:0 0 ${sz * 2}px ${th.accent2};"></div>`;
      }).join("");
      return `${stars}
        <div style="position:absolute;left:${(m1 * 120 - 15).toFixed(1)}%;top:${(m1 * 70 - 5).toFixed(1)}%;width:${D * 0.22}px;height:2px;background:linear-gradient(90deg, transparent, ${th.accent}, #fff);transform:rotate(28deg);opacity:${(Math.sin(m1 * Math.PI) * 0.65).toFixed(2)};pointer-events:none;"></div>
        <div style="position:absolute;left:${(115 - m2 * 125).toFixed(1)}%;top:${(m2 * 65 + 8).toFixed(1)}%;width:${D * 0.16}px;height:2px;background:linear-gradient(90deg, #fff, ${th.accent2}, transparent);transform:rotate(-24deg);opacity:${(Math.sin(m2 * Math.PI) * 0.48).toFixed(2)};pointer-events:none;"></div>`;
    }
    if (/\b(volcano|magma|lava|heat|fire|burn|thermal|plasma|explode|eruption|degrees|hot)\b/.test(allTxt)) {
      const embers = Array.from({ length: 16 }, (_, i) => {
        const ex = ((i * 29.1 + Math.sin(globalT * 1.4 + i) * 5) % 94) + 3;
        const ey = (105 - ((globalT * (14 + (i % 6) * 5) + i * 19) % 115));
        const sz = (3 + (i % 4) * 2) * (D / 720);
        return `<div style="position:absolute;left:${ex.toFixed(1)}%;top:${ey.toFixed(1)}%;width:${sz.toFixed(1)}px;height:${sz.toFixed(1)}px;border-radius:50%;background:${i % 2 === 0 ? "#ff6a2b" : "#ffd43b"};opacity:${(0.35 + 0.45 * Math.sin(globalT * 4 + i)).toFixed(2)};box-shadow:0 0 ${sz * 3}px #ff5c33;"></div>`;
      }).join("");
      return `${embers}
        <div style="position:absolute;left:0;right:0;bottom:0;height:36%;background:radial-gradient(ellipse at 50% 100%, rgba(255,92,40,${(0.18 + 0.08 * Math.sin(globalT * 2.4)).toFixed(3)}) 0%, transparent 72%);pointer-events:none;"></div>`;
    }
    if (/\b(ai|software|code|cyber|tech|digital|server|algorithm|creator|studio|data|future|laptop)\b/.test(allTxt)) {
      const scanY = (globalT * 19) % 100;
      return `
        <div style="position:absolute;left:0;right:0;top:${scanY.toFixed(1)}%;height:2px;background:linear-gradient(90deg, transparent, ${th.accent}88, ${th.accent2}88, transparent);box-shadow:0 0 18px ${th.accent}55;pointer-events:none;"></div>
        <svg viewBox="0 0 1000 1000" style="position:absolute;inset:0;width:100%;height:100%;opacity:0.12;pointer-events:none;">
          <line x1="120" y1="0" x2="120" y2="1000" stroke="${th.accent}" stroke-width="1.5" stroke-dasharray="12 24" stroke-dashoffset="${(-globalT * 36).toFixed(1)}"/>
          <line x1="880" y1="0" x2="880" y2="1000" stroke="${th.accent2}" stroke-width="1.5" stroke-dasharray="12 24" stroke-dashoffset="${(globalT * 28).toFixed(1)}"/>
        </svg>`;
    }
    // History / Empire / Travel / Documentary — warm rotating compass ring + drifting golden light leak
    const leakX = 18 + Math.sin(globalT * 0.42) * 28;
    return `
      <svg viewBox="0 0 400 400" style="position:absolute;left:50%;top:48%;width:${D * 1.15}px;height:${D * 1.15}px;transform:translate(-50%,-50%) rotate(${(globalT * 4.5).toFixed(1)}deg);opacity:0.065;pointer-events:none;">
        <circle cx="200" cy="200" r="185" fill="none" stroke="${th.accent}" stroke-width="1.5" stroke-dasharray="6 14"/>
        <circle cx="200" cy="200" r="135" fill="none" stroke="#ffffff" stroke-width="1" stroke-dasharray="2 10"/>
        <line x1="200" y1="10" x2="200" y2="390" stroke="${th.accent}" stroke-width="0.9"/>
        <line x1="10" y1="200" x2="390" y2="200" stroke="${th.accent}" stroke-width="0.9"/>
      </svg>
      <div style="position:absolute;left:${leakX.toFixed(1)}%;top:-10%;width:55%;height:120%;background:radial-gradient(ellipse at 50% 45%, rgba(255,212,110,0.085) 0%, transparent 62%);pointer-events:none;"></div>`;
  }

  renderChrome(sc, idx, localT, globalT, th) {
    const D = this.D;
    const progressPct = clamp(globalT / this.totalDur) * 100;
    const tagText = String(sc.section_tag || (idx === 0 ? "LIVE BRIEF" : idx === this.scenes.length - 1 ? "FINAL TAKE" : `CHAPTER 0${idx + 1}`)).toUpperCase();
    const enter = easeOutExpo(localT / 0.35);
    const blink = Math.sin(globalT * 5.2) > -0.15 ? 1 : 0.3;

    // Live audio-reactive mini equalizer responding to active spoken word!
    const speaking = this.words.some((w) => globalT >= w.start - 0.04 && globalT <= w.end + 0.06);
    const eqBars = Array.from({ length: 7 }, (_, bi) => {
      const amp = speaking ? 0.32 + 0.68 * Math.abs(Math.sin(globalT * (9 + bi * 2.1) + bi * 1.3)) : 0.18;
      const hPx = Math.max(4, Math.round(D * 0.022 * amp));
      return `<span style="width:${Math.max(2.5, D * 0.004)}px;height:${hPx}px;background:${th.accent};border-radius:99px;opacity:${speaking ? 0.92 : 0.42};"></span>`;
    }).join("");

    // Corner viewfinder ticks + live top progress rail + editorial chapter stamp
    const tick = Math.round(D * 0.032);
    const pad = Math.round(D * 0.045);
    const bStyle = `position:absolute;width:${tick}px;height:${tick}px;border-color:${th.accent}88;border-style:solid;pointer-events:none;`;

    return `
      <!-- Top progress rail -->
      <div style="position:absolute;left:0;top:0;width:100%;height:${Math.max(4, Math.round(D * 0.006))}px;background:rgba(255,255,255,0.12);z-index:80;">
        <div style="width:${progressPct.toFixed(2)}%;height:100%;background:${th.accent};box-shadow:0 0 14px ${th.accent};"></div>
      </div>

      <!-- Subtle corner viewfinder ticks -->
      <div style="${bStyle}left:${pad}px;top:${pad + 18}px;border-width:3px 0 0 3px;z-index:60;"></div>
      <div style="${bStyle}right:${pad}px;top:${pad + 18}px;border-width:3px 3px 0 0;z-index:60;"></div>
      <div style="${bStyle}left:${pad}px;bottom:${pad}px;border-width:0 0 3px 3px;z-index:60;"></div>
      <div style="${bStyle}right:${pad}px;bottom:${pad}px;border-width:0 3px 3px 0;z-index:60;"></div>

      <!-- Top Chapter Eyebrow + Live Audio Equalizer -->
      <div style="position:absolute;left:${pad + 16}px;right:${pad + 16}px;top:${pad + 34}px;display:flex;justify-content:space-between;align-items:center;z-index:65;transform:translateY(${(1 - enter) * -18}px);opacity:${enter.toFixed(3)};">
        <div style="display:flex;align-items:center;gap:${D * 0.012}px;padding:${D * 0.009}px ${D * 0.02}px;background:rgba(10,12,15,0.72);border:1.5px solid ${th.accent}66;border-radius:999px;backdrop-filter:blur(8px);">
          <span style="width:${D * 0.012}px;height:${D * 0.012}px;border-radius:50%;background:${th.accent};opacity:${blink};box-shadow:0 0 10px ${th.accent};"></span>
          <span class="font-mono" style="font-size:${D * 0.022}px;font-weight:700;letter-spacing:0.12em;color:${th.accent};">${escapeHtml(tagText)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:${D * 0.018}px;">
          <div style="display:flex;align-items:center;gap:${Math.max(2, D * 0.004)}px;height:${D * 0.024}px;padding:0 ${D * 0.012}px;background:rgba(10,12,15,0.58);border-radius:999px;">${eqBars}</div>
          <div class="font-mono" style="font-size:${D * 0.021}px;font-weight:700;letter-spacing:0.08em;color:rgba(255,255,255,0.72);padding:${D * 0.008}px ${D * 0.016}px;background:rgba(10,12,15,0.58);border-radius:8px;">
            ${String(idx + 1).padStart(2, "0")} / ${String(this.scenes.length).padStart(2, "0")}
          </div>
        </div>
      </div>
    `;
  }

  renderHookSlam(sc, localT, dur, prog, globalT, th) {
    const D = this.D, W = this.W, H = this.H;
    const raw = stripFactPrefix(sc.narration || sc.text || "WATCH THIS");
    const headline = extractHeadline(raw, 5).split(" ");
    const subTag = (sc.callout || (sc.has_video_bg ? "REAL FOOTAGE // WATCH" : "WAIT FOR IT")).toUpperCase();
    const img = (sc.media_images || [])[0] || "";

    // Explosive camera punch + micro-shake in first 0.5s
    const punch = 1.0 + 0.14 * Math.pow(1 - clamp(localT / 0.36), 2);
    const shake = localT < 0.34 ? Math.sin(localT * 85) * 14 * (1 - localT / 0.34) : 0;
    const hiSweep = easeOutExpo((localT - 0.18) / 0.42) * 100;
    const reticleRot = globalT * 38;

    // Stacked kinetic slam words — full solid volt pill behind highlighted word for 100% crisp legibility!
    let stackHtml = "";
    const fontSize = headline.length > 3 ? D * 0.11 : D * 0.132;
    const hotIdx = headline.length - 1;
    headline.forEach((word, i) => {
      const wt = easeSpring((localT - i * 0.08) / 0.48);
      const isHot = i === hotIdx;
      const pillScale = easeOutBack((localT - 0.12 - i * 0.06) / 0.32);
      stackHtml += `
        <div style="display:inline-block;margin:${D * 0.008}px ${D * 0.014}px;position:relative;
          transform:translateY(${((1 - wt) * 70).toFixed(1)}px) scale(${(0.65 + 0.35 * wt).toFixed(3)}) rotate(${((i % 2 === 0 ? -1 : 1) * (1 - wt) * 7).toFixed(1)}deg);
          opacity:${clamp((localT - i * 0.08) / 0.12).toFixed(3)};">
          ${isHot
            ? `<span class="font-display" style="display:inline-block;padding:${D * 0.006}px ${D * 0.028}px;background:${th.accent};color:${th.ink};border-radius:${D * 0.018}px;font-size:${fontSize}px;line-height:0.98;text-transform:uppercase;transform:skewX(-6deg) scale(${(0.86 + 0.14 * pillScale).toFixed(3)});box-shadow:0 14px 36px ${th.accent}66, 0 8px 20px rgba(0,0,0,0.72);">${escapeHtml(word)}</span>`
            : `<span class="font-display" style="font-size:${fontSize}px;line-height:0.98;text-transform:uppercase;color:#ffffff;text-shadow:0 ${D * 0.01}px ${D * 0.032}px rgba(0,0,0,0.92), -4px -4px 0 #050507, 4px -4px 0 #050507, -4px 4px 0 #050507, 4px 4px 0 #050507;">${escapeHtml(word)}</span>`
          }
        </div>
      `;
    });

    // Subtle kinetic radial speed lines on hook burst
    const lineOp = clamp(1 - localT / 0.8) * 0.45;
    const speedLines = lineOp > 0.02
      ? `<div style="position:absolute;inset:-20%;opacity:${lineOp.toFixed(3)};background:repeating-conic-gradient(from ${(globalT * 20).toFixed(1)}deg at 50% 45%, ${th.accent}55 0deg 2.2deg, transparent 2.2deg 18deg);mask-image:radial-gradient(circle at 50% 45%, transparent 26%, black 66%);-webkit-mask-image:radial-gradient(circle at 50% 45%, transparent 26%, black 66%);pointer-events:none;"></div>`
      : "";

    return `
      ${speedLines}
      <!-- Rotating viewfinder focus ring -->
      <svg viewBox="0 0 400 400" style="position:absolute;left:50%;top:44%;width:${D * 0.78}px;height:${D * 0.78}px;transform:translate(-50%,-50%) rotate(${reticleRot.toFixed(1)}deg) scale(${(0.92 + 0.1 * easeOutExpo(localT / 0.4)).toFixed(3)});opacity:0.28;pointer-events:none;">
        <circle cx="200" cy="200" r="184" fill="none" stroke="${th.accent}" stroke-width="2.5" stroke-dasharray="18 28" />
        <circle cx="200" cy="200" r="154" fill="none" stroke="#fff" stroke-width="1.4" stroke-dasharray="4 16" />
      </svg>

      <!-- Full-bleed dramatic hero image burst behind hook typography -->
      ${(!sc.has_video_bg && img) ? `
        <div style="position:absolute;inset:-4%;overflow:hidden;
          transform:scale(${(punch * (1.02 + 0.14 * easeOutCubic(prog))).toFixed(3)}) translateX(${shake.toFixed(1)}px);opacity:0.92;z-index:8;">
          <img src="${img}" style="width:100%;height:100%;object-fit:cover;filter:contrast(1.2) saturate(1.22) brightness(0.62);" />
          <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 42%, transparent 18%, rgba(5,7,10,0.82) 78%),linear-gradient(180deg, rgba(5,7,10,0.72) 0%, rgba(5,7,10,0.22) 42%, rgba(5,7,10,0.92) 100%);"></div>
        </div>
      ` : ""}

      <!-- Stacked Explosive Headline -->
      <div style="position:absolute;left:${D * 0.06}px;right:${D * 0.06}px;top:${sc.has_video_bg ? 32 : 34}%;text-align:center;
        transform:scale(${punch.toFixed(3)}) translateX(${shake.toFixed(1)}px);z-index:30;">
        <div style="display:inline-block;margin-bottom:${D * 0.024}px;padding:${D * 0.01}px ${D * 0.026}px;
          background:${th.danger};color:#fff;border-radius:8px;transform:skewX(-10deg) scale(${easeOutBack(localT / 0.35).toFixed(3)});
          box-shadow:0 10px 28px ${th.danger}66;">
          <span class="font-mono" style="font-size:${D * 0.027}px;font-weight:900;letter-spacing:0.14em;">&#9889; ${escapeHtml(subTag)}</span>
        </div>
        <div style="line-height:0.98;">${stackHtml}</div>
      </div>
    `;
  }

  renderDocCollage(sc, idx, localT, dur, prog, globalT, th) {
    const D = this.D;
    const imgs = sc.media_images || [];
    const imgA = imgs[0] || "";
    const imgB = imgs[1] || imgs[0] || "";
    const headline = extractHeadline(sc.narration || sc.text || "", 4);
    const callout = String(sc.callout || `EXHIBIT 0${idx + 1}`).toUpperCase();

    const s1 = easeSpring((localT - 0.04) / 0.65);
    const s2 = easeSpring((localT - 0.36) / 0.68);
    const draw = clamp((localT - 0.52) / 0.65);
    const circLen = 920;
    const arrowLen = 300;
    const drift = Math.sin(globalT * 0.9) * 6;

    // Video BG mode: floating side editorial evidence card instead of covering the moving footage!
    if (sc.has_video_bg) {
      return `
        <div style="position:absolute;left:${D * 0.08}px;right:${D * 0.08}px;top:17%;z-index:28;
          transform:translateY(${((1 - s1) * -45).toFixed(1)}px);opacity:${clamp(localT / 0.25).toFixed(3)};">
          <div style="display:inline-block;padding:${D * 0.008}px ${D * 0.018}px;background:${th.accent};color:${th.ink};border-radius:6px;margin-bottom:${D * 0.014}px;">
            <span class="font-mono" style="font-size:${D * 0.022}px;font-weight:900;letter-spacing:0.1em;">${escapeHtml(callout)}</span>
          </div>
          <div class="font-display" style="font-size:${D * 0.084}px;line-height:0.98;color:#fff;text-shadow:0 8px 30px rgba(0,0,0,0.92);">${escapeHtml(headline)}</div>
        </div>
        ${imgA ? `
          <div style="position:absolute;right:${D * 0.06}px;top:40%;width:${D * 0.38}px;padding:${D * 0.014}px ${D * 0.014}px ${D * 0.042}px;
            background:${th.paper};box-shadow:0 ${D * 0.03}px ${D * 0.06}px rgba(0,0,0,0.75);
            transform:perspective(900px) rotateY(-12deg) rotate(${(6 + Math.sin(globalT) * 1.4).toFixed(1)}deg) translateX(${((1 - s2) * 180).toFixed(1)}px);z-index:32;">
            <div style="position:absolute;top:-14px;left:36%;width:34%;height:26px;background:rgba(255,244,186,0.72);transform:rotate(-4deg);"></div>
            <img src="${imgA}" style="width:100%;aspect-ratio:4/3;object-fit:cover;display:block;" />
            <div class="font-mono" style="margin-top:8px;font-size:${D * 0.017}px;font-weight:800;color:${th.ink};text-align:center;">ARCHIVE REF // 0${idx + 1}</div>
          </div>
        ` : ""}
      `;
    }

    const isL = this.isLand;
    return `
      <!-- Top Kinetic Editorial Title -->
      <div style="position:absolute;left:${isL ? "5%" : `${D * 0.07}px`};right:${isL ? "54%" : `${D * 0.07}px`};top:${isL ? "22%" : "14%"};z-index:35;
        transform:translateY(${((1 - s1) * -32).toFixed(1)}px);opacity:${clamp(localT / 0.22).toFixed(3)};">
        <div style="display:inline-flex;align-items:center;gap:10px;padding:${D * 0.008}px ${D * 0.02}px;background:${th.accent};color:${th.ink};margin-bottom:${D * 0.014}px;transform:skewX(-6deg);">
          <span class="font-mono" style="font-size:${D * 0.022}px;font-weight:900;letter-spacing:0.12em;">${escapeHtml(callout)}</span>
        </div>
        <div class="font-display" style="font-size:${isL ? D * 0.082 : D * 0.088}px;line-height:0.96;color:#fff;text-shadow:0 8px 30px rgba(0,0,0,0.9);">${escapeHtml(headline)}</div>
      </div>

      <!-- Layered Polaroid Card A -->
      <div style="position:absolute;left:${isL ? "46%" : `${D * 0.06}px`};top:${isL ? "18%" : "29%"};width:${isL ? `${D * 0.44}px` : `${D * 0.62}px`};padding:${D * 0.016}px ${D * 0.016}px ${D * 0.048}px;
        background:${th.paper};border-radius:4px;
        box-shadow:0 ${D * 0.036}px ${D * 0.07}px rgba(0,0,0,0.82);
        transform:perspective(1100px) rotateY(${(9 - prog * 5).toFixed(1)}deg) rotate(${(-5.5 + prog * 2.2).toFixed(2)}deg) translateX(${((1 - s1) * -220).toFixed(1)}px) translateY(${drift.toFixed(1)}px);
        z-index:22;">
        <div style="position:absolute;top:-16px;left:34%;width:32%;height:30px;background:rgba(248,236,164,0.78);box-shadow:0 2px 8px rgba(0,0,0,0.2);transform:rotate(-5deg);"></div>
        <div style="width:100%;aspect-ratio:4/3.8;overflow:hidden;background:#111;">
          ${imgA ? `<img src="${imgA}" style="width:100%;height:100%;object-fit:cover;transform:scale(${(1.04 + prog * 0.14).toFixed(3)});filter:contrast(1.12) saturate(1.14);" />` : ""}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:${D * 0.012}px;">
          <span class="font-mono" style="font-size:${D * 0.018}px;font-weight:800;color:${th.ink};">FIG. ${idx + 1}.A</span>
          <span class="font-mono" style="font-size:${D * 0.017}px;font-weight:700;color:#555;">VERIFIED SOURCE</span>
        </div>
      </div>

      <!-- Layered Polaroid Card B -->
      <div style="position:absolute;right:${isL ? "4%" : `${D * 0.055}px`};top:${isL ? "27%" : "43%"};width:${isL ? `${D * 0.36}px` : `${D * 0.48}px`};padding:${D * 0.014}px ${D * 0.014}px ${D * 0.042}px;
        background:${th.paper};border-radius:4px;
        box-shadow:0 ${D * 0.04}px ${D * 0.08}px rgba(0,0,0,0.88);
        transform:perspective(1100px) rotateY(${(-10 + prog * 4).toFixed(1)}deg) rotate(${(6.5 - prog * 2.5).toFixed(2)}deg) translateX(${((1 - s2) * 240).toFixed(1)}px) translateY(${(-drift * 0.8).toFixed(1)}px);
        z-index:26;">
        <div style="position:absolute;top:-14px;right:20%;width:34%;height:26px;background:rgba(215,255,62,0.72);transform:rotate(9deg);"></div>
        <div style="width:100%;aspect-ratio:4/3.5;overflow:hidden;background:#111;">
          ${imgB ? `<img src="${imgB}" style="width:100%;height:100%;object-fit:cover;transform:scale(${(1.16 - prog * 0.12).toFixed(3)});filter:contrast(1.15) saturate(1.18);" />` : ""}
        </div>
        <div class="font-mono" style="margin-top:${D * 0.01}px;font-size:${D * 0.017}px;font-weight:900;color:${th.danger};text-align:center;">DETAIL ZOOM // +240%</div>
      </div>

      <!-- Hand-drawn Animated SVG Marker Circle + Connecting Arrow (portrait focal overlay) -->
      ${isL ? "" : `
      <svg viewBox="0 0 1080 1920" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:34;">
        <ellipse cx="420" cy="790" rx="225" ry="165" fill="none" stroke="${th.accent}" stroke-width="9" stroke-linecap="round"
          stroke-dasharray="${circLen}" stroke-dashoffset="${(circLen * (1 - easeOutCubic(draw))).toFixed(1)}"
          transform="rotate(-8 420 790)" style="filter:drop-shadow(0 0 12px ${th.accent}aa);" />
        <path d="M 590 730 C 700 680, 790 730, 780 845" fill="none" stroke="${th.danger}" stroke-width="8" stroke-linecap="round"
          stroke-dasharray="${arrowLen}" stroke-dashoffset="${(arrowLen * (1 - easeOutCubic(clamp((localT - 0.65) / 0.45)))).toFixed(1)}" />
        <path d="M 758 815 L 780 852 L 808 820" fill="none" stroke="${th.danger}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"
          opacity="${clamp((localT - 0.95) / 0.15).toFixed(2)}" />
      </svg>`}
    `;
  }

  renderBigStatCounter(sc, idx, localT, dur, prog, globalT, th) {
    const D = this.D;
    const raw = stripFactPrefix(sc.narration || sc.text || "");
    const stat = parseStat(raw) || { raw: "100%", prefix: "", val: 100, decimals: 0, unit: "%", hasComma: false };
    const rollFrac = easeOutExpo(clamp((localT - 0.05) / 0.92));
    const displayVal = formatCounter(stat, rollFrac);
    const label = String(sc.section_tag || sc.callout || extractHeadline(raw, 3)).toUpperCase();
    const enter = easeSpring(localT / 0.55);
    const isThermal = /°[CF]|\b(degrees?|heat|hot|hotter|boil|melt|plasma|fire|temp)\b/i.test(raw);
    const isSpeed = /km\/h|mi\/h|mph|m\/s|\b(speed|fast|faster|bullet|race|racing|velocity|hypersonic)\b/i.test(raw);
    const isDistance = /\b(km|miles?|light[- ]?years?|distance|across|far|orbit)\b/i.test(raw) && !isSpeed;
    const rawUnit = String(stat.unit || "").replace(/\bMILLION\s*/i, "").replace(/\bBILLION\s*/i, "").replace(/\bTHOUSAND\s*/i, "").trim();
    const metricLabel = rawUnit || (isThermal ? "DEGREES" : (isDistance ? "DISTANCE" : (sc.callout || "KEY METRIC").toUpperCase()));
    const numFont = displayVal.length > 9 ? D * 0.112 : displayVal.length > 6 ? D * 0.14 : D * 0.175;

    // Seed bars deterministically from narration length & stat value so every chart looks distinct
    const seedVal = Math.max(1, Math.round(stat.val) + raw.length * 7);
    const barHeights = [0.22 + ((seedVal % 11) / 100), 0.36 + ((seedVal % 17) / 100), 0.50 + ((seedVal % 15) / 100), 0.68 + ((seedVal % 13) / 100), 1.0];
    const barsHtml = barHeights
      .map((bh, bi) => {
        const bProg = easeSpring((localT - 0.16 - bi * 0.07) / 0.55);
        const hPct = Math.round(clamp(bh, 0.14, 1.0) * 100 * bProg);
        const isLast = bi === barHeights.length - 1;
        return `<div style="flex:1;height:100%;display:flex;align-items:flex-end;">
          <div style="width:100%;height:${hPct}%;border-radius:10px 10px 3px 3px;
            background:${isLast ? `linear-gradient(180deg, ${th.accent}, ${th.accent2})` : "rgba(255,255,255,0.22)"};
            box-shadow:${isLast ? `0 0 28px ${th.accent}77` : "none"};"></div>
        </div>`;
      })
      .join("");

    // Specialized top visual module based on actual metric type!
    let topViz = "";
    if (isSpeed) {
      const sweepDeg = lerp(-125, 110, rollFrac);
      topViz = `
        <svg viewBox="0 0 420 260" style="width:${D * 0.78}px;height:${D * 0.48}px;overflow:visible;">
          <defs><linearGradient id="spdG" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="${th.accent2}"/><stop offset="100%" stop-color="${th.accent}"/></linearGradient></defs>
          <path d="M 48 220 A 162 162 0 1 1 372 220" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="26" stroke-linecap="round"/>
          <path d="M 48 220 A 162 162 0 1 1 372 220" fill="none" stroke="url(#spdG)" stroke-width="26" stroke-linecap="round"
            stroke-dasharray="620" stroke-dashoffset="${(620 * (1 - rollFrac * 0.92)).toFixed(1)}" style="filter:drop-shadow(0 0 16px ${th.accent}aa);"/>
          <g transform="translate(210,210) rotate(${sweepDeg.toFixed(1)})">
            <line x1="0" y1="0" x2="0" y2="-134" stroke="#ffffff" stroke-width="8" stroke-linecap="round"/>
            <circle r="18" fill="${th.accent}" stroke="#090b0e" stroke-width="5"/>
          </g>
        </svg>
        <div style="margin-top:-${D * 0.03}px;text-align:center;">
          <div class="font-mono" style="font-size:${D * 0.025}px;font-weight:900;letter-spacing:0.16em;color:${th.accent2};">VELOCITY // ${escapeHtml(metricLabel)}</div>
          <div class="font-display" style="font-size:${numFont}px;line-height:0.96;color:${th.accent};text-shadow:0 0 36px ${th.accent}66;">${escapeHtml(displayVal)}</div>
        </div>
      `;
    } else if (isThermal) {
      const fillPct = Math.round(clamp(0.18 + 0.78 * rollFrac) * 100);
      topViz = `
        <div style="display:flex;align-items:center;gap:${D * 0.055}px;">
          <div style="position:relative;width:${D * 0.11}px;height:${D * 0.50}px;border-radius:999px;background:rgba(255,255,255,0.12);border:4px solid rgba(255,255,255,0.34);overflow:hidden;box-shadow:0 0 40px rgba(255,70,30,0.35);">
            <div style="position:absolute;bottom:0;left:0;right:0;height:${fillPct}%;background:linear-gradient(180deg, #ff2a2a, #ff7a18 55%, #facc15);box-shadow:0 0 30px #ff5c33;"></div>
          </div>
          <div style="text-align:left;">
            <div class="font-mono" style="font-size:${D * 0.025}px;font-weight:900;letter-spacing:0.16em;color:#ff8a4c;margin-bottom:8px;">THERMAL // ${escapeHtml(metricLabel)}</div>
            <div class="font-display" style="font-size:${numFont}px;line-height:0.94;color:#ff5c33;text-shadow:0 0 38px rgba(255,92,51,0.55);">${escapeHtml(displayVal)}</div>
            <div class="font-mono" style="margin-top:12px;font-size:${D * 0.021}px;color:rgba(255,255,255,0.72);">CRITICAL THRESHOLD</div>
          </div>
        </div>
      `;
    } else if (isDistance) {
      const orbT = clamp(rollFrac);
      const ox = lerp(52, 368, orbT);
      const oy = 165 - Math.sin(orbT * Math.PI) * 95;
      topViz = `
        <div style="text-align:center;">
          <div class="font-mono" style="font-size:${D * 0.025}px;font-weight:900;letter-spacing:0.16em;color:${th.accent2};margin-bottom:8px;">SPAN // ${escapeHtml(metricLabel)}</div>
          <div class="font-display" style="font-size:${numFont}px;line-height:0.94;color:${th.accent};text-shadow:0 0 38px ${th.accent}66;">${escapeHtml(displayVal)}</div>
          <svg viewBox="0 0 420 205" style="width:${D * 0.80}px;height:${D * 0.36}px;margin-top:6px;">
            <path d="M 52 165 Q 210 -25 368 165" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="5" stroke-dasharray="10 10"/>
            <path d="M 52 165 Q 210 -25 368 165" fill="none" stroke="${th.accent}" stroke-width="7" stroke-linecap="round"
              stroke-dasharray="430" stroke-dashoffset="${(430 * (1 - orbT)).toFixed(1)}" style="filter:drop-shadow(0 0 12px ${th.accent});"/>
            <circle cx="52" cy="165" r="14" fill="${th.accent2}"/>
            <circle cx="368" cy="165" r="14" fill="${th.accent}"/>
            <circle cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="11" fill="#fff" style="filter:drop-shadow(0 0 14px ${th.accent});"/>
          </svg>
        </div>
      `;
    } else {
      const ringR = 175;
      const ringC = 2 * Math.PI * ringR;
      const pctRing = stat.unit === "%" ? clamp(stat.val / 100) : clamp(0.68 + 0.25 * Math.sin(idx + 1));
      const ringOffset = ringC * (1 - pctRing * rollFrac);
      topViz = `
        <div style="position:relative;width:${D * 0.72}px;height:${D * 0.72}px;display:flex;align-items:center;justify-content:center;flex-direction:column;">
          <svg viewBox="0 0 420 420" style="position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg);">
            <circle cx="210" cy="210" r="${ringR}" fill="rgba(8,10,14,0.42)" stroke="rgba(255,255,255,0.12)" stroke-width="24" />
            <circle cx="210" cy="210" r="${ringR}" fill="none" stroke="${th.accent}" stroke-width="24" stroke-linecap="round"
              stroke-dasharray="${ringC.toFixed(1)}" stroke-dashoffset="${ringOffset.toFixed(1)}"
              style="filter:drop-shadow(0 0 18px ${th.accent}aa);" />
          </svg>
          <div class="font-mono" style="font-size:${D * 0.025}px;font-weight:900;letter-spacing:0.16em;color:${th.accent2};margin-bottom:8px;z-index:2;">${escapeHtml(metricLabel)}</div>
          <div class="font-display" style="font-size:${numFont}px;line-height:0.95;color:${th.accent};text-shadow:0 0 40px ${th.accent}66, 0 10px 26px rgba(0,0,0,0.8);z-index:2;text-align:center;">${escapeHtml(displayVal)}</div>
        </div>
      `;
    }

    const landLayout = this.isLand
      ? `left:4%;width:48%;top:47%;transform:translateY(-50%) scale(${(0.86 + 0.14 * enter).toFixed(3)});`
      : `left:50%;top:36%;transform:translate(-50%,-50%) scale(${(0.84 + 0.16 * enter).toFixed(3)});`;
    const barLayout = this.isLand
      ? `left:54%;right:5%;top:31%;height:34%;`
      : `left:${D * 0.1}px;right:${D * 0.1}px;top:59%;height:${D * 0.27}px;`;

    return `
      <div class="font-display" style="position:absolute;left:50%;top:36%;font-size:${D * 0.36}px;color:#fff;opacity:0.05;white-space:nowrap;
        transform:translate(-50%,-50%) translateX(${((0.5 - prog) * 140).toFixed(1)}px);pointer-events:none;">${escapeHtml(displayVal)}</div>

      <div style="position:absolute;${landLayout}z-index:30;display:flex;align-items:center;justify-content:center;flex-direction:column;">
        ${topViz}
      </div>

      <div style="position:absolute;${barLayout}padding:${D * 0.024}px ${D * 0.028}px;
        background:rgba(12,14,18,0.68);border:1.5px solid rgba(255,255,255,0.16);border-radius:${D * 0.028}px;backdrop-filter:blur(12px);
        transform:translateY(${((1 - enter) * 40).toFixed(1)}px);display:flex;flex-direction:column;gap:${D * 0.016}px;z-index:30;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="font-mono" style="font-size:${D * 0.021}px;font-weight:800;color:${th.text};letter-spacing:0.08em;">${escapeHtml(label)}</span>
          <span class="font-mono" style="font-size:${D * 0.02}px;font-weight:900;color:${th.accent};">&#9650; PEAK</span>
        </div>
        <div style="flex:1;display:flex;gap:${D * 0.024}px;align-items:flex-end;">${barsHtml}</div>
      </div>
    `;
  }

  renderSplitCompare(sc, idx, localT, dur, prog, globalT, th) {
    const D = this.D;
    const imgs = sc.media_images || [];
    const imgA = imgs[0] || "";
    const imgB = imgs[1] || imgs[0] || "";
    const sTop = easeSpring((localT - 0.05) / 0.58);
    const sBot = easeSpring((localT - 0.22) / 0.62);
    const vsPop = easeOutBack((localT - 0.34) / 0.4);
    const headline = extractHeadline(sc.narration || sc.text || "", 4);

    if (sc.has_video_bg) {
      return `
        <div style="position:absolute;left:${D * 0.07}px;right:${D * 0.07}px;top:36%;text-align:center;z-index:30;transform:scale(${(0.88 + 0.12 * sTop).toFixed(3)});">
          <div style="display:inline-flex;gap:14px;align-items:center;margin-bottom:${D * 0.025}px;">
            <span class="font-mono" style="padding:10px 22px;background:rgba(12,14,18,0.82);border:2px solid #ff4242;color:#ff8585;border-radius:10px;font-size:${D * 0.03}px;font-weight:900;">MYTH</span>
            <span class="font-display" style="font-size:${D * 0.05}px;color:${th.accent};">VS</span>
            <span class="font-mono" style="padding:10px 22px;background:${th.accent};color:${th.ink};border-radius:10px;font-size:${D * 0.03}px;font-weight:900;">REALITY</span>
          </div>
          <div class="font-display" style="font-size:${D * 0.095}px;line-height:0.98;color:#fff;text-shadow:0 10px 34px rgba(0,0,0,0.92);">${escapeHtml(headline)}</div>
        </div>
      `;
    }

    const rawTxt = stripFactPrefix(sc.narration || sc.text || "");
    const isHistShift = /\b(edo|ancient|1\d{3}|century|before|then|old|past|history|traditional)\b/i.test(rawTxt);
    const lblA = isHistShift ? "THEN // ORIGIN" : "EXHIBIT A";
    const lblB = isHistShift ? "NOW // IMPACT" : "EXHIBIT B";
    const subA = isHistShift ? "WHERE IT BEGAN" : "THE SETUP";

    const isL = this.isLand;
    const panelAStyle = isL
      ? `left:5%;width:43.5%;top:18%;height:60%;transform:translateY(${((1 - sTop) * -220).toFixed(1)}px);`
      : `left:${D * 0.06}px;right:${D * 0.06}px;top:15%;height:29%;transform:translateX(${((1 - sTop) * -320).toFixed(1)}px);`;
    const panelBStyle = isL
      ? `right:5%;width:43.5%;top:18%;height:60%;transform:translateY(${((1 - sBot) * 220).toFixed(1)}px);`
      : `left:${D * 0.06}px;right:${D * 0.06}px;top:46%;height:29%;transform:translateX(${((1 - sBot) * 320).toFixed(1)}px);`;
    const vsTop = isL ? "48%" : "45%";

    return `
      <!-- Panel A -->
      <div style="position:absolute;${panelAStyle}border-radius:${D * 0.026}px;overflow:hidden;
        border:2.5px solid rgba(255,255,255,0.22);box-shadow:0 24px 60px rgba(0,0,0,0.75);z-index:20;">
        ${imgA ? `<img src="${imgA}" style="width:100%;height:100%;object-fit:cover;transform:scale(${(1.04 + prog * 0.12).toFixed(3)});filter:contrast(1.14) saturate(0.85);" />` : ""}
        <div style="position:absolute;inset:0;background:linear-gradient(180deg, transparent 35%, rgba(8,10,14,0.88) 100%);"></div>
        <div style="position:absolute;left:${D * 0.032}px;right:${D * 0.032}px;bottom:${D * 0.028}px;">
          <div class="font-mono" style="display:inline-block;padding:6px 14px;background:${th.danger};color:#fff;font-size:${D * 0.022}px;font-weight:900;border-radius:6px;margin-bottom:8px;">${lblA}</div>
          <div class="font-display" style="font-size:${isL ? D * 0.048 : D * 0.056}px;color:#fff;line-height:1;">${subA}</div>
        </div>
      </div>

      <!-- Panel B -->
      <div style="position:absolute;${panelBStyle}border-radius:${D * 0.026}px;overflow:hidden;
        border:3px solid ${th.accent};box-shadow:0 24px 60px rgba(0,0,0,0.85), 0 0 36px ${th.accent}33;z-index:22;">
        ${imgB ? `<img src="${imgB}" style="width:100%;height:100%;object-fit:cover;transform:scale(${(1.15 - prog * 0.12).toFixed(3)});filter:contrast(1.18) saturate(1.22);" />` : ""}
        <div style="position:absolute;inset:0;background:linear-gradient(180deg, transparent 35%, rgba(8,10,14,0.88) 100%);"></div>
        <div style="position:absolute;left:${D * 0.032}px;right:${D * 0.032}px;bottom:${D * 0.028}px;">
          <div class="font-mono" style="display:inline-block;padding:6px 14px;background:${th.accent};color:${th.ink};font-size:${D * 0.022}px;font-weight:900;border-radius:6px;margin-bottom:8px;">&#10003; ${lblB}</div>
          <div class="font-display" style="font-size:${isL ? D * 0.048 : D * 0.056}px;color:#fff;line-height:1;">${escapeHtml(headline)}</div>
        </div>
      </div>

      <!-- Center Glowing VS Blade Badge -->
      <div style="position:absolute;left:50%;top:${vsTop};width:${D * 0.145}px;height:${D * 0.145}px;border-radius:50%;
        background:${th.accent};color:${th.ink};display:flex;align-items:center;justify-content:center;
        border:6px solid #090a0c;box-shadow:0 0 40px ${th.accent}cc;z-index:35;
        transform:translate(-50%,-50%) scale(${vsPop.toFixed(3)}) rotate(${(-12 + 12 * vsPop).toFixed(1)}deg);">
        <span class="font-display" style="font-size:${D * 0.058}px;">VS</span>
      </div>
    `;
  }

  renderDossierHighlight(sc, idx, localT, dur, prog, globalT, th) {
    const D = this.D;
    const raw = stripFactPrefix(sc.narration || sc.text || "");
    const words = raw.split(/\s+/).filter(Boolean).slice(0, 14);
    const enter = easeSpring(localT / 0.62);
    const hiPct = easeOutCubic(clamp((localT - 0.35) / 0.95)) * 100;
    const stampProg = clamp((localT - 0.95) / 0.18);
    const stampScale = stampProg > 0 ? lerp(2.8, 1.0, easeOutCubic(stampProg)) : 0;
    const stampShake = stampProg >= 0.8 && localT < 1.32 ? Math.sin(localT * 95) * 9 * (1 - (localT - 1.1) / 0.25) : 0;
    const stampLabel = (sc.callout || (idx % 2 === 0 ? "VERIFIED" : "KEY PROOF")).toUpperCase().slice(0, 11);

    const lead = words.slice(0, Math.min(4, words.length)).join(" ");
    const highlight = words.slice(4, Math.min(10, words.length)).join(" ") || words.join(" ");
    const tail = words.slice(10).join(" ");

    const isL = this.isLand;
    return `
      <div style="position:absolute;left:50%;top:${isL ? 46 : 43}%;width:${isL ? "68%" : `${D * 0.86}px`};
        padding:${D * 0.046}px ${D * 0.044}px ${D * 0.052}px;
        background:${th.paper};color:${th.ink};border-radius:10px;
        box-shadow:0 ${D * 0.04}px ${D * 0.1}px rgba(0,0,0,0.85), 0 0 0 2px rgba(255,255,255,0.4);
        transform:translate(-50%,-50%) perspective(1200px) rotateX(${(10 - prog * 5).toFixed(1)}deg) rotateY(${(-5 + prog * 3.5).toFixed(1)}deg) rotate(${(-2 + prog * 1.4).toFixed(2)}deg) translateY(${((1 - enter) * 180 + stampShake).toFixed(1)}px) scale(${(0.9 + 0.1 * enter).toFixed(3)});
        z-index:30;">
        <!-- Newspaper / Dossier header bar -->
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid ${th.ink};padding-bottom:${D * 0.014}px;margin-bottom:${D * 0.028}px;">
          <span class="font-mono" style="font-size:${D * 0.021}px;font-weight:900;letter-spacing:0.14em;">FILE // CASE-${104 + idx * 17}</span>
          <span class="font-mono" style="font-size:${D * 0.019}px;font-weight:800;padding:4px 10px;background:${th.ink};color:${th.accent};">REPORT</span>
        </div>

        <!-- Editorial Serif Quote with LIVE Yellow/Volt Marker Sweep -->
        <div class="font-serif" style="font-size:${D * 0.058}px;line-height:1.28;font-weight:700;color:${th.ink};">
          “${escapeHtml(lead)}
          <span style="position:relative;display:inline;background:linear-gradient(90deg, ${th.accent}dd ${hiPct.toFixed(1)}%, transparent ${hiPct.toFixed(1)}%);padding:2px 6px;box-decoration-break:clone;-webkit-box-decoration-break:clone;">${escapeHtml(highlight)}</span>
          ${tail ? escapeHtml(tail) : ""}”
        </div>

        <!-- Redacted bars decoration -->
        <div style="margin-top:${D * 0.036}px;display:flex;flex-direction:column;gap:10px;opacity:0.78;">
          <div style="width:92%;height:11px;background:#1c1d20;border-radius:3px;"></div>
          <div style="width:68%;height:11px;background:#1c1d20;border-radius:3px;"></div>
          <div style="width:45%;height:11px;background:#7a7870;border-radius:3px;"></div>
        </div>

        <!-- Slamming Rubber Stamp -->
        ${stampProg > 0 ? `
          <div style="position:absolute;right:${D * 0.038}px;bottom:${D * 0.036}px;
            padding:${D * 0.012}px ${D * 0.028}px;border:5px solid ${th.danger};border-radius:8px;
            color:${th.danger};transform:rotate(-11deg) scale(${stampScale.toFixed(3)});
            opacity:${clamp(stampProg * 2.2).toFixed(2)};background:rgba(242,236,224,0.82);box-shadow:0 0 0 2px ${th.danger}44 inset;">
            <span class="font-display" style="font-size:${D * 0.05}px;letter-spacing:0.1em;">${escapeHtml(stampLabel)}</span>
          </div>
        ` : ""}
      </div>
    `;
  }

  renderTimelineRoute(sc, idx, localT, dur, prog, globalT, th) {
    const D = this.D;
    const raw = stripFactPrefix(sc.narration || sc.text || "");
    const headline = extractHeadline(raw, 4);
    const tlStop = new Set([
      "first", "then", "next", "came", "come", "from", "into", "that", "this", "these", "those",
      "were", "have", "been", "with", "over", "under", "about", "every", "still", "just", "even",
      "also", "only", "more", "most", "made", "make", "shaped", "across", "after", "before", "when",
      "while", "where", "their", "there", "they", "them", "your", "they", "because", "could", "would",
    ]);
    const words = raw
      .replace(/[^a-zA-Z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !tlStop.has(w.toLowerCase()));
    const pickLabel = (idxW, fb) => ((words[idxW] || fb).toUpperCase().slice(0, 12));
    const labels = words.length >= 3
      ? [pickLabel(0, "ORIGIN"), pickLabel(Math.floor(words.length / 2), "SHIFT"), pickLabel(words.length - 1, "IMPACT")]
      : [pickLabel(0, "ORIGIN"), pickLabel(1, "SHIFT"), "IMPACT"];
    const pathLen = 1180;
    const draw = easeOutCubic(clamp((localT - 0.1) / Math.min(1.6, dur * 0.55)));
    const pts = [
      { x: 200, y: 520, t: 0.12 },
      { x: 540, y: 310, t: 0.45 },
      { x: 860, y: 560, t: 0.78 },
    ];

    let pinsHtml = "";
    pts.forEach((pt, pi) => {
      const pop = easeOutBack((localT - pt.t * 1.1) / 0.35);
      const pulse = 1 + 0.28 * Math.sin(globalT * 5 + pi * 2);
      pinsHtml += `
        <g transform="translate(${pt.x}, ${pt.y}) scale(${pop.toFixed(3)})">
          <circle r="${(42 * pulse).toFixed(1)}" fill="${th.accent}22" />
          <circle r="28" fill="#0b0e12" stroke="${th.accent}" stroke-width="6" />
          <text y="9" text-anchor="middle" fill="${th.accent}" font-family="Consolas, monospace" font-weight="900" font-size="24">0${pi + 1}</text>
          <rect x="-105" y="42" width="210" height="46" rx="10" fill="rgba(10,12,16,0.88)" stroke="${th.accent}88" stroke-width="2" />
          <text y="73" text-anchor="middle" fill="#fff" font-family="Impact, Arial Black, sans-serif" font-size="26" letter-spacing="1">${escapeHtml(labels[pi])}</text>
        </g>
      `;
    });

    const isL = this.isLand;
    return `
      <div style="position:absolute;left:${isL ? "6%" : `${D * 0.07}px`};right:${isL ? "6%" : `${D * 0.07}px`};top:${isL ? "13%" : "15%"};z-index:30;opacity:${easeOutExpo(localT / 0.3).toFixed(3)};">
        <div class="font-mono" style="font-size:${D * 0.023}px;font-weight:900;color:${th.accent};letter-spacing:0.14em;margin-bottom:8px;">// SEQUENCE &amp; TRAJECTORY</div>
        <div class="font-display" style="font-size:${isL ? D * 0.074 : D * 0.088}px;line-height:0.96;color:#fff;text-shadow:0 8px 30px rgba(0,0,0,0.9);">${escapeHtml(headline)}</div>
      </div>

      <!-- Animated Route SVG Card -->
      <div style="position:absolute;left:${isL ? "6%" : `${D * 0.05}px`};right:${isL ? "6%" : `${D * 0.05}px`};top:${isL ? "29%" : "29%"};height:${isL ? "50%" : `${D * 0.72}px`};
        background:rgba(10,14,18,0.62);border:1.5px solid rgba(255,255,255,0.16);border-radius:${D * 0.032}px;backdrop-filter:blur(10px);overflow:hidden;z-index:26;">
        <svg viewBox="0 0 1060 760" style="width:100%;height:100%;">
          <!-- subtle topo lines -->
          <path d="M 0 180 Q 320 90, 560 220 T 1060 150" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="2" />
          <path d="M 0 430 Q 280 580, 580 410 T 1060 490" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="2" />
          <path d="M 200 520 C 310 260, 440 240, 540 310 C 660 390, 740 590, 860 560" fill="none" stroke="${th.accent}33" stroke-width="18" stroke-linecap="round"
            stroke-dasharray="${pathLen}" stroke-dashoffset="${(pathLen * (1 - draw)).toFixed(1)}" />
          <path d="M 200 520 C 310 260, 440 240, 540 310 C 660 390, 740 590, 860 560" fill="none" stroke="${th.accent}" stroke-width="8" stroke-linecap="round" stroke-dasharray="22 14"
            stroke-dashoffset="${(globalT * -80).toFixed(1)}" opacity="${draw > 0.05 ? 1 : 0}" />
          ${pinsHtml}
        </svg>
      </div>
    `;
  }

  renderFinalePunch(sc, localT, dur, prog, globalT, th) {
    const D = this.D;
    const rawF = stripFactPrefix(sc.narration || sc.text || "THE BIG TAKEAWAY");
    const partsF = rawF.split(/,\s+/).filter((s) => s.trim().split(/\s+/).length >= 3);
    const bestF = partsF.length >= 2 ? partsF[partsF.length - 1] : rawF;
    const headline = extractHeadline(bestF, 6);
    const enter = easeSpring(localT / 0.55);
    const ringPulse = 1 + 0.08 * Math.sin(globalT * 4.5);
    const fSize = headline.split(/\s+/).length >= 5 ? D * 0.082 : D * 0.098;

    return `
      <!-- Converging kinetic rays -->
      <div style="position:absolute;inset:-25%;opacity:0.24;background:repeating-conic-gradient(from ${(globalT * 14).toFixed(1)}deg at 50% 44%, ${th.accent}55 0deg 2.8deg, transparent 2.8deg 22deg);
        mask-image:radial-gradient(circle at 50% 44%, transparent 18%, black 62%);-webkit-mask-image:radial-gradient(circle at 50% 44%, transparent 18%, black 62%);pointer-events:none;"></div>

      <div style="position:absolute;left:50%;top:${this.isLand ? 46 : 43}%;width:${this.isLand ? "66%" : `${D * 0.84}px`};padding:${D * 0.055}px ${D * 0.05}px;
        background:rgba(10,12,16,0.82);border:3px solid ${th.accent};border-radius:${D * 0.04}px;backdrop-filter:blur(14px);
        box-shadow:0 30px 90px rgba(0,0,0,0.88), 0 0 ${Math.round(52 * ringPulse)}px ${th.accent}44;
        transform:translate(-50%,-50%) scale(${(0.76 + 0.24 * enter).toFixed(3)});text-align:center;z-index:35;">
        <div class="font-mono" style="display:inline-block;padding:8px 20px;background:${th.accent};color:${th.ink};border-radius:999px;font-size:${D * 0.024}px;font-weight:900;letter-spacing:0.14em;margin-bottom:${D * 0.026}px;">THE TAKEAWAY</div>
        <div class="font-display" style="font-size:${fSize}px;line-height:0.98;color:#fff;text-transform:uppercase;text-shadow:0 8px 24px rgba(0,0,0,0.75);">${escapeHtml(headline)}</div>
        <div style="margin:${D * 0.03}px auto 0;width:${(68 * easeOutExpo((localT - 0.3) / 0.5)).toFixed(1)}%;height:6px;background:${th.accent};border-radius:99px;box-shadow:0 0 18px ${th.accent};"></div>
      </div>
    `;
  }

  renderQuoteCinematic(sc, idx, localT, dur, prog, globalT, th) {
    const D = this.D;
    const raw = stripFactPrefix(sc.narration || sc.text || "");
    const qWords = raw.split(/\s+/).filter(Boolean).slice(0, 16);
    const enter = easeSpring(localT / 0.55);
    const st = Number(sc.start || 0);
    // Exact speech-synced reveal when timestamps exist, smooth progressive reveal otherwise
    const relWords = this.words.filter((w) => w.start >= st - 0.15 && w.start <= st + dur + 0.1);
    const revealHtml = qWords
      .map((word, wi) => {
        const wTime = relWords[wi] ? (relWords[wi].start - st) : (wi * (Math.min(dur * 0.72, 2.8) / Math.max(1, qWords.length)));
        const lit = clamp((localT - wTime + 0.06) / 0.16);
        const pop = lit > 0.05 && localT - wTime < 0.25 ? 1.0 + 0.05 * Math.sin(clamp((localT - wTime) / 0.25) * Math.PI) : 1.0;
        const color = lit > 0.55 ? "#ffffff" : "rgba(255,255,255,0.28)";
        return `<span style="display:inline-block;margin-right:${D * 0.016}px;color:${color};transform:scale(${pop.toFixed(3)});text-shadow:${lit > 0.7 ? `0 6px 26px rgba(0,0,0,0.9)` : "none"};">${escapeHtml(word)}</span>`;
      })
      .join("");
    const lineW = Math.round(easeOutExpo((localT - 0.2) / 0.75) * 100);
    const tag = String(sc.callout || "KEY INSIGHT").toUpperCase();

    return `
      <div class="font-serif" style="position:absolute;left:${D * 0.06}px;top:${this.isLand ? 12 : 24}%;font-size:${D * 0.42}px;color:${th.accent};opacity:0.18;line-height:0.7;pointer-events:none;">“</div>
      <div style="position:absolute;left:${D * 0.09}px;right:${D * 0.09}px;top:${this.isLand ? 44 : 43}%;transform:translateY(-50%) scale(${(0.94 + 0.06 * enter).toFixed(3)});z-index:30;">
        <div class="font-mono" style="font-size:${D * 0.025}px;font-weight:900;letter-spacing:0.18em;color:${th.accent};margin-bottom:${D * 0.026}px;">&#9646; ${escapeHtml(tag)}</div>
        <div class="font-serif" style="font-size:${this.isLand ? D * 0.068 : D * 0.074}px;line-height:1.24;font-weight:700;">${revealHtml}</div>
        <div style="margin-top:${D * 0.036}px;width:${lineW}%;max-width:${D * 0.44}px;height:6px;background:linear-gradient(90deg, ${th.accent}, ${th.accent2});border-radius:99px;box-shadow:0 0 22px ${th.accent}aa;"></div>
      </div>
    `;
  }

  renderChapterFlip(sc, idx, localT, dur, prog, globalT, th) {
    const D = this.D;
    const bandSlide = easeOutExpo(localT / 0.36);
    const titlePop = easeSpring((localT - 0.14) / 0.48);
    const rawC = stripFactPrefix(sc.narration || sc.text || "THE TWIST").replace(/^(?:here\s+is|this\s+is|now\s+comes|there\s+is)\s+/i, "");
    const headline = extractHeadline(rawC, 5);
    const chNum = String(idx + 1).padStart(2, "0");
    const subTag = String(sc.callout || "PLOT TWIST").toUpperCase();

    return `
      <!-- Giant Translucent Chapter Numeral -->
      <div class="font-display" style="position:absolute;left:50%;top:43%;font-size:${D * 0.62}px;color:${th.accent};opacity:0.09;transform:translate(-50%,-50%) scale(${(0.88 + 0.16 * easeOutCubic(prog)).toFixed(3)});pointer-events:none;">${chNum}</div>

      <!-- Diagonal Kinetic Band -->
      <div style="position:absolute;left:-15%;right:-15%;top:36%;height:${this.isLand ? 30 : 21}%;background:${th.accent};
        transform:rotate(-5deg) translateX(${((1 - bandSlide) * -105).toFixed(1)}%);
        box-shadow:0 28px 80px rgba(0,0,0,0.82), 0 0 50px ${th.accent}55;
        display:flex;align-items:center;justify-content:center;flex-direction:column;padding:0 18%;z-index:28;">
        <div class="font-mono" style="font-size:${D * 0.026}px;font-weight:900;letter-spacing:0.2em;color:${th.ink};opacity:0.78;margin-bottom:8px;">PART ${chNum} // ${escapeHtml(subTag)}</div>
        <div class="font-display" style="font-size:${this.isLand ? D * 0.088 : D * 0.092}px;line-height:0.96;color:${th.ink};text-align:center;text-transform:uppercase;transform:scale(${(0.85 + 0.15 * titlePop).toFixed(3)});">${escapeHtml(headline)}</div>
      </div>
    `;
  }

  renderChecklistReveal(sc, idx, localT, dur, prog, globalT, th) {
    const D = this.D;
    const raw = stripFactPrefix(sc.narration || sc.text || "");
    const hasColon = raw.includes(":");
    const headSrc = hasColon ? raw.split(":")[0] : raw;
    const bodySrc = hasColon ? raw.split(":").slice(1).join(":") : raw;
    const headline = extractHeadline(headSrc, 4);
    const clauses = bodySrc
      .split(/[,;.]+|\b(?:and|then|plus)\b/i)
      .map((s) => s.replace(/^\s*(?:the|a|an)\s+/i, "").trim())
      .filter((s) => s.length >= 4 && s.toUpperCase() !== headline);
    const items = [];
    for (let i = 0; i < 3; i++) {
      items.push((clauses[i] || ["KEY MECHANISM", "HIDDEN MULTIPLIER", "REAL-WORLD IMPACT"][i]).slice(0, 38).toUpperCase());
    }
    const cardW = this.isLand ? "72%" : `${D * 0.86}px`;
    const rowsHtml = items
      .map((it, ii) => {
        const delay = 0.18 + ii * 0.42;
        const p = easeSpring((localT - delay) / 0.48);
        const show = clamp((localT - delay) / 0.16);
        return `
          <div style="display:flex;align-items:center;gap:${D * 0.026}px;padding:${D * 0.024}px ${D * 0.028}px;
            background:rgba(14,17,22,0.78);border:2px solid ${show > 0.5 ? th.accent + "99" : "rgba(255,255,255,0.12)"};
            border-radius:${D * 0.022}px;transform:translateX(${((1 - p) * -90).toFixed(1)}px);opacity:${show.toFixed(3)};
            box-shadow:0 14px 36px rgba(0,0,0,0.55);">
            <div style="flex-shrink:0;width:${D * 0.068}px;height:${D * 0.068}px;border-radius:50%;background:${th.accent};color:${th.ink};display:flex;align-items:center;justify-content:center;font-weight:900;font-size:${D * 0.036}px;box-shadow:0 0 18px ${th.accent}77;">&#10003;</div>
            <div class="font-display" style="font-size:${this.isLand ? D * 0.044 : D * 0.046}px;color:#fff;letter-spacing:0.01em;line-height:1.08;">${escapeHtml(it)}</div>
          </div>
        `;
      })
      .join("");

    return `
      <div style="position:absolute;left:${D * 0.07}px;right:${D * 0.07}px;top:${this.isLand ? 15 : 17}%;text-align:center;z-index:30;">
        <div class="font-mono" style="font-size:${D * 0.024}px;font-weight:900;color:${th.accent};letter-spacing:0.16em;margin-bottom:8px;">// KEY BREAKDOWN</div>
        <div class="font-display" style="font-size:${this.isLand ? D * 0.078 : D * 0.082}px;line-height:0.96;color:#fff;text-shadow:0 8px 28px rgba(0,0,0,0.88);">${escapeHtml(headline)}</div>
      </div>
      <div style="position:absolute;left:50%;top:${this.isLand ? 54 : 49}%;width:${cardW};transform:translate(-50%,-50%);display:flex;flex-direction:column;gap:${D * 0.024}px;z-index:30;">
        ${rowsHtml}
      </div>
    `;
  }

  renderCaptions(t, th) {
    if (!this.showCaptions || !this.chunks.length) return "";
    const active = this.chunks.find((c) => t >= c.start - 0.06 && t <= c.end + 0.18);
    if (!active) return "";
    const D = this.D;
    const cfg = this.capCfg || CAP_PRESETS.volt_cinema;
    const pillColor = cfg.accent || th.accent;
    const pillInk = cfg.ink || th.ink;
    const chunkAge = Math.max(0, t - active.start);
    const enter = easeOutBack(chunkAge / 0.16);
    const bottomPct = this.isLand ? 7 : 12;

    const wordsHtml = active.words
      .map((w) => {
        const isCurrent = t >= w.start - 0.03 && t <= w.end + 0.05;
        const wordAge = isCurrent ? easeOutBack(clamp((t - w.start) / 0.1)) : 0;
        const txt = cfg.upper ? String(w.word || "").toUpperCase() : String(w.word || "");
        if (isCurrent) {
          return `<span class="${cfg.fontCls}" style="display:inline-block;margin:0 ${D * 0.01}px;padding:${D * 0.005}px ${D * 0.018}px;
            background:${pillColor};color:${pillInk};border-radius:${D * 0.014}px;
            transform:scale(${(1.0 + 0.1 * wordAge).toFixed(3)}) rotate(${(-1.2).toFixed(1)}deg);
            box-shadow:0 8px 24px ${pillColor}77;line-height:1.05;">${escapeHtml(txt)}</span>`;
        }
        return `<span class="${cfg.fontCls}" style="display:inline-block;margin:0 ${D * 0.009}px;color:#ffffff;
          text-shadow:-3px -3px 0 #07080a, 3px -3px 0 #07080a, -3px 3px 0 #07080a, 3px 3px 0 #07080a, 0 8px 20px rgba(0,0,0,0.92);
          line-height:1.05;">${escapeHtml(txt)}</span>`;
      })
      .join("");

    return `
      <div style="position:absolute;left:${D * 0.05}px;right:${D * 0.05}px;bottom:${bottomPct}%;text-align:center;z-index:90;
        transform:scale(${(0.92 + 0.08 * enter).toFixed(3)});font-size:${this.isLand ? D * 0.068 : D * 0.072}px;line-height:1.18;">
        ${wordsHtml}
      </div>
    `;
  }

  renderAt(t) {
    if (!this.sb) return;
    const { sc, idx } = this.findSceneAt(t);
    const st = Number(sc.start || 0);
    const en = Math.max(st + 0.25, Number(sc.end || this.totalDur));
    const dur = Math.max(0.25, en - st);
    const localT = Math.max(0, t - st);
    const prog = clamp(localT / dur);
    const th = THEMES[idx % THEMES.length];

    // Vox/Johnny Harris "handmade" 12fps posterize-time stutter for tactile paper/collage templates!
    const isTactile = !sc.has_video_bg && (sc.v3_template === "doc_collage" || sc.v3_template === "dossier_highlight" || sc.v3_template === "timeline_route");
    const animLocalT = isTactile ? Math.floor(localT * 12) / 12 : localT;
    const animProg = clamp(animLocalT / dur);

    // Mid-scene retention beat interrupt: subtle punch-zoom & breathing drift so no shot ever sits still > 2.2s
    const midBeat = dur > 2.6 ? Math.max(0, Math.min(1, (localT - dur * 0.48) / 0.28)) : 0;
    const midPunch = midBeat > 0 ? 1.0 + 0.048 * easeOutCubic(midBeat) : 1.0;
    const midFlash = dur > 2.6 && localT > dur * 0.48 && localT < dur * 0.62 ? (1 - (localT - dur * 0.48) / 0.14) * 0.16 : 0;
    const camDriftX = Math.sin(t * 0.85) * 6;
    const camDriftY = Math.cos(t * 0.72) * 5;

    // 3 rotating signature transitions across scene cuts (whip slide, zoom-through, shutter flash)
    const transDur = 0.25;
    let transStyle = "";
    let flashOp = midFlash;
    if (idx > 0 && localT < transDur) {
      const k = 1 - easeOutExpo(localT / transDur);
      const tMode = idx % 3;
      if (tMode === 1) {
        const dir = idx % 2 === 0 ? 1 : -1;
        transStyle = `transform:translate(${(dir * k * 170 + camDriftX).toFixed(1)}px, ${camDriftY.toFixed(1)}px) scale(${(midPunch + k * 0.08).toFixed(3)}) skewX(${(dir * k * 4.5).toFixed(2)}deg);`;
        flashOp = Math.max(flashOp, k * 0.42);
      } else if (tMode === 2) {
        transStyle = `transform:translate(${camDriftX.toFixed(1)}px, ${camDriftY.toFixed(1)}px) scale(${(midPunch + k * 0.26).toFixed(3)});filter:brightness(${(1 + k * 0.55).toFixed(2)});`;
        flashOp = Math.max(flashOp, k * 0.34);
      } else {
        transStyle = `transform:translate(${camDriftX.toFixed(1)}px, ${(k * -95 + camDriftY).toFixed(1)}px) scale(${(midPunch + k * 0.1).toFixed(3)});`;
        flashOp = Math.max(flashOp, k * 0.50);
      }
    } else {
      transStyle = `transform:translate(${camDriftX.toFixed(1)}px, ${camDriftY.toFixed(1)}px) scale(${midPunch.toFixed(3)});`;
      if (idx === 0 && localT < 0.24) flashOp = Math.max(flashOp, (1 - localT / 0.24) * 0.42);
    }

    let body = "";
    switch (sc.v3_template) {
      case "hook_slam": body = this.renderHookSlam(sc, localT, dur, prog, t, th); break;
      case "big_stat_counter": body = this.renderBigStatCounter(sc, idx, localT, dur, prog, t, th); break;
      case "split_compare": body = this.renderSplitCompare(sc, idx, localT, dur, prog, t, th); break;
      case "dossier_highlight": body = this.renderDossierHighlight(sc, idx, animLocalT, dur, animProg, t, th); break;
      case "timeline_route": body = this.renderTimelineRoute(sc, idx, animLocalT, dur, animProg, t, th); break;
      case "quote_cinematic": body = this.renderQuoteCinematic(sc, idx, localT, dur, prog, t, th); break;
      case "chapter_flip": body = this.renderChapterFlip(sc, idx, localT, dur, prog, t, th); break;
      case "checklist_reveal": body = this.renderChecklistReveal(sc, idx, localT, dur, prog, t, th); break;
      case "finale_punch": body = this.renderFinalePunch(sc, localT, dur, prog, t, th); break;
      default: body = this.renderDocCollage(sc, idx, animLocalT, dur, animProg, t, th); break;
    }

    const backdrop = this.renderBackdrop(sc, idx, localT, dur, prog, t, th);
    const ambient = this.renderAmbientFX(sc, t, th);
    const particles = this.renderParticles(localT, t, th, Boolean(sc.has_video_bg));
    const chrome = this.renderChrome(sc, idx, localT, t, th);
    const captions = this.renderCaptions(t, th);

    // Tactile cinema film grain using a lightweight GPU-cached micro-SVG tile (10x faster than per-frame feTurbulence!)
    const gx = Math.floor((t * 37) % 113);
    const gy = Math.floor((t * 53) % 97);
    const grainLayer = sc.has_video_bg
      ? ""
      : `<div style="position:absolute;inset:0;opacity:0.06;mix-blend-mode:overlay;pointer-events:none;z-index:55;
          background-image:url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22160%22 height=%22160%22><filter id=%22n%22><feTurbulence type=%22fractalNoise%22 baseFrequency=%220.85%22 numOctaves=%221%22/></filter><rect width=%22160%22 height=%22160%22 filter=%22url(%23n)%22 opacity=%220.9%22/></svg>');
          background-size:160px 160px;background-position:${gx}px ${gy}px;"></div>`;

    // Subtle outro fade in last 0.35s
    const fadeOut = this.totalDur - t < 0.35 ? clamp((this.totalDur - t) / 0.35) : 1;

    this.stage.innerHTML = `
      <div style="position:relative;width:100%;height:100%;overflow:hidden;opacity:${fadeOut.toFixed(3)};">
        <div style="position:absolute;inset:-2%;${transStyle}">
          ${backdrop}
          ${ambient}
          ${particles}
          ${body}
        </div>
        ${grainLayer}
        ${chrome}
        ${captions}
        ${flashOp > 0.01 ? `<div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 45%, rgba(255,250,220,${flashOp.toFixed(3)}) 0%, rgba(255,190,90,${(flashOp * 0.45).toFixed(3)}) 65%, transparent 100%);pointer-events:none;z-index:100;"></div>` : ""}
      </div>
    `;
  }
}

const stage = document.getElementById("stage");
const engine = new MotionV3Engine(stage);

window.MOTION_V3_READY = false;
window.renderAt = (t) => engine.renderAt(t);

async function boot() {
  const params = new URLSearchParams(location.search);
  const sbUrl = params.get("sb");
  const w = parseInt(params.get("w") || "1080", 10) || 1080;
  const h = parseInt(params.get("h") || "1920", 10) || 1920;
  if (params.get("fast") === "1") {
    // Cloud CPU fast mode: strip heavy software-rasterized blur & backdrop-filter (8x faster, -200MB RAM!)
    const st = document.createElement("style");
    st.textContent = "* { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }";
    document.head.appendChild(st);
    window.__CF_FAST_MODE = true;
  }
  if (!sbUrl) throw new Error("Missing sb param");
  const resp = await fetch(sbUrl);
  if (!resp.ok) throw new Error(`Failed to fetch V3 storyboard: ${resp.status}`);
  const sb = await resp.json();
  // Convert embedded base64 data URIs into lightweight Blob URLs once so Chromium caches decoded bitmaps!
  const blobCache = new Map();
  const toBlobUrl = async (src) => {
    if (typeof src !== "string" || !src.startsWith("data:")) return src;
    if (blobCache.has(src)) return blobCache.get(src);
    try {
      const b = await (await fetch(src)).blob();
      const u = URL.createObjectURL(b);
      blobCache.set(src, u);
      return u;
    } catch { return src; }
  };
  for (const sc of (sb.scenes || [])) {
    if (Array.isArray(sc.media_images)) {
      sc.media_images = await Promise.all(sc.media_images.map(toBlobUrl));
    }
  }
  engine.init(sb, w, h);

  // Preload all unique scene images as data URIs/local URLs so zero blank frames appear during Chromium grabs
  const imgs = Array.from(document.querySelectorAll("img"));
  await Promise.all(
    imgs.map((im) =>
      im.complete
        ? Promise.resolve()
        : new Promise((res) => {
            im.onload = res;
            im.onerror = res;
            setTimeout(res, 1200);
          })
    )
  );
  window.MOTION_V3_READY = true;
}
boot();
