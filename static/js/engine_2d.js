// Claude-Level Rick Clips 2D Stickman Film Engine
// Features: multi-layer compositing, rim lighting, wet-floor reflection, 2-bone IK limbs,
// progressive multi-beat scene choreography, fine film grain, and warm/cool grade.

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const seg = (t, a, b) => clamp((t - a) / Math.max(0.001, b - a));

function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Offscreen layer & grain caches for rim lighting and floor reflections
let _rimCanvas = null;
let _charCanvas = null;
let _grainTile = null;

function ensureCaches(W, H) {
  if (!_rimCanvas || _rimCanvas.width !== W || _rimCanvas.height !== H) {
    _rimCanvas = document.createElement("canvas");
    _rimCanvas.width = W;
    _rimCanvas.height = H;
    _charCanvas = document.createElement("canvas");
    _charCanvas.width = W;
    _charCanvas.height = H;
  }
  if (!_grainTile) {
    _grainTile = document.createElement("canvas");
    _grainTile.width = 256;
    _grainTile.height = 256;
    const gx = _grainTile.getContext("2d");
    const img = gx.createImageData(256, 256);
    const r = seededRng(7);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = r() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    gx.putImageData(img, 0, 0);
  }
}

function solveIK(s, t, a, b, dir = 1) {
  let dx = t[0] - s[0], dy = t[1] - s[1], d = Math.hypot(dx, dy);
  const reach = a + b - 0.5;
  let tt = t;
  if (d > reach) { dx *= reach / d; dy *= reach / d; d = reach; tt = [s[0] + dx, s[1] + dy]; }
  d = Math.max(d, Math.abs(a - b) + 1);
  const ca = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
  const ang = Math.atan2(dy, dx) + dir * Math.acos(ca);
  return { e: [s[0] + Math.cos(ang) * a, s[1] + Math.sin(ang) * a], h: tt };
}

function drawLimb(ctx, p0, p1, w0, w1, col) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l, ny = dx / l;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(p0[0] + nx * w0 * 0.5, p0[1] + ny * w0 * 0.5);
  ctx.lineTo(p1[0] + nx * w1 * 0.5, p1[1] + ny * w1 * 0.5);
  ctx.arc(p1[0], p1[1], w1 * 0.5, Math.atan2(ny, nx), Math.atan2(ny, nx) + Math.PI, true);
  ctx.lineTo(p0[0] - nx * w0 * 0.5, p0[1] - ny * w0 * 0.5);
  ctx.arc(p0[0], p0[1], w0 * 0.5, Math.atan2(-ny, -nx), Math.atan2(-ny, -nx) + Math.PI, true);
  ctx.closePath();
  ctx.fill();
}

function drawBackground(ctx, bg, W, H, t) {
  const floorY = H * 0.79;

  if (bg === "space") {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#030511"); g.addColorStop(0.6, "#0c1535"); g.addColorStop(1, "#172554");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const r = seededRng(42);
    for (let i = 0; i < 85; i++) {
      const sx = r() * W, sy = r() * H * 0.85, rad = 0.8 + r() * 2.0;
      ctx.globalAlpha = 0.35 + Math.sin(t * 2.3 + i) * 0.25 + 0.3;
      ctx.fillStyle = i % 7 === 0 ? "#bae6fd" : "#ffffff";
      ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const eg = ctx.createRadialGradient(W * 0.5, H * 1.18, H * 0.3, W * 0.5, H * 1.18, H * 0.62);
    eg.addColorStop(0, "#38bdf8"); eg.addColorStop(0.55, "#1d4ed8"); eg.addColorStop(1, "#090f24");
    ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(W * 0.5, H * 1.18, H * 0.58, 0, Math.PI * 2); ctx.fill();
    return;
  }

  if (bg === "mountain") {
    const g = ctx.createLinearGradient(0, 0, 0, floorY);
    g.addColorStop(0, "#1d4ed8"); g.addColorStop(0.6, "#7dd3fc"); g.addColorStop(1, "#e0f2fe");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, floorY);
    // Distant Himalayan peaks
    const peaks = [[0.0, 0.72], [0.22, 0.34], [0.46, 0.58], [0.68, 0.28], [0.88, 0.54], [1.05, 0.72]];
    ctx.fillStyle = "#475569";
    ctx.beginPath(); ctx.moveTo(0, floorY);
    for (const [px, py] of peaks) ctx.lineTo(W * px, H * py);
    ctx.lineTo(W, floorY); ctx.closePath(); ctx.fill();
    // Snow caps
    ctx.fillStyle = "#f8fafc";
    for (const [px, py] of [[0.22, 0.34], [0.68, 0.28]]) {
      ctx.beginPath();
      ctx.moveTo(W * px, H * py);
      ctx.lineTo(W * (px - 0.08), H * (py + 0.12));
      ctx.lineTo(W * (px + 0.08), H * (py + 0.12));
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "#cbd5e1"; ctx.fillRect(0, floorY, W, H - floorY);
    return;
  }

  if (bg === "city_night" || bg === "ocean") {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (bg === "ocean") {
      g.addColorStop(0, "#0284c7"); g.addColorStop(0.7, "#0369a1"); g.addColorStop(1, "#082f49");
    } else {
      g.addColorStop(0, "#120a24"); g.addColorStop(0.45, "#2b193d"); g.addColorStop(0.72, "#512b47"); g.addColorStop(1, "#0f172a");
    }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (bg === "city_night") {
      const r = seededRng(17);
      for (let i = 0; i < 10; i++) {
        const bw = W / 8, bh = 150 + r() * 220, bx = i * bw * 0.88 - 10;
        ctx.fillStyle = i % 2 === 0 ? "#111022" : "#181630";
        ctx.fillRect(bx, floorY - bh, bw * 0.9, bh);
        ctx.fillStyle = "rgba(255, 208, 128, 0.68)";
        for (let wy = floorY - bh + 18; wy < floorY - 22; wy += 26) {
          for (let wx = bx + 12; wx < bx + bw * 0.72; wx += 20) {
            if (r() > 0.35) ctx.fillRect(wx, wy, 9, 13);
          }
        }
      }
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      for (let w = 0; w < 5; w++) {
        ctx.beginPath();
        const wy = floorY + w * 30;
        ctx.moveTo(0, wy);
        for (let x = 0; x <= W; x += 36) ctx.lineTo(x, wy + Math.sin(x * 0.02 + t * 2.2 + w) * 8);
        ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      }
    }
    ctx.fillStyle = bg === "ocean" ? "#0c4a6e" : "#151226";
    ctx.fillRect(0, floorY, W, H - floorY);
    return;
  }

  // Daylight / Warm Indoor / Studio Cinema Sets
  const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
  if (bg === "lab" || bg === "studio_blue") {
    wallGrad.addColorStop(0, "#cbd5e1"); wallGrad.addColorStop(1, "#e2e8f0");
  } else if (bg === "stage") {
    wallGrad.addColorStop(0, "#120c24"); wallGrad.addColorStop(1, "#231942");
  } else if (bg === "street") {
    wallGrad.addColorStop(0, "#60a5fa"); wallGrad.addColorStop(0.65, "#bae6fd"); wallGrad.addColorStop(1, "#fef3c7");
  } else {
    wallGrad.addColorStop(0, "#dce4f0"); wallGrad.addColorStop(1, "#eef2f7");
  }
  ctx.fillStyle = wallGrad; ctx.fillRect(0, 0, W, floorY);

  if (bg === "airport" || bg === "office" || bg === "lab") {
    const wx = W * 0.06, wy = H * 0.07, ww = W * 0.88, wh = floorY - H * 0.12;
    const wg = ctx.createLinearGradient(0, wy, 0, wy + wh);
    wg.addColorStop(0, bg === "office" ? "#7dd3fc" : "#60a5fa");
    wg.addColorStop(0.7, "#bae6fd");
    wg.addColorStop(1, "#fef9c3");
    ctx.fillStyle = wg; ctx.fillRect(wx, wy, ww, wh);

    // Subtle clouds & distant jet in airport
    ctx.fillStyle = "rgba(255,255,255,0.82)";
    for (let c = 0; c < 3; c++) {
      const cx = wx + ((c * 260 + t * 14) % (ww + 120)) - 60;
      const cy = wy + 52 + c * 44;
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.arc(cx + 24, cy - 8, 32, 0, Math.PI * 2);
      ctx.arc(cx + 52, cy, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    if (bg === "airport") {
      // Distant plane silhouette taking off
      const px = wx + ((t * 48) % (ww + 80)) - 40;
      const py = wy + wh * 0.65 - ((t * 14) % 90);
      ctx.fillStyle = "rgba(30, 41, 59, 0.35)";
      ctx.beginPath(); ctx.ellipse(px, py, 28, 6, -0.15, 0, Math.PI * 2); ctx.fill();
    }

    // Window frame & mullions
    ctx.strokeStyle = "#64748b"; ctx.lineWidth = 8;
    ctx.strokeRect(wx, wy, ww, wh);
    for (let m = 1; m <= 3; m++) {
      ctx.beginPath(); ctx.moveTo(wx + (ww / 4) * m, wy); ctx.lineTo(wx + (ww / 4) * m, wy + wh); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(wx, wy + wh * 0.52); ctx.lineTo(wx + ww, wy + wh * 0.52); ctx.stroke();

    // Soft diagonal sunbeam shaft across room
    ctx.save();
    const beam = ctx.createLinearGradient(wx, wy, wx + ww * 0.6, floorY);
    beam.addColorStop(0, "rgba(255, 245, 210, 0.24)");
    beam.addColorStop(1, "rgba(255, 245, 210, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(wx, wy); ctx.lineTo(wx + ww * 0.45, wy);
    ctx.lineTo(wx + ww * 0.8, floorY); ctx.lineTo(wx + ww * 0.2, floorY);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  } else if (bg === "airplane") {
    ctx.fillStyle = "#f1f5f9"; ctx.fillRect(0, 0, W, floorY);
    const cx = W * 0.5, cy = H * 0.33, rw = W * 0.30, rh = H * 0.25;
    ctx.fillStyle = "#cbd5e1";
    ctx.beginPath(); ctx.roundRect(cx - rw / 2 - 14, cy - rh / 2 - 14, rw + 28, rh + 28, 52); ctx.fill();
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath(); ctx.roundRect(cx - rw / 2, cy - rh / 2, rw, rh, 40); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    const ox = ((t * 24) % 90) - 45;
    ctx.beginPath(); ctx.arc(cx - 25 + ox, cy - 8, 25, 0, Math.PI * 2); ctx.arc(cx + 8 + ox, cy - 15, 32, 0, Math.PI * 2); ctx.fill();
  } else if (bg === "stage") {
    const sp = ctx.createRadialGradient(W * 0.5, -H * 0.04, 20, W * 0.5, floorY, H * 0.68);
    sp.addColorStop(0, "rgba(250, 204, 21, 0.35)");
    sp.addColorStop(1, "rgba(250, 204, 21, 0)");
    ctx.fillStyle = sp; ctx.fillRect(0, 0, W, floorY);
  }

  // Floor with subtle perspective gradient
  const fg = ctx.createLinearGradient(0, floorY, 0, H);
  if (bg === "office") {
    fg.addColorStop(0, "#c8b29b"); fg.addColorStop(1, "#8c7258");
  } else if (bg === "stage") {
    fg.addColorStop(0, "#1e293b"); fg.addColorStop(1, "#090d16");
  } else if (bg === "street") {
    fg.addColorStop(0, "#64748b"); fg.addColorStop(1, "#334155");
  } else {
    fg.addColorStop(0, "#e2e8f0"); fg.addColorStop(1, "#b8c4d4");
  }
  ctx.fillStyle = fg; ctx.fillRect(0, floorY, W, H - floorY);
  ctx.strokeStyle = "rgba(15,23,42,0.14)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, floorY); ctx.lineTo(W, floorY); ctx.stroke();
}

function drawStickmanGeometry(ctx, ch, baseX, floorY, scale, localT, progress, noLegs = false) {
  const action = ch.action || "talk";
  const emotion = ch.emotion || "neutral";
  const facing = ch.facing || 1;
  const suitColor = ch.color || "#2563EB";
  const hoodColor = ch.id === "other" ? "#7f1d1d" : "#1d4ed8";

  // Progressive multi-beat choreography inside the scene
  const enterEase = ease(seg(progress, 0.0, 0.25));
  const isWalk = action === "walk" || action === "run";
  const speed = action === "run" ? 11.5 : 6.2;
  const walkCy = isWalk ? Math.sin(localT * speed) : 0;
  const bob = isWalk ? Math.abs(Math.sin(localT * speed)) * 10 : Math.sin(localT * 2.8) * 3;
  const walkShift = isWalk ? lerp(-48 * facing, 48 * facing, ease(progress)) : lerp(-14 * facing, 0, enterEase);

  ctx.save();
  ctx.translate(baseX + walkShift, floorY - 12 - bob);
  ctx.scale(scale, scale);

  const hipY = -124;
  const shY = -236;
  const torsoW = 48;

  if (!noLegs) {
    // Planted feet via IK (knees bend naturally in facing direction)
    const lFoot = isWalk ? [-24 + walkCy * 34, -Math.max(0, -walkCy) * 22] : [-20, 0];
    const rFoot = isWalk ? [24 - walkCy * 34, -Math.max(0, walkCy) * 22] : [20, 0];
    const lLeg = solveIK([-14, hipY], lFoot, 66, 66, facing);
    const rLeg = solveIK([14, hipY], rFoot, 66, 66, facing);
    drawLimb(ctx, [-14, hipY], lLeg.e, 14, 11, "#1e293b");
    drawLimb(ctx, lLeg.e, lLeg.h, 11, 8.5, "#1e293b");
    drawLimb(ctx, [14, hipY], rLeg.e, 14, 11, "#1e293b");
    drawLimb(ctx, rLeg.e, rLeg.h, 11, 8.5, "#1e293b");
    // Sleek shoes
    ctx.fillStyle = "#0f172a";
    for (const fh of [lLeg.h, rLeg.h]) {
      ctx.beginPath();
      ctx.roundRect(fh[0] - (facing < 0 ? 18 : 6), fh[1] - 4, 24, 10, 5);
      ctx.fill();
    }
  }

  // Torso with subtle lean during dramatic actions
  const lean = action === "slap" ? Math.sin(seg(progress, 0.25, 0.55) * Math.PI) * 0.16 * facing
             : (action === "run" ? 0.12 * facing : (emotion === "laughing" ? -0.08 * facing : 0));
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(lean);
  ctx.translate(0, -hipY);

  // Suit coat & lapel
  ctx.fillStyle = suitColor;
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.roundRect(-torsoW / 2, shY, torsoW, hipY - shY + 10, 16);
  ctx.fill(); ctx.stroke();

  // Collar + Tie
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.moveTo(-12, shY + 3); ctx.lineTo(0, shY + 26); ctx.lineTo(12, shY + 3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = hoodColor;
  ctx.beginPath(); ctx.moveTo(-4, shY + 14); ctx.lineTo(4, shY + 14); ctx.lineTo(5, shY + 58); ctx.lineTo(0, shY + 68); ctx.lineTo(-5, shY + 58); ctx.closePath(); ctx.fill();

  // Motivated Arms (use lead arm on facing side so arms never cross the chest)
  let lTarget = [-torsoW / 2 - 14, shY + 96];
  let rTarget = [torsoW / 2 + 14, shY + 96];
  let showHands = false;
  const setLeadArm = (target) => {
    if (facing >= 0) rTarget = target;
    else lTarget = target;
  };
  if (action === "point") {
    const reach = ease(seg(progress, 0.1, 0.4));
    setLeadArm([lerp(facing * 36, facing * 96, reach), lerp(shY + 84, shY + 16 + Math.sin(localT * 6) * 7, reach)]);
    showHands = true;
  } else if (action === "slap") {
    const sw = ease(seg(progress, 0.2, 0.52));
    setLeadArm([lerp(-facing * 24, facing * 108, sw), lerp(shY - 26, shY + 46, sw)]);
    showHands = true;
  } else if (action === "cheer" || action === "panic") {
    const wave = Math.sin(localT * (action === "panic" ? 13 : 6.5)) * 16;
    lTarget = [-72, shY - 54 + wave];
    rTarget = [72, shY - 54 - wave];
    showHands = true;
  } else if (action === "talk") {
    setLeadArm([facing * 68, shY + 34 + Math.sin(localT * 6.5) * 14]);
    showHands = true;
  } else if (isWalk) {
    lTarget = [-24 - walkCy * 34, shY + 78];
    rTarget = [24 + walkCy * 34, shY + 78];
  }

  const armDir = isWalk ? (facing > 0 ? 1 : -1) : 1;
  const lArm = solveIK([-torsoW / 2 + 4, shY + 12], lTarget, 52, 52, -armDir);
  const rArm = solveIK([torsoW / 2 - 4, shY + 12], rTarget, 52, 52, armDir);
  drawLimb(ctx, [-torsoW / 2 + 4, shY + 12], lArm.e, 13, 10, "#0f172a");
  drawLimb(ctx, lArm.e, lArm.h, 10, 8, "#0f172a");
  drawLimb(ctx, [torsoW / 2 - 4, shY + 12], rArm.e, 13, 10, "#0f172a");
  drawLimb(ctx, rArm.e, rArm.h, 10, 8, "#0f172a");
  if (showHands) {
    const leadHand = facing >= 0 ? rArm.h : lArm.h;
    ctx.fillStyle = "#f8fafc"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(leadHand[0], leadHand[1], 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // Head with subtle head tilt & look tracking
  const headY = shY - 52;
  const R = 48;
  const tilt = emotion === "smirk" ? -0.07 * facing : (emotion === "laughing" ? -0.1 * facing : Math.sin(localT * 1.9) * 0.03);
  ctx.save();
  ctx.translate(0, headY);
  ctx.rotate(tilt);

  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 5.5;
  ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // Hair cap
  ctx.fillStyle = ch.id === "other" ? "#94a3b8" : "#1e293b";
  ctx.beginPath();
  ctx.arc(0, -8, R + 1, Math.PI * 1.12, Math.PI * 1.88);
  ctx.fill();

  // Expressive Eyes, Brows & Mouth
  const fx = facing * 8;
  const blink = (localT % 3.4) > 3.24;
  ctx.fillStyle = "#0f172a";
  ctx.strokeStyle = "#0f172a";
  ctx.lineCap = "round";

  for (const side of [-1, 1]) {
    const ex = fx + side * 17;
    const ey = -4;
    if (emotion === "laughing") {
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(ex, ey + 4, 8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else if (blink) {
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(ex - 7, ey); ctx.lineTo(ex + 7, ey); ctx.stroke();
    } else if (emotion === "shocked") {
      ctx.fillStyle = "#ffffff"; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(ex, ey, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath(); ctx.arc(ex, ey, 3.2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.ellipse(ex, ey, 4.5, 7, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineWidth = 4;
    const browSlope = emotion === "angry" ? 6 * side : (emotion === "sad" || emotion === "shocked" ? -5 * side : 0);
    const browLift = emotion === "shocked" ? -6 : 0;
    ctx.beginPath();
    ctx.moveTo(ex - 9, ey - 14 + browLift - browSlope);
    ctx.lineTo(ex + 9, ey - 14 + browLift + browSlope);
    ctx.stroke();
  }

  const my = 20;
  ctx.lineWidth = 4.5;
  if (emotion === "laughing" || (action === "talk" && Math.sin(localT * 14) > 0.15)) {
    ctx.fillStyle = "#0f172a";
    ctx.beginPath(); ctx.ellipse(fx, my + 2, 11, 7 + Math.abs(Math.sin(localT * 14)) * 5.5, 0, 0, Math.PI * 2); ctx.fill();
  } else if (emotion === "shocked") {
    ctx.fillStyle = "#0f172a";
    ctx.beginPath(); ctx.ellipse(fx, my + 3, 9, 12, 0, 0, Math.PI * 2); ctx.fill();
  } else if (emotion === "happy" || emotion === "smirk") {
    ctx.beginPath(); ctx.arc(fx, my - 3, 13, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  } else if (emotion === "angry" || emotion === "sad") {
    ctx.beginPath(); ctx.arc(fx, my + 10, 12, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(fx - 10, my); ctx.lineTo(fx + 10, my); ctx.stroke();
  }

  if (emotion === "shocked" || action === "panic") {
    ctx.fillStyle = "#38bdf8";
    const dropY = (localT * 60) % 24;
    ctx.beginPath(); ctx.arc(-R - 8, -12 + dropY, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(R + 8, -4 + dropY * 0.8, 5, 0, Math.PI * 2); ctx.fill();
  }

  ctx.restore();
  ctx.restore();
  ctx.restore();
}

function drawCharactersWithRimAndReflection(ctx, W, H, bg, chars, floorY, scale, localT, progress) {
  ensureCaches(W, H);
  const cCtx = _charCanvas.getContext("2d");
  cCtx.setTransform(1, 0, 0, 1, 0, 0);
  cCtx.clearRect(0, 0, W, H);
  cCtx.setTransform(ctx.getTransform());

  // Soft ground shadows
  ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
  for (const ch of chars) {
    ctx.beginPath();
    ctx.ellipse(W * (ch.x ?? 0.5), floorY + 2, 42 * scale, 10 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw characters onto offscreen char layer (including rim highlight)
  for (const ch of chars) {
    drawStickmanGeometry(cCtx, ch, W * (ch.x ?? 0.5), floorY, scale, localT, progress, false);
  }

  // Warm rim-light silhouette offset behind characters
  const rCtx = _rimCanvas.getContext("2d");
  rCtx.setTransform(1, 0, 0, 1, 0, 0);
  rCtx.globalCompositeOperation = "source-over";
  rCtx.clearRect(0, 0, W, H);
  rCtx.drawImage(_charCanvas, 4, -2);
  rCtx.globalCompositeOperation = "source-in";
  rCtx.fillStyle = bg === "city_night" || bg === "stage" ? "rgba(147, 197, 253, 0.7)" : "rgba(255, 214, 165, 0.75)";
  rCtx.fillRect(0, 0, W, H);

  // Soft wet-floor reflection on polished indoor sets
  if (bg === "airport" || bg === "office" || bg === "stage") {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const camM = ctx.getTransform ? null : null;
    // Project floorY through current transform
    ctx.beginPath();
    ctx.rect(0, floorY, W, H - floorY);
    ctx.clip();
    ctx.globalAlpha = bg === "stage" ? 0.22 : 0.14;
    ctx.filter = "blur(4px)";
    ctx.translate(0, 2 * floorY);
    ctx.scale(1, -1);
    ctx.drawImage(_charCanvas, 0, 0);
    ctx.restore();
  }

  // Composite rim + crisp characters onto main canvas
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(_rimCanvas, 0, 0);
  ctx.drawImage(_charCanvas, 0, 0);
  ctx.restore();
}

function drawForegroundSet(ctx, bg, W, H) {
  const floorY = H * 0.79;
  if (bg === "office" || bg === "airport") {
    ctx.fillStyle = bg === "office" ? "#78350f" : "#f8fafc";
    ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(W * 0.24, floorY - 46, W * 0.52, 58, 10);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(W * 0.25, floorY - 43, W * 0.50, 8);
  }
}

function drawProps(ctx, props, W, H, floorY, localT) {
  props.forEach((p, idx) => {
    const px = W * (0.5 + (idx - (props.length - 1) / 2) * 0.22);
    const py = floorY - 68 * (H / 1280);
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(H / 1280, H / 1280);

    if (p === "money_stack") {
      for (let s = 0; s < 5; s++) {
        ctx.fillStyle = s % 2 === 0 ? "#22c55e" : "#16a34a";
        ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 3;
        ctx.fillRect(-38, -s * 14, 76, 16);
        ctx.strokeRect(-38, -s * 14, 76, 16);
      }
      ctx.fillStyle = "#fef08a"; ctx.font = "bold 20px Arial"; ctx.textAlign = "center";
      ctx.fillText("$", 0, -28);
    } else if (p === "golden_ticket") {
      ctx.rotate(-0.12 + Math.sin(localT * 3) * 0.06);
      ctx.fillStyle = "#facc15"; ctx.strokeStyle = "#854d0e"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(-42, -24, 84, 48, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fef9c3";
      ctx.beginPath(); ctx.arc(28, -14, 6 + Math.sin(localT * 8) * 3, 0, Math.PI * 2); ctx.fill();
    } else if (p === "audit_folder") {
      ctx.fillStyle = "#dc2626"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(-46, -22, 92, 54, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ffffff"; ctx.fillRect(-34, -12, 68, 34);
      ctx.fillStyle = "#dc2626"; ctx.font = "bold 15px Arial"; ctx.textAlign = "center";
      ctx.fillText("AUDIT", 0, 10);
    } else if (p === "bullet") {
      const bx = -120 + ((localT * 240) % 240);
      ctx.fillStyle = "#f59e0b"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(bx, -60, 24, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(bx - 70, -60); ctx.lineTo(bx - 26, -60); ctx.stroke();
    } else if (p === "armor_vest" || p === "shield") {
      ctx.fillStyle = "#334155"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(-40, -90, 80, 95, 16); ctx.fill(); ctx.stroke();
    } else if (p === "rocket") {
      ctx.translate(0, -40 - Math.sin(localT * 4) * 14);
      ctx.fillStyle = "#f8fafc"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, -70); ctx.quadraticCurveTo(26, -20, 20, 30); ctx.lineTo(-20, 30); ctx.quadraticCurveTo(-26, -20, 0, -70); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ef4444"; ctx.beginPath(); ctx.arc(0, -25, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f97316"; ctx.beginPath(); ctx.moveTo(-12, 30); ctx.lineTo(0, 56 + Math.abs(Math.sin(localT * 25)) * 16); ctx.lineTo(12, 30); ctx.fill();
    } else if (p === "chart") {
      ctx.fillStyle = "#0f172a"; ctx.strokeStyle = "#334155"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(-64, -110, 128, 84, 10); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#22c55e"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-48, -42); ctx.lineTo(-18, -58); ctx.lineTo(12, -52); ctx.lineTo(48, -94); ctx.stroke();
    } else if (p === "red_ripple") {
      const r = 20 + ((localT * 90) % 110);
      ctx.strokeStyle = `rgba(239, 68, 68, ${1 - r / 130})`;
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(0, -50, r, 0, Math.PI * 2); ctx.stroke();
    } else if (p === "sparks") {
      ctx.fillStyle = "#facc15";
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + localT * 3;
        const d = 22 + ((localT * 50 + k * 9) % 42);
        ctx.beginPath(); ctx.arc(Math.cos(a) * d, -55 + Math.sin(a) * d, 4, 0, Math.PI * 2); ctx.fill();
      }
    } else if (p === "airplane") {
      ctx.translate(0, -140 + Math.sin(localT * 2.5) * 10);
      ctx.fillStyle = "#f8fafc"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, 0, 62, 16, -0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#38bdf8"; ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(-32, -28); ctx.lineTo(14, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ef4444"; ctx.beginPath(); ctx.moveTo(-48, -6); ctx.lineTo(-64, -30); ctx.lineTo(-34, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (p === "car") {
      ctx.fillStyle = "#ef4444"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(-55, -42, 110, 34, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#bae6fd"; ctx.beginPath(); ctx.roundRect(-34, -66, 68, 28, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath(); ctx.arc(-32, -8, 13, 0, Math.PI * 2); ctx.arc(32, -8, 13, 0, Math.PI * 2); ctx.fill();
    } else if (p === "laptop" || p === "phone") {
      ctx.fillStyle = "#1e293b"; ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 3;
      const w = p === "phone" ? 36 : 80, h = p === "phone" ? 64 : 52;
      ctx.beginPath(); ctx.roundRect(-w / 2, -h - 20, w, h, 8); ctx.fill(); ctx.stroke();
    } else if (p === "trophy") {
      ctx.fillStyle = "#facc15"; ctx.strokeStyle = "#854d0e"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-26, -72); ctx.lineTo(26, -72); ctx.lineTo(16, -34); ctx.lineTo(-16, -34); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillRect(-6, -34, 12, 20); ctx.fillRect(-20, -14, 40, 10);
    } else if (p === "champagne") {
      ctx.fillStyle = "#166534"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(-14, -56, 28, 52, 6); ctx.fill(); ctx.stroke();
      ctx.fillRect(-6, -78, 12, 24); ctx.strokeRect(-6, -78, 12, 24);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (let b = 0; b < 6; b++) {
        const by = -86 - ((localT * 90 + b * 18) % 55);
        ctx.beginPath(); ctx.arc((b - 2.5) * 8, by, 4, 0, Math.PI * 2); ctx.fill();
      }
    } else if (p === "suitcase") {
      ctx.fillStyle = "#92400e"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(-34, -68, 68, 58, 10); ctx.fill(); ctx.stroke();
      ctx.strokeRect(-14, -84, 28, 16);
      ctx.fillStyle = "#cbd5e1"; ctx.fillRect(-34, -44, 68, 8);
    } else if (p === "food") {
      ctx.fillStyle = "#f59e0b"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.roundRect(-30, -52, 60, 16, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#22c55e"; ctx.fillRect(-32, -36, 64, 8);
      ctx.fillStyle = "#dc2626"; ctx.fillRect(-28, -28, 56, 8);
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath(); ctx.roundRect(-30, -20, 60, 14, 7); ctx.fill(); ctx.stroke();
    } else if (p === "heart") {
      const pulse = 1 + Math.abs(Math.sin(localT * 5)) * 0.14;
      ctx.scale(pulse, pulse);
      ctx.fillStyle = "#ef4444"; ctx.strokeStyle = "#7f1d1d"; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.bezierCurveTo(-42, -58, -46, -98, 0, -68);
      ctx.bezierCurveTo(46, -98, 42, -58, 0, -24);
      ctx.fill(); ctx.stroke();
    } else if (p === "brain") {
      const pulse = 1 + Math.sin(localT * 4) * 0.06;
      ctx.scale(pulse, pulse);
      ctx.fillStyle = "#f472b6"; ctx.strokeStyle = "#831843"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(-14, -56, 22, 26, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(14, -56, 22, 26, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (p === "mountain") {
      ctx.fillStyle = "#64748b"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-58, 0); ctx.lineTo(0, -88); ctx.lineTo(58, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.moveTo(0, -88); ctx.lineTo(-19, -58); ctx.lineTo(19, -58); ctx.closePath(); ctx.fill();
    } else if (p === "planet" || p === "earth") {
      ctx.translate(0, -110 + Math.sin(localT * 2.2) * 8);
      ctx.fillStyle = "#2563eb"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#facc15"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(0, 0, 56, 15, -0.25, 0, Math.PI * 2); ctx.stroke();
    } else if (p === "moon") {
      ctx.translate(0, -110 + Math.sin(localT * 2.5) * 6);
      ctx.fillStyle = "#e2e8f0"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#94a3b8";
      ctx.beginPath(); ctx.arc(-8, -6, 6, 0, Math.PI * 2); ctx.arc(9, 7, 4, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = "#f8fafc"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(-36, -54, 72, 40, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#0f172a"; ctx.font = "bold 14px Arial"; ctx.textAlign = "center";
      ctx.fillText(p.replace(/_/g, " ").toUpperCase().slice(0, 8), 0, -29);
    }
    ctx.restore();
  });
}

function finishGradeAndGrain(ctx, W, H, t, warm = 0) {
  ensureCaches(W, H);
  // Cinematic vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.36, W / 2, H / 2, H * 0.96);
  vg.addColorStop(0, "rgba(15, 10, 28, 0)");
  vg.addColorStop(1, "rgba(12, 8, 26, 0.42)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // Warm soft-light color grade
  ctx.save();
  ctx.globalCompositeOperation = "soft-light";
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = `rgb(255, ${192 + warm * 24}, ${165 + warm * 10})`;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // Moving subtle film grain
  ctx.save();
  ctx.globalAlpha = 0.04;
  ctx.globalCompositeOperation = "overlay";
  const fi = Math.floor(t * 24);
  ctx.translate(-((fi * 97) % 256), -((fi * 57) % 256));
  ctx.fillStyle = ctx.createPattern(_grainTile, "repeat");
  ctx.fillRect(0, 0, W + 256, H + 256);
  ctx.restore();
}

export function render2DScene(ctx, W, H, scene, localT, sceneProgress) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);

  let zoom = 1.0, panX = 0, panY = 0;
  const cam = scene.camera || "wide";
  if (cam === "zoom_in") zoom = lerp(1.0, 1.18, ease(sceneProgress));
  else if (cam === "zoom_out") zoom = lerp(1.18, 1.0, ease(sceneProgress));
  else if (cam === "closeup") zoom = 1.24;
  else if (cam === "pan_right") panX = lerp(-24, 24, ease(sceneProgress));
  else if (cam === "pan_left") panX = lerp(24, -24, ease(sceneProgress));
  else if (cam === "shake") {
    const amp = (1 - clamp(sceneProgress * 1.4)) * 12;
    panX = Math.sin(localT * 55) * amp;
    panY = Math.cos(localT * 48) * amp;
  }

  ctx.translate(W / 2 + panX, H / 2 + panY);
  ctx.scale(zoom, zoom);
  ctx.translate(-W / 2, -H / 2);

  const bg = scene.background || "office";
  drawBackground(ctx, bg, W, H, localT);

  const floorY = H * 0.79;
  const scale = (H / 1280) * 0.96;
  const chars = scene.characters || [];
  drawCharactersWithRimAndReflection(ctx, W, H, bg, chars, floorY, scale, localT, sceneProgress);
  drawForegroundSet(ctx, bg, W, H);
  drawProps(ctx, (scene.props || []).filter((p) => !(p === "mountain" && bg === "mountain")), W, H, floorY, localT);

  ctx.restore();

  const isWarm = (scene.props || []).includes("golden_ticket") || (scene.props || []).includes("trophy") ? 1 : 0;
  finishGradeAndGrain(ctx, W, H, localT, isWarm);

  if (scene.callout) {
    drawCalloutPill(ctx, W, H, scene.callout, localT);
  }
}

export function drawCalloutPill(ctx, W, H, text, localT) {
  if (!text) return;
  const pop = ease(clamp(localT / 0.28));
  const minD = Math.min(W, H);
  ctx.save();
  ctx.font = `800 ${Math.round(minD * 0.044)}px "Segoe UI", Arial, sans-serif`;
  const tw = ctx.measureText(text).width;
  const pw = tw + Math.round(minD * 0.045), ph = Math.round(minD * 0.088);
  ctx.translate(W / 2, H * 0.12);
  ctx.scale(0.85 + 0.15 * pop, 0.85 + 0.15 * pop);
  ctx.globalAlpha = pop;
  ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = Math.max(2.5, minD * 0.0032);
  ctx.beginPath(); ctx.roundRect(-pw / 2, -ph / 2, pw, ph, ph / 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#fef08a";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, 0, 1);
  ctx.restore();
}
