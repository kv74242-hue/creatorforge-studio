// 8 Detailed, High-Retention 3D Animated Scenes for "What if India didn't exist?"
// Features rich procedural gradient skies/nebulae, starfields & ambient parallax dust,
// textured PBR materials (marble veining, hammered gold, ocean waves, lunar craters, Earth clouds),
// multi-part architecture (detailed Taj Mahal + cypress garden, curved dhows, LVM3 rocket + gantry, microchip pins + LED racks).

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;

function seeded(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSkyDome(THREE, makeCanvasTex, topCol, midCol, botCol, starCount = 0, seed = 7) {
  const tex = makeCanvasTex(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0.0, topCol);
    gr.addColorStop(0.55, midCol);
    gr.addColorStop(1.0, botCol);
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    // Subtle glowing atmospheric nebula / horizon band
    const ng = g.createRadialGradient(w * 0.5, h * 0.42, 12, w * 0.5, h * 0.42, w * 0.48);
    ng.addColorStop(0, "rgba(255,210,140,0.16)");
    ng.addColorStop(0.5, "rgba(99,102,241,0.09)");
    ng.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = ng;
    g.fillRect(0, 0, w, h);
    if (starCount > 0) {
      const R = seeded(seed);
      for (let i = 0; i < starCount; i++) {
        const sx = R() * w;
        const sy = R() * h * 0.78;
        const sr = 0.6 + R() * 1.9;
        g.fillStyle = `rgba(255,255,255,${0.25 + R() * 0.7})`;
        g.beginPath();
        g.arc(sx, sy, sr, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
  return new THREE.Mesh(
    new THREE.SphereGeometry(28, 32, 20),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  );
}

function addFloatingBokeh(eng, THREE, colorHex, count = 28, spreadX = 4.2, minY = 0.4, maxY = 4.0, zBase = -1.6, seed = 33) {
  const R = seeded(seed);
  const items = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.025 + R() * 0.04, 8, 8),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.25 + R() * 0.45 })
    );
    const bx = (R() - 0.5) * spreadX;
    const by = minY + R() * (maxY - minY);
    const bz = zBase + (R() - 0.5) * 2.2;
    m.position.set(bx, by, bz);
    eng.setGroup.add(m);
    items.push({ obj: m, bx, by, bz, ph: R() * Math.PI * 2, sp: 0.35 + R() * 0.7 });
  }
  eng.animObjs.push({ kind: "indiaBokeh", items });
}

function makeBadge(THREE, makeCanvasTex, text, bg = "#090d1a", fg = "#f8fafc", border = "#f59e0b", w = 512, h2 = 104, fontSize = 35) {
  const tex = makeCanvasTex(w, h2, (g, cw, ch) => {
    const gr = g.createLinearGradient(0, 0, 0, ch);
    gr.addColorStop(0, bg);
    gr.addColorStop(1, "#05070e");
    g.fillStyle = gr;
    g.fillRect(0, 0, cw, ch);
    g.strokeStyle = border;
    g.lineWidth = 7;
    g.strokeRect(4, 4, cw - 8, ch - 8);
    g.fillStyle = "rgba(255,255,255,0.08)";
    g.fillRect(8, 8, cw - 16, ch * 0.38);
    g.fillStyle = fg;
    g.font = `900 ${fontSize}px Inter, Segoe UI, Arial Black, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, cw / 2, ch / 2 + 2);
  });
  return new THREE.MeshBasicMaterial({ map: tex });
}

function addReflectiveFloor(eng, THREE, makeCanvasTex, baseHex = "#091124", gridCol = "#1e3a6e") {
  const tile = makeCanvasTex(256, 256, (g, w, h2) => {
    g.fillStyle = baseHex;
    g.fillRect(0, 0, w, h2);
    g.strokeStyle = gridCol;
    g.lineWidth = 2;
    g.strokeRect(1, 1, w - 2, h2 - 2);
    g.strokeStyle = "rgba(56,189,248,0.12)";
    g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h2); g.moveTo(0, h2 / 2); g.lineTo(w, h2 / 2); g.stroke();
  }, 18, 18);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 46),
    new THREE.MeshStandardMaterial({ map: tile, roughness: 0.32, metalness: 0.38 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  eng.setGroup.add(floor);
}

// 1. Detailed Tactical 3D India Map w/ Glowing City Lights, Starfield & Holographic Reticle
export function buildIndiaMapVanishSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.fog = new THREE.FogExp2(0x060b1d, 0.015);
  eng.hemi.color.setHex(0xfffbeb); eng.hemi.groundColor.setHex(0x0f172a); eng.hemi.intensity = 1.3;
  eng.keyLight.color.setHex(0xfef3c7); eng.keyLight.intensity = 2.2;
  eng.setGroup.add(makeSkyDome(THREE, makeCanvasTex, "#030712", "#0f1e45", "#1e1b4b", 180, 11));
  addReflectiveFloor(eng, THREE, makeCanvasTex, "#071022", "#1e3a6e");
  addFloatingBokeh(eng, THREE, 0x38bdf8, 26, 4.2, 0.4, 3.8, -1.6, 17);

  const banner = new THREE.Mesh(makeBevelBox(2.08, 0.40, 0.06, 0.02), makeBadge(THREE, makeCanvasTex, "INDIA: 1.4B PEOPLE", "#0b132b", "#fde047", "#f97316", 512, 96, 36));
  banner.position.set(0, 3.12, -2.05);
  eng.setGroup.add(banner);

  // Subtle world map tactical backdrop wall
  const backdropTex = makeCanvasTex(512, 256, (g, w, h2) => {
    g.fillStyle = "rgba(8,15,34,0.65)"; g.fillRect(0, 0, w, h2);
    g.strokeStyle = "rgba(56,189,248,0.18)"; g.lineWidth = 1.5;
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h2); g.stroke(); }
    for (let y = 0; y < h2; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = "rgba(249,115,22,0.22)"; g.beginPath(); g.arc(w / 2, h2 / 2, 92, 0, Math.PI * 2); g.stroke();
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.4), new THREE.MeshBasicMaterial({ map: backdropTex, transparent: true }));
  wall.position.set(0, 1.85, -3.2); eng.setGroup.add(wall);

  const shape = new THREE.Shape();
  const pts = [
    [-0.12, 1.45], [0.22, 1.28], [0.16, 0.92], [0.55, 0.62], [1.05, 0.72],
    [1.18, 0.48], [0.85, 0.34], [0.68, 0.12], [0.46, -0.35], [0.20, -0.95],
    [0.02, -1.25], [-0.14, -0.92], [-0.36, -0.25], [-0.62, 0.12], [-0.88, 0.26],
    [-0.64, 0.52], [-0.52, 0.88], [-0.28, 1.22],
  ];
  shape.moveTo(pts[0][0], pts[0][1]);
  pts.slice(1).forEach(([x, y]) => shape.lineTo(x, y));
  shape.closePath();

  const mapTex = makeCanvasTex(512, 512, (g, w, h2) => {
    const gr = g.createLinearGradient(0, 0, 0, h2);
    gr.addColorStop(0.0, "#ea580c");
    gr.addColorStop(0.32, "#fb923c");
    gr.addColorStop(0.50, "#f8fafc");
    gr.addColorStop(0.68, "#22c55e");
    gr.addColorStop(1.0, "#15803d");
    g.fillStyle = gr; g.fillRect(0, 0, w, h2);
    // Subtle terrain contour lines
    g.strokeStyle = "rgba(15,23,42,0.16)"; g.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      g.beginPath(); g.arc(w * (0.2 + (i % 5) * 0.16), h2 * (0.15 + Math.floor(i / 5) * 0.22), 28 + (i % 3) * 14, 0, Math.PI * 2); g.stroke();
    }
  });
  const indiaGrp = new THREE.Group();
  const indiaMat = new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.24, metalness: 0.35, emissive: 0x0f172a, emissiveIntensity: 0.2, transparent: true, opacity: 1.0 });
  const indiaMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 3 }),
    indiaMat
  );
  indiaGrp.add(indiaMesh);
  // Glowing city pins (Delhi, Mumbai, Bengaluru, Kolkata, Chennai)
  [[-0.08, 0.72], [-0.42, -0.05], [-0.10, -0.62], [0.46, 0.16], [0.16, -0.64]].forEach(([cx, cy]) => {
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    pin.position.set(cx, cy, 0.28); indiaGrp.add(pin);
  });
  indiaGrp.position.set(0, 1.50, -1.25);
  indiaGrp.scale.setScalar(0.80);
  eng.setGroup.add(indiaGrp);

  const rings = [];
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(
      new THREE.RingGeometry(0.85 + i * 0.45, 0.91 + i * 0.45, 64),
      new THREE.MeshBasicMaterial({ color: i === 0 ? 0xf97316 : (i === 1 ? 0x38bdf8 : 0x22c55e), transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    r.rotation.x = -Math.PI / 2; r.position.set(0, 0.04 + i * 0.01, -1.25);
    eng.setGroup.add(r); rings.push(r);
  }
  const shards = [];
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    const col = i % 3 === 0 ? 0xf97316 : (i % 3 === 1 ? 0xfef08a : 0x22c55e);
    const sm = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.55, transparent: true, opacity: 0 }));
    eng.setGroup.add(sm);
    shards.push({ obj: sm, vx: Math.cos(ang) * 1.45, vy: Math.sin(ang) * 1.2 + 0.35, vz: (i % 2 ? 0.5 : -0.4) });
  }
  eng.animObjs.push({ kind: "indiaMapVanish", indiaMesh: indiaGrp, indiaMat, rings, shards });
}

// 2. Astronomical Observatory: Hammered-Gold Zero & Engraved Brass Decimal Tablets
export function buildIndiaZeroMathSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox, makeNoiseBumpTex } = h;
  eng.scene.fog = new THREE.FogExp2(0x0c0b24, 0.014);
  eng.hemi.color.setHex(0xfef3c7); eng.hemi.groundColor.setHex(0x1e1b4b); eng.hemi.intensity = 1.3;
  eng.keyLight.color.setHex(0xfde68a); eng.keyLight.intensity = 2.4;
  eng.setGroup.add(makeSkyDome(THREE, makeCanvasTex, "#09061f", "#1e164c", "#311b47", 200, 29));
  addReflectiveFloor(eng, THREE, makeCanvasTex, "#0d0b22", "#312e81");
  addFloatingBokeh(eng, THREE, 0xfacc15, 30, 4.4, 0.4, 3.8, -1.5, 41);

  const banner = new THREE.Mesh(makeBevelBox(2.15, 0.40, 0.06, 0.02), makeBadge(THREE, makeCanvasTex, "ZERO & DECIMAL: LOST", "#100f2e", "#facc15", "#eab308", 512, 96, 33));
  banner.position.set(0, 3.32, -2.15); eng.setGroup.add(banner);

  // Brass astrolabe bump-mapped hammered gold torus
  const goldBump = makeNoiseBumpTex(256, 42, 2, 2, 71);
  const zeroRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.16, 28, 72),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xb45309, emissiveIntensity: 0.32, metalness: 0.9, roughness: 0.22, bumpMap: goldBump, bumpScale: 0.015 })
  );
  zeroRing.position.set(0, 1.54, -1.30); eng.setGroup.add(zeroRing);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(1.06, 0.028, 14, 72),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.85, roughness: 0.2 })
  );
  halo.position.set(0, 1.54, -1.30); eng.setGroup.add(halo);

  const digits = [];
  for (let i = 1; i <= 9; i++) {
    const tex = makeCanvasTex(128, 128, (g, w, h2) => {
      const gr = g.createLinearGradient(0, 0, w, h2);
      gr.addColorStop(0, "#1e1b4b"); gr.addColorStop(1, "#0f172a");
      g.fillStyle = gr; g.fillRect(0, 0, w, h2);
      g.strokeStyle = "#facc15"; g.lineWidth = 8; g.strokeRect(5, 5, w - 10, h2 - 10);
      g.fillStyle = "#fef08a"; g.font = "900 72px Inter, Arial Black, sans-serif";
      g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(i), w / 2, h2 / 2 + 2);
    });
    const d = new THREE.Mesh(makeBevelBox(0.32, 0.32, 0.08, 0.02), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0.4, transparent: true, opacity: 1.0 }));
    eng.setGroup.add(d);
    digits.push({ obj: d, ang: ((i - 1) / 9) * Math.PI * 2, idx: i });
  }
  eng.animObjs.push({ kind: "indiaZeroMath", zeroRing, halo, digits });
}

// 3. Golden-Hour Sunset Marble Taj Mahal w/ Chhatri Domes, Cypress Garden & Glowing Pool
export function buildIndiaTajVanishSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.fog = new THREE.FogExp2(0x2b1d36, 0.014);
  eng.hemi.color.setHex(0xfde68a); eng.hemi.groundColor.setHex(0x312e81); eng.hemi.intensity = 1.4;
  eng.keyLight.color.setHex(0xfdba74); eng.keyLight.intensity = 2.4;
  eng.setGroup.add(makeSkyDome(THREE, makeCanvasTex, "#171436", "#6b2d5c", "#f59e0b", 70, 53));
  addFloatingBokeh(eng, THREE, 0xfde047, 26, 4.5, 0.3, 3.6, -1.6, 59);

  // Lush twilight garden terrace
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), new THREE.MeshStandardMaterial({ color: 0x14332a, roughness: 0.78 }));
  grass.rotation.x = -Math.PI / 2; eng.setGroup.add(grass);

  const banner = new THREE.Mesh(makeBevelBox(2.15, 0.40, 0.06, 0.02), makeBadge(THREE, makeCanvasTex, "TAJ MAHAL: NEVER BUILT", "#1e1228", "#fef08a", "#fb923c", 512, 96, 31));
  banner.position.set(0, 3.32, -2.05); eng.setGroup.add(banner);

  // Shimmering reflecting pool + sandstone walkway edges
  const walk = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.04, 3.8), new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.5 }));
  walk.position.set(0, 0.02, -0.15); eng.setGroup.add(walk);
  const poolTex = makeCanvasTex(128, 256, (g, w, h2) => {
    const gr = g.createLinearGradient(0, 0, 0, h2);
    gr.addColorStop(0, "#fb923c"); gr.addColorStop(0.35, "#0284c7"); gr.addColorStop(1, "#0c4a6e");
    g.fillStyle = gr; g.fillRect(0, 0, w, h2);
    g.fillStyle = "rgba(255,255,255,0.18)";
    for (let y = 12; y < h2; y += 22) g.fillRect(10, y, w - 20, 3);
  });
  const pool = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.055, 3.55), new THREE.MeshStandardMaterial({ map: poolTex, roughness: 0.1, metalness: 0.78 }));
  pool.position.set(0, 0.03, -0.2); eng.setGroup.add(pool);

  // Cypress garden trees & glowing brass lanterns flanking pool
  for (let i = 0; i < 4; i++) {
    const tz = -0.75 + i * 0.65;
    [-0.95, 0.95].forEach((tx) => {
      const tr = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.68, 8), new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.85 }));
      tr.position.set(tx, 0.36, tz); eng.setGroup.add(tr);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
      lamp.position.set(tx * 0.72, 0.22, tz); eng.setGroup.add(lamp);
    });
  }

  // Veined white marble PBR texture for detailed Taj Mahal
  const marbleTex = makeCanvasTex(256, 256, (g, w, h2) => {
    g.fillStyle = "#f8fafc"; g.fillRect(0, 0, w, h2);
    g.strokeStyle = "rgba(148,163,184,0.28)"; g.lineWidth = 2;
    for (let i = 0; i < 20; i++) { g.beginPath(); g.moveTo(0, i * 14); g.quadraticCurveTo(w * 0.5, i * 14 + ((i % 2) ? 10 : -10), w, i * 14); g.stroke(); }
  });
  const marble = new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.24, metalness: 0.12, transparent: true, opacity: 1.0 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.82, transparent: true, opacity: 1.0 });
  const recess = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, transparent: true, opacity: 1.0 });

  const tajGrp = new THREE.Group();
  const plinth = new THREE.Mesh(makeBevelBox(2.55, 0.28, 1.45, 0.02), marble); plinth.position.y = 0.14; tajGrp.add(plinth);
  const body = new THREE.Mesh(makeBevelBox(1.52, 0.94, 0.96, 0.03), marble); body.position.y = 0.74; tajGrp.add(body);
  // Central arched iwan + warm inner glow + twin side niches
  const arch = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.99), recess); arch.position.y = 0.54; tajGrp.add(arch);
  const archTop = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.99, 20, 1, false, 0, Math.PI), recess);
  archTop.rotation.x = Math.PI / 2; archTop.rotation.z = Math.PI / 2; archTop.position.y = 0.82; tajGrp.add(archTop);
  const innerGlow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 1.005), new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.42 }));
  innerGlow.position.y = 0.46; tajGrp.add(innerGlow);
  [-0.48, 0.48].forEach((nx) => {
    const n1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.99), recess); n1.position.set(nx, 0.44, 0); tajGrp.add(n1);
    const n2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.99), recess); n2.position.set(nx, 0.78, 0); tajGrp.add(n2);
  });
  // Iconic onion dome + drum + lotus spire + 2 side chhatri domes
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.44, 0.22, 24), marble); drum.position.y = 1.32; tajGrp.add(drum);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 32, 24), marble); dome.scale.set(1.0, 1.18, 1.0); dome.position.y = 1.62; tajGrp.add(dome);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.42, 12), trim); spire.position.y = 2.34; tajGrp.add(spire);
  [-0.50, 0.50].forEach((cx) => {
    const ch = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 14), marble); ch.position.set(cx, 1.36, 0.2); tajGrp.add(ch);
    const cf = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.16, 8), trim); cf.position.set(cx, 1.58, 0.2); tajGrp.add(cf);
  });
  // 4 slender tiered minarets
  [[-1.12, 0.56], [1.12, 0.56], [-1.12, -0.56], [1.12, -0.56]].forEach(([mx, mz]) => {
    const min = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 1.72, 16), marble); min.position.set(mx, 1.02, mz); tajGrp.add(min);
    [0.72, 1.24].forEach((ry) => {
      const bal = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 8, 16), marble); bal.rotation.x = Math.PI / 2; bal.position.set(mx, ry, mz); tajGrp.add(bal);
    });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), marble); cap.position.set(mx, 1.92, mz); tajGrp.add(cap);
  });
  tajGrp.scale.setScalar(0.86);
  tajGrp.position.set(0, 0, -1.92); eng.setGroup.add(tajGrp);

  const embers = [];
  for (let i = 0; i < 20; i++) {
    const em = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 }));
    eng.setGroup.add(em);
    embers.push({ obj: em, baseX: Math.sin(i * 2.1) * 1.25, phase: i / 20 });
  }
  eng.animObjs.push({ kind: "indiaTajVanish", tajGrp, marble, trim, recess, innerGlow, embers });
}

// 4. Golden Sunset Ocean: Detailed Curved Wooden Spice Dhows & Shimmering Waves
export function buildIndiaSpiceShipsSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.fog = new THREE.FogExp2(0x13294b, 0.013);
  eng.hemi.color.setHex(0xfde68a); eng.hemi.groundColor.setHex(0x0c4a6e); eng.hemi.intensity = 1.45;
  eng.keyLight.color.setHex(0xfdba74); eng.keyLight.intensity = 2.3;
  eng.setGroup.add(makeSkyDome(THREE, makeCanvasTex, "#0c1e3e", "#1e4976", "#f59e0b", 40, 88));
  addFloatingBokeh(eng, THREE, 0xfef08a, 18, 4.2, 0.5, 3.2, -1.6, 89);

  const banner = new THREE.Mesh(makeBevelBox(2.15, 0.40, 0.06, 0.02), makeBadge(THREE, makeCanvasTex, "SPICE ROUTES: BROKEN", "#0c192c", "#fb923c", "#38bdf8", 512, 96, 32));
  banner.position.set(0, 3.18, -2.05); eng.setGroup.add(banner);
  // Warm sunset horizon glow disc behind spice routes
  const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(1.15, 32), new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.35 }));
  sunDisc.position.set(0, 1.95, -4.8); eng.setGroup.add(sunDisc);

  // Textured ocean water with sunlit ripples
  const seaTex = makeCanvasTex(512, 512, (g, w, h2) => {
    g.fillStyle = "#0369a1"; g.fillRect(0, 0, w, h2);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = i % 2 === 0 ? "rgba(186,230,253,0.16)" : "rgba(12,74,110,0.35)";
      g.fillRect((i * 47) % w, (i * 29) % h2, 42 + (i % 3) * 28, 4);
    }
  }, 6, 6);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(46, 46, 28, 28), new THREE.MeshStandardMaterial({ map: seaTex, roughness: 0.22, metalness: 0.55 }));
  sea.rotation.x = -Math.PI / 2; eng.setGroup.add(sea);

  const woodTex = makeCanvasTex(128, 128, (g, w, h2) => {
    g.fillStyle = "#7c2d12"; g.fillRect(0, 0, w, h2);
    g.strokeStyle = "#451a03"; g.lineWidth = 3;
    for (let y = 0; y < h2; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
  const ships = [];
  [-0.92, 0.92].forEach((sx, idx) => {
    const dir = idx === 0 ? 1 : -1;
    const grp = new THREE.Group();
    // Sculpted curved wooden spice dhow hull with tapered bow & raised stern
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-0.52, 0.06);
    hullShape.quadraticCurveTo(0, -0.02, 0.56, 0.14);
    hullShape.lineTo(0.66, 0.34);
    hullShape.quadraticCurveTo(0.1, 0.26, -0.46, 0.42);
    hullShape.closePath();
    const hullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 });
    hullGeo.center();
    const hull = new THREE.Mesh(hullGeo, new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.58 }));
    hull.position.y = 0.22;
    if (dir < 0) hull.rotation.y = Math.PI;
    grp.add(hull);
    const cabin = new THREE.Mesh(makeBevelBox(0.32, 0.22, 0.30, 0.03), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.55 }));
    cabin.position.set(-dir * 0.28, 0.44, 0); grp.add(cabin);
    const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, 0.56, 8), new THREE.MeshStandardMaterial({ color: 0x451a03 }));
    bow.rotation.z = -dir * 1.15; bow.position.set(dir * 0.66, 0.42, 0); grp.add(bow);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 1.48, 8), new THREE.MeshStandardMaterial({ color: 0x451a03 }));
    mast.position.y = 0.98; grp.add(mast);
    // Diagonal wooden yardarm + billowing curved triangular lateen sail
    const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 1.18, 8), new THREE.MeshStandardMaterial({ color: 0x78350f }));
    yard.position.set(dir * 0.06, 1.32, 0.04); yard.rotation.z = dir * 0.72; grp.add(yard);
    const sailTex = makeCanvasTex(128, 128, (g, w, h2) => {
      g.fillStyle = idx === 0 ? "#fef3c7" : "#fde68a"; g.fillRect(0, 0, w, h2);
      g.fillStyle = idx === 0 ? "#ea580c" : "#0284c7"; g.fillRect(0, h2 * 0.46, w, h2 * 0.16);
      g.fillStyle = "#b45309"; g.fillRect(0, h2 * 0.66, w, h2 * 0.06);
    });
    const sailGeo = new THREE.PlaneGeometry(0.84, 0.96, 8, 6);
    const pos = sailGeo.attributes.position;
    for (let vi = 0; vi < pos.count; vi++) {
      const vx = pos.getX(vi), vy = pos.getY(vi);
      const nx = vx / 0.42, ny = vy / 0.48;
      pos.setZ(vi, (1 - nx * nx) * (1 - ny * ny * 0.7) * 0.16 * dir);
    }
    sailGeo.computeVertexNormals();
    const sail = new THREE.Mesh(sailGeo, new THREE.MeshStandardMaterial({ map: sailTex, side: THREE.DoubleSide, roughness: 0.55 }));
    sail.position.set(dir * 0.08, 1.06, 0.08); grp.add(sail);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.02), new THREE.MeshBasicMaterial({ color: idx === 0 ? 0xf97316 : 0x22c55e }));
    flag.position.set(-dir * 0.12, 1.70, 0); grp.add(flag);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
    lantern.position.set(-dir * 0.44, 0.56, 0); grp.add(lantern);
    grp.position.set(sx, 0.05, -1.18); eng.setGroup.add(grp);
    ships.push({ grp, sx, idx });
  });

  const arcDots = [];
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    dot.position.set(lerp(-0.85, 0.85, t), 1.58 + Math.sin(t * Math.PI) * 0.92, -1.15);
    eng.setGroup.add(dot); arcDots.push({ obj: dot, t });
  }
  eng.animObjs.push({ kind: "indiaSpiceShips", ships, arcDots });
}

// 5. Deep Space Starfield: Detailed ISRO LVM3 Rocket + Gantry + Cratered Moon
export function buildIndiaIsroMoonSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.fog = new THREE.FogExp2(0x030612, 0.01);
  eng.hemi.color.setHex(0x93c5fd); eng.hemi.groundColor.setHex(0x0f172a); eng.hemi.intensity = 1.2;
  eng.keyLight.color.setHex(0xffffff); eng.keyLight.intensity = 2.4;
  eng.setGroup.add(makeSkyDome(THREE, makeCanvasTex, "#02040a", "#09122e", "#172554", 260, 101));
  addReflectiveFloor(eng, THREE, makeCanvasTex, "#070b18", "#1e293b");
  addFloatingBokeh(eng, THREE, 0xf97316, 20, 3.8, 0.3, 3.2, -1.4, 107);

  const banner = new THREE.Mesh(makeBevelBox(2.18, 0.40, 0.06, 0.02), makeBadge(THREE, makeCanvasTex, "CHANDRAYAAN-3: OFFLINE", "#070d1f", "#38bdf8", "#f97316", 512, 96, 30));
  banner.position.set(0, 3.36, -2.10); eng.setGroup.add(banner);

  // Real procedural cratered Moon texture
  const moonTex = makeCanvasTex(512, 256, (g, w, h2) => {
    g.fillStyle = "#cbd5e1"; g.fillRect(0, 0, w, h2);
    const R = seeded(303);
    for (let i = 0; i < 65; i++) {
      const cx = R() * w, cy = R() * h2, cr = 5 + R() * 24;
      g.fillStyle = `rgba(71,85,105,${0.18 + R() * 0.25})`; g.beginPath(); g.arc(cx, cy, cr, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(248,250,252,0.28)"; g.lineWidth = 2; g.beginPath(); g.arc(cx - 2, cy - 2, cr * 0.85, 0, Math.PI * 2); g.stroke();
    }
  });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.68, 40, 32), new THREE.MeshStandardMaterial({ map: moonTex, roughness: 0.92, metalness: 0.04 }));
  moon.position.set(0.64, 2.04, -1.78); eng.setGroup.add(moon);
  // South pole target ring on Moon
  const poleRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 32), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  poleRing.position.set(0.64, 1.42, -1.55); poleRing.rotation.x = Math.PI / 2; eng.setGroup.add(poleRing);

  // Launch pad gantry tower
  const gantry = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.0, 0.26), new THREE.MeshStandardMaterial({ color: 0x475569, wireframe: true }));
  gantry.position.set(-1.12, 1.0, -1.48); eng.setGroup.add(gantry);

  // Painted ISRO LVM3 Rocket
  const bodyTex = makeCanvasTex(128, 256, (g, w, h2) => {
    g.fillStyle = "#f8fafc"; g.fillRect(0, 0, w, h2);
    g.fillStyle = "#ea580c"; g.fillRect(0, 56, w, 24);
    g.fillStyle = "#0f172a"; g.fillRect(0, 145, w, 16);
    g.fillStyle = "#16a34a"; g.fillRect(0, 165, w, 14);
  });
  const rGrp = new THREE.Group();
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 1.48, 24), new THREE.MeshStandardMaterial({ map: bodyTex, roughness: 0.28, metalness: 0.2 }));
  core.position.y = 0.84; rGrp.add(core);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.40, 24), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.28 }));
  nose.position.y = 1.76; rGrp.add(nose);
  [-0.24, 0.24].forEach((bx) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.96, 16), new THREE.MeshStandardMaterial({ map: bodyTex, roughness: 0.3 }));
    b.position.set(bx, 0.56, 0); rGrp.add(b);
    const bc = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.18, 16), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    bc.position.set(bx, 1.12, 0); rGrp.add(bc);
  });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.82, 16), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  flame.rotation.x = Math.PI; flame.position.y = -0.26; rGrp.add(flame);
  rGrp.position.set(-0.68, 0.18, -1.45); eng.setGroup.add(rGrp);

  const puffs = [];
  for (let i = 0; i < 10; i++) {
    const sf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.72 }));
    eng.setGroup.add(sf); puffs.push({ obj: sf, phase: i / 10 });
  }
  eng.animObjs.push({ kind: "indiaIsroMoon", rGrp, flame, moon, puffs });
}

// 6. Sci-Fi Tech & Biotech Lab: Detailed Microchip Die, LED Server Racks & Frosted Vials
export function buildIndiaTechHealthSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.fog = new THREE.FogExp2(0x04101f, 0.015);
  eng.hemi.color.setHex(0x67e8f9); eng.hemi.groundColor.setHex(0x082f49); eng.hemi.intensity = 1.3;
  eng.keyLight.color.setHex(0xe0f2fe); eng.keyLight.intensity = 2.1;
  eng.setGroup.add(makeSkyDome(THREE, makeCanvasTex, "#030914", "#082038", "#0c4a6e", 80, 121));
  addReflectiveFloor(eng, THREE, makeCanvasTex, "#051221", "#0e7490");
  addFloatingBokeh(eng, THREE, 0x22d3ee, 28, 4.2, 0.4, 3.6, -1.5, 131);

  const banner = new THREE.Mesh(makeBevelBox(2.18, 0.40, 0.06, 0.02), makeBadge(THREE, makeCanvasTex, "TECH & VACCINES: -30%", "#061627", "#34d399", "#22d3ee", 512, 96, 31));
  banner.position.set(0, 3.22, -2.15); eng.setGroup.add(banner);

  // Detailed CPU microchip with golden circuit traces & pins
  const chipTex = makeCanvasTex(256, 256, (g, w, h2) => {
    g.fillStyle = "#0b1220"; g.fillRect(0, 0, w, h2);
    g.strokeStyle = "#38bdf8"; g.lineWidth = 4; g.strokeRect(18, 18, w - 36, h2 - 36);
    g.strokeStyle = "#facc15"; g.lineWidth = 2;
    for (let i = 40; i < w - 36; i += 24) {
      g.beginPath(); g.moveTo(i, 36); g.lineTo(i, h2 - 36); g.stroke();
      g.beginPath(); g.moveTo(36, i); g.lineTo(w - 36, i); g.stroke();
    }
    g.fillStyle = "#0ea5e9"; g.fillRect(88, 88, 80, 80);
    g.fillStyle = "#fff"; g.font = "900 32px Inter, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("AI", w / 2, h2 / 2);
  });
  const chip = new THREE.Mesh(makeBevelBox(0.96, 0.96, 0.18, 0.04), new THREE.MeshStandardMaterial({ map: chipTex, metalness: 0.72, roughness: 0.25 }));
  chip.position.set(0, 1.72, -1.25); eng.setGroup.add(chip);

  // Server towers with blinking LED panel texture
  const rackTex = makeCanvasTex(128, 384, (g, w, h2) => {
    g.fillStyle = "#0f172a"; g.fillRect(0, 0, w, h2);
    for (let y = 16; y < h2 - 16; y += 28) {
      g.fillStyle = "#1e293b"; g.fillRect(10, y, w - 20, 18);
      g.fillStyle = (y % 56 === 0) ? "#34d399" : "#38bdf8"; g.fillRect(18, y + 6, 14, 6);
      g.fillStyle = "#f59e0b"; g.fillRect(38, y + 6, 8, 6);
    }
  });
  [-1.20, 1.20].forEach((tx) => {
    const tw = new THREE.Mesh(makeBevelBox(0.52, 2.02, 0.44, 0.03), new THREE.MeshStandardMaterial({ map: rackTex, metalness: 0.6, roughness: 0.3 }));
    tw.position.set(tx, 1.0, -1.68); eng.setGroup.add(tw);
  });

  const vials = [];
  for (let i = 0; i < 4; i++) {
    const vg = new THREE.Group();
    const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 20), new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.5, roughness: 0.12, transparent: true, opacity: 0.85 }));
    const lbl = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.114, 0.18, 20), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.09, 20), new THREE.MeshStandardMaterial({ color: 0xf43f5e, metalness: 0.5 }));
    cap.position.y = 0.25; vg.add(gl, lbl, cap); vg.scale.setScalar(0.78); eng.setGroup.add(vg);
    vials.push({ grp: vg, ang: (i / 4) * Math.PI * 2 });
  }
  eng.animObjs.push({ kind: "indiaTechHealth", chip, vials });
}

// 7. Sunrise Alpenglow Himalayas: Jagged Textured Peaks, Pine Valley & Turquoise River
export function buildIndiaHimalayaSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox, makeNoiseBumpTex } = h;
  eng.scene.fog = new THREE.FogExp2(0x3a4f7a, 0.014);
  eng.hemi.color.setHex(0xfde68a); eng.hemi.groundColor.setHex(0x1e3a5f); eng.hemi.intensity = 1.45;
  eng.keyLight.color.setHex(0xfdba74); eng.keyLight.intensity = 2.3;
  eng.setGroup.add(makeSkyDome(THREE, makeCanvasTex, "#1e3a8a", "#64748b", "#fdba74", 20, 141));
  addFloatingBokeh(eng, THREE, 0xffffff, 22, 4.6, 0.6, 3.3, -1.8, 151);

  const banner = new THREE.Mesh(makeBevelBox(2.15, 0.40, 0.06, 0.02), makeBadge(THREE, makeCanvasTex, "HIMALAYAS & RIVERS", "#0f172a", "#bae6fd", "#38bdf8", 512, 96, 34));
  banner.position.set(0, 3.25, -2.15); eng.setGroup.add(banner);

  // Warm sunrise alpenglow disc behind the Himalayas
  const glow = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.42 }));
  glow.position.set(0.65, 2.25, -5.2); eng.setGroup.add(glow);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), new THREE.MeshStandardMaterial({ color: 0x164e63, roughness: 0.72 }));
  ground.rotation.x = -Math.PI / 2; eng.setGroup.add(ground);

  const rockBump = makeNoiseBumpTex(256, 56, 2, 2, 211);
  // Distant misty blue-slate peaks for layered parallax depth
  [[-2.2, 2.5, -4.6], [2.1, 2.7, -4.8], [-0.95, 2.8, -5.0], [1.0, 2.6, -5.0]].forEach(([px, py, pz]) => {
    const dp = new THREE.Mesh(new THREE.ConeGeometry(1.45, py, 6), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 }));
    dp.position.set(px, py / 2, pz); dp.rotation.y = px * 0.7; eng.setGroup.add(dp);
  });
  const peaks = [[-1.35, 2.25, -2.6], [0.0, 2.75, -3.0], [1.38, 2.35, -2.5], [-0.68, 1.82, -2.0], [0.74, 1.92, -2.0]];
  peaks.forEach(([px, py, pz]) => {
    const pk = new THREE.Mesh(new THREE.ConeGeometry(1.02, py, 7), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, bumpMap: rockBump, bumpScale: 0.08 }));
    pk.position.set(px, py / 2, pz); pk.rotation.y = px; eng.setGroup.add(pk);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45, py * 0.46, 7), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
    cap.position.set(px, py * 0.78, pz); cap.rotation.y = px; eng.setGroup.add(cap);
  });

  // Foreground pine silhouettes framing valley
  [[-1.08, -0.6], [-0.78, -0.2], [0.82, -0.35], [1.14, -0.7]].forEach(([tx, tz]) => {
    const pine = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.62, 7), new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.9 }));
    pine.position.set(tx, 0.31, tz); eng.setGroup.add(pine);
  });

  const riverTex = makeCanvasTex(128, 256, (g, w, h2) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, "#0284c7"); gr.addColorStop(0.5, "#7dd3fc"); gr.addColorStop(1, "#0284c7");
    g.fillStyle = gr; g.fillRect(0, 0, w, h2);
    g.fillStyle = "rgba(255,255,255,0.45)";
    for (let y = 8; y < h2; y += 24) g.fillRect(28 + (y % 3) * 14, y, 22, 4);
  });
  const river = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 5.6), new THREE.MeshStandardMaterial({ map: riverTex, emissive: 0x0284c7, emissiveIntensity: 0.35, roughness: 0.14 }));
  river.rotation.x = -Math.PI / 2; river.position.set(0, 0.03, 0.3); eng.setGroup.add(river);
  eng.animObjs.push({ kind: "indiaHimalaya", river });
}

// 8. High-Detail Earth Globe w/ Continents, Cloud Layer, Atmosphere Halo & 5 Badges
export function buildIndiaGlobeImpactSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.fog = new THREE.FogExp2(0x040715, 0.01);
  eng.hemi.color.setHex(0xe0f2fe); eng.hemi.groundColor.setHex(0x0f172a); eng.hemi.intensity = 1.25;
  eng.keyLight.color.setHex(0xfffbeb); eng.keyLight.intensity = 2.4;
  eng.setGroup.add(makeSkyDome(THREE, makeCanvasTex, "#02050d", "#0b1433", "#1e1b4b", 260, 191));
  addFloatingBokeh(eng, THREE, 0xfde047, 22, 4.4, 0.5, 3.6, -1.6, 193);

  const banner = new THREE.Mesh(makeBevelBox(2.12, 0.40, 0.06, 0.02), makeBadge(THREE, makeCanvasTex, "ONE MISSING NATION", "#0a0f1f", "#fef08a", "#22c55e", 512, 96, 35));
  banner.position.set(0, 3.36, -2.15); eng.setGroup.add(banner);

  const globeTex = makeCanvasTex(512, 256, (g, w, h2) => {
    const og = g.createLinearGradient(0, 0, 0, h2);
    og.addColorStop(0, "#bae6fd"); og.addColorStop(0.14, "#0369a1"); og.addColorStop(0.5, "#075985"); og.addColorStop(0.86, "#0369a1"); og.addColorStop(1, "#e0f2fe");
    g.fillStyle = og; g.fillRect(0, 0, w, h2);
    g.fillStyle = "#16a34a";
    [[68, 78, 86, 54], [220, 74, 128, 72], [316, 124, 92, 54], [120, 162, 56, 66], [412, 168, 62, 40]].forEach(([x, y, rw, rh]) => {
      g.beginPath(); g.ellipse(x, y, rw * 0.5, rh * 0.5, 0.18, 0, Math.PI * 2); g.fill();
    });
    g.fillStyle = "rgba(255,255,255,0.42)";
    for (let i = 0; i < 24; i++) {
      g.beginPath(); g.ellipse((i * 59) % w, 25 + ((i * 37) % (h2 - 50)), 26, 7, 0.1, 0, Math.PI * 2); g.fill();
    }
  });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.82, 48, 36), new THREE.MeshStandardMaterial({ map: globeTex, roughness: 0.36, metalness: 0.12 }));
  globe.position.set(0, 1.56, -1.55); eng.setGroup.add(globe);
  // Glowing blue atmosphere shell
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(0.91, 32, 24), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.18, side: THREE.BackSide }));
  atmo.position.copy(globe.position); eng.setGroup.add(atmo);

  const ringS = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.028, 12, 72), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  ringS.position.copy(globe.position); ringS.rotation.x = 1.25; eng.setGroup.add(ringS);
  const ringG = new THREE.Mesh(new THREE.TorusGeometry(1.30, 0.024, 12, 72), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  ringG.position.copy(globe.position); ringG.rotation.y = 0.7; eng.setGroup.add(ringG);

  const labels = ["MATH", "SPICE", "SPACE", "CODE", "HEALTH"];
  const badges = labels.map((lbl, idx) => {
    const bm = new THREE.Mesh(makeBevelBox(0.72, 0.28, 0.05, 0.01), makeBadge(THREE, makeCanvasTex, lbl, "#0f172a", "#f8fafc", idx % 2 === 0 ? "#f97316" : "#22c55e", 192, 72, 34));
    eng.setGroup.add(bm);
    return { obj: bm, ang: (idx / labels.length) * Math.PI * 2 };
  });
  eng.animObjs.push({ kind: "indiaGlobeImpact", globe, ringS, ringG, badges });
}
