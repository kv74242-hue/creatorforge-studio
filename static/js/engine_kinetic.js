// Kurzgesagt / Kinetic Motion Graphics Engine
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);

export function renderKineticScene(ctx, W, H, scene, localT, progress) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // Deep Kurzgesagt-style cosmic backdrop with subtle radial nebula glow
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#13103a");
  g.addColorStop(0.5, "#1b2559");
  g.addColorStop(1, "#0f172a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const neb = ctx.createRadialGradient(W * 0.5, H * 0.42, 10, W * 0.5, H * 0.42, W * 0.68);
  neb.addColorStop(0, "rgba(56, 189, 248, 0.24)");
  neb.addColorStop(0.5, "rgba(168, 85, 247, 0.12)");
  neb.addColorStop(1, "rgba(15, 23, 42, 0)");
  ctx.fillStyle = neb;
  ctx.fillRect(0, 0, W, H);

  // Twinkling cosmic starfield
  for (let i = 0; i < 65; i++) {
    const sx = ((i * 193 + 47) % 997) / 997 * W;
    const sy = ((i * 317 + 83) % 991) / 991 * H;
    const tw = 0.4 + Math.abs(Math.sin(localT * 2.2 + i)) * 0.6;
    ctx.globalAlpha = tw;
    ctx.fillStyle = i % 5 === 0 ? "#fde047" : "#bae6fd";
    ctx.beginPath(); ctx.arc(sx, sy, 1.4 + (i % 3) * 0.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Concentric rotating orbital rings & Kurzgesagt corona glow
  const D = Math.min(W, H);
  const cx = W / 2, cy = H * (H > W ? 0.43 : 0.48);
  for (let r = 1; r <= 3; r++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(localT * (r % 2 === 0 ? -0.18 : 0.22));
    ctx.strokeStyle = r === 2 ? "rgba(250, 204, 21, 0.34)" : "rgba(56, 189, 248, 0.28)";
    ctx.lineWidth = 2.5;
    if (r === 2) ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, D * 0.145 * r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Orbiting glowing planets
  const colors = ["#38bdf8", "#facc15", "#f472b6", "#34d399"];
  for (let n = 0; n < 4; n++) {
    const rad = D * 0.145 * (1 + (n % 3));
    const ang = localT * (0.65 + n * 0.22) + n * 1.5;
    const nx = cx + Math.cos(ang) * rad;
    const ny = cy + Math.sin(ang) * rad;
    ctx.fillStyle = colors[n];
    ctx.beginPath(); ctx.arc(nx, ny, D * 0.011 + (n % 2) * 5, 0, Math.PI * 2); ctx.fill();
  }

  // Central animated Kurzgesagt visual card (cycles cleanly across chart, gauge, node-chain, and cosmic/pulse)
  const enter = easeOut(clamp(localT / 0.42));
  const cardW = D * 0.78, cardH = D * 0.56;
  const props = scene.props || [];
  const scIdx = Math.max(0, (scene.id || 1) - 1);
  const isBlackHole = props.includes("black_hole") || /\b(black hole|event horizon|singularity)\b/i.test(scene.narration || "");
  const isWaveCancel = scene.background === "wave_physics" || /\b(anti[- ]?noise|cancel\w*.*wave|sound wave)\b/i.test(scene.narration || "");
  const isHistory = scene.background === "history_map" || scene.background === "heritage_monument" || /\b(mughal|babur|1526|empire|kingdom|dynasty|colonial|history|rajput|maratha|rome)\b/i.test(scene.narration || "");
  const isTechAI = !isHistory && (scene.background === "server_room" || /\b(ai|neural|algorithm|computer|server|software)\b/i.test(scene.narration || ""));
  const isCosmic = isBlackHole || props.includes("planet") || props.includes("rocket") || scene.background === "space";
  const isPulse = !isWaveCancel && (props.includes("bullet") || props.includes("armor_vest") || props.includes("red_ripple") || props.includes("heart") || props.includes("brain"));
  const narr = scene.narration || "";
  const isHeatOrStat = /\b(°[cf]|hotter|temperature|hits\s+\d+|percent|%)\b/i.test(narr);
  const isCompareBar = /\b(mass|fit inside|1,300|million earths|bigger|larger|compare|times more)\b/i.test(narr);
  const isSpeedWave = /\b(travels?|light|8 min|speed|km|miles|per second|frequency|waves?)\b/i.test(narr);
  const isFootprintNodes = /\b(footprints?|untouched|millions of years|history|network|chain|connected)\b/i.test(narr);
  const mode = isBlackHole ? "cosmic"
    : (isWaveCancel || isSpeedWave ? "wave"
    : (isHeatOrStat ? "gauge"
    : (isCompareBar ? "chart"
    : (isFootprintNodes || isTechAI ? "nodes"
    : (isHistory ? ["nodes", "chart"][scIdx % 2]
    : (isPulse ? "gauge"
    : (isCosmic ? ["cosmic", "gauge", "chart", "wave"][scIdx % 4] : ["chart", "gauge", "nodes", "wave"][scIdx % 4])))))));

  ctx.save();
  ctx.translate(cx, cy + (1 - enter) * 36);
  ctx.scale(0.92 + 0.08 * enter, 0.92 + 0.08 * enter);
  ctx.globalAlpha = enter;

  ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
  ctx.strokeStyle = "rgba(56, 189, 248, 0.65)";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 26); ctx.fill(); ctx.stroke();

  if (mode === "cosmic") {
    if (isBlackHole) {
      const pr = Math.min(cardW, cardH) * 0.21;
      const halo = ctx.createRadialGradient(0, 14, pr * 0.8, 0, 14, pr * 2.1);
      halo.addColorStop(0, "rgba(249, 115, 22, 0.52)");
      halo.addColorStop(0.55, "rgba(250, 204, 21, 0.16)");
      halo.addColorStop(1, "rgba(249, 115, 22, 0)");
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 14, pr * 2.1, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#f97316"; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.ellipse(0, 14, pr * 1.95, pr * 0.48, -0.22 + Math.sin(localT * 0.7) * 0.04, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#020206"; ctx.beginPath(); ctx.arc(0, 14, pr, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fde047"; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.ellipse(0, 14, pr * 1.48, pr * 0.34, -0.22 + Math.sin(localT * 0.7) * 0.04, 0, Math.PI); ctx.stroke();
    } else {
      // Soft glowing Kurzgesagt atmospheric halo behind planet
      const pr = Math.min(cardW, cardH) * 0.22;
      const halo = ctx.createRadialGradient(0, 12, pr * 0.7, 0, 12, pr * 1.9);
      halo.addColorStop(0, "rgba(56, 189, 248, 0.42)");
      halo.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(0, 12, pr * 1.9, 0, Math.PI * 2); ctx.fill();

      // Planet sphere with subtle gas-giant bands & left-side crescent terminator
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 12, pr, 0, Math.PI * 2); ctx.clip();
      const pg = ctx.createRadialGradient(pr * 0.35, -pr * 0.15, pr * 0.1, 0, 12, pr * 1.15);
      pg.addColorStop(0, "#7dd3fc");
      pg.addColorStop(0.55, "#2563eb");
      pg.addColorStop(1, "#1e1b4b");
      ctx.fillStyle = pg;
      ctx.fillRect(-pr, 12 - pr, pr * 2, pr * 2);
      ctx.fillStyle = "rgba(125, 211, 252, 0.18)";
      ctx.fillRect(-pr, 12 - pr * 0.35, pr * 2, pr * 0.22);
      ctx.fillRect(-pr, 12 + pr * 0.15, pr * 2, pr * 0.16);
      // Left dark night-side terminator shadow
      ctx.fillStyle = "rgba(9, 7, 26, 0.38)";
      ctx.beginPath(); ctx.arc(-pr * 0.45, 12 + pr * 0.12, pr * 1.02, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 14, pr * 1.75, pr * 0.42, -0.22 + Math.sin(localT * 0.8) * 0.04, 0, Math.PI * 2);
      ctx.stroke();

      // Small moon orbiting the planet
      const mx = Math.cos(localT * 1.7) * pr * 1.55;
      const my = 14 + Math.sin(localT * 1.7) * pr * 0.45;
      ctx.fillStyle = "#f472b6";
      ctx.beginPath(); ctx.arc(mx, my, pr * 0.22, 0, Math.PI * 2); ctx.fill();
    }
  } else if (mode === "gauge") {
    // Radial kinetic force gauge
    const gaugeR = cardH * 0.24;
    const sweep = easeOut(clamp(progress * 1.4)) * Math.PI * 1.55;
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 14;
    ctx.beginPath(); ctx.arc(0, 18, gaugeR, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
    ctx.strokeStyle = "#f43f5e";
    ctx.beginPath(); ctx.arc(0, 18, gaugeR, Math.PI * 0.75, Math.PI * 0.75 + sweep); ctx.stroke();
    ctx.fillStyle = "#fef08a";
    ctx.beginPath(); ctx.arc(0, 18, 12 + Math.abs(Math.sin(localT * 5)) * 5, 0, Math.PI * 2); ctx.fill();
  } else if (mode === "nodes") {
    // Connected network / chain-reaction node diagram
    const coords = [[-cardW * 0.28, 36], [0, -18], [cardW * 0.28, 22], [cardW * 0.14, 72]];
    ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    coords.forEach(([nx, ny], i) => (i === 0 ? ctx.moveTo(nx, ny) : ctx.lineTo(nx, ny)));
    ctx.stroke();
    const pulseIdx = Math.floor(localT * 2.5) % coords.length;
    coords.forEach(([nx, ny], i) => {
      const active = i === pulseIdx || i < Math.ceil(progress * coords.length);
      ctx.fillStyle = active ? (i === pulseIdx ? "#fde047" : "#38bdf8") : "#334155";
      ctx.beginPath(); ctx.arc(nx, ny, i === pulseIdx ? 22 : 16, 0, Math.PI * 2); ctx.fill();
    });
  } else if (mode === "wave") {
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-cardW * 0.36, 18); ctx.lineTo(cardW * 0.36, 18); ctx.stroke();
    if (isWaveCancel) {
      for (const [col, sign] of [["#f87171", 1], ["#22d3ee", -1]]) {
        ctx.strokeStyle = col; ctx.lineWidth = 4.5; ctx.beginPath();
        for (let x = -cardW * 0.36; x <= 4; x += 5) {
          const y = 18 + sign * Math.sin(x * 0.055 - localT * 5.8) * (cardH * 0.16);
          if (x <= -cardW * 0.36 + 1) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = "#34d399"; ctx.lineWidth = 5; ctx.beginPath();
      ctx.moveTo(4, 18); ctx.lineTo(cardW * 0.36, 18); ctx.stroke();
    } else {
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let x = -cardW * 0.36; x <= cardW * 0.36; x += 6) {
        const y = 18 + Math.sin(x * 0.045 - localT * 5.2) * (cardH * 0.18) * (0.5 + 0.5 * Math.cos(x * 0.012));
        if (x <= -cardW * 0.36 + 1) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else {
    // Subtle chart horizontal guide gridlines
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 1.5;
    for (let gRow = 0; gRow < 3; gRow++) {
      const gy = cardH * 0.26 - (cardH * 0.14) * gRow;
      ctx.beginPath(); ctx.moveTo(-cardW * 0.36, gy); ctx.lineTo(cardW * 0.36, gy); ctx.stroke();
    }
    const bars = [0.24, 0.36, 0.52, 0.74, 0.98];
    const bw = (cardW * 0.68) / bars.length;
    const pts = [];
    bars.forEach((val, idx) => {
      const grow = easeOut(clamp((localT - idx * 0.08) / 0.5));
      const bh = (cardH * 0.44) * val * grow;
      const bx = -cardW * 0.34 + idx * bw + bw * 0.15;
      const by = cardH * 0.26 - bh;
      const bg = ctx.createLinearGradient(0, by, 0, cardH * 0.26);
      if (idx === bars.length - 1) {
        bg.addColorStop(0, "#fde047"); bg.addColorStop(1, "#f59e0b");
      } else {
        bg.addColorStop(0, "#7dd3fc"); bg.addColorStop(1, "#0284c7");
      }
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.roundRect(bx, by, bw * 0.7, bh, 8); ctx.fill();
      pts.push([bx + bw * 0.35, by - 6]);
    });
    // Animated growth trend curve connecting bar tops
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 4;
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();
    const [lastX, lastY] = pts[pts.length - 1];
    ctx.fillStyle = "#fef08a";
    ctx.beginPath(); ctx.arc(lastX, lastY, 6 + Math.abs(Math.sin(localT * 5)) * 2.5, 0, Math.PI * 2); ctx.fill();
  }

  const narrStr = scene.narration || "";
  const cleanedForStat = narrStr.replace(/^\s*(?:fact|number|reason|rule|step|myth|tip)\s*#?\d+\s*[:.)\-–—]\s*/i, "");
  const numMatch = cleanedForStat.match(/\$?\d+(?:[.,]\d+)?(?:\s*(?:%|×|x\b|°[CF]|m\/s²?|km\/s|km\b|mph|min(?:utes?)?\b|dB|Hz|years?|million(?:\s+km)?|billion))/i)
    || cleanedForStat.match(/\$?\d+(?:[.,]\d+)?%/i);
  const autoTag = isBlackHole ? "EVENT HORIZON" : (isWaveCancel ? "0 dB WAVE CANCEL" : (isHistory ? (scene.background === "heritage_monument" ? "HERITAGE SHIFT" : (numMatch ? numMatch[0].toUpperCase() : "ALTERNATE TIMELINE")) : (isTechAI ? "NEURAL PIPELINE" : (numMatch ? numMatch[0].toUpperCase() : ["KEY INSIGHT", "CORE FORCE", "CHAIN REACTION", "REAL PHYSICS"][scIdx % 4]))));
  const cardBadge = (scene.callout || autoTag).trim().slice(0, 24);
  if (cardBadge) {
    ctx.fillStyle = "#fde047";
    ctx.font = `800 ${Math.round(D * 0.044)}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(cardBadge.toUpperCase(), 0, -cardH * 0.32);
  }

  ctx.restore();
  ctx.restore();
}
