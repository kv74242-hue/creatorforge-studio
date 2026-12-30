// Studio-Grade Full-Bleed Editorial Motion Graphics Engine (Vox / Kurzgesagt / Apple Keynote aesthetic)
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t)));
const easeOutBack = (t) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(clamp(t) - 1, 3) + c1 * Math.pow(clamp(t) - 1, 2);
};

// Distinct editorial color palettes per scene so consecutive shots feel dynamic & directed
const PALETTES = [
  { bg0: "#09090b", bg1: "#141418", glow: "rgba(215,255,62,0.22)", accent: "#d7ff3e", accent2: "#38bdf8", text: "#f6f3ec", muted: "rgba(246,243,236,0.48)" },
  { bg0: "#0b0d1a", bg1: "#1a1438", glow: "rgba(255,95,55,0.24)", accent: "#ff5f37", accent2: "#facc15", text: "#f8f4ee", muted: "rgba(248,244,238,0.48)" },
  { bg0: "#071316", bg1: "#0d262b", glow: "rgba(45,212,191,0.22)", accent: "#2dd4bf", accent2: "#fde047", text: "#f0fdfa", muted: "rgba(240,253,250,0.48)" },
  { bg0: "#140c10", bg1: "#26121b", glow: "rgba(244,114,182,0.22)", accent: "#f472b6", accent2: "#38bdf8", text: "#fff1f2", muted: "rgba(255,241,242,0.48)" },
  { bg0: "#0a0e14", bg1: "#142033", glow: "rgba(250,204,21,0.20)", accent: "#facc15", accent2: "#60a5fa", text: "#f8fafc", muted: "rgba(248,250,252,0.48)" },
];

export function renderKineticScene(ctx, W, H, scene, localT, progress) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const D = Math.min(W, H);
  const scIdx = Math.max(0, (scene.id || 1) - 1);
  const pal = PALETTES[scIdx % PALETTES.length];
  const narrStr = String(scene.narration || "").trim();

  // 1. Rich full-bleed atmospheric gradient (no flat generic blue!)
  const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, pal.bg1);
  bg.addColorStop(0.55, pal.bg0);
  bg.addColorStop(1, "#050507");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Breathing directional key glow
  const gx = W * (0.5 + Math.sin(localT * 0.6 + scIdx) * 0.14);
  const gy = H * (0.38 + Math.cos(localT * 0.45) * 0.05);
  const rad = ctx.createRadialGradient(gx, gy, 10, gx, gy, D * 0.85);
  rad.addColorStop(0, pal.glow);
  rad.addColorStop(0.6, "rgba(0,0,0,0)");
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural grid lines with drift
  const gridStep = Math.round(D * 0.095);
  const shiftY = (localT * 14) % gridStep;
  ctx.strokeStyle = "rgba(255,255,255,0.042)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let x = gridStep; x < W; x += gridStep) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = shiftY; y < H; y += gridStep) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();

  // Extract punchy stat/hero label cleanly (never grab "3" from "Fact 3:")
  const cleanedForStat = narrStr.replace(/^\s*(?:fact|number|reason|rule|step|myth|tip)\s*#?\d+\s*[:.)\-–—]\s*/i, "");
  const numMatch = cleanedForStat.match(/\$?\d+(?:[.,]\d+)?(?:\s*(?:%|×|x\b|°[CF]|m\/s²?|km\/s|km\b|mph|min(?:utes?)?\b|dB|Hz|years?|million(?:\s+km)?|billion))/i)
    || cleanedForStat.match(/\$?\d+(?:[.,]\d+)?%/i);
  const props = scene.props || [];
  const isBlackHole = props.includes("black_hole") || /\b(black hole|event horizon|singularity)\b/i.test(narrStr);
  const isWaveCancel = scene.background === "wave_physics" || /\b(anti[- ]?noise|cancel\w*.*wave|sound wave)\b/i.test(narrStr);
  const isSpeedWave = /\b(travels?|light|8 min|speed|km|miles|frequency|waves?)\b/i.test(narrStr);
  const isHeatOrStat = /\b(°[cf]|hotter|temperature|hits\s+\d+|percent|%)\b/i.test(narrStr);
  const isCompareBar = /\b(mass|fit inside|1,300|million earths|bigger|larger|compare|times more)\b/i.test(narrStr);
  const heroStat = (scene.callout || (isBlackHole ? "EVENT HORIZON" : (isWaveCancel ? "0 dB CANCEL" : (numMatch ? numMatch[0].toUpperCase() : ["KEY FACT", "CORE LAW", "BIG SHIFT", "THE TRUTH"][scIdx % 4])))).trim().slice(0, 18);

  // 2. Giant drifting editorial background watermark typography (gives instant motion-designer depth!)
  ctx.save();
  ctx.globalAlpha = 0.055;
  ctx.fillStyle = pal.text;
  ctx.font = `900 ${Math.round(D * 0.28)}px "Arial Black", Impact, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(heroStat.split(" ")[0], W * 0.5 + (0.5 - progress) * W * 0.14, H * 0.41);
  ctx.restore();

  // 3. Top editorial chapter rail & sleek Acid-Volt progress line
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fillRect(0, 0, W, 5);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(0, 0, W * clamp(progress), 5);

  const eyY = H * 0.11;
  ctx.fillStyle = pal.accent;
  ctx.font = `700 ${Math.round(D * 0.028)}px "JetBrains Mono", Consolas, monospace`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`0${scIdx + 1} // DATA BRIEF`, D * 0.08, eyY);
  ctx.fillStyle = pal.muted;
  ctx.textAlign = "right";
  ctx.fillText("9:16 EDITORIAL", W - D * 0.08, eyY);

  // Subtle divider rule
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(D * 0.08, eyY + D * 0.036); ctx.lineTo(W - D * 0.08, eyY + D * 0.036); ctx.stroke();

  // 4. Hero kinetic stat headline (elastic pop entrance — NO boxy rounded rectangle!)
  const enter = easeOutBack(clamp(localT / 0.45));
  const statY = H * 0.255;
  ctx.save();
  ctx.translate(W / 2, statY + (1 - easeOutExpo(clamp(localT / 0.4))) * 34);
  ctx.scale(0.88 + 0.12 * enter, 0.88 + 0.12 * enter);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = pal.glow;
  ctx.shadowBlur = 34;
  ctx.fillStyle = pal.accent;
  const statSize = heroStat.length > 10 ? D * 0.10 : (heroStat.length > 6 ? D * 0.125 : D * 0.155);
  ctx.font = `900 ${Math.round(statSize)}px "Arial Black", Impact, sans-serif`;
  ctx.fillText(heroStat.toUpperCase(), 0, 0);
  ctx.shadowBlur = 0;
  ctx.restore();

  // 5. Full-bleed open-canvas animated data graphic (no cramped card border!)
  const cx = W / 2, cy = H * 0.485;
  const vizW = D * 0.82, vizH = D * 0.44;
  const mode = isBlackHole ? "cosmic"
    : (isWaveCancel || isSpeedWave ? "wave"
    : (isHeatOrStat ? "gauge"
    : (isCompareBar ? "chart" : ["cosmic", "chart", "wave", "nodes"][scIdx % 4])));

  ctx.save();
  ctx.globalAlpha = easeOutExpo(clamp(localT / 0.38));

  if (mode === "cosmic") {
    const pr = vizH * 0.30;
    const hGrad = ctx.createRadialGradient(cx, cy, pr * 0.65, cx, cy, pr * 2.2);
    hGrad.addColorStop(0, pal.glow); hGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = hGrad; ctx.beginPath(); ctx.arc(cx, cy, pr * 2.2, 0, Math.PI * 2); ctx.fill();

    // Tilted orbital rings
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.26 + Math.sin(localT * 0.45) * 0.05);
    ctx.strokeStyle = pal.accent; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, 0, pr * 2.05, pr * 0.46, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 2; ctx.setLineDash([12, 12]);
    ctx.beginPath(); ctx.ellipse(0, 0, pr * 2.45, pr * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // Rich shaded planet sphere
    const pGrad = ctx.createRadialGradient(cx - pr * 0.35, cy - pr * 0.35, pr * 0.1, cx, cy, pr);
    pGrad.addColorStop(0, isBlackHole ? "#0a0a0c" : pal.text);
    pGrad.addColorStop(0.45, isBlackHole ? "#020204" : pal.accent2);
    pGrad.addColorStop(1, "#090b16");
    ctx.fillStyle = pGrad;
    ctx.beginPath(); ctx.arc(cx, cy, pr, 0, Math.PI * 2); ctx.fill();
    if (isBlackHole) {
      ctx.strokeStyle = pal.accent; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, cy, pr + 2, 0, Math.PI * 2); ctx.stroke();
    }
    // Orbiting moon dot
    const mx = cx + Math.cos(localT * 1.5) * pr * 2.05;
    const my = cy + Math.sin(localT * 1.5) * pr * 0.46 - (mx - cx) * 0.24;
    ctx.fillStyle = pal.accent;
    ctx.beginPath(); ctx.arc(mx, my, 12, 0, Math.PI * 2); ctx.fill();
  } else if (mode === "gauge") {
    const gr = vizH * 0.44;
    const sweep = easeOutExpo(clamp(progress * 1.3)) * Math.PI * 1.5;
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 22; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(cx, cy + 16, gr, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
    ctx.strokeStyle = pal.accent;
    ctx.shadowColor = pal.glow; ctx.shadowBlur = 24;
    ctx.beginPath(); ctx.arc(cx, cy + 16, gr, Math.PI * 0.75, Math.PI * 0.75 + sweep); ctx.stroke();
    ctx.shadowBlur = 0;
    // Center pulse core
    ctx.fillStyle = pal.accent2;
    ctx.beginPath(); ctx.arc(cx, cy + 16, 16 + Math.abs(Math.sin(localT * 4.5)) * 7, 0, Math.PI * 2); ctx.fill();
  } else if (mode === "wave") {
    ctx.strokeStyle = "rgba(255,255,255,0.14)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - vizW / 2, cy); ctx.lineTo(cx + vizW / 2, cy); ctx.stroke();
    const layers = isWaveCancel ? [[pal.accent, 1], [pal.accent2, -1]] : [[pal.accent, 1], [pal.accent2, 0.55]];
    for (const [col, amp] of layers) {
      ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.shadowColor = col; ctx.shadowBlur = 18;
      ctx.beginPath();
      for (let x = -vizW / 2; x <= vizW / 2; x += 6) {
        const env = Math.cos((x / (vizW / 2)) * Math.PI * 0.45);
        const y = cy + amp * env * Math.sin(x * 0.032 - localT * 5.2) * (vizH * 0.36);
        if (x === -vizW / 2) ctx.moveTo(cx + x, y); else ctx.lineTo(cx + x, y);
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  } else if (mode === "nodes") {
    const pts = [[-0.36, 0.12], [-0.12, -0.22], [0.14, 0.08], [0.36, -0.18]].map(([px, py]) => [cx + px * vizW, cy + py * vizH]);
    ctx.strokeStyle = "rgba(255,255,255,0.28)"; ctx.lineWidth = 3.5;
    ctx.beginPath(); pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))); ctx.stroke();
    const act = Math.floor(localT * 2.2) % pts.length;
    pts.forEach(([x, y], i) => {
      ctx.fillStyle = i === act ? pal.accent : pal.accent2;
      if (i === act) { ctx.shadowColor = pal.glow; ctx.shadowBlur = 24; }
      ctx.beginPath(); ctx.arc(x, y, i === act ? 24 : 15, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    });
  } else {
    // Sleek open-canvas growing bar chart with trend line
    const bars = [0.22, 0.38, 0.56, 0.78, 1.0];
    const bw = vizW / bars.length;
    const baseY = cy + vizH * 0.42;
    ctx.strokeStyle = "rgba(255,255,255,0.16)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - vizW / 2, baseY); ctx.lineTo(cx + vizW / 2, baseY); ctx.stroke();
    const tops = [];
    bars.forEach((v, i) => {
      const grow = easeOutExpo(clamp((localT - i * 0.07) / 0.55));
      const bh = vizH * 0.78 * v * grow;
      const bx = cx - vizW / 2 + i * bw + bw * 0.16;
      const by = baseY - bh;
      const isLast = i === bars.length - 1;
      ctx.fillStyle = isLast ? pal.accent : "rgba(255,255,255,0.20)";
      if (isLast) { ctx.shadowColor = pal.glow; ctx.shadowBlur = 26; }
      ctx.beginPath(); ctx.roundRect(bx, by, bw * 0.68, bh, [10, 10, 2, 2]); ctx.fill();
      ctx.shadowBlur = 0;
      tops.push([bx + bw * 0.34, by - 12]);
    });
    ctx.strokeStyle = pal.accent2; ctx.lineWidth = 4.5;
    ctx.beginPath(); tops.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))); ctx.stroke();
  }
  ctx.restore();

  // Subtle corner viewfinder ticks (brand consistency across all CreatorForge engines)
  const tk = 22, tm = D * 0.055;
  ctx.strokeStyle = pal.accent; ctx.lineWidth = 3; ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.moveTo(tm, tm + tk); ctx.lineTo(tm, tm); ctx.lineTo(tm + tk, tm);
  ctx.moveTo(W - tm - tk, tm); ctx.lineTo(W - tm, tm); ctx.lineTo(W - tm, tm + tk);
  ctx.moveTo(tm, H - tm - tk); ctx.lineTo(tm, H - tm); ctx.lineTo(tm + tk, H - tm);
  ctx.moveTo(W - tm - tk, H - tm); ctx.lineTo(W - tm, H - tm); ctx.lineTo(W - tm, H - tm - tk);
  ctx.stroke();

  ctx.restore();
}
