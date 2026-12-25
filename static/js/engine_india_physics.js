// 8 Full-Frame 3D Animated Motion-Graphics Scenes for "What if India didn't exist?"
// Built as crisp, zero-clutter Kurzgesagt / Johnny Harris-style 3D cinema scenes (no random photos, no overlaps in 9:16).

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

function makeBadge(THREE, makeCanvasTex, text, bg = "#090d1a", fg = "#f8fafc", border = "#f59e0b", w = 512, h2 = 104, fontSize = 38) {
  const tex = makeCanvasTex(w, h2, (g, cw, ch) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, cw, ch);
    g.strokeStyle = border;
    g.lineWidth = 7;
    g.strokeRect(4, 4, cw - 8, ch - 8);
    g.fillStyle = fg;
    g.font = `900 ${fontSize}px Inter, Segoe UI, Arial Black, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, cw / 2, ch / 2 + 2);
  });
  return new THREE.MeshBasicMaterial({ map: tex });
}

function addDarkStage(eng, THREE, makeCanvasTex, bgHex = 0x060b18, gridCol = "#16233d") {
  eng.scene.background = new THREE.Color(bgHex);
  eng.scene.fog = new THREE.FogExp2(bgHex, 0.02);
  eng.hemi.color.setHex(0xe2e8f0);
  eng.hemi.groundColor.setHex(0x0f172a);
  eng.hemi.intensity = 1.25;
  eng.keyLight.color.setHex(0xfffbeb);
  eng.keyLight.intensity = 2.0;
  const tile = makeCanvasTex(256, 256, (g, w, h2) => {
    g.fillStyle = "#" + bgHex.toString(16).padStart(6, "0");
    g.fillRect(0, 0, w, h2);
    g.strokeStyle = gridCol;
    g.lineWidth = 2;
    g.strokeRect(1, 1, w - 2, h2 - 2);
  }, 16, 16);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: tile, roughness: 0.55, metalness: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  eng.setGroup.add(floor);
}

// 1. Stylized 3D India Map Silhouette Dissolving / Shattering over Tactical Rings
export function buildIndiaMapVanishSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  addDarkStage(eng, THREE, makeCanvasTex, 0x070c1a, "#172542");

  const banner = new THREE.Mesh(makeBevelBox(2.08, 0.42, 0.07, 0.02), makeBadge(THREE, makeCanvasTex, "INDIA: 1.4B PEOPLE", "#0a0f1f", "#fde047", "#f97316", 512, 96, 36));
  banner.position.set(0, 3.12, -2.05);
  eng.setGroup.add(banner);

  // Recognizable stylized India outline polygon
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

  const mapTex = makeCanvasTex(256, 256, (g, w, h2) => {
    const gr = g.createLinearGradient(0, 0, 0, h2);
    gr.addColorStop(0.0, "#f97316");
    gr.addColorStop(0.45, "#f8fafc");
    gr.addColorStop(1.0, "#16a34a");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h2);
  });

  const indiaGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
  const indiaMat = new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.28, metalness: 0.25, emissive: 0x1e293b, emissiveIntensity: 0.25, transparent: true, opacity: 1.0 });
  const indiaMesh = new THREE.Mesh(indiaGeo, indiaMat);
  indiaMesh.position.set(0, 1.48, -1.25);
  indiaMesh.scale.setScalar(0.78);
  indiaMesh.castShadow = true;
  eng.setGroup.add(indiaMesh);

  // Subtle radar rings beneath map
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(
      new THREE.RingGeometry(0.9 + i * 0.45, 0.96 + i * 0.45, 48),
      new THREE.MeshBasicMaterial({ color: i === 0 ? 0xf97316 : (i === 1 ? 0x38bdf8 : 0x22c55e), transparent: true, opacity: 0.5, side: THREE.DoubleSide })
    );
    r.rotation.x = -Math.PI / 2;
    r.position.set(0, 0.04 + i * 0.01, -1.2);
    eng.setGroup.add(r);
    rings.push(r);
  }

  // Shards drifting outward as India vanishes
  const shards = [];
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const col = i % 3 === 0 ? 0xf97316 : (i % 3 === 1 ? 0xf8fafc : 0x22c55e);
    const sm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.10), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, transparent: true, opacity: 0 }));
    sm.position.set(Math.cos(ang) * 0.35, 1.9 + Math.sin(ang) * 0.45, -1.15);
    eng.setGroup.add(sm);
    shards.push({ obj: sm, vx: Math.cos(ang) * 1.45, vy: Math.sin(ang) * 1.25 + 0.35, vz: (i % 2 ? 0.5 : -0.4) });
  }
  eng.animObjs.push({ kind: "indiaMapVanish", indiaMesh, rings, shards });
}

// 2. Giant Golden Zero & Orbiting Decimal Digits (0–9)
export function buildIndiaZeroMathSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  addDarkStage(eng, THREE, makeCanvasTex, 0x090b19, "#1e1b4b");

  const banner = new THREE.Mesh(makeBevelBox(2.15, 0.42, 0.07, 0.02), makeBadge(THREE, makeCanvasTex, "ZERO & DECIMAL: LOST", "#0f172a", "#facc15", "#eab308", 512, 96, 34));
  banner.position.set(0, 3.05, -2.15);
  eng.setGroup.add(banner);

  const zeroRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.76, 0.18, 22, 56),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.42, metalness: 0.85, roughness: 0.18 })
  );
  zeroRing.position.set(0, 1.85, -1.25);
  eng.setGroup.add(zeroRing);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(1.12, 0.025, 12, 64),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 })
  );
  halo.position.set(0, 1.85, -1.25);
  eng.setGroup.add(halo);

  const digits = [];
  for (let i = 1; i <= 9; i++) {
    const tex = makeCanvasTex(96, 96, (g, w, h2) => {
      g.fillStyle = "#111827"; g.fillRect(0, 0, w, h2);
      g.strokeStyle = "#facc15"; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h2 - 6);
      g.fillStyle = "#fef08a"; g.font = "900 58px Inter, Arial Black, sans-serif";
      g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(i), w / 2, h2 / 2 + 2);
    });
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.08), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 1.0 }));
    eng.setGroup.add(d);
    digits.push({ obj: d, ang: ((i - 1) / 9) * Math.PI * 2, idx: i });
  }
  eng.animObjs.push({ kind: "indiaZeroMath", zeroRing, halo, digits });
}

// 3. Sculpted 3D White-Marble Taj Mahal Dissolving into Golden Particles
export function buildIndiaTajVanishSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  addDarkStage(eng, THREE, makeCanvasTex, 0x0a1020, "#1c243a");

  const banner = new THREE.Mesh(makeBevelBox(2.15, 0.42, 0.07, 0.02), makeBadge(THREE, makeCanvasTex, "TAJ MAHAL: NEVER BUILT", "#0f172a", "#fef08a", "#e2e8f0", 512, 96, 32));
  banner.position.set(0, 3.05, -2.05);
  eng.setGroup.add(banner);

  // Shimmering turquoise reflecting pool
  const pool = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 3.4), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.12, metalness: 0.72 }));
  pool.position.set(0, 0.02, -0.3);
  eng.setGroup.add(pool);

  const tajGrp = new THREE.Group();
  const marble = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 1.0 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.35, metalness: 0.6, transparent: true, opacity: 1.0 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.28, 1.35), marble);
  plinth.position.y = 0.14; tajGrp.add(plinth);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.92, 0.92), marble);
  body.position.y = 0.74; tajGrp.add(body);
  const arch = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.96), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }));
  arch.position.y = 0.58; tajGrp.add(arch);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 28, 20), marble);
  dome.scale.set(1.0, 1.16, 1.0); dome.position.y = 1.56; tajGrp.add(dome);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.38, 12), trim);
  spire.position.y = 2.24; tajGrp.add(spire);
  [[-1.02, 0.52], [1.02, 0.52], [-1.02, -0.52], [1.02, -0.52]].forEach(([mx, mz]) => {
    const min = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 1.65, 12), marble);
    min.position.set(mx, 1.02, mz); tajGrp.add(min);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), trim);
    cap.position.set(mx, 1.88, mz); tajGrp.add(cap);
  });
  tajGrp.position.set(0, 0, -1.65);
  eng.setGroup.add(tajGrp);

  const embers = [];
  for (let i = 0; i < 18; i++) {
    const em = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 }));
    em.position.set((Math.sin(i * 2.1) * 1.1), 0.3 + (i / 18) * 2.2, -1.5 + Math.cos(i * 1.7) * 0.4);
    eng.setGroup.add(em);
    embers.push({ obj: em, baseX: em.position.x, phase: i * 0.37 });
  }
  eng.animObjs.push({ kind: "indiaTajVanish", tajGrp, marble, trim, embers });
}

// 4. Rolling Ocean Waves & Bobbing Wooden Spice Trade Ships
export function buildIndiaSpiceShipsSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.background = new THREE.Color(0x0b1f3a);
  eng.scene.fog = new THREE.FogExp2(0x0b1f3a, 0.015);
  eng.hemi.color.setHex(0xbae6fd); eng.hemi.groundColor.setHex(0x0c4a6e); eng.hemi.intensity = 1.4;
  eng.keyLight.color.setHex(0xfef3c7); eng.keyLight.intensity = 2.0;

  const banner = new THREE.Mesh(makeBevelBox(2.15, 0.42, 0.07, 0.02), makeBadge(THREE, makeCanvasTex, "SPICE ROUTES: BROKEN", "#0c192c", "#fb923c", "#38bdf8", 512, 96, 33));
  banner.position.set(0, 3.05, -2.05);
  eng.setGroup.add(banner);

  const sea = new THREE.Mesh(new THREE.PlaneGeometry(36, 36, 20, 20), new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.25, metalness: 0.45 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = 0.0;
  eng.setGroup.add(sea);

  const ships = [];
  [-0.85, 0.85].forEach((sx, idx) => {
    const grp = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 0.42), new THREE.MeshStandardMaterial({ color: idx === 0 ? 0x92400e : 0x7c2d12, roughness: 0.65 }));
    hull.position.y = 0.22; grp.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.25, 8), new THREE.MeshStandardMaterial({ color: 0x451a03 }));
    mast.position.y = 0.88; grp.add(mast);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.78), new THREE.MeshStandardMaterial({ color: idx === 0 ? 0xfef3c7 : 0xfde68a, side: THREE.DoubleSide }));
    sail.position.set(0.06, 0.96, 0.04); grp.add(sail);
    grp.position.set(sx, 0.05, -1.15);
    eng.setGroup.add(grp);
    ships.push({ grp, sx, idx });
  });

  // Glowing dotted arc between both ships
  const arcDots = [];
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    dot.position.set(lerp(-0.85, 0.85, t), 1.55 + Math.sin(t * Math.PI) * 0.95, -1.15);
    eng.setGroup.add(dot);
    arcDots.push({ obj: dot, t });
  }
  eng.animObjs.push({ kind: "indiaSpiceShips", ships, arcDots });
}

// 5. ISRO LVM3 Rocket Launch Toward 3D Moon South Pole
export function buildIndiaIsroMoonSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  addDarkStage(eng, THREE, makeCanvasTex, 0x040611, "#111936");

  const banner = new THREE.Mesh(makeBevelBox(2.18, 0.42, 0.07, 0.02), makeBadge(THREE, makeCanvasTex, "CHANDRAYAAN-3: OFFLINE", "#090d1a", "#38bdf8", "#f97316", 512, 96, 31));
  banner.position.set(0, 3.12, -2.1);
  eng.setGroup.add(banner);

  // Cratered 3D Moon South Pole
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.72, 28, 24), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.9, metalness: 0.05 }));
  moon.position.set(0.68, 2.75, -1.75);
  eng.setGroup.add(moon);

  // ISRO LVM3 rocket
  const rGrp = new THREE.Group();
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.45, 18), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }));
  core.position.y = 0.82; rGrp.add(core);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 18), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.3 }));
  nose.position.y = 1.72; rGrp.add(nose);
  [-0.22, 0.22].forEach((bx) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.92, 12), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 }));
    b.position.set(bx, 0.56, 0); rGrp.add(b);
  });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 12), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  flame.rotation.x = Math.PI; flame.position.y = -0.22; rGrp.add(flame);
  rGrp.position.set(-0.68, 0.2, -1.4);
  eng.setGroup.add(rGrp);

  const puffs = [];
  for (let i = 0; i < 8; i++) {
    const sf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.75 }));
    sf.position.set(-0.68, 0.15, -1.4);
    eng.setGroup.add(sf);
    puffs.push({ obj: sf, phase: i / 8 });
  }
  eng.animObjs.push({ kind: "indiaIsroMoon", rGrp, flame, moon, puffs });
}

// 6. Silicon Microchip Core + Orbiting Vaccine Vials & Server Towers
export function buildIndiaTechHealthSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  addDarkStage(eng, THREE, makeCanvasTex, 0x050d18, "#0f2940");

  const banner = new THREE.Mesh(makeBevelBox(2.18, 0.42, 0.07, 0.02), makeBadge(THREE, makeCanvasTex, "TECH & VACCINES: -30%", "#071324", "#34d399", "#38bdf8", 512, 96, 32));
  banner.position.set(0, 3.05, -2.15);
  eng.setGroup.add(banner);

  // Glowing silicon chip centerpiece
  const chip = new THREE.Mesh(makeBevelBox(0.92, 0.92, 0.18, 0.04), new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0ea5e9, emissiveIntensity: 0.35, metalness: 0.8, roughness: 0.22 }));
  chip.position.set(0, 1.75, -1.25);
  eng.setGroup.add(chip);

  // Twin server towers flanking chip
  [-1.18, 1.18].forEach((tx) => {
    const tw = new THREE.Mesh(makeBevelBox(0.50, 1.95, 0.44, 0.03), new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x0369a1, emissiveIntensity: 0.18, metalness: 0.65, roughness: 0.3 }));
    tw.position.set(tx, 0.98, -1.65);
    eng.setGroup.add(tw);
  });

  // Orbiting glowing cyan vaccine vials
  const vials = [];
  for (let i = 0; i < 4; i++) {
    const vg = new THREE.Group();
    const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 16), new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.45, roughness: 0.15, transparent: true, opacity: 0.88 }));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.09, 16), new THREE.MeshStandardMaterial({ color: 0xf43f5e }));
    cap.position.y = 0.25;
    vg.add(gl, cap);
    eng.setGroup.add(vg);
    vials.push({ grp: vg, ang: (i / 4) * Math.PI * 2 });
  }
  eng.animObjs.push({ kind: "indiaTechHealth", chip, vials });
}

// 7. Layered Snow-Capped Himalayan Peaks & Animated Turquoise River
export function buildIndiaHimalayaSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.background = new THREE.Color(0x10203a);
  eng.scene.fog = new THREE.FogExp2(0x10203a, 0.015);
  eng.hemi.color.setHex(0xe0f2fe); eng.hemi.groundColor.setHex(0x1e3a5f); eng.hemi.intensity = 1.45;
  eng.keyLight.color.setHex(0xfffbeb); eng.keyLight.intensity = 1.9;

  const banner = new THREE.Mesh(makeBevelBox(2.15, 0.42, 0.07, 0.02), makeBadge(THREE, makeCanvasTex, "HIMALAYAS & RIVERS", "#0f172a", "#bae6fd", "#38bdf8", 512, 96, 35));
  banner.position.set(0, 3.08, -2.15);
  eng.setGroup.add(banner);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.MeshStandardMaterial({ color: 0x164e63, roughness: 0.7 }));
  ground.rotation.x = -Math.PI / 2; eng.setGroup.add(ground);

  const peaks = [[-1.3, 2.2, -2.5], [0.0, 2.85, -2.9], [1.35, 2.35, -2.4], [-0.65, 1.8, -1.95], [0.72, 1.9, -1.95]];
  peaks.forEach(([px, py, pz]) => {
    const pk = new THREE.Mesh(new THREE.ConeGeometry(0.95, py, 6), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75 }));
    pk.position.set(px, py / 2, pz); eng.setGroup.add(pk);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, py * 0.44, 6), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
    cap.position.set(px, py * 0.79, pz); eng.setGroup.add(cap);
  });

  const river = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 5.2), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35, roughness: 0.15 }));
  river.rotation.x = -Math.PI / 2; river.position.set(0, 0.03, 0.3);
  eng.setGroup.add(river);
  eng.animObjs.push({ kind: "indiaHimalaya", river });
}

// 8. Spinning 3D Earth Globe with Tricolor Halo & 5 Orbiting Impact Badges
export function buildIndiaGlobeImpactSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  addDarkStage(eng, THREE, makeCanvasTex, 0x040712, "#131c38");

  const banner = new THREE.Mesh(makeBevelBox(2.12, 0.42, 0.07, 0.02), makeBadge(THREE, makeCanvasTex, "ONE MISSING NATION", "#0a0f1f", "#fef08a", "#22c55e", 512, 96, 35));
  banner.position.set(0, 3.05, -2.15);
  eng.setGroup.add(banner);

  const globeTex = makeCanvasTex(512, 256, (g, w, h2) => {
    g.fillStyle = "#0369a1"; g.fillRect(0, 0, w, h2);
    g.fillStyle = "#16a34a";
    [[70, 80, 90, 60], [220, 70, 120, 72], [310, 120, 80, 50], [120, 160, 55, 65], [405, 165, 55, 42]].forEach(([x, y, rw, rh]) => {
      g.beginPath(); g.ellipse(x, y, rw * 0.5, rh * 0.5, 0.2, 0, Math.PI * 2); g.fill();
    });
  });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.95, 36, 28), new THREE.MeshStandardMaterial({ map: globeTex, roughness: 0.4, metalness: 0.12 }));
  globe.position.set(0, 1.85, -1.55);
  eng.setGroup.add(globe);

  const ringS = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.035, 12, 64), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  ringS.position.set(0, 1.85, -1.55); ringS.rotation.x = 1.25; eng.setGroup.add(ringS);
  const ringG = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.03, 12, 64), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  ringG.position.set(0, 1.85, -1.55); ringG.rotation.y = 0.7; eng.setGroup.add(ringG);

  const labels = ["MATH", "SPICE", "SPACE", "CODE", "HEALTH"];
  const badges = labels.map((lbl, idx) => {
    const bm = new THREE.Mesh(makeBevelBox(0.76, 0.30, 0.05, 0.01), makeBadge(THREE, makeCanvasTex, lbl, "#0f172a", "#f8fafc", idx % 2 === 0 ? "#f97316" : "#22c55e", 192, 72, 34));
    eng.setGroup.add(bm);
    return { obj: bm, ang: (idx / labels.length) * Math.PI * 2 };
  });
  eng.animObjs.push({ kind: "indiaGlobeImpact", globe, ringS, ringG, badges });
}
