// Interactive 3D Bruno-Simon-inspired CreatorForge Studio Island (Obsidian / Violet / Cyan / Emerald)
import * as THREE from "/vendor/three/three.module.min.js";

function makeCanvasLabel(text, subtext, bg, border, accent) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 176;
  const g = c.getContext("2d");
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(8, 8, 496, 160, 26);
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = border;
  g.stroke();

  g.fillStyle = accent;
  g.font = "800 54px Inter, Segoe UI, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 256, subtext ? 72 : 90);

  if (subtext) {
    g.fillStyle = "#d4d4d8";
    g.font = "600 28px Inter, Segoe UI, sans-serif";
    g.fillText(subtext, 256, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFloorTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext("2d");
  g.fillStyle = "#0b0b16";
  g.fillRect(0, 0, 1024, 1024);

  // Subtle diagonal architectural sheen
  const rg = g.createRadialGradient(512, 512, 60, 512, 512, 520);
  rg.addColorStop(0, "rgba(139, 92, 246, 0.16)");
  rg.addColorStop(0.55, "rgba(34, 211, 238, 0.06)");
  rg.addColorStop(1, "rgba(5, 5, 10, 0)");
  g.fillStyle = rg;
  g.fillRect(0, 0, 1024, 1024);

  // Fine grid
  g.strokeStyle = "rgba(167, 139, 250, 0.12)";
  g.lineWidth = 1.5;
  for (let i = 0; i <= 1024; i += 64) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 1024); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(1024, i); g.stroke();
  }
  // Major grid
  g.strokeStyle = "rgba(34, 211, 238, 0.2)";
  g.lineWidth = 2.5;
  for (let i = 0; i <= 1024; i += 256) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 1024); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(1024, i); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function initCreatorWorld(canvas, ui = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
  } catch (err) {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070712);
  scene.fog = new THREE.FogExp2(0x070712, 0.0175);

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 160);
  camera.position.set(14, 15.5, 18);

  // Studio 3-point obsidian lighting
  const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e1b4b, 0.95);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xfff7ed, 2.2);
  key.position.set(16, 26, 14);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 4;
  key.shadow.camera.far = 70;
  const sd = 24;
  key.shadow.camera.left = -sd;
  key.shadow.camera.right = sd;
  key.shadow.camera.top = sd;
  key.shadow.camera.bottom = -sd;
  key.shadow.bias = -0.0006;
  scene.add(key);

  const rimViolet = new THREE.PointLight(0xa78bfa, 26, 48, 1.5);
  rimViolet.position.set(-14, 9, -12);
  scene.add(rimViolet);

  const rimCyan = new THREE.PointLight(0x22d3ee, 20, 44, 1.5);
  rimCyan.position.set(15, 7, -8);
  scene.add(rimCyan);

  // Main floating studio island
  const WORLD_HALF = 20.5;
  const floorTex = makeFloorTexture();
  const island = new THREE.Mesh(
    new THREE.BoxGeometry(44, 1.6, 44),
    [
      new THREE.MeshStandardMaterial({ color: 0x18182a, roughness: 0.5, metalness: 0.4 }),
      new THREE.MeshStandardMaterial({ color: 0x18182a, roughness: 0.5, metalness: 0.4 }),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.34, metalness: 0.38 }),
      new THREE.MeshStandardMaterial({ color: 0x090914, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0x18182a, roughness: 0.5, metalness: 0.4 }),
      new THREE.MeshStandardMaterial({ color: 0x18182a, roughness: 0.5, metalness: 0.4 }),
    ]
  );
  island.position.y = -0.8;
  island.receiveShadow = true;
  scene.add(island);

  // Glowing perimeter neon rim
  const rimGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(44.2, 0.14, 44.2));
  const rimLine = new THREE.LineSegments(rimGeo, new THREE.LineBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.65 }));
  rimLine.position.y = 0.02;
  scene.add(rimLine);

  // Smooth jump ramp near center-east
  const rampGrp = new THREE.Group();
  const rampMesh = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.28, 6.2),
    new THREE.MeshStandardMaterial({ color: 0x1e1b4b, emissive: 0x312e81, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.5 })
  );
  rampMesh.rotation.x = -0.20;
  rampMesh.position.set(0, 0.48, 0);
  rampMesh.receiveShadow = true;
  rampMesh.castShadow = true;
  rampGrp.add(rampMesh);
  for (const sx of [-1.95, 1.95]) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.31, 6.2),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    );
    strip.rotation.x = -0.20;
    strip.position.set(sx, 0.50, 0);
    rampGrp.add(strip);
  }
  rampGrp.position.set(7.2, 0, 2.5);
  scene.add(rampGrp);

  // Glowing center runway ring
  const centerRing = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 2.95, 64),
    new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.48, side: THREE.DoubleSide })
  );
  centerRing.rotation.x = -Math.PI / 2;
  centerRing.position.set(0, 0.02, 0);
  scene.add(centerRing);

  // 4 Interactive Studio Zones
  const zones = [
    {
      id: "studio",
      x: 10.5, z: -10.5, r: 4.1, color: 0x34d399,
      title: "STUDIO LAUNCH", sub: "1080x1920 Render • Click / Enter",
      actionLabel: "Open Studio Free →",
      href: "/?tab=animate",
    },
    {
      id: "byok",
      x: -10.5, z: -10.5, r: 4.1, color: 0xa78bfa,
      title: "BYOK VAULT", sub: "Kling • Runway • Replicate",
      actionLabel: "Connect Private Key →",
      href: "/?tab=animate&mode=byok",
    },
    {
      id: "cinema",
      x: -11.5, z: 7.5, r: 4.1, color: 0x22d3ee,
      title: "CINEMA 2.5D", sub: "Depth Anything V2 + DOF Bokeh",
      actionLabel: "Explore Engines ↓",
      href: "#engines",
    },
    {
      id: "demo",
      x: 10.5, z: 10.2, r: 4.1, color: 0xfbbf24,
      title: "DEMO REEL", sub: "Watch 0:43 Rendered Short",
      actionLabel: "Play 0:43 Demo Video",
      modeSwitch: "video",
    },
  ];

  const zoneVisuals = [];
  for (const z of zones) {
    const pad = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.05, 48),
      new THREE.MeshBasicMaterial({ color: z.color, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(z.x, 0.03, z.z);
    scene.add(pad);

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 48),
      new THREE.MeshBasicMaterial({ color: z.color, transparent: true, opacity: 0.08 })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(z.x, 0.02, z.z);
    scene.add(disc);

    // Signboard
    const colHex = "#" + z.color.toString(16).padStart(6, "0");
    const signTex = makeCanvasLabel(z.title, z.sub, "#0d0d1a", colHex, colHex);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 1.65, 0.16),
      new THREE.MeshStandardMaterial({ map: signTex, emissive: z.color, emissiveIntensity: 0.15, roughness: 0.3 })
    );
    sign.position.set(z.x, 4.35, z.z - 1.9);
    sign.castShadow = true;
    scene.add(sign);

    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 3.6, 12),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 })
    );
    post.position.set(z.x, 1.8, z.z - 1.9);
    scene.add(post);

    // Bespoke 3D landmark sculpture per zone
    const prop = new THREE.Group();
    prop.position.set(z.x, 1.35, z.z + 0.35);
    if (z.id === "studio") {
      // Miniature glowing CreatorForge Rocket
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 2.1, 20), new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.25, metalness: 0.2 }));
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.95, 20), new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.45 }));
      nose.position.y = 1.52;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.95, 16), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
      flame.rotation.x = Math.PI;
      flame.position.y = -1.35;
      prop.add(body, nose, flame);
    } else if (z.id === "byok") {
      // Floating Holographic Key Cube + Dual Orbital Rings
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), new THREE.MeshStandardMaterial({ color: 0xc4b5fd, emissive: 0x7c3aed, emissiveIntensity: 0.65, metalness: 0.8, roughness: 0.15 }));
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.06, 10, 48), new THREE.MeshBasicMaterial({ color: 0xa78bfa }));
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.04, 10, 48), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
      r2.rotation.x = Math.PI * 0.4;
      prop.add(core, r1, r2);
    } else if (z.id === "cinema") {
      // Layered Depth-Parallax Glass Frames
      for (let i = 0; i < 3; i++) {
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(2.1 - i * 0.35, 1.45 - i * 0.15, 0.10),
          new THREE.MeshStandardMaterial({ color: i === 1 ? 0x22d3ee : 0x38bdf8, transparent: true, opacity: 0.55 - i * 0.1, emissive: 0x0284c7, emissiveIntensity: 0.38, roughness: 0.12 })
        );
        frame.position.z = (i - 1) * 0.65;
        frame.position.y = i * 0.18;
        prop.add(frame);
      }
    } else {
      // Cinema Clapper / Play Prism
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.25, 0.25), new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0xf59e0b, emissiveIntensity: 0.2, roughness: 0.3, metalness: 0.5 }));
      const play = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.62, 3), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
      play.rotation.z = -Math.PI / 2;
      play.position.z = 0.22;
      prop.add(box, play);
    }
    scene.add(prop);
    zoneVisuals.push({ z, pad, disc, prop });
  }

  // Dynamic Physics Props: Domino row + scattered neon crates
  const dynProps = [];
  function buildDynamicProps() {
    for (const dp of dynProps) scene.remove(dp.mesh);
    dynProps.length = 0;

    // 7 glowing dominoes lined up straight ahead of spawn for instant joyful smashing!
    const domColors = [0xa78bfa, 0x22d3ee, 0x34d399, 0x8b5cf6, 0x38bdf8, 0x10b981, 0xfbbf24];
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 1.65, 1.05),
        new THREE.MeshStandardMaterial({ color: domColors[i], emissive: domColors[i], emissiveIntensity: 0.26, roughness: 0.25, metalness: 0.3 })
      );
      const px = -4.2;
      const pz = -1.2 - i * 1.35;
      m.position.set(px, 0.825, pz);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
      dynProps.push({
        mesh: m, x: px, y: 0.825, z: pz,
        vx: 0, vy: 0, vz: 0, rx: 0, rz: 0,
        vrx: 0, vrz: 0, radius: 0.58, fallen: false, baseH: 0.825, isDomino: true,
      });
    }

    // 14 bouncing glowing studio cubes & cylinders
    const spots = [
      [3.2, -3.5], [4.1, -3.5], [3.65, -4.4],
      [-6.8, 3.2], [-7.8, 2.4], [-6.2, 1.8],
      [2.2, 6.2], [3.3, 6.6], [2.8, 5.2],
      [-2.8, -8.5], [-1.6, -9.2], [0.0, -9.6], [1.6, -9.2], [2.8, -8.5],
    ];
    spots.forEach(([sx, sz], i) => {
      const col = domColors[i % domColors.length];
      const geo = i % 3 === 0 ? new THREE.DodecahedronGeometry(0.55) : new THREE.BoxGeometry(0.86, 0.86, 0.86);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.22, roughness: 0.28, metalness: 0.35 }));
      m.position.set(sx, 0.45, sz);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
      dynProps.push({
        mesh: m, x: sx, y: 0.45, z: sz,
        vx: 0, vy: 0, vz: 0, rx: 0, rz: 0,
        vrx: 0, vrz: 0, radius: 0.52, fallen: false, baseH: 0.45, isDomino: false,
      });
    });
  }
  buildDynamicProps();

  // Floating atmospheric studio stars/bokeh
  const starGeo = new THREE.BufferGeometry();
  const sCount = 180;
  const sPos = new Float32Array(sCount * 3);
  for (let i = 0; i < sCount; i++) {
    sPos[i * 3] = (Math.random() - 0.5) * 68;
    sPos[i * 3 + 1] = 2.0 + Math.random() * 18;
    sPos[i * 3 + 2] = (Math.random() - 0.5) * 68;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xc4b5fd, size: 0.24, transparent: true, opacity: 0.72 }));
  scene.add(stars);

  // Build Sleek Matte-White & Obsidian CreatorForge Director Rover
  const rover = new THREE.Group();
  const chassis = new THREE.Group();
  rover.add(chassis);

  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 0.56, 2.55),
    new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.22, metalness: 0.18 })
  );
  hull.position.y = 0.62;
  hull.castShadow = true;
  chassis.add(hull);

  const cab = new THREE.Mesh(
    new THREE.BoxGeometry(1.22, 0.50, 1.32),
    new THREE.MeshStandardMaterial({ color: 0x111120, roughness: 0.12, metalness: 0.7 })
  );
  cab.position.set(0, 1.10, 0.12);
  cab.castShadow = true;
  chassis.add(cab);

  // Roof cinema camera rig
  const camBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.30, 0.62),
    new THREE.MeshStandardMaterial({ color: 0x8b5cf6, emissive: 0x5b21b6, emissiveIntensity: 0.4, metalness: 0.5, roughness: 0.2 })
  );
  camBody.position.set(0, 1.54, 0.08);
  const camLens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 16), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
  camLens.rotation.x = Math.PI / 2;
  camLens.position.set(0, 1.54, -0.32);
  chassis.add(camBody, camLens);

  // Neon violet underglow strip
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.5 });
  const underGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.95), glowMat);
  underGlow.rotation.x = -Math.PI / 2;
  underGlow.position.y = 0.05;
  rover.add(underGlow);

  // Headlights (cyan) & brake lights (ruby)
  [-0.5, 0.5].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), new THREE.MeshBasicMaterial({ color: 0x67e8f9 }));
    hl.position.set(lx, 0.66, -1.30);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.08), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
    tl.position.set(lx, 0.66, 1.30);
    chassis.add(hl, tl);
  });

  // 4 Spinning Wheels
  const wheels = [];
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.5 });
  [[-0.86, -0.85], [0.86, -0.85], [-0.86, 0.85], [0.86, 0.85]].forEach(([wx, wz], idx) => {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.36, wz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 20), wheelMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.28, 12), hubMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(tire, hub);
    rover.add(wg);
    wheels.push({ grp: wg, isFront: idx < 2 });
  });

  scene.add(rover);

  // Boost exhaust particles
  const sparks = [];
  const spGeo = new THREE.SphereGeometry(0.13, 8, 8);
  for (let i = 0; i < 16; i++) {
    const sp = new THREE.Mesh(spGeo, new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x22d3ee : 0xa78bfa, transparent: true, opacity: 0 }));
    scene.add(sp);
    sparks.push({ mesh: sp, life: 0, vx: 0, vy: 0, vz: 0 });
  }
  let spIdx = 0;

  // Rover State
  const state = {
    x: 0, y: 0, z: 3.4,
    angle: 0.36, speed: 0, vy: 0, steer: 0,
    targetPt: null,
  };
  function resetAll() {
    state.x = 0; state.y = 0; state.z = 3.4;
    state.angle = 0.36; state.speed = 0; state.vy = 0; state.steer = 0;
    state.targetPt = null;
    buildDynamicProps();
  }

  // Input Handling
  const keys = {};
  const touchInput = { fwd: 0, turn: 0, boost: false };
  const onKeyDown = (e) => {
    const tag = (e.target && e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea") return;
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k) && isVisible) {
      e.preventDefault();
    }
    keys[k] = true;
    state.targetPt = null;
    if (k === "r") resetAll();
    if (k === "enter" && activeZone) activateZone(activeZone);
  };
  const onKeyUp = (e) => { keys[e.key.toLowerCase()] = false; };
  window.addEventListener("keydown", onKeyDown, { passive: false });
  window.addEventListener("keyup", onKeyUp);

  // Click/Tap ground to drive there
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  canvas.addEventListener("pointerdown", (e) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(groundPlane, hit)) {
      state.targetPt = {
        x: Math.max(-WORLD_HALF, Math.min(WORLD_HALF, hit.x)),
        z: Math.max(-WORLD_HALF, Math.min(WORLD_HALF, hit.z)),
      };
    }
  });

  let activeZone = null;
  function activateZone(z) {
    if (!z) return;
    if (z.modeSwitch && ui.onModeSwitch) ui.onModeSwitch(z.modeSwitch);
    else if (z.href) {
      if (z.href.startsWith("#")) document.querySelector(z.href)?.scrollIntoView({ behavior: "smooth" });
      else window.location.href = z.href;
    }
  }

  // Sizing
  function resize() {
    const w = canvas.clientWidth || canvas.parentElement?.clientWidth || 960;
    const h = canvas.clientHeight || canvas.parentElement?.clientHeight || 540;
    renderer.setSize(w, h, false);
    camera.aspect = Math.max(0.5, w / Math.max(1, h));
    camera.updateProjectionMatrix();
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas.parentElement || canvas);

  let isVisible = true;
  const io = new IntersectionObserver((entries) => {
    isVisible = entries[0]?.isIntersecting ?? true;
  }, { threshold: 0.05 });
  io.observe(canvas);

  let last = performance.now();
  let tAccum = 0;
  let rafId = 0;

  function rampHeightAt(x, z) {
    const lx = x - 7.2;
    const lz = z - 2.5;
    if (Math.abs(lx) < 2.2 && Math.abs(lz) < 3.1) {
      return Math.max(0, (3.1 - lz) / 6.2) * 1.24;
    }
    return 0;
  }

  function step(now) {
    rafId = requestAnimationFrame(step);
    if (!isVisible || document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tAccum += dt;

    // Controls
    let throttle = ((keys.w || keys.arrowup) ? 1 : 0) - ((keys.s || keys.arrowdown) ? 1 : 0) + touchInput.fwd;
    let turn = ((keys.a || keys.arrowleft) ? 1 : 0) - ((keys.d || keys.arrowright) ? 1 : 0) + touchInput.turn;
    const boost = Boolean(keys[" "] || touchInput.boost);

    // Smooth click-to-drive steering
    if (throttle === 0 && turn === 0 && state.targetPt) {
      const dx = state.targetPt.x - state.x;
      const dz = state.targetPt.z - state.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.9) {
        const desired = Math.atan2(-dx, -dz);
        let diff = desired - state.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        turn = Math.max(-1, Math.min(1, diff * 2.2));
        throttle = Math.abs(diff) < 1.2 ? 0.85 : 0.35;
      } else {
        state.targetPt = null;
      }
    }

    const maxSpd = boost ? 16.5 : 10.6;
    const accel = boost ? 26 : 16;
    if (Math.abs(throttle) > 0.01) {
      state.speed += Math.sign(throttle) * accel * dt;
    } else {
      state.speed *= Math.pow(0.05, dt);
    }
    state.speed = Math.max(-maxSpd * 0.65, Math.min(maxSpd, state.speed));
    state.steer += (turn - state.steer) * Math.min(1, dt * 10);

    if (Math.abs(state.speed) > 0.15) {
      const dir = state.speed >= 0 ? 1 : -1;
      state.angle += state.steer * 2.35 * dir * Math.min(1, Math.abs(state.speed) / 4.2) * dt;
    }

    const fx = -Math.sin(state.angle);
    const fz = -Math.cos(state.angle);
    state.x += fx * state.speed * dt;
    state.z += fz * state.speed * dt;

    // Island boundary soft bounce
    if (state.x < -WORLD_HALF) { state.x = -WORLD_HALF; state.speed *= -0.35; }
    if (state.x > WORLD_HALF) { state.x = WORLD_HALF; state.speed *= -0.35; }
    if (state.z < -WORLD_HALF) { state.z = -WORLD_HALF; state.speed *= -0.35; }
    if (state.z > WORLD_HALF) { state.z = WORLD_HALF; state.speed *= -0.35; }

    // Simple ramp gravity
    const rh = rampHeightAt(state.x, state.z);
    if (state.y <= rh + 0.05 && state.vy <= 0) {
      const slopeBoost = rh > state.y + 0.04 ? Math.abs(state.speed) * 0.18 : 0;
      state.y = rh;
      state.vy = slopeBoost;
    } else {
      state.vy -= 18 * dt;
      state.y = Math.max(0, state.y + state.vy * dt);
    }

    rover.position.set(state.x, state.y, state.z);
    rover.rotation.y = state.angle;
    chassis.rotation.x = THREE.MathUtils.clamp(-throttle * 0.055 + (state.y > 0.05 ? -state.vy * 0.03 : 0), -0.22, 0.22);
    chassis.rotation.z = THREE.MathUtils.clamp(state.steer * state.speed * 0.008, -0.14, 0.14);
    wheels.forEach((w) => {
      if (w.isFront) w.grp.rotation.y = state.steer * 0.42;
      w.grp.children.forEach((ch) => { ch.rotation.x -= state.speed * dt * 2.1; });
    });

    // Boost particles
    if ((boost || Math.abs(state.speed) > 9.5) && Math.random() < 0.75) {
      const s = sparks[spIdx++ % sparks.length];
      s.life = 0.45;
      s.mesh.position.set(state.x - fx * 1.35 + (Math.random() - 0.5) * 0.5, state.y + 0.35, state.z - fz * 1.35 + (Math.random() - 0.5) * 0.5);
      s.vx = -fx * 2.5 + (Math.random() - 0.5) * 1.5;
      s.vy = 1.2 + Math.random() * 1.4;
      s.vz = -fz * 2.5 + (Math.random() - 0.5) * 1.5;
    }
    for (const s of sparks) {
      if (s.life > 0) {
        s.life -= dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.material.opacity = Math.max(0, s.life * 2.0);
        s.mesh.scale.setScalar(0.6 + (0.45 - s.life) * 2.2);
      }
    }

    // Dynamic props collision & domino chain
    for (let i = 0; i < dynProps.length; i++) {
      const p = dynProps[i];
      const dx = p.x - state.x;
      const dz = p.z - state.z;
      const dist = Math.hypot(dx, dz);
      const minD = p.radius + 1.05;
      if (dist < minD && dist > 0.001) {
        const nx = dx / dist;
        const nz = dz / dist;
        const push = Math.max(4.5, Math.abs(state.speed) * 1.15);
        p.vx += nx * push * 0.55;
        p.vz += nz * push * 0.55;
        p.vy = Math.max(p.vy, 2.2 + Math.abs(state.speed) * 0.14);
        p.vrx += nz * push * 0.55;
        p.vrz -= nx * push * 0.55;
        p.x += nx * (minD - dist) * 0.8;
        p.z += nz * (minD - dist) * 0.8;
        if (p.isDomino) p.fallen = true;
      }

      // Domino / prop-to-prop impulse
      for (let j = i + 1; j < dynProps.length; j++) {
        const q = dynProps[j];
        const px = q.x - p.x;
        const pz = q.z - p.z;
        const d2 = Math.hypot(px, pz);
        if (d2 < p.radius + q.radius && d2 > 0.001) {
          const nx = px / d2;
          const nz = pz / d2;
          const ov = (p.radius + q.radius - d2) * 0.5;
          p.x -= nx * ov; p.z -= nz * ov;
          q.x += nx * ov; q.z += nz * ov;
          const rvx = p.vx - q.vx;
          const rvz = p.vz - q.vz;
          const vn = rvx * nx + rvz * nz;
          if (vn > 0) {
            p.vx -= nx * vn * 0.72; p.vz -= nz * vn * 0.72;
            q.vx += nx * vn * 0.72; q.vz += nz * vn * 0.72;
            if (p.isDomino && q.isDomino) {
              q.vrx += nz * 2.8; q.fallen = true;
            }
          }
        }
      }

      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.vx *= Math.pow(0.18, dt);
      p.vz *= Math.pow(0.18, dt);
      p.vy -= 16 * dt;
      p.y += p.vy * dt;
      const floorY = p.isDomino && p.fallen ? 0.24 : p.baseH;
      if (p.y < floorY) { p.y = floorY; p.vy = -p.vy * 0.28; if (Math.abs(p.vy) < 0.35) p.vy = 0; }
      p.x = Math.max(-WORLD_HALF, Math.min(WORLD_HALF, p.x));
      p.z = Math.max(-WORLD_HALF, Math.min(WORLD_HALF, p.z));
      p.rx += p.vrx * dt;
      p.rz += p.vrz * dt;
      p.vrx *= Math.pow(0.24, dt);
      p.vrz *= Math.pow(0.24, dt);
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.rotation.set(p.rx, 0, p.rz);
    }

    // Animate studio landmark sculptures & check active zone proximity
    let found = null;
    for (const zv of zoneVisuals) {
      zv.prop.position.y = 1.45 + Math.sin(tAccum * 1.9 + zv.z.x) * 0.18;
      zv.prop.rotation.y += dt * (zv.z.id === "byok" ? 0.9 : 0.45);
      const dist = Math.hypot(state.x - zv.z.x, state.z - zv.z.z);
      const inside = dist < zv.z.r;
      zv.disc.material.opacity = inside ? 0.24 : 0.08 + Math.sin(tAccum * 2.5 + zv.z.z) * 0.025;
      zv.pad.scale.setScalar(inside ? 1.07 + Math.sin(tAccum * 6) * 0.03 : 1.0);
      if (inside) found = zv.z;
    }
    if (found !== activeZone) {
      activeZone = found;
      if (ui.onZoneChange) ui.onZoneChange(activeZone);
    }

    stars.rotation.y += dt * 0.018;
    centerRing.rotation.z += dt * 0.12;

    // Smooth Bruno-Simon isometric chase camera
    const camGoalX = state.x + 12.2;
    const camGoalY = state.y + 15.6;
    const camGoalZ = state.z + 18.2;
    camera.position.x += (camGoalX - camera.position.x) * Math.min(1, dt * 4.2);
    camera.position.y += (camGoalY - camera.position.y) * Math.min(1, dt * 4.2);
    camera.position.z += (camGoalZ - camera.position.z) * Math.min(1, dt * 4.2);
    camera.lookAt(state.x, state.y + 0.85, state.z - 0.6);

    renderer.render(scene, camera);
  }
  rafId = requestAnimationFrame(step);

  return {
    reset: resetAll,
    triggerActive: () => activateZone(activeZone),
    setTouch: (patch) => Object.assign(touchInput, patch),
    dispose: () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      renderer.dispose();
    },
  };
}
