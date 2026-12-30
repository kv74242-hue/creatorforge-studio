// 12 High-Energy Physics-Driven Stickman Explainer Scenes for Alternate History ("What if USA didn't exist?")
// Features real gravity/ballistics, elastic bounces, damped harmonic springs, domino collision cascades,
// rocket thrust acceleration + exhaust rings, nuclear fission chain reaction, and balance-scale dynamics.

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

function makeLabelMat(THREE, makeCanvasTex, text, bg = "#0f172a", fg = "#facc15", border = "#38bdf8", w = 256, h2 = 96, fontSize = 36) {
  const tex = makeCanvasTex(w, h2, (g, cw, ch) => {
    g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
    g.strokeStyle = border; g.lineWidth = 6; g.strokeRect(4, 4, cw - 8, ch - 8);
    g.fillStyle = fg; g.font = `900 ${fontSize}px Impact, Arial Black, sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, cw / 2, ch / 2 + 2);
  });
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.1 });
}

function addStudioFloor(eng, THREE, colorHex = 0x1e293b, gridCol = "#334155", makeCanvasTex) {
  const tile = makeCanvasTex(256, 256, (g, w, h2) => {
    g.fillStyle = "#" + colorHex.toString(16).padStart(6, "0"); g.fillRect(0, 0, w, h2);
    g.strokeStyle = gridCol; g.lineWidth = 3;
    g.strokeRect(2, 2, w - 4, h2 - 4);
  }, 12, 12);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.MeshStandardMaterial({ map: tile, roughness: 0.42, metalness: 0.15 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; eng.setGroup.add(floor);
}

// 1. S01: USA Shatters into Ballistic 3D Fragments + Shockwave Ring
export function buildUsaShatterSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.background = new THREE.Color(0x0b1224);
  eng.scene.fog = new THREE.FogExp2(0x0b1224, 0.016);
  eng.hemi.color.setHex(0xfffbeb); eng.hemi.groundColor.setHex(0x1e3a8a); eng.hemi.intensity = 1.15;
  eng.keyLight.color.setHex(0xffffff); eng.keyLight.intensity = 1.9;
  addStudioFloor(eng, THREE, 0x0f172a, "#1e293b", makeCanvasTex);

  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.32, 0.42, 28), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.3 }));
  ped.position.set(0, 0.21, -1.15); ped.receiveShadow = true; ped.castShadow = true; eng.setGroup.add(ped);

  const sign = new THREE.Mesh(makeBevelBox(2.45, 0.72, 0.10, 0.03), makeLabelMat(THREE, makeCanvasTex, "USA: DELETED?", "#0f172a", "#f8fafc", "#ef4444", 384, 112, 46));
  sign.position.set(0, 2.95, -2.05); eng.setGroup.add(sign);

  // Shattering 3D USA slab built from 16 interlocking physics fragments!
  const cols = [0xef4444, 0xf8fafc, 0x2563eb];
  const frags = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const mat = new THREE.MeshStandardMaterial({ color: cols[(r + c) % 3], roughness: 0.32, metalness: 0.15, emissive: cols[(r + c) % 3], emissiveIntensity: 0.12 });
      const bx = (c - 1.5) * 0.42;
      const by = 1.05 + (r - 1.5) * 0.28 + 0.35;
      const bz = -1.15;
      const m = new THREE.Mesh(makeBevelBox(0.39, 0.25, 0.22, 0.025), mat);
      m.position.set(bx, by, bz); m.castShadow = true;
      eng.setGroup.add(m);
      const ang = Math.atan2(by - 1.4, bx);
      frags.push({
        obj: m, bx, by, bz,
        vx: Math.cos(ang) * (1.4 + ((r * 3 + c) % 4) * 0.55) + (c - 1.5) * 0.65,
        vy: 1.8 + r * 0.95 + ((c * 7) % 3) * 0.45,
        vz: ((r + c) % 2 === 0 ? 1 : -1) * (0.9 + (c % 3) * 0.4),
        rx: (c - 1.5) * 4.5, ry: (r - 1.5) * 5.2, rz: (r + c) * 2.1,
      });
    }
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.045, 10, 40), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 }));
  ring.position.set(0, 1.4, -1.05); eng.setGroup.add(ring);
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0 }));
  flash.position.set(0, 1.4, -1.05); eng.setGroup.add(flash);
  eng.animObjs.push({ kind: "physShatter", frags, ring, flash, hitP: 0.24 });
}

// 2. S02: 3 Colonial Empires Slam Spring-Bouncing Flags onto North America
export function buildUsaColoniesSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.fog = new THREE.FogExp2(0xbae6fd, 0.008);
  eng._addSkyDome("#0284c7", "#7dd3fc", "#fef3c7", false, true);
  eng.hemi.color.setHex(0xffffff); eng.hemi.groundColor.setHex(0x166534); eng.hemi.intensity = 1.2;
  eng.keyLight.color.setHex(0xfffbeb); eng.keyLight.intensity = 1.85;

  const grass = new THREE.Mesh(new THREE.PlaneGeometry(38, 38), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 }));
  grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; eng.setGroup.add(grass);
  const coast = new THREE.Mesh(new THREE.BoxGeometry(20, 0.14, 7), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.2 }));
  coast.position.set(0, 0.02, -4.5); eng.setGroup.add(coast);

  // Raised parchment relief map platform
  const mapDeck = new THREE.Mesh(makeBevelBox(3.9, 0.22, 2.2, 0.06), new THREE.MeshStandardMaterial({ color: 0xd6c3a5, roughness: 0.65 }));
  mapDeck.position.set(0, 0.10, -0.75); mapDeck.receiveShadow = true; eng.setGroup.add(mapDeck);

  const banner = new THREE.Mesh(makeBevelBox(2.45, 0.56, 0.08, 0.02), makeLabelMat(THREE, makeCanvasTex, "1750: DIVIDED CONTINENT", "#0f172a", "#fde047", "#f59e0b", 448, 96, 36));
  banner.position.set(0, 3.35, -2.0); eng.setGroup.add(banner);

  const flags = [];
  const specs = [
    { x: -0.82, col: 0xdc2626, txt: "BRITAIN", dropP: 0.18 },
    { x: 0.0, col: 0x2563eb, txt: "FRANCE", dropP: 0.34 },
    { x: 0.82, col: 0xeab308, txt: "SPAIN", dropP: 0.50 },
  ];
  for (const sp of specs) {
    const grp = new THREE.Group();
    grp.position.set(sp.x, 3.2, -1.05);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.95, 10), new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.7 }));
    pole.position.y = 0.98;
    const fMesh = new THREE.Mesh(makeBevelBox(0.68, 0.38, 0.04, 0.01), makeLabelMat(THREE, makeCanvasTex, sp.txt, "#" + sp.col.toString(16).padStart(6, "0"), "#ffffff", "#0f172a", 192, 96, 34));
    fMesh.position.set(0.0, 1.72, 0.04);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.03, 8, 28), new THREE.MeshBasicMaterial({ color: sp.col, transparent: true, opacity: 0 }));
    ring.rotation.x = Math.PI / 2; ring.position.set(sp.x, 0.24, -1.05);
    grp.add(pole, fMesh);
    eng.setGroup.add(grp, ring);
    flags.push({ grp, fMesh, ring, x: sp.x, dropP: sp.dropP });
  }
  eng.animObjs.push({ kind: "physFlagSlam", flags });
}

// 3. S03: Royal Monarchy Survives — Halted Pendulum Blade & Spring-Bouncing Crown
export function buildUsaMonarchySet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.background = new THREE.Color(0x2d0a1a);
  eng.scene.fog = new THREE.FogExp2(0x2d0a1a, 0.015);
  eng.hemi.color.setHex(0xfef3c7); eng.hemi.groundColor.setHex(0x450a0a); eng.hemi.intensity = 1.05;
  eng.keyLight.color.setHex(0xfffbeb); eng.keyLight.intensity = 1.85;
  addStudioFloor(eng, THREE, 0x3b0f21, "#581c34", makeCanvasTex);

  const carpet = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.9 }));
  carpet.position.set(0, 0.015, 0); carpet.receiveShadow = true; eng.setGroup.add(carpet);

  // Ornate golden velvet throne backdrop
  const throne = new THREE.Mesh(makeBevelBox(1.25, 2.05, 0.42, 0.06), new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.65 }));
  throne.position.set(0, 1.02, -0.82); eng.setGroup.add(throne);
  const goldTrim = new THREE.Mesh(makeBevelBox(1.42, 2.22, 0.28, 0.05), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.22 }));
  goldTrim.position.set(0, 1.11, -0.92); eng.setGroup.add(goldTrim);

  // Giant halted revolution pendulum/guillotine bar on right side
  const piv = new THREE.Group(); piv.position.set(1.12, 2.75, -0.95);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.65, 0.08), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8 }));
  arm.position.y = -0.82;
  const blade = new THREE.Mesh(makeBevelBox(0.56, 0.34, 0.08, 0.01), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.12 }));
  blade.position.y = -1.62;
  piv.add(arm, blade); eng.setGroup.add(piv);

  const lockBadge = new THREE.Mesh(makeBevelBox(1.9, 0.56, 0.08, 0.02), makeLabelMat(THREE, makeCanvasTex, "KINGS KEEP POWER", "#0f172a", "#facc15", "#f59e0b", 320, 88, 34));
  lockBadge.position.set(0, 3.32, -1.55); eng.setGroup.add(lockBadge);

  // Bouncing giant golden crown dropping cleanly onto the hero's head!
  const crown = new THREE.Group();
  const cBand = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.20, 8), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.18 }));
  crown.add(cBand);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 6), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.9 }));
    sp.position.set(Math.cos(a) * 0.21, 0.16, Math.sin(a) * 0.21); crown.add(sp);
  }
  crown.position.set(0, 3.1, 0.12); eng.setGroup.add(crown);
  eng.animObjs.push({ kind: "physMonarchy", crown, piv });
}

// 4. S04: WWII Europe — Stalled US Factory & Incoming Ballistic Artillery Impact!
export function buildUsaWw2Set(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.background = new THREE.Color(0x111827);
  eng.scene.fog = new THREE.FogExp2(0x1f2937, 0.022);
  eng.hemi.color.setHex(0x94a3b8); eng.hemi.groundColor.setHex(0x090d16); eng.hemi.intensity = 0.85;
  eng.keyLight.color.setHex(0xfed7aa); eng.keyLight.intensity = 1.4;
  addStudioFloor(eng, THREE, 0x1f2937, "#374151", makeCanvasTex);

  // Stalled US Industry signboard behind
  const facSign = new THREE.Mesh(makeBevelBox(2.5, 0.62, 0.10, 0.02), makeLabelMat(THREE, makeCanvasTex, "US INDUSTRY: OFFLINE", "#1e293b", "#ef4444", "#ef4444", 384, 96, 34));
  facSign.position.set(0, 2.75, -2.05); eng.setGroup.add(facSign);

  // Broken sandbag bunker barricade
  for (let i = 0; i < 4; i++) {
    const bag = new THREE.Mesh(makeBevelBox(0.54, 0.22, 0.34, 0.08), new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.92 }));
    bag.position.set(-0.75 + i * 0.5, 0.11 + (i % 2) * 0.16, -0.58); eng.setGroup.add(bag);
  }

  // Incoming parabolic artillery shells + blast shockwaves + flying sparks!
  const shells = [];
  for (let si = 0; si < 3; si++) {
    const sh = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.22, 6, 10), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.65 }));
    const blast = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 8, 28), new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0 }));
    blast.rotation.x = Math.PI / 2;
    const flash = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0 }));
    eng.setGroup.add(sh, blast, flash);
    shells.push({ sh, blast, flash, tx: -0.95 + si * 0.98, tz: -0.85 - (si % 2) * 0.45, hitP: 0.26 + si * 0.24 });
  }
  eng.animObjs.push({ kind: "physArtillery", shells });
}

// 5. S05: Nuclear Chain Reaction — Real Cascading Neutron Collision Spheres!
export function buildUsaNukeSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.background = new THREE.Color(0x050814);
  eng.scene.fog = new THREE.FogExp2(0x050814, 0.014);
  eng.hemi.color.setHex(0xbae6fd); eng.hemi.groundColor.setHex(0x0f172a); eng.hemi.intensity = 1.05;
  eng.keyLight.color.setHex(0xffffff); eng.keyLight.intensity = 1.65;
  addStudioFloor(eng, THREE, 0x0b1120, "#1e293b", makeCanvasTex);

  const label = new THREE.Mesh(makeBevelBox(2.45, 0.56, 0.08, 0.02), makeLabelMat(THREE, makeCanvasTex, "CHAIN REACTION", "#090d16", "#facc15", "#f97316", 352, 88, 38));
  label.position.set(0, 3.05, -2.0); eng.setGroup.add(label);

  // Cluster of glowing uranium core spheres splitting outward in 2 waves
  const nodes = [];
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.85 });
  const hotMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 1.4 });
  const trigger = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), hotMat);
  eng.setGroup.add(trigger);

  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const elev = ((i % 3) - 1) * 0.45;
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), i % 3 === 0 ? hotMat : coreMat);
    const bx = Math.cos(a) * 0.28, by = 1.88 + elev * 0.35, bz = -1.15 + Math.sin(a) * 0.22;
    m.position.set(bx, by, bz); eng.setGroup.add(m);
    nodes.push({ obj: m, bx, by, bz, vx: Math.cos(a) * (1.8 + (i % 3) * 0.65), vy: Math.sin(a * 2) * 1.4 + elev * 1.2, vz: Math.sin(a) * 1.1 });
  }
  const shock = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 12, 42), new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0 }));
  shock.position.set(0, 1.88, -1.15);
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.6, 18, 14), new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0 }));
  flash.position.set(0, 1.88, -1.15);
  eng.setGroup.add(shock, flash);
  eng.animObjs.push({ kind: "physFission", trigger, nodes, shock, flash, hitP: 0.25 });
}

// 6. S06: Cold War Soviet Dominance — Giant Cascading Red Domino Chain Reaction!
export function buildUsaSovietSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.background = new THREE.Color(0x1f0a0c);
  eng.scene.fog = new THREE.FogExp2(0x1f0a0c, 0.015);
  eng.hemi.color.setHex(0xfecaca); eng.hemi.groundColor.setHex(0x1c1917); eng.hemi.intensity = 1.05;
  eng.keyLight.color.setHex(0xfffbeb); eng.keyLight.intensity = 1.75;
  addStudioFloor(eng, THREE, 0x1c1917, "#450a0a", makeCanvasTex);

  const label = new THREE.Mesh(makeBevelBox(2.55, 0.56, 0.08, 0.02), makeLabelMat(THREE, makeCanvasTex, "DOMINO COLLAPSE", "#450a0a", "#facc15", "#ef4444", 360, 88, 36));
  label.position.set(0, 2.95, -2.05); eng.setGroup.add(label);

  // Rolling heavy red striker sphere slamming domino #1
  const striker = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 14), new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.45, metalness: 0.35, roughness: 0.25 }));
  striker.position.set(-2.3, 0.32, -1.05); striker.castShadow = true; eng.setGroup.add(striker);

  const dominos = [];
  const dColors = [0xef4444, 0xdc2626, 0xb91c1c, 0x3b82f6, 0x2563eb, 0x1d4ed8];
  for (let i = 0; i < 6; i++) {
    const piv = new THREE.Group();
    piv.position.set(-1.35 + i * 0.54, 0.0, -1.05);
    const blk = new THREE.Mesh(makeBevelBox(0.14, 1.38, 0.72, 0.025), new THREE.MeshStandardMaterial({ color: dColors[i], roughness: 0.35, metalness: 0.2 }));
    blk.position.y = 0.69; blk.castShadow = true;
    piv.add(blk); eng.setGroup.add(piv);
    dominos.push({ piv, hitP: 0.18 + i * 0.10 });
  }
  eng.animObjs.push({ kind: "physDominoes", striker, dominos, strikerDir: 1 });
}

// 7. S07: Space Race — US Rocket Stalls, Red Rocket Accelerates with Smoke Plume!
export function buildUsaSpaceRaceSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.fog = new THREE.FogExp2(0x090d1f, 0.010);
  eng._addSkyDome("#02040a", "#0f172a", "#1e3a8a", true, false);
  eng.hemi.color.setHex(0x93c5fd); eng.hemi.groundColor.setHex(0x0f172a); eng.hemi.intensity = 0.95;
  eng.keyLight.color.setHex(0xfef3c7); eng.keyLight.intensity = 1.6;
  addStudioFloor(eng, THREE, 0x1e293b, "#334155", makeCanvasTex);

  // Dead unlit US Rocket on right
  const deadGrp = new THREE.Group(); deadGrp.position.set(0.76, 0.0, -1.75);
  const dBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 1.60, 16), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 }));
  dBody.position.y = 0.82;
  const dCone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.50, 16), new THREE.MeshStandardMaterial({ color: 0x334155 }));
  dCone.position.y = 1.88;
  deadGrp.add(dBody, dCone); eng.setGroup.add(deadGrp);
  const offLbl = new THREE.Mesh(makeBevelBox(0.98, 0.34, 0.06, 0.01), makeLabelMat(THREE, makeCanvasTex, "NASA: OFF", "#1e293b", "#94a3b8", "#475569", 192, 64, 30));
  offLbl.position.set(0.76, 2.48, -1.75); eng.setGroup.add(offLbl);

  // Active launching red rocket on left!
  const rocketGrp = new THREE.Group(); rocketGrp.position.set(-0.76, 0.0, -1.65);
  const rBody = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.23, 1.68, 16), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 }));
  rBody.position.y = 0.86;
  const rBand = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.26, 16), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
  rBand.position.y = 1.26;
  const rCone = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.56, 16), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
  rCone.position.y = 1.98;
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.05, 14), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  flame.rotation.x = Math.PI; flame.position.y = -0.42;
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.65, 12), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  core.rotation.x = Math.PI; core.position.y = -0.22;
  rocketGrp.add(rBody, rBand, rCone, flame, core);
  eng.setGroup.add(rocketGrp);

  const smokeRings = [];
  for (let i = 0; i < 8; i++) {
    const sm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.65 }));
    sm.position.set(-0.76, 0.1, -1.65); eng.setGroup.add(sm);
    smokeRings.push({ obj: sm, phase: i * 0.125 });
  }
  eng.animObjs.push({ kind: "physRocket", rocketGrp, flame, core, smokeRings, goP: 0.18 });
}

// 8. S08: Tech Crash — Orbiting Satellites & Smartphone Drop Under Gravity!
export function buildUsaTechSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.background = new THREE.Color(0x060b1c);
  eng.scene.fog = new THREE.FogExp2(0x060b1c, 0.015);
  eng.hemi.color.setHex(0x93c5fd); eng.hemi.groundColor.setHex(0x0f172a); eng.hemi.intensity = 1.05;
  eng.keyLight.color.setHex(0xffffff); eng.keyLight.intensity = 1.7;
  addStudioFloor(eng, THREE, 0x0f172a, "#1e3a8a", makeCanvasTex);

  const label = new THREE.Mesh(makeBevelBox(2.55, 0.56, 0.08, 0.02), makeLabelMat(THREE, makeCanvasTex, "NO GPS / INTERNET", "#0f172a", "#38bdf8", "#ef4444", 384, 88, 34));
  label.position.set(0, 3.05, -2.0); eng.setGroup.add(label);

  // Falling satellites from orbit
  const sats = [];
  for (const [sx, sy] of [[-1.05, 2.55], [1.05, 2.45]]) {
    const sg = new THREE.Group();
    const core = new THREE.Mesh(makeBevelBox(0.28, 0.22, 0.22, 0.02), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85 }));
    const pan = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.03, 0.26), new THREE.MeshStandardMaterial({ color: 0x1e40af, metalness: 0.7 }));
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    led.position.y = 0.16; sg.add(core, pan, led); sg.position.set(sx, sy, -1.35);
    eng.setGroup.add(sg); sats.push({ obj: sg, sx, sy });
  }
  // Oversized glowing smartphone cracking & bouncing onto floor!
  const phone = new THREE.Mesh(makeBevelBox(0.58, 1.02, 0.08, 0.04), makeLabelMat(THREE, makeCanvasTex, "NO SIGNAL", "#111827", "#ef4444", "#475569", 160, 280, 24));
  phone.position.set(0.65, 2.35, -0.55); phone.castShadow = true; eng.setGroup.add(phone);
  eng.animObjs.push({ kind: "physTechDrop", sats, phone, dropP: 0.28 });
}

// 9. S09: Hollywood & Pop Culture — Film Reel & Vinyl Bounce, Spotlight Flickers Out
export function buildUsaCultureSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.background = new THREE.Color(0x160e24);
  eng.scene.fog = new THREE.FogExp2(0x160e24, 0.015);
  eng.hemi.color.setHex(0xfde68a); eng.hemi.groundColor.setHex(0x1e1b4b); eng.hemi.intensity = 1.05;
  eng.keyLight.color.setHex(0xffffff); eng.keyLight.intensity = 1.7;
  addStudioFloor(eng, THREE, 0x1e1b4b, "#312e81", makeCanvasTex);

  const label = new THREE.Mesh(makeBevelBox(2.55, 0.56, 0.08, 0.02), makeLabelMat(THREE, makeCanvasTex, "NO HOLLYWOOD", "#1e1b4b", "#f472b6", "#facc15", 340, 88, 36));
  label.position.set(0, 3.42, -2.0); eng.setGroup.add(label);

  // Giant bouncing cinema film reel & vinyl record
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.14, 24), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.78, roughness: 0.25 }));
  reel.rotation.x = Math.PI / 2; reel.position.set(-0.62, 2.25, -0.95); eng.setGroup.add(reel);
  const vinyl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 28), new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.22, metalness: 0.5 }));
  vinyl.rotation.x = Math.PI / 2; vinyl.position.set(0.62, 2.35, -0.95); eng.setGroup.add(vinyl);
  const vDot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 16), new THREE.MeshStandardMaterial({ color: 0xf43f5e }));
  vDot.rotation.x = Math.PI / 2; vinyl.add(vDot);
  eng.animObjs.push({ kind: "physBounceRoll", items: [{ obj: reel, bx: -0.62, by: 2.25, dx: -0.22, r: 0.40, startP: 0.14 }, { obj: vinyl, bx: 0.62, by: 2.35, dx: 0.22, r: 0.38, startP: 0.28 }] });
}

// 10. S10: US Dollar Collapse — Giant Damped Brass Balance Scale Tips Violently!
export function buildUsaDollarSet(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.background = new THREE.Color(0x0c1b18);
  eng.scene.fog = new THREE.FogExp2(0x0c1b18, 0.015);
  eng.hemi.color.setHex(0xfef3c7); eng.hemi.groundColor.setHex(0x064e3b); eng.hemi.intensity = 1.15;
  eng.keyLight.color.setHex(0xfffbeb); eng.keyLight.intensity = 1.85;
  addStudioFloor(eng, THREE, 0x0f2521, "#134e4a", makeCanvasTex);

  const brass = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.22 });
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 2.05, 14), brass);
  stand.position.set(0, 1.02, -1.25); eng.setGroup.add(stand);

  const beamGrp = new THREE.Group(); beamGrp.position.set(0, 2.02, -1.25);
  const beam = new THREE.Mesh(makeBevelBox(2.45, 0.10, 0.12, 0.02), brass);
  beamGrp.add(beam);

  const leftPan = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.08, 18), brass);
  leftPan.position.set(-1.05, -0.35, 0); beamGrp.add(leftPan);
  const dollarBox = new THREE.Mesh(makeBevelBox(0.56, 0.56, 0.42, 0.03), makeLabelMat(THREE, makeCanvasTex, "$", "#16a34a", "#fef08a", "#052e16", 128, 128, 78));
  dollarBox.position.set(-1.05, 0.02, 0); beamGrp.add(dollarBox);

  const rightPan = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.08, 18), brass);
  rightPan.position.set(1.05, -0.35, 0); beamGrp.add(rightPan);
  const goldBox = new THREE.Mesh(makeBevelBox(0.56, 0.56, 0.42, 0.03), makeLabelMat(THREE, makeCanvasTex, "€ / ¥", "#eab308", "#0f172a", "#78350f", 160, 128, 52));
  goldBox.position.set(1.05, 0.02, 0); beamGrp.add(goldBox);

  eng.setGroup.add(beamGrp);
  eng.animObjs.push({ kind: "physBalance", beamGrp, dollarBox, goldBox, dropP: 0.22 });
}

// 11. S11: World Transformed — Giant Spinning Globe + Flying Border Pins
export function buildUsaGlobeSet(eng, h) {
  const { THREE, makeCanvasTex } = h;
  eng.scene.fog = new THREE.FogExp2(0x030712, 0.008);
  eng._addSkyDome("#02040a", "#0f172a", "#1e3a8a", true, false);
  eng.hemi.color.setHex(0xdbeafe); eng.hemi.groundColor.setHex(0x0f172a); eng.hemi.intensity = 1.05;
  eng.keyLight.color.setHex(0xffffff); eng.keyLight.intensity = 1.75;

  const pTex = makeCanvasTex(512, 256, (g, w, h2) => {
    g.fillStyle = "#0369a1"; g.fillRect(0, 0, w, h2);
    g.fillStyle = "#16a34a";
    for (const [cx, cy, rx, ry] of [[100, 90, 52, 34], [250, 75, 68, 40], [390, 118, 60, 38], [180, 165, 40, 26]]) {
      g.beginPath(); g.ellipse(cx, cy, rx, ry, 0.25, 0, Math.PI * 2); g.fill();
    }
  });
  const globeGrp = new THREE.Group(); globeGrp.position.set(0, 2.08, -1.95);
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(1.12, 28, 22), new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.45 }));
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.03, 8, 48), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 }));
  ring1.rotation.x = 1.1;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.025, 8, 48), new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.55 }));
  ring2.rotation.y = 0.8; ring2.rotation.x = 0.4;
  globeGrp.add(sphere, ring1, ring2);
  const pins = [];
  for (let i = 0; i < 8; i++) {
    const pin = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xf97316 : 0x22d3ee }));
    eng.setGroup.add(pin); pins.push({ obj: pin, ang: (i / 8) * Math.PI * 2, elev: (i % 3 - 1) * 0.65 });
  }
  eng.setGroup.add(globeGrp);
  eng.animObjs.push({ kind: "physGlobe", globeGrp, sphere, ring1, ring2, pins });
}

// 12. S12: 1776 Payoff — Hero Flicks Single Golden 1776 Domino → Sweeping 9-Domino Wave!
export function buildUsaDomino1776Set(eng, h) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  eng.scene.background = new THREE.Color(0x0b1020);
  eng.scene.fog = new THREE.FogExp2(0x0b1020, 0.012);
  eng.hemi.color.setHex(0xfef3c7); eng.hemi.groundColor.setHex(0x1e293b); eng.hemi.intensity = 1.15;
  eng.keyLight.color.setHex(0xffffff); eng.keyLight.intensity = 1.95;
  addStudioFloor(eng, THREE, 0x111827, "#1e293b", makeCanvasTex);

  const heroDom = new THREE.Group(); heroDom.position.set(-1.55, 0, -1.05);
  const goldBlock = new THREE.Mesh(makeBevelBox(0.22, 1.56, 0.82, 0.03), makeLabelMat(THREE, makeCanvasTex, "1776", "#f59e0b", "#0f172a", "#fef08a", 160, 280, 56));
  goldBlock.position.y = 0.78; goldBlock.castShadow = true; heroDom.add(goldBlock);
  eng.setGroup.add(heroDom);

  const dominos = [{ piv: heroDom, hitP: 0.16 }];
  for (let i = 1; i < 8; i++) {
    const piv = new THREE.Group();
    piv.position.set(-1.55 + i * 0.48, 0, -1.05);
    const blk = new THREE.Mesh(makeBevelBox(0.14, 1.42, 0.74, 0.025), new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xf8fafc : 0x38bdf8, roughness: 0.3 }));
    blk.position.y = 0.71; blk.castShadow = true; piv.add(blk); eng.setGroup.add(piv);
    dominos.push({ piv, hitP: 0.16 + i * 0.085 });
  }
  const shock = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 8, 42), new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0 }));
  shock.rotation.x = Math.PI / 2; shock.position.set(-1.55, 0.08, -1.05); eng.setGroup.add(shock);
  eng.animObjs.push({ kind: "physDominoes", striker: null, dominos, shock });
}
