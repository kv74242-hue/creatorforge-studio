// Modular @ricksclips3000-Style Physical & Optical Interactive Sets
// Provides topic-agnostic 3D visual storytelling sets (mirror optics, eyeball refraction,
// bakery heist physics, blind collision spring rigs, rain-silhouette/thermal reveals, and modern lounge).

export function buildMirrorVanishSet(eng, h, opts = {}) {
  const { THREE, makeCanvasTex, makeDynCanvasTex, makeBevelBox, makeNoiseBumpTex } = h;
  eng.scene.background = new THREE.Color(0xdbeafe);
  eng.scene.fog = new THREE.FogExp2(0xdbeafe, 0.012);
  eng.hemi.color.setHex(0xffffff); eng.hemi.groundColor.setHex(0x94a3b8); eng.hemi.intensity = 1.25;
  eng.keyLight.color.setHex(0xfffbeb); eng.keyLight.intensity = 1.85;

  const tileTex = makeCanvasTex(512, 512, (g, w, h2) => {
    g.fillStyle = "#f1f5f9"; g.fillRect(0, 0, w, h2);
    g.strokeStyle = "#cbd5e1"; g.lineWidth = 4;
    for (let y = 0; y <= h2; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h2); g.stroke(); }
  }, 5, 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.35 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; eng.setGroup.add(floor);

  const wallTex = makeCanvasTex(512, 512, (g, w, h2) => {
    g.fillStyle = "#e2e8f0"; g.fillRect(0, 0, w, h2);
    g.fillStyle = "#f8fafc";
    for (let r = 0; r < 16; r++) {
      const off = (r % 2) * 32;
      for (let c = -1; c < 9; c++) g.fillRect(c * 64 + off + 2, r * 32 + 2, 60, 28);
    }
  }, 4, 3);
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(18, 8.5), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.52 }));
  backWall.position.set(0, 4.2, -1.75); backWall.receiveShadow = true; eng.setGroup.add(backWall);

  // Warm teal tiled shower partition on left
  const showerGlass = new THREE.Mesh(makeBevelBox(0.08, 2.75, 1.55, 0.02), new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.36, roughness: 0.12 }));
  showerGlass.position.set(-1.68, 1.38, -0.82); eng.setGroup.add(showerGlass);
  const towelRack = new THREE.Mesh(makeBevelBox(0.50, 0.06, 0.08, 0.02), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 }));
  towelRack.position.set(-1.38, 1.32, -1.68); eng.setGroup.add(towelRack);
  const towel = new THREE.Mesh(makeBevelBox(0.38, 0.56, 0.06, 0.025), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.9 }));
  towel.position.set(-1.38, 1.02, -1.64); towel.castShadow = true; eng.setGroup.add(towel);

  // Vanity cabinet + marble counter + chrome faucet
  const oakTex = makeCanvasTex(256, 256, (g, w, h2) => {
    g.fillStyle = "#854d0e"; g.fillRect(0, 0, w, h2);
    g.strokeStyle = "#713f12"; g.lineWidth = 3;
    for (let y = 0; y < h2; y += 20) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
  const vanity = new THREE.Mesh(makeBevelBox(1.75, 0.86, 0.72, 0.03), new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.65 }));
  vanity.position.set(0.38, 0.43, -1.26); vanity.castShadow = true; vanity.receiveShadow = true; eng.setGroup.add(vanity);
  const counter = new THREE.Mesh(makeBevelBox(1.84, 0.07, 0.78, 0.02), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 }));
  counter.position.set(0.38, 0.89, -1.25); counter.castShadow = true; eng.setGroup.add(counter);

  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.08, 22), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18 }));
  basin.position.set(0.38, 0.92, -1.20); eng.setGroup.add(basin);
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.14 });
  const faucetStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.18, 12), chrome);
  faucetStem.position.set(0.38, 1.01, -1.42); eng.setGroup.add(faucetStem);
  const faucetNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 12), chrome);
  faucetNeck.rotation.x = Math.PI / 2 - 0.35; faucetNeck.position.set(0.38, 1.09, -1.35); eng.setGroup.add(faucetNeck);

  // Brass framed wall vanity mirror with animated live-vanish reflection canvas
  const mirrorFrame = new THREE.Mesh(makeBevelBox(1.48, 1.56, 0.08, 0.03), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.6 }));
  mirrorFrame.position.set(0.38, 1.88, -1.68); mirrorFrame.castShadow = true; eng.setGroup.add(mirrorFrame);

  const mDyn = makeDynCanvasTex(340, 380);
  const mirrorScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.44), new THREE.MeshBasicMaterial({ map: mDyn.tex }));
  mirrorScreen.position.set(0.38, 1.88, -1.63); eng.setGroup.add(mirrorScreen);

  eng.animObjs.push({
    kind: "dynCanvas", tex: mDyn.tex, ctx: mDyn.ctx, w: mDyn.w, h: mDyn.h, lastBucket: -1,
    getBucket: (_t, p) => Math.floor(p * 30),
    draw: (g, w, h2, t, p) => {
      const grad = g.createLinearGradient(0, 0, w, h2);
      grad.addColorStop(0, "#cfe8ff"); grad.addColorStop(0.55, "#e8f3ff"); grad.addColorStop(1, "#bdd9f7");
      g.fillStyle = grad; g.fillRect(0, 0, w, h2);
      // Mirror subway tile background reflection
      g.strokeStyle = "rgba(148,163,184,0.28)"; g.lineWidth = 2;
      for (let y = 0; y < h2; y += 38) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }

      // Fade character reflection out cleanly after finger snap (or start completely gone if opts.alreadyGone!)
      const fade = opts.alreadyGone ? 0.0 : (p < 0.22 ? 1.0 : Math.max(0.0, 1.0 - (p - 0.22) / 0.24));
      if (fade > 0.02) {
        g.save();
        g.globalAlpha = fade;
        const cx = w * 0.44, cy = h2 * 0.54;
        // Reflection blue hoodie torso
        g.fillStyle = "#2563eb";
        g.beginPath(); g.ellipse(cx, cy + 78, 52, 72, 0, Math.PI, 0, true); g.lineTo(cx + 48, h2); g.lineTo(cx - 48, h2); g.closePath(); g.fill();
        g.strokeStyle = "#0f172a"; g.lineWidth = 4; g.stroke();
        // Reflection raised snapping arm
        g.strokeStyle = "#111827"; g.lineWidth = 10; g.lineCap = "round";
        g.beginPath(); g.moveTo(cx + 40, cy + 28); g.lineTo(cx + 76, cy - 12); g.stroke();
        // Reflection head & surprised expression
        g.fillStyle = "#fefcf8"; g.beginPath(); g.arc(cx, cy - 46, 56, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "#111827"; g.lineWidth = 4; g.stroke();
        g.fillStyle = "#3f2212"; g.beginPath(); g.arc(cx, cy - 58, 54, Math.PI * 1.05, Math.PI * 1.95); g.fill();
        g.fillStyle = "#111827";
        g.beginPath(); g.arc(cx - 18, cy - 42, 6, 0, Math.PI * 2); g.arc(cx + 18, cy - 42, 6, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(cx, cy - 18, p > 0.26 ? 9 : 6, 0, Math.PI * 2); g.fill();
        g.restore();
      }
      // Snap shimmer ring inside mirror
      if (p >= 0.22 && p <= 0.72) {
        const rp = (p - 0.22) / 0.50;
        g.save();
        g.strokeStyle = `rgba(56,189,248,${(1 - rp) * 0.9})`;
        g.lineWidth = 5;
        g.beginPath(); g.arc(w * 0.52, h2 * 0.44, 24 + rp * 135, 0, Math.PI * 2); g.stroke();
        g.restore();
      }
      // Subtle specular glass glint across mirror
      g.fillStyle = "rgba(255,255,255,0.22)";
      g.beginPath(); g.moveTo(20, 0); g.lineTo(76, 0); g.lineTo(w, h2 - 80); g.lineTo(w, h2 - 24); g.closePath(); g.fill();
      g.strokeStyle = "#334155"; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h2 - 4);
    },
  });

  // 3D Expanding vanish ripple ring around mirror/hero boundary
  const cloakRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.022, 10, 36),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 })
  );
  cloakRing.position.set(0.38, 1.56, -0.45);
  eng.setGroup.add(cloakRing);
  eng.animObjs.push({ kind: "vanishRipple", obj: cloakRing, startP: 0.25 });

  // Vanity mirror bar light above
  const bar = new THREE.Mesh(makeBevelBox(1.15, 0.07, 0.09, 0.02), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfef08a, emissiveIntensity: 1.5 }));
  bar.position.set(0.38, 2.74, -1.62); eng.setGroup.add(bar);
  const mirrorPt = new THREE.PointLight(0xfffbeb, 1.35, 5.5, 1.4);
  mirrorPt.position.set(0.38, 2.55, -0.95); eng.setGroup.add(mirrorPt);
}


export function buildEyeOpticsPhysicsSet(eng, h, opts = {}) {
  const { THREE, makeCanvasTex, makeDynCanvasTex, makeBevelBox } = h;
  const isTransparent = Boolean(opts.isTransparent);

  eng.scene.background = new THREE.Color(0x060e1f);
  eng.scene.fog = new THREE.FogExp2(0x060e1f, 0.010);
  eng.hemi.color.setHex(0xdbeafe); eng.hemi.groundColor.setHex(0x0f172a); eng.hemi.intensity = 1.1;
  eng.keyLight.color.setHex(0xffffff); eng.keyLight.intensity = 1.65;

  // Optical lab grid floor for technical depth
  const gridTex = makeCanvasTex(512, 512, (g, w, h2) => {
    g.fillStyle = "#08142b"; g.fillRect(0, 0, w, h2);
    g.strokeStyle = "rgba(56,189,248,0.22)"; g.lineWidth = 2;
    for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h2); g.stroke(); }
    for (let y = 0; y <= h2; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }, 6, 6);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.55 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.1; eng.setGroup.add(floor);

  // Subtle dark slate backplane panel
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), new THREE.MeshBasicMaterial({ color: 0x071022 }));
  panel.position.set(0, 2.4, -2.1); eng.setGroup.add(panel);

  // Clear top educational HUD bar sized cleanly for 9:16 vertical framing
  const hud = makeDynCanvasTex(560, 120);
  const hudPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 0.40), new THREE.MeshBasicMaterial({ map: hud.tex, transparent: true }));
  hudPlane.position.set(0, 2.38, -0.55); eng.setGroup.add(hudPlane);
  eng.animObjs.push({
    kind: "dynCanvas", tex: hud.tex, ctx: hud.ctx, w: hud.w, h: hud.h, lastBucket: -1,
    getBucket: (_t, p) => Math.floor(p * 12),
    draw: (g, w, h2, _t, p) => {
      g.clearRect(0, 0, w, h2);
      g.fillStyle = isTransparent ? "rgba(127,29,29,0.92)" : "rgba(6,78,59,0.92)";
      g.beginPath(); g.roundRect(6, 6, w - 12, h2 - 12, 18); g.fill();
      g.strokeStyle = isTransparent ? "#f87171" : "#34d399"; g.lineWidth = 4; g.stroke();
      g.fillStyle = "#ffffff"; g.font = "900 26px Impact"; g.textAlign = "center"; g.textBaseline = "middle";
      if (isTransparent) {
        g.fillText("TRANSPARENT RETINA: 0% LIGHT CAUGHT", w / 2, 38);
        g.fillStyle = "#fca5a5"; g.font = "800 22px Consolas";
        g.fillText("PHOTONS PASS THROUGH  ->  PITCH BLACK BLIND", w / 2, 74);
      } else {
        const pct = Math.min(100, Math.round(45 + p * 55));
        g.fillText(`SOLID EYEBALL: LENS FOCUSES LIGHT (${pct}%)`, w / 2, 38);
        g.fillStyle = "#6ee7b7"; g.font = "800 22px Consolas";
        g.fillText("RETINA ABSORBS PHOTONS  ->  SIGNAL TO BRAIN", w / 2, 74);
      }
    },
  });

  // Giant 3D Cutaway Head + Eyeball Optics Assembly framed inside 9:16 portrait safe zone
  const eyeCenter = new THREE.Vector3(-0.26, 1.38, -0.35);

  // Subtle head profile silhouette behind/around eyeball for instant anatomy context
  const headMat = new THREE.MeshStandardMaterial({
    color: isTransparent ? 0x38bdf8 : 0xf1f5f9,
    transparent: true, opacity: isTransparent ? 0.14 : 0.24,
    roughness: 0.35, depthWrite: false,
  });
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.78, 32, 24), headMat);
  headMesh.position.set(0.08, 1.36, -0.40); eng.setGroup.add(headMesh);
  const headRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.79, 0.016, 8, 48),
    new THREE.MeshBasicMaterial({ color: isTransparent ? 0x38bdf8 : 0x94a3b8, transparent: true, opacity: isTransparent ? 0.55 : 0.40 })
  );
  headRing.position.copy(headMesh.position); eng.setGroup.add(headRing);

  // Outer Sclera Half-Cutaway Cup (hollow interior visible!)
  const scleraMat = new THREE.MeshStandardMaterial({
    color: isTransparent ? 0x7dd3fc : 0xf8fafc,
    transparent: true, opacity: isTransparent ? 0.24 : 0.92,
    roughness: 0.22, side: THREE.DoubleSide,
  });
  const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.46, 30, 22, Math.PI * 0.5, Math.PI, 0, Math.PI), scleraMat);
  sclera.rotation.y = Math.PI * 0.5;
  sclera.position.copy(eyeCenter); eng.setGroup.add(sclera);

  // Curved Red Retina Bowl inside back wall (glows warm orange when photons strike!)
  const retinaMat = new THREE.MeshStandardMaterial({
    color: isTransparent ? 0x7dd3fc : 0xdc2626,
    emissive: isTransparent ? 0x0284c7 : 0x991b1b,
    emissiveIntensity: isTransparent ? 0.2 : 0.45,
    transparent: true, opacity: isTransparent ? 0.20 : 0.95,
    roughness: 0.3, side: THREE.DoubleSide,
  });
  const retina = new THREE.Mesh(new THREE.SphereGeometry(0.40, 26, 20, Math.PI * 0.65, Math.PI * 0.70, Math.PI * 0.15, Math.PI * 0.70), retinaMat);
  retina.rotation.y = Math.PI * 0.5;
  retina.position.copy(eyeCenter); eng.setGroup.add(retina);

  // Translucent Cornea / Crystalline Lens on Left Front (-X facing incoming light)
  const lensMat = new THREE.MeshStandardMaterial({
    color: isTransparent ? 0xa5f3fc : 0x38bdf8,
    emissive: isTransparent ? 0x0369a1 : 0x0284c7,
    emissiveIntensity: isTransparent ? 0.12 : 0.35,
    transparent: true, opacity: isTransparent ? 0.20 : 0.72,
    roughness: 0.08,
  });
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.20, 20, 18), lensMat);
  lens.scale.set(0.42, 1.0, 1.0);
  lens.position.set(eyeCenter.x - 0.35, eyeCenter.y, eyeCenter.z);
  eng.setGroup.add(lens);

  // Focal Hotspot Sphere at back of Retina (flashes ONLY in Solid mode)
  const focalDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 16, 14),
    new THREE.MeshBasicMaterial({ color: isTransparent ? 0xef4444 : 0xfacc15, transparent: true, opacity: isTransparent ? 0.0 : 0.95 })
  );
  focalDot.position.set(eyeCenter.x + 0.38, eyeCenter.y, eyeCenter.z);
  eng.setGroup.add(focalDot);

  // Optic Nerve Tube running from Retina back -> Brain Node at right (+X)
  const nerveCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(eyeCenter.x + 0.40, eyeCenter.y, eyeCenter.z),
    new THREE.Vector3(eyeCenter.x + 0.68, eyeCenter.y - 0.09, eyeCenter.z),
    new THREE.Vector3(eyeCenter.x + 0.92, eyeCenter.y + 0.05, eyeCenter.z)
  );
  const nerveMat = new THREE.MeshStandardMaterial({
    color: isTransparent ? 0x334155 : 0xfbbf24,
    emissive: isTransparent ? 0x0f172a : 0xf59e0b,
    emissiveIntensity: isTransparent ? 0.05 : 0.65,
    roughness: 0.35,
  });
  const nerve = new THREE.Mesh(new THREE.TubeGeometry(nerveCurve, 18, 0.046, 12, false), nerveMat);
  eng.setGroup.add(nerve);

  // Stylised Brain Hub at right end of optic nerve
  const brainMat = new THREE.MeshStandardMaterial({
    color: isTransparent ? 0x334155 : 0xf472b6,
    emissive: isTransparent ? 0x0f172a : 0xec4899,
    emissiveIntensity: isTransparent ? 0.04 : 0.55,
    roughness: 0.55,
  });
  const brain = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 16), brainMat);
  brain.scale.set(1.18, 0.92, 0.95);
  brain.position.set(eyeCenter.x + 1.00, eyeCenter.y + 0.05, eyeCenter.z);
  eng.setGroup.add(brain);

  // Animated Photon Bullets + Beam Guide Lines
  const rayOffsets = [-0.16, -0.08, 0.0, 0.08, 0.16];
  const photonObjs = [];
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: isTransparent ? 0.38 : 0.48 });
  const pMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const coneGeo = new THREE.ConeGeometry(0.032, 0.095, 10);
  coneGeo.rotateZ(-Math.PI / 2);

  for (let ri = 0; ri < rayOffsets.length; ri++) {
    const dy = rayOffsets[ri];
    const startX = -1.04;
    const lensX = eyeCenter.x - 0.35;
    const hitX = eyeCenter.x + 0.38;
    const endX = 1.04;

    if (isTransparent) {
      // Straight pass-through guide beam right across sclera + skull + out the back!
      const len = endX - startX;
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, len, 8), beamMat);
      line.rotation.z = Math.PI / 2;
      line.position.set((startX + endX) / 2, eyeCenter.y + dy, eyeCenter.z + 0.02);
      eng.setGroup.add(line);
    } else {
      // Pre-lens parallel beam
      const preLen = lensX - startX;
      const pre = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, preLen, 8), beamMat);
      pre.rotation.z = Math.PI / 2;
      pre.position.set((startX + lensX) / 2, eyeCenter.y + dy, eyeCenter.z + 0.02);
      eng.setGroup.add(pre);
      // Post-lens refracted beam converging sharply to (hitX, eyeCenter.y)
      const pA = new THREE.Vector3(lensX, eyeCenter.y + dy, eyeCenter.z + 0.02);
      const pB = new THREE.Vector3(hitX, eyeCenter.y, eyeCenter.z + 0.02);
      const dist = pA.distanceTo(pB);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, dist, 8), beamMat);
      post.position.copy(pA).add(pB).multiplyScalar(0.5);
      post.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pB.clone().sub(pA).normalize());
      eng.setGroup.add(post);
    }

    for (let pi = 0; pi < 2; pi++) {
      const dart = new THREE.Mesh(coneGeo, pMat);
      eng.setGroup.add(dart);
      photonObjs.push({ dart, dy, phase: ri * 0.12 + pi * 0.50, startX, lensX, hitX, endX });
    }
  }

  // Neural Green Signal Bullets along Optic Nerve (Solid mode) vs Dead Signal
  const neuralPulses = [];
  if (!isTransparent) {
    const nMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    for (let ni = 0; ni < 3; ni++) {
      const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), nMat);
      eng.setGroup.add(pulse);
      neuralPulses.push({ obj: pulse, phase: ni / 3 });
    }
  }

  eng.animObjs.push({
    kind: "eyeOpticsAnim",
    isTransparent,
    eyeCenter,
    focalDot,
    brainMat,
    photons: photonObjs,
    neuralPulses,
    nerveCurve,
  });
}


export function buildBakeryShopSet(eng, h, opts = {}) {
  const { THREE, makeCanvasTex, makeBevelBox, makeNoiseBumpTex } = h;
  eng.scene.background = new THREE.Color(0xfef3c7);
  eng.scene.fog = new THREE.FogExp2(0xfef3c7, 0.012);
  eng.hemi.color.setHex(0xffffff); eng.hemi.groundColor.setHex(0xd97706); eng.hemi.intensity = 1.25;
  eng.keyLight.color.setHex(0xfffbeb); eng.keyLight.intensity = 1.9;

  // Checkerboard mint/cream cafe floor
  const tileTex = makeCanvasTex(512, 512, (g, w, h2) => {
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      g.fillStyle = (r + c) % 2 === 0 ? "#fefce8" : "#d1fae5";
      g.fillRect(c * 64, r * 64, 64, 64);
    }
  }, 4, 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.42 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; eng.setGroup.add(floor);

  // Pastel bakery back wall + striped interior awning
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.72 }));
  backWall.position.set(0, 4.4, -2.1); backWall.receiveShadow = true; eng.setGroup.add(backWall);
  const wainscot = new THREE.Mesh(new THREE.BoxGeometry(16, 1.35, 0.1), new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.6 }));
  wainscot.position.set(0, 0.67, -2.05); eng.setGroup.add(wainscot);

  const menuTex = makeCanvasTex(420, 140, (g, w, h2) => {
    g.fillStyle = "#064e3b"; g.fillRect(0, 0, w, h2);
    g.strokeStyle = "#fde68a"; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h2 - 16);
    g.fillStyle = "#f472b6"; g.font = "900 38px Impact"; g.textAlign = "center"; g.fillText("SUGAR RUSH BAKERY", w / 2, 56);
    g.fillStyle = "#fef3c7"; g.font = "700 24px Arial"; g.fillText("FRESH GLAZED DONUTS  $2.50", w / 2, 102);
  });
  const menuBoard = new THREE.Mesh(makeBevelBox(2.2, 0.74, 0.08, 0.02), new THREE.MeshStandardMaterial({ map: menuTex, roughness: 0.45 }));
  menuBoard.position.set(0, 2.38, -2.0); eng.setGroup.add(menuBoard);

  // Striped pink/white awning
  const awnTex = makeCanvasTex(512, 128, (g, w, h2) => {
    for (let x = 0; x < w; x += 64) {
      g.fillStyle = (x / 64) % 2 === 0 ? "#f43f5e" : "#fff1f2";
      g.fillRect(x, 0, 64, h2);
    }
  });
  const awning = new THREE.Mesh(makeBevelBox(4.8, 0.16, 0.78, 0.04), new THREE.MeshStandardMaterial({ map: awnTex, roughness: 0.55 }));
  awning.position.set(0, 2.95, -1.70); awning.rotation.x = 0.28; eng.setGroup.add(awning);

  // Bakery counter & glass pastry display case
  const counter = new THREE.Mesh(makeBevelBox(3.15, 0.96, 0.88, 0.03), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }));
  counter.position.set(0.08, 0.48, -0.78); counter.castShadow = true; counter.receiveShadow = true; eng.setGroup.add(counter);
  const topMarble = new THREE.Mesh(makeBevelBox(3.26, 0.08, 0.96, 0.02), new THREE.MeshStandardMaterial({ color: 0xfce7f3, roughness: 0.2 }));
  topMarble.position.set(0.08, 0.99, -0.78); topMarble.castShadow = true; eng.setGroup.add(topMarble);

  const glassCase = new THREE.Mesh(makeBevelBox(1.45, 0.62, 0.68, 0.02), new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.35, roughness: 0.1 }));
  glassCase.position.set(0.55, 1.32, -0.74); eng.setGroup.add(glassCase);
  const donutCols = [0xf472b6, 0x38bdf8, 0xfacc15, 0xa855f7, 0xfb7185, 0x34d399];
  for (let i = 0; i < 6; i++) {
    const col = donutCols[i];
    const row = Math.floor(i / 3), colI = i % 3;
    const dg = new THREE.Group();
    const dough = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.038, 10, 18), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65 }));
    dough.rotation.x = Math.PI / 2; dg.add(dough);
    const ice = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.032, 10, 18), new THREE.MeshStandardMaterial({ color: col, roughness: 0.3 }));
    ice.rotation.x = Math.PI / 2; ice.position.y = 0.015; dg.add(ice);
    dg.position.set(0.18 + colI * 0.36, 1.09 + row * 0.25, -0.74 + row * 0.08);
    eng.setGroup.add(dg);
  }

  // Counter marble donut tray with 2 resting donuts + empty stolen spot with shimmering lift sparkles!
  const tray = new THREE.Mesh(makeBevelBox(0.86, 0.04, 0.52, 0.015), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.65, roughness: 0.3 }));
  tray.position.set(-0.56, 1.05, -0.62); tray.castShadow = true; eng.setGroup.add(tray);
  for (const [dx, dcol] of [[-0.78, 0x38bdf8], [-0.36, 0xfacc15]]) {
    const td = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.038, 10, 18), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 }));
    td.rotation.x = Math.PI / 2; td.position.set(dx, 1.09, -0.62); eng.setGroup.add(td);
    const ti = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.032, 10, 18), new THREE.MeshStandardMaterial({ color: dcol, roughness: 0.3 }));
    ti.rotation.x = Math.PI / 2; ti.position.set(dx, 1.105, -0.62); eng.setGroup.add(ti);
  }
  const stealSpark = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.012, 8, 28), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 }));
  stealSpark.rotation.x = Math.PI / 2; stealSpark.position.set(-0.56, 1.24, -0.45);
  eng.setGroup.add(stealSpark);
  eng.animObjs.push({ kind: "pastryFloat", obj: stealSpark, baseY: 1.24 });
}


export function buildBlindCollisionSet(eng, h, opts = {}) {
  const { THREE, makeCanvasTex, makeDynCanvasTex, makeBevelBox, makeNoiseBumpTex } = h;
  eng.scene.background = new THREE.Color(0x040711);
  eng.scene.fog = new THREE.FogExp2(0x040711, 0.036);
  eng.hemi.color.setHex(0x64748b); eng.hemi.groundColor.setHex(0x020617); eng.hemi.intensity = 0.42;
  eng.keyLight.color.setHex(0x93c5fd); eng.keyLight.intensity = 0.58;

  const bump = makeNoiseBumpTex(128, 22, 4, 4, 88);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: 0x0f172a, bumpMap: bump, bumpScale: 0.012, roughness: 0.72 }));
  road.rotation.x = -Math.PI / 2; road.position.y = -0.06; road.receiveShadow = true; eng.setGroup.add(road);

  const swTex = makeCanvasTex(512, 256, (g, w, h2) => {
    g.fillStyle = "#334155"; g.fillRect(0, 0, w, h2);
    g.strokeStyle = "#1e293b"; g.lineWidth = 4;
    for (let x = 0; x <= w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h2); g.stroke(); }
  }, 5, 2);
  const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(16, 0.08, 3.4), new THREE.MeshStandardMaterial({ map: swTex, roughness: 0.78 }));
  sidewalk.position.set(0, -0.02, -0.2); sidewalk.receiveShadow = true; eng.setGroup.add(sidewalk);

  // Subtle dark silhouettes of closed shops behind
  for (const [bx, bw, bh] of [[-2.4, 1.8, 4.4], [-0.2, 2.1, 5.1], [2.0, 1.8, 4.2]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 1.4), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 }));
    b.position.set(bx, bh / 2, -2.4); eng.setGroup.add(b);
  }

  // Overhead status HUD in upper frame: "RETINA LIGHT: 0% -> COMPLETELY BLIND"
  const blindHud = makeDynCanvasTex(512, 104);
  const bHudPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.38), new THREE.MeshBasicMaterial({ map: blindHud.tex, transparent: true }));
  bHudPlane.position.set(0, 2.42, -0.55); eng.setGroup.add(bHudPlane);
  eng.animObjs.push({
    kind: "dynCanvas", tex: blindHud.tex, ctx: blindHud.ctx, w: blindHud.w, h: blindHud.h, lastBucket: -1,
    getBucket: (_t, p) => (p >= 0.42 ? 2 : 1),
    draw: (g, w, h2, _t, p) => {
      g.clearRect(0, 0, w, h2);
      const hit = p >= 0.42;
      g.fillStyle = hit ? "rgba(185,28,28,0.92)" : "rgba(15,23,42,0.90)";
      g.beginPath(); g.roundRect(6, 6, w - 12, h2 - 12, 16); g.fill();
      g.strokeStyle = hit ? "#facc15" : "#475569"; g.lineWidth = 4; g.stroke();
      g.fillStyle = "#ffffff"; g.font = "900 30px Impact"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(hit ? "SMACK!! BLIND IMPACT!" : "OPTICAL VISION: 0% (PITCH BLACK)", w / 2, h2 / 2);
    },
  });

  // Sturdy Metal Street Pole + Caution Bollard Spring Rig at x = +0.26, z = 0.08!
  const polePivot = new THREE.Group();
  polePivot.position.set(0.28, 0.02, 0.10);
  eng.setGroup.add(polePivot);

  const hazardTex = makeCanvasTex(128, 256, (g, w, h2) => {
    g.fillStyle = "#facc15"; g.fillRect(0, 0, w, h2);
    g.fillStyle = "#0f172a";
    for (let y = -64; y < h2 + 64; y += 44) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 36); g.lineTo(w, y + 54); g.lineTo(0, y + 18); g.closePath(); g.fill();
    }
  });
  const baseCol = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.92, 16), new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.4 }));
  baseCol.position.y = 0.46; baseCol.castShadow = true; polePivot.add(baseCol);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.78, roughness: 0.3 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.35, 14), steelMat);
  shaft.position.y = 1.65; shaft.castShadow = true; polePivot.add(shaft);

  const lampArm = new THREE.Mesh(makeBevelBox(0.56, 0.06, 0.08, 0.02), steelMat);
  lampArm.position.set(-0.24, 2.75, 0); polePivot.add(lampArm);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
  bulb.scale.set(1.2, 0.55, 1.0); bulb.position.set(-0.46, 2.70, 0); polePivot.add(bulb);

  const signTex = makeCanvasTex(160, 160, (g, w, h2) => {
    g.fillStyle = "#facc15"; g.fillRect(0, 0, w, h2);
    g.strokeStyle = "#0f172a"; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h2 - 16);
    g.fillStyle = "#0f172a"; g.font = "900 42px Impact"; g.textAlign = "center";
    g.fillText("WATCH", w / 2, 66); g.fillText("STEP", w / 2, 118);
  });
  const streetSign = new THREE.Mesh(makeBevelBox(0.46, 0.46, 0.04, 0.02), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35 }));
  streetSign.position.set(0, 1.92, 0.06); streetSign.rotation.z = 0.04; polePivot.add(streetSign);

  // Impact comic stars + jagged golden starburst comic spikes right at impact point (NO flat white blob!)
  const stars = [];
  const starGeo = new THREE.OctahedronGeometry(0.09, 0);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  for (let i = 0; i < 5; i++) {
    const st = new THREE.Mesh(starGeo, starMat);
    const a = (i / 5) * Math.PI * 2;
    st.position.set(0.06 + Math.cos(a) * 0.30, 1.62 + Math.sin(a) * 0.16, 0.28);
    st.scale.setScalar(0.001);
    eng.setGroup.add(st); stars.push(st);
  }
  const puff = new THREE.Group();
  const spikeGeo = new THREE.ConeGeometry(0.045, 0.22, 6);
  const spikeMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92 });
  for (let si = 0; si < 6; si++) {
    const sp = new THREE.Mesh(spikeGeo, spikeMat);
    const ang = (si / 6) * Math.PI * 2;
    sp.position.set(Math.cos(ang) * 0.12, Math.sin(ang) * 0.12, 0);
    sp.rotation.z = ang - Math.PI / 2;
    puff.add(sp);
  }
  puff.position.set(0.14, 1.24, 0.18);
  puff.scale.setScalar(0.001);
  eng.setGroup.add(puff);

  // Overhead cone spotlight illuminating ONLY the pole & collision zone
  const spot = new THREE.SpotLight(0xfef3c7, 26, 9, Math.PI * 0.28, 0.55, 1.3);
  spot.position.set(-0.22, 3.1, 0.85);
  spot.target.position.set(0.08, 0.9, 0.10);
  eng.setGroup.add(spot, spot.target);

  eng.animObjs.push({ kind: "poleSpringWobble", obj: polePivot, stars, puff, hitP: 0.42 });
}


export function buildRainThermalSet(eng, h, opts = {}) {
  const { THREE, makeCanvasTex, makeDynCanvasTex, makeBevelBox, makeNoiseBumpTex } = h;
  eng.scene.background = new THREE.Color(0x0b1528);
  eng.scene.fog = new THREE.FogExp2(0x0b1528, 0.022);
  eng.hemi.color.setHex(0x93c5fd); eng.hemi.groundColor.setHex(0x0f172a); eng.hemi.intensity = 0.72;
  eng.keyLight.color.setHex(0xbae6fd); eng.keyLight.intensity = 1.15;

  const bump = makeNoiseBumpTex(128, 28, 5, 5, 64);
  const wetRoad = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: 0x1e293b, bumpMap: bump, bumpScale: 0.015, roughness: 0.18, metalness: 0.35 }));
  wetRoad.rotation.x = -Math.PI / 2; wetRoad.position.y = -0.06; wetRoad.receiveShadow = true; eng.setGroup.add(wetRoad);

  const wetWalk = new THREE.Mesh(new THREE.BoxGeometry(16, 0.08, 3.2), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.24, metalness: 0.25 }));
  wetWalk.position.set(0, -0.02, -0.1); wetWalk.receiveShadow = true; eng.setGroup.add(wetWalk);

  // Muddy footprints stamped sequentially on sidewalk (appear 1-by-1!)
  const fpTex = makeCanvasTex(128, 128, (g, w, h2) => {
    g.clearRect(0, 0, w, h2);
    g.fillStyle = "#5c3a21";
    g.beginPath(); g.ellipse(w * 0.50, h2 * 0.42, 22, 34, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(w * 0.50, h2 * 0.80, 17, 16, 0, 0, Math.PI * 2); g.fill();
  });
  const footprints = [];
  for (let i = 0; i < 6; i++) {
    const side = i % 2 === 0 ? -0.13 : 0.13;
    const fp = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.32), new THREE.MeshBasicMaterial({ map: fpTex, transparent: true, opacity: 0, depthWrite: false }));
    fp.rotation.x = -Math.PI / 2;
    fp.rotation.z = -Math.PI / 2;
    fp.position.set(-0.92 + i * 0.34, 0.032, 0.16 + side);
    eng.setGroup.add(fp);
    footprints.push({ obj: fp, showP: 0.10 + i * 0.13 });
  }

  // Subtle parked car headlights in background-left casting a soft flat amber pool on wet asphalt (ZERO blocking volumetric cones!)
  const carGrp = new THREE.Group();
  carGrp.position.set(-0.92, 0.28, -1.65);
  carGrp.rotation.y = 0.55;
  const carBody = new THREE.Mesh(makeBevelBox(1.15, 0.54, 0.72, 0.08), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.6 }));
  carGrp.add(carBody);
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  for (const hx of [-0.36, 0.36]) {
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.095, 16), hlMat);
    hl.position.set(hx, 0.04, 0.37); carGrp.add(hl);
  }
  eng.setGroup.add(carGrp);
  const glowTex = makeCanvasTex(256, 128, (g, w, h2) => {
    const gr = g.createRadialGradient(w * 0.15, h2 * 0.5, 10, w * 0.55, h2 * 0.5, w * 0.65);
    gr.addColorStop(0, "rgba(254,240,138,0.28)");
    gr.addColorStop(0.55, "rgba(254,240,138,0.10)");
    gr.addColorStop(1, "rgba(254,240,138,0)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h2);
  });
  const groundPool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.4), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false }));
  groundPool.rotation.x = -Math.PI / 2; groundPool.position.set(-0.05, 0.022, 0.05);
  eng.setGroup.add(groundPool);
  const hPt = new THREE.SpotLight(0xfef9c3, 18, 9, Math.PI * 0.28, 0.55, 1.2);
  hPt.position.set(-1.6, 0.82, -0.8); hPt.target.position.set(0.2, 0.3, 0.2);
  eng.setGroup.add(hPt, hPt.target);

  // Falling raindrops + splash beads that outline the invisible body silhouette!
  const dropGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.22, 6);
  const dropMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.72 });
  const drops = [];
  for (let i = 0; i < 42; i++) {
    const m = new THREE.Mesh(dropGeo, dropMat);
    eng.setGroup.add(m);
    drops.push({ obj: m, x: ((i % 7) - 3) * 0.34 + (i % 3) * 0.07, z: -0.25 + ((i % 4) - 1.5) * 0.25, phase: (i * 0.19) % 1 });
  }
  // Rain beads splashing RIGHT ON the invisible hero silhouette dome (head + shoulders!)
  const splashShell = new THREE.Group();
  const beadMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85 });
  const headPts = [[-0.22, 1.62, 0.15], [0.22, 1.62, 0.15], [0, 1.78, 0.12], [-0.14, 1.72, -0.10], [0.14, 1.72, -0.10], [-0.26, 1.28, 0.10], [0.26, 1.28, 0.10], [-0.18, 1.38, 0.18], [0.18, 1.38, 0.18], [0, 1.44, 0.22]];
  const beads = [];
  for (const [bx, by, bz] of headPts) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), beadMat);
    b.position.set(bx, by, bz);
    splashShell.add(b);
    beads.push({ obj: b, bx, by, bz });
  }
  eng.setGroup.add(splashShell);

  // Corner Security / Thermal HUD Feed ("THERMAL CAM 98.6°F") showing red heat figure
  const tDyn = makeDynCanvasTex(240, 220);
  const tScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.84), new THREE.MeshBasicMaterial({ map: tDyn.tex }));
  tScreen.position.set(0.56, 2.08, -0.55); eng.setGroup.add(tScreen);
  eng.animObjs.push({
    kind: "dynCanvas", tex: tDyn.tex, ctx: tDyn.ctx, w: tDyn.w, h: tDyn.h, lastBucket: -1,
    getBucket: (_t, p) => Math.floor(p * 18),
    draw: (g, w, h2, t, p) => {
      g.fillStyle = "#0a113b"; g.fillRect(0, 0, w, h2);
      // Glowing red/orange heat figure walking inside FLIR frame
      const cx = w * (0.28 + p * 0.44), cy = h2 * 0.56 + Math.sin(t * 9) * 3;
      const rad = g.createRadialGradient(cx, cy, 8, cx, cy, 56);
      rad.addColorStop(0, "#fef08a"); rad.addColorStop(0.45, "#f97316"); rad.addColorStop(0.78, "#dc2626"); rad.addColorStop(1, "rgba(10,17,59,0)");
      g.fillStyle = rad; g.beginPath(); g.arc(cx, cy, 58, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#f97316";
      g.beginPath(); g.arc(cx, cy - 30, 18, 0, Math.PI * 2); g.fill();
      g.fillRect(cx - 14, cy - 12, 28, 46);
      g.strokeStyle = "#38bdf8"; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h2 - 4);
      g.fillStyle = "#facc15"; g.font = "900 18px Consolas"; g.textAlign = "center";
      g.fillText("THERMAL: 98.6 F", w / 2, 24);
    },
  });

  eng.animObjs.push({ kind: "rainShell", drops, splashShell, beads, footprints });
}


export function buildModernLoungeSet(eng, h, opts = {}) {
  const { THREE, makeCanvasTex, makeBevelBox, makeNoiseBumpTex } = h;
  const txt = (opts.txt || "").toLowerCase();
  const hasFoodSpread = /\b(biryani|samosa|naan|dish|dishes|food|cuisine|meal|eat|chai|spice)\b/.test(txt);
  eng.scene.background = new THREE.Color(0xfaf5ef);
  eng.scene.fog = new THREE.FogExp2(0xfaf5ef, 0.008);
  eng.hemi.color.setHex(0xffffff); eng.hemi.groundColor.setHex(0x94a3b8); eng.hemi.intensity = 1.25;
  eng.keyLight.color.setHex(0xfff7ed); eng.keyLight.intensity = 1.85;

  // Warm oak plank floor
  const oakFloorTex = makeCanvasTex(512, 512, (g, w, h2) => {
    g.fillStyle = "#b45309"; g.fillRect(0, 0, w, h2);
    const cols = ["#d97706", "#b45309", "#c26d18", "#a16207"];
    for (let r = 0; r < 8; r++) {
      g.fillStyle = cols[r % cols.length]; g.fillRect(0, r * 64, w, 62);
      g.fillStyle = "#78350f"; g.fillRect(0, r * 64 + 62, w, 2);
    }
  }, 4, 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: oakFloorTex, roughness: 0.5 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; eng.setGroup.add(floor);

  // Soft woven cream rug thin enough that shoes rest cleanly above it
  const rug = new THREE.Mesh(makeBevelBox(2.45, 0.008, 1.55, 0.004), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.92 }));
  rug.position.set(0, 0.004, 0.05); rug.receiveShadow = true; eng.setGroup.add(rug);

  // Sage accent back wall + bright sunlit arched window
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), new THREE.MeshStandardMaterial({ color: 0xd1fae5, roughness: 0.78 }));
  wall.position.set(0, 4.4, -2.05); wall.receiveShadow = true; eng.setGroup.add(wall);

  const winFrame = new THREE.Mesh(makeBevelBox(1.38, 1.85, 0.08, 0.02), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }));
  winFrame.position.set(-0.52, 1.95, -2.0); eng.setGroup.add(winFrame);
  const skyPane = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 1.68), new THREE.MeshBasicMaterial({ color: 0xbae6fd }));
  skyPane.position.set(-0.52, 1.95, -1.94); eng.setGroup.add(skyPane);

  // Modern terracotta/teal sofa
  const sofaBase = new THREE.Mesh(makeBevelBox(1.72, 0.44, 0.82, 0.04), new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.82 }));
  sofaBase.position.set(0.24, 0.25, -1.25); sofaBase.castShadow = true; sofaBase.receiveShadow = true; eng.setGroup.add(sofaBase);
  const sofaBack = new THREE.Mesh(makeBevelBox(1.72, 0.56, 0.20, 0.04), new THREE.MeshStandardMaterial({ color: 0x115e59, roughness: 0.85 }));
  sofaBack.position.set(0.24, 0.62, -1.56); sofaBack.castShadow = true; eng.setGroup.add(sofaBack);
  for (const cx of [-0.18, 0.66]) {
    const pillow = new THREE.Mesh(makeBevelBox(0.34, 0.34, 0.14, 0.04), new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.75 }));
    pillow.position.set(cx, 0.60, -1.38); pillow.rotation.z = cx < 0 ? 0.18 : -0.18; eng.setGroup.add(pillow);
  }

  // Potted indoor plant on right + warm standing floor lamp
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.34, 16), new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.65 }));
  pot.position.set(0.92, 0.17, -1.05); pot.castShadow = true; eng.setGroup.add(pot);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.68 });
  for (const [lx, ly, lz] of [[0, 0.52, 0], [-0.14, 0.68, 0.08], [0.14, 0.72, -0.06], [0, 0.86, 0.04]]) {
    const lf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), leafMat);
    lf.scale.set(1.2, 0.65, 0.9); lf.position.set(0.92 + lx, ly, -1.05 + lz); lf.castShadow = true; eng.setGroup.add(lf);
  }

  const brassMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.25 });
  const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.85, 10), brassMat);
  lampPost.position.set(-0.92, 0.92, -0.95); eng.setGroup.add(lampPost);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.32, 18), new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfef08a, emissiveIntensity: 0.35 }));
  shade.position.set(-0.92, 1.88, -0.95); eng.setGroup.add(shade);

  if (hasFoodSpread) {
    // Low oak dining side table with glowing brass biryani handi + golden samosas + steam puffs!
    const tLegs = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.55 });
    const sideTbl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.05, 18), tLegs);
    sideTbl.position.set(0.68, 0.42, -0.45); sideTbl.castShadow = true;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.42, 12), tLegs);
    ped.position.set(0.68, 0.21, -0.45);
    const handi = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.72, roughness: 0.25 }));
    handi.scale.set(1.15, 0.72, 1.15); handi.position.set(0.60, 0.52, -0.46);
    const riceGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.6 }));
    riceGlow.position.set(0.60, 0.58, -0.46);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.10, 0.02, 14), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 }));
    plate.position.set(0.84, 0.45, -0.40);
    const samosaMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.58 });
    for (const [sx, sz] of [[-0.04, 0.02], [0.04, 0.02], [0, -0.04]]) {
      const sam = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.06, 4), samosaMat);
      sam.position.set(0.84 + sx, 0.48, -0.40 + sz); sam.rotation.y = 0.4; eng.setGroup.add(sam);
    }
    const steamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.58 });
    const steamPuffs = [];
    for (let si = 0; si < 4; si++) {
      const st = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), steamMat);
      st.position.set(0.60 + (si % 2 - 0.5) * 0.04, 0.66 + si * 0.09, -0.46);
      eng.setGroup.add(st);
      steamPuffs.push({ obj: st, bx: 0.60 + (si % 2 - 0.5) * 0.05, bz: -0.46, phase: si * 0.25 });
    }
    eng.setGroup.add(sideTbl, ped, handi, riceGlow, plate);
    eng.animObjs.push({ kind: "steamRise", puffs: steamPuffs });
  }
}


export function buildWavePhysicsSet(eng, h, opts = {}) {
  const { THREE, makeDynCanvasTex, makeBevelBox } = h;
  const isSignal = !!opts.isSignal;
  eng.scene.background = new THREE.Color(0x0b1222);
  eng.scene.fog = new THREE.FogExp2(0x0b1222, 0.022);
  eng.hemi.color.setHex(0xdbeafe); eng.hemi.groundColor.setHex(0x1e293b); eng.hemi.intensity = 1.05;
  eng.keyLight.color.setHex(0xf8fafc); eng.keyLight.intensity = 1.55;

  // Sleek dark acoustic studio floor + glowing cyan ring
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.2 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; eng.setGroup.add(floor);
  const stageRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.025, 12, 48), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.8 }));
  stageRing.rotation.x = Math.PI / 2; stageRing.position.set(0, 0.02, -0.15); eng.setGroup.add(stageRing);

  // Back acoustic foam wall panels (safe inside 9:16 frame)
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 }));
  backWall.position.set(0, 4.0, -2.15); eng.setGroup.add(backWall);
  const wedgeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  for (let wx = -1.6; wx <= 1.61; wx += 0.36) {
    const wedge = new THREE.Mesh(makeBevelBox(0.28, 3.2, 0.08, 0.02), wedgeMat);
    wedge.position.set(wx, 1.6, -2.06); eng.setGroup.add(wedge);
  }

  // Portrait-safe overhead Oscilloscope Monitor (2.10m wide cleanly above character + wave rig)
  const monFrame = new THREE.Mesh(makeBevelBox(2.14, 0.68, 0.09, 0.03), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.5 }));
  monFrame.position.set(0, 2.74, -1.25); eng.setGroup.add(monFrame);
  const scopeScr = makeDynCanvasTex(512, 192);
  const scopeMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.98, 0.54), new THREE.MeshBasicMaterial({ map: scopeScr.tex }));
  scopeMesh.position.set(0, 2.74, -1.19); eng.setGroup.add(scopeMesh);

  // Holographic 3D emitter cones / headphone cup at y = 2.08 (clears character head cleanly)
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.7 });
  const redEmitter = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.05, 0.16, 18), new THREE.MeshStandardMaterial({ color: isSignal ? 0x38bdf8 : 0xef4444, emissive: isSignal ? 0x0284c7 : 0xdc2626, emissiveIntensity: 0.5, roughness: 0.3 }));
  redEmitter.rotation.z = -Math.PI / 2; redEmitter.position.set(-0.96, isSignal ? 2.08 : 2.12, -0.35); eng.setGroup.add(redEmitter);

  if (isSignal) {
    // Semi-translucent wall slab that Wi-Fi / radio waves pass straight through
    const wallSlab = new THREE.Mesh(makeBevelBox(0.14, 0.52, 0.44, 0.02), new THREE.MeshStandardMaterial({ color: 0x64748b, transparent: true, opacity: 0.52, roughness: 0.55 }));
    wallSlab.position.set(0.0, 2.08, -0.35); eng.setGroup.add(wallSlab);
    const rxPhone = new THREE.Mesh(makeBevelBox(0.16, 0.28, 0.03, 0.015), darkMetal);
    rxPhone.position.set(0.95, 2.08, -0.35); eng.setGroup.add(rxPhone);
  } else {
    // Lower cyan anti-noise emitter + right-side sleek headphone earcup
    const cyanEmitter = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.045, 0.15, 18), new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.55, roughness: 0.3 }));
    cyanEmitter.rotation.z = -Math.PI / 2; cyanEmitter.position.set(-0.96, 1.82, -0.35); eng.setGroup.add(cyanEmitter);
    const cupOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.12, 24), darkMetal);
    cupOuter.rotation.z = Math.PI / 2; cupOuter.position.set(0.98, 2.08, -0.35); eng.setGroup.add(cupOuter);
    const cupRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 12, 24), new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.5, roughness: 0.4 }));
    cupRing.rotation.y = Math.PI / 2; cupRing.position.set(0.92, 2.08, -0.35); eng.setGroup.add(cupRing);
  }

  // Animated 3D wave spheres: red/cyan incoming, cyan anti-phase, emerald output
  const redNodes = [];
  const cyanNodes = [];
  const calmNodes = [];
  const redMat = new THREE.MeshStandardMaterial({ color: isSignal ? 0x38bdf8 : 0xf87171, emissive: isSignal ? 0x0ea5e9 : 0xef4444, emissiveIntensity: 0.85, roughness: 0.2 });
  const cyanMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.85, roughness: 0.2 });
  const calmMat = new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.85, roughness: 0.2 });
  const sphereGeo = new THREE.SphereGeometry(0.028, 10, 8);
  for (let i = 0; i < 20; i++) {
    const rm = new THREE.Mesh(sphereGeo, redMat);
    rm.position.set(-0.82 + i * 0.046, 2.08, -0.35); eng.setGroup.add(rm); redNodes.push(rm);
    const cm = new THREE.Mesh(sphereGeo, cyanMat);
    cm.position.set(-0.82 + i * 0.046, 1.82, -0.35);
    if (isSignal) cm.visible = false;
    eng.setGroup.add(cm); cyanNodes.push(cm);
  }
  for (let j = 0; j < 18; j++) {
    const zm = new THREE.Mesh(sphereGeo, calmMat);
    zm.position.set(0.08 + j * 0.046, 2.08, -0.35); eng.setGroup.add(zm); calmNodes.push(zm);
  }

  eng.animObjs.push({ kind: "wavePhysicsAnim", isSignal, redNodes, cyanNodes, calmNodes });
  eng.animObjs.push({
    kind: "dynCanvas", tex: scopeScr.tex, ctx: scopeScr.ctx, w: scopeScr.w, h: scopeScr.h, lastBucket: -1,
    getBucket: (t) => Math.floor(t * 24),
    draw: (g, w, h2, localT) => {
      g.fillStyle = "#060b16"; g.fillRect(0, 0, w, h2);
      g.strokeStyle = "rgba(56,189,248,0.18)"; g.lineWidth = 1;
      for (let gx = 32; gx < w; gx += 48) { g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, h2); g.stroke(); }
      for (let gy = 32; gy < h2; gy += 32) { g.beginPath(); g.moveTo(0, gy); g.lineTo(w, gy); g.stroke(); }
      const midY = h2 * 0.56;
      const trace = (x0, x1, color, ampFn) => {
        g.strokeStyle = color; g.lineWidth = 4; g.beginPath();
        for (let x = x0; x <= x1; x += 4) {
          const y = midY - ampFn((x - x0) / 34, localT);
          if (x === x0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      };
      if (isSignal) {
        trace(18, w - 18, "#38bdf8", (u, t) => Math.sin(u * 1.9 - t * 6.0) * 34 * (1.0 - 0.36 / (1 + Math.exp(-(u - 6.8) * 3.0))));
        g.fillStyle = "#38bdf8"; g.font = "900 18px Consolas"; g.textAlign = "center";
        g.fillText("2.4 / 5 GHz CARRIER WAVE PENETRATION", w / 2, 26);
      } else {
        trace(18, w * 0.52, "#f87171", (u, t) => Math.sin(u * 2.1 - t * 6.5) * 32);
        trace(18, w * 0.52, "#22d3ee", (u, t) => -Math.sin(u * 2.1 - t * 6.5) * 32);
        trace(w * 0.52, w - 18, "#34d399", () => 0);
        g.fillStyle = "#facc15"; g.font = "900 18px Consolas"; g.textAlign = "center";
        g.fillText("WAVE + ANTI-WAVE  ->  0 dB CANCELED", w / 2, 26);
      }
    },
  });
}


export function buildScienceLabSet(eng, h, opts = {}) {
  const { THREE, makeCanvasTex, makeDynCanvasTex, makeBevelBox } = h;
  const txt = String(opts.txt || "").toLowerCase();
  const isZeroG = !!opts.isZeroG;
  const isChemStrict = /\b(onion|acid|enzyme|chemical|sulfur|liquid|boil|salt|molecule)\b/.test(txt);
  const isOptics = !isChemStrict && /\b(prism|sky blue|rainbow|scatter\w*|wavelength\w*|spectrum|rayleigh|violet)\b/.test(txt);
  const isAi = !isChemStrict && !isOptics && /\b(ai|neural|algorithm|robot\w*|software|server|computer|internet|data|weights?|model)\b/.test(txt);
  const isMag = !isChemStrict && !isOptics && !isAi && /\b(magnet\w*|compass|motor|electric\w*|battery|voltage|volt|circuit|current|coil|copper|touchscreen|silicon|laser|chip)\b/.test(txt);
  const isChem = isChemStrict || (!isOptics && !isAi && !isMag && /\b(gas|heat|reaction|burn)\b/.test(txt));
  const isBio = !isChem && !isOptics && !isAi && !isMag && /\b(heart|brain|neuron|sleep|dream|blood|cell|dna|eye|retina|cornea|optic|biological|virus|vaccine)\b/.test(txt);
  const isAero = !isChem && !isOptics && !isAi && !isBio && !isMag && /\b(gravity|zero|cabin|pressure|psi|rocket|orbit|wing|aerodynamic|velocity|force|impact|bullet)\b/.test(txt);

  eng.scene.background = new THREE.Color(0xdbeafe);
  eng.scene.fog = new THREE.FogExp2(0xe2e8f0, 0.008);
  eng._addSkyDome("#0f172a", "#1e293b", "#334155", false, false);
  eng.hemi.color.setHex(0xe0f2fe); eng.hemi.groundColor.setHex(0x1e293b); eng.hemi.intensity = 1.05;
  eng.keyLight.color.setHex(0xffffff); eng.keyLight.intensity = 1.65;

  // Tiled porcelain lab floor + subtle tile lines
  const floorTex = makeCanvasTex(512, 512, (g, w, h2) => {
    g.fillStyle = "#334155"; g.fillRect(0, 0, w, h2);
    g.strokeStyle = "#475569"; g.lineWidth = 3;
    for (let i = 0; i <= 512; i += 64) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h2); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke();
    }
  }, 5, 5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.35 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; eng.setGroup.add(floor);

  const wallTex = makeCanvasTex(512, 512, (g, w, h2) => {
    g.fillStyle = "#e2e8f0"; g.fillRect(0, 0, w, h2);
    g.strokeStyle = "#cbd5e1"; g.lineWidth = 3;
    for (let x = 0; x <= 512; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h2); g.stroke(); }
    for (let y = 0; y <= 512; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }, 4, 2);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(14, 7.5, 0.4), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.55 }));
  wall.position.set(0, 3.6, -2.85); wall.receiveShadow = true; eng.setGroup.add(wall);
  const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(14, 0.16, 0.44), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
  baseTrim.position.set(0, 0.08, -2.83); eng.setGroup.add(baseTrim);

  // Portrait-safe modern lab bench & glowing containment column
  const bench = new THREE.Mesh(makeBevelBox(2.45, 0.72, 0.85, 0.03), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32 }));
  bench.position.set(0, 0.36, -1.62); bench.castShadow = true; bench.receiveShadow = true; eng.setGroup.add(bench);
  const rimStrip = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.04, 0.87), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45 }));
  rimStrip.position.set(0, 0.72, -1.62); eng.setGroup.add(rimStrip);

  const colColor = isChem ? 0x22c55e : (isBio ? 0xf43f5e : (isMag ? 0xfacc15 : 0x38bdf8));
  const colTube = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.92, 20), new THREE.MeshStandardMaterial({ color: colColor, transparent: true, opacity: 0.46, emissive: colColor, emissiveIntensity: 0.65 }));
  colTube.position.set(-0.88, 1.18, -1.62); eng.setGroup.add(colTube);

  // Overhead dynamic lab telemetry display (cleanly above character's head in 9:16)
  const monFrame = new THREE.Mesh(makeBevelBox(2.04, 0.78, 0.08, 0.03), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.5 }));
  monFrame.position.set(0.05, 2.38, -2.55); eng.setGroup.add(monFrame);
  const monDyn = makeDynCanvasTex(512, 200);
  const monScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 0.64), new THREE.MeshBasicMaterial({ map: monDyn.tex }));
  monScreen.position.set(0.05, 2.38, -2.50); eng.setGroup.add(monScreen);

  // Topic-matched bench equipment & bubbles/gyros
  const bubbles = [];
  let gyroOuter = null;
  let gyroInner = null;
  if (isChem) {
    const flaskGeo = new THREE.ConeGeometry(0.14, 0.34, 16);
    for (const [fx, fcol] of [[0.18, 0x22c55e], [0.58, 0xfacc15], [0.92, 0xf97316]]) {
      const fl = new THREE.Mesh(flaskGeo, new THREE.MeshStandardMaterial({ color: fcol, transparent: true, opacity: 0.72, emissive: fcol, emissiveIntensity: 0.35, roughness: 0.15 }));
      fl.position.set(fx, 0.91, -1.56); fl.castShadow = true; eng.setGroup.add(fl);
      for (let b = 0; b < 4; b++) {
        const bbl = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: fcol }));
        bbl.position.set(fx + (b % 2 - 0.5) * 0.05, 0.85, -1.56);
        eng.setGroup.add(bbl);
        bubbles.push({ obj: bbl, bx: fx + (b % 2 - 0.5) * 0.05, bz: -1.56, phase: b * 0.25 + fx });
      }
    }
  } else if (isBio) {
    const helixMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5 });
    const coreMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.5 });
    gyroOuter = new THREE.Group();
    gyroOuter.position.set(0.55, 1.18, -1.56);
    for (let hi = 0; hi < 8; hi++) {
      const a = hi * 0.72, yy = (hi - 3.5) * 0.08;
      const n1 = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), helixMat);
      n1.position.set(Math.cos(a) * 0.14, yy, Math.sin(a) * 0.14);
      const n2 = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), coreMat);
      n2.position.set(-Math.cos(a) * 0.14, yy, -Math.sin(a) * 0.14);
      gyroOuter.add(n1, n2);
    }
    eng.setGroup.add(gyroOuter);
  } else if (isOptics) {
    gyroOuter = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.38, 3), new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.72, emissive: 0x38bdf8, emissiveIntensity: 0.4, roughness: 0.12 }));
    gyroOuter.position.set(0.58, 1.02, -1.56);
    eng.setGroup.add(gyroOuter);
  } else if (isAi) {
    gyroOuter = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: 0x818cf8, emissive: 0x6366f1, emissiveIntensity: 0.65, wireframe: true }));
    gyroInner = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.85 }));
    gyroOuter.position.set(0.58, 1.15, -1.56);
    gyroInner.position.set(0.58, 1.15, -1.56);
    eng.setGroup.add(gyroOuter, gyroInner);
  } else if (isMag) {
    gyroOuter = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 12, 28), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xd97706, emissiveIntensity: 0.45, metalness: 0.8 }));
    gyroInner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.14), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55, metalness: 0.7 }));
    gyroOuter.position.set(0.58, 1.15, -1.56);
    gyroInner.position.set(0.58, 1.15, -1.56);
    eng.setGroup.add(gyroOuter, gyroInner);
  } else {
    gyroOuter = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.018, 10, 28), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, metalness: 0.7 }));
    gyroInner = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.016, 10, 24), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.45, metalness: 0.7 }));
    gyroOuter.position.set(0.62, 1.12, -1.56);
    gyroInner.position.set(0.62, 1.12, -1.56);
    eng.setGroup.add(gyroOuter, gyroInner);
    if (isZeroG) {
      eng.animObjs.push({ kind: "zeroGFloat", obj: gyroOuter, baseX: 0.62, baseY: 1.12, baseZ: -1.56, heightGain: 0.55, phase: 0.6 });
      eng.animObjs.push({ kind: "zeroGFloat", obj: gyroInner, baseX: 0.62, baseY: 1.12, baseZ: -1.56, heightGain: 0.55, phase: 0.6 });
    }
  }

  eng.animObjs.push({ kind: "labAnim", bubbles, gyroOuter, gyroInner });
  eng.animObjs.push({
    kind: "dynCanvas", tex: monDyn.tex, ctx: monDyn.ctx, w: monDyn.w, h: monDyn.h, lastBucket: -1,
    getBucket: (t) => Math.floor(t * 20),
    draw: (g, w, h2, localT) => {
      g.fillStyle = "#04161a"; g.fillRect(0, 0, w, h2);
      g.strokeStyle = "rgba(52,211,153,0.16)"; g.lineWidth = 1;
      for (let gx = 32; gx < w; gx += 48) { g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, h2); g.stroke(); }
      if (isChem) {
        g.fillStyle = "#facc15"; g.font = "900 18px Consolas"; g.textAlign = "center";
        g.fillText("CHEMICAL SENSOR // REACTION ACTIVE", w / 2, 28);
        const vals = [0.42, 0.68, 0.91, 0.55, 0.84];
        const cols = ["#22c55e", "#facc15", "#f97316", "#38bdf8", "#34d399"];
        vals.forEach((v, idx) => {
          const bh = (v + Math.sin(localT * 5 + idx) * 0.09) * 110;
          g.fillStyle = cols[idx];
          g.fillRect(64 + idx * 82, h2 - 22 - bh, 48, bh);
        });
      } else if (isBio) {
        g.fillStyle = "#fb7185"; g.font = "900 18px Consolas"; g.textAlign = "center";
        g.fillText("BIOLOGY LAB // NEURAL & PULSE SCAN", w / 2, 28);
        g.strokeStyle = "#f43f5e"; g.lineWidth = 4; g.beginPath();
        for (let x = 20; x <= w - 20; x += 4) {
          const ph = ((x * 0.03 - localT * 1.9) % 1 + 1) % 1;
          const spk = ph > 0.42 && ph < 0.48 ? -52 : (ph >= 0.48 && ph < 0.53 ? 28 : Math.sin(x * 0.08) * 6);
          const y = h2 * 0.58 + spk;
          if (x === 20) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      } else if (isMag) {
        g.fillStyle = "#facc15"; g.font = "900 18px Consolas"; g.textAlign = "center";
        g.fillText("ELECTROMAGNETIC FLUX // CURRENT ACTIVE", w / 2, 28);
        g.strokeStyle = "#38bdf8"; g.lineWidth = 4;
        for (let r = 0; r < 3; r++) {
          g.beginPath();
          g.ellipse(w * 0.5, h2 * 0.58, 70 + r * 38, 22 + r * 12, Math.sin(localT * 2.5) * 0.15, 0, Math.PI * 2);
          g.stroke();
        }
        g.fillStyle = "#f97316";
        g.beginPath(); g.arc(w * 0.5, h2 * 0.58, 18 + Math.sin(localT * 8) * 3, 0, Math.PI * 2); g.fill();
      } else if (isOptics) {
        g.fillStyle = "#7dd3fc"; g.font = "900 18px Consolas"; g.textAlign = "center";
        g.fillText("OPTICS LAB // RAYLEIGH WAVELENGTH", w / 2, 28);
        g.strokeStyle = "#f8fafc"; g.lineWidth = 6;
        g.beginPath(); g.moveTo(28, h2 * 0.62); g.lineTo(w * 0.42, h2 * 0.56); g.stroke();
        const cols = ["#ef4444", "#facc15", "#22c55e", "#38bdf8", "#818cf8"];
        cols.forEach((c, idx) => {
          g.strokeStyle = c; g.lineWidth = 4; g.beginPath();
          g.moveTo(w * 0.46, h2 * 0.56);
          g.lineTo(w - 28, h2 * 0.34 + idx * 24 + Math.sin(localT * 4 + idx) * 3);
          g.stroke();
        });
      } else if (isAi) {
        g.fillStyle = "#a5b4fc"; g.font = "900 18px Consolas"; g.textAlign = "center";
        g.fillText("AI CORE // NEURAL WEIGHT MATRIX", w / 2, 28);
        const layers = [[110, 82, 130, 172], [256, 70, 118, 168], [402, 95, 148]];
        for (let l = 0; l < layers.length - 1; l++) {
          for (let y1 = 1; y1 < layers[l].length; y1++) {
            for (let y2 = 1; y2 < layers[l + 1].length; y2++) {
              g.strokeStyle = ((y1 + y2 + Math.floor(localT * 4)) % 2 === 0) ? "rgba(56,189,248,0.85)" : "rgba(129,140,248,0.3)";
              g.lineWidth = 2.5; g.beginPath(); g.moveTo(layers[l][0], layers[l][y1]); g.lineTo(layers[l + 1][0], layers[l + 1][y2]); g.stroke();
            }
          }
        }
        for (const ly of layers) {
          for (let k = 1; k < ly.length; k++) {
            g.fillStyle = "#38bdf8"; g.beginPath(); g.arc(ly[0], ly[k], 9, 0, Math.PI * 2); g.fill();
          }
        }
      } else if (isAero) {
        g.fillStyle = isZeroG ? "#38bdf8" : "#facc15"; g.font = "900 20px Consolas"; g.textAlign = "center";
        g.fillText(isZeroG ? "GRAVITY: 0.00 m/s^2  [WEIGHTLESS]" : "PHYSICS LAB // PRESSURE TELEMETRY", w / 2, 30);
        g.strokeStyle = "#38bdf8"; g.lineWidth = 4; g.beginPath();
        for (let x = 20; x <= w - 20; x += 4) {
          const y = h2 * 0.60 - Math.sin(x * 0.04 - localT * 5.0) * (isZeroG ? 8 : 34);
          if (x === 20) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      } else {
        g.fillStyle = "#34d399"; g.font = "900 18px Consolas"; g.textAlign = "center";
        g.fillText("SCIENCE LAB // LIVE WAVEFORM MONITOR", w / 2, 28);
        g.strokeStyle = "#34d399"; g.lineWidth = 4; g.beginPath();
        for (let x = 20; x <= w - 20; x += 4) {
          const y = h2 * 0.58 + Math.sin(x * 0.055 - localT * 6.0) * 38;
          if (x === 20) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
    },
  });
}


export function buildSpaceCosmosSet(eng, h, opts = {}) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  const txt = String(opts.txt || "").toLowerCase();
  const isBlackHole = /\b(black hole|event horizon|singularity|warp|spaghett)\b/.test(txt);
  const isMars = !isBlackHole && /\b(mars|red planet|rover)\b/.test(txt);

  eng.scene.fog = new THREE.FogExp2(0x020617, 0.004);
  eng._addSkyDome("#020617", "#090d1f", "#1e1b4b", true, false);
  eng.hemi.color.setHex(isBlackHole ? 0xfdba74 : 0x93c5fd); eng.hemi.groundColor.setHex(0x020617); eng.hemi.intensity = 0.78;
  eng.keyLight.color.setHex(isBlackHole ? 0xfed7aa : 0xfef9c3); eng.keyLight.intensity = 1.75;

  const deck = new THREE.Mesh(makeBevelBox(3.6, 0.14, 2.8, 0.03), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.32 }));
  deck.position.set(0, -0.068, 0.1); deck.receiveShadow = true; eng.setGroup.add(deck);

  let spinOrb = null;
  if (isBlackHole) {
    const bhCore = new THREE.Mesh(new THREE.SphereGeometry(0.95, 32, 24), new THREE.MeshBasicMaterial({ color: 0x020205 }));
    bhCore.position.set(0, 2.15, -3.6);
    const diskInner = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.14, 16, 48), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    diskInner.rotation.x = Math.PI * 0.42; diskInner.rotation.y = 0.22;
    diskInner.position.copy(bhCore.position);
    const diskOuter = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.06, 12, 48), new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.72 }));
    diskOuter.rotation.x = Math.PI * 0.42; diskOuter.rotation.y = 0.22;
    diskOuter.position.copy(bhCore.position);
    eng.setGroup.add(bhCore, diskInner, diskOuter);
    spinOrb = diskInner;
  } else {
    const pTex = makeCanvasTex(512, 256, (g, w, h2) => {
      g.fillStyle = isMars ? "#9a3412" : "#1d4ed8"; g.fillRect(0, 0, w, h2);
      g.fillStyle = isMars ? "#c2410c" : "#15803d";
      for (const [cx, cy, rx, ry] of [[120, 95, 58, 34], [260, 75, 72, 42], [385, 118, 64, 38], [190, 145, 45, 24]]) {
        g.beginPath(); g.ellipse(cx, cy, rx, ry, 0.3, 0, Math.PI * 2); g.fill();
      }
      if (!isMars) {
        g.fillStyle = "rgba(255,255,255,0.45)";
        for (let i = 0; i < 8; i++) {
          g.beginPath(); g.ellipse((i * 67 + 40) % w, 45 + (i % 4) * 28, 48, 9, -0.1, 0, Math.PI * 2); g.fill();
        }
      }
    });
    const planet = new THREE.Mesh(new THREE.SphereGeometry(4.6, 36, 28), new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.55 }));
    planet.position.set(0, -3.9, -6.5); planet.rotation.y = -0.6;
    const halo = new THREE.Mesh(new THREE.SphereGeometry(4.78, 32, 24), new THREE.MeshBasicMaterial({ color: isMars ? 0xfb923c : 0x38bdf8, transparent: true, opacity: 0.22, side: THREE.BackSide }));
    halo.position.copy(planet.position);
    eng.setGroup.add(planet, halo);
    spinOrb = planet;
  }

  const satGrp = new THREE.Group(); satGrp.position.set(0.65, 2.35, -3.1);
  const sCore = new THREE.Mesh(makeBevelBox(0.36, 0.28, 0.28, 0.03), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.25 }));
  const pan = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.03, 0.34), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.7, roughness: 0.2 }));
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  beacon.position.set(0, 0.18, 0);
  satGrp.add(sCore, pan, beacon); satGrp.rotation.set(0.28, -0.35, 0.18);
  eng.setGroup.add(satGrp);
  eng.animObjs.push({ kind: "spaceAnim", satGrp, beacon, spinOrb, isBlackHole });
}


export function buildHistoryMapSet(eng, h, opts = {}) {
  const { THREE, makeCanvasTex, makeDynCanvasTex, makeBevelBox } = h;
  const txt = (opts.txt || "").toLowerCase();
  const isInvasionHalt = /\b(1526|babur|panipat|never invad\w*|invad\w*|halt\w*|stopped?|lodi|khyber)\b/.test(txt);
  const isTradeWealth = /\b(25%|gdp|wealth|rich|trade|spice|textile|gold|economy|merchant)\b/.test(txt);
  const isEuropeFleet = /\b(british|european\w*|portuguese|french|east india|colonial|ships?|coast|fragment\w*|divided)\b/.test(txt);
  const isFoodLang = /\b(biryani|samosa|tandoor|urdu|persian|sanskrit|marathi|language|food|cuisine|spice)\b/.test(txt);

  eng.scene.background = new THREE.Color(0x1b1512);
  eng.scene.fog = new THREE.FogExp2(0x1b1512, 0.015);
  eng.hemi.color.setHex(0xfef3c7); eng.hemi.groundColor.setHex(0x292524); eng.hemi.intensity = 1.05;
  eng.keyLight.color.setHex(0xfffbeb); eng.keyLight.intensity = 1.68;
  eng.spotPool.color.setHex(0xfde68a); eng.spotPool.intensity = 16;

  // Warm sandstone & marble checkerboard archive floor
  const floorTex = makeCanvasTex(512, 512, (g, w, h2) => {
    g.fillStyle = "#d6c3a5"; g.fillRect(0, 0, w, h2);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        g.fillStyle = (r + c) % 2 === 0 ? "#c2a882" : "#e7d8be";
        g.fillRect(c * 64 + 2, r * 64 + 2, 60, 60);
      }
    }
    g.strokeStyle = "#78350f"; g.lineWidth = 2;
    for (let i = 0; i <= 512; i += 64) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h2); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke();
    }
  }, 4, 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.42 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; eng.setGroup.add(floor);

  // Sculpted imperial stone archive wall with gold cornice & niches
  const wallTex = makeCanvasTex(512, 512, (g, w, h2) => {
    g.fillStyle = "#2b211c"; g.fillRect(0, 0, w, h2);
    g.fillStyle = "#3b2c25";
    for (let r = 0; r < 10; r++) {
      const off = (r % 2) * 32;
      for (let c = -1; c < 9; c++) g.fillRect(c * 64 + off + 2, r * 52 + 2, 60, 48);
    }
    g.fillStyle = "#d97706"; g.fillRect(0, h2 - 42, w, 12);
    g.fillStyle = "#1c1917"; g.fillRect(0, h2 - 30, w, 30);
  }, 3, 2);
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.65 }));
  backWall.position.set(0, 4.3, -2.25); backWall.receiveShadow = true; eng.setGroup.add(backWall);

  // Twin sandstone columns with brass lotus capitals
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.55 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.72, roughness: 0.28 });
  for (const px of [-2.05, 2.05]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 3.8, 12), stoneMat);
    col.position.set(px, 1.9, -1.95); col.castShadow = true;
    const plinth = new THREE.Mesh(makeBevelBox(0.52, 0.28, 0.52, 0.03), stoneMat);
    plinth.position.set(px, 0.14, -1.95);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.16, 0.24, 12), brassMat);
    cap.position.set(px, 3.85, -1.95);
    const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
    sconce.position.set(px * 0.88, 2.45, -1.78);
    eng.setGroup.add(col, plinth, cap, sconce);
  }

  // Mahogany Strategy War Table seated slightly back so foreground host stands clear
  const teakMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.45 });
  const tableTop = new THREE.Mesh(makeBevelBox(2.25, 0.10, 0.88, 0.03), teakMat);
  tableTop.position.set(0, 0.74, -1.36); tableTop.castShadow = true; tableTop.receiveShadow = true;
  const tableBase = new THREE.Mesh(makeBevelBox(1.85, 0.70, 0.68, 0.03), new THREE.MeshStandardMaterial({ color: 0x291509, roughness: 0.6 }));
  tableBase.position.set(0, 0.35, -1.36); tableBase.castShadow = true;
  const parchmentMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.78 });
  const tableParch = new THREE.Mesh(makeBevelBox(1.88, 0.02, 0.68, 0.01), parchmentMat);
  tableParch.position.set(0, 0.80, -1.36);
  eng.setGroup.add(tableTop, tableBase, tableParch);

  const markerPins = [];
  const fleetMini = [];
  for (const [mx, mz, col] of [[-0.55, -1.30, 0xef4444], [0.02, -1.42, 0xf59e0b], [0.58, -1.26, 0x38bdf8]]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.24, 8), brassMat);
    rod.position.set(mx, 0.93, mz);
    const flag = new THREE.Mesh(makeBevelBox(0.14, 0.09, 0.02, 0.005), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35 }));
    flag.position.set(mx + 0.06, 1.01, mz);
    eng.setGroup.add(rod, flag);
    markerPins.push(flag);
  }
  if (isEuropeFleet) {
    for (const [fx, fz] of [[-0.68, -1.16], [0.68, -1.18]]) {
      const shp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 4), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 }));
      shp.rotation.x = Math.PI / 2; shp.position.set(fx, 0.86, fz);
      eng.setGroup.add(shp);
      fleetMini.push({ obj: shp, bx: fx, bz: fz });
    }
  } else if (isTradeWealth) {
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.88, roughness: 0.22 });
    for (const [gx, gz] of [[-0.45, -1.22], [-0.32, -1.18], [0.42, -1.24]]) {
      const bar = new THREE.Mesh(makeBevelBox(0.11, 0.05, 0.06, 0.01), goldMat);
      bar.position.set(gx, 0.84, gz); eng.setGroup.add(bar);
    }
  } else if (isInvasionHalt) {
    const shieldWall = new THREE.Mesh(
      makeBevelBox(0.04, 0.18, 0.36, 0.01),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.72 })
    );
    shieldWall.position.set(-0.34, 0.90, -1.36); shieldWall.rotation.y = 0.25;
    eng.setGroup.add(shieldWall);
  }

  // Large Overhead Animated Tactical Subcontinent Map Board raised above host head
  const mapBoard = new THREE.Mesh(makeBevelBox(2.86, 1.66, 0.09, 0.03), brassMat);
  mapBoard.position.set(0, 2.62, -2.10); mapBoard.castShadow = true; eng.setGroup.add(mapBoard);

  const mDyn = makeDynCanvasTex(760, 440);
  const mapScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.68, 1.48), new THREE.MeshBasicMaterial({ map: mDyn.tex }));
  mapScreen.position.set(0, 2.62, -2.04); eng.setGroup.add(mapScreen);

  eng.animObjs.push({
    kind: "dynCanvas", tex: mDyn.tex, ctx: mDyn.ctx, w: mDyn.w, h: mDyn.h, lastBucket: -1,
    getBucket: (_t, p) => Math.floor(p * 30),
    draw: (g, w, h2, t, p) => {
      // Rich dark slate cartographic backdrop with illuminated parchment chart
      g.fillStyle = "#0b132b"; g.fillRect(0, 0, w, h2);
      g.strokeStyle = "rgba(245,158,11,0.18)"; g.lineWidth = 1.5;
      for (let gx = 40; gx < w; gx += 60) { g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, h2); g.stroke(); }
      for (let gy = 40; gy < h2; gy += 60) { g.beginPath(); g.moveTo(0, gy); g.lineTo(w, gy); g.stroke(); }

      // Draw recognizable Indian Subcontinent outline on center-right & stats left
      const mx = (nx) => 270 + nx * 240;
      const my = (ny) => 36 + ny * 365;
      const indiaPoly = [
        [0.36, 0.04], [0.50, 0.05], [0.58, 0.16], [0.76, 0.24], [0.95, 0.22], [1.00, 0.30],
        [0.86, 0.38], [0.78, 0.44], [0.68, 0.46], [0.60, 0.62], [0.52, 0.80], [0.46, 0.96],
        [0.40, 0.84], [0.34, 0.66], [0.28, 0.48], [0.16, 0.40], [0.12, 0.32], [0.22, 0.22], [0.28, 0.12],
      ];

      // Ocean glow under peninsula
      const seaGrad = g.createRadialGradient(mx(0.48), my(0.58), 30, mx(0.48), my(0.58), 210);
      seaGrad.addColorStop(0, "rgba(14,165,233,0.28)"); seaGrad.addColorStop(1, "rgba(11,19,43,0)");
      g.fillStyle = seaGrad; g.fillRect(210, 20, 340, 400);

      // Subcontinent land fill + golden saffron border
      g.fillStyle = "#fde68a";
      g.beginPath();
      indiaPoly.forEach(([nx, ny], i) => { if (i === 0) g.moveTo(mx(nx), my(ny)); else g.lineTo(mx(nx), my(ny)); });
      g.closePath(); g.fill();
      g.strokeStyle = "#d97706"; g.lineWidth = 4; g.stroke();

      // Regional Kingdom Terrains inside Subcontinent
      const regions = [
        { name: "DELHI", nx: 0.42, ny: 0.24, col: isInvasionHalt ? "#fbbf24" : "#f59e0b" },
        { name: "RAJPUTANA", nx: 0.30, ny: 0.33, col: "#f97316" },
        { name: "BENGAL", nx: 0.76, ny: 0.36, col: "#10b981" },
        { name: "MARATHA", nx: 0.36, ny: 0.56, col: "#ea580c" },
        { name: "VIJAYANAGARA", nx: 0.45, ny: 0.76, col: "#eab308" },
      ];
      regions.forEach((rg, idx) => {
        const pulse = 1 + Math.sin(t * 4 + idx) * 0.14;
        g.fillStyle = rg.col;
        g.beginPath(); g.arc(mx(rg.nx), my(rg.ny), 9 * pulse, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "#1c1917"; g.lineWidth = 2; g.stroke();
        g.fillStyle = "#1c1917"; g.font = "900 11px Arial"; g.textAlign = "center";
        g.fillText(rg.name, mx(rg.nx), my(rg.ny) - 13);
      });

      // Dynamic Scenario Vector Overlay
      if (isEuropeFleet) {
        const shipShift = (1 - Math.min(1, p * 1.15)) * 68;
        for (const [sx, sy, lbl] of [[0.14, 0.52, "SURAT"], [0.34, 0.84, "CALICUT"], [0.76, 0.49, "BENGAL"]]) {
          const bx = mx(sx) - shipShift;
          g.fillStyle = "#38bdf8";
          g.beginPath(); g.moveTo(bx + 18, my(sy)); g.lineTo(bx - 12, my(sy) - 9); g.lineTo(bx - 12, my(sy) + 9); g.closePath(); g.fill();
          g.fillStyle = "#bae6fd"; g.font = "800 11px Arial"; g.textAlign = "right";
          g.fillText("FLEET", bx - 16, my(sy) + 4);
        }
      } else if (isTradeWealth) {
        const arcP = Math.min(1, (p * 1.5) % 1);
        g.strokeStyle = "#10b981"; g.lineWidth = 4; g.setLineDash([8, 6]);
        g.beginPath(); g.moveTo(mx(0.26), my(0.46)); g.quadraticCurveTo(mx(0.05), my(0.55), mx(0.02), my(0.75)); g.stroke();
        g.beginPath(); g.moveTo(mx(0.68), my(0.46)); g.quadraticCurveTo(mx(0.95), my(0.55), mx(0.98), my(0.82)); g.stroke();
        g.setLineDash([]);
        const gx = mx(0.26) - arcP * 58, gy = my(0.46) + arcP * 85;
        g.fillStyle = "#34d399"; g.beginPath(); g.arc(gx, gy, 8, 0, Math.PI * 2); g.fill();
      } else {
        // 1526 Babur NW Pass arrow blocked at Panipat with pulsing red X!
        const arrEndX = mx(0.37), arrEndY = my(0.21);
        g.strokeStyle = "#ef4444"; g.lineWidth = 6;
        g.beginPath(); g.moveTo(mx(0.04), my(0.08)); g.lineTo(arrEndX - 18, arrEndY - 8); g.stroke();
        const scaleX = 0.8 + Math.abs(Math.sin(t * 5)) * 0.35;
        g.save(); g.translate(arrEndX, arrEndY); g.scale(scaleX, scaleX);
        g.strokeStyle = "#dc2626"; g.lineWidth = 7; g.lineCap = "round";
        g.beginPath(); g.moveTo(-14, -14); g.lineTo(14, 14); g.moveTo(14, -14); g.lineTo(-14, 14); g.stroke();
        g.restore();
      }

      // Left Tactical HUD Card
      g.fillStyle = "rgba(15,23,42,0.88)";
      g.fillRect(22, 28, 224, 384);
      g.strokeStyle = "#f59e0b"; g.lineWidth = 3; g.strokeRect(22, 28, 224, 384);
      g.fillStyle = "#f59e0b"; g.font = "900 18px Impact, Arial"; g.textAlign = "left";
      g.fillText(isEuropeFleet ? "EAST INDIA TEST" : (isTradeWealth ? "25% WORLD GDP" : (isFoodLang ? "CULTURE SHIFT" : "TIMELINE: 1526")), 38, 66);
      g.fillStyle = "#f8fafc"; g.font = "800 13px Arial";
      const rows = isEuropeFleet
        ? ["Fragmented Kingdoms", "Port Footholds Open", "Trade Competition", "Maratha vs Rajputs"]
        : (isTradeWealth
          ? ["Spice & Silk Boom", "Bengal Textile Hubs", "Gujarat Sea Trade", "Gold Reserves Surge"]
          : (isFoodLang
            ? ["No Persian Court Mix", "Sanskrit & Prakrit Rise", "Regional Cuisines", "Temple Patronage"]
            : ["Khyber Pass Halted", "Lodi Sultanate Holds", "Rajputana Coalition", "Chola / Deccan Free"]));
      rows.forEach((lbl, ri) => {
        const y0 = 104 + ri * 62;
        g.fillStyle = "#1e293b"; g.fillRect(36, y0, 196, 44);
        g.fillStyle = "#f59e0b"; g.fillRect(36, y0, 6, 44);
        g.fillStyle = "#f1f5f9"; g.font = "700 13px Arial"; g.fillText(lbl, 52, y0 + 27);
      });
      // Year counter bottom left
      const yr = isInvasionHalt ? 1526 : Math.round(1526 + p * 231);
      g.fillStyle = "#fbbf24"; g.font = "900 32px Impact, Arial";
      g.fillText(`${yr} AD`, 38, 392);
    },
  });

  eng.animObjs.push({ kind: "historyFlagAnim", markerPins, fleetMini });
}


export function buildHeritageMonumentSet(eng, h, opts = {}) {
  const { THREE, makeCanvasTex, makeBevelBox } = h;
  const txt = (opts.txt || "").toLowerCase();
  const isTajVanish = /\b(taj|mahal|red fort|humayun|never built|no taj|vanish|disappear|missing|monument)\b/.test(txt);
  const isFortressDefense = !isTajVanish && /\b(fortress\w*|maratha|moderniz\w*|colonial\w*|cannon|bastion|shield|halt)\b/.test(txt);

  eng.scene.fog = new THREE.FogExp2(isTajVanish ? 0x1e293b : (isFortressDefense ? 0x7c2d12 : 0xfde68a), 0.007);
  if (typeof eng._addSkyDome === "function") {
    if (isTajVanish) eng._addSkyDome("#0f172a", "#1e3a8a", "#93c5fd", false, true);
    else if (isFortressDefense) eng._addSkyDome("#1e3a8a", "#c2410c", "#fde68a", false, true);
    else eng._addSkyDome("#0369a1", "#f59e0b", "#fef3c7", false, true);
  } else {
    eng.scene.background = new THREE.Color(isTajVanish ? 0x1e3a8a : 0xf59e0b);
  }
  eng.hemi.color.setHex(0xfffbeb); eng.hemi.groundColor.setHex(0x78350f); eng.hemi.intensity = 1.1;
  eng.keyLight.color.setHex(0xfffbeb); eng.keyLight.intensity = 1.65;
  eng.spotPool.color.setHex(0xfef08a); eng.spotPool.intensity = 14;

  // Rich sandstone & ivory inlaid courtyard floor (high tonal contrast with pool & white rim)
  const tileTex = makeCanvasTex(512, 512, (g, w, h2) => {
    g.fillStyle = isFortressDefense ? "#9ca3af" : "#e5d5bc"; g.fillRect(0, 0, w, h2);
    g.strokeStyle = isFortressDefense ? "#475569" : "#92400e"; g.lineWidth = 3;
    for (let y = 0; y <= h2; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h2); g.stroke(); }
    g.fillStyle = isFortressDefense ? "rgba(51,65,85,0.18)" : "rgba(180,83,9,0.16)";
    for (let r = 0; r < 8; r += 2) for (let c = 0; c < 8; c += 2) g.fillRect(c * 64 + 6, r * 64 + 6, 52, 52);
  }, 5, 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.42 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; eng.setGroup.add(floor);

  // Turquoise central Charbagh reflection pool with animated specular water shimmer lines
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xfefcf8, roughness: 0.30 });
  const rimL = new THREE.Mesh(makeBevelBox(0.22, 0.14, 3.6, 0.02), rimMat); rimL.position.set(-1.35, 0.06, -2.55);
  const rimR = new THREE.Mesh(makeBevelBox(0.22, 0.14, 3.6, 0.02), rimMat); rimR.position.set(1.35, 0.06, -2.55);
  const rimF = new THREE.Mesh(makeBevelBox(2.92, 0.14, 0.22, 0.02), rimMat); rimF.position.set(0, 0.06, -0.82);
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.55, roughness: 0.15, transparent: true, opacity: 0.90 });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.48, 3.35), waterMat);
  pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.02, -2.55);
  eng.setGroup.add(rimL, rimR, rimF, pool);
  const poolRipples = [];
  for (let ri = 0; ri < 3; ri++) {
    const rip = new THREE.Mesh(new THREE.PlaneGeometry(1.65 - ri * 0.25, 0.06), new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55 }));
    rip.rotation.x = -Math.PI / 2; rip.position.set(0, 0.028, -1.65 - ri * 0.65);
    eng.setGroup.add(rip);
    poolRipples.push(rip);
  }

  // Carved sandstone foreground flanking colonnade arches
  const sandstone = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.58 });
  const creamStone = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.42 });
  const basalt = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });
  const archVoid = new THREE.MeshBasicMaterial({ color: 0x1c1917 });
  for (const cx of [-2.05, 2.05]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 3.4, 12), isFortressDefense ? basalt : sandstone);
    col.position.set(cx, 1.7, -1.65); col.castShadow = true;
    const base = new THREE.Mesh(makeBevelBox(0.56, 0.30, 0.56, 0.03), isFortressDefense ? basalt : sandstone);
    base.position.set(cx, 0.15, -1.65);
    const domelet = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), isFortressDefense ? sandstone : creamStone);
    domelet.position.set(cx, 3.52, -1.65);
    eng.setGroup.add(col, base, domelet);
  }

  let holoGroup = null;
  let holoRing = null;
  let flagMesh = null;
  let flagMesh2 = null;
  if (isTajVanish) {
    // Glowing holographic wireframe Taj Mahal with vertical hologram scan ring!
    const tajGroup = new THREE.Group();
    tajGroup.position.set(0, 0.1, -4.35);
    const holoMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.78 });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.45, 2.4), holoMat); plinth.position.y = 0.22;
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.35, 1.8), holoMat); body.position.y = 1.12;
    const mainDome = new THREE.Mesh(new THREE.SphereGeometry(0.76, 18, 14), holoMat); mainDome.position.y = 2.25;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 }));
    spire.position.y = 3.16;
    holoRing = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.035, 8, 42), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85 }));
    holoRing.rotation.x = Math.PI / 2; holoRing.position.y = 1.2;
    tajGroup.add(plinth, body, mainDome, spire, holoRing);
    for (const [mx, mz] of [[-1.55, 0.85], [1.55, 0.85], [-1.55, -0.85], [1.55, -0.85]]) {
      const min = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 1.95, 10), holoMat);
      min.position.set(mx, 1.25, mz);
      const topC = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), holoMat);
      topC.position.set(mx, 2.28, mz);
      tajGroup.add(min, topC);
    }
    eng.setGroup.add(tajGroup);
    holoGroup = { group: tajGroup, mat: holoMat, spireMat: spire.material };
  } else if (isFortressDefense) {
    // Distinct Maratha Basalt Coastal Sea-Fortress: Battlements, Corner Bastions, Brass Cannons & Saffron Banners!
    const fortGrp = new THREE.Group();
    fortGrp.position.set(0, 0.02, -4.35);
    const wallStone = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 });
    const trimStone = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55 });
    const brassCan = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });
    const mainWall = new THREE.Mesh(makeBevelBox(3.6, 1.85, 1.35, 0.04), wallStone); mainWall.position.y = 0.92;
    const gate = new THREE.Mesh(makeBevelBox(0.86, 1.15, 0.22, 0.03), archVoid); gate.position.set(0, 0.58, 0.62);
    const gateTrim = new THREE.Mesh(makeBevelBox(1.06, 1.28, 0.16, 0.03), sandstone); gateTrim.position.set(0, 0.64, 0.58);
    fortGrp.add(mainWall, gateTrim, gate);
    for (let bx = -1.55; bx <= 1.56; bx += 0.62) {
      const merlon = new THREE.Mesh(makeBevelBox(0.34, 0.34, 0.26, 0.02), trimStone);
      merlon.position.set(bx, 2.02, 0.52); fortGrp.add(merlon);
    }
    for (const bx of [-1.88, 1.88]) {
      const bastion = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.64, 2.35, 10), wallStone);
      bastion.position.set(bx, 1.18, 0.25);
      const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.54, 0.22, 10), sandstone);
      topCap.position.set(bx, 2.40, 0.25);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.72, 10), brassCan);
      barrel.rotation.x = Math.PI / 2 - 0.12; barrel.position.set(bx * 0.85, 2.12, 0.78);
      fortGrp.add(bastion, topCap, barrel);
    }
    const mastMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.8 });
    const fMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.38 });
    const mL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.25, 8), mastMat); mL.position.set(-1.88, 3.05, 0.25);
    const fL = new THREE.Mesh(makeBevelBox(0.68, 0.30, 0.02, 0.005), fMat); fL.position.set(-1.54, 3.45, 0.25);
    const mR = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.25, 8), mastMat); mR.position.set(1.88, 3.05, 0.25);
    const fR = new THREE.Mesh(makeBevelBox(0.68, 0.30, 0.02, 0.005), fMat); fR.position.set(2.22, 3.45, 0.25);
    // Luminous defensive shield arc in front of fort gate
    const shieldArc = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.04, 10, 40, Math.PI), new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.65 }));
    shieldArc.position.set(0, 0.35, 0.92);
    fortGrp.add(mL, fL, mR, fR, shieldArc);
    eng.setGroup.add(fortGrp);
    flagMesh = fL; flagMesh2 = fR;
  } else {
    // Sculpted Rajput / Chola Palace-Temple: Arched colonnade portals, corner chhatri domes & ribbed shikhara!
    const palaceGrp = new THREE.Group();
    palaceGrp.position.set(0, 0.05, -4.35);
    const goldMetal = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.22 });
    const basePlinth = new THREE.Mesh(makeBevelBox(3.9, 0.44, 2.2, 0.04), sandstone); basePlinth.position.y = 0.22;
    const tier1 = new THREE.Mesh(makeBevelBox(2.85, 1.22, 1.65, 0.03), creamStone); tier1.position.y = 1.05;
    const cornice = new THREE.Mesh(makeBevelBox(3.05, 0.12, 1.82, 0.02), sandstone); cornice.position.y = 1.70;
    palaceGrp.add(basePlinth, tier1, cornice);
    // Arched facade portals + carved pillars across ground tier
    for (const ax of [-0.78, 0, 0.78]) {
      const arch = new THREE.Mesh(makeBevelBox(0.46, 0.72, 0.14, 0.04), archVoid); arch.position.set(ax, 0.88, 0.80);
      const aDome = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.14, 12), archVoid);
      aDome.rotation.x = Math.PI / 2; aDome.position.set(ax, 1.24, 0.80);
      palaceGrp.add(arch, aDome);
    }
    for (const px of [-1.22, -0.40, 0.40, 1.22]) {
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.22, 10), sandstone);
      pil.position.set(px, 1.05, 0.86); palaceGrp.add(pil);
    }
    // 4 Corner Chhatri domed pavilions on terrace!
    for (const cx of [-1.12, 1.12]) {
      const cBase = new THREE.Mesh(makeBevelBox(0.48, 0.48, 0.48, 0.02), creamStone); cBase.position.set(cx, 1.98, 0.48);
      const cDome = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), goldMetal); cDome.position.set(cx, 2.34, 0.48);
      palaceGrp.add(cBase, cDome);
    }
    const tier2 = new THREE.Mesh(makeBevelBox(1.55, 0.76, 1.15, 0.03), sandstone); tier2.position.y = 2.12;
    const shikhara = new THREE.Mesh(new THREE.ConeGeometry(0.76, 1.28, 8), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.25 }));
    shikhara.rotation.y = Math.PI / 8; shikhara.position.y = 3.12;
    const kalash = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), goldMetal); kalash.position.y = 3.82;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.85, 8), goldMetal); mast.position.set(0, 4.20, 0);
    const flag = new THREE.Mesh(makeBevelBox(0.62, 0.28, 0.02, 0.005), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.35 }));
    flag.position.set(0.31, 4.48, 0);
    palaceGrp.add(tier2, shikhara, kalash, mast, flag);
    eng.setGroup.add(palaceGrp);
    flagMesh = flag;
  }

  eng.animObjs.push({ kind: "heritageAnim", holoGroup, holoRing, flagMesh, flagMesh2, waterMat, poolRipples });
}
