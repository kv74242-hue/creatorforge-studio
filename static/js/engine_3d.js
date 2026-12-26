// Claude-Level Zach D. Films 3D Explainer Engine
// Features: PMREM studio reflections, procedural PBR textures, lathed 3D humans with jointed limbs,
// UnrealBloomPass + film grain/vignette postprocessing, red force-ripple shockwaves & sparks.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

function makeNoiseCanvas(size, fn) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  fn(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function buildProceduralTextures() {
  const steelRough = makeNoiseCanvas(256, (g, S) => {
    g.fillStyle = "#8a8a8a"; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 350; i++) {
      const x = (i * 73) % S, y = (i * 137) % S, l = 10 + (i % 24);
      g.strokeStyle = i % 2 ? "rgba(230,230,235,0.22)" : "rgba(30,30,35,0.22)";
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (i % 5) - 2); g.stroke();
    }
  });
  const kevlarWeave = makeNoiseCanvas(128, (g, S) => {
    g.fillStyle = "#2b3340"; g.fillRect(0, 0, S, S);
    const step = 16;
    for (let y = 0; y < S; y += step) {
      for (let x = 0; x < S; x += step) {
        const alt = ((x + y) / step) % 2 === 0;
        g.fillStyle = alt ? "#384354" : "#1e242e";
        g.fillRect(x + 1, y + 1, step - 2, step - 2);
      }
    }
  });
  kevlarWeave.repeat.set(4, 4);
  return { steelRough, kevlarWeave };
}

function createLathedTorsoGeo() {
  const keys = [
    [-0.16, 0.145], [-0.08, 0.165], [0.0, 0.158], [0.10, 0.148],
    [0.20, 0.165], [0.32, 0.192], [0.44, 0.185], [0.51, 0.152], [0.56, 0.095], [0.59, 0.055],
  ];
  const pts = keys.map(([y, r]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, 36);
  geo.scale(1.14, 1.0, 0.68);
  geo.computeVertexNormals();
  return geo;
}

const RIPPLE_NOISE = `
float h3(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;

function createSurfaceRippleOverlay(targetMesh) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uCenter: { value: new THREE.Vector3(0, 0, 0.12) },
      uRadius: { value: 0.0 },
      uAmp: { value: 1.0 },
      uTime: { value: 0.0 },
      uRings: { value: 130.0 },
    },
    vertexShader: "varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: RIPPLE_NOISE + `
      uniform vec3 uCenter; uniform float uRadius, uAmp, uTime, uRings; varying vec3 vPos;
      void main(){
        float d = distance(vPos, uCenter);
        float front = 1.0 - smoothstep(uRadius*0.72, max(uRadius, 0.01), d);
        float wob = n3(vPos*26.0)*0.015;
        float rings = pow(0.5 + 0.5*sin((d + wob)*uRings - uTime*10.0), 6.0);
        float core = exp(-d*d / 0.0035);
        float a = clamp((rings*0.85)*front*uAmp + core*uAmp, 0.0, 1.0);
        vec3 c = mix(vec3(0.95, 0.06, 0.08), vec3(1.0, 0.52, 0.45), core*0.65 + rings*0.25);
        gl_FragColor = vec4(c*(1.0 + core*0.9), a*0.92);
      }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  const m = new THREE.Mesh(targetMesh.geometry, mat);
  m.renderOrder = 6;
  targetMesh.add(m);
  return m;
}

const SKY_FRAG = `
  uniform vec3 top, mid, horizon, bottom; varying vec3 vP;
  void main(){
    float y = normalize(vP).y;
    vec3 c = y > 0.0
      ? mix(mix(horizon, mid, smoothstep(0.0, 0.15, y)), top, smoothstep(0.15, 0.75, y))
      : mix(horizon, bottom, smoothstep(0.0, -0.1, y));
    gl_FragColor = vec4(c, 1.0);
  }`;

export class Zach3DEngine {
  constructor(canvas, W, H) {
    this.W = W;
    this.H = H;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W, H, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.90;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 100);
    this.tex = buildProceduralTextures();
    this.torsoGeo = createLathedTorsoGeo();
    this._buildStudioEnv();
    this._buildStage();
    this._buildPost();

    this.setGroup = new THREE.Group();
    this.actorGroup = new THREE.Group();
    this.propGroup = new THREE.Group();
    this.scene.add(this.setGroup, this.actorGroup, this.propGroup);
    this._currentKey = "";
  }

  _buildStudioEnv() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(
      new THREE.SphereGeometry(20, 24, 12),
      new THREE.MeshBasicMaterial({ color: 0xb7c8dc, side: THREE.BackSide })
    );
    envScene.add(envSky);
    const addPanel = (w, h, pos, inten) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(inten, inten, inten), side: THREE.DoubleSide })
      );
      m.position.set(...pos); m.lookAt(0, 0, 0); envScene.add(m);
    };
    addPanel(8, 4, [-6, 8, 6], 2.8);
    addPanel(4, 10, [8, 4, -3], 1.6);
    addPanel(10, 3, [0, 5, -8], 1.1);
    this.scene.environment = pmrem.fromScene(envScene, 0.03).texture;
    this.scene.environmentIntensity = 0.62;
    pmrem.dispose();
  }

  _buildStage() {
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(0x2563eb) },
        mid: { value: new THREE.Color(0x5b9fea) },
        horizon: { value: new THREE.Color(0x9ccbf6) },
        bottom: { value: new THREE.Color(0xc7dff7) },
      },
      vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: SKY_FRAG,
    });
    this.skyMat = skyMat;
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(55, 32, 16), skyMat);
    this.scene.add(this.skyMesh);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(50, 50),
      new THREE.MeshStandardMaterial({ color: 0xb0c2d8, roughness: 0.85, metalness: 0.05 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.ground = ground;
    this.scene.add(ground);

    this.scene.fog = new THREE.FogExp2(0x93c5fd, 0.036);

    const pCount = 55;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 7.5;
      pPos[i * 3 + 1] = 0.25 + (((i * 41) % 100) / 100) * 3.4;
      pPos[i * 3 + 2] = (((i * 59) % 100) / 100 - 0.5) * 5.0 - 0.5;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    this.motes = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.028, transparent: true, opacity: 0.45, depthWrite: false })
    );
    this.scene.add(this.motes);

    this.scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x475569, 0.58));
    const key = new THREE.DirectionalLight(0xfff5e4, 1.65);
    key.position.set(-4, 7, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -4; key.shadow.camera.right = 4;
    key.shadow.camera.top = 4; key.shadow.camera.bottom = -4;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xcfe4ff, 1.15);
    rim.position.set(4, 3.5, -5);
    this.scene.add(rim);
  }

  _buildPost() {
    const msaaSamples = Math.min(4, this.renderer.capabilities.maxSamples || 0);
    const rt = new THREE.WebGLRenderTarget(this.W, this.H, { type: THREE.HalfFloatType, samples: msaaSamples });
    this.composer = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(this.W, this.H), 0.16, 0.4, 1.55);
    this.grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.24 }, uAspect: { value: this.W / this.H } },
      vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVig, uAspect; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime*7.13) * 43758.5453); }
        void main(){
          vec4 c = texture2D(tDiffuse, vUv);
          vec2 q = vUv - 0.5; q.x *= uAspect;
          c.rgb *= 1.0 - uVig * smoothstep(0.22, 0.68, length(q));
          c.rgb += (h(vUv * 960.0) - 0.5) * 0.014;
          gl_FragColor = c;
        }`,
    });
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.grade);
  }

  _makeJointedLimb(r, len1, len2, mat, bootMat) {
    const root = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(r, len1, 6, 12), mat);
    upper.position.y = -len1 / 2; upper.castShadow = true;
    const joint = new THREE.Group(); joint.position.y = -len1;
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.88, len2, 6, 12), bootMat || mat);
    lower.position.y = -len2 / 2; lower.castShadow = true;
    joint.add(lower);
    root.add(upper, joint);
    return { root, joint };
  }

  _makeHuman(shirtHex, emotion, skinHex, hairHex = 0x261a12) {
    const g = new THREE.Group();
    const skinMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(skinHex || "#f0c9a6"), roughness: 0.5, sheen: 0.55, sheenColor: new THREE.Color(0xffd2b8), clearcoat: 0.06,
    });
    const suitMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(shirtHex || "#2563eb"), roughness: 0.68 });
    const trouserMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.85 });

    // Jointed Legs
    const lLeg = this._makeJointedLimb(0.065, 0.30, 0.28, trouserMat, trouserMat);
    lLeg.root.position.set(-0.105, 0.68, 0);
    const rLeg = this._makeJointedLimb(0.065, 0.30, 0.28, trouserMat, trouserMat);
    rLeg.root.position.set(0.105, 0.68, 0);
    for (const lg of [lLeg, rLeg]) {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.19), shoeMat);
      shoe.position.set(0, -0.32, 0.04); shoe.castShadow = true;
      lg.joint.add(shoe);
      g.add(lg.root);
    }

    // Smooth pelvis + belt + neck to eliminate capsule/lathe seams & Z-fighting
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.132, 0.16, 18), trouserMat);
    pelvis.position.set(0, 0.72, 0); pelvis.scale.set(1.04, 1, 0.68); pelvis.castShadow = true;
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.178, 0.06, 18), beltMat);
    belt.position.set(0, 0.815, 0); belt.scale.set(1.08, 1, 0.74);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.08, 0.16, 16), skinMat);
    neck.position.set(0, 1.44, 0); neck.castShadow = true;
    g.add(pelvis, belt, neck);

    // Lathed Anatomical Torso
    const torso = new THREE.Mesh(this.torsoGeo, suitMat);
    torso.position.set(0, 0.835, 0);
    torso.castShadow = true; torso.receiveShadow = true;
    g.add(torso);

    // Jointed Arms + Smooth Shoulder Caps + Hands
    const lArm = this._makeJointedLimb(0.056, 0.23, 0.21, suitMat, skinMat);
    lArm.root.position.set(-0.205, 1.32, 0);
    const rArm = this._makeJointedLimb(0.056, 0.23, 0.21, suitMat, skinMat);
    rArm.root.position.set(0.205, 1.32, 0);
    for (const ar of [lArm, rArm]) {
      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 12), suitMat);
      ar.root.add(deltoid);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), skinMat);
      hand.position.set(0, -0.22, 0); hand.castShadow = true;
      ar.joint.add(hand);
      g.add(ar.root);
    }

    // Head with Hair, Ears, Sclera, Irises, Blink Lids, Brows & Expressive Mouth
    const head = new THREE.Group();
    head.position.set(0, 1.62, 0);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.225, 28, 24), skinMat);
    skull.scale.set(0.95, 1.05, 0.98);
    skull.castShadow = true;
    head.add(skull);

    for (const ex of [-0.215, 0.215]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), skinMat);
      ear.scale.set(0.55, 1.0, 0.8); ear.position.set(ex, 0.0, 0);
      head.add(ear);
    }

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.232, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
    hair.scale.set(0.96, 1.06, 1.0);
    hair.position.y = 0.015; hair.rotation.x = -0.2;
    head.add(hair);

    const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.15, clearcoat: 1 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const eyeScale = emotion === "shocked" ? 1.4 : 1.0;
    const lids = [];
    for (const sx of [-0.075, 0.075]) {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.038 * eyeScale, 14, 14), whiteMat);
      sclera.position.set(sx, 0.03, 0.195);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), eyeMat);
      iris.position.set(sx, 0.03, 0.195 + 0.038 * eyeScale - 0.004);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.016, 0.02), hairMat);
      brow.position.set(sx, 0.088 + (emotion === "shocked" ? 0.018 : 0), 0.205);
      brow.rotation.z = emotion === "angry" ? (sx > 0 ? 0.28 : -0.28) : (emotion === "sad" || emotion === "shocked" ? (sx > 0 ? -0.22 : 0.22) : 0);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.01, 0.02), skinMat);
      lid.position.set(sx, 0.03, 0.236); lid.visible = false;
      lids.push(lid);
      head.add(sclera, iris, brow, lid);
    }

    let mouth;
    if (emotion === "shocked") {
      mouth = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 12), eyeMat);
      mouth.scale.set(0.85, 1.25, 0.65);
      mouth.position.set(0, -0.078, 0.205);
    } else if (emotion === "happy" || emotion === "laughing" || emotion === "smirk") {
      mouth = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.013, 8, 16, Math.PI), eyeMat);
      mouth.rotation.z = Math.PI;
      mouth.position.set(0, -0.058, 0.205);
    } else if (emotion === "sad" || emotion === "angry") {
      mouth = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 8, 16, Math.PI), eyeMat);
      mouth.position.set(0, -0.095, 0.205);
    } else {
      mouth = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), eyeMat);
      mouth.scale.set(1.35, 0.45, 0.6);
      mouth.position.set(0, -0.075, 0.208);
    }
    head.add(mouth);

    g.add(head);
    g.userData = { lArm, rArm, lLeg, rLeg, head, mouth, lids, emotion };
    return g;
  }

  _makeProp(kind) {
    const g = new THREE.Group();
    const steel = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1, metalness: 0.92, roughness: 0.34, roughnessMap: this.tex.steelRough, clearcoat: 0.25,
    });
    const gold = new THREE.MeshPhysicalMaterial({
      color: 0xfacc15, metalness: 0.85, roughness: 0.22, clearcoat: 0.4,
    });
    const redGlow = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.5, roughness: 0.4 });

    if (kind === "bullet") {
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 8, 16), gold);
      body.rotation.z = Math.PI / 2; body.castShadow = true;
      const streak = new THREE.Mesh(
        new THREE.ConeGeometry(0.04, 0.55, 12),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.55 })
      );
      streak.rotation.z = Math.PI / 2; streak.position.x = -0.34;
      g.userData.body = body;
      g.userData.streak = streak;
      g.add(body, streak);
    } else if (kind === "armor_vest" || kind === "shield") {
      const kevMat = new THREE.MeshPhysicalMaterial({ map: this.tex.kevlarWeave, roughness: 0.48, metalness: 0.32, clearcoat: 0.25 });
      const strapMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
      const vest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.18, 12, 12, 4), kevMat);
      vest.position.y = 0.98; vest.castShadow = true;
      for (const sx of [-0.19, 0.19]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.19), strapMat);
        strap.position.set(sx, 1.42, 0); strap.castShadow = true;
        g.add(strap);
      }
      const plateTrim = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.81, 0.155), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }));
      plateTrim.position.y = 0.98;
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.18, 0.56, 16), steel);
      stand.position.y = 0.28; stand.castShadow = true;
      const ripple = createSurfaceRippleOverlay(vest);
      g.userData.ripple = ripple;
      g.add(plateTrim, vest, stand);
    } else if (kind === "mountain") {
      const rock = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.15, 7), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 }));
      rock.position.y = 0.57; rock.castShadow = true;
      const snow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.42, 7), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }));
      snow.position.y = 0.95;
      g.add(rock, snow);
    } else if (kind === "money_stack") {
      const green = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.6 });
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.11, 0.26), green);
        b.position.y = 0.08 + i * 0.125; b.castShadow = true; g.add(b);
      }
    } else if (kind === "rocket") {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.21, 0.9, 24), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28 }));
      body.position.y = 0.8; body.castShadow = true;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.35, 24), redGlow);
      nose.position.y = 1.42;
      for (let f = 0; f < 3; f++) {
        const ang = (f / 3) * Math.PI * 2;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.18), redGlow);
        fin.position.set(Math.cos(ang) * 0.22, 0.45, Math.sin(ang) * 0.22);
        fin.rotation.y = -ang; fin.castShadow = true;
        g.add(fin);
      }
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.48, 16), new THREE.MeshBasicMaterial({ color: 0xfb923c }));
      flame.rotation.x = Math.PI; flame.position.y = 0.14;
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.3, 12), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      core.rotation.x = Math.PI; core.position.y = 0.22;
      g.userData.flame = flame;
      g.add(body, nose, flame, core);
    } else if (kind === "golden_ticket") {
      const card = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.27, 0.03), gold);
      card.position.y = 1.02; card.castShadow = true; g.add(card);
    } else if (kind === "red_ripple") {
      for (let r = 0; r < 2; r++) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.16 + r * 0.12, 0.22 + r * 0.12, 42),
          new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
        );
        ring.position.y = 1.05;
        g.add(ring);
      }
    } else if (kind === "sparks") {
      const sm = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      for (let k = 0; k < 12; k++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), sm);
        s.userData.ang = (k / 12) * Math.PI * 2;
        g.add(s);
      }
    } else if (kind === "heart") {
      const hm = new THREE.MeshPhysicalMaterial({ color: 0xef4444, roughness: 0.25, clearcoat: 0.6 });
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 18), hm);
      h.scale.set(1.1, 1.25, 0.8); h.position.y = 1.05; h.castShadow = true; g.add(h);
    } else if (kind === "brain") {
      const pink = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.6 });
      for (const sx of [-0.11, 0.11]) {
        const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 16), pink);
        lobe.position.set(sx, 1.05, 0); lobe.castShadow = true; g.add(lobe);
      }
    } else if (kind === "submarine") {
      const subHull = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.72, 10, 18), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.45, roughness: 0.32 }));
      subHull.rotation.z = Math.PI / 2; subHull.position.y = 0.85; subHull.castShadow = true;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.12), steel);
      tower.position.set(0.06, 1.04, 0); tower.castShadow = true;
      const peri = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 8), gold);
      peri.position.set(0.08, 1.21, 0);
      const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 6), gold);
      prop.rotation.z = Math.PI / 2; prop.position.set(-0.54, 0.85, 0);
      g.add(subHull, tower, peri, prop);
    } else if (kind === "airplane") {
      const plane = new THREE.Group();
      const whiteJet = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
      const blueTrim = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 });
      const fuse = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.72, 8, 16), whiteJet);
      fuse.rotation.z = Math.PI / 2; fuse.castShadow = true;
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.11), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1 }));
      visor.position.set(0.32, 0.035, 0);
      const lWing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.56), blueTrim);
      lWing.position.set(-0.02, 0, 0.28); lWing.rotation.y = -0.34; lWing.castShadow = true;
      const rWing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.56), blueTrim);
      rWing.position.set(-0.02, 0, -0.28); rWing.rotation.y = 0.34; rWing.castShadow = true;
      const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.025), blueTrim);
      tailFin.position.set(-0.34, 0.14, 0); tailFin.rotation.z = 0.28; tailFin.castShadow = true;
      const hStab = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.34), whiteJet);
      hStab.position.set(-0.35, 0.03, 0);
      plane.add(fuse, visor, lWing, rWing, tailFin, hStab);
      plane.position.set(0, 1.62, 0.1);
      plane.rotation.set(0.32, -0.42, 0.16);
      plane.scale.set(0.84, 0.84, 0.84);
      g.add(plane);
    } else if (kind === "car") {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.25, 0.44), redGlow);
      body.position.y = 0.26; body.castShadow = true;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.21, 0.38), new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.2 }));
      cab.position.set(-0.04, 0.48, 0); cab.castShadow = true;
      const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
      const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
      for (const [wx, wz] of [[-0.27, 0.23], [0.27, 0.23], [-0.27, -0.23], [0.27, -0.23]]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 16), tireMat);
        w.rotation.x = Math.PI / 2; w.position.set(wx, 0.12, wz); w.castShadow = true;
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.07, 12), rimMat);
        rim.rotation.x = Math.PI / 2; rim.position.copy(w.position);
        g.add(w, rim);
      }
      for (const lz of [-0.14, 0.14]) {
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
        hl.position.set(0.44, 0.26, lz);
        g.add(hl);
      }
      g.add(body, cab);
    } else if (kind === "chart" || kind === "laptop" || kind === "phone") {
      const sw = kind === "phone" ? 0.26 : 0.70, sh = kind === "phone" ? 0.46 : 0.46;
      const scr = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 0.05), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 }));
      scr.position.y = 0.96; scr.castShadow = true;
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.03, sh + 0.03, 0.03), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35 }));
      bezel.position.y = 0.96;
      const cols = [0x38bdf8, 0x22c55e, 0xfacc15];
      const hs = [0.14, 0.22, 0.31];
      for (let bi = 0; bi < 3; bi++) {
        const bw = sw * 0.18;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, hs[bi], 0.065), new THREE.MeshBasicMaterial({ color: cols[bi] }));
        bar.position.set((bi - 1) * (sw * 0.26), 0.78 + hs[bi] / 2, 0.01);
        g.add(bar);
      }
      if (kind === "laptop") {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.04, 0.42), steel);
        deck.position.set(0, 0.72, 0.2); deck.castShadow = true;
        g.add(deck);
      }
      g.add(bezel, scr);
    } else if (kind === "audit_folder") {
      const fold = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.36), redGlow);
      fold.position.y = 0.72; fold.castShadow = true; g.add(fold);
    } else if (kind === "champagne") {
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.55, 16), new THREE.MeshPhysicalMaterial({ color: 0x166534, clearcoat: 0.8 }));
      bottle.position.y = 0.9; bottle.castShadow = true; g.add(bottle);
    } else if (kind === "suitcase") {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.22), new THREE.MeshStandardMaterial({ color: 0x92400e }));
      bag.position.y = 0.32; bag.castShadow = true; g.add(bag);
    } else if (kind === "food" || kind === "trophy") {
      const obj = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.35, 18), gold);
      obj.position.y = 0.85; obj.castShadow = true; g.add(obj);
    } else if (kind === "planet" || kind === "earth") {
      const pSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 24, 20),
        new THREE.MeshPhysicalMaterial({ color: 0x2563eb, roughness: 0.45, clearcoat: 0.25 })
      );
      pSphere.position.y = 1.15; pSphere.castShadow = true;
      const pRing = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.56, 36),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
      );
      pRing.position.y = 1.15; pRing.rotation.set(1.18, 0.22, 0.28);
      g.add(pSphere, pRing);
    } else if (kind === "black_hole") {
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.28, 22, 18), new THREE.MeshBasicMaterial({ color: 0x020205 }));
      core.position.y = 1.15;
      const disk = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.055, 12, 36), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      disk.position.y = 1.15; disk.rotation.set(1.22, 0.22, 0.25);
      g.add(core, disk);
    } else if (kind === "moon") {
      const mSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 20, 16),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 })
      );
      mSphere.position.y = 1.25; mSphere.castShadow = true;
      g.add(mSphere);
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), steel);
      box.position.y = 0.3; box.castShadow = true; g.add(box);
    }
    return g;
  }

  _rebuildSet(bg) {
    this.setGroup.clear();
    if (bg === "mountain") {
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.92 });
      const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
      const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
      for (const [mx, mz, rad, h] of [[-2.6, -5.2, 2.1, 3.2], [0.4, -6.4, 2.8, 4.1], [2.9, -4.9, 1.9, 2.8]]) {
        const pk = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), rockMat);
        pk.position.set(mx, h * 0.45, mz);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.445, h * 0.43, 7), snowMat);
        cap.position.set(mx, h * 0.745, mz);
        this.setGroup.add(pk, cap);
      }
      for (const [cx, cy, cz] of [[-1.6, 2.6, -3.5], [1.8, 2.9, -4.0]]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), cloudMat);
        puff.scale.set(2.2, 0.65, 0.9); puff.position.set(cx, cy, cz);
        this.setGroup.add(puff);
      }
    } else if (bg === "lab") {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.75, 0.9), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 }));
      bench.position.set(0, 0.38, -2.2); bench.receiveShadow = true;
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.65 });
      for (const bx of [-1.4, 1.2]) {
        const flask = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.55, 16), glassMat);
        flask.position.set(bx, 1.04, -2.1);
        this.setGroup.add(flask);
      }
      this.setGroup.add(bench);
    } else if (bg === "ocean") {
      const seaMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.25, metalness: 0.2 });
      for (let wi = -2; wi <= 2; wi++) {
        const wave = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 12, 16), seaMat);
        wave.rotation.z = Math.PI / 2;
        wave.scale.set(0.45, 1, 1.6);
        wave.position.set(0, 0.08 + Math.abs(wi % 2) * 0.06, -1.2 - wi * 1.15);
        this.setGroup.add(wave);
      }
      for (const bx of [-1.8, 1.9]) {
        const buoy = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.85, 14), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }));
        buoy.position.set(bx, 0.45, -2.8);
        this.setGroup.add(buoy);
      }
    } else if (bg === "city_night" || bg === "street") {
      const twMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
      const winMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      for (let i = -3; i <= 3; i++) {
        if (i === 0) continue;
        const th = 2.6 + Math.abs(i * 0.9) % 2.4;
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.95, th, 0.95), twMat);
        b.position.set(i * 1.15, th / 2, -4.8);
        const w = new THREE.Mesh(new THREE.PlaneGeometry(0.55, th * 0.65), winMat);
        w.position.set(i * 1.15, th * 0.55, -4.31);
        this.setGroup.add(b, w);
      }
    } else if (bg === "space") {
      const planet = new THREE.Mesh(new THREE.SphereGeometry(0.85, 24, 20), new THREE.MeshStandardMaterial({ color: 0x6366f1, roughness: 0.6 }));
      planet.position.set(1.5, 2.35, -4.5);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.48, 40), new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }));
      ring.position.copy(planet.position); ring.rotation.set(1.15, 0.25, 0.3);
      this.setGroup.add(planet, ring);
    } else if (bg === "office" || bg === "airport" || bg === "airplane") {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.01, 14), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.8 }));
      stripe.position.set(0, 0.01, -3);
      this.setGroup.add(stripe);
    } else if (bg === "history_map") {
      const oak = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.45 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.72, roughness: 0.28 });
      const table = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.72, 1.15), oak);
      table.position.set(0, 0.36, -2.1); table.receiveShadow = true;
      const mapTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.04, 0.9), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 }));
      mapTop.position.set(0, 0.74, -2.1);
      this.setGroup.add(table, mapTop);
      for (const [mx, col] of [[-0.65, 0xef4444], [0, 0xf59e0b], [0.65, 0x38bdf8]]) {
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.38, 10), goldMat);
        pin.position.set(mx, 0.95, -2.1);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45 }));
        cap.position.set(mx, 1.16, -2.1);
        this.setGroup.add(pin, cap);
      }
    } else if (bg === "heritage_monument") {
      const sand = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.55 });
      const marble = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.32 });
      const pool = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 2.2), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.55, roughness: 0.15 }));
      pool.position.set(0, 0.03, -2.2);
      const shrine = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.25, 1.2), marble);
      shrine.position.set(0, 0.65, -4.4);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.68, 18, 14), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.5, roughness: 0.25 }));
      dome.position.set(0, 1.55, -4.4);
      for (const px of [-1.8, 1.8]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 2.8, 12), sand);
        col.position.set(px, 1.4, -2.6);
        this.setGroup.add(col);
      }
      this.setGroup.add(pool, shrine, dome);
    } else if (bg === "wave_physics") {
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.5 });
      const bench = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.68, 0.9), darkMat);
      bench.position.set(0, 0.34, -2.2);
      const barColors = [0xef4444, 0x22d3ee, 0x34d399];
      for (let i = -5; i <= 5; i++) {
        const h = 0.25 + Math.abs(Math.sin(i * 0.65)) * 0.72;
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, h, 10), new THREE.MeshBasicMaterial({ color: barColors[Math.abs(i) % 3] }));
        bar.position.set(i * 0.34, 0.68 + h / 2, -2.2);
        this.setGroup.add(bar);
      }
      this.setGroup.add(bench);
    } else if (bg === "mirror_room" || bg === "modern_lounge") {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.2, 0.12), new THREE.MeshStandardMaterial({ color: bg === "mirror_room" ? 0xe2e8f0 : 0x334155, roughness: 0.6 }));
      wall.position.set(0, 1.6, -2.8);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 0.08), new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.7, roughness: 0.15 }));
      frame.position.set(0, 1.55, -2.7);
      this.setGroup.add(wall, frame);
    }
  }

  _rebuildScene(sceneData) {
    const bg = sceneData.background || "studio_blue";
    if (bg === "space" || bg === "city_night" || bg === "ocean" || bg === "wave_physics" || bg === "history_map") {
      this.skyMat.uniforms.top.value.set(bg === "ocean" ? 0x0c4a6e : (bg === "history_map" ? 0x1c120d : 0x020617));
      this.skyMat.uniforms.mid.value.set(bg === "ocean" ? 0x0369a1 : (bg === "history_map" ? 0x451a03 : 0x0f172a));
      this.skyMat.uniforms.horizon.value.set(bg === "ocean" ? 0x38bdf8 : (bg === "history_map" ? 0x92400e : 0x1e293b));
      this.ground.material.color.set(bg === "ocean" ? 0x075985 : (bg === "history_map" ? 0x291d16 : 0x0f172a));
      this.scene.fog.color.set(bg === "ocean" ? 0x0369a1 : (bg === "history_map" ? 0x2b1d12 : 0x1e293b));
      this.scene.fog.density = 0.032;
    } else if (bg === "heritage_monument") {
      this.skyMat.uniforms.top.value.set(0x0369a1);
      this.skyMat.uniforms.mid.value.set(0xd97706);
      this.skyMat.uniforms.horizon.value.set(0xfef3c7);
      this.ground.material.color.set(0xe7d8be);
      this.scene.fog.color.set(0xfde68a);
      this.scene.fog.density = 0.018;
    } else {
      this.skyMat.uniforms.top.value.set(0x1d4ed8);
      this.skyMat.uniforms.mid.value.set(0x3b82f6);
      this.skyMat.uniforms.horizon.value.set(0x93c5fd);
      this.ground.material.color.set(0xb0c2d8);
      this.scene.fog.color.set(0x93c5fd);
      this.scene.fog.density = 0.032;
    }

    this._rebuildSet(bg);
    this.actorGroup.clear();
    this.propGroup.clear();
    const chars = sceneData.characters || [];
    chars.forEach((c, cIdx) => {
      const hairHex = cIdx > 0 || c.id === "other" ? 0x64748b : 0x261a12;
      const h = this._makeHuman(c.shirt || c.color || "#2563eb", c.emotion, c.skin || "#f0c9a6", hairHex);
      h.position.set(((c.x ?? 0.5) - 0.5) * 3.1, 0, 0);
      h.rotation.y = (c.facing || 1) * 0.32;
      h.userData.cfg = c;
      this.actorGroup.add(h);
    });

    const props = sceneData.props || [];
    const hasArmor = props.some((x) => x === "armor_vest" || x === "shield");
    const singleChar = chars.length <= 1;
    props.forEach((p, idx) => {
      if (p === "red_ripple" && hasArmor) return;
      const m = this._makeProp(p);
      let xOff = (idx - (props.length - 1) / 2) * 0.72;
      if (p === "armor_vest" || p === "shield") {
        xOff = -0.62;
        m.rotation.y = 0.32;
      } else if (p === "airplane" || p === "submarine" || p === "car") {
        xOff = Math.max(-0.46, Math.min(0.46, xOff || 0.44));
        m.scale.setScalar(0.74);
        m.rotation.y = -0.35;
      } else if (singleChar && Math.abs(xOff) < 0.45 && p !== "red_ripple" && p !== "sparks" && p !== "bullet") {
        xOff = idx % 2 === 0 ? 0.72 : -0.72;
      }
      m.position.set(xOff, p === "red_ripple" ? 0.36 : 0, p === "red_ripple" ? 0.36 : 0.48);
      m.userData.kind = p;
      this.propGroup.add(m);
    });
  }

  render(sceneData, localT, progress) {
    const key = JSON.stringify({ id: sceneData.id, bg: sceneData.background, c: sceneData.characters, p: sceneData.props });
    if (key !== this._currentKey) {
      this._currentKey = key;
      this._rebuildScene(sceneData);
    }

    this.actorGroup.children.forEach((h, idx) => {
      const c = h.userData.cfg || {};
      const act = c.action || "talk";
      const { lArm, rArm, lLeg, rLeg, head, mouth, lids, emotion } = h.userData;
      head.rotation.y = Math.sin(localT * 2.1 + idx) * 0.14;
      head.rotation.z = Math.sin(localT * 1.3 + idx) * 0.04;
      // Blink + talking lip-sync modulation
      const blinkWin = (localT + idx * 0.9) % 3.4;
      const isBlinking = blinkWin > 3.24;
      if (lids) lids.forEach((ld) => { ld.visible = isBlinking; });
      if (mouth && act === "talk" && emotion !== "shocked") {
        mouth.scale.y = 0.45 + Math.abs(Math.sin(localT * 12.5 + idx)) * 0.65;
      }
      // Attach surface ripple to hero torso if red_ripple is active and no armor prop exists
      if (idx === 0 && (sceneData.props || []).includes("red_ripple") && !(sceneData.props || []).some((x) => x === "armor_vest" || x === "shield")) {
        if (!h.userData.torsoRipple) {
          const torsoMesh = h.children.find((ch) => ch.geometry === this.torsoGeo);
          if (torsoMesh) h.userData.torsoRipple = createSurfaceRippleOverlay(torsoMesh);
        }
        if (h.userData.torsoRipple) {
          const u = h.userData.torsoRipple.material.uniforms;
          u.uCenter.value.set(0, 0.28, 0.12);
          u.uTime.value = localT;
          u.uRadius.value = 0.05 + ((localT * 0.45) % 0.42);
          u.uAmp.value = 1.0;
        }
      } else if (h.userData.torsoRipple) {
        h.userData.torsoRipple.material.uniforms.uAmp.value = 0.0;
      }

      if (act === "point" || act === "talk") {
        rArm.root.rotation.x = -0.85 + Math.sin(localT * 5.8) * 0.25;
        rArm.joint.rotation.x = -0.55;
      } else if (act === "slap") {
        const sw = Math.sin(clamp(progress * 2.2) * Math.PI);
        rArm.root.rotation.x = -1.4 * sw;
        rArm.joint.rotation.x = -0.4;
      } else if (act === "cheer" || act === "panic") {
        lArm.root.rotation.z = -2.05 - Math.sin(localT * 10) * 0.25;
        rArm.root.rotation.z = 2.05 + Math.sin(localT * 10) * 0.25;
      } else if (act === "walk" || act === "run") {
        const sp = act === "run" ? 10.5 : 5.5;
        const cy = Math.sin(localT * sp);
        lArm.root.rotation.x = cy * 0.65;
        rArm.root.rotation.x = -cy * 0.65;
        lLeg.root.rotation.x = -cy * 0.55;
        rLeg.root.rotation.x = cy * 0.55;
        lLeg.joint.rotation.x = Math.max(0, cy * 0.5);
        rLeg.joint.rotation.x = Math.max(0, -cy * 0.5);
        h.position.y = Math.abs(cy) * 0.06;
      }
    });

    const effT = sceneData.slow_mo ? localT * 0.35 : localT;
    const hasRipple = (sceneData.props || []).includes("red_ripple");
    this.propGroup.children.forEach((m) => {
      const k = m.userData.kind;
      if ((k === "armor_vest" || k === "shield") && m.userData.ripple) {
        const u = m.userData.ripple.material.uniforms;
        u.uCenter.value.set(0, 0.02, 0.105);
        u.uTime.value = effT;
        u.uRadius.value = hasRipple ? (0.06 + ((effT * 0.55) % 0.52)) : 0.0;
        u.uAmp.value = hasRipple ? 1.0 : 0.0;
      }
      if (k === "bullet") {
        const hasVest = (sceneData.props || []).some((x) => x === "armor_vest" || x === "shield");
        const stopX = hasVest ? -0.28 : 0.55;
        const travel = clamp(effT / 1.1);
        m.position.x = lerp(-1.85, stopX, travel);
        m.position.y = 1.02;
        if (m.userData.body) {
          const squash = hasVest && effT > 1.05 ? clamp((effT - 1.05) / 0.35) : 0;
          m.userData.body.scale.set(1 + squash * 0.45, 1 - squash * 0.48, 1 + squash * 0.45);
          if (m.userData.streak) m.userData.streak.visible = squash < 0.2;
        }
      } else if (k === "red_ripple") {
        const s = 0.5 + ((effT * 1.9) % 2.5);
        m.scale.set(s, s, 1);
        m.children.forEach((ring, ri) => {
          ring.material.opacity = Math.max(0, (1 - s / 3.0) * (ri === 0 ? 0.9 : 0.55));
        });
      } else if (k === "sparks") {
        m.children.forEach((sp, i) => {
          const r = (effT * 1.6 + i * 0.1) % 1.15;
          sp.position.set(Math.cos(sp.userData.ang) * r, 1.05 + Math.sin(sp.userData.ang) * r, 0.2);
        });
      } else if (k === "rocket") {
        m.position.y = Math.sin(effT * 3) * 0.12;
        if (m.userData.flame) {
          const fScale = 0.85 + Math.abs(Math.sin(effT * 24)) * 0.35;
          m.userData.flame.scale.set(1, fScale, 1);
        }
      } else if (k === "golden_ticket") {
        m.rotation.y = effT * 1.5;
      } else if (k === "heart" || k === "brain") {
        const p = 1 + Math.abs(Math.sin(effT * 4)) * 0.12;
        m.scale.set(p, p, p);
      } else if (k === "planet" || k === "earth" || k === "moon") {
        m.rotation.y = effT * 0.45;
      } else if (k === "submarine") {
        m.position.y = Math.sin(effT * 2.2) * 0.08;
        m.rotation.z = Math.sin(effT * 1.4) * 0.04;
      }
    });

    const cam = sceneData.camera || "wide";
    let cx = 0, cy = 1.32, cz = 5.1;
    if (cam === "zoom_in" || cam === "slow_mo") cz = lerp(5.3, 3.5, ease(progress));
    else if (cam === "zoom_out") cz = lerp(3.6, 5.3, ease(progress));
    else if (cam === "closeup") cz = 3.35;
    else if (cam === "pan_right") cx = lerp(-0.85, 0.85, ease(progress));
    else if (cam === "pan_left") cx = lerp(0.85, -0.85, ease(progress));
    else if (cam === "shake") {
      const amp = (1 - clamp(progress * 1.4)) * 0.16;
      cx = Math.sin(localT * 50) * amp;
      cy = 1.32 + Math.cos(localT * 42) * amp;
    }

    if (this.motes) {
      this.motes.rotation.y = localT * 0.04;
      this.motes.position.y = Math.sin(localT * 0.7) * 0.08;
    }
    const cutIn = ease(clamp(localT / 0.20));
    this.renderer.toneMappingExposure = lerp(0.58, 0.90, cutIn);
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(0, 1.02, 0);
    this.skyMesh.position.copy(this.camera.position);
    this.grade.uniforms.uTime.value = localT;
    this.bloom.strength = sceneData.slow_mo ? 0.34 : 0.18;
    this.composer.render();
  }

  dispose() {
    this.setGroup.clear(); this.actorGroup.clear(); this.propGroup.clear();
    if (this.tex) {
      if (this.tex.steelRough) this.tex.steelRough.dispose();
      if (this.tex.kevlarWeave) this.tex.kevlarWeave.dispose();
    }
    if (this.torsoGeo) this.torsoGeo.dispose();
    if (this.composer && this.composer.dispose) this.composer.dispose();
    if (this.renderer) this.renderer.dispose();
  }
}
