// Rick's Clips (@ricksclips3000) Cinematic Blender-Style PBR + Grease-Pencil Engine
// Engineered directly from frame-by-frame analysis of HxqtHI62otM, 5WMQhPObNqQ, e9NoHjAXYIY:
// - Soft-lit 3D spherical porcelain heads (MeshStandardMaterial + UV hair/skin canvas + BackSide ink hull)
//   so architectural light & window-bar shadows naturally fall across character faces
// - Tailored 512x512 UV outfit textures wrapped seamlessly onto 3D bell/capsule torsos (zero flat chest boxes)
// - Smooth continuous TubeGeometry Bezier arms & legs (zero knee/elbow gaps!) with relaxed acting poses
// - Architectural PBR sets with procedural bump/roughness maps, projected skylight bar-grid shadows,
//   2-story cellblock catwalk (HxqtHI62otM), suburban driveway police arrest (e9NoHjAXYIY),
//   macro UI inserts, and ZERO toy ink outlines on architecture/vehicles/desks!

import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import {
  buildMirrorVanishSet,
  buildEyeOpticsPhysicsSet,
  buildBakeryShopSet,
  buildBlindCollisionSet,
  buildRainThermalSet,
  buildModernLoungeSet,
  buildWavePhysicsSet,
  buildScienceLabSet,
  buildSpaceCosmosSet,
  buildHistoryMapSet,
  buildHeritageMonumentSet,
} from "/js/engine_rick_physics.js";
import {
  buildUsaShatterSet,
  buildUsaColoniesSet,
  buildUsaMonarchySet,
  buildUsaWw2Set,
  buildUsaNukeSet,
  buildUsaSovietSet,
  buildUsaSpaceRaceSet,
  buildUsaTechSet,
  buildUsaCultureSet,
  buildUsaDollarSet,
  buildUsaGlobeSet,
  buildUsaDomino1776Set,
} from "/js/engine_usa_physics.js";
import {
  buildIndiaMapVanishSet,
  buildIndiaZeroMathSet,
  buildIndiaTajVanishSet,
  buildIndiaSpiceShipsSet,
  buildIndiaIsroMoonSet,
  buildIndiaTechHealthSet,
  buildIndiaHimalayaSet,
  buildIndiaGlobeImpactSet,
} from "/js/engine_india_physics.js";

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

const INK_HEX = 0x161211;
const INK_CSS = "#161211";

function seededRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvasTex(w, h, fn, repeatX = 1, repeatY = 1) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  fn(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

function makeDynCanvasTex(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, ctx, w, h };
}

function makeNoiseBumpTex(size = 256, contrast = 32, rx = 1, ry = 1, seed = 17) {
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const g = c.getContext("2d");
  const img = g.createImageData(size, size);
  const R = seededRng(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = clamp(Math.round(128 + (R() - 0.5) * contrast * 2), 0, 255);
    img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  if (rx > 1 || ry > 1) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(rx, ry); }
  return tex;
}

function makeGrassTex(dark = false, rx = 10, ry = 10) {
  return makeCanvasTex(512, 512, (g, w, h) => {
    const R = seededRng(dark ? 101 : 202);
    for (let y = 0; y < h; y += 64) {
      g.fillStyle = (Math.floor(y / 64) % 2 === 0) ? (dark ? "#053b2c" : "#15803d") : (dark ? "#042f23" : "#146c32");
      g.fillRect(0, y, w, 64);
    }
    for (let i = 0; i < 6500; i++) {
      const bx = R() * w, by = R() * h;
      g.strokeStyle = R() > 0.45 ? (dark ? "rgba(6,95,70,0.28)" : "rgba(34,197,94,0.22)") : "rgba(5,46,22,0.34)";
      g.lineWidth = 1.0;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + (R() - 0.5) * 3, by - 2 - R() * 5); g.stroke();
    }
  }, rx, ry);
}

function makeBrickTex(base = "#1e293b", mortar = "#090d16", rx = 5, ry = 3) {
  return makeCanvasTex(512, 512, (g, w, h) => {
    const R = seededRng(77);
    g.fillStyle = mortar; g.fillRect(0, 0, w, h);
    const cols = ["#1e293b", "#263449", "#172133", "#2b394f"];
    for (let r = 0; r < 16; r++) {
      const y = r * 32, off = (r % 2) * 32;
      for (let x = -32; x < w; x += 64) {
        g.fillStyle = base === "#1e293b" ? cols[Math.floor(R() * cols.length)] : base;
        g.fillRect(x + off + 2, y + 2, 60, 28);
        g.fillStyle = `rgba(255,255,255,${(R() * 0.06).toFixed(3)})`;
        g.fillRect(x + off + 2, y + 2, 60, 8);
      }
    }
    for (let i = 0; i < 320; i++) {
      g.fillStyle = `rgba(0,0,0,${(0.06 + R() * 0.12).toFixed(2)})`;
      g.fillRect(R() * w, R() * h, 6 + R() * 18, 4 + R() * 10);
    }
  }, rx, ry);
}

function makeCarpetTex(bg = "#1e3a8a", hi = "#3b82f6", rx = 6, ry = 4) {
  return makeCanvasTex(256, 256, (g, w, h) => {
    const R = seededRng(33);
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3600; i++) {
      g.fillStyle = R() > 0.5 ? hi : "rgba(15,23,42,0.35)";
      g.globalAlpha = 0.14; g.fillRect(R() * w, R() * h, 2, 2);
    }
    g.globalAlpha = 1;
  }, rx, ry);
}

function makeConcreteSlabTex(rx = 6, ry = 2) {
  return makeCanvasTex(512, 256, (g, w, h) => {
    const R = seededRng(41);
    g.fillStyle = "#94a3b8"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2000; i++) {
      g.fillStyle = R() > 0.5 ? "rgba(255,255,255,0.09)" : "rgba(15,23,42,0.12)";
      g.fillRect(R() * w, R() * h, 2 + R() * 3, 2 + R() * 3);
    }
    g.strokeStyle = "rgba(15,23,42,0.34)"; g.lineWidth = 4;
    for (let x = 0; x <= w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.fillStyle = "rgba(15,23,42,0.18)"; g.fillRect(0, h - 18, w, 18);
  }, rx, ry);
}

function makeWoodDeckTex(dark = true, rx = 3, ry = 3) {
  return makeCanvasTex(512, 512, (g, w, h) => {
    const R = seededRng(53);
    const base = dark ? ["#4a2c18", "#3e2413", "#52311a", "#351d0f"] : ["#784b2a", "#6b4123", "#85532f", "#5e381d"];
    for (let r = 0; r < 8; r++) {
      const y = r * 64;
      g.fillStyle = base[r % base.length]; g.fillRect(0, y, w, 62);
      g.fillStyle = "#1a0f08"; g.fillRect(0, y + 62, w, 2);
      for (let s = 0; s < 16; s++) {
        g.strokeStyle = R() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.16)";
        g.lineWidth = 1 + R() * 2;
        const gy = y + 6 + R() * 50;
        g.beginPath(); g.moveTo(0, gy); g.bezierCurveTo(w * 0.3, gy + (R() - 0.5) * 8, w * 0.7, gy + (R() - 0.5) * 8, w, gy); g.stroke();
      }
    }
  }, rx, ry);
}

// Push smooth organic vertices outward along normals (ONLY for smooth character hulls!)
function makeOutlineGeo(srcGeo, thickness = 0.020) {
  const geo = srcGeo.clone();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + norm.getX(i) * thickness,
      pos.getY(i) + norm.getY(i) * thickness,
      pos.getZ(i) + norm.getZ(i) * thickness,
    );
  }
  pos.needsUpdate = true;
  return geo;
}

function addInkEdges(mesh, threshold = 28, opacity = 0.44) {
  if (!mesh || !mesh.geometry) return mesh;
  const edges = new THREE.EdgesGeometry(mesh.geometry, threshold);
  const lines = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: INK_HEX, transparent: opacity < 1, opacity }));
  mesh.add(lines);
  return mesh;
}

function addCharInkMesh(parent, geo, mat, outlineThick = 0.020) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (outlineThick > 0) {
    const out = new THREE.Mesh(makeOutlineGeo(geo, outlineThick), new THREE.MeshBasicMaterial({ color: INK_HEX, side: THREE.BackSide }));
    out.castShadow = false; out.receiveShadow = false;
    mesh.add(out);
  }
  return mesh;
}

function makeBevelBox(w, h, d, r = 0.04) {
  const hw = Math.max(0.01, w / 2 - r), hh = Math.max(0.01, h / 2 - r);
  const sh = new THREE.Shape();
  sh.moveTo(-hw, -hh - r);
  sh.lineTo(hw, -hh - r);
  sh.absarc(hw, -hh, r, -Math.PI / 2, 0, false);
  sh.lineTo(hw + r, hh);
  sh.absarc(hw, hh, r, 0, Math.PI / 2, false);
  sh.lineTo(-hw, hh + r);
  sh.absarc(-hw, hh, r, Math.PI / 2, Math.PI, false);
  sh.lineTo(-hw - r, -hh);
  sh.absarc(-hw, -hh, r, Math.PI, Math.PI * 1.5, false);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.01, d - r * 2), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 8 });
  geo.center();
  geo.computeBoundingBox();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const bb = geo.boundingBox;
  const sx = Math.max(0.001, bb.max.x - bb.min.x), sy = Math.max(0.001, bb.max.y - bb.min.y), sz = Math.max(0.001, bb.max.z - bb.min.z);
  const pos = geo.attributes.position, norm = geo.attributes.normal, uv = geo.attributes.uv;
  if (uv) {
    for (let i = 0; i < pos.count; i++) {
      const nx = Math.abs(norm.getX(i)), ny = Math.abs(norm.getY(i));
      const px = (pos.getX(i) - bb.min.x) / sx, py = (pos.getY(i) - bb.min.y) / sy, pz = (pos.getZ(i) - bb.min.z) / sz;
      if (ny > 0.55) uv.setXY(i, px, pz);
      else if (nx > 0.55) uv.setXY(i, pz, py);
      else uv.setXY(i, px, py);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

function makeCashBundleTex() {
  return makeCanvasTex(160, 80, (g, w, h) => {
    // Authentic pale sage-cream US $100 currency paper + dark green guilloche border + tan currency strap
    g.fillStyle = "#4d7c5b"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#dcfce7"; g.fillRect(5, 5, w - 10, h - 10);
    g.fillStyle = "#ecfdf5"; g.fillRect(9, 9, w - 18, h - 18);
    g.strokeStyle = "#166534"; g.lineWidth = 2; g.strokeRect(11, 11, w - 22, h - 22);
    g.fillStyle = "#3f624d"; g.beginPath(); g.ellipse(w * 0.24, h * 0.5, 14, 18, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#fef3c7"; g.fillRect(w * 0.39, 0, w * 0.22, h);
    g.strokeStyle = "#b45309"; g.lineWidth = 1.5; g.strokeRect(w * 0.39, 1, w * 0.22, h - 2);
    g.fillStyle = "#14532d"; g.font = "900 18px Impact"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("$100", w * 0.78, h / 2 + 1);
    g.fillStyle = "#78350f"; g.font = "900 13px Arial Black";
    g.fillText("10K", w / 2, h / 2 + 1);
  });
}

// Continuous smooth curved limb helper (ZERO knee/elbow joint seams!)
function makeCurvedTube(p0, p1, p2, r = 0.019) {
  const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
  return new THREE.TubeGeometry(curve, 10, r, 8, false);
}

// Tailored UV Outfit CanvasTexture mapped cleanly onto the 3D Capsule Torso (HxqtHI62otM style!)
function makeOutfitTex(wardrobe, shirtCol, tieCol, isGuard, isJail, isBartender, isHoodie, isSuit, badgeNum = "4419") {
  return makeCanvasTex(512, 512, (g, w, h) => {
    // Base cloth color + subtle knit shade
    const base = isJail ? "#f59e0b" : isGuard ? "#64748b" : isBartender ? "#1e293b" : shirtCol;
    g.fillStyle = base; g.fillRect(0, 0, w, h);

    // Soft vertical crease/fold shading for Blender fabric feel
    const sh = g.createLinearGradient(0, 0, w, 0);
    sh.addColorStop(0, "rgba(0,0,0,0.18)");
    sh.addColorStop(0.25, "rgba(255,255,255,0.06)");
    sh.addColorStop(0.5, "rgba(255,255,255,0.10)");
    sh.addColorStop(0.75, "rgba(0,0,0,0.08)");
    sh.addColorStop(1, "rgba(0,0,0,0.22)");
    g.fillStyle = sh; g.fillRect(0, 0, w, h);

    // Note: Lathe / Capsule U=0.25 is front face when rotated, wait: Three.js CapsuleGeometry UV u=0.25 is +X, u=0.5 is -Z, u=0.75 is -X?
    // Let's verify: Sphere/Cylinder/Capsule UV u=0.25 -> phi = pi/2 -> +X; u=0 is +X? Wait: Cylinder starts theta=0 at +Z (sin(0)=0, cos(0)=1 -> +Z)!
    // Wait: SphereGeometry vs CapsuleGeometry UV! Let's check: in Three.js LatheGeometry, phi=0 is +X, phi=pi/2 is +Z! Or simply paint front detail at cx = w*0.25 if rotated, OR center UV cleanly when we rotate torsoMesh.rotation.y = -Math.PI/2!
    // Even cleaner: we rotate `torsoMesh.rotation.y = -Math.PI / 2` or draw at cx = w * 0.5 and verify! Let's put front at cx = w * 0.5 AND rotate mesh `rotation.y = Math.PI`? Let's make our OWN LatheGeometry with explicit phiStart = -Math.PI/2 so U=0.5 faces +Z EXACTLY!
    const cx = w * 0.5;
    if (isJail) {
      // Crisp white prison V undershirt + stitched placket + silver buttons + pocket #4419
      g.fillStyle = "#f8fafc";
      g.beginPath(); g.moveTo(cx - 52, 0); g.lineTo(cx + 52, 0); g.lineTo(cx, 175); g.closePath(); g.fill();
      g.strokeStyle = "#161211"; g.lineWidth = 4; g.stroke();
      g.strokeStyle = "rgba(0,0,0,0.22)"; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx, 175); g.lineTo(cx, h); g.stroke();
      for (let by = 210; by < 430; by += 54) {
        g.fillStyle = "#f8fafc"; g.beginPath(); g.arc(cx, by, 6.5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "#161211"; g.lineWidth = 3; g.stroke();
      }
      g.fillStyle = "#e2e8f0"; g.fillRect(cx + 36, 190, 58, 26);
      g.strokeStyle = "#161211"; g.lineWidth = 2; g.strokeRect(cx + 36, 190, 58, 26);
      g.fillStyle = "#0f172a"; g.font = "900 15px Consolas"; g.textAlign = "center"; g.fillText(badgeNum, cx + 65, 208);
    } else if (isGuard) {
      // Crisp Guard Shirt + chest pockets + striped tie + gold badge + black duty belt
      g.fillStyle = "#475569";
      g.fillRect(cx - 68, 190, 48, 44); g.fillRect(cx + 20, 190, 48, 44);
      g.strokeStyle = "#161211"; g.lineWidth = 3;
      g.strokeRect(cx - 68, 190, 48, 44); g.strokeRect(cx + 20, 190, 48, 44);
      g.fillStyle = "#0f172a";
      g.beginPath(); g.moveTo(cx - 11, 105); g.lineTo(cx + 11, 105); g.lineTo(cx + 15, 295); g.lineTo(cx, 320); g.lineTo(cx - 15, 295); g.closePath(); g.fill();
      g.fillStyle = "#facc15"; g.beginPath(); g.arc(cx + 44, 165, 20, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#161211"; g.lineWidth = 3; g.stroke();
      g.fillStyle = "#0f172a"; g.fillRect(0, 365, w, 42);
      g.fillStyle = "#facc15"; g.fillRect(cx - 22, 360, 44, 52);
      g.strokeRect(cx - 22, 360, 44, 52);
    } else if (isBartender) {
      // White tailored dress shirt + crisp black vest apron + blue bow tie
      g.fillStyle = "#f8fafc";
      g.beginPath(); g.moveTo(cx - 66, 0); g.lineTo(cx + 66, 0); g.lineTo(cx + 38, 225); g.lineTo(cx - 38, 225); g.closePath(); g.fill();
      g.fillStyle = "#0f172a";
      g.beginPath(); g.moveTo(cx - 72, 185); g.lineTo(cx + 72, 185); g.lineTo(cx + 84, h); g.lineTo(cx - 84, h); g.closePath(); g.fill();
      g.fillStyle = "#3b82f6"; g.strokeStyle = "#161211"; g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(cx - 30, 126); g.lineTo(cx, 144); g.lineTo(cx + 30, 126); g.lineTo(cx + 30, 160); g.lineTo(cx, 144); g.lineTo(cx - 30, 160); g.closePath(); g.fill(); g.stroke();
    } else if (isSuit) {
      // Crisp tailored suit jacket lapels, white V shirt & diagonal striped tie (HxqtHI62otM Tile 3!)
      g.fillStyle = "#f8fafc";
      g.beginPath(); g.moveTo(cx - 56, 0); g.lineTo(cx + 56, 0); g.lineTo(cx, 228); g.closePath(); g.fill();
      g.strokeStyle = "#161211"; g.lineWidth = 4; g.stroke();
      g.strokeStyle = "rgba(15,23,42,0.45)"; g.lineWidth = 4;
      g.beginPath(); g.moveTo(cx - 62, 118); g.lineTo(cx - 42, 148); g.lineTo(cx - 64, 158); g.lineTo(cx, 232);
      g.moveTo(cx + 62, 118); g.lineTo(cx + 42, 148); g.lineTo(cx + 64, 158); g.lineTo(cx, 232); g.stroke();
      g.fillStyle = tieCol;
      g.beginPath(); g.moveTo(cx - 12, 110); g.lineTo(cx + 12, 110); g.lineTo(cx + 17, 295); g.lineTo(cx, 325); g.lineTo(cx - 17, 295); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = "rgba(255,255,255,0.45)"; g.lineWidth = 5;
      for (let sy = 135; sy < 295; sy += 26) { g.beginPath(); g.moveTo(cx - 15, sy); g.lineTo(cx + 15, sy - 14); g.stroke(); }
      for (let by = 335; by < 435; by += 42) {
        g.fillStyle = "#1e293b"; g.beginPath(); g.arc(cx, by, 5.5, 0, Math.PI * 2); g.fill();
      }
    } else if (isHoodie) {
      g.strokeStyle = "rgba(15,23,42,0.28)"; g.lineWidth = 6;
      g.beginPath(); g.ellipse(cx, 118, 48, 22, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = "#f8fafc"; g.lineWidth = 7; g.lineCap = "round";
      g.beginPath(); g.moveTo(cx - 22, 128); g.lineTo(cx - 22, 238); g.moveTo(cx + 22, 128); g.lineTo(cx + 22, 238); g.stroke();
      g.fillStyle = "rgba(15,23,42,0.10)";
      g.beginPath(); g.moveTo(cx - 64, 308); g.lineTo(cx + 64, 308); g.lineTo(cx + 46, 375); g.lineTo(cx - 46, 375); g.closePath(); g.fill();
      g.strokeStyle = "rgba(0,0,0,0.34)"; g.lineWidth = 5;
      g.beginPath(); g.moveTo(cx - 64, 308); g.lineTo(cx - 46, 375); g.lineTo(cx + 46, 375); g.lineTo(cx + 64, 308); g.stroke();
    }
  });
}

// Smooth Spherical Head Texture with Rich Brushed Bangs + Porcelain Shading (HxqtHI62otM_k4 style!)
function makeHeadTex(hairCol, isGuard, hairStyle) {
  return makeCanvasTex(512, 256, (g, w, h) => {
    g.fillStyle = "#fcfaf5"; g.fillRect(0, 0, w, h);
    if (!isGuard && hairCol && hairStyle !== "fro" && hairStyle !== "none") {
      g.fillStyle = hairCol;
      g.beginPath();
      // Back-of-head nape coverage smoothly swooping up over ears to clean parted forehead bangs!
      g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h * 0.44);
      g.bezierCurveTo(w * 0.86, h * 0.44, w * 0.78, h * 0.25, w * 0.72, h * 0.26);
      if (hairStyle === "parted") {
        g.bezierCurveTo(w * 0.65, h * 0.30, w * 0.61, h * 0.21, w * 0.56, h * 0.22);
        g.quadraticCurveTo(w * 0.50, h * 0.33, w * 0.34, h * 0.31);
      } else {
        g.bezierCurveTo(w * 0.66, h * 0.34, w * 0.58, h * 0.31, w * 0.52, h * 0.23);
        g.quadraticCurveTo(w * 0.44, h * 0.34, w * 0.32, h * 0.32);
      }
      g.bezierCurveTo(w * 0.24, h * 0.28, w * 0.16, h * 0.44, 0, h * 0.44);
      g.closePath(); g.fill();
      g.strokeStyle = "#161211"; g.lineWidth = 4.5; g.stroke();
      g.strokeStyle = "rgba(255,255,255,0.22)"; g.lineWidth = 4; g.lineCap = "round";
      g.beginPath(); g.moveTo(w * 0.36, h * 0.14); g.quadraticCurveTo(w * 0.48, h * 0.10, w * 0.60, h * 0.14); g.stroke();
    }
  });
}

// ---------- Crisp Compact Facial Expression Overlay ----------
function paintFaceCanvas(ctx, W, H, ch, localT, sceneAction, has3DShades) {
  ctx.clearRect(0, 0, W, H);
  const emotion = (ch.emotion || "neutral").toLowerCase();
  const action = (ch.action || sceneAction || "talk").toLowerCase();
  const pose = (ch.pose || "").toLowerCase();

  const isCelebrate = /jump|celebrate|party|toast|cash|rain|rich|laugh/.test(action) || emotion === "happy" || emotion === "laughing" || emotion === "excited";
  const isSquint = emotion === "squint" || emotion === "blinded" || emotion === "wince";
  const isShock = !isSquint && (emotion === "shocked" || /shock|gasp|panic|alert/.test(action));
  const isJail = (ch.wardrobe === "jail") && !String(ch.id || "").includes("guard");
  const isGuard = (ch.wardrobe === "guard") || String(ch.id || "").includes("guard");
  const hasGoldChain = Boolean(ch.gold_chain);
  const talkPulse = Math.max(0, Math.sin(localT * 14.5) * 0.52 + Math.sin(localT * 8.7) * 0.48);

  const cx = W * 0.5;
  const eyeY = H * 0.47;
  const eyeDist = W * 0.11;
  const blink = !isSquint && (((localT + (ch.id ? ch.id.length * 0.7 : 0)) % 3.2) > 3.06);

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (!has3DShades) {
    for (const side of [-1, 1]) {
      const ex = cx + side * eyeDist;
      if (isSquint) {
        // Bold comic > < wince eyes when blinded by 7 AM sun, 1% phone, or high beams!
        ctx.strokeStyle = INK_CSS; ctx.lineWidth = 7.5;
        ctx.beginPath();
        if (side === -1) {
          ctx.moveTo(ex - 13, eyeY - 9); ctx.lineTo(ex + 9, eyeY); ctx.lineTo(ex - 13, eyeY + 9);
        } else {
          ctx.moveTo(ex + 13, eyeY - 9); ctx.lineTo(ex - 9, eyeY); ctx.lineTo(ex + 13, eyeY + 9);
        }
        ctx.stroke();
        continue;
      }
      if (blink || pose === "sleep" || action === "sleep" || (isCelebrate && (emotion === "happy" || emotion === "laughing"))) {
        ctx.strokeStyle = INK_CSS; ctx.lineWidth = 7;
        ctx.beginPath();
        if (pose === "sleep" || action === "sleep") ctx.arc(ex, eyeY - 3, 11, Math.PI * 0.12, Math.PI * 0.88);
        else if (isCelebrate && (emotion === "happy" || emotion === "laughing")) ctx.arc(ex, eyeY + 6, 12, Math.PI * 1.12, Math.PI * 1.88);
        else { ctx.moveTo(ex - 11, eyeY); ctx.lineTo(ex + 11, eyeY); }
        ctx.stroke();
        continue;
      }
      if (ch.eye_glow && !(isCelebrate && (emotion === "happy" || emotion === "laughing")) && pose !== "sleep") {
        // Bold expressive @ricksclips3000 ink eyes with crisp highlight catchlight
        ctx.fillStyle = INK_CSS;
        const gx = Math.sin(localT * 1.4) * 2.4;
        ctx.beginPath(); ctx.ellipse(ex + gx, eyeY, 12.2, 11.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(ex + gx - 3.4, eyeY - 3.2, 3.0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(ex + gx + 2.8, eyeY + 2.4, 1.5, 0, Math.PI * 2); ctx.fill();
        if (emotion === "smug" || emotion === "serious") {
          ctx.clearRect(ex - 15, eyeY - 15, 30, 11);
          ctx.strokeStyle = INK_CSS; ctx.lineWidth = 6;
          ctx.beginPath(); ctx.moveTo(ex - 12, eyeY - 3); ctx.lineTo(ex + 12, eyeY - 3); ctx.stroke();
        }
      } else if (emotion === "angry" || isShock) {
        ctx.fillStyle = "#ffffff"; ctx.strokeStyle = INK_CSS; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.ellipse(ex, eyeY, 14.5, 15.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        const gazeX = (pose === "bunk_slump" ? 0 : Math.sin(localT * 1.6) * 2.5);
        ctx.fillStyle = INK_CSS; ctx.beginPath(); ctx.arc(ex + gazeX, eyeY + (isShock ? 0 : 1.5), 5.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(ex + gazeX - 1.8, eyeY - 1.8, 2.1, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = INK_CSS;
        const gx = Math.sin(localT * 1.4) * 2.8;
        ctx.beginPath(); ctx.ellipse(ex + gx, eyeY, 10.8, 10.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(ex + gx - 2.8, eyeY - 2.6, 2.6, 0, Math.PI * 2); ctx.fill();
        if (emotion === "smug" || emotion === "serious" || pose === "bunk_slump") {
          ctx.clearRect(ex - 15, eyeY - 15, 30, 12);
          ctx.strokeStyle = INK_CSS; ctx.lineWidth = 6;
          ctx.beginPath(); ctx.moveTo(ex - 12, eyeY - 3); ctx.lineTo(ex + 12, eyeY - 3); ctx.stroke();
        }
      }
    }
  }

  if (isCelebrate || (isJail && emotion === "sad")) {
    ctx.fillStyle = "rgba(244,63,94,0.13)";
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(cx + side * (eyeDist + 16), eyeY + 18, 12, 7, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  const browAng = (emotion === "angry" || isSquint) ? -0.34 : (isShock ? 0.18 : (emotion === "sad" || isJail ? 0.26 : 0.10));
  const browY = eyeY - (isShock ? 29 : (isSquint ? 20 : 23));
  for (const side of [-1, 1]) {
    const bx = cx + side * eyeDist;
    const isCocked = (emotion === "smug" || emotion === "serious" || emotion === "neutral") && side === 1;
    const adjAng = isCocked ? -0.20 : (side * browAng);
    const adjY = browY - (isCocked ? 5 : 0);
    ctx.save(); ctx.translate(bx, adjY); ctx.rotate(adjAng);
    ctx.strokeStyle = INK_CSS; ctx.lineWidth = 8.5;
    ctx.beginPath(); ctx.moveTo(-14, 2.5); ctx.quadraticCurveTo(0, -4.5, 14, 2.5); ctx.stroke();
    ctx.restore();
  }

  const my = H * 0.65;
  ctx.strokeStyle = INK_CSS; ctx.lineWidth = 6;
  if (isSquint) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.roundRect(cx - 24, my - 8, 48, 17, 6); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx - 22, my + 1); ctx.lineTo(cx - 10, my - 3); ctx.lineTo(cx, my + 2); ctx.lineTo(cx + 10, my - 3); ctx.lineTo(cx + 22, my + 1);
    ctx.stroke();
  } else if (emotion === "angry" || (hasGoldChain && emotion !== "laughing" && emotion !== "happy")) {
    const chomp = (pose === "angry_fists" || action === "talk") ? Math.abs(Math.sin(localT * 13.0)) * 5 : 0;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.roundRect(cx - 26, my - 10, 52, 21 + chomp, 7); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx - 24, my + 1 + chomp * 0.4); ctx.lineTo(cx + 24, my + 1 + chomp * 0.4); ctx.stroke();
    for (let tx = -12; tx <= 12; tx += 12) {
      ctx.beginPath(); ctx.moveTo(cx + tx, my - 9); ctx.lineTo(cx + tx, my + 10 + chomp); ctx.stroke();
    }
  } else if (pose === "sleep" || action === "sleep") {
    const snoreR = 6 + Math.sin(localT * 3.4) * 2.5;
    ctx.fillStyle = "#7f1d1d";
    ctx.beginPath(); ctx.ellipse(cx, my + 2, snoreR, snoreR * 1.25, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (isShock) {
    const spk = (pose === "point_up" || pose === "ask_question" || action === "talk") ? talkPulse * 4.5 : 0;
    ctx.fillStyle = "#7f1d1d";
    ctx.beginPath(); ctx.ellipse(cx, my + 2, 11 + spk * 0.4, 14 + spk, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (isCelebrate || emotion === "happy" || emotion === "laughing") {
    const jawDrop = emotion === "laughing" ? (21 + talkPulse * 5) : 19;
    const drawMouthPath = () => {
      ctx.beginPath();
      ctx.moveTo(cx - 22, my - 5); ctx.quadraticCurveTo(cx, my - 1, cx + 22, my - 5);
      ctx.quadraticCurveTo(cx + 16, my + jawDrop + 2, cx, my + jawDrop);
      ctx.quadraticCurveTo(cx - 16, my + jawDrop + 2, cx - 22, my - 5);
      ctx.closePath();
    };
    drawMouthPath();
    ctx.fillStyle = "#7f1d1d"; ctx.fill();
    ctx.save(); drawMouthPath(); ctx.clip();
    ctx.fillStyle = "#ffffff"; ctx.fillRect(cx - 24, my - 9, 48, 10);
    ctx.fillStyle = "#f43f5e"; ctx.beginPath(); ctx.ellipse(cx, my + jawDrop - 1, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    drawMouthPath(); ctx.strokeStyle = INK_CSS; ctx.lineWidth = 5.5; ctx.stroke();
  } else if (emotion === "sad" || isJail) {
    ctx.beginPath(); ctx.arc(cx, my + 16, 16, Math.PI * 1.18, Math.PI * 1.82); ctx.stroke();
  } else if (emotion === "smug" || emotion === "serious") {
    ctx.beginPath(); ctx.moveTo(cx - 14, my + 3); ctx.quadraticCurveTo(cx + 3, my - 2, cx + 15, my - 1); ctx.stroke();
  } else {
    const openH = 4 + talkPulse * 10;
    const drawTalkPath = () => { ctx.beginPath(); ctx.ellipse(cx, my, 16, openH, 0, 0, Math.PI * 2); };
    drawTalkPath(); ctx.fillStyle = "#7f1d1d"; ctx.fill();
    if (openH > 7) { ctx.save(); drawTalkPath(); ctx.clip(); ctx.fillStyle = "#ffffff"; ctx.fillRect(cx - 18, my - openH, 36, 6); ctx.restore(); }
    drawTalkPath(); ctx.strokeStyle = INK_CSS; ctx.lineWidth = 5.5; ctx.stroke();
  }

  if (ch.mustache) {
    ctx.fillStyle = (ch.hair === "gray" || isGuard) ? "#e2e8f0" : "#451a03";
    ctx.strokeStyle = INK_CSS; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 26, my + 3);
    ctx.quadraticCurveTo(cx, my - 19, cx + 26, my + 3);
    ctx.quadraticCurveTo(cx + 17, my - 3, cx, my - 6);
    ctx.quadraticCurveTo(cx - 17, my - 3, cx - 26, my + 3);
    ctx.fill(); ctx.stroke();
  }

  if (isShock || isSquint) {
    ctx.fillStyle = "#7dd3fc"; ctx.strokeStyle = INK_CSS; ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.moveTo(cx - 52, eyeY - 32);
    ctx.quadraticCurveTo(cx - 39, eyeY - 7, cx - 52, eyeY - 3);
    ctx.quadraticCurveTo(cx - 65, eyeY - 7, cx - 52, eyeY - 32);
    ctx.fill(); ctx.stroke();
  }
}

// Clean PBR Hand Props (NO ugly black z-fighting outlines!)
function buildHandProp3D(propName, sceneTxt = "") {
  const g = new THREE.Group();
  const k = String(propName || "").toLowerCase();
  if (!k || k === "none") return g;

  if (k === "card" || k === "atm_card" || k === "credit_card") {
    const cTex = makeCanvasTex(256, 160, (c, w, h) => {
      const grd = c.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, "#1e3a8a"); grd.addColorStop(1, "#2563eb");
      c.fillStyle = grd; c.fillRect(0, 0, w, h);
      c.fillStyle = "rgba(255,255,255,0.12)"; c.fillRect(0, 14, w, 26);
      c.fillStyle = "#ffffff"; c.font = "900 18px Arial"; c.fillText("FIRST CITY BANK", 18, 33);
      // Brushed gold EMV chip + circuit lines
      c.fillStyle = "#facc15"; c.fillRect(24, 60, 42, 32);
      c.strokeStyle = "#92400e"; c.lineWidth = 2; c.strokeRect(24, 60, 42, 32);
      c.beginPath(); c.moveTo(24, 76); c.lineTo(66, 76); c.moveTo(45, 60); c.lineTo(45, 92); c.stroke();
      c.fillStyle = "#e2e8f0"; c.font = "900 20px Consolas"; c.fillText("4532  8810  ••••", 24, 128);
    });
    const card = new THREE.Mesh(makeBevelBox(0.24, 0.15, 0.016, 0.005), new THREE.MeshStandardMaterial({ map: cTex, roughness: 0.28, metalness: 0.32 }));
    card.rotation.set(Math.PI * 0.42, 0.14, 0.08);
    card.castShadow = true; g.add(card);
    g.position.set(0, 0.01, 0.13);
  } else if (k === "cash" || k === "cash_stack" || k === "bills" || k === "money" || k === "cash_pile") {
    const cMat = new THREE.MeshStandardMaterial({ map: makeCashBundleTex(), roughness: 0.52 });
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(makeBevelBox(0.24, 0.055, 0.12, 0.01), cMat);
      m.position.set((i - 1) * 0.02, i * 0.04, 0.08);
      m.rotation.y = (i - 1) * 0.18; m.castShadow = true; g.add(m);
    }
  } else if (k === "champagne" || k === "drink" || k === "glass") {
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.62 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.25, metalness: 0.7 });
    const liqMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.16, emissive: 0xeab308, emissiveIntensity: 0.22 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.12, 12), rimMat);
    stem.position.y = 0.08;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.020, 0.15, 16, 1, true), glassMat);
    cup.position.y = 0.20;
    const lipRing = new THREE.Mesh(new THREE.TorusGeometry(0.050, 0.005, 8, 20), rimMat);
    lipRing.rotation.x = Math.PI / 2; lipRing.position.y = 0.275;
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.018, 0.115, 14), liqMat);
    liq.position.y = 0.18;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.012, 14), rimMat);
    foot.position.y = 0.02;
    g.add(stem, cup, lipRing, liq, foot); g.position.set(0, -0.02, 0.08);
  } else if (k === "donut") {
    const dough = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.04, 14, 24), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72 }));
    const icing = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.034, 12, 24), new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.24 }));
    icing.position.z = 0.013; dough.add(icing);
    for (const [sx, sy, sc] of [[-0.08, 0.06, 0xfef08a], [0.07, 0.07, 0x38bdf8], [0.02, -0.09, 0x4ade80], [-0.07, -0.06, 0xffffff]]) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.010, 0.020), new THREE.MeshStandardMaterial({ color: sc, roughness: 0.3 }));
      sp.position.set(sx, sy, 0.046); dough.add(sp);
    }
    dough.position.set(0, 0.05, 0.1); dough.castShadow = true; g.add(dough);
  } else if (k === "mug" || k === "coffee") {
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.11, 14), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.25 }));
    const ear = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 12, Math.PI), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.25 }));
    ear.rotation.z = -Math.PI / 2; ear.position.set(0.052, 0, 0);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.050, 0.015, 14), new THREE.MeshStandardMaterial({ color: 0x3b2316, roughness: 0.2 }));
    rim.position.y = 0.05; mug.add(rim, ear); mug.castShadow = true; g.add(mug); g.position.set(0, 0.04, 0.07);
  } else if (k === "ramen" || k === "cup") {
    const cupTex = makeCanvasTex(256, 128, (c, w, h) => {
      c.fillStyle = "#f8fafc"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#dc2626"; c.fillRect(0, 32, w, 52);
      c.fillStyle = "#facc15"; c.font = "900 22px Impact"; c.textAlign = "center"; c.fillText("CUP NOODLE", w / 2, 66);
    });
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.056, 0.15, 18), new THREE.MeshStandardMaterial({ map: cupTex, roughness: 0.55 }));
    const noodleMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.65 });
    for (let ni = 0; ni < 5; ni++) {
      const nCoil = new THREE.Mesh(new THREE.TorusGeometry(0.032 - ni * 0.004, 0.009, 6, 12), noodleMat);
      nCoil.rotation.x = Math.PI / 2 + (ni % 2) * 0.25; nCoil.position.set(((ni % 3) - 1) * 0.016, 0.078 + (ni % 2) * 0.006, 0); cup.add(nCoil);
    }
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.13, 8), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 }));
    fork.position.set(0.02, 0.11, 0); fork.rotation.z = -0.35; cup.add(fork);
    cup.castShadow = true; g.add(cup); g.position.set(0, 0.04, 0.09);
  } else if (k === "mic" || k === "microphone") {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.016, 0.22, 12), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.4 }));
    body.rotation.x = 0.4; body.position.y = 0.08;
    const fTex = makeCanvasTex(96, 64, (c, w, h) => {
      c.fillStyle = "#dc2626"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#ffffff"; c.font = "900 24px Impact"; c.textAlign = "center"; c.fillText("CH 6", w / 2, 42);
    });
    const flag = new THREE.Mesh(makeBevelBox(0.085, 0.062, 0.085, 0.01), new THREE.MeshStandardMaterial({ map: fTex, roughness: 0.35 }));
    flag.position.set(0, 0.14, 0.05);
    const grilleBump = makeNoiseBumpTex(64, 48, 4, 4, 88);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.046, 16, 14), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.28, bumpMap: grilleBump, bumpScale: 0.008 }));
    ball.position.set(0, 0.20, 0.07);
    g.add(body, flag, ball);
  } else if (k === "clipboard" || k === "audit_folder" || k === "folder") {
    const isClip = k === "clipboard";
    const board = new THREE.Mesh(makeBevelBox(0.24, 0.32, 0.020, 0.01), new THREE.MeshStandardMaterial({ color: isClip ? 0x78350f : 0xeab308, roughness: 0.48 }));
    const pTex = makeCanvasTex(128, 160, (c, w, h) => {
      c.fillStyle = "#f8fafc"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#dc2626"; c.fillRect(14, 16, w - 28, 10);
      c.strokeStyle = "#cbd5e1"; c.lineWidth = 2;
      for (let ly = 42; ly < h - 14; ly += 14) { c.beginPath(); c.moveTo(14, ly); c.lineTo(w - 14, ly); c.stroke(); }
    });
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.26, 0.024), new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.82 }));
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.032, 0.030), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.2 }));
    clip.position.y = 0.14;
    board.add(paper, clip); board.position.set(0, 0.06, 0.1); board.rotation.x = -0.3; g.add(board);
  } else if (k === "cuffs" || k === "handcuffs") {
    const steel = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 });
    for (const cx of [-0.075, 0.025]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 8, 16), steel);
      ring.rotation.x = Math.PI / 2; ring.position.set(cx, 0.02, 0.04); g.add(ring);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.075, 8), steel);
    bar.rotation.z = Math.PI / 2; bar.position.set(-0.025, 0.02, 0.04); g.add(bar);
  } else if (k === "duffel" || k === "bag") {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.2, 6, 12), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 }));
    body.rotation.z = Math.PI / 2; body.position.set(0, -0.14, 0.06); body.castShadow = true; g.add(body);
  } else if (k === "flashlight" || k === "torch") {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.026, 0.22, 14), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 }));
    grip.rotation.x = Math.PI / 2; grip.position.set(0, 0.02, 0.08);
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.030, 0.065, 16), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 }));
    bezel.rotation.x = Math.PI / 2; bezel.position.set(0, 0.02, 0.20);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.038, 16), new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
    lens.position.set(0, 0.02, 0.235);
    const bTex = makeCanvasTex(128, 128, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, "rgba(254,249,195,0.42)");
      gr.addColorStop(0.55, "rgba(254,240,138,0.14)");
      gr.addColorStop(1, "rgba(254,240,138,0)");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
    });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.05, 24, 1, true), new THREE.MeshBasicMaterial({ map: bTex, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    beam.rotation.x = -Math.PI / 2; beam.position.set(0, 0.02, 0.76);
    g.add(grip, bezel, lens, beam);
  } else if (k === "phone" || k === "mobile") {
    const isBrightPhone = /\b(dark|night|bright|blind|flashbang|3 a\.m|bedroom|sleep)\b/i.test(sceneTxt);
    const pTex = makeCanvasTex(128, 224, (c, w, h) => {
      c.fillStyle = isBrightPhone ? "#ffffff" : "#0f172a"; c.fillRect(0, 0, w, h);
      c.fillStyle = isBrightPhone ? "#0ea5e9" : "#2563eb"; c.fillRect(10, 14, w - 20, 44);
      c.fillStyle = "#ffffff"; c.font = "900 18px Impact"; c.textAlign = "center";
      c.fillText(isBrightPhone ? "1% BRIGHT" : "LIVE ALERT", w / 2, 42);
      if (isBrightPhone) {
        c.strokeStyle = "#facc15"; c.lineWidth = 4;
        for (let ri = 0; ri < 8; ri++) {
          const a = (ri * Math.PI) / 4;
          c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * 38, h * 0.58 + Math.sin(a) * 38);
          c.lineTo(w / 2 + Math.cos(a) * 52, h * 0.58 + Math.sin(a) * 52); c.stroke();
        }
        c.fillStyle = "#fde047"; c.beginPath(); c.arc(w / 2, h * 0.58, 30, 0, Math.PI * 2); c.fill();
        c.fillStyle = "#ffffff"; c.beginPath(); c.arc(w / 2, h * 0.58, 16, 0, Math.PI * 2); c.fill();
      } else {
        c.fillStyle = "#38bdf8"; c.fillRect(16, 76, w - 44, 34);
        c.fillStyle = "#e2e8f0"; c.fillRect(28, 122, w - 44, 34);
        c.fillStyle = "#4ade80"; c.fillRect(16, 168, w - 56, 30);
      }
    });
    const slab = new THREE.Mesh(makeBevelBox(0.12, 0.22, 0.016, 0.008), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 }));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 0.194), new THREE.MeshBasicMaterial({ map: pTex }));
    scr.position.z = 0.015;
    const scrBack = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 0.194), new THREE.MeshBasicMaterial({ map: pTex }));
    scrBack.rotation.y = Math.PI; scrBack.position.z = -0.015;
    const pLight = new THREE.PointLight(0xe0f2fe, 1.25, 1.8);
    pLight.position.set(0, 0.04, 0.16);
    slab.add(scr, scrBack, pLight);
    slab.position.set(0, 0.07, 0.10); slab.rotation.set(-0.14, 0.14, -0.04); slab.castShadow = true; g.add(slab);
  } else if (k === "trash_bag" || k === "garbage") {
    const bagBump = makeNoiseBumpTex(128, 42, 5, 5, 77);
    const bagMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, bumpMap: bagBump, bumpScale: 0.032, roughness: 0.34, metalness: 0.18 });
    const pearPts = [
      new THREE.Vector2(0.001, -0.34), new THREE.Vector2(0.11, -0.33), new THREE.Vector2(0.155, -0.24),
      new THREE.Vector2(0.145, -0.14), new THREE.Vector2(0.085, -0.05), new THREE.Vector2(0.034, 0.0), new THREE.Vector2(0.048, 0.045),
    ];
    const sack = new THREE.Mesh(new THREE.LatheGeometry(pearPts, 14), bagMat);
    sack.scale.set(0.95, 1.0, 0.82); sack.position.set(0, -0.02, 0.02); sack.castShadow = true;
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 8, 14), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }));
    tie.rotation.x = Math.PI / 2; tie.position.set(0, -0.015, 0.02);
    g.add(sack, tie);
  } else if (k === "trophy") {
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.78, roughness: 0.22 });
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.045, 0.14, 16), goldMat);
    cup.position.y = 0.12;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.08, 12), goldMat);
    stem.position.y = 0.03;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.11), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    base.position.y = -0.02;
    g.add(cup, stem, base);
  } else if (k === "laptop") {
    const aluMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.65, roughness: 0.3 });
    const base = new THREE.Mesh(makeBevelBox(0.24, 0.016, 0.16, 0.004), aluMat);
    base.position.set(0, 0.02, 0.08);
    const lid = new THREE.Mesh(makeBevelBox(0.24, 0.16, 0.012, 0.004), aluMat);
    lid.position.set(0, 0.095, 0.004); lid.rotation.x = -0.18;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.13), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    scr.position.set(0, 0, 0.010); lid.add(scr);
    g.add(base, lid);
  }
  return g;
}

const RickGradeShader = {
  uniforms: { tDiffuse: { value: null }, uAspect: { value: 9 / 16 }, uWhip: { value: 0.0 }, uFlash: { value: 0.0 }, uGray: { value: 0.0 }, uNight: { value: 0.0 } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uAspect; uniform float uWhip; uniform float uFlash; uniform float uGray; uniform float uNight; varying vec2 vUv;
    void main() {
      vec3 col = vec3(0.0);
      if (abs(uWhip) > 0.002) {
        for (int i = -3; i <= 3; i++) {
          float fi = float(i) / 3.0;
          col += texture2D(tDiffuse, vec2(fract(vUv.x + fi * uWhip * 0.10), vUv.y)).rgb;
        }
        col /= 7.0;
      } else { col = texture2D(tDiffuse, vUv).rgb; }
      // Crisp Blender-style filmic S-curve contrast, subtle cinema split-tone & vibrance pop
      col = clamp(mix(col, col * col * (3.0 - 2.0 * col), 0.30), 0.0, 1.0);
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = clamp(mix(vec3(lum), col, 1.14), 0.0, 1.0);
      vec3 shadowTint = vec3(0.95, 0.98, 1.05);
      vec3 hiTint = vec3(1.04, 1.01, 0.96);
      col *= mix(shadowTint, hiTint, smoothstep(0.22, 0.78, lum));
      col = clamp(col, 0.0, 1.0);
      if (uNight > 0.001) {
        vec3 nv = vec3(lum * 0.56, min(1.0, lum * 1.06), lum * 0.86);
        col = mix(col, mix(nv, col, 0.58), uNight);
      }
      if (uGray > 0.001) {
        col = mix(col, vec3(lum), uGray);
      }
      vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0);
      col *= mix(0.76, 1.04, smoothstep(1.04, 0.32, length(d)));
      col += vec3(1.0, 0.96, 0.88) * uFlash * 0.20;
      float grain = (fract(sin(dot(vUv * 1280.0 + vec2(uFlash * 17.0, uWhip * 31.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.016;
      col = clamp(col + grain, 0.0, 1.0);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class RickHybridEngine {
  constructor(canvas, W = 720, H = 1280) {
    this.canvas = canvas; this.W = W; this.H = H;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
    this.renderer.setSize(W, H, false);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b152c);
    this.scene.fog = new THREE.FogExp2(0x0b152c, 0.01);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene(); envScene.background = new THREE.Color(0x334155);
    const pTop = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    pTop.position.y = 8; pTop.rotation.x = Math.PI / 2;
    const pBot = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }));
    pBot.position.y = -6; pBot.rotation.x = -Math.PI / 2;
    const pKey = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide }));
    pKey.position.set(8, 3.5, 2); pKey.rotation.y = -Math.PI / 2;
    const pFill = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.MeshBasicMaterial({ color: 0x93c5fd, side: THREE.DoubleSide }));
    pFill.position.set(-8, 3.0, -2); pFill.rotation.y = Math.PI / 2;
    const pBack = new THREE.Mesh(new THREE.PlaneGeometry(18, 10), new THREE.MeshBasicMaterial({ color: 0x1e293b, side: THREE.DoubleSide }));
    pBack.position.set(0, 2.0, -9);
    envScene.add(pTop, pBot, pKey, pFill, pBack);
    this.envTex = pmrem.fromScene(envScene, 0.035).texture;
    this.scene.environment = this.envTex; this.scene.environmentIntensity = 0.72;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(44, W / H, 0.1, 140);
    this.camera.position.set(0, 1.65, 5.4);

    const maxSamples = Math.min(4, this.renderer.capabilities.maxSamples || 4);
    const rt = new THREE.WebGLRenderTarget(W, H, { samples: maxSamples, type: THREE.HalfFloatType });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(W, H), 0.06, 0.22, 0.96);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.gradePass = new ShaderPass(RickGradeShader);
    this.gradePass.uniforms.uAspect.value = W / H;
    this.composer.addPass(this.gradePass);

    this.hemi = new THREE.HemisphereLight(0xf8fafc, 0x475569, 0.92); this.scene.add(this.hemi);
    this.keyLight = new THREE.DirectionalLight(0xfffbeb, 1.75);
    this.keyLight.position.set(4.5, 9.5, 5.5); this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1; this.keyLight.shadow.camera.far = 32;
    const sc = 5.6;
    Object.assign(this.keyLight.shadow.camera, { left: -sc, right: sc, top: sc, bottom: -sc });
    this.keyLight.shadow.bias = -0.00025; this.keyLight.shadow.normalBias = 0.015; this.scene.add(this.keyLight);

    this.spotPool = new THREE.SpotLight(0xfffbeb, 14, 18, Math.PI * 0.30, 0.55, 1.1);
    this.spotPool.position.set(0, 5.6, 1.6); this.spotPool.castShadow = true;
    this.spotPool.shadow.mapSize.set(768, 768);
    this.scene.add(this.spotPool, this.spotPool.target);

    this.rimLight = new THREE.DirectionalLight(0xbfdbfe, 0.55);
    this.rimLight.position.set(-5, 4.5, -5); this.scene.add(this.rimLight);

    this.setGroup = new THREE.Group(); this.actorGroup = new THREE.Group(); this.fxGroup = new THREE.Group();
    this.scene.add(this.setGroup, this.actorGroup, this.fxGroup);
    this.charRigs = []; this.billParticles = []; this.animObjs = [];
    this._activeSceneKey = null;
    this._lastSetKind = null;
    this._sameSetCut = false;
  }

  _clearGroup(g) {
    while (g.children.length) {
      const ch = g.children.pop();
      if (ch.traverse) {
        ch.traverse((n) => {
          if (n.geometry) n.geometry.dispose();
          if (n.material) {
            const mats = Array.isArray(n.material) ? n.material : [n.material];
            mats.forEach((m) => { if (m.map) m.map.dispose(); if (m.bumpMap) m.bumpMap.dispose(); m.dispose(); });
          }
          if (n.customDepthMaterial) n.customDepthMaterial.dispose();
          if (n.shadow && n.shadow.map) { n.shadow.map.dispose(); n.shadow.map = null; }
        });
      }
    }
  }

  _addSkyDome(topCol, midCol, botCol, stars = true, clouds = false) {
    const tex = makeCanvasTex(1024, 1024, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, topCol); grad.addColorStop(0.58, midCol); grad.addColorStop(1, botCol);
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      if (stars) {
        const R = seededRng(99);
        for (let i = 0; i < 220; i++) {
          g.fillStyle = `rgba(255,255,255,${0.25 + R() * 0.65})`;
          g.beginPath(); g.arc(R() * w, R() * h * 0.55, 0.55 + R() * 0.85, 0, Math.PI * 2); g.fill();
        }
      }
      if (clouds) {
        const R = seededRng(202);
        g.fillStyle = "rgba(255,255,255,0.88)";
        for (let i = 0; i < 8; i++) {
          const cx = R() * w, cy = h * (0.28 + R() * 0.25);
          for (let j = 0; j < 4; j++) {
            g.beginPath(); g.ellipse(cx + (j - 1.5) * 52, cy + (j % 2) * 16, 56 + R() * 44, 32 + R() * 16, 0, 0, Math.PI * 2); g.fill();
          }
        }
      }
    });
    this.setGroup.add(new THREE.Mesh(new THREE.SphereGeometry(62, 32, 24), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })));
  }

  _addSunbeams(x, y, z, colHex = 0xfffbeb, count = 3, tiltZ = -0.35, opacity = 0.024) {
    // Delicate ambient atmosphere scatter without fogging character skin/text
    const beamGeo = new THREE.ConeGeometry(1.15, 7.2, 20, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: colHex, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(beamGeo, beamMat);
      m.position.set(x + (i - (count - 1) / 2) * 1.15, y, z + (i % 2) * 0.25);
      m.rotation.z = tiltZ; m.rotation.x = 0.16;
      this.setGroup.add(m);
    }
  }

  _addStreetTree(x, y, z, scale = 1.0, dark = false) {
    // Organic semi-realistic Blender-style layered tree (NO black cartoon ink outline!)
    const g = new THREE.Group();
    const barkBump = makeNoiseBumpTex(128, 36, 2, 4, 19);
    const trunkMat = new THREE.MeshStandardMaterial({ color: dark ? 0x291509 : 0x451a03, bumpMap: barkBump, bumpScale: 0.025, roughness: 0.92 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.17, 1.35, 10), trunkMat);
    trunk.position.y = 0.68; trunk.castShadow = true; trunk.receiveShadow = true; g.add(trunk);
    for (const [bx, bz, rz] of [[-0.14, 0.04, 0.55], [0.15, -0.04, -0.52]]) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.075, 0.65, 8), trunkMat);
      br.position.set(bx, 1.18, bz); br.rotation.z = rz; br.castShadow = true; g.add(br);
    }
    const leafBump = makeNoiseBumpTex(128, 28, 3, 3, 71);
    const shades = dark ? [0x064e3b, 0x052e16, 0x065f46, 0x022c22] : [0x14532d, 0x166534, 0x15803d, 0x064e3b];
    const puffs = [
      [0, 1.62, 0, 0.62], [-0.42, 1.38, 0.16, 0.45], [0.42, 1.42, -0.14, 0.46],
      [0, 2.08, 0.04, 0.44], [-0.24, 1.82, -0.26, 0.40], [0.26, 1.84, 0.24, 0.42],
      [0.08, 1.48, 0.36, 0.38], [-0.12, 1.50, -0.36, 0.38],
    ];
    puffs.forEach(([lx, ly, lz, r], idx) => {
      const mat = new THREE.MeshStandardMaterial({ color: shades[idx % shades.length], bumpMap: leafBump, bumpScale: 0.02, roughness: 0.86 });
      const lf = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
      lf.position.set(lx, ly, lz); lf.castShadow = true; lf.receiveShadow = true; g.add(lf);
    });
    g.scale.setScalar(scale); g.position.set(x, y, z);
    this.setGroup.add(g);
  }

  _applyFreestyleEdges(group) {
    // Blender NPR Grease-Pencil / Freestyle edges across props, cars, furniture & trims!
    group.traverse((n) => {
      if (!n.isMesh || !n.geometry) return;
      const gType = n.geometry.type || "";
      if (/Plane|Sphere|Cone|Circle|Ring/.test(gType)) return;
      if (n.material && (n.material.transparent || n.material.isMeshBasicMaterial)) return;
      addInkEdges(n, 20, 0.65);
    });
  }

  _addContactAO(parent, x, y, z, rx = 0.45, rz = 0.35, opacity = 0.36) {
    const tex = makeCanvasTex(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      gr.addColorStop(0, `rgba(10,12,18,${opacity})`);
      gr.addColorStop(0.55, `rgba(10,12,18,${opacity * 0.45})`);
      gr.addColorStop(1, "rgba(10,12,18,0)");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.008, z);
    parent.add(m);
  }

  _buildDuffel3D(scale = 1, openMouth = false) {
    const g = new THREE.Group();
    const bump = makeNoiseBumpTex(128, 24, 2, 2, 11);
    const redBag = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65, bumpMap: bump, bumpScale: 0.018 });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.46, 8, 16), redBag);
    body.rotation.z = Math.PI / 2; body.position.y = 0.24; body.scale.set(0.95, 1, 0.82); body.castShadow = true;
    const base = new THREE.Mesh(makeBevelBox(0.66, 0.08, 0.36, 0.02), strapMat);
    base.position.y = 0.04; base.castShadow = true; g.add(body, base);
    for (const sx of [-0.18, 0.18]) {
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.024, 8, 18), strapMat);
      strap.rotation.y = Math.PI / 2; strap.position.set(sx, 0.25, 0); strap.scale.set(0.84, 1.02, 1); g.add(strap);
    }
    const cashMat = new THREE.MeshStandardMaterial({ map: makeCashBundleTex(), roughness: 0.45 });
    if (openMouth) {
      const cav = new THREE.Mesh(makeBevelBox(0.48, 0.10, 0.22, 0.02), new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.9 }));
      cav.position.set(0, 0.42, 0); g.add(cav);
      for (const ez of [-0.11, 0.11]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.03, 0.03), goldMat);
        edge.position.set(0, 0.45, ez); g.add(edge);
      }
      for (let bi = 0; bi < 4; bi++) {
        const bill = new THREE.Mesh(makeBevelBox(0.24, 0.14, 0.12, 0.01), cashMat);
        bill.position.set(-0.14 + bi * 0.09, 0.48 + (bi % 2) * 0.03, (bi % 2 - 0.5) * 0.05);
        bill.rotation.set(0.18 * (bi - 1.5), 0.2 * bi, 0.35 - bi * 0.18); bill.castShadow = true; g.add(bill);
      }
    } else {
      const zip = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.035, 0.045), goldMat);
      zip.position.set(0, 0.46, 0); g.add(zip);
      const bill = new THREE.Mesh(makeBevelBox(0.28, 0.12, 0.14, 0.01), cashMat);
      bill.position.set(0.05, 0.48, 0.03); bill.rotation.z = 0.2; bill.castShadow = true; g.add(bill);
    }
    g.scale.setScalar(scale);
    return g;
  }

  // ---------- TRUE UV-TAILORED BEZIER CHARACTER RIG (HxqtHI62otM / 5WMQhPObNqQ LOOK!) ----------
  _buildCharacter3D(cfg, isHero, sceneAction, sceneProps = []) {
    const root = new THREE.Group();
    const limbMat = new THREE.MeshStandardMaterial({ color: INK_HEX, roughness: 0.55 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
    const shirtCol = cfg.shirt || cfg.color || (isHero ? "#3b82f6" : "#475569");
    const isGuard = (cfg.wardrobe === "guard") || String(cfg.id || "").includes("guard");
    const isJail = !isGuard && ((cfg.wardrobe === "jail") || (!cfg.wardrobe && sceneAction === "jail") || (shirtCol === "#f59e0b"));
    const isBartender = !isJail && !isGuard && (cfg.wardrobe === "bartender" || (!cfg.wardrobe && cfg.id === "bartender"));
    const isHoodie = !isJail && !isGuard && !isBartender && (cfg.wardrobe === "hoodie");
    const isSuit = !isJail && !isGuard && !isBartender && !isHoodie && ((cfg.wardrobe === "suit") || (!isHero));
    const hasShades = Boolean(cfg.shades);

    // 1. Continuous Bezier Tube Legs (ZERO knee gaps!) - slender tall @ricksclips3000 proportion
    const hipY = 0.78;
    const lLegMesh = new THREE.Mesh(makeCurvedTube(new THREE.Vector3(-0.070, hipY, 0), new THREE.Vector3(-0.072, hipY * 0.5, 0.025), new THREE.Vector3(-0.072, 0.02, 0), 0.0132), limbMat);
    const rLegMesh = new THREE.Mesh(makeCurvedTube(new THREE.Vector3(0.070, hipY, 0), new THREE.Vector3(0.072, hipY * 0.5, 0.025), new THREE.Vector3(0.072, 0.02, 0), 0.0132), limbMat);
    lLegMesh.castShadow = true; rLegMesh.castShadow = true;
    const lFoot = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), shoeMat); lFoot.scale.set(0.7, 0.42, 1.45); lFoot.castShadow = true;
    const rFoot = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), shoeMat); rFoot.scale.set(0.7, 0.42, 1.45); rFoot.castShadow = true;
    root.add(lLegMesh, rLegMesh, lFoot, rFoot);

    // 2. Smooth Subdivided Matte Pill Capsule Torso (@ricksclips3000 proportion - nested under head!)
    const torsoPivot = new THREE.Group(); torsoPivot.position.set(0, hipY - 0.03, 0);
    root.add(torsoPivot);

    const spline = new THREE.SplineCurve([
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.115, 0.024),
      new THREE.Vector2(0.154, 0.090),
      new THREE.Vector2(0.162, 0.22),
      new THREE.Vector2(0.150, 0.36),
      new THREE.Vector2(0.126, 0.46),
      new THREE.Vector2(0.090, 0.51),
      new THREE.Vector2(0.001, 0.532),
    ]);
    const torsoGeo = new THREE.LatheGeometry(spline.getPoints(20), 32, -Math.PI, Math.PI * 2);
    torsoGeo.scale(0.92, 0.86, 0.72);
    const clothBump = makeNoiseBumpTex(128, 12, 4, 4, 29);
    const tieCol = cfg.tie || (isGuard ? "#0f172a" : "#dc2626");
    const badgeNum = cfg.id === "cellmate" ? "2087" : "4419";
    const outfitTex = makeOutfitTex(cfg.wardrobe, shirtCol, tieCol, isGuard, isJail, isBartender, isHoodie, isSuit, badgeNum);
    const torsoMat = new THREE.MeshStandardMaterial({ map: outfitTex, emissiveMap: outfitTex, emissive: 0xffffff, emissiveIntensity: 0.11, bumpMap: clothBump, bumpScale: 0.003, roughness: 0.95 });
    addCharInkMesh(torsoPivot, torsoGeo, torsoMat, 0.0165);

    if (cfg.gold_chain) {
      const gMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.015, 10, 22), gMat);
      ring.rotation.x = Math.PI * 0.50; ring.position.set(0, 0.51, 0.022); torsoPivot.add(ring);
      const med = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.015, 14), gMat);
      med.rotation.x = Math.PI / 2 - 0.15; med.position.set(0, 0.41, 0.13); torsoPivot.add(med);
    }

    // 3. Compact Matte Paper-White Sticker Head + Sculpted 3D Hair (@ricksclips3000 e9NoHjAXYIY / HxqtHI62otM look!)
    const headPivot = new THREE.Group(); headPivot.position.set(0, 0.455, 0);
    torsoPivot.add(headPivot);

    const headGeo = new THREE.SphereGeometry(0.274, 34, 26, -Math.PI * 0.5, Math.PI * 2);
    headGeo.scale(1.02, 0.94, 0.95);
    const hairHex = cfg.hair === "gray" ? "#94a3b8" : (cfg.hair === "black" ? "#1e293b" : (cfg.hair === "auburn" ? "#7c2d12" : "#3f2212"));
    const isFro = cfg.hair === "fro" || cfg.id === "cellmate";
    const hStyle = isFro ? "fro" : (cfg.hair === "none" ? "none" : (cfg.hair_style || "parted"));
    const headTex = makeHeadTex(hairHex, isGuard, hStyle);
    const headMat = new THREE.MeshStandardMaterial({ map: headTex, emissiveMap: headTex, emissive: 0xfefcf8, emissiveIntensity: 0.24, roughness: 0.88 });
    const headMesh = addCharInkMesh(headPivot, headGeo, headMat, 0.0165);
    const hCenterY = 0.245;
    headMesh.position.y = hCenterY;

    if (isGuard) {
      const capMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, emissive: 0x1e293b, emissiveIntensity: 0.12 });
      const crown = addCharInkMesh(headPivot, new THREE.CylinderGeometry(0.22, 0.19, 0.11, 22), capMat, 0.013);
      crown.scale.set(1.04, 1, 0.94); crown.position.set(0, hCenterY + 0.25, -0.01); crown.rotation.x = -0.12;
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.024, 22, 1, false, -Math.PI * 0.42, Math.PI * 0.84), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25 }));
      brim.position.set(0, hCenterY + 0.20, 0.09); brim.rotation.x = 0.12; brim.castShadow = true; headPivot.add(brim);
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.016, 10), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85 }));
      shield.rotation.x = Math.PI / 2; shield.position.set(0, hCenterY + 0.26, 0.20); headPivot.add(shield);
    } else if (isFro) {
      const hairMat = new THREE.MeshStandardMaterial({ color: 0x5c2d14, roughness: 0.92, emissive: 0x3a1d0b, emissiveIntensity: 0.14 });
      for (const [cx, cy, cz, r] of [[-0.12, 0.19, 0.08, 0.105], [0.12, 0.19, 0.08, 0.105], [-0.04, 0.24, 0.10, 0.115], [0.04, 0.24, 0.10, 0.115], [0, 0.26, 0.02, 0.125], [-0.09, 0.23, -0.04, 0.105], [0.09, 0.23, -0.04, 0.105]]) {
        const puff = addCharInkMesh(headPivot, new THREE.SphereGeometry(r, 14, 12), hairMat, 0.011);
        puff.position.set(cx, hCenterY + cy, cz);
      }
    }

    if (hasShades) {
      const lensMat = new THREE.MeshStandardMaterial({ color: isGuard ? 0x1d4ed8 : 0x0f172a, roughness: 0.14, metalness: 0.72 });
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.016, 0.016), limbMat);
      bridge.position.set(0, hCenterY + 0.035, 0.272); headPivot.add(bridge);
      for (const sx of [-0.075, 0.075]) {
        const lens = new THREE.Mesh(makeBevelBox(0.112, 0.074, 0.016, 0.010), lensMat);
        lens.position.set(sx, hCenterY + 0.018, 0.272); lens.rotation.y = sx * 0.25; headPivot.add(lens);
      }
    }
    if (cfg.headphones && !cfg.invisible) {
      const hpDark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.28, metalness: 0.45 });
      const hpGlow = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55, roughness: 0.3 });
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.286, 0.022, 10, 28, Math.PI), hpDark);
      band.position.set(0, hCenterY + 0.01, -0.01);
      headPivot.add(band);
      for (const sx of [-1, 1]) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.070, 20), hpDark);
        cup.rotation.z = Math.PI / 2;
        cup.position.set(sx * 0.284, hCenterY - 0.01, -0.01);
        headPivot.add(cup);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.013, 10, 20), hpGlow);
        rim.rotation.y = Math.PI / 2;
        rim.position.set(sx * 0.320, hCenterY - 0.01, -0.01);
        headPivot.add(rim);
      }
    }

    const faceCanvas = document.createElement("canvas");
    faceCanvas.width = 256; faceCanvas.height = 256;
    const faceCtx = faceCanvas.getContext("2d");
    paintFaceCanvas(faceCtx, 256, 256, cfg, 0.2, sceneAction, hasShades);
    const faceTex = new THREE.CanvasTexture(faceCanvas);
    faceTex.colorSpace = THREE.SRGBColorSpace;
    const faceGeo = new THREE.SphereGeometry(0.284, 24, 18, Math.PI * 0.22, Math.PI * 0.56, Math.PI * 0.18, Math.PI * 0.68);
    faceGeo.scale(1.02, 0.94, 0.95);
    const faceMesh = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, alphaTest: 0.02, depthWrite: false }));
    faceMesh.position.y = hCenterY;
    headPivot.add(faceMesh);

    // 4. Slender Continuous Curved Bezier Arms + Subtle Wrist Tips + Props (zero oversized clown balls!)
    const lArmMesh = new THREE.Mesh(makeCurvedTube(new THREE.Vector3(-0.14, 0.45, 0), new THREE.Vector3(-0.22, 0.26, 0.04), new THREE.Vector3(-0.18, 0.08, 0.06), 0.0175), limbMat);
    const rArmMesh = new THREE.Mesh(makeCurvedTube(new THREE.Vector3(0.14, 0.45, 0), new THREE.Vector3(0.22, 0.26, 0.04), new THREE.Vector3(0.18, 0.08, 0.06), 0.0175), limbMat);
    lArmMesh.castShadow = true; rArmMesh.castShadow = true;
    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.029, 12, 10), limbMat); lHand.castShadow = true;
    const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.029, 12, 10), limbMat); rHand.castShadow = true;
    const pName = String(cfg.pose || "").toLowerCase();
    if (pName === "angry_fists") {
      lHand.scale.setScalar(1.42); rHand.scale.setScalar(1.42);
    } else if (pName === "point_up" || pName === "point_tv" || pName === "laugh_point_down") {
      const fMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.072, 8), limbMat);
      fMesh.position.set(pName === "laugh_point_down" ? 0.026 : -0.012, pName === "laugh_point_down" ? -0.024 : 0.036, 0.018);
      fMesh.rotation.z = pName === "laugh_point_down" ? -0.82 : 0.34;
      fMesh.rotation.x = pName === "laugh_point_down" ? 0.55 : -0.25;
      lHand.add(fMesh);
    } else if (pName === "arrest_point") {
      const fMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.068, 8), limbMat);
      fMesh.position.set(0.01, 0.012, 0.036); fMesh.rotation.x = Math.PI / 2 - 0.15;
      rHand.add(fMesh);
    }
    const propMount = new THREE.Group(); rHand.add(propMount);
    const lPropMount = new THREE.Group(); lHand.add(lPropMount);
    torsoPivot.add(lArmMesh, rArmMesh, lHand, rHand);

    const hp = cfg.hand_prop || (isHero && sceneProps.length ? sceneProps[0] : null);
    if (hp && hp !== "none") propMount.add(buildHandProp3D(hp, this._sceneTxt || ""));
    if (cfg.pose === "magic_pull") lPropMount.add(buildHandProp3D("cash"));

    const baseX = ((cfg.x ?? 0.5) - 0.5) * 4.2;
    const baseZ = (cfg.z !== undefined ? cfg.z : (isHero ? 0.15 : -0.35));
    const baseY = cfg.y !== undefined ? cfg.y : 0;
    const sc = (cfg.scale || 1.0) * 1.04;
    root.scale.setScalar(sc);
    root.position.set(baseX, baseY, baseZ);
    const baseRotY = cfg.rot_y !== undefined ? cfg.rot_y : (cfg.facing === -1 ? -0.42 : 0.32);
    root.rotation.y = baseRotY;
    if (baseY <= 0.05) this._addContactAO(root, 0, 0, 0.02, 0.38, 0.28, 0.38);

    const cloakMode = cfg.invisible || false;
    const cloakMats = [];
    if (cloakMode === "hollow_clothes") {
      // Bare body vanishes (head, neck, face, hands, shoes), while solid hoodie + trousers remain opaque!
      headPivot.visible = false;
      lHand.visible = false;
      rHand.visible = false;
      lFoot.visible = false;
      rFoot.visible = false;
      const trouserMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 });
      lLegMesh.material = trouserMat;
      rLegMesh.material = trouserMat;
      const sleeveCol = new THREE.MeshStandardMaterial({
        color: isHoodie ? shirtCol : (isSuit ? 0x1e293b : 0x2563eb),
        roughness: 0.78,
      });
      lArmMesh.material = sleeveCol;
      rArmMesh.material = sleeveCol;
      const hollowHole = new THREE.Mesh(
        new THREE.CircleGeometry(0.088, 18),
        new THREE.MeshBasicMaterial({ color: 0x090d16, side: THREE.DoubleSide })
      );
      hollowHole.rotation.x = Math.PI / 2;
      hollowHole.position.set(0, 0.455, 0);
      torsoPivot.add(hollowHole);
    } else if (cloakMode) {
      const skipSet = new Set([propMount, lPropMount, lLegMesh, rLegMesh, lFoot, rFoot]);
      const markOpaque = (grp) => grp.traverse((o) => skipSet.add(o));
      markOpaque(propMount); markOpaque(lPropMount);
      root.traverse((obj) => {
        if (!obj.isMesh || obj.userData.isContactAO) return;
        const isHeldProp = skipSet.has(obj) && obj !== lLegMesh && obj !== rLegMesh && obj !== lFoot && obj !== rFoot;
        if (isHeldProp) return;
        obj.castShadow = false;
        const isLimbStick = obj === lLegMesh || obj === rLegMesh || obj === lFoot || obj === rFoot || obj === lArmMesh || obj === rArmMesh || obj === lHand || obj === rHand;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (!m) return;
          m.transparent = true;
          m.depthWrite = false;
          const isOutline = obj.material && obj.material.side === THREE.BackSide;
          if (!isOutline && !isLimbStick && m.emissive && !cloakMats.some((x) => x.mat === m)) {
            m.emissive.setHex(0x0ea5e9);
            m.emissiveIntensity = Math.max(m.emissiveIntensity || 0, 0.12);
          }
          if (!cloakMats.some((x) => x.mat === m)) {
            cloakMats.push({ mat: m, baseOp: m.opacity ?? 1.0, isOutline });
          }
        });
      });
    }

    this.actorGroup.add(root);
    this.charRigs.push({
      cfg, isHero, isGuard, isJail, root, lLegMesh, rLegMesh, lFoot, rFoot, hipY,
      torsoPivot, headPivot, lArmMesh, rArmMesh, lHand, rHand, propMount,
      faceCanvas, faceCtx, faceTex, hasShades, baseX, baseY, baseZ, baseRotY,
      cloakMode, cloakMats,
    });
  }

  _animateCharacter3D(rig, localT, progress, sceneData) {
    const { cfg, isJail, root, lLegMesh, rLegMesh, lFoot, rFoot, hipY, torsoPivot, headPivot, lArmMesh, rArmMesh, lHand, rHand, faceCtx, faceCanvas, faceTex, hasShades, baseX, baseY, baseZ, baseRotY } = rig;
    const action = (cfg.action || sceneData.action || "talk").toLowerCase();
    const pose = (cfg.pose || "").toLowerCase();
    const emotion = (cfg.emotion || "neutral").toLowerCase();

    const isBunk = pose === "bunk_slump" || pose === "bunk_sit" || pose === "eat_noodles" || pose === "laugh_point_down" || (pose === "angry_fists" && (isJail || (cfg.y || 0) > 0.2));
    const hasSeatUnder = (baseY >= 0.08) || /^(tv_studio|vault|skyline_office|bright_office|diner_gray|party_jet)$/.test(this._lastSetKind || "");
    const isSeated = isBunk || pose === "seated" || pose === "chair" || pose === "toast_tip" || pose === "clutch_cash" || pose === "laugh_wave" || pose === "notepad_shock" || pose === "donut_bite" || pose === "point_tv" || action === "sit" || ((pose === "ask_question" || pose === "brag_talk") && hasSeatUnder);
    const isSleep = pose === "sleep" || action === "sleep";
    const isSneak = pose === "sneak_tiptoe";
    const isGrope = pose === "grope_blind";
    const isBump = pose === "stumble_bump";
    const isSnap = pose === "snap_vanish";
    const isWalk = /walk|stride|run|pace|sprint/.test(action) || pose === "cuffed_shuffle" || pose === "escort_march" || isSneak || isGrope;
    const rawTxt = String(sceneData.narration || sceneData.text || "");
    const isZeroG = /\b(zero[- ]g|weightless|gravity.*(stop|off|disappear|revers|zero|lost)|float\w* up|lift off|levitat)/i.test(rawTxt);
    const isCardInsert = pose === "card_insert";
    const isAtmTap = pose === "atm_tap";
    const isStuffBag = pose === "stuff_bag";
    const isArmsUp = pose === "arms_up" || (!pose && rig.isHero && action === "panic");
    const isReach = pose === "atm_reach" || isCardInsert || isAtmTap || /swipe|atm|insert/.test(action);
    const isCelebrate = pose === "toss_cash" || pose === "magic_pull" || pose === "toast_tip" || pose === "laugh_wave" || pose === "laugh_point_down" || /jump|celebrate|party|toast|cash|rain|rich/.test(action) || emotion === "happy" || emotion === "excited";
    const isShock = !isArmsUp && (emotion === "shocked" || /shock|gasp|alert/.test(action));
    const hasProp = Boolean(cfg.hand_prop && cfg.hand_prop !== "none");

    const slumpDrop = (pose === "bunk_slump" && /slump|mattress/.test((sceneData.narration || sceneData.text || "").toLowerCase()))
      ? (1 - ease(Math.min(1, progress / 0.42))) * 0.16 : 0;
    const bumpDx = isBump
      ? (progress < 0.42 ? lerp(-0.22, 0.44, ease(progress / 0.42))
        : (progress < 0.58 ? lerp(0.44, 0.20, ease((progress - 0.42) / 0.16)) : 0.20))
      : 0;
    const crashDx = pose === "crash_mailbox"
      ? (progress < 0.30 ? lerp(-0.34, 0.16, ease(progress / 0.30)) : lerp(0.16, -0.04, ease((progress - 0.30) / 0.35)))
      : 0;
    const hop = isZeroG ? (ease(clamp(progress * 1.15)) * 0.44 + Math.sin(localT * 2.5 + (rig.isHero ? 0 : 1.1)) * 0.08)
      : (isSeated || isSleep) ? slumpDrop
      : (isWalk || (isBump && progress < 0.42) || (pose === "crash_mailbox" && progress < 0.30)) ? Math.abs(Math.sin(localT * (isSneak ? 11.5 : 9.0))) * (isSneak ? 0.032 : 0.048)
      : isCelebrate ? Math.abs(Math.sin(localT * 6.8)) * 0.055
      : Math.sin(localT * 3.0 + (rig.isHero ? 0 : 1.4)) * 0.012;
    const walkDx = isZeroG ? Math.sin(localT * 1.1 + (rig.isHero ? 0 : 2.0)) * 0.16 : (isBump ? bumpDx : (isWalk ? (progress - 0.5) * 0.58 : crashDx));
    root.position.set(baseX + walkDx, baseY + hop, baseZ);

    const isDoubleTakeSnap = (pose === "donut_bite" || pose === "point_tv") && progress >= 0.40;
    const snoreBob = isSleep ? Math.sin(localT * 3.4) * 0.055 : 0;
    torsoPivot.rotation.x = isZeroG ? (-0.14 + Math.sin(localT * 2.1) * 0.10)
      : isSleep ? (0.40 + snoreBob)
      : isBump ? (progress < 0.42 ? 0.16 : (progress < 0.62 ? -0.34 : -0.14 + Math.sin(localT * 8.0) * 0.05))
      : isSneak ? 0.18
      : isGrope ? 0.12
      : isSnap ? (progress < 0.26 ? 0.06 : -0.08)
      : isStuffBag ? (0.18 + Math.sin(localT * 10.0) * 0.08)
      : (pose === "bunk_slump" || pose === "cuffed_shuffle") ? 0.16
      : pose === "angry_fists" ? -0.06
      : pose === "cover_eyes" ? -0.18
      : pose === "crash_mailbox" ? (progress < 0.30 ? 0.22 : -0.26)
      : pose === "flick_switch" ? 0.10
      : pose === "shine_light" ? 0.08
      : pose === "hold_phone" ? -0.08
      : pose === "laugh_point_down" ? (0.24 + Math.sin(localT * 14.0) * 0.025)
      : (pose === "laugh_wave" || pose === "notepad_shock") ? (-0.07 + Math.sin(localT * 14.0) * 0.025)
      : isReach ? 0.12
      : (pose === "ask_question" || pose === "brag_talk") ? 0.07
      : (isShock || isArmsUp) ? -0.06
      : Math.sin(localT * 2.2) * 0.022;
    torsoPivot.rotation.z = isZeroG ? (Math.sin(localT * 1.8 + (rig.isHero ? 0 : 1.4)) * 0.18) : (isBump && progress >= 0.44 ? Math.sin(localT * 11.0) * 0.08 : 0);
    torsoPivot.rotation.y = isStuffBag ? Math.sin(localT * 5.0) * 0.22 : (pose === "point_up" || pose === "toss_cash" ? Math.sin(localT * 3.5) * 0.10 : 0);
    headPivot.rotation.x = isSleep ? (0.16 + snoreBob * 0.6)
      : isBump ? (progress >= 0.42 && progress < 0.62 ? -0.40 : (progress >= 0.62 ? 0.14 : -0.08))
      : pose === "bunk_slump" ? (progress > 0.38 ? 0.24 : 0.10)
      : pose === "angry_fists" ? -0.26
      : isDoubleTakeSnap ? -0.32
      : pose === "laugh_point_down" ? 0.26
      : (cfg.look_down ? 0.32 : (cfg.look_up ? -0.26 : Math.sin(localT * 2.6) * 0.03));
    headPivot.rotation.y = (cfg.head_yaw || 0) + (isGrope || isSneak ? Math.sin(localT * 3.8) * 0.26 : 0) + (pose === "cuffed_shuffle" ? -0.22 : 0) + Math.sin(localT * 1.5 + (rig.isHero ? 0 : 2.1)) * 0.08;
    headPivot.rotation.z = pose === "point_up" || pose === "ask_question" ? 0.10 : (isSleep ? (0.26 + Math.sin(localT * 1.7) * 0.05) : 0);
    root.rotation.y = baseRotY + Math.sin(localT * 0.9) * 0.03;

    // Update continuous Bezier legs cleanly: bunk & chair seaters position pelvis so knees stay under tables and hands clear tabletops!
    const curHipY = isBunk ? 0.39 : (isSeated ? 0.58 : (isSleep ? 0.42 : hipY));
    torsoPivot.position.y = curHipY - 0.03;
    let lF, rF, lK, rK;
    if (isBunk) {
      const kSw = Math.sin(localT * 2.4) * 0.015;
      lK = new THREE.Vector3(-0.088, curHipY - 0.02, 0.34); rK = new THREE.Vector3(0.088, curHipY - 0.02, 0.34);
      lF = new THREE.Vector3(-0.088, 0.02, 0.36 + kSw); rF = new THREE.Vector3(0.088, 0.02, 0.36 - kSw);
    } else if (isSeated || isSleep) {
      const kSw = Math.sin(localT * 2.8) * 0.018;
      lK = new THREE.Vector3(-0.095, curHipY - 0.04, 0.28); rK = new THREE.Vector3(0.095, curHipY - 0.04, 0.28);
      lF = new THREE.Vector3(-0.095, 0.02, 0.30 + kSw); rF = new THREE.Vector3(0.095, 0.02, 0.30 - kSw);
    } else if (pose === "crash_mailbox" || isBump) {
      const hitAt = isBump ? 0.42 : 0.30;
      if (progress < hitAt) {
        const sw = Math.sin(localT * 11.0) * 0.22;
        const lL = Math.max(0, -Math.sin(localT * 11.0)) * 0.08;
        const rL = Math.max(0, Math.sin(localT * 11.0)) * 0.08;
        lK = new THREE.Vector3(-0.085, hipY * 0.52 + lL * 0.5, 0.06 + sw * 0.5); lF = new THREE.Vector3(-0.085, 0.02 + lL, sw);
        rK = new THREE.Vector3(0.085, hipY * 0.52 + rL * 0.5, 0.06 - sw * 0.5); rF = new THREE.Vector3(0.085, 0.02 + rL, -sw);
      } else {
        const kUp = Math.sin(clamp((progress - hitAt) * 3.8) * Math.PI) * 0.16;
        lK = new THREE.Vector3(-0.095, hipY * 0.55 + kUp * 0.5, 0.12); lF = new THREE.Vector3(-0.095, 0.02 + kUp, 0.18);
        rK = new THREE.Vector3(0.095, hipY * 0.48, -0.02); rF = new THREE.Vector3(0.095, 0.02, -0.10);
      }
    } else if (pose === "step_over") {
      const arc = Math.sin(clamp(progress * 0.85 + 0.08) * Math.PI);
      const lift = 0.20 + ease(arc) * 0.22;
      lK = new THREE.Vector3(-0.085, hipY * 0.52, 0.02); lF = new THREE.Vector3(-0.085, 0.02, -0.10);
      rK = new THREE.Vector3(0.092, hipY * 0.68 + lift * 0.35, 0.20);
      rF = new THREE.Vector3(0.092, lift, lerp(-0.02, 0.22, progress));
    } else if (isWalk) {
      const sw = Math.sin(localT * 9.0) * 0.24;
      const lLift = Math.max(0, -Math.sin(localT * 9.0)) * 0.09;
      const rLift = Math.max(0, Math.sin(localT * 9.0)) * 0.09;
      lK = new THREE.Vector3(-0.085, hipY * 0.52 + lLift * 0.5, 0.06 + sw * 0.5);
      rK = new THREE.Vector3(0.085, hipY * 0.52 + rLift * 0.5, 0.06 - sw * 0.5);
      lF = new THREE.Vector3(-0.085, 0.02 + lLift, sw);
      rF = new THREE.Vector3(0.085, 0.02 + rLift, -sw);
    } else {
      lK = new THREE.Vector3(-0.105, hipY * 0.5, 0.03); rK = new THREE.Vector3(0.105, hipY * 0.5, 0.03);
      lF = new THREE.Vector3(-0.09, 0.02, 0.0); rF = new THREE.Vector3(0.09, 0.02, 0.0);
    }
    const legRad = rig.cloakMode === "hollow_clothes" ? 0.026 : 0.0132;
    const armRad = rig.cloakMode === "hollow_clothes" ? 0.024 : 0.0175;
    lLegMesh.geometry.dispose(); lLegMesh.geometry = makeCurvedTube(new THREE.Vector3(-0.070, curHipY, 0), lK, lF, legRad);
    rLegMesh.geometry.dispose(); rLegMesh.geometry = makeCurvedTube(new THREE.Vector3(0.070, curHipY, 0), rK, rF, legRad);
    lFoot.position.set(lF.x, lF.y, lF.z + 0.032); rFoot.position.set(rF.x, rF.y, rF.z + 0.032);

    // Update continuous Bezier arms cleanly (narration-synced hand actions!)
    const lS = new THREE.Vector3(-0.145, 0.43, 0), rS = new THREE.Vector3(0.145, 0.43, 0);
    let lE, rE, lH, rH;
    if (isCardInsert) {
      const ins = ease(Math.min(1, progress * 1.65));
      lE = new THREE.Vector3(-0.20, 0.28, 0.14); lH = new THREE.Vector3(-0.08, 0.30, 0.30);
      rE = new THREE.Vector3(0.25, 0.38, lerp(0.18, 0.42, ins));
      rH = new THREE.Vector3(lerp(0.20, 0.40, ins), lerp(0.36, 0.50, ins), lerp(0.30, 0.72, ins));
    } else if (isAtmTap) {
      const tapY = Math.abs(Math.sin(localT * 15.0)) * 0.05;
      const tapZ = Math.max(0, Math.sin(localT * 15.0)) * 0.04;
      lE = new THREE.Vector3(-0.22, 0.25, 0.14); lH = new THREE.Vector3(-0.16, 0.32 + Math.sin(localT * 7.0) * 0.03, 0.28);
      rE = new THREE.Vector3(0.21, 0.32, 0.24 + tapZ * 0.4); rH = new THREE.Vector3(0.14 + Math.sin(localT * 9.0) * 0.03, 0.38 + tapY, 0.44 + tapZ);
    } else if (pose === "point_up") {
      lE = new THREE.Vector3(-0.32, 0.44, 0.14); lH = new THREE.Vector3(-0.42, 0.78 + Math.sin(localT * 5.0) * 0.025, 0.24);
      rE = new THREE.Vector3(0.25, 0.28, 0.14); rH = new THREE.Vector3(0.28, 0.36 + Math.sin(localT * 4.0) * 0.02, 0.28);
    } else if (isStuffBag) {
      const pA = Math.sin(localT * 11.0) * 0.10;
      lE = new THREE.Vector3(-0.22, 0.24, 0.18); lH = new THREE.Vector3(-0.11, 0.20 - pA, 0.36);
      rE = new THREE.Vector3(0.22, 0.26, 0.22); rH = new THREE.Vector3(0.11, 0.22 + pA, 0.40);
    } else if (pose === "toss_cash") {
      const cyc = (localT * 1.65) % 1.0;
      const lift = Math.sin(cyc * Math.PI);
      lE = new THREE.Vector3(-0.24, 0.34 + lift * 0.16, 0.10); lH = new THREE.Vector3(-0.20, 0.44 + lift * 0.30, 0.24);
      rE = new THREE.Vector3(0.23, 0.32 + lift * 0.08, 0.14); rH = new THREE.Vector3(0.18, 0.42 + lift * 0.18, 0.28);
    } else if (pose === "magic_pull") {
      const snap = Math.sin(localT * 7.0) * 0.07;
      lE = new THREE.Vector3(-0.28, 0.42, 0.14); lH = new THREE.Vector3(-0.30, 0.60 + snap, 0.28);
      rE = new THREE.Vector3(0.26, 0.36, 0.16); rH = new THREE.Vector3(0.24, 0.50 - snap, 0.30);
    } else if (pose === "toast_tip") {
      lE = new THREE.Vector3(-0.22, 0.28, 0.14); lH = new THREE.Vector3(-0.08, 0.26 + Math.sin(localT * 4.5) * 0.03, 0.32);
      rE = new THREE.Vector3(0.22, 0.35, 0.14); rH = new THREE.Vector3(0.18, 0.54 + Math.sin(localT * 5.2) * 0.04, 0.24);
    } else if (pose === "clutch_cash") {
      const sh = Math.sin(localT * 28.0) * 0.014;
      lE = new THREE.Vector3(-0.22, 0.28, 0.14); lH = new THREE.Vector3(-0.05 + sh, 0.34, 0.28);
      rE = new THREE.Vector3(0.22, 0.28, 0.14); rH = new THREE.Vector3(0.12 - sh, 0.35, 0.28);
    } else if (pose === "laugh_wave") {
      const wv = Math.sin(localT * 10.0) * 0.07;
      lE = new THREE.Vector3(-0.23, 0.32, 0.12); lH = new THREE.Vector3(-0.24, 0.48 + wv, 0.24);
      rE = new THREE.Vector3(0.21, 0.30, 0.14); rH = new THREE.Vector3(0.17, 0.42 - wv * 0.3, 0.25);
    } else if (pose === "ask_question") {
      const qBob = Math.sin(localT * 6.0) * 0.03;
      lE = new THREE.Vector3(-0.24, 0.32, 0.12); lH = new THREE.Vector3(-0.22, 0.50 + qBob, 0.26);
      rE = new THREE.Vector3(0.21, 0.28, 0.15); rH = new THREE.Vector3(0.15, 0.38 - qBob, 0.28);
    } else if (pose === "brag_talk") {
      const chop = Math.sin(localT * 9.5) * 0.06;
      lE = new THREE.Vector3(-0.25, 0.34, 0.14); lH = new THREE.Vector3(-0.23, 0.46 + chop, 0.28);
      rE = new THREE.Vector3(0.21, 0.28, 0.16); rH = new THREE.Vector3(0.14, 0.36 + chop * 0.2, 0.30);
    } else if (pose === "notepad_shock") {
      lE = new THREE.Vector3(-0.24, 0.34, 0.12); lH = new THREE.Vector3(-0.22, 0.54, 0.24);
      rE = new THREE.Vector3(0.22, 0.26, 0.15); rH = new THREE.Vector3(0.21, 0.29 + Math.sin(localT * 12) * 0.02, 0.25);
    } else if (pose === "point_tv") {
      if (progress < 0.38) {
        const sip = Math.max(0, Math.sin(localT * 4.5)) * 0.12;
        lE = new THREE.Vector3(-0.195, 0.22, 0.06); lH = new THREE.Vector3(-0.13, 0.11, 0.20);
        rE = new THREE.Vector3(0.21, 0.28, 0.14); rH = new THREE.Vector3(0.12, 0.32 + sip, 0.26);
      } else {
        lE = new THREE.Vector3(-0.27, 0.42, 0.12); lH = new THREE.Vector3(-0.32, 0.74 + Math.sin(localT * 12) * 0.02, 0.18);
        rE = new THREE.Vector3(0.20, 0.24, 0.12); rH = new THREE.Vector3(0.14, 0.18, 0.24);
      }
    } else if (pose === "donut_bite") {
      lE = new THREE.Vector3(-0.195, 0.22, 0.06); lH = new THREE.Vector3(-0.13, 0.11, 0.20);
      if (progress < 0.40) {
        const bite = Math.abs(Math.sin(localT * 6.8)) * 0.12;
        rE = new THREE.Vector3(0.21, 0.30, 0.16); rH = new THREE.Vector3(0.10, 0.40 + bite, 0.27);
      } else {
        rE = new THREE.Vector3(0.22, 0.28, 0.14); rH = new THREE.Vector3(0.16, 0.34, 0.26);
      }
    } else if (pose === "arrest_point") {
      lE = new THREE.Vector3(-0.21, 0.26, 0.06); lH = new THREE.Vector3(-0.15, 0.12, 0.16);
      rE = new THREE.Vector3(0.22, 0.36, 0.18); rH = new THREE.Vector3(0.18, 0.44 + Math.sin(localT * 8.0) * 0.025, 0.42);
    } else if (pose === "eat_noodles") {
      const slurp = Math.max(0, Math.sin(localT * 6.5)) * 0.14;
      lE = new THREE.Vector3(-0.19, 0.23, 0.08); lH = new THREE.Vector3(-0.10, 0.10, 0.22);
      rE = new THREE.Vector3(0.20, 0.29, 0.16); rH = new THREE.Vector3(0.08, 0.36 + slurp, 0.28);
    } else if (pose === "laugh_point_down") {
      const pts = Math.sin(localT * 12.0) * 0.045;
      lE = new THREE.Vector3(-0.18, 0.38, 0.24); lH = new THREE.Vector3(0.28, 0.16 + pts, 0.44);
      rE = new THREE.Vector3(0.21, 0.34, 0.16); rH = new THREE.Vector3(0.18, 0.45 - pts * 0.4, 0.27);
    } else if (pose === "angry_fists") {
      const f = Math.sin(localT * 18.0) * 0.055;
      lE = new THREE.Vector3(-0.26, 0.30, 0.12); lH = new THREE.Vector3(-0.18, 0.47 + f, 0.32);
      rE = new THREE.Vector3(0.26, 0.30, 0.12); rH = new THREE.Vector3(0.18, 0.47 - f, 0.32);
    } else if (pose === "flick_switch") {
      const tap = ease(Math.min(1, progress * 1.8));
      lE = new THREE.Vector3(-0.195, 0.22, 0.03); lH = new THREE.Vector3(-0.175, 0.05, 0.07);
      rE = new THREE.Vector3(0.23, 0.38, lerp(0.14, 0.26, tap));
      rH = new THREE.Vector3(lerp(0.22, 0.36, tap), lerp(0.32, 0.56, tap), lerp(0.22, 0.48, tap));
    } else if (isSnap) {
      const snapPop = progress >= 0.24 && progress <= 0.46 ? ease((progress - 0.24) / 0.22) : (progress > 0.46 ? 1.0 : 0.0);
      lE = new THREE.Vector3(-0.195, 0.22, 0.04); lH = new THREE.Vector3(-0.175, 0.08, 0.10);
      rE = new THREE.Vector3(0.24, 0.36 + snapPop * 0.08, 0.20);
      rH = new THREE.Vector3(0.18, lerp(0.36, 0.58, snapPop), 0.36);
    } else if (isGrope) {
      const feel = Math.sin(localT * 5.2) * 0.06;
      lE = new THREE.Vector3(-0.20, 0.36, 0.22); lH = new THREE.Vector3(-0.15, 0.46 + feel, 0.48);
      rE = new THREE.Vector3(0.20, 0.36, 0.22); rH = new THREE.Vector3(0.15, 0.46 - feel, 0.48);
    } else if (isBump) {
      if (progress < 0.42) {
        const feel = Math.sin(localT * 6.0) * 0.05;
        lE = new THREE.Vector3(-0.20, 0.36, 0.22); lH = new THREE.Vector3(-0.15, 0.46 + feel, 0.46);
        rE = new THREE.Vector3(0.20, 0.36, 0.22); rH = new THREE.Vector3(0.15, 0.46 - feel, 0.46);
      } else {
        const sh = Math.sin(localT * 14.0) * 0.02;
        lE = new THREE.Vector3(-0.26, 0.46, 0.14); lH = new THREE.Vector3(-0.12 + sh, 0.72, 0.26);
        rE = new THREE.Vector3(0.26, 0.46, 0.14); rH = new THREE.Vector3(0.12 - sh, 0.72, 0.26);
      }
    } else if (isSneak) {
      const tip = Math.sin(localT * 10.0) * 0.04;
      lE = new THREE.Vector3(-0.23, 0.26, 0.12); lH = new THREE.Vector3(-0.18, 0.28 + tip, 0.28);
      rE = new THREE.Vector3(0.22, 0.30, 0.18); rH = new THREE.Vector3(0.14, 0.38 - tip * 0.4, 0.34);
    } else if (pose === "cover_eyes" || pose === "crash_mailbox") {
      const jolt = Math.sin(localT * 16.0) * 0.018;
      lE = new THREE.Vector3(-0.26, 0.46, 0.14); lH = new THREE.Vector3(-0.11 + jolt, 0.72, 0.28);
      rE = new THREE.Vector3(0.26, 0.46, 0.14); rH = new THREE.Vector3(0.11 - jolt, 0.72, 0.28);
    } else if (pose === "shine_light") {
      const sweep = Math.sin(localT * 2.4) * 0.14;
      lE = new THREE.Vector3(-0.195, 0.22, 0.04); lH = new THREE.Vector3(-0.175, 0.06, 0.08);
      rE = new THREE.Vector3(0.22, 0.31, 0.20); rH = new THREE.Vector3(0.16 + sweep, 0.42, 0.42);
    } else if (pose === "hold_phone") {
      const rec = Math.sin(localT * 12.0) * 0.015;
      lE = new THREE.Vector3(-0.28, 0.52, 0.16); lH = new THREE.Vector3(-0.08 + rec, 0.77, 0.28);
      rE = new THREE.Vector3(0.22, 0.34, 0.18); rH = new THREE.Vector3(0.14, 0.54, 0.35);
    } else if (pose === "hold_prop") {
      const bob = Math.sin(localT * 4.2) * 0.03;
      lE = new THREE.Vector3(-0.205, 0.24, 0.06); lH = new THREE.Vector3(-0.18, 0.10 + bob * 0.4, 0.16);
      rE = new THREE.Vector3(0.22, 0.30, 0.16); rH = new THREE.Vector3(0.14, 0.42 + bob, 0.32);
    } else if (isArmsUp) {
      const shake = Math.sin(localT * 18.0) * 0.015;
      lE = new THREE.Vector3(-0.26, 0.46, 0.06); lH = new THREE.Vector3(-0.24 + shake, 0.70, 0.14);
      rE = new THREE.Vector3(0.26, 0.46, 0.06); rH = new THREE.Vector3(0.24 - shake, 0.70, 0.14);
    } else if (isReach) {
      lE = new THREE.Vector3(-0.195, 0.22, 0.02); lH = new THREE.Vector3(-0.175, 0.04, 0.06);
      rE = new THREE.Vector3(0.20, 0.32, 0.22); rH = new THREE.Vector3(0.12, 0.40 + Math.sin(localT * 6) * 0.03, 0.42);
    } else if (isSleep) {
      lE = new THREE.Vector3(-0.24, 0.34, 0.22); lH = new THREE.Vector3(-0.07, 0.34, 0.42);
      rE = new THREE.Vector3(0.24, 0.34, 0.22); rH = new THREE.Vector3(0.07, 0.34, 0.42);
    } else if (isCelebrate) {
      const wv = Math.sin(localT * 6.5) * 0.05;
      if (hasProp) {
        lE = new THREE.Vector3(-0.195, 0.22, 0.03); lH = new THREE.Vector3(-0.175, 0.05, 0.08);
        rE = new THREE.Vector3(0.21, 0.30, 0.14); rH = new THREE.Vector3(0.17, 0.44 - wv * 0.4, 0.26);
      } else {
        lE = new THREE.Vector3(-0.22, 0.32, 0.06); lH = new THREE.Vector3(-0.21, 0.50 + wv, 0.14);
        rE = new THREE.Vector3(0.22, 0.32, 0.06); rH = new THREE.Vector3(0.21, 0.52 - wv, 0.14);
      }
    } else if (isShock && !hasProp && !isSeated) {
      lE = new THREE.Vector3(-0.22, 0.28, 0.12); lH = new THREE.Vector3(-0.18, 0.48, 0.22);
      rE = new THREE.Vector3(0.22, 0.28, 0.12); rH = new THREE.Vector3(0.18, 0.48, 0.22);
    } else if (isBunk) {
      if (pose === "bunk_slump") {
        lE = new THREE.Vector3(-0.19, 0.22, 0.14); lH = new THREE.Vector3(-0.11, 0.16, 0.28);
        rE = new THREE.Vector3(0.19, 0.22, 0.14); rH = new THREE.Vector3(0.11, 0.16, 0.28);
      } else {
        lE = new THREE.Vector3(-0.19, 0.23, 0.08); lH = new THREE.Vector3(-0.10, 0.10, 0.22);
        if (hasProp) {
          rE = new THREE.Vector3(0.195, 0.25, 0.14); rH = new THREE.Vector3(0.12, 0.29 + Math.sin(localT * 3.4) * 0.02, 0.27);
        } else {
          rE = new THREE.Vector3(0.19, 0.23, 0.08); rH = new THREE.Vector3(0.10, 0.10, 0.22);
        }
      }
    } else if (isJail) {
      lE = new THREE.Vector3(-0.19, 0.22, 0.04); lH = new THREE.Vector3(-0.15, 0.06, 0.12);
      rE = new THREE.Vector3(0.19, 0.22, 0.04); rH = new THREE.Vector3(0.15, 0.06, 0.12);
    } else if (pose === "hold_bag") {
      const sh = Math.sin(localT * 6.0) * 0.03;
      lE = new THREE.Vector3(-0.24, 0.34, 0.14); lH = new THREE.Vector3(-0.19, 0.56 + sh, 0.24);
      rE = new THREE.Vector3(0.24, 0.30, 0.09); rH = new THREE.Vector3(0.28, 0.14 + Math.sin(localT * 3.8) * 0.02, 0.16);
    } else if (pose === "step_over") {
      const bal = Math.sin(localT * 4.5) * 0.04;
      lE = new THREE.Vector3(-0.24, 0.30, 0.04); lH = new THREE.Vector3(-0.30, 0.16 + bal, 0.12);
      rE = new THREE.Vector3(0.24, 0.30, 0.04); rH = new THREE.Vector3(0.30, 0.16 - bal, 0.12);
    } else if (isWalk) {
      const sw = Math.sin(localT * 9.0) * 0.16;
      if (isJail || cfg.hand_prop === "cuffs" || pose === "cuffed_shuffle") {
        const bounce = Math.sin(localT * 9.0) * 0.02;
        lE = new THREE.Vector3(-0.18, 0.20, 0.14); lH = new THREE.Vector3(-0.055, 0.18 + bounce, 0.26);
        rE = new THREE.Vector3(0.18, 0.20, 0.14); rH = new THREE.Vector3(0.055, 0.18 + bounce, 0.26);
      } else {
        lE = new THREE.Vector3(-0.195, 0.22, sw * 0.5); lH = new THREE.Vector3(-0.17, 0.03, sw);
        rE = new THREE.Vector3(0.195, 0.26, hasProp ? 0.18 : -sw * 0.5); rH = new THREE.Vector3(0.17, hasProp ? 0.32 : 0.03, hasProp ? 0.30 : -sw);
      }
    } else if (hasProp) {
      lE = new THREE.Vector3(-0.195, 0.22, 0.02); lH = new THREE.Vector3(-0.175, 0.04, 0.05);
      rE = new THREE.Vector3(0.205, 0.26, 0.15); rH = new THREE.Vector3(0.15, 0.35 + Math.sin(localT * 3.8) * 0.025, 0.27);
    } else if (isSeated) {
      lE = new THREE.Vector3(-0.24, 0.34, 0.10); lH = new THREE.Vector3(-0.20, 0.44, 0.24 + Math.sin(localT * 2.8) * 0.015);
      rE = new THREE.Vector3(0.24, 0.34, 0.10); rH = new THREE.Vector3(0.20, 0.46, 0.24 + Math.cos(localT * 3.1) * 0.015);
    } else {
      lE = new THREE.Vector3(-0.195, 0.22, 0.02); lH = new THREE.Vector3(-0.175, 0.04, 0.05 + Math.sin(localT * 3.1) * 0.012);
      rE = new THREE.Vector3(0.195, 0.22, 0.02); rH = new THREE.Vector3(0.175, 0.04, 0.05 + Math.cos(localT * 3.4) * 0.012);
    }
    lArmMesh.geometry.dispose(); lArmMesh.geometry = makeCurvedTube(lS, lE, lH, armRad);
    rArmMesh.geometry.dispose(); rArmMesh.geometry = makeCurvedTube(rS, rE, rH, armRad);
    lHand.position.copy(lH); rHand.position.copy(rH);

    paintFaceCanvas(faceCtx, faceCanvas.width, faceCanvas.height, cfg, localT, sceneData.action, hasShades);
    faceTex.needsUpdate = true;

    if (rig.cloakMode && rig.cloakMode !== "hollow_clothes" && rig.cloakMats && rig.cloakMats.length) {
      const alpha = rig.cloakMode === "fade"
        ? lerp(1.0, 0.20, ease(clamp((progress - 0.22) * 2.2)))
        : (0.22 + Math.sin(localT * 8.0) * 0.05);
      for (const entry of rig.cloakMats) {
        entry.mat.opacity = clamp(entry.baseOp * alpha * (entry.isOutline ? 0.65 : 1.0), 0.08, 1.0);
      }
    }
  }

  // ---------- 11 PHOTOREAL-TEXTURED ARCHITECTURAL SETS (ZERO CARTOON OUTLINES!) ----------
  _buildATM3D() {
    const grp = new THREE.Group();
    const steelBump = makeNoiseBumpTex(128, 18, 2, 3, 21);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.32, metalness: 0.65, bumpMap: steelBump, bumpScale: 0.012 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.85, bumpMap: steelBump, bumpScale: 0.008 });
    const base = new THREE.Mesh(makeBevelBox(1.22, 2.42, 0.90, 0.04), bodyMat);
    base.position.y = 1.21; base.castShadow = true; base.receiveShadow = true; grp.add(base);

    const signTex = makeCanvasTex(256, 96, (g, w, h) => {
      g.fillStyle = "#090d1f"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#22d3ee"; g.font = "900 52px Impact"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("24H ATM", w / 2, h / 2 + 2);
    });
    const sign = new THREE.Mesh(makeBevelBox(1.08, 0.36, 0.94, 0.02), new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0x38bdf8, emissiveIntensity: 1.4 }));
    sign.position.set(0, 2.52, 0.02); grp.add(sign);

    const scrTex = makeCanvasTex(256, 192, (g, w, h) => {
      g.fillStyle = "#022c22"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#34d399"; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
      g.fillStyle = "#34d399"; g.font = "900 28px Consolas"; g.textAlign = "center"; g.fillText("DISPENSING", w / 2, 62);
      g.fillStyle = "#facc15"; g.font = "900 44px Impact"; g.fillText("$$$ BUG", w / 2, 128);
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.56), new THREE.MeshStandardMaterial({ map: scrTex, emissiveMap: scrTex, emissive: 0x10b981, emissiveIntensity: 1.35 }));
    screen.position.set(0, 1.58, 0.455); grp.add(screen);

    const kPadTex = makeCanvasTex(320, 192, (g, w, h) => {
      g.fillStyle = "#1e293b"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#475569"; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
      const keys = ["1","2","3","CLR","4","5","6","0","7","8","9","ENT"];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
        const idx = r * 4 + c, kx = 22 + c * 70, ky = 20 + r * 54;
        g.fillStyle = idx === 3 ? "#b91c1c" : idx === 11 ? "#15803d" : "#334155";
        g.fillRect(kx, ky, 56, 40); g.strokeStyle = "#64748b"; g.lineWidth = 2; g.strokeRect(kx, ky, 56, 40);
        g.fillStyle = "#f8fafc"; g.font = "900 22px Consolas"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(keys[idx], kx + 28, ky + 21);
      }
    });
    const keypad = new THREE.Mesh(makeBevelBox(0.62, 0.24, 0.16, 0.02), new THREE.MeshStandardMaterial({ map: kPadTex, roughness: 0.56, metalness: 0.25 }));
    keypad.position.set(-0.12, 1.14, 0.48); keypad.rotation.x = -0.3; grp.add(keypad);
    const chute = new THREE.Mesh(makeBevelBox(0.58, 0.12, 0.14, 0.015), new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.75, roughness: 0.3 }));
    chute.position.set(-0.08, 0.86, 0.47); grp.add(chute);
    const chuteLip = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.04), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
    chuteLip.position.set(-0.08, 0.90, 0.53); grp.add(chuteLip);
    const cardSlot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.08), new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.0 }));
    cardSlot.position.set(0.32, 1.32, 0.46); grp.add(cardSlot);

    const atmGlow = new THREE.PointLight(0x34d399, 1.15, 4.8, 1.6);
    atmGlow.position.set(0, 1.48, 1.15); grp.add(atmGlow);
    return grp;
  }

  _buildWheel3D(r = 0.26, w = 0.16) {
    const wg = new THREE.Group();
    const tireTex = makeCanvasTex(128, 128, (g, s) => {
      g.fillStyle = "#111827"; g.fillRect(0, 0, s, s);
      g.fillStyle = "#1f2937";
      for (let i = 0; i < s; i += 10) g.fillRect(0, i, s, 4);
    });
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 24), new THREE.MeshStandardMaterial({ map: tireTex, roughness: 0.85 }));
    tire.rotation.x = Math.PI / 2; tire.castShadow = true; wg.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.015, 16), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.18 }));
    rim.rotation.x = Math.PI / 2; wg.add(rim);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.48, r * 0.48, w + 0.022, 12), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }));
    disc.rotation.x = Math.PI / 2; wg.add(disc);
    for (let s = 0; s < 5; s++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(r * 0.92, r * 0.14, w + 0.026), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.9, roughness: 0.15 }));
      sp.rotation.z = (s * Math.PI) / 5; wg.add(sp);
    }
    return wg;
  }

  _buildSedanCar(colHex, openTrunk = false) {
    const car = new THREE.Group();
    const sh = new THREE.Shape();
    sh.moveTo(-1.18, 0.20); sh.lineTo(1.18, 0.20); sh.lineTo(1.15, 0.54); sh.lineTo(0.60, 0.64);
    sh.lineTo(0.28, 1.04); sh.lineTo(-0.50, 1.04); sh.lineTo(-0.96, 0.65); sh.lineTo(-1.18, 0.52); sh.closePath();
    const chassisGeo = new THREE.ExtrudeGeometry(sh, { depth: 1.02, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4 });
    chassisGeo.center();
    const chassis = new THREE.Mesh(chassisGeo, new THREE.MeshStandardMaterial({ color: colHex, roughness: 0.16, metalness: 0.65 }));
    chassis.position.y = 0.60; chassis.castShadow = true; chassis.receiveShadow = true; car.add(chassis);
    if (openTrunk) {
      const lid = new THREE.Mesh(makeBevelBox(0.54, 0.06, 0.98, 0.02), new THREE.MeshStandardMaterial({ color: colHex, roughness: 0.18, metalness: 0.62 }));
      lid.position.set(-0.90, 0.92, 0); lid.rotation.z = -0.82; lid.castShadow = true; car.add(lid);
      const cav = new THREE.Mesh(makeBevelBox(0.36, 0.06, 0.84, 0.015), new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.88 }));
      cav.position.set(-0.94, 0.54, 0); car.add(cav);
    }

    const glass = new THREE.Mesh(makeBevelBox(0.92, 0.32, 1.07, 0.04), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.06, metalness: 0.92 }));
    glass.position.set(-0.08, 0.84, 0); car.add(glass);
    const windSh = new THREE.Mesh(makeBevelBox(0.26, 0.32, 0.96, 0.02), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.08, metalness: 0.90 }));
    windSh.position.set(0.32, 0.82, 0); windSh.rotation.z = 0.52; car.add(windSh);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.62), new THREE.MeshStandardMaterial({ color: 0x090d16, metalness: 0.7, roughness: 0.3 }));
    grille.position.set(1.18, 0.38, 0); car.add(grille);
    const rearBumper = new THREE.Mesh(makeBevelBox(0.10, 0.12, 1.06, 0.02), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
    rearBumper.position.set(-1.18, 0.30, 0); car.add(rearBumper);
    for (const wz of [-0.58, 0.58]) {
      const mirror = new THREE.Mesh(makeBevelBox(0.09, 0.07, 0.12, 0.015), new THREE.MeshStandardMaterial({ color: colHex, roughness: 0.2 }));
      mirror.position.set(0.32, 0.72, wz); car.add(mirror);
    }

    for (const wx of [-0.70, 0.70]) for (const wz of [-0.54, 0.54]) {
      const w = this._buildWheel3D(0.24, 0.15);
      w.position.set(wx, 0.24, wz); car.add(w);
    }
    for (const tz of [-0.36, 0.36]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.24), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      hl.position.set(1.16, 0.44, tz); car.add(hl);
    }
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 0.94), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.4 }));
    tailBar.position.set(-1.17, 0.46, 0); car.add(tailBar);
    this._addContactAO(car, 0, 0, 0, 1.35, 0.78, 0.52);
    return car;
  }

  _buildCityATMSet(opts = {}) {
    this.scene.fog = new THREE.FogExp2(0x0b152c, 0.014);
    this._addSkyDome("#060e24", "#172554", "#3b82f6", true, false);
    this.hemi.color.setHex(0xcbd5e1); this.hemi.groundColor.setHex(0x334155); this.hemi.intensity = 0.78;
    this.keyLight.color.setHex(0xe0f2fe); this.keyLight.intensity = 1.45;
    this.spotPool.color.setHex(0xfef08a); this.spotPool.intensity = 18;

    const roadBump = makeNoiseBumpTex(256, 36, 12, 12, 5);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.16, metalness: 0.48, bumpMap: roadBump, bumpScale: 0.015 }));
    road.rotation.x = -Math.PI / 2; road.receiveShadow = true; this.setGroup.add(road);
    this._addStreetTree(-4.2, 0.06, -1.65, 1.15);
    this._addStreetTree(3.6, 0.06, -1.85, 1.25);

    const walkTex = makeCanvasTex(512, 512, (g, w, h) => {
      g.fillStyle = "#94a3b8"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(15,23,42,0.28)"; g.lineWidth = 4;
      for (let i = 0; i <= 4; i++) {
        g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke();
        g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke();
      }
      g.fillStyle = "#eab308"; g.fillRect(0, h - 18, w, 18);
    }, 6, 3);
    const sidewalk = new THREE.Mesh(makeBevelBox(28, 0.14, 5.2, 0.02), new THREE.MeshStandardMaterial({ map: walkTex, bumpMap: roadBump, bumpScale: 0.01, roughness: 0.82 }));
    sidewalk.position.set(0, 0.03, -2.55); sidewalk.receiveShadow = true; this.setGroup.add(sidewalk);

    // Architectural Bank + Neighboring Lit Downtown Shops extending down the street!
    const bankTex = makeCanvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#334155"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#1e293b"; g.lineWidth = 3;
      for (let r = 0; r < 8; r++) {
        const y = r * 32; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        for (let x = (r % 2) * 32; x < w; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); }
      }
    }, 5, 4);
    const bank = new THREE.Mesh(new THREE.BoxGeometry(10.5, 6.8, 3.2), new THREE.MeshStandardMaterial({ map: bankTex, bumpMap: roadBump, bumpScale: 0.02, roughness: 0.78 }));
    bank.position.set(-0.5, 3.4, -3.5); bank.castShadow = true; bank.receiveShadow = true; this.setGroup.add(bank);

    // Distant architectural mullioned storefront windows for realistic street depth (no flat cream slab!)
    const storeWinTex = makeCanvasTex(160, 240, (g, w, h) => {
      const wg = g.createLinearGradient(0, 0, 0, h);
      wg.addColorStop(0, "#1e293b"); wg.addColorStop(0.55, "#475569"); wg.addColorStop(1, "#92400e");
      g.fillStyle = wg; g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(254,243,199,0.22)"; g.fillRect(14, 18, w - 28, h * 0.65);
      g.strokeStyle = "#0f172a"; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
      g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h * 0.48); g.lineTo(w, h * 0.48); g.stroke();
    });
    for (const wx of [-3.2, -1.6]) {
      const wPane = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.9), new THREE.MeshBasicMaterial({ map: storeWinTex }));
      wPane.position.set(wx, 1.85, -1.87); this.setGroup.add(wPane);
    }
    const shop = new THREE.Mesh(new THREE.BoxGeometry(4.5, 6.2, 3.0), new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 }));
    shop.position.set(-6.8, 3.1, -4.8); this.setGroup.add(shop);
    const rAlley = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.8, 5.5), new THREE.MeshStandardMaterial({ map: bankTex, roughness: 0.82 }));
    rAlley.position.set(4.45, 3.4, -0.5); this.setGroup.add(rAlley);
    for (const bx of [-0.45, 2.38]) {
      const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.78, 12), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 }));
      bol.position.set(bx, 0.42, -0.25); bol.castShadow = true;
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.14, 12), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 }));
      tip.position.set(bx, 0.76, -0.25); this.setGroup.add(bol, tip);
    }

    const plaqueTex = makeCanvasTex(256, 64, (g, w, h) => {
      g.fillStyle = "#0f172a"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#facc15"; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = "#fef08a"; g.font = "900 26px Georgia"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("FIRST CITY BANK", w / 2, h / 2);
    });
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.55, 0.12), new THREE.MeshStandardMaterial({ map: plaqueTex }));
    plaque.position.set(-1.5, 4.1, -1.86); this.setGroup.add(plaque);

    const colMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, bumpMap: roadBump, bumpScale: 0.008 });
    for (const cx of [-3.8, -2.2, -0.5, 0.85]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 4.9, 18), colMat);
      col.position.set(cx, 2.45, -1.82); col.castShadow = true; col.receiveShadow = true; this.setGroup.add(col);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 0.56), colMat);
      plinth.position.set(cx, 0.18, -1.82); this.setGroup.add(plinth);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 0.54), colMat);
      cap.position.set(cx, 4.78, -1.82); this.setGroup.add(cap);
    }

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 4.8, 12), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    pole.position.set(-2.9, 2.4, 0.6); this.setGroup.add(pole);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    globe.position.set(-2.9, 4.85, 0.6); this.setGroup.add(globe);
    const lampCone = new THREE.Mesh(new THREE.ConeGeometry(1.4, 4.6, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.055, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    lampCone.position.set(-2.9, 2.55, 0.6); this.setGroup.add(lampCone);

    const car = this._buildSedanCar(0xb91c1c, Boolean(opts.isCoupe));
    if (opts.isCoupe) {
      // Coupe backed cleanly onto road along sidewalk curb (tires sit flush on y=0 asphalt!)
      car.position.set(-1.62, 0.0, 0.64); car.rotation.y = Math.PI - 0.16; this.setGroup.add(car);
    } else {
      car.position.set(-1.75, 0.0, 0.85); car.rotation.y = 0.35; this.setGroup.add(car);
    }

    const atm = this._buildATM3D();
    atm.position.set(1.48, 0.1, -1.35); atm.rotation.y = -0.35; this.setGroup.add(atm);

    // Silent / Dark Bank Alarm Bell & Strobe Dome overhead (centered cleanly in frame on alarm scene!)
    const alX = opts.isAlarm ? 0.34 : 1.18;
    const alY = opts.isAlarm ? 2.55 : 3.02;
    const alZ = opts.isAlarm ? -1.48 : -1.78;
    const alarmBox = new THREE.Mesh(makeBevelBox(0.62, 0.44, 0.16, 0.02), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 }));
    alarmBox.position.set(alX, alY, alZ); this.setGroup.add(alarmBox);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 16), new THREE.MeshStandardMaterial({ color: 0x71717a, metalness: 0.8, roughness: 0.28 }));
    bell.rotation.x = Math.PI / 2; bell.position.set(alX - 0.13, alY, alZ + 0.10); this.setGroup.add(bell);
    const darkDome = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), new THREE.MeshStandardMaterial({ color: 0x450a0a, roughness: 0.25, metalness: 0.2 }));
    darkDome.position.set(alX + 0.13, alY, alZ + 0.10); this.setGroup.add(darkDome);
    if (opts.isAlarm) {
      const offTex = makeCanvasTex(190, 62, (g, w, h) => {
        g.fillStyle = "#090d16"; g.fillRect(0, 0, w, h); g.strokeStyle = "#475569"; g.lineWidth = 4; g.strokeRect(3, 3, w - 6, h - 6);
        g.fillStyle = "#cbd5e1"; g.font = "900 22px Consolas"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("ALARM: OFF", w / 2, h / 2);
      });
      const offBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.28), new THREE.MeshBasicMaterial({ map: offTex }));
      offBadge.position.set(alX, alY - 0.36, alZ + 0.09); this.setGroup.add(offBadge);
    }

    const cashMat = new THREE.MeshStandardMaterial({ map: makeCashBundleTex(), roughness: 0.50 });
    const stackCount = opts.isTap ? 26 : (opts.isCoupe ? 12 : 7);
    const R = seededRng(31);
    for (let k = 0; k < stackCount; k++) {
      const st = new THREE.Mesh(makeBevelBox(0.36, 0.09, 0.19, 0.01), cashMat);
      if (opts.isTap) {
        st.position.set(1.06 + R() * 0.65, 0.15 + Math.floor(k / 5) * 0.095, -0.92 + R() * 0.48);
      } else if (opts.isCoupe) {
        st.position.set(0.16 + (k % 2) * 0.28, 0.16 + Math.floor(k / 2) * 0.095, -0.78 + (k % 3) * 0.10);
      } else {
        st.position.set(1.02 + (k % 2) * 0.30, 0.16 + Math.floor(k / 2) * 0.10, -0.62 + (k % 3) * 0.12);
      }
      st.rotation.y = k * 0.48; st.castShadow = true; this.setGroup.add(st);
    }
    const atmBag = this._buildDuffel3D(opts.isCoupe ? 1.06 : 0.96, Boolean(opts.isCoupe || opts.isTap));
    if (opts.isCoupe) {
      atmBag.position.set(-0.16, 0.09, 0.14); atmBag.rotation.y = 0.28;
    } else if (opts.isTap) {
      atmBag.position.set(0.86, 0.08, -0.14); atmBag.rotation.y = -0.45;
    } else {
      atmBag.position.set(1.08, 0.08, -0.25); atmBag.rotation.y = -0.45;
    }
    this.setGroup.add(atmBag);
  }

  _buildATMInsertSet() {
    this.scene.fog = new THREE.FogExp2(0x0b152c, 0.014);
    this._addSkyDome("#060e24", "#172554", "#0f172a", true, false);
    this.hemi.intensity = 0.78; this.keyLight.intensity = 1.35;
    const bump = makeNoiseBumpTex(256, 26, 5, 4, 33);
    const brickTex = makeCanvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#3b231b"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#1c1917"; g.lineWidth = 3;
      for (let r = 0; r < 8; r++) {
        const y = r * 32; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        for (let x = (r % 2) * 32; x < w; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); }
      }
    }, 3, 3);
    const back = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 0.5), new THREE.MeshStandardMaterial({ map: brickTex, bumpMap: bump, bumpScale: 0.025, roughness: 0.85 }));
    back.position.set(0, 2.2, -1.65); this.setGroup.add(back);

    // Brushed stainless-steel ATM vestibule surround + dome security camera
    const fascia = new THREE.Mesh(makeBevelBox(2.65, 3.8, 0.75, 0.04), new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.78, roughness: 0.28, bumpMap: bump, bumpScale: 0.008 }));
    fascia.position.set(0.35, 1.55, -1.10); fascia.castShadow = true; fascia.receiveShadow = true; this.setGroup.add(fascia);
    const inset = new THREE.Mesh(makeBevelBox(2.15, 2.95, 0.85, 0.03), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 }));
    inset.position.set(0.35, 1.60, -1.0); this.setGroup.add(inset);

    const camDome = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.12, metalness: 0.9 }));
    camDome.position.set(-0.75, 3.2, -0.78); this.setGroup.add(camDome);
    const camLed = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    camLed.position.set(-0.70, 3.12, -0.66); this.setGroup.add(camLed);

    const scrDyn = makeDynCanvasTex(360, 260);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 1.12), new THREE.MeshBasicMaterial({ map: scrDyn.tex }));
    scr.position.set(0.35, 2.02, -0.56); this.setGroup.add(scr);
    this.animObjs.push({
      kind: "dynCanvas", tex: scrDyn.tex, ctx: scrDyn.ctx, w: 360, h: 260, lastBucket: -1,
      getBucket: (lt, prog) => prog >= 0.58 ? 1 : 0,
      draw: (g, w, h, lt, prog) => {
        const inserted = prog >= 0.58;
        g.fillStyle = inserted ? "#022c22" : "#061529"; g.fillRect(0, 0, w, h);
        g.fillStyle = inserted ? "#064e3b" : "#0f172a"; g.fillRect(0, 0, w, 46);
        g.fillStyle = "#34d399"; g.font = "900 18px Consolas"; g.textAlign = "center"; g.fillText("FIRST CITY ATM  |  01:00 AM", w / 2, 30);
        g.fillStyle = inserted ? "#facc15" : "#e2e8f0"; g.font = "900 22px Consolas"; g.textAlign = "center";
        g.fillText(inserted ? "READING DEBIT CHIP..." : "BALANCE:  $0.00", w / 2, 102);
        g.fillStyle = inserted ? "#22c55e" : "#38bdf8"; g.font = "900 32px Impact";
        g.fillText(inserted ? "CARD ACCEPTED" : "INSERT DEBIT CARD", w / 2, 174);
        g.fillStyle = "#94a3b8"; g.font = "900 17px Consolas";
        g.fillText(inserted ? "VERIFYING DAILY LIMIT..." : "01:00 AM  |  TAP OR SWIPE", w / 2, 228);
      },
    });

    const padTex = makeCanvasTex(512, 320, (g, w, h) => {
      g.fillStyle = "#94a3b8"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#475569"; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
      const labels = ["1","2","3","4","5","6","7","8","9","CLR","0","ENT"];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
        const idx = r * 3 + c, kx = 36 + c * 104, ky = 28 + r * 68;
        g.fillStyle = idx === 9 ? "#dc2626" : idx === 11 ? "#16a34a" : "#e2e8f0";
        g.fillRect(kx, ky, 88, 56); g.strokeStyle = "#334155"; g.lineWidth = 4; g.strokeRect(kx, ky, 88, 56);
        g.fillStyle = idx === 9 || idx === 11 ? "#ffffff" : "#0f172a";
        g.font = "900 30px Consolas"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(labels[idx], kx + 44, ky + 30);
      }
      g.fillStyle = "#0f172a"; g.fillRect(380, 48, 96, 220);
      g.fillStyle = "#22c55e"; g.fillRect(396, 72, 64, 20);
    });
    const kPad = new THREE.Mesh(makeBevelBox(1.22, 0.76, 0.22, 0.025), new THREE.MeshStandardMaterial({ map: padTex, metalness: 0.42, roughness: 0.42 }));
    kPad.position.set(-0.08, 1.04, -0.44); kPad.rotation.x = -0.35; this.setGroup.add(kPad);
    const reader = new THREE.Mesh(makeBevelBox(0.38, 0.26, 0.20, 0.02), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.28 }));
    reader.position.set(0.46, 1.18, -0.32); this.setGroup.add(reader);
    const readerLed = new THREE.Mesh(makeBevelBox(0.32, 0.05, 0.03, 0.01), new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x22c55e, emissiveIntensity: 1.5 }));
    readerLed.position.set(0.46, 1.26, -0.21); this.setGroup.add(readerLed);
    const atmSlot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.08), new THREE.MeshBasicMaterial({ color: 0x090d16 }));
    atmSlot.position.set(0.46, 1.15, -0.21); this.setGroup.add(atmSlot);
    const atmL = new THREE.PointLight(0x34d399, 1.75, 6.0, 1.5); atmL.position.set(0.35, 2.55, 0.25); this.setGroup.add(atmL);
  }

  _buildServerRoomSet() {
    this.scene.fog = new THREE.FogExp2(0x060b19, 0.038);
    this._addSkyDome("#030712", "#091024", "#111827", false, false);
    this.hemi.intensity = 0.65; this.keyLight.color.setHex(0x93c5fd); this.keyLight.intensity = 1.05;

    const bump = makeNoiseBumpTex(256, 20, 6, 6, 41);
    const tileTex = makeCanvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#111827"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#1e293b"; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
    }, 8, 8);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 26), new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.22, metalness: 0.55, bumpMap: bump, bumpScale: 0.008 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.setGroup.add(floor);

    // Overhead cable ladder & dynamic server reboot wall monitor!
    const clkDyn = makeDynCanvasTex(360, 160);
    const clk = new THREE.Mesh(makeBevelBox(2.4, 1.05, 0.14, 0.02), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    clk.position.set(0, 2.85, -1.55); this.setGroup.add(clk);
    const clkScr = new THREE.Mesh(new THREE.PlaneGeometry(2.22, 0.90), new THREE.MeshBasicMaterial({ map: clkDyn.tex }));
    clkScr.position.set(0, 2.85, -1.47); this.setGroup.add(clkScr);
    this.animObjs.push({
      kind: "dynCanvas", tex: clkDyn.tex, ctx: clkDyn.ctx, w: 360, h: 160, lastBucket: -1,
      getBucket: (lt, prog) => prog >= 0.45 ? 10 : Math.min(9, Math.floor(prog * 14)),
      draw: (g, w, h, lt, prog) => {
        const offline = prog >= 0.45;
        g.fillStyle = "#090d16"; g.fillRect(0, 0, w, h);
        g.strokeStyle = offline ? "#ef4444" : "#f59e0b"; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
        g.fillStyle = offline ? "#ef4444" : "#f59e0b"; g.font = "900 44px Consolas"; g.textAlign = "center";
        g.fillText(offline ? "SYNC OFFLINE" : "01:00:00 REBOOT", w / 2, 66);
        if (!offline) {
          g.fillStyle = "#1e293b"; g.fillRect(42, 96, w - 84, 24);
          g.fillStyle = "#f59e0b"; g.fillRect(42, 96, (w - 84) * Math.min(1, prog / 0.45), 24);
        } else {
          g.fillStyle = "#facc15"; g.font = "900 24px Impact"; g.fillText("DAILY LIMIT: ERASED!", w / 2, 122);
        }
      },
    });

    const rackDyn = makeDynCanvasTex(256, 512);
    this.animObjs.push({
      kind: "dynCanvas", tex: rackDyn.tex, ctx: rackDyn.ctx, w: 256, h: 512, lastBucket: -1,
      getBucket: (lt, prog) => (prog >= 0.45 ? 10 + (Math.floor(lt * 4) % 2) : 0),
      draw: (g, w, h, lt, prog) => {
        const offline = prog >= 0.45;
        const blink = Math.floor(lt * 4) % 2 === 0;
        g.fillStyle = "#0f172a"; g.fillRect(0, 0, w, h);
        for (let y = 18; y < h - 20; y += 26) {
          g.fillStyle = "#1e293b"; g.fillRect(14, y, w - 28, 18);
          g.fillStyle = offline ? (blink ? "#ef4444" : "#7f1d1d") : (y % 52 === 0 ? "#facc15" : "#22c55e");
          g.fillRect(26, y + 5, 12, 8); g.fillRect(46, y + 5, 12, 8);
          g.fillStyle = offline ? "#ef4444" : "#38bdf8"; g.fillRect(w - 42, y + 5, 14, 7);
        }
      },
    });
    const rackMat = new THREE.MeshStandardMaterial({ map: rackDyn.tex, roughness: 0.35, metalness: 0.65 });
    for (const rz of [-1.2, -3.1, -5.0, -6.8]) for (const rx of [-1.52, 1.52]) {
      const rack = new THREE.Mesh(makeBevelBox(0.96, 3.6, 1.15, 0.02), rackMat);
      rack.position.set(rx, 1.8, rz); rack.castShadow = true; this.setGroup.add(rack);
    }
    // Data-center aisle depth: glass mainframe back wall, floor blue fiber conduit, ceiling trays & warning strobe
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.5, 5.2, 0.2), new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.4 }));
    backWall.position.set(0, 2.5, -7.8); this.setGroup.add(backWall);
    const coreCol = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 3.6, 24), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.85, roughness: 0.15, transparent: true, opacity: 0.55 }));
    coreCol.position.set(0, 1.8, -5.0); this.setGroup.add(coreCol);
    for (const ry of [0.7, 1.4, 2.1, 2.8]) {
      const rRing = new THREE.Mesh(new THREE.TorusGeometry(0.50, 0.04, 10, 24), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.7 }));
      rRing.rotation.x = Math.PI / 2; rRing.position.set(0, ry, -5.0); this.setGroup.add(rRing);
    }
    for (const tz of [-1.4, -3.2, -5.0]) {
      const truss = new THREE.Mesh(makeBevelBox(4.2, 0.18, 0.35, 0.02), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
      truss.position.set(0, 3.62, tz); this.setGroup.add(truss);
    }
    const coreTex = makeCanvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#090d16"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#1d4ed8"; g.lineWidth = 4; g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = "#38bdf8"; g.font = "900 22px Consolas"; g.textAlign = "center"; g.fillText("LIMIT DAEMON", w / 2, 42);
      g.fillStyle = "#ef4444"; g.font = "900 32px Impact"; g.fillText("STATE: NULL", w / 2, 86);
      for (let ry = 118; ry < h - 24; ry += 28) {
        g.fillStyle = ry % 56 === 0 ? "#0ea5e9" : "#ef4444"; g.fillRect(24, ry, w - 48, 8);
      }
    });
    const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.4), new THREE.MeshBasicMaterial({ map: coreTex }));
    backGlass.position.set(0, 1.9, -7.65); this.setGroup.add(backGlass);
    const floorConduit = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.02, 9.5), new THREE.MeshBasicMaterial({ color: 0x0ea5e9 }));
    floorConduit.position.set(0, 0.01, -3.5); this.setGroup.add(floorConduit);
    for (const cx of [-0.65, 0.65]) {
      const ceilLed = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.06, 9.5), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      ceilLed.position.set(cx, 3.72, -3.5); this.setGroup.add(ceilLed);
    }
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.12, 14), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.5 }));
    beacon.position.set(0, 3.44, -1.55); this.setGroup.add(beacon);
    const redL = new THREE.PointLight(0xef4444, 4.8, 10, 1.4);
    redL.position.set(0, 2.6, -0.6); this.setGroup.add(redL);
    this.animObjs.push({ kind: "pulseLight", obj: redL, base: 4.8 });
  }

  _buildVaultControlRoom(isGuardFeed = false) {
    // Corner Security Office: moody dark blue Night Shift (!isGuardFeed) vs bright sunlit Daytime Breakroom (isGuardFeed)
    if (isGuardFeed) {
      this.scene.fog = new THREE.FogExp2(0xdbeafe, 0.004);
      this._addSkyDome("#cbd5e1", "#e2e8f0", "#94a3b8", false, false);
      this.hemi.color.setHex(0xffffff); this.hemi.groundColor.setHex(0x64748b); this.hemi.intensity = 0.92;
      this.keyLight.color.setHex(0xfffbeb); this.keyLight.intensity = 1.50;
      this.spotPool.color.setHex(0xfffbeb); this.spotPool.intensity = 14;
    } else {
      this.scene.fog = new THREE.FogExp2(0x091124, 0.012);
      this._addSkyDome("#030712", "#0f172a", "#1e293b", true, false);
      this.hemi.color.setHex(0x93c5fd); this.hemi.groundColor.setHex(0x1e293b); this.hemi.intensity = 0.48;
      this.keyLight.color.setHex(0x93c5fd); this.keyLight.intensity = 0.62;
      this.spotPool.color.setHex(0x38bdf8); this.spotPool.intensity = 6;
    }

    const bump = makeNoiseBumpTex(256, 24, 5, 5, 51);
    const floorTex = makeCanvasTex(512, 512, (g, w, h) => {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        g.fillStyle = (x + y) % 2 === 0 ? "#cbd5e1" : "#94a3b8";
        g.fillRect(x * w / 4, y * h / 4, w / 4, h / 4);
      }
    }, 5, 5);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: floorTex, bumpMap: bump, bumpScale: 0.008, roughness: 0.28 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.setGroup.add(floor);

    const wallTex = makeCanvasTex(512, 512, (g, w, h) => {
      g.fillStyle = "#e2e8f0"; g.fillRect(0, 0, w, h * 0.65);
      g.fillStyle = "#2b7a8e"; g.fillRect(0, h * 0.65, w, h * 0.35);
      g.strokeStyle = "rgba(15,23,42,0.14)"; g.lineWidth = 3;
      for (let y = 0; y < h; y += 36) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        for (let x = (y % 72 === 0 ? 0 : 32); x < w; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 36); g.stroke(); }
      }
      g.fillStyle = "#eab308"; g.fillRect(0, h * 0.64, w, 10);
    });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(12, 7.5, 0.4), new THREE.MeshStandardMaterial({ map: wallTex, bumpMap: bump, bumpScale: 0.015, roughness: 0.72 }));
    wall.position.set(0, 3.6, -3.5); wall.receiveShadow = true; this.setGroup.add(wall);
    for (const sx of [-4.1, 4.1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.35, 7.5, 7.2), new THREE.MeshStandardMaterial({ map: wallTex, bumpMap: bump, bumpScale: 0.015, roughness: 0.74 }));
      sw.position.set(sx, 3.6, -0.1); sw.receiveShadow = true; this.setGroup.add(sw);
    }
    const cab = new THREE.Mesh(makeBevelBox(0.75, 1.95, 0.72, 0.02), new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.55, roughness: 0.4 }));
    cab.position.set(2.55, 0.98, -2.55); cab.castShadow = true; this.setGroup.add(cab);

    // Side frosted glass window + volumetric sunbeams + suspended ceiling fixtures
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.MeshStandardMaterial({ color: isGuardFeed ? 0xf1f5f9 : 0x1e293b }));
    ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 4.9, -1); this.setGroup.add(ceil);
    const led = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.75), new THREE.MeshBasicMaterial({ color: isGuardFeed ? 0xffffff : 0x334155 }));
    led.rotation.x = Math.PI / 2; led.position.set(0, 4.86, -1.6); this.setGroup.add(led);
    if (isGuardFeed) this._addSunbeams(0.6, 2.7, -1.2, 0xfffbeb, 2, -0.35, 0.022);

    if (isGuardFeed) {
      const drawConfess = (g, w, h, lt) => {
        g.fillStyle = "#090d16"; g.fillRect(0, 0, w, h);
        g.fillStyle = "#1e3a8a"; g.fillRect(10, 10, w - 20, h - 20);
        g.strokeStyle = "#ef4444"; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
        g.fillStyle = "#ef4444"; g.fillRect(12, 12, w - 24, 30);
        if (Math.floor(lt * 3) % 2 === 0) {
          g.fillStyle = "#ffffff"; g.beginPath(); g.arc(28, 27, 6, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = "#ffffff"; g.font = "900 15px Consolas"; g.textAlign = "left"; g.fillText("LIVE TV | CH 6 CONFESSION", 42, 32);
        // Mini stickman bragging in blue suit + yellow tie + red mic
        g.fillStyle = "#1d4ed8"; g.fillRect(w * 0.42, 92, 42, 46);
        g.fillStyle = "#facc15"; g.fillRect(w * 0.49, 95, 7, 28);
        g.fillStyle = "#f8fafc"; g.beginPath(); g.arc(w * 0.50, 74, 20, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#291a12"; g.beginPath(); g.arc(w * 0.50, 66, 20, Math.PI, 0); g.fill();
        g.fillStyle = "#0f172a"; g.beginPath(); g.arc(w * 0.47, 72, 2.5, 0, Math.PI * 2); g.arc(w * 0.53, 72, 2.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#ef4444"; g.fillRect(w * 0.62, 74, 14, 10);
        g.fillStyle = "#facc15"; g.fillRect(12, h - 34, w - 24, 22);
        g.fillStyle = "#0f172a"; g.font = "900 14px Impact"; g.textAlign = "center"; g.fillText("HOW I HIT $1.6M ATM GLITCH!", w / 2, h - 18);
      };
      for (const [sx, title, sub, col] of [
        [-1.78, "CAM 02", "LIVE TV FEED", "#38bdf8"],
        [1.78, "ACCOUNTS", "FLAGGED LIVE", "#facc15"],
      ]) {
        const mTex = makeCanvasTex(256, 160, (g, w, h) => {
          g.fillStyle = "#090d16"; g.fillRect(0, 0, w, h);
          g.strokeStyle = col; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
          g.fillStyle = col; g.font = "900 36px Impact"; g.textAlign = "center"; g.fillText(title, w / 2, 74);
          g.fillStyle = "#ffffff"; g.font = "900 22px Consolas"; g.fillText(sub, w / 2, 122);
        });
        const cab = new THREE.Mesh(makeBevelBox(1.56, 1.04, 0.14, 0.03), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 }));
        cab.position.set(sx, 2.72, -3.15); cab.castShadow = true; this.setGroup.add(cab);
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.90), new THREE.MeshBasicMaterial({ map: mTex }));
        scr.position.set(sx, 2.72, -3.07);
        const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
        conduit.position.set(sx, 4.1, -3.15);
        this.setGroup.add(scr, conduit);
      }
      // Center + Angled Fore-Right Breakroom TVs playing dynamic CONFESSION LIVE broadcast
      const tvDyn = makeDynCanvasTex(320, 200);
      this.animObjs.push({
        kind: "dynCanvas", tex: tvDyn.tex, ctx: tvDyn.ctx, w: 320, h: 200, lastBucket: -1,
        getBucket: (lt) => Math.floor(lt * 3) % 2,
        draw: drawConfess,
      });
      for (const [px, py, pz, ry, sc] of [[0.0, 2.72, -3.15, 0, 1.0], [1.56, 2.12, -1.35, -0.58, 0.88]]) {
        const cab = new THREE.Mesh(makeBevelBox(1.64 * sc, 1.08 * sc, 0.14, 0.03), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 }));
        cab.position.set(px, py, pz); cab.rotation.y = ry; cab.castShadow = true; this.setGroup.add(cab);
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.50 * sc, 0.94 * sc), new THREE.MeshBasicMaterial({ map: tvDyn.tex }));
        scr.position.set(px + Math.sin(ry) * 0.08, py, pz + Math.cos(ry) * 0.08); scr.rotation.y = ry; this.setGroup.add(scr);
      }
      // Low Open Bakery Donut Box centered cleanly between officers (unobstructed!)
      const dGrp = new THREE.Group();
      const boxWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
      const tray = new THREE.Mesh(makeBevelBox(0.50, 0.06, 0.36, 0.015), boxWhite);
      tray.castShadow = true; dGrp.add(tray);
      const lidTex = makeCanvasTex(192, 96, (g, w, h) => {
        g.fillStyle = "#fce7f3"; g.fillRect(0, 0, w, h); g.strokeStyle = "#ec4899"; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10);
        g.save(); g.translate(w / 2, h / 2); g.scale(1, -1);
        g.fillStyle = "#be185d"; g.font = "900 30px Impact"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("DONUTS", 0, 0);
        g.restore();
      });
      const lid = new THREE.Mesh(makeBevelBox(0.50, 0.022, 0.24, 0.01), new THREE.MeshStandardMaterial({ map: lidTex, roughness: 0.55 }));
      lid.position.set(0, 0.11, -0.22); lid.rotation.x = 1.95; dGrp.add(lid);
      for (const [dx, dz, ic] of [[-0.13, 0.02, 0xf472b6], [0.01, -0.02, 0x78350f], [0.14, 0.03, 0xfacc15]]) {
        const don = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.024, 10, 16), new THREE.MeshStandardMaterial({ color: ic, roughness: 0.32 }));
        don.rotation.x = Math.PI / 2; don.position.set(dx, 0.048, dz); dGrp.add(don);
      }
      dGrp.position.set(0.08, 0.85, 0.62); dGrp.rotation.y = 0.08; this.setGroup.add(dGrp);
    } else {
      for (const [sx, title, sub, col] of [
        [-1.78, "CAM 01", "01:05 AM NIGHT", "#38bdf8"],
        [1.78, "SERVER SYNC", "OFFLINE", "#facc15"],
      ]) {
        const mTex = makeCanvasTex(256, 160, (g, w, h) => {
          g.fillStyle = "#090d16"; g.fillRect(0, 0, w, h);
          g.strokeStyle = col; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
          g.fillStyle = col; g.font = "900 36px Impact"; g.textAlign = "center"; g.fillText(title, w / 2, 74);
          g.fillStyle = "#ffffff"; g.font = "900 22px Consolas"; g.fillText(sub, w / 2, 122);
        });
        const cab = new THREE.Mesh(makeBevelBox(1.56, 1.04, 0.14, 0.03), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 }));
        cab.position.set(sx, 2.72, -3.15); cab.castShadow = true; this.setGroup.add(cab);
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.90), new THREE.MeshBasicMaterial({ map: mTex }));
        scr.position.set(sx, 2.72, -3.07);
        const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
        conduit.position.set(sx, 4.1, -3.15);
        this.setGroup.add(scr, conduit);
      }
      // Blinking Red Glitch Alert Monitor on Night Shift (zero $1.6M spoiler!)
      const glDyn = makeDynCanvasTex(256, 160);
      this.animObjs.push({
        kind: "dynCanvas", tex: glDyn.tex, ctx: glDyn.ctx, w: 256, h: 160, lastBucket: -1,
        getBucket: (lt) => Math.floor(lt * 3.5) % 2,
        draw: (g, w, h, lt) => {
          const flash = Math.floor(lt * 3.5) % 2 === 0;
          g.fillStyle = flash ? "#450a0a" : "#090d16"; g.fillRect(0, 0, w, h);
          g.strokeStyle = "#ef4444"; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
          g.fillStyle = flash ? "#facc15" : "#ef4444"; g.font = "900 32px Impact"; g.textAlign = "center";
          g.fillText("GLITCH ALERT!", w / 2, 68);
          g.fillStyle = "#ffffff"; g.font = "900 18px Consolas"; g.fillText("LIMIT CHECK OFFLINE", w / 2, 118);
        },
      });
      const cab = new THREE.Mesh(makeBevelBox(1.56, 1.04, 0.14, 0.03), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 }));
      cab.position.set(0, 2.72, -3.15); cab.castShadow = true; this.setGroup.add(cab);
      const glConduit = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
      glConduit.position.set(0, 4.1, -3.15); this.setGroup.add(glConduit);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.90), new THREE.MeshBasicMaterial({ map: glDyn.tex }));
      scr.position.set(0, 2.72, -3.07); this.setGroup.add(scr);
      // Floating "Z" snooze cues over sleeping guard
      const zTex = makeCanvasTex(96, 96, (g, w, h) => {
        g.clearRect(0, 0, w, h); g.fillStyle = "#ffffff"; g.strokeStyle = "#0f172a"; g.lineWidth = 8;
        g.font = "900 68px Impact"; g.textAlign = "center"; g.textBaseline = "middle";
        g.strokeText("Z", w / 2, h / 2); g.fillText("Z", w / 2, h / 2);
      });
      for (let zi = 0; zi < 3; zi++) {
        const zm = new THREE.Mesh(new THREE.PlaneGeometry(0.24 - zi * 0.03, 0.24 - zi * 0.03), new THREE.MeshBasicMaterial({ map: zTex, transparent: true, depthWrite: false }));
        zm.position.set(-0.22 + zi * 0.16, 1.48 + zi * 0.24, 0.18);
        this.fxGroup.add(zm);
        this.animObjs.push({ kind: "snoozeZ", obj: zm, baseX: -0.20 + zi * 0.16, baseY: 1.48, phase: zi * 0.33 });
      }
      const alertRed = new THREE.PointLight(0xef4444, 3.8, 8.5);
      alertRed.position.set(0, 2.5, -1.8); this.setGroup.add(alertRed);
      this.animObjs.push({ kind: "pulseLight", obj: alertRed, base: 3.8 });
    }

    const woodBump = makeNoiseBumpTex(128, 20, 4, 2, 71);
    const desk = new THREE.Mesh(makeBevelBox(3.8, 0.82, 0.92, 0.03), new THREE.MeshStandardMaterial({ color: 0x5c3419, bumpMap: woodBump, bumpScale: 0.012, roughness: 0.52 }));
    desk.position.set(0, 0.41, 0.55); desk.castShadow = true; desk.receiveShadow = true; this.setGroup.add(desk);
    const kbTex = makeCanvasTex(320, 112, (g, w, h) => {
      g.fillStyle = "#1e293b"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#475569";
      for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) {
        const kw = (r === 3 && c >= 3 && c <= 7) ? 0 : 20;
        if (kw) g.fillRect(14 + c * 24, 12 + r * 22, kw, 16);
      }
      g.fillRect(86, 78, 120, 16);
    });
    const kb = new THREE.Mesh(makeBevelBox(0.78, 0.05, 0.28, 0.01), new THREE.MeshStandardMaterial({ map: kbTex, roughness: 0.45 }));
    kb.position.set(-0.05, 0.84, 0.55); this.setGroup.add(kb);
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.2 }));
    mug.position.set(0.85, 0.90, 0.55); mug.castShadow = true; this.setGroup.add(mug);
    if (!isGuardFeed) {
      const padStack = new THREE.Mesh(makeBevelBox(0.32, 0.03, 0.24, 0.008), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.8 }));
      padStack.position.set(-0.56, 0.83, 0.56); padStack.rotation.y = 0.22; this.setGroup.add(padStack);
    }
    const lampX = isGuardFeed ? -1.15 : -0.78;
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.06, 0.45, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    lampStem.position.set(lampX, 1.04, 0.48);
    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.18, 12), new THREE.MeshStandardMaterial({ color: 0x166534, emissive: 0x22c55e, emissiveIntensity: 0.35 }));
    lampShade.position.set(lampX + 0.10, 1.24, 0.48); lampShade.rotation.z = -0.35;
    this.setGroup.add(lampStem, lampShade);
  }

  _buildMonitorClickSet() {
    this.scene.fog = new THREE.FogExp2(0x0f172a, 0.006);
    this._addSkyDome("#0f172a", "#1e293b", "#334155", false, false);
    this.hemi.intensity = 0.9;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(6, 0.5, 4), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55 }));
    desk.position.set(0, 0.25, 0); this.setGroup.add(desk);

    const frame = new THREE.Mesh(makeBevelBox(2.5, 1.8, 0.22, 0.04), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 }));
    frame.position.set(0, 1.55, -0.35); frame.castShadow = true; this.setGroup.add(frame);
    const mNeck = new THREE.Mesh(makeBevelBox(0.32, 0.48, 0.16, 0.02), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.3 }));
    mNeck.position.set(0, 0.62, -0.36); this.setGroup.add(mNeck);
    const mBase = new THREE.Mesh(makeBevelBox(0.95, 0.05, 0.56, 0.02), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.35 }));
    mBase.position.set(0, 0.51, -0.32); this.setGroup.add(mBase);
    const scrDyn = makeDynCanvasTex(360, 260);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 1.56), new THREE.MeshBasicMaterial({ map: scrDyn.tex }));
    scr.position.set(0, 1.55, -0.23); this.setGroup.add(scr);
    this.animObjs.push({
      kind: "dynCanvas", tex: scrDyn.tex, ctx: scrDyn.ctx, w: 360, h: 260, lastBucket: -1,
      getBucket: (lt, prog) => prog >= 0.45 ? 1 : 0,
      draw: (g, w, h, lt, prog) => {
        const frozen = prog >= 0.45;
        g.fillStyle = frozen ? "#1f080a" : "#0f172a"; g.fillRect(0, 0, w, h);
        g.fillStyle = "#38bdf8"; g.font = "900 20px Consolas"; g.textAlign = "center"; g.fillText("USER #4419: BARTENDER", w / 2, 48);
        g.fillStyle = frozen ? "#f87171" : "#22c55e"; g.font = "900 21px Consolas";
        g.fillText(frozen ? "BALANCE: $0.00 LOCKED" : "ACTIVE BAL: $1,600,000", w / 2, 88);
        if (frozen) {
          g.strokeStyle = "rgba(248,113,113,0.45)"; g.lineWidth = 8; g.strokeRect(42, 117, w - 84, 92);
        }
        g.fillStyle = frozen ? "#991b1b" : "#dc2626"; g.fillRect(52, 125, w - 104, 76);
        g.strokeStyle = "#ffffff"; g.lineWidth = 4; g.strokeRect(52, 125, w - 104, 76);
        g.fillStyle = "#ffffff"; g.font = "900 28px Impact";
        g.fillText(frozen ? "ACCOUNT FROZEN!" : "[ FREEZE ALL ]", w / 2, 174);
      },
    });
    const cursor = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 3), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    cursor.rotation.z = 0.45; cursor.position.set(0.65, 1.15, -0.18); this.setGroup.add(cursor);
    const kbTex = makeCanvasTex(384, 128, (g, w, h) => {
      g.fillStyle = "#1e293b"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#64748b";
      for (let r = 0; r < 4; r++) for (let c = 0; c < 14; c++) {
        if (r === 3 && c >= 4 && c <= 8) continue;
        g.fillRect(14 + c * 25, 14 + r * 26, 20, 18);
      }
      g.fillRect(114, 92, 120, 18);
    });
    const kb = new THREE.Mesh(makeBevelBox(1.18, 0.06, 0.40, 0.015), new THREE.MeshStandardMaterial({ map: kbTex, roughness: 0.45 }));
    kb.position.set(-0.36, 0.53, 0.52); this.setGroup.add(kb);
    const pad = new THREE.Mesh(makeBevelBox(0.54, 0.02, 0.46, 0.01), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 }));
    pad.position.set(0.54, 0.51, 0.52); this.setGroup.add(pad);
    const mouseBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.09, 6, 12), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35 }));
    mouseBody.rotation.x = Math.PI / 2; mouseBody.scale.set(1, 1, 0.65); mouseBody.position.set(0.54, 0.55, 0.52); this.setGroup.add(mouseBody);
    const deskMug = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.28 }));
    deskMug.position.set(-1.12, 0.58, 0.48); deskMug.castShadow = true; this.setGroup.add(deskMug);
    const sticky = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 0.015), new THREE.MeshBasicMaterial({ map: makeCanvasTex(96, 96, (g, w, h) => {
      g.fillStyle = "#fef08a"; g.fillRect(0, 0, w, h); g.fillStyle = "#b91c1c"; g.font = "900 18px Impact"; g.textAlign = "center";
      g.fillText("FLAG:", w / 2, 36); g.fillText("#4419", w / 2, 66);
    }) }));
    sticky.position.set(-0.84, 1.12, -0.22); sticky.rotation.z = -0.06; this.setGroup.add(sticky);
    const camBeacon = new THREE.Mesh(makeBevelBox(0.28, 0.038, 0.04, 0.01), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.5 }));
    camBeacon.position.set(0, 2.43, -0.26); this.setGroup.add(camBeacon);
    const clickHand = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), new THREE.MeshStandardMaterial({ color: INK_HEX, roughness: 0.5 }));
    palm.scale.set(1.2, 0.7, 1.4); palm.position.set(0.54, 0.61, 0.56);
    const armSeg = new THREE.Mesh(makeCurvedTube(new THREE.Vector3(0.54, 0.61, 0.60), new THREE.Vector3(0.72, 0.66, 0.98), new THREE.Vector3(0.98, 0.58, 1.42), 0.026), new THREE.MeshStandardMaterial({ color: INK_HEX, roughness: 0.5 }));
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.35, 12), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 }));
    cuff.rotation.x = Math.PI / 2; cuff.rotation.z = 0.36; cuff.position.set(0.86, 0.61, 1.22);
    clickHand.add(palm, armSeg, cuff); this.setGroup.add(clickHand);
    this.animObjs.push({ kind: "cursorClick", obj: cursor, mouse: mouseBody, hand: clickHand });
  }

  _buildApartmentStashSet(opts = {}) {
    const isStash = opts.isStash !== false;
    this.scene.fog = new THREE.FogExp2(0xfef3c7, 0.005);
    this._addSkyDome("#fef3c7", "#fde68a", "#94a3b8", false, false);
    this.hemi.color.setHex(0xffffff); this.hemi.groundColor.setHex(0x92400e); this.hemi.intensity = 0.92;
    this.keyLight.color.setHex(0xfef08a); this.keyLight.intensity = 1.6;

    const woodBump = makeNoiseBumpTex(256, 20, 6, 6, 81);
    const woodTex = makeCanvasTex(512, 512, (g, w, h) => {
      g.fillStyle = "#784b2a"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(41,22,10,0.4)"; g.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const y = i * 64; g.fillStyle = i % 2 === 0 ? "#784b2a" : "#5c371c"; g.fillRect(0, y, w, 64);
        g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      }
    }, 4, 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: woodTex, bumpMap: woodBump, bumpScale: 0.01, roughness: 0.4 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.setGroup.add(floor);
    const rug = new THREE.Mesh(makeBevelBox(3.4, 0.03, 2.2, 0.01), new THREE.MeshStandardMaterial({ color: 0x334155, bumpMap: woodBump, bumpScale: 0.02, roughness: 0.92 }));
    rug.position.set(0.15, 0.015, -0.4); rug.receiveShadow = true; this.setGroup.add(rug);

    const aptWallTex = makeCanvasTex(512, 512, (g, w, h) => {
      g.fillStyle = "#fef3c7"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#ffffff"; g.fillRect(0, h * 0.72, w, h * 0.28);
      g.fillStyle = "#d97706"; g.fillRect(0, h * 0.72, w, 10);
    });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 0.4), new THREE.MeshStandardMaterial({ map: aptWallTex, bumpMap: woodBump, bumpScale: 0.008, roughness: 0.8 }));
    wall.position.set(0, 3.4, -3.0); wall.receiveShadow = true; this.setGroup.add(wall);

    // Mullioned Apartment Window with Venetian Blinds + Potted Indoor Plant + Organized Cash Stacks (ZERO ankle clipping!)
    const winFrame = new THREE.Mesh(makeBevelBox(1.58, 2.26, 0.16, 0.02), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45 }));
    winFrame.position.set(1.55, 2.45, -2.78); this.setGroup.add(winFrame);
    const nightSkyTex = makeCanvasTex(256, 320, (g, w, h) => {
      const sg = g.createLinearGradient(0, 0, 0, h);
      sg.addColorStop(0, "#0f172a"); sg.addColorStop(0.65, "#1e3a8a"); sg.addColorStop(1, "#334155");
      g.fillStyle = sg; g.fillRect(0, 0, w, h);
      g.fillStyle = "#090d16"; g.fillRect(16, h * 0.56, 52, h * 0.44); g.fillRect(92, h * 0.42, 68, h * 0.58); g.fillRect(178, h * 0.62, 54, h * 0.38);
      g.fillStyle = "rgba(255,255,255,0.28)";
      for (let by = 18; by < h; by += 18) g.fillRect(0, by, w, 4);
    });
    const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 2.02), new THREE.MeshBasicMaterial({ map: nightSkyTex }));
    winGlass.position.set(1.55, 2.45, -2.69); this.setGroup.add(winGlass);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.04, 0.06), new THREE.MeshStandardMaterial({ color: 0x334155 }));
    mullionV.position.set(1.55, 2.45, -2.67); this.setGroup.add(mullionV);
    this._addSunbeams(1.45, 2.45, -1.65, 0xfef3c7, 2, -0.35, 0.022);

    const frame = new THREE.Mesh(makeBevelBox(1.52, 1.12, 0.08, 0.02), new THREE.MeshStandardMaterial({ color: opts.isCalendar ? 0x334155 : 0xeab308, metalness: 0.6 }));
    frame.position.set(opts.isCalendar ? -1.12 : -1.02, 2.70, -2.76); this.setGroup.add(frame);
    if (opts.isCalendar) {
      const calDyn = makeDynCanvasTex(512, 360);
      const cal = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.90), new THREE.MeshBasicMaterial({ map: calDyn.tex }));
      cal.position.set(-1.12, 2.70, -2.71); this.setGroup.add(cal);
      this.animObjs.push({
        kind: "dynCanvas", tex: calDyn.tex, ctx: calDyn.ctx, w: 512, h: 360, lastBucket: -1,
        getBucket: (lt, prog) => Math.min(3, Math.floor(prog * 4)),
        draw: (g, w, h, lt, prog) => {
          const months = ["JAN  (MO 1)", "FEB  (MO 2)", "MAR  (MO 3)", "APR  (MO 4)"];
          const idx = Math.min(3, Math.floor(prog * 4));
          g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
          g.fillStyle = "#dc2626"; g.fillRect(0, 0, w, 92);
          g.fillStyle = "#ffffff"; g.font = "900 44px Impact"; g.textAlign = "center"; g.fillText("4 MONTHS  |  1 AM LOOP", w / 2, 62);
          g.fillStyle = "#0f172a"; g.font = "900 88px Impact"; g.fillText(months[idx], w / 2, 228);
          g.fillStyle = "#16a34a"; g.font = "900 36px Consolas"; g.fillText("REPEAT NIGHTLY: +$100s", w / 2, 312);
        },
      });
    } else if (isStash) {
      const ledgerTex = makeCanvasTex(512, 440, (g, w, h) => {
        // HxqtHI62otM style hand-lettered ruled notebook page taped to wall (NO glossy arcade poster!)
        g.fillStyle = "#f8fafc"; g.fillRect(0, 0, w, h);
        g.strokeStyle = "#cbd5e1"; g.lineWidth = 4;
        for (let ly = 64; ly < h; ly += 44) { g.beginPath(); g.moveTo(0, ly); g.lineTo(w, ly); g.stroke(); }
        g.strokeStyle = "#fca5a5"; g.lineWidth = 4; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, h); g.stroke();
        g.fillStyle = "#1d4ed8"; g.fillRect(0, 0, 52, 28); g.fillRect(w - 52, 0, 52, 28);
        g.fillStyle = "#0f172a"; g.font = "900 44px Consolas"; g.textAlign = "center"; g.fillText("1 AM ATM STASH", w / 2, 108);
        g.fillStyle = "#15803d"; g.font = "900 80px Impact"; g.fillText("$1,600,000", w / 2, 236);
        g.fillStyle = "#dc2626"; g.font = "900 38px Consolas"; g.fillText("OUT OF THIN AIR!", w / 2, 348);
      });
      const canvasArt = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 1.05), new THREE.MeshBasicMaterial({ map: ledgerTex }));
      canvasArt.position.set(-1.02, 2.70, -2.71); this.setGroup.add(canvasArt);
    } else {
      const artTex = makeCanvasTex(512, 440, (g, w, h) => {
        const ag = g.createLinearGradient(0, 0, 0, h);
        ag.addColorStop(0, "#1e3a8a"); ag.addColorStop(0.65, "#f97316"); ag.addColorStop(1, "#fef3c7");
        g.fillStyle = ag; g.fillRect(0, 0, w, h);
        g.fillStyle = "#facc15"; g.beginPath(); g.arc(w * 0.72, h * 0.34, 48, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#0f172a"; g.beginPath(); g.moveTo(0, h); g.lineTo(w * 0.38, h * 0.46); g.lineTo(w * 0.78, h); g.fill();
        g.fillStyle = "#1e293b"; g.beginPath(); g.moveTo(w * 0.42, h); g.lineTo(w * 0.80, h * 0.52); g.lineTo(w, h); g.fill();
      });
      const canvasArt = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 1.05), new THREE.MeshBasicMaterial({ map: artTex }));
      canvasArt.position.set(-1.02, 2.70, -2.71); this.setGroup.add(canvasArt);
    }

    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x334155, bumpMap: woodBump, bumpScale: 0.015, roughness: 0.78 });
    const sofaBase = new THREE.Mesh(makeBevelBox(2.6, 0.48, 1.05, 0.08), sofaMat);
    sofaBase.position.set(0.1, 0.24, -1.9); sofaBase.castShadow = true; sofaBase.receiveShadow = true;
    const sofaBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.85, 8, 14), sofaMat);
    sofaBack.rotation.z = Math.PI / 2; sofaBack.position.set(0.1, 0.78, -2.25); sofaBack.scale.set(1, 1, 0.5);
    this.setGroup.add(sofaBase, sofaBack);

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.40, 14), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.75 }));
    pot.position.set(-1.62, 0.20, -1.65); pot.castShadow = true; this.setGroup.add(pot);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.46, 8), new THREE.MeshStandardMaterial({ color: 0x5c3419, roughness: 0.8 }));
    stem.position.set(-1.62, 0.58, -1.65); this.setGroup.add(stem);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.52 });
    for (let li = 0; li < 7; li++) {
      const ang = (li / 7) * Math.PI * 2 + 0.3;
      const lf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), leafMat);
      lf.scale.set(1.35, 0.16, 0.72);
      lf.position.set(-1.62 + Math.cos(ang) * 0.20, 0.76 + (li % 2) * 0.12, -1.65 + Math.sin(ang) * 0.20);
      lf.rotation.set(Math.sin(ang) * 0.35, -ang, -0.35);
      lf.castShadow = true; this.setGroup.add(lf);
    }

    if (isStash || opts.isCalendar) {
      const cashMat = new THREE.MeshStandardMaterial({ map: makeCashBundleTex(), roughness: 0.55 });
      const R = seededRng(77);
      const totalBricks = opts.isCalendar ? 52 : 112;
      for (let i = 0; i < totalBricks; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const tier = opts.isCalendar ? Math.floor(i / 6) : Math.floor(i / 10);
        const m = new THREE.Mesh(makeBevelBox(0.38, 0.095, 0.20, 0.01), cashMat);
        let bx = side * (0.55 + R() * 0.92) * Math.max(0.28, 1 - tier * 0.07);
        let bz = -0.85 + R() * 1.38;
        if (bx > 0.05 && bx < 0.98 && bz > -0.18) bx = (bx < 0.50 ? -0.35 - R() * 0.48 : 1.08 + R() * 0.42);
        if (Math.hypot(bx - 0.0, bz - 0.22) < 0.42) bx = -0.45 - R() * 0.38;
        m.position.set(bx, 0.05 + tier * 0.095, bz);
        m.rotation.set((R() - 0.5) * 0.15, R() * 3.14, (R() - 0.5) * 0.15); m.castShadow = true; m.receiveShadow = true; this.setGroup.add(m);
      }
      const bag = this._buildDuffel3D(1.05);
      bag.position.set(1.12, 0.02, -0.35); bag.rotation.y = -0.38; this.setGroup.add(bag);
    } else {
      const cTbl = new THREE.Mesh(makeBevelBox(1.10, 0.07, 0.56, 0.02), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.42 }));
      cTbl.position.set(0.15, 0.38, -0.95); cTbl.castShadow = true;
      for (const [lx, lz] of [[-0.44, -0.20], [0.44, -0.20], [-0.44, 0.20], [0.44, 0.20]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.38, 10), new THREE.MeshStandardMaterial({ color: 0x334155 }));
        leg.position.set(0.15 + lx, 0.19, -0.95 + lz); this.setGroup.add(leg);
      }
      const cMug = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0x38bdf8 }));
      cMug.position.set(0.32, 0.47, -0.92);
      const book = new THREE.Mesh(makeBevelBox(0.26, 0.05, 0.18, 0.01), new THREE.MeshStandardMaterial({ color: 0xf43f5e }));
      book.position.set(-0.08, 0.44, -0.95); book.rotation.y = 0.25;
      this.setGroup.add(cTbl, cMug, book);
    }
  }

  _buildPrivateJetCabinSet(isParty = false) {
    this.scene.fog = new THREE.FogExp2(0xfde68a, 0.003);
    this._addSkyDome("#0284c7", "#38bdf8", "#fde047", false, true);
    this.hemi.color.setHex(0xffffff); this.hemi.groundColor.setHex(0x92400e); this.hemi.intensity = 1.0;
    this.keyLight.color.setHex(0xfef08a); this.keyLight.intensity = 1.5;

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.MeshStandardMaterial({ color: 0x3f2414, roughness: 0.52 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.setGroup.add(floor);

    // Curved luxury jet fuselage shell & upper ceiling arches (zero vertical sticks beside windows!)
    const cabinShell = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 12, 24, 1, true, Math.PI * 0.85, Math.PI * 0.8), new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.48, side: THREE.BackSide }));
    cabinShell.rotation.z = Math.PI / 2; cabinShell.position.set(0, 2.2, 0.65); this.setGroup.add(cabinShell);
    const coveBeam = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.12, 0.24), new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde047, emissiveIntensity: 0.35 }));
    coveBeam.position.set(0, 3.85, -1.65); this.setGroup.add(coveBeam);

    const winDyn = makeDynCanvasTex(256, 320);
    this.animObjs.push({
      kind: "dynCanvas", tex: winDyn.tex, ctx: winDyn.ctx, w: 256, h: 320, lastBucket: -1,
      getBucket: (lt) => Math.floor(lt * 8),
      draw: (g, w, h, lt) => {
        const sg = g.createLinearGradient(0, 0, 0, h * 0.46);
        sg.addColorStop(0, "#0284c7"); sg.addColorStop(1, "#38bdf8");
        g.fillStyle = sg; g.fillRect(0, 0, w, h * 0.46);
        const og = g.createLinearGradient(0, h * 0.42, 0, h);
        og.addColorStop(0, "#0369a1"); og.addColorStop(1, "#1e3a8a");
        g.fillStyle = og; g.fillRect(0, h * 0.42, w, h * 0.58);
        g.fillStyle = "rgba(255,255,255,0.55)";
        const offW = (lt * 42) % w;
        for (let wy = h * 0.48; wy < h - 10; wy += 16) g.fillRect(((wy * 5) - offW + w * 2) % w, wy, 44, 3);
        const cOff = (lt * 28) % (w + 120);
        g.fillStyle = "rgba(255,255,255,0.92)";
        g.beginPath(); g.ellipse((w * 0.9 - cOff + w + 120) % (w + 120) - 40, h * 0.30, 56, 14, 0, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse((w * 0.4 - cOff * 0.7 + w + 120) % (w + 120) - 40, h * 0.22, 42, 11, 0, 0, Math.PI * 2); g.fill();
      },
    });
    for (const wx of [-1.65, 0.0, 1.65]) {
      const bezel = new THREE.Mesh(new THREE.CapsuleGeometry(0.48, 0.55, 8, 16), new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.28, metalness: 0.2 }));
      bezel.scale.set(1, 1, 0.2); bezel.position.set(wx, 2.38, -2.18); this.setGroup.add(bezel);
      const pane = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.45, 8, 16), new THREE.MeshBasicMaterial({ map: winDyn.tex }));
      pane.scale.set(1, 1, 0.15); pane.position.set(wx, 2.38, -2.06); this.setGroup.add(pane);
    }

    const leather = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.42 });
    const armWalnut = new THREE.MeshStandardMaterial({ color: 0x4a2511, roughness: 0.38 });
    for (const cx of [-0.50, 0.72]) {
      const chairBack = new THREE.Mesh(makeBevelBox(0.76, 0.86, 0.20, 0.07), leather);
      chairBack.position.set(cx, 0.92, -0.45); chairBack.castShadow = true;
      const headRest = new THREE.Mesh(makeBevelBox(0.46, 0.26, 0.16, 0.05), leather);
      headRest.position.set(cx, 1.42, -0.44);
      const chairSeat = new THREE.Mesh(makeBevelBox(0.82, 0.28, 0.86, 0.05), leather);
      chairSeat.position.set(cx, 0.44, 0.0); chairSeat.receiveShadow = true;
      for (const ax of [-0.42, 0.42]) {
        const arm = new THREE.Mesh(makeBevelBox(0.10, 0.14, 0.72, 0.03), armWalnut);
        arm.position.set(cx + ax, 0.66, -0.02); this.setGroup.add(arm);
      }
      this.setGroup.add(chairBack, headRest, chairSeat);
    }

    const table = new THREE.Mesh(makeBevelBox(2.5, 0.65, 0.72, 0.03), new THREE.MeshStandardMaterial({ color: 0x4a2511, roughness: 0.36 }));
    table.position.set(0, 0.32, 0.88); table.castShadow = true; table.receiveShadow = true;
    const silverTray = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.025, 24), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.16 }));
    silverTray.position.set(0.05, 0.66, 0.86); silverTray.castShadow = true; this.setGroup.add(table, silverTray);
    if (isParty) {
      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.26, 20), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.14 }));
      bucket.position.set(-0.65, 0.78, 0.85);
      const botBody = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.16, 16), new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.16, metalness: 0.2 }));
      botBody.position.set(-0.65, 0.91, 0.85); botBody.rotation.z = 0.22;
      const botNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.048, 0.10, 14), new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.16 }));
      botNeck.position.set(-0.68, 1.03, 0.85); botNeck.rotation.z = 0.22;
      const botFoil = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.07, 14), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 }));
      botFoil.position.set(-0.70, 1.11, 0.85); botFoil.rotation.z = 0.22;
      this.setGroup.add(bucket, botBody, botNeck, botFoil);
      const jetBag = this._buildDuffel3D(0.64);
      jetBag.position.set(0.84, 0.65, 0.92); jetBag.rotation.y = -0.32; this.setGroup.add(jetBag);
      const tipMat = new THREE.MeshStandardMaterial({ map: makeCashBundleTex(), roughness: 0.45 });
      for (let t = 0; t < 5; t++) {
        const tp = new THREE.Mesh(makeBevelBox(0.30, 0.065, 0.15, 0.01), tipMat);
        tp.position.set(-0.02 + (t % 2) * 0.12, 0.70 + Math.floor(t / 2) * 0.07, 0.86); tp.rotation.y = 0.28 * t; tp.castShadow = true; this.setGroup.add(tp);
      }
      const checkSlip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.012, 0.16), new THREE.MeshBasicMaterial({ map: makeCanvasTex(160, 76, (g, w, h) => {
        g.fillStyle = "#fefce8"; g.fillRect(0, 0, w, h); g.strokeStyle = "#16a34a"; g.lineWidth = 4; g.strokeRect(3, 3, w - 6, h - 6);
        g.fillStyle = "#166534"; g.font = "900 28px Impact"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("TIP: $50K", w / 2, h / 2);
      }) }));
      checkSlip.position.set(0.04, 0.88, 0.86); checkSlip.rotation.set(0.18, 0.15, -0.05); this.setGroup.add(checkSlip);
    } else {
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.14, 14), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22 }));
      mug.position.set(0.06, 0.74, 0.86); mug.castShadow = true; this.setGroup.add(mug);
      const tablet = new THREE.Mesh(makeBevelBox(0.36, 0.024, 0.24, 0.008), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 }));
      tablet.position.set(-0.62, 0.67, 0.86); tablet.rotation.y = 0.2; this.setGroup.add(tablet);
    }
  }

  _buildTVStudioSet(opts = {}) {
    const isATM = opts.isATM !== false;
    const isHistory = !isATM && Boolean(opts.isHistory);
    const hasLangSplit = isHistory && /\b(speech|persian|urdu|sanskrit|language|loanwords|blends)\b/i.test(opts.txt || "");
    this.scene.fog = new THREE.FogExp2(0x1e3a8a, 0.008);
    this._addSkyDome("#0f172a", "#1e3a8a", "#38bdf8", false, false);
    this.hemi.color.setHex(0xffffff); this.hemi.groundColor.setHex(0x1e293b); this.hemi.intensity = 0.96;
    this.keyLight.color.setHex(0xffffff); this.keyLight.intensity = 1.45;

    const stageFloor = new THREE.Mesh(new THREE.CylinderGeometry(7.8, 7.8, 0.2, 48), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.20, metalness: 0.3 }));
    stageFloor.position.y = -0.1; stageFloor.receiveShadow = true; this.setGroup.add(stageFloor);

    const tvTex = makeCanvasTex(512, 256, (g, w, h) => {
      g.fillStyle = "#091538"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#1d4ed8"; g.fillRect(0, 0, w, 46);
      g.fillStyle = "#dc2626"; g.fillRect(0, 182, w, 58);
      g.fillStyle = "#38bdf8"; g.font = "900 22px Consolas"; g.textAlign = "center"; g.fillText("CHANNEL 6 EVENING NEWS", w / 2, 30);
      const isFinance = !isATM && !isHistory && /\b(dollar|million|billion|bank|ledger|market|crypto|money|loophole|scam|finance)\b/i.test(opts.txt || "");
      g.fillStyle = "#facc15"; g.font = "900 42px Impact"; g.fillText(isATM ? "CONFESSION LIVE" : (isHistory ? "HISTORY SPECIAL" : (isFinance ? "FINANCIAL REPORT" : "SPECIAL REPORT")), w / 2, 118);
      g.fillStyle = "#ffffff"; g.font = "900 26px Impact"; g.fillText(isATM ? "BREAKING: $1.6M ATM LOOPHOLE" : (isHistory ? "ALTERNATE TIMELINE REPORT" : (isFinance ? "BREAKING: MARKET LOOPHOLE" : "SCIENCE VS VIRAL MYTHS")), w / 2, 220);
    });
    const tvWall = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.1), new THREE.MeshBasicMaterial({ map: tvTex }));
    tvWall.position.set(0, 2.55, -3.1); this.setGroup.add(tvWall);

    // Studio overhead rig truss + red-tallied cameras + curved glass anchor desk with LED front panel!
    const truss = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.14, 0.14), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8 }));
    truss.position.set(0, 4.0, -0.8); this.setGroup.add(truss);
    for (const cx of [-1.75, 1.75]) {
      const cam = new THREE.Group();
      const body = new THREE.Mesh(makeBevelBox(0.36, 0.28, 0.55, 0.03), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
      body.position.y = 1.4;
      const tally = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      tally.position.set(0, 1.58, 0.22); cam.add(tally);
      const tripod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.26, 1.35, 8), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
      tripod.position.y = 0.68; cam.add(body, tripod);
      cam.position.set(cx, 0, -0.5); cam.lookAt(0, 1.4, 0.1); this.setGroup.add(cam);
    }

    const desk = new THREE.Mesh(makeBevelBox(3.1, 0.78, 0.78, 0.03), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.20, metalness: 0.4 }));
    desk.position.set(0, 0.39, 0.55); desk.castShadow = true; desk.receiveShadow = true;
    const deskTopLip = new THREE.Mesh(new THREE.BoxGeometry(3.14, 0.05, 0.82), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.22 }));
    deskTopLip.position.set(0, 0.79, 0.55);
    const tickDyn = makeDynCanvasTex(512, 48);
    this.animObjs.push({
      kind: "dynCanvas", tex: tickDyn.tex, ctx: tickDyn.ctx, w: 512, h: 48, lastBucket: -1,
      getBucket: (lt) => Math.floor(lt * 10),
      draw: (g, w, h, lt) => {
        g.fillStyle = "#b91c1c"; g.fillRect(0, 0, w, h);
        g.fillStyle = "#facc15"; g.font = "900 24px Impact"; g.textAlign = "left"; g.textBaseline = "middle";
        const msg = isATM
          ? "LIVE CH 6: BARTENDER BRAGS ABOUT $1.6M ATM LOOPHOLE  *  FRAUD UNIT ALERTED  *  "
          : (isHistory
            ? "LIVE CH 6: HISTORY SPECIAL  *  REWRITING 500 YEARS OF EMPIRES  *  "
            : "LIVE CH 6: SPECIAL REPORT  *  FACT CHECKING THE REAL PHYSICS  *  ");
        const x = -(lt * 95) % 620;
        g.fillText(msg + msg, x, h / 2);
      },
    });
    const ticker = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.18, 0.04), new THREE.MeshBasicMaterial({ map: tickDyn.tex }));
    ticker.position.set(0, 0.42, 0.94);
    const papers = new THREE.Mesh(makeBevelBox(0.34, 0.025, 0.26, 0.008), new THREE.MeshStandardMaterial({ color: 0xf1f5f9 }));
    papers.position.set(-0.78, 0.82, 0.56); papers.rotation.y = 0.22;
    const laptopBase = new THREE.Mesh(makeBevelBox(0.36, 0.022, 0.24, 0.006), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8 }));
    laptopBase.position.set(0.86, 0.82, 0.58); laptopBase.rotation.y = -0.35;
    const laptopLid = new THREE.Mesh(makeBevelBox(0.36, 0.18, 0.018, 0.005), new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7 }));
    laptopLid.position.set(0.92, 0.89, 0.67); laptopLid.rotation.set(-0.42, -0.35, 0);
    const mStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.24, 8), new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8 }));
    mStem.position.set(-0.34, 0.93, 0.38); mStem.rotation.x = -0.35;
    const mHead = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 }));
    mHead.position.set(-0.34, 1.04, 0.33); this.setGroup.add(mStem, mHead);
    const tvMug = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.14, 12), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.25 }));
    tvMug.position.set(-0.92, 0.88, 0.58);
    const chairMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 });
    for (const scx of [-0.66, 0.50]) {
      const scBack = new THREE.Mesh(makeBevelBox(0.56, 0.72, 0.12, 0.04), chairMat);
      scBack.position.set(scx, 0.88, -0.32); this.setGroup.add(scBack);
    }
    this.setGroup.add(desk, deskTopLip, ticker, papers, laptopBase, laptopLid, tvMug);
    if (hasLangSplit) {
      const langDyn = makeDynCanvasTex(320, 200);
      const langMon = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.65), new THREE.MeshBasicMaterial({ map: langDyn.tex }));
      langMon.position.set(0.60, 1.94, -1.72); langMon.rotation.y = -0.14;
      const langFrame = new THREE.Mesh(makeBevelBox(1.12, 0.72, 0.06, 0.02), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.25 }));
      langFrame.position.set(0.60, 1.94, -1.76); langFrame.rotation.y = -0.14;
      this.setGroup.add(langFrame, langMon);
      this.animObjs.push({
        kind: "dynCanvas", tex: langDyn.tex, ctx: langDyn.ctx, w: 320, h: 200, lastBucket: -1,
        getBucket: (lt) => Math.floor(lt * 10),
        draw: (g, w, h, lt, p) => {
          g.fillStyle = "#091538"; g.fillRect(0, 0, w, h);
          g.strokeStyle = "#f59e0b"; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
          g.fillStyle = "#facc15"; g.font = "900 20px Impact"; g.textAlign = "center";
          g.fillText("LINGUISTIC DIVERGENCE", w / 2, 34);
          g.fillStyle = "#38bdf8"; g.fillRect(20, 62, 114, 52);
          g.fillStyle = "#10b981"; g.fillRect(186, 62, 114, 52);
          g.fillStyle = "#0f172a"; g.font = "900 18px Arial";
          g.fillText("SANSKRIT", 77, 94); g.fillText("PERSIAN", 243, 94);
          const pulse = Math.abs(Math.sin(lt * 5)) > 0.3;
          if (pulse) {
            g.strokeStyle = "#ef4444"; g.lineWidth = 6;
            g.beginPath(); g.moveTo(148, 72); g.lineTo(172, 104); g.moveTo(172, 72); g.lineTo(148, 104); g.stroke();
          }
          g.fillStyle = "#f8fafc"; g.font = "800 16px Arial";
          g.fillText("LOANWORDS STAY SEPARATE", w / 2, 158);
        },
      });
    }
  }

  _buildPoliceCruiserSet() {
    // Detailed Suburban Driveway Arrest at Night (e9NoHjAXYIY style gable house + porch light + Police Interceptor!)
    this.scene.fog = new THREE.FogExp2(0x040714, 0.014);
    this._addSkyDome("#02040a", "#090d1f", "#1e1b4b", true, false);
    this.hemi.intensity = 0.48; this.keyLight.color.setHex(0xcbd5e1); this.keyLight.intensity = 0.82;

    const bump = makeNoiseBumpTex(256, 30, 8, 8, 91);
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.MeshStandardMaterial({ color: 0x14532d, bumpMap: bump, bumpScale: 0.04, roughness: 0.9 }));
    lawn.rotation.x = -Math.PI / 2; lawn.receiveShadow = true; this.setGroup.add(lawn);
    const drive = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.05, 14), new THREE.MeshStandardMaterial({ color: 0x1e293b, bumpMap: bump, bumpScale: 0.012, roughness: 0.16, metalness: 0.52 }));
    drive.position.set(0.4, 0.02, 1.5); drive.receiveShadow = true; this.setGroup.add(drive);
    this._addStreetTree(-3.4, 0.0, -1.8, 1.35);
    this._addStreetTree(3.5, 0.0, -1.7, 1.45);

    const sidingTex = makeCanvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#e2e8f0"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(15,23,42,0.18)"; g.lineWidth = 2;
      for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    }, 3, 2);
    const house = new THREE.Mesh(new THREE.BoxGeometry(8.5, 4.4, 2.8), new THREE.MeshStandardMaterial({ map: sidingTex, roughness: 0.75 }));
    house.position.set(0, 2.2, -3.5); house.castShadow = true; house.receiveShadow = true; this.setGroup.add(house);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 2.1, 4), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 }));
    roof.rotation.y = Math.PI / 4; roof.scale.set(1.2, 1, 0.55); roof.position.set(0, 5.4, -3.5); this.setGroup.add(roof);
    const garTex = makeCanvasTex(256, 192, (g, w, h) => {
      g.fillStyle = "#94a3b8"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#475569"; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
      for (let r = 0; r < 4; r++) {
        const y = 14 + r * 44;
        for (let c = 0; c < 4; c++) {
          const x = 14 + c * 58;
          g.fillStyle = r === 0 ? "#cbd5e1" : "#64748b";
          g.fillRect(x, y, 48, 34); g.strokeStyle = "#334155"; g.lineWidth = 2; g.strokeRect(x, y, 48, 34);
        }
      }
    });
    const garDoor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 0.1), new THREE.MeshStandardMaterial({ map: garTex, roughness: 0.55 }));
    garDoor.position.set(0.4, 1.15, -2.08); this.setGroup.add(garDoor);
    // Warm multi-pane illuminated house window + dark shutters
    const houseWin = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.0, 0.12), new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde047, emissiveIntensity: 0.55 }));
    houseWin.position.set(-2.35, 2.15, -2.08); this.setGroup.add(houseWin);
    const porchCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.16), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    porchCap.position.set(-1.55, 2.48, -2.02); this.setGroup.add(porchCap);
    const porchGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.18, 10), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    porchGlow.position.set(-1.55, 2.34, -2.02); this.setGroup.add(porchGlow);
    for (const bx of [-2.4, -1.9, 2.3, 2.75]) {
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.9 }));
      bush.position.set(bx, 0.35, -1.85); bush.castShadow = true; this.setGroup.add(bush);
    }

    const suv = new THREE.Group();
    const pSh = new THREE.Shape();
    pSh.moveTo(-1.30, 0.22); pSh.lineTo(1.30, 0.22); pSh.lineTo(1.26, 0.62); pSh.lineTo(0.68, 0.72);
    pSh.lineTo(0.32, 1.16); pSh.lineTo(-0.56, 1.16); pSh.lineTo(-1.08, 0.74); pSh.lineTo(-1.30, 0.58); pSh.closePath();
    const suvGeo = new THREE.ExtrudeGeometry(pSh, { depth: 1.14, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4 });
    suvGeo.center();
    const suvBody = new THREE.Mesh(suvGeo, new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.20, metalness: 0.52 }));
    suvBody.position.y = 0.68; suvBody.castShadow = true; suvBody.receiveShadow = true;
    const doorTex = makeCanvasTex(160, 96, (g, w, h) => {
      g.fillStyle = "#f8fafc"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#facc15"; g.beginPath(); g.arc(w / 2, h * 0.42, 14, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#0f172a"; g.font = "900 18px Impact"; g.textAlign = "center"; g.fillText("POLICE", w / 2, h * 0.78);
    });
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.48, 1.24), new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.28 }));
    door.position.set(-0.02, 0.54, 0);
    const cabin = new THREE.Mesh(makeBevelBox(1.02, 0.36, 1.18, 0.04), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.90 }));
    cabin.position.set(-0.08, 0.94, 0);
    const roofCap = new THREE.Mesh(makeBevelBox(0.92, 0.08, 1.12, 0.03), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28 }));
    roofCap.position.set(-0.12, 1.16, 0);
    const barMount = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.14), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7 }));
    barMount.position.set(-0.12, 1.22, 0);
    const pushBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.85), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 }));
    pushBar.position.set(1.34, 0.46, 0);
    const barRMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.6, roughness: 0.2 });
    const barR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.48), barRMat);
    barR.position.set(-0.12, 1.26, -0.25);
    const barBMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 1.6, roughness: 0.2 });
    const barB = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.48), barBMat);
    barB.position.set(-0.12, 1.26, 0.25);
    const windShield = new THREE.Mesh(makeBevelBox(0.18, 0.34, 1.06, 0.02), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, metalness: 0.9 }));
    windShield.position.set(0.40, 0.90, 0); windShield.rotation.z = 0.58;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.20, 0.78), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.2 }));
    grille.position.set(1.29, 0.46, 0);
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.76), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28 }));
    hoodStripe.position.set(0.92, 0.67, 0);
    const frontBumper = new THREE.Mesh(makeBevelBox(0.10, 0.11, 1.18, 0.02), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.22 }));
    frontBumper.position.set(1.30, 0.28, 0);
    suv.add(suvBody, door, cabin, roofCap, barMount, pushBar, barR, barB, windShield, grille, hoodStripe, frontBumper);
    for (const wx of [-0.78, 0.78]) for (const wz of [-0.62, 0.62]) {
      const w = this._buildWheel3D(0.27, 0.16);
      w.position.set(wx, 0.27, wz); suv.add(w);
    }
    for (const hlZ of [-0.36, 0.36]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.24), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      hl.position.set(1.28, 0.58, hlZ); suv.add(hl);
    }
    this._addContactAO(suv, 0, 0, 0, 1.45, 0.82, 0.55);
    suv.position.set(-1.38, 0.0, -1.08); suv.rotation.y = -0.32; this.setGroup.add(suv);

    const pR = new THREE.PointLight(0xef4444, 5.2, 9.0); pR.position.set(-1.55, 2.1, -0.25);
    const pB = new THREE.PointLight(0x3b82f6, 5.2, 9.0); pB.position.set(0.35, 2.1, -0.25);
    const hlLight = new THREE.SpotLight(0xfef9c3, 4.5, 9.5, 0.55, 0.65, 1.2);
    hlLight.position.set(-0.25, 0.62, -1.45);
    hlLight.target.position.set(1.35, 0.0, 0.25);
    this.setGroup.add(pR, pB, hlLight, hlLight.target);
    this.animObjs.push(
      { kind: "sirenRed", obj: pR, base: 5.2, halo: null, lens: barRMat },
      { kind: "sirenBlue", obj: pB, base: 5.2, halo: null, lens: barBMat },
    );
  }

  _buildJailSet(corridor = false) {
    // 2-Story Prison Rotunda & Cell C-4 modeled directly on HxqtHI62otM_k2 & HxqtHI62otM_k4 with sunlight shafts!
    this.scene.fog = new THREE.FogExp2(0xcbd5e1, 0.005);
    this._addSkyDome("#cbd5e1", "#e2e8f0", "#f8fafc", false, false);
    this.hemi.color.setHex(0xf8fafc); this.hemi.groundColor.setHex(0x475569); this.hemi.intensity = 0.88;
    this.keyLight.color.setHex(0xfffbeb); this.keyLight.intensity = 1.72;

    const bump = makeNoiseBumpTex(256, 20, 4, 4, 61);
    const floorTex = makeCanvasTex(512, 512, (g, w, h) => {
      g.fillStyle = corridor ? "#94a3b8" : "#64444c"; g.fillRect(0, 0, w, h);
      // Directional window-bar shadow stripes matching HxqtHI62otM_k2 & HxqtHI62otM_k4!
      g.fillStyle = corridor ? "rgba(15,23,42,0.12)" : "rgba(15,23,42,0.22)";
      for (let i = -3; i < 8; i++) {
        g.beginPath(); g.moveTo(i * 75, 0); g.lineTo(i * 75 + 24, 0); g.lineTo(i * 75 + 160, h); g.lineTo(i * 75 + 136, h); g.fill();
      }
      if (corridor) {
        g.fillStyle = "#facc15"; g.fillRect(0, h - 22, w, 22);
      }
    }, corridor ? 1 : 2, 1);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: floorTex, bumpMap: bump, bumpScale: 0.01, roughness: 0.45 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.setGroup.add(floor);

    const wallTex = makeCanvasTex(512, 512, (g, w, h) => {
      g.fillStyle = "#dbe4ee"; g.fillRect(0, 0, w, h * 0.56);
      g.fillStyle = "#2b7a8e"; g.fillRect(0, h * 0.56, w, h * 0.44);
      g.strokeStyle = "rgba(15,23,42,0.16)"; g.lineWidth = 3;
      for (let r = 0; r < 10; r++) {
        const y = r * 52; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        for (let x = (r % 2) * 48; x < w; x += 96) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 52); g.stroke(); }
      }
    });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 7.5), new THREE.MeshStandardMaterial({ map: wallTex, bumpMap: bump, bumpScale: 0.015, roughness: 0.78 }));
    backWall.position.set(0, 3.2, -3.2); backWall.receiveShadow = true; this.setGroup.add(backWall);
    for (const sx of [-3.9, 3.9]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.35, 7.5, 7.2), new THREE.MeshStandardMaterial({ map: wallTex, bumpMap: bump, bumpScale: 0.015, roughness: 0.80 }));
      sw.position.set(sx, 3.2, 0.2); sw.receiveShadow = true; this.setGroup.add(sw);
    }
    if (!corridor) {
      const patchTex = makeCanvasTex(256, 160, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.fillStyle = "rgba(254,249,195,0.22)";
        for (let b = 0; b < 5; b++) g.fillRect(14 + b * 48, 12, 32, h - 24);
      });
      const wallSun = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.8), new THREE.MeshBasicMaterial({ map: patchTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      wallSun.position.set(-1.35, 2.25, -3.14); wallSun.rotation.z = -0.18; this.setGroup.add(wallSun);
    }

    // Delicate volumetric light shaft without obscuring C-4 door or character faces
    this._addSunbeams(0.8, 3.1, -1.4, 0xfffbeb, 2, -0.35, 0.022);

    if (corridor) {
      // 2-story prison atrium catwalk + balcony railing + numbered cell door C-4 (HxqtHI62otM_k4!)
      const catwalk = new THREE.Mesh(new THREE.BoxGeometry(14, 0.16, 1.4), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45 }));
      catwalk.position.set(0, 3.55, -2.5); this.setGroup.add(catwalk);
      const railMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7 });
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(14, 0.06, 0.06), railMat);
      topRail.position.set(0, 4.15, -1.85); this.setGroup.add(topRail);
      for (let rx = -4.5; rx <= 4.5; rx += 0.28) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.62, 6), railMat);
        post.position.set(rx, 3.85, -1.85); this.setGroup.add(post);
      }

      const pTex = makeCanvasTex(160, 64, (g, w, h) => {
        g.fillStyle = "#e2e8f0"; g.fillRect(0, 0, w, h); g.strokeStyle = "#334155"; g.lineWidth = 5; g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = "#0f172a"; g.font = "900 36px Impact"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("C - 4", w / 2, h / 2);
      });
      const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.08), new THREE.MeshBasicMaterial({ map: pTex }));
      plaque.position.set(0.1, 3.05, -2.95); this.setGroup.add(plaque);
      // Bolted heavy steel C-4 cell door with recessed barred peephole & recessed cell interior
      const doorFrame = new THREE.Mesh(makeBevelBox(2.2, 2.9, 0.22, 0.02), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 }));
      doorFrame.position.set(0.1, 1.45, -3.05); this.setGroup.add(doorFrame);
      const innerCell = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.7), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }));
      innerCell.position.set(0.1, 1.45, -2.93); this.setGroup.add(innerCell);
      const steelDoor = new THREE.Mesh(makeBevelBox(1.42, 2.65, 0.10, 0.015), new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.32 }));
      steelDoor.position.set(0.45, 1.42, -2.55); steelDoor.rotation.y = -0.35; steelDoor.castShadow = true; this.setGroup.add(steelDoor);
      const peepWin = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.55), new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
      peepWin.position.set(0.45, 2.08, -2.49); peepWin.rotation.y = -0.35; this.setGroup.add(peepWin);
      for (const bx of [-0.12, 0.0, 0.12]) {
        const pb = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 6), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
        pb.position.set(0.45 + bx * Math.cos(-0.35), 2.08, -2.47 - bx * Math.sin(-0.35)); this.setGroup.add(pb);
      }
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.08), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85 }));
      handle.position.set(0.86, 1.38, -2.36); handle.rotation.y = -0.35; this.setGroup.add(handle);
      const keypad = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.38, 0.08), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
      keypad.position.set(1.5, 1.55, -3.05); this.setGroup.add(keypad);
    } else {
      const stenTex = makeCanvasTex(160, 128, (g, w, h) => {
        g.fillStyle = "#0f172a"; g.fillRect(8, 8, w - 16, h - 16);
        g.fillStyle = "#f8fafc"; g.font = "900 72px Impact"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText("2 3", w / 2, h / 2);
      });
      const sten = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.48), new THREE.MeshBasicMaterial({ map: stenTex }));
      sten.rotation.x = -Math.PI / 2; sten.position.set(0.05, 0.01, 1.35); this.setGroup.add(sten);

      // Recessed steel-framed barred prison window pouring sunlight into cell
      const cellWinFrame = new THREE.Mesh(makeBevelBox(1.56, 0.88, 0.12, 0.02), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45 }));
      cellWinFrame.position.set(1.05, 3.35, -3.14); this.setGroup.add(cellWinFrame);
      const cellWin = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.70), new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
      cellWin.position.set(1.05, 3.35, -3.07); this.setGroup.add(cellWin);
      for (let wx = 0.55; wx <= 1.55; wx += 0.25) {
        const wb = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.74, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
        wb.position.set(wx, 3.35, -3.04); this.setGroup.add(wb);
      }

      const bedMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.78, roughness: 0.3 });
      const mattressMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, bumpMap: bump, bumpScale: 0.01, roughness: 0.85 });
      for (const px of [-1.25, 0.35]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.1, 10), bedMat);
        post.position.set(px, 1.55, -1.05); post.castShadow = true; this.setGroup.add(post);
      }
      for (const by of [0.58, 2.22]) {
        const frame = new THREE.Mesh(makeBevelBox(1.65, 0.12, 1.22, 0.02), bedMat);
        frame.position.set(-0.45, by, -1.0); frame.castShadow = true;
        const pad = new THREE.Mesh(makeBevelBox(1.54, 0.16, 1.12, 0.04), mattressMat);
        pad.position.set(-0.45, by + 0.12, -1.0); pad.castShadow = true; pad.receiveShadow = true;
        const pillow = new THREE.Mesh(makeBevelBox(0.36, 0.09, 0.54, 0.03), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }));
        pillow.position.set(-1.0, by + 0.22, -1.0);
        this.setGroup.add(frame, pad, pillow);
      }
      const stTex = makeCanvasTex(64, 64, (g, w, h) => {
        const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
        gr.addColorStop(0, "rgba(255,255,255,0.45)"); gr.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      });
      for (let si = 0; si < 4; si++) {
        const stM = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.18), new THREE.MeshBasicMaterial({ map: stTex, transparent: true, depthWrite: false }));
        stM.position.set(-0.36, 3.05 + si * 0.14, -0.55);
        this.fxGroup.add(stM);
        this.animObjs.push({ kind: "ramenSteam", obj: stM, baseX: -0.36 + (si % 2) * 0.05, baseY: 3.02, phase: si * 0.25 });
      }
    }

    const barMat = new THREE.MeshStandardMaterial({ color: 0x2dd4bf, metalness: 0.6, roughness: 0.35 });
    for (let bx = -2.2; bx <= 2.2; bx += 0.55) {
      if (bx > (corridor ? -1.4 : -0.7) && bx < (corridor ? 1.4 : 0.7)) continue;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 5.0, 12), barMat);
      bar.position.set(bx, 2.5, 0.25); bar.castShadow = true; this.setGroup.add(bar);
    }
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 0.12), barMat);
    crossBar.position.set(0, corridor ? 4.05 : 3.45, 0.25); this.setGroup.add(crossBar);
  }

  _buildDarkBedroomSet(opts = {}) {
    const isSunrise = Boolean(opts.isSunrise);
    const isGray = Boolean(opts.isGrayscale);
    const isSwitch = Boolean(opts.isSwitch);
    const hasSnack = Boolean(opts.hasSnackTable);
    const isHorror = Boolean(opts.isHorror);
    const hasFlashlight = Boolean(opts.hasFlashlight);

    this.scene.fog = new THREE.FogExp2(isSunrise ? 0xfef3c7 : 0x050914, isSunrise ? 0.008 : 0.012);
    this._addSkyDome(
      isSunrise ? "#fde68a" : "#020617",
      isSunrise ? "#fef08a" : "#0b132b",
      isSunrise ? "#f8fafc" : "#1e293b",
      !isSunrise,
      false,
    );
    this.hemi.color.setHex(isSunrise || isSwitch ? 0xffffff : 0x64748b);
    this.hemi.groundColor.setHex(isSunrise ? 0xf59e0b : (isSwitch ? 0x78350f : 0x0f172a));
    this.hemi.intensity = isSunrise ? 1.25 : (isSwitch ? 0.92 : 0.46);
    this.keyLight.color.setHex(isSunrise || isSwitch ? 0xfffbeb : 0x93c5fd);
    this.keyLight.intensity = isSunrise ? 2.5 : (isSwitch ? 1.68 : 0.72);

    const woodBump = makeNoiseBumpTex(256, 22, 6, 6, 83);
    const floorTex = makeWoodDeckTex(!isSunrise, 4, 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: floorTex, bumpMap: woodBump, bumpScale: 0.012, roughness: 0.44 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.024; floor.receiveShadow = true; this.setGroup.add(floor);
    const rugTex = makeCarpetTex(isGray ? "#be123c" : "#1e3a8a", isGray ? "#fb7185" : "#60a5fa", 5, 3);
    const rug = new THREE.Mesh(makeBevelBox(3.4, 0.024, 2.2, 0.008), new THREE.MeshStandardMaterial({ map: rugTex, bumpMap: woodBump, bumpScale: 0.014, roughness: 0.92 }));
    rug.position.set(0.1, -0.011, -0.35); rug.receiveShadow = true; this.setGroup.add(rug);

    const wallCol = isSunrise ? "#fef9c3" : "#1e293b";
    const wall = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 0.4), new THREE.MeshStandardMaterial({ color: wallCol, bumpMap: woodBump, bumpScale: 0.01, roughness: 0.86 }));
    wall.position.set(0, 3.4, -2.9); wall.receiveShadow = true; this.setGroup.add(wall);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(12, 0.08, 0.07), new THREE.MeshStandardMaterial({ color: isSunrise ? 0xd97706 : 0x334155, roughness: 0.5 }));
    rail.position.set(0, 1.02, -2.67); this.setGroup.add(rail);
    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(12, 0.22, 0.08), new THREE.MeshStandardMaterial({ color: isSunrise ? 0xd97706 : 0x0f172a, roughness: 0.55 }));
    baseboard.position.set(0, 0.11, -2.68); baseboard.receiveShadow = true; this.setGroup.add(baseboard);
    const lWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7, 7.5), new THREE.MeshStandardMaterial({ color: isSunrise ? "#fde68a" : "#162033", roughness: 0.86 }));
    lWall.position.set(-2.95, 3.4, -0.3); lWall.receiveShadow = true; this.setGroup.add(lWall);

    // Tall Recessed Window with Animated Venetian Blind Slats!
    const winFrame = new THREE.Mesh(makeBevelBox(1.85, 2.35, 0.18, 0.02), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45 }));
    winFrame.position.set(1.38, 2.42, -2.68); this.setGroup.add(winFrame);
    const winTex = makeCanvasTex(256, 320, (g, w, h) => {
      if (isSunrise) {
        const sg = g.createLinearGradient(0, 0, 0, h);
        sg.addColorStop(0, "#ffffff"); sg.addColorStop(0.5, "#fef9c3"); sg.addColorStop(1, "#fde047");
        g.fillStyle = sg; g.fillRect(0, 0, w, h);
      } else {
        const sg = g.createLinearGradient(0, 0, 0, h);
        sg.addColorStop(0, "#020617"); sg.addColorStop(1, "#1e1b4b");
        g.fillStyle = sg; g.fillRect(0, 0, w, h);
        g.fillStyle = "#fef9c3"; g.beginPath(); g.arc(w * 0.72, h * 0.28, 26, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#020617"; g.beginPath(); g.arc(w * 0.78, h * 0.25, 24, 0, Math.PI * 2); g.fill();
      }
    });
    const winPane = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 2.06), new THREE.MeshBasicMaterial({ map: winTex }));
    winPane.position.set(1.38, 2.42, -2.62); this.setGroup.add(winPane);
    const slatMat = new THREE.MeshStandardMaterial({ color: isSunrise ? 0xf8fafc : 0x64748b, roughness: 0.5 });
    const slatStep = isSunrise ? 0.24 : 0.38;
    const slatH = isSunrise ? 0.032 : 0.014;
    const slats = [];
    for (let sy = 1.54; sy <= 3.30; sy += slatStep) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.54, slatH, 0.10), slatMat);
      slat.position.set(1.38, sy, -2.52); slat.rotation.x = isSunrise ? -0.05 : 0.06;
      slat.castShadow = true; slat.receiveShadow = true; this.setGroup.add(slat); slats.push(slat);
    }
    this.spotPool.color.setHex(isSunrise ? 0xfffbeb : (hasFlashlight ? 0xfef9c3 : (isSwitch ? 0xfef3c7 : 0x93c5fd)));
    this.spotPool.intensity = isSunrise ? 24 : (hasFlashlight ? 22 : (isSwitch ? 18 : 9.0));
    this.spotPool.distance = 16; this.spotPool.angle = hasFlashlight ? 0.52 : 0.65; this.spotPool.penumbra = 0.35;
    this.spotPool.position.set(hasFlashlight ? 0.12 : 1.65, hasFlashlight ? 1.18 : 2.85, hasFlashlight ? 0.38 : -3.55);
    this.spotPool.target.position.set(hasFlashlight ? 0.85 : -0.2, hasFlashlight ? 0.25 : 0.6, hasFlashlight ? -0.2 : 0.2);
    if (isSunrise) {
      this._addSunbeams(1.25, 2.48, -1.45, 0xfef9c3, 4, -0.35, 0.065);
      this.animObjs.push({ kind: "blindsSnap", slats, spot: this.spotPool, baseS: 24 });
      for (let di = 0; di < 6; di++) {
        const mote = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.32 }));
        mote.position.set(-0.2 + di * 0.35, 0.9 + (di % 3) * 0.45, -0.25); this.fxGroup.add(mote);
        this.animObjs.push({ kind: "snoozeZ", obj: mote, baseX: -0.2 + di * 0.35, baseY: 0.9 + (di % 3) * 0.35, phase: di * 0.17 });
      }
    }
    if (hasFlashlight) {
      this.animObjs.push({ kind: "sweepSpot", spot: this.spotPool });
    }

    // Quilted Bed + Frame Poster
    const bedFrame = new THREE.Mesh(makeBevelBox(1.85, 0.38, 2.35, 0.04), new THREE.MeshStandardMaterial({ color: 0x451a03, bumpMap: woodBump, bumpScale: 0.01, roughness: 0.58 }));
    bedFrame.position.set(-1.72, 0.19, -1.45); bedFrame.castShadow = true; bedFrame.receiveShadow = true;
    const sheetTex = makeCarpetTex(isGray ? "#2563eb" : "#334155", "#94a3b8", 2, 3);
    const sheet = new THREE.Mesh(makeBevelBox(1.75, 0.24, 2.25, 0.05), new THREE.MeshStandardMaterial({ map: sheetTex, roughness: 0.85 }));
    sheet.position.set(-1.72, 0.44, -1.45); sheet.castShadow = true;
    const pillow = new THREE.Mesh(makeBevelBox(0.95, 0.16, 0.45, 0.04), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 }));
    pillow.position.set(-1.72, 0.62, -2.25);
    this.setGroup.add(bedFrame, sheet, pillow);

    // Nightstand + Animated Digital Clock (offset cleanly left so hero head never clips 03:07 AM!)
    const stand = new THREE.Mesh(makeBevelBox(0.75, 0.68, 0.65, 0.03), new THREE.MeshStandardMaterial({ color: 0x5c3419, bumpMap: woodBump, bumpScale: 0.01, roughness: 0.52 }));
    stand.position.set(-0.56, 0.34, -2.20); stand.castShadow = true; this.setGroup.add(stand);
    const clkDyn = makeDynCanvasTex(160, 80);
    this.animObjs.push({
      kind: "dynCanvas", tex: clkDyn.tex, ctx: clkDyn.ctx, w: 160, h: 80, lastBucket: -1,
      getBucket: (_lt, prog) => isSunrise ? (prog < 0.22 ? 0 : (Math.floor(prog * 10) % 2 + 1)) : 0,
      draw: (g, w, h, _lt, prog) => {
        g.fillStyle = "#090d16"; g.fillRect(0, 0, w, h);
        g.fillStyle = isSunrise ? (prog < 0.22 ? "#94a3b8" : "#facc15") : "#4ade80";
        g.font = "900 34px Consolas"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(isSunrise ? (prog < 0.22 ? "06:59 AM" : "07:00 AM") : "03:07 AM", w / 2, h / 2);
      },
    });
    const clk = new THREE.Mesh(makeBevelBox(0.36, 0.18, 0.16, 0.02), new THREE.MeshStandardMaterial({ map: clkDyn.tex, emissiveMap: clkDyn.tex, emissive: isSunrise ? 0xfacc15 : 0x22c55e, emissiveIntensity: 0.9 }));
    clk.position.set(-0.56, 0.77, -2.18); this.setGroup.add(clk);

    if (isSwitch) {
      // Interactive Ceiling Lamp + Wall Switch that physically turns room light OFF on Hero's flick!
      const pCord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.3, 8), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
      pCord.position.set(-0.15, 3.85, -0.4);
      const pShadeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.4 });
      const pShade = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.22, 16), pShadeMat);
      pShade.position.set(-0.15, 3.16, -0.4);
      const pBulbMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
      const pBulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), pBulbMat);
      pBulb.position.set(-0.15, 3.06, -0.4);
      const pBulbPt = new THREE.PointLight(0xfef08a, 6.5, 11.0);
      pBulbPt.position.set(-0.15, 2.85, -0.2);
      this.setGroup.add(pCord, pShade, pBulb, pBulbPt);

      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.95, 4.4, 0.16), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 }));
      jamb.position.set(0.68, 2.2, -0.84); jamb.castShadow = true; jamb.receiveShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.4, 0.20), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55 }));
      trim.position.set(0.22, 2.2, -0.84);
      const swRail = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.10, 0.19), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55 }));
      swRail.position.set(0.68, 1.02, -0.83);
      const swPlate = new THREE.Mesh(makeBevelBox(0.22, 0.34, 0.05, 0.01), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
      swPlate.position.set(0.45, 1.48, -0.74);
      const swToggle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.06), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
      swToggle.position.set(0.45, 1.48, -0.70);
      const swGlowMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
      const swGlow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.02), swGlowMat);
      swGlow.position.set(0.45, 1.38, -0.70);
      this.setGroup.add(jamb, trim, swRail, swPlate, swToggle, swGlow);
      this.animObjs.push({ kind: "switchDrop", toggle: swToggle, glowMat: swGlowMat, bulbMat: pBulbMat, shadeMat: pShadeMat, bulbPt: pBulbPt, hemi: this.hemi, key: this.keyLight, spot: this.spotPool, baseH: this.hemi.intensity, baseK: this.keyLight.intensity, baseS: this.spotPool.intensity });
    }

    if (isHorror) {
      // Framed Dark Closet Doorway proud of wall rail (rail never cuts across interior!) + peeking yellow eyes!
      const cTrimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
      const cLeftJ = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.94, 0.14), cTrimMat); cLeftJ.position.set(-1.24, 1.47, -2.58);
      const cRightJ = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.94, 0.14), cTrimMat); cRightJ.position.set(-0.06, 1.47, -2.58);
      const cTopJ = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.12, 0.14), cTrimMat); cTopJ.position.set(-0.65, 2.92, -2.58);
      const cInterior = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 2.84), new THREE.MeshBasicMaterial({ color: 0x02040a }));
      cInterior.position.set(-0.65, 1.44, -2.56);
      const coatShadow = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.25, 12), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.95 }));
      coatShadow.scale.set(0.95, 1.0, 0.08);
      coatShadow.position.set(-0.52, 0.96, -2.545); this.setGroup.add(cLeftJ, cRightJ, cTopJ, cInterior, coatShadow);
      const cEyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      for (const ox of [-0.07, 0.07]) {
        const ce = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), cEyeMat);
        ce.position.set(-0.52 + ox, 1.58, -2.45); this.setGroup.add(ce);
      }
      const doorPiv = new THREE.Group(); doorPiv.position.set(-1.20, 0, -2.52);
      const cDoor = new THREE.Mesh(makeBevelBox(1.12, 2.84, 0.08, 0.02), new THREE.MeshStandardMaterial({ color: 0x3b2316, bumpMap: woodBump, bumpScale: 0.01, roughness: 0.65 }));
      cDoor.position.set(0.56, 1.42, 0);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8 }));
      knob.position.set(0.98, 1.28, 0.06);
      doorPiv.add(cDoor, knob); this.setGroup.add(doorPiv);
      this.animObjs.push({ kind: "closetCreak", obj: doorPiv });
    }

    if (hasSnack || isGray) {
      const tbl = new THREE.Mesh(makeBevelBox(1.15, 0.56, 0.78, 0.03), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.52 }));
      tbl.position.set(1.05, 0.28, -0.68); tbl.castShadow = true; this.setGroup.add(tbl);
      const tray = new THREE.Mesh(makeBevelBox(0.46, 0.05, 0.34, 0.01), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
      tray.position.set(1.05, 0.58, -0.68); this.setGroup.add(tray);
      for (const [dx, dc] of [[-0.12, 0xf472b6], [0.02, 0x38bdf8], [0.15, 0xfacc15]]) {
        const don = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.022, 10, 16), new THREE.MeshStandardMaterial({ color: dc, roughness: 0.3 }));
        don.rotation.x = Math.PI / 2; don.position.set(1.05 + dx, 0.62, -0.68); this.setGroup.add(don);
      }
    }
    if (!isHorror && !isSunrise) {
      // Framed moonlit wall art + wooden headboard posts for authentic room richness!
      const pFrame = new THREE.Mesh(makeBevelBox(0.72, 0.92, 0.05, 0.015), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }));
      pFrame.position.set(-1.35, 2.38, -2.66);
      const pArt = makeCanvasTex(140, 180, (g, w, h) => {
        g.fillStyle = "#090d16"; g.fillRect(0, 0, w, h);
        g.strokeStyle = "#38bdf8"; g.lineWidth = 4; g.strokeRect(8, 8, w - 16, h - 16);
        g.fillStyle = "#fde047"; g.beginPath(); g.arc(w / 2, h * 0.42, 28, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#090d16"; g.beginPath(); g.arc(w / 2 + 12, h * 0.39, 24, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#94a3b8"; g.font = "900 18px Impact"; g.textAlign = "center"; g.fillText("NIGHT SKY", w / 2, 148);
      });
      const pFace = new THREE.Mesh(new THREE.PlaneGeometry(0.60, 0.78), new THREE.MeshBasicMaterial({ map: pArt }));
      pFace.position.set(-1.35, 2.38, -2.62); this.setGroup.add(pFrame, pFace);
    }
  }

  _buildDarkAlleySet(opts = {}) {
    const isCarLights = Boolean(opts.isCarLights);
    const isBackyard = Boolean(opts.isBackyard);
    this.scene.fog = new THREE.FogExp2(0x020617, 0.015);
    this._addSkyDome("#02040a", "#081229", "#0f172a", true, false);
    this.hemi.color.setHex(0x64748b); this.hemi.groundColor.setHex(0x020617); this.hemi.intensity = 0.38;
    this.keyLight.color.setHex(isCarLights ? 0xfef9c3 : 0x93c5fd); this.keyLight.intensity = isCarLights ? 1.85 : 0.72;

    const bump = makeNoiseBumpTex(256, 30, 8, 8, 43);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.MeshStandardMaterial({ color: isBackyard ? 0x064e3b : 0x0f172a, bumpMap: bump, bumpScale: 0.03, roughness: isBackyard ? 0.92 : 0.25 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.14; ground.receiveShadow = true; this.setGroup.add(ground);

    if (isBackyard) {
      // Wooden fence + dark bushes + 3 pairs of eerie glowing cat/raccoon eyes staring back!
      const fMat = new THREE.MeshStandardMaterial({ color: 0x451a03, bumpMap: bump, bumpScale: 0.02, roughness: 0.85 });
      for (let fx = -3.8; fx <= 3.8; fx += 0.42) {
        const plank = new THREE.Mesh(makeBevelBox(0.38, 2.4, 0.10, 0.01), fMat);
        plank.position.set(fx, 1.2, -2.6); plank.receiveShadow = true; this.setGroup.add(plank);
      }
      const bushPositions = [[-1.65, 0.55, -1.85], [-0.45, 0.48, -1.95], [1.25, 0.58, -1.75], [2.15, 0.65, -2.05]];
      for (const [bx, by, bz] of bushPositions) {
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 10), new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.95 }));
        bush.position.set(bx, by, bz); bush.castShadow = true; this.setGroup.add(bush);
      }
      // Three silhouettes of stray cats/raccoons with glowing amber eyes peeking out!
      const critterMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
      const eyeGlowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      for (const [ex, ey, ez] of [[0.18, 0.86, -1.35], [1.18, 0.82, -1.18], [-0.46, 2.38, -2.50]]) {
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), critterMat);
        head.position.set(ex, ey, ez - 0.08); this.setGroup.add(head);
        for (const ox of [-0.11, 0.11]) {
          const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 4), critterMat);
          ear.position.set(ex + ox, ey + 0.19, ez - 0.08); this.setGroup.add(ear);
        }
        for (const ox of [-0.06, 0.06]) {
          const e = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), eyeGlowMat);
          e.position.set(ex + ox, ey + 0.02, ez + 0.11); this.setGroup.add(e);
        }
        const pt = new THREE.PointLight(0xfacc15, 1.3, 2.4);
        pt.position.set(ex, ey, ez + 0.25); this.setGroup.add(pt);
      }
      return;
    }

    // Wet cracked alley pavement + realistic multi-shade brick wall + broken sparking streetlamp + sweeping flashlight beam!
    const sw = new THREE.Mesh(new THREE.BoxGeometry(14, 0.14, 4.5), new THREE.MeshStandardMaterial({ map: makeConcreteSlabTex(5, 2), bumpMap: bump, bumpScale: 0.015, roughness: 0.55 }));
    sw.position.set(0, -0.068, -1.4); sw.receiveShadow = true; this.setGroup.add(sw);
    const mhTex = makeCanvasTex(128, 128, (g, w, h) => {
      g.fillStyle = "#1e293b"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#475569"; g.lineWidth = 4;
      for (const r of [24, 46, 58]) { g.beginPath(); g.arc(w / 2, h / 2, r, 0, Math.PI * 2); g.stroke(); }
      for (let i = 16; i < 112; i += 20) {
        g.beginPath(); g.moveTo(i, 16); g.lineTo(i, 112); g.stroke();
        g.beginPath(); g.moveTo(16, i); g.lineTo(112, i); g.stroke();
      }
    });
    const manhole = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.27, 0.016, 20), new THREE.MeshStandardMaterial({ map: mhTex, metalness: 0.72, roughness: 0.52 }));
    manhole.position.set(-0.08, 0.004, 0.72);
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.68, 24), new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.18, roughness: 0.12, metalness: 0.38 }));
    puddle.rotation.x = -Math.PI / 2; puddle.scale.set(1.25, 0.72, 1); puddle.position.set(-0.62, 0.003, 0.22);
    this.setGroup.add(manhole, puddle);
    const brickTex = makeBrickTex("#1e293b", "#090d16", 6, 4);
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(10, 6.4, 2.4), new THREE.MeshStandardMaterial({ map: brickTex, bumpMap: bump, bumpScale: 0.018, roughness: 0.88 }));
    bldg.position.set(0, 3.2, -3.5); bldg.receiveShadow = true;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 5.8, 10), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.45 }));
    pipe.position.set(1.25, 2.9, -2.26);
    const vent = new THREE.Mesh(makeBevelBox(0.55, 0.42, 0.12, 0.02), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.35 }));
    vent.position.set(0.45, 2.55, -2.26);
    this.setGroup.add(bldg, pipe, vent);
    for (let vy = -0.13; vy <= 0.14; vy += 0.065) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.022, 0.04), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 }));
      slat.position.set(0.45, 2.55 + vy, -2.19); slat.rotation.x = 0.35; this.setGroup.add(slat);
    }

    // Broken Flickering Streetlamp + Spilled Alley Dumpster
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.8, 10), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 }));
    pole.position.set(-1.95, 1.9, -1.65); this.setGroup.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.06), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 }));
    arm.position.set(-1.70, 3.72, -1.65); arm.rotation.z = -0.32; this.setGroup.add(arm);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), sparkMat);
    globe.position.set(-1.45, 3.55, -1.65); this.setGroup.add(globe);
    const sparkPt = new THREE.PointLight(0xfacc15, 0.4, 5.0);
    sparkPt.position.set(-1.45, 3.45, -1.4); this.setGroup.add(sparkPt);
    this.animObjs.push({ kind: "lampSpark", pt: sparkPt, mat: sparkMat });

    const dump = new THREE.Mesh(makeBevelBox(1.55, 1.08, 0.92, 0.04), new THREE.MeshStandardMaterial({ color: 0x14532d, bumpMap: bump, bumpScale: 0.015, roughness: 0.65 }));
    dump.position.set(-1.35, 0.54, -2.02); dump.castShadow = true;
    const dLid = new THREE.Mesh(makeBevelBox(1.60, 0.10, 0.96, 0.02), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 }));
    dLid.position.set(-1.35, 1.12, -2.02); dLid.rotation.x = -0.14;
    const alleyPear = [
      new THREE.Vector2(0.001, 0.0), new THREE.Vector2(0.18, 0.01), new THREE.Vector2(0.24, 0.12),
      new THREE.Vector2(0.20, 0.28), new THREE.Vector2(0.08, 0.40), new THREE.Vector2(0.04, 0.46), new THREE.Vector2(0.065, 0.51),
    ];
    const sack1 = new THREE.Mesh(new THREE.LatheGeometry(alleyPear, 14), new THREE.MeshStandardMaterial({ color: 0x0f172a, bumpMap: bump, bumpScale: 0.02, roughness: 0.36 }));
    sack1.position.set(-1.12, 0.0, -1.36); sack1.castShadow = true;
    const sackTie = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.01, 6, 12), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
    sackTie.rotation.x = Math.PI / 2; sackTie.position.set(-1.12, 0.46, -1.36);
    this.setGroup.add(dump, dLid, sack1, sackTie);

    if (opts.hasFriendSpot) {
      // Live sweeping flashlight SpotLight syncing directly to coworker's arm beam!
      const friendSpot = new THREE.SpotLight(0xfef08a, 8.5, 10, 0.40, 0.55);
      friendSpot.position.set(0.32, 1.18, -0.02);
      friendSpot.target.position.set(-0.42, 0.92, 0.15);
      this.setGroup.add(friendSpot, friendSpot.target);
      this.animObjs.push({ kind: "friendFlashSweep", spot: friendSpot });
    }

    // Trash can
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.72, 14), new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.75, roughness: 0.4 }));
    can.position.set(1.65, 0.36, -1.25); can.castShadow = true; this.setGroup.add(can);

    if (isCarLights) {
      // Road dashed yellow center line + Oncoming 3D sedan with wheels, bumper, mirrors & high beams!
      for (let rx = -2.4; rx <= 2.4; rx += 0.95) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.015, 0.12), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
        dash.position.set(rx, 0.012, 0.88); this.setGroup.add(dash);
      }
      const car = new THREE.Group();
      const hood = new THREE.Mesh(makeBevelBox(1.42, 0.52, 1.48, 0.08), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.22, metalness: 0.65 }));
      hood.position.set(0, 0.46, 0); hood.castShadow = true; car.add(hood);
      const roof = new THREE.Mesh(makeBevelBox(1.22, 0.34, 0.85, 0.06), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.24, metalness: 0.6 }));
      roof.position.set(0, 0.86, -0.32); car.add(roof);
      const wind = new THREE.Mesh(makeBevelBox(1.18, 0.30, 0.12, 0.03), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, metalness: 0.85 }));
      wind.position.set(0, 0.84, 0.04); wind.rotation.x = 0.55; car.add(wind);
      const grille = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.06), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85 }));
      grille.position.set(0, 0.44, 0.74); car.add(grille);
      const bumper = new THREE.Mesh(makeBevelBox(1.44, 0.12, 0.14, 0.02), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 }));
      bumper.position.set(0, 0.25, 0.72); car.add(bumper);
      for (const mx of [-0.74, 0.74]) {
        const mir = new THREE.Mesh(makeBevelBox(0.14, 0.08, 0.08, 0.015), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
        mir.position.set(mx, 0.72, 0.18); car.add(mir);
      }
      for (const wx of [-0.66, 0.66]) for (const wz of [-0.42, 0.42]) {
        const w = this._buildWheel3D(0.24, 0.14);
        w.rotation.y = Math.PI / 2; w.position.set(wx, 0.24, wz); car.add(w);
      }
      for (const hx of [-0.48, 0.48]) {
        const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.06, 14), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        hl.rotation.x = Math.PI / 2; hl.position.set(hx, 0.48, 0.74); car.add(hl);
        const beam = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.2, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.20, depthWrite: false, side: THREE.DoubleSide }));
        beam.rotation.x = -Math.PI / 2; beam.position.set(hx, 0.48, 1.84); car.add(beam);
      }
      car.position.set(-0.78, 0.04, -0.58); car.rotation.y = 0.76;
      this.setGroup.add(car);
      const beamSpot = new THREE.SpotLight(0xffffff, 20, 14, 0.55, 0.4, 1.0);
      beamSpot.position.set(-0.32, 0.72, -0.10);
      beamSpot.target.position.set(0.58, 1.05, 0.05);
      this.setGroup.add(beamSpot, beamSpot.target);
    }
  }

  _buildKitchenHallSet() {
    // Open illuminated Refrigerator Kitchen doorway seen from a dark tiled hallway (HxqtHI62otM_k2 doorway depth!)
    this.scene.fog = new THREE.FogExp2(0x050914, 0.01);
    this._addSkyDome("#020617", "#091124", "#1e293b", false, false);
    this.hemi.color.setHex(0x64748b); this.hemi.groundColor.setHex(0x020617); this.hemi.intensity = 0.45;
    this.keyLight.color.setHex(0xfef08a); this.keyLight.intensity = 0.85;

    const hallTex = makeCanvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#1e293b"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#0f172a"; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
    }, 6, 6);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: hallTex, roughness: 0.3 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.setGroup.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    for (const wx of [-2.4, 2.4]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 10), wallMat);
      w.position.set(wx, 3.1, -1.0); w.receiveShadow = true; this.setGroup.add(w);
    }
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.2, 0.35), wallMat); wallL.position.set(-2.35, 3.1, -2.55);
    const wallR = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.2, 0.35), wallMat); wallR.position.set(2.35, 3.1, -2.55);
    const wallT = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.2, 0.35), wallMat); wallT.position.set(0, 4.65, -2.55);
    const trimBaseL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 0.40), new THREE.MeshStandardMaterial({ color: 0x334155 }));
    trimBaseL.position.set(-2.35, 0.11, -2.54);
    const trimBaseR = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 0.40), new THREE.MeshStandardMaterial({ color: 0x334155 }));
    trimBaseR.position.set(2.35, 0.11, -2.54);
    const hallPic = new THREE.Mesh(makeBevelBox(0.56, 0.74, 0.05, 0.015), new THREE.MeshStandardMaterial({ color: 0x475569 }));
    hallPic.position.set(-1.35, 2.05, -2.36);
    const hArtTex = makeCanvasTex(128, 160, (g, w, h) => {
      g.fillStyle = "#090d16"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#1d4ed8"; g.fillRect(10, 10, w - 20, h - 20);
      g.fillStyle = "#fde047"; g.beginPath(); g.arc(w * 0.65, 48, 16, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#0f172a"; g.beginPath(); g.moveTo(10, h - 10); g.lineTo(54, 78); g.lineTo(w - 10, h - 10); g.closePath(); g.fill();
    });
    const hallPicArt = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.62), new THREE.MeshBasicMaterial({ map: hArtTex }));
    hallPicArt.position.set(-1.35, 2.05, -2.33);
    const hallRug = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.012, 3.2), new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.94 }));
    hallRug.position.set(0, 0.005, -0.75); hallRug.receiveShadow = true;
    this.setGroup.add(wallL, wallR, wallT, trimBaseL, trimBaseR, hallPic, hallPicArt, hallRug);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.42), new THREE.MeshStandardMaterial({ color: 0x475569 }));
    doorFrame.position.set(0, 3.05, -2.55); this.setGroup.add(doorFrame);

    // Warm Golden Illuminated Interior Kitchen Room + Open Stainless Refrigerator!
    const kBack = new THREE.Mesh(new THREE.BoxGeometry(4.6, 5.2, 0.3), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 }));
    kBack.position.set(0, 2.6, -4.65); this.setGroup.add(kBack);
    const fridge = new THREE.Mesh(makeBevelBox(1.15, 2.45, 0.92, 0.04), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.25 }));
    fridge.position.set(0.32, 1.22, -4.10); this.setGroup.add(fridge);
    const fGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.85), new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
    fGlow.position.set(0.32, 1.28, -3.62); this.setGroup.add(fGlow);
    for (const sy of [0.82, 1.32, 1.82]) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.04, 0.25), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
      sh.position.set(0.32, sy, -3.54); this.setGroup.add(sh);
    }
    const milkTex = makeCanvasTex(128, 192, (g, w, h) => {
      g.fillStyle = "#f8fafc"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#2563eb"; g.fillRect(0, 0, w, 46); g.fillRect(0, h - 42, w, 42);
      g.fillStyle = "#dc2626"; g.font = "900 22px Impact"; g.textAlign = "center"; g.fillText("MILK", w / 2, h / 2 + 8);
    });
    const milk = new THREE.Mesh(makeBevelBox(0.16, 0.30, 0.16, 0.01), new THREE.MeshStandardMaterial({ map: milkTex, roughness: 0.4 }));
    milk.position.set(0.14, 1.50, -3.52);
    const milkTop = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.09, 4), new THREE.MeshStandardMaterial({ color: 0x2563eb }));
    milkTop.rotation.y = Math.PI / 4; milkTop.position.set(0.14, 1.69, -3.52);
    const ojJar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.28, 12), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.25 }));
    ojJar.position.set(0.50, 1.49, -3.52);
    const ojCap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 10), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    ojCap.position.set(0.50, 1.64, -3.52);
    const kBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.24, 12), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.2 }));
    kBottle.position.set(0.32, 1.46, -3.52);
    const soda1 = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.14, 12), new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.6 }));
    soda1.position.set(0.14, 1.92, -3.52);
    const soda2 = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.14, 12), new THREE.MeshStandardMaterial({ color: 0x22c55e, metalness: 0.6 }));
    soda2.position.set(0.28, 1.92, -3.52);
    const pieTex = makeCanvasTex(160, 120, (g, w, h) => {
      g.fillStyle = "#f8fafc"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#dc2626"; g.fillRect(8, 8, w - 16, h - 16);
      g.fillStyle = "#fef9c3"; g.font = "900 26px Impact"; g.textAlign = "center"; g.fillText("PIZZA", w / 2, h / 2 + 10);
    });
    const pizzaBox = new THREE.Mesh(makeBevelBox(0.46, 0.09, 0.28, 0.01), new THREE.MeshStandardMaterial({ map: pieTex, roughness: 0.6 }));
    pizzaBox.position.set(0.32, 0.89, -3.52);
    this.setGroup.add(milk, milkTop, ojJar, ojCap, kBottle, soda1, soda2, pizzaBox);
    const doorPiv = new THREE.Group(); doorPiv.position.set(-0.24, 1.22, -3.64);
    const fDoor = new THREE.Mesh(makeBevelBox(0.96, 2.35, 0.10, 0.02), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.72, roughness: 0.22 }));
    fDoor.position.set(0.48, 0, 0); doorPiv.add(fDoor);
    const fHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 8), new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85 }));
    fHandle.position.set(0.86, 0.1, 0.07); doorPiv.add(fHandle);
    this.setGroup.add(doorPiv);
    this.spotPool.color.setHex(0xfef08a);
    this.spotPool.intensity = 24;
    this.spotPool.distance = 16; this.spotPool.angle = 0.68; this.spotPool.penumbra = 0.5;
    this.spotPool.position.set(0.32, 1.85, -3.4); this.spotPool.target.position.set(0, 0.1, 0.2);
    this.animObjs.push({ kind: "fridgeSwing", obj: doorPiv, spot: this.spotPool });
    const mistTex = makeCanvasTex(128, 128, (g, w, h) => {
      const rg = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      rg.addColorStop(0.0, "rgba(224, 242, 254, 0.42)");
      rg.addColorStop(0.55, "rgba(224, 242, 254, 0.14)");
      rg.addColorStop(1.0, "rgba(224, 242, 254, 0.0)");
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
    });
    for (let mi = 0; mi < 3; mi++) {
      const mist = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.52), new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, depthWrite: false }));
      mist.position.set(0.32, 0.9 + mi * 0.25, -3.35); this.fxGroup.add(mist);
      this.animObjs.push({ kind: "ramenSteam", obj: mist, baseX: 0.15 + mi * 0.15, baseY: 0.85, phase: mi * 0.33 });
    }
    this._addSunbeams(0.10, 1.75, -2.50, 0xfef08a, 1, 0.0, 0.025);
  }

  _buildLegoFloorSet() {
    // Low carpet POV overlooking a glossy 3D red 2x4 LEGO brick in moonlight!
    this.scene.fog = new THREE.FogExp2(0x060b18, 0.015);
    this._addSkyDome("#020617", "#0b132b", "#1e293b", true, false);
    this.hemi.color.setHex(0x93c5fd); this.hemi.groundColor.setHex(0x0f172a); this.hemi.intensity = 0.54;
    this.keyLight.color.setHex(0xbfdbfe); this.keyLight.intensity = 1.12;

    const rugBump = makeNoiseBumpTex(256, 38, 12, 12, 61);
    const carpetTex = makeCarpetTex("#1e293b", "#475569", 7, 7);
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.MeshStandardMaterial({ map: carpetTex, bumpMap: rugBump, bumpScale: 0.032, roughness: 0.94 }));
    carpet.rotation.x = -Math.PI / 2; carpet.receiveShadow = true; this.setGroup.add(carpet);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(12, 4.5, 0.4), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88 }));
    wall.position.set(0, 2.2, -2.5); this.setGroup.add(wall);
    const baseB = new THREE.Mesh(new THREE.BoxGeometry(12, 0.22, 0.08), new THREE.MeshStandardMaterial({ color: 0x334155 }));
    baseB.position.set(0, 0.11, -2.26); this.setGroup.add(baseB);
    const bedEdge = new THREE.Mesh(makeBevelBox(2.0, 0.45, 2.2, 0.04), new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.65 }));
    bedEdge.position.set(-1.65, 0.22, -1.2);
    const sock = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.12, 6, 10), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9 }));
    sock.rotation.set(0, 0.4, Math.PI / 2); sock.position.set(-0.62, 0.045, 0.22);
    const smallBrick = new THREE.Mesh(makeBevelBox(0.14, 0.08, 0.14, 0.01), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2 }));
    smallBrick.position.set(0.58, 0.04, -0.35); smallBrick.rotation.y = 0.42; smallBrick.castShadow = true;
    const brickStud = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.025, 10), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2 }));
    brickStud.position.set(0.58, 0.09, -0.35);
    const doorCrack = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 3.2), new THREE.MeshBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.45 }));
    doorCrack.position.set(1.38, 1.7, -2.28);
    const rugTrim = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.014, 1.4), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, bumpMap: rugBump, bumpScale: 0.02, roughness: 0.95 }));
    rugTrim.position.set(-0.2, 0.005, -0.55); rugTrim.receiveShadow = true;
    const slipper = new THREE.Mesh(makeBevelBox(0.14, 0.06, 0.26, 0.025), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.85 }));
    slipper.position.set(-0.62, 0.03, -0.30); slipper.rotation.y = -0.35; slipper.castShadow = true;
    this.setGroup.add(bedEdge, sock, smallBrick, brickStud, doorCrack, rugTrim, slipper);

    // Classic 3D Bright Red 2x4 LEGO Brick on Dark Carpet directly under lifted foot arc!
    const legoGrp = new THREE.Group();
    const legoMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.18, metalness: 0.12 });
    const block = new THREE.Mesh(makeBevelBox(0.32, 0.11, 0.18, 0.012), legoMat);
    block.position.y = 0.055; block.castShadow = true; block.receiveShadow = true; legoGrp.add(block);
    for (let sx = -0.105; sx <= 0.11; sx += 0.07) {
      for (const sz of [-0.045, 0.045]) {
        const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.032, 12), legoMat);
        stud.position.set(sx, 0.124, sz); stud.castShadow = true; legoGrp.add(stud);
      }
    }
    legoGrp.position.set(0.14, 0.0, 0.16); legoGrp.rotation.y = 0.22; this.setGroup.add(legoGrp);
    const yBrick = new THREE.Mesh(makeBevelBox(0.16, 0.08, 0.10, 0.01), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2 }));
    yBrick.position.set(-0.46, 0.04, 0.36); yBrick.rotation.y = -0.5; yBrick.castShadow = true; this.setGroup.add(yBrick);
    const spotL = new THREE.SpotLight(0xfef9c3, 7.2, 8, 0.55, 0.5);
    spotL.position.set(-0.6, 2.2, 1.2); spotL.target.position.set(0.14, 0.05, 0.18); this.setGroup.add(spotL, spotL.target);
  }

  _buildEyeMacroSet() {
    // Extreme 3D Eyeball Macro with live dilating pupil!
    this.scene.fog = new THREE.FogExp2(0x020617, 0.01);
    this._addSkyDome("#020617", "#0a192f", "#090d16", false, false);
    this.hemi.color.setHex(0xe0f2fe); this.hemi.groundColor.setHex(0x020617); this.hemi.intensity = 0.85;
    this.keyLight.color.setHex(0xffffff); this.keyLight.intensity = 1.9;

    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ color: 0x050b16, roughness: 0.9 }));
    backWall.position.set(0, 2, -2.5); this.setGroup.add(backWall);

    const scleraTex = makeCanvasTex(512, 512, (g, w, h) => {
      g.fillStyle = "#f8fafc"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(239,68,68,0.22)"; g.lineWidth = 3;
      const R = seededRng(19);
      for (let i = 0; i < 14; i++) {
        g.beginPath(); g.moveTo(R() * w, R() * h);
        g.quadraticCurveTo(w * 0.5 + (R() - 0.5) * 160, h * 0.5 + (R() - 0.5) * 160, R() * w, R() * h); g.stroke();
      }
    });
    const irisTex = makeCanvasTex(512, 512, (g, w, h) => {
      const cx = w / 2, cy = h / 2;
      const rg = g.createRadialGradient(cx, cy, 48, cx, cy, 250);
      rg.addColorStop(0, "#15803d"); rg.addColorStop(0.65, "#22c55e"); rg.addColorStop(0.92, "#166534"); rg.addColorStop(1, "#052e16");
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 64; i++) {
        const ang = (i / 64) * Math.PI * 2;
        g.strokeStyle = i % 2 === 0 ? "rgba(187,247,208,0.34)" : "rgba(5,46,22,0.42)";
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(cx + Math.cos(ang) * 70, cy + Math.sin(ang) * 70);
        g.lineTo(cx + Math.cos(ang) * 242, cy + Math.sin(ang) * 242); g.stroke();
      }
    });
    const isInvisEye = /\b(invisible|invisibility|transparent|pass through|light passes)\b/i.test(this._sceneTxt || "");
    const isSolidEye = !isInvisEye && /\b(vision|trap|absorb|light waves|focus light|solid eyeballs?)\b/i.test(this._sceneTxt || "");
    const eyeGrp = new THREE.Group();
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.92, 64, 48), new THREE.MeshStandardMaterial({ map: scleraTex, roughness: 0.18, metalness: 0.05, transparent: isInvisEye, opacity: isInvisEye ? 0.45 : 1.0 }));
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.46, 80), new THREE.MeshStandardMaterial({ map: irisTex, emissiveMap: irisTex, emissive: isInvisEye ? 0x38bdf8 : 0x22c55e, emissiveIntensity: 0.28, roughness: 0.2, transparent: isInvisEye, opacity: isInvisEye ? 0.55 : 1.0 }));
    iris.position.z = 0.925;
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.22, 80), new THREE.MeshBasicMaterial({ color: 0x020617, transparent: isInvisEye, opacity: isInvisEye ? 0.38 : 1.0 }));
    pupil.position.z = 0.933;
    const catchL = new THREE.Mesh(new THREE.CircleGeometry(0.085, 48), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    catchL.position.set(-0.14, 0.16, 0.940);
    eyeGrp.add(sphere, iris, pupil, catchL);
    eyeGrp.scale.setScalar(0.84);
    eyeGrp.position.set(0, 1.24, 0.25);
    this.setGroup.add(eyeGrp);
    this.animObjs.push({ kind: "pupilDilate", obj: pupil });

    const hudDyn = makeDynCanvasTex(512, 136);
    this.animObjs.push({
      kind: "dynCanvas", tex: hudDyn.tex, ctx: hudDyn.ctx, w: 512, h: 136, lastBucket: -1,
      getBucket: (_lt, prog) => Math.floor(clamp(prog * 24, 0, 24)),
      draw: (g, w, h, _lt, prog) => {
        const pct = ease(clamp(prog * 1.35));
        g.fillStyle = "#091426"; g.fillRect(0, 0, w, h);
        if (isInvisEye) {
          const opPct = Math.round(lerp(100, 0, pct));
          const blind = opPct <= 15;
          g.strokeStyle = blind ? "#ef4444" : "#38bdf8"; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
          g.fillStyle = blind ? "#fca5a5" : "#38bdf8"; g.font = "900 32px Impact"; g.textAlign = "center";
          g.fillText(`RETINA OPACITY: ${opPct}%`, w / 2, 46);
          g.fillStyle = "#1e293b"; g.fillRect(28, 72, w - 56, 26);
          g.fillStyle = blind ? "#ef4444" : "#38bdf8"; g.fillRect(32, 76, Math.round((w - 64) * (1 - pct)), 18);
          g.fillStyle = blind ? "#fde047" : "#cbd5e1"; g.font = "900 18px Consolas";
          g.fillText(blind ? "0% LIGHT CAPTURED = BLIND" : "LIGHT PASSING STRAIGHT THROUGH", w / 2, 122);
          return;
        }
        if (isSolidEye) {
          g.strokeStyle = "#4ade80"; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
          g.fillStyle = "#4ade80"; g.font = "900 32px Impact"; g.textAlign = "center";
          g.fillText("SOLID RETINA: 100% ABSORBED", w / 2, 46);
          g.fillStyle = "#1e293b"; g.fillRect(28, 72, w - 56, 26);
          g.fillStyle = "#4ade80"; g.fillRect(32, 76, Math.round((w - 64) * pct), 18);
          g.fillStyle = "#cbd5e1"; g.font = "900 18px Consolas";
          g.fillText("LIGHT STOPPED = NORMAL SIGHT", w / 2, 122);
          return;
        }
        const mult = Math.round(lerp(1, 100, pct));
        const warn = mult >= 80;
        g.strokeStyle = warn ? "#ef4444" : "#4ade80"; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = warn ? "#fca5a5" : "#4ade80"; g.font = "900 32px Impact"; g.textAlign = "center"; g.fillText(`ROD CELLS: ${mult}X LIGHT`, w / 2, 46);
        g.fillStyle = "#1e293b"; g.fillRect(28, 72, w - 56, 26);
        g.fillStyle = warn ? "#ef4444" : (mult > 55 ? "#facc15" : "#4ade80"); g.fillRect(32, 76, Math.round((w - 64) * pct), 18);
        g.fillStyle = warn ? "#fde047" : "#cbd5e1"; g.font = "900 18px Consolas"; g.fillText(warn ? "WARNING: APERTURE OVERLOAD" : "APERTURE OVERLOAD", w / 2, 122);
      },
    });
    const hud = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.41), new THREE.MeshBasicMaterial({ map: hudDyn.tex }));
    hud.position.set(0, 2.18, 0.48); this.setGroup.add(hud);
  }

  _buildSkylineOfficeSet(isZeroG = false, txt = "") {
    // Rich Executive Skyline Office with drifting exterior clouds & textured walnut grain (e9NoHjAXYIY Tile 9!)
    this.scene.fog = new THREE.FogExp2(0xe0f2fe, 0.004);
    this._addSkyDome("#38bdf8", "#93c5fd", "#e0f2fe", false, true);
    this.hemi.color.setHex(0xffffff); this.hemi.groundColor.setHex(0x78350f); this.hemi.intensity = 1.05;
    this.keyLight.color.setHex(0xfffbeb); this.keyLight.intensity = 1.75;

    const woodBump = makeNoiseBumpTex(128, 18, 4, 4, 31);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: makeWoodDeckTex(false, 5, 5), bumpMap: woodBump, bumpScale: 0.01, roughness: 0.42 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.setGroup.add(floor);
    const lWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.5, 10), new THREE.MeshStandardMaterial({ color: 0x451a03, bumpMap: woodBump, bumpScale: 0.01, roughness: 0.55 }));
    lWall.position.set(-2.35, 3.2, -1.2); this.setGroup.add(lWall);
    const rWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6.5, 0.4), new THREE.MeshStandardMaterial({ color: 0x451a03, bumpMap: woodBump, bumpScale: 0.01, roughness: 0.55 }));
    rWall.position.set(-1.6, 3.2, -3.2); this.setGroup.add(rWall);
    for (let fi = 0; fi < 4; fi++) {
      const fr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.48), new THREE.MeshStandardMaterial({ color: 0xca8a04, metalness: 0.65 }));
      fr.position.set(-2.12, 1.35 + fi * 0.72, -1.75);
      const artTex = makeCanvasTex(96, 128, (g, w, h) => {
        g.fillStyle = ["#fef3c7", "#e0f2fe", "#fae8ff", "#dcfce7"][fi]; g.fillRect(0, 0, w, h);
        g.fillStyle = ["#d97706", "#0284c7", "#9333ea", "#15803d"][fi]; g.fillRect(14, 24, w - 28, h - 56);
        g.fillStyle = "#f8fafc"; g.beginPath(); g.arc(w / 2, 46, 14, 0, Math.PI * 2); g.fill();
      });
      const pg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.48, 0.36), new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.75 }));
      pg.position.copy(fr.position); this.setGroup.add(fr, pg);
    }
    const skyTex = makeCanvasTex(512, 512, (g, w, h) => {
      const sg = g.createLinearGradient(0, 0, 0, h);
      sg.addColorStop(0, "#0284c7"); sg.addColorStop(0.55, "#60a5fa"); sg.addColorStop(1, "#e0f2fe");
      g.fillStyle = sg; g.fillRect(0, 0, w, h);
      for (const [bx, bw, bh, col] of [[24, 92, 260, "#94a3b8"], [375, 110, 290, "#64748b"]]) {
        g.fillStyle = col; g.fillRect(bx, h - bh, bw, bh);
        g.fillStyle = "#e0f2fe";
        for (let wy = h - bh + 18; wy < h - 20; wy += 20) for (let wx = bx + 10; wx < bx + bw - 12; wx += 16) g.fillRect(wx, wy, 8, 12);
      }
      const esX = 225;
      g.fillStyle = "#cbd5e1";
      g.fillRect(esX - 58, h - 290, 116, 290); g.fillRect(esX - 42, h - 355, 84, 65); g.fillRect(esX - 24, h - 415, 48, 60);
      g.fillStyle = "#94a3b8"; g.fillRect(esX - 4, h - 485, 8, 70);
      g.fillStyle = "#475569";
      for (let wy = h - 405; wy < h - 18; wy += 16) for (let wx = esX - 18; wx <= esX + 12; wx += 10) g.fillRect(wx, wy, 5, 10);
      for (let wy = h - 280; wy < h - 18; wy += 16) for (let wx = esX - 50; wx <= esX + 42; wx += 14) g.fillRect(wx, wy, 6, 10);
    });
    const wPane = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.2), new THREE.MeshBasicMaterial({ map: skyTex }));
    wPane.position.set(1.15, 2.75, -3.28); this.setGroup.add(wPane);
    // Soft volumetric fluffy cloud sprites drifting outside high-rise window!
    const cloudTex = makeCanvasTex(256, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (const [cx, cy, rx, ry] of [[84, 72, 62, 34], [132, 56, 70, 42], [182, 74, 54, 32], [126, 82, 88, 26]]) {
        const rg = g.createRadialGradient(cx, cy, 4, cx, cy, rx);
        rg.addColorStop(0.0, "rgba(255,255,255,0.88)");
        rg.addColorStop(0.6, "rgba(255,255,255,0.42)");
        rg.addColorStop(1.0, "rgba(255,255,255,0.0)");
        g.fillStyle = rg;
        g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
      }
    });
    for (let ci = 0; ci < 3; ci++) {
      const cloud = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.05), new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0.72, depthWrite: false }));
      cloud.position.set(-0.2 + ci * 1.4, 3.85 - ci * 0.42, -3.12);
      this.setGroup.add(cloud);
      this.animObjs.push({ kind: "cloudDrift", obj: cloud, baseX: -0.6 + ci * 1.3, spd: 0.14 + ci * 0.04 });
    }
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 5.2, 0.14), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    mullion.position.set(-0.12, 2.75, -3.20); this.setGroup.add(mullion);
    const transBar = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.07, 0.14), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    transBar.position.set(1.15, 2.85, -3.20); this.setGroup.add(transBar);

    const chair = new THREE.Mesh(makeBevelBox(0.74, 1.05, 0.14, 0.04), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 }));
    chair.position.set(-0.58, 1.05, -0.35); this.setGroup.add(chair);
    const desk = new THREE.Mesh(makeBevelBox(3.6, 0.78, 0.96, 0.03), new THREE.MeshStandardMaterial({ map: makeWoodDeckTex(false, 4, 2), bumpMap: woodBump, bumpScale: 0.008, roughness: 0.44 }));
    desk.position.set(0, 0.39, 0.52); desk.castShadow = true; desk.receiveShadow = true; this.setGroup.add(desk);
    const laptopBase = new THREE.Mesh(makeBevelBox(0.42, 0.025, 0.30, 0.008), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.78, roughness: 0.28 }));
    laptopBase.position.set(-0.98, 0.79, 0.56); laptopBase.rotation.y = 0.25;
    const laptopLid = new THREE.Mesh(makeBevelBox(0.42, 0.28, 0.02, 0.008), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.28 }));
    laptopLid.position.set(-1.02, 0.92, 0.42); laptopLid.rotation.set(-0.22, 0.25, 0);
    this.setGroup.add(laptopBase, laptopLid);
    const blotter = new THREE.Mesh(makeBevelBox(1.1, 0.02, 0.56, 0.01), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 }));
    blotter.position.set(-0.48, 0.79, 0.52);
    const repSheet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.015, 0.24), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }));
    repSheet.position.set(-0.42, 0.805, 0.52); repSheet.rotation.y = 0.14;
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.060, 0.14, 16), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22 }));
    mug.position.set(0.18, 0.85, 0.54);
    const mugCoffee = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.01, 14), new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.15 }));
    mugCoffee.position.set(0, 0.068, 0); mug.add(mugCoffee);
    const mugEar = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.010, 8, 14, Math.PI), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    mugEar.rotation.z = -Math.PI / 2; mugEar.position.set(0.065, 0, 0); mug.add(mugEar);
    this.animObjs.push({ kind: "mugWobble", obj: mug });
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.03, 14), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8 }));
    lampBase.position.set(1.18, 0.80, 0.50);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.26, 8), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8 }));
    lampStem.position.set(1.18, 0.93, 0.50);
    const lampHood = new THREE.Mesh(makeBevelBox(0.22, 0.09, 0.12, 0.02), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.3 }));
    lampHood.position.set(1.12, 1.06, 0.52);
    const calBlock = new THREE.Mesh(makeBevelBox(0.20, 0.22, 0.12, 0.015), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    calBlock.position.set(-1.10, 0.89, 0.50); this.setGroup.add(blotter, repSheet, mug, lampBase, lampStem, lampHood, calBlock);
    if (/\b(treaty|treaties|charter|cotton|trade|european)\b/i.test(txt)) {
      const parchMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72 });
      const waxMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 });
      for (const [sx, sz, rot] of [[0.48, 0.58, 0.28], [0.64, 0.50, -0.18], [0.56, 0.54, 0.05]]) {
        const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 12), parchMat);
        scroll.rotation.z = Math.PI / 2; scroll.rotation.y = rot; scroll.position.set(sx, 0.82, sz);
        const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 12), waxMat);
        ribbon.rotation.z = Math.PI / 2; ribbon.rotation.y = rot; ribbon.position.set(sx, 0.82, sz);
        this.setGroup.add(scroll, ribbon);
      }
    }
    if (isZeroG) {
      [mug, laptopBase, laptopLid, repSheet, calBlock].forEach((obj, idx) => {
        this.animObjs.push({ kind: "zeroGFloat", obj, baseX: obj.position.x, baseY: obj.position.y, baseZ: obj.position.z, heightGain: 0.72 + (idx % 3) * 0.22, phase: idx * 0.9, gentleRot: true });
      });
    }
  }

  _buildDinerGraySet() {
    // Rich Retro Diner Booth + Checkered Wall Tile + Neon Sign + Pendant Spotlight Cone + Fries/Burger/Soda!
    this.scene.fog = new THREE.FogExp2(0x1e293b, 0.006);
    this._addSkyDome("#1e293b", "#334155", "#0f172a", false, false);
    this.hemi.color.setHex(0xf8fafc); this.hemi.groundColor.setHex(0x1e293b); this.hemi.intensity = 0.74;
    this.keyLight.color.setHex(0xfffbeb); this.keyLight.intensity = 1.15;
    this.spotPool.color.setHex(0xfef08a); this.spotPool.intensity = 20;
    this.spotPool.distance = 12; this.spotPool.angle = 0.65; this.spotPool.penumbra = 0.55;
    this.spotPool.position.set(0, 3.3, 0.35); this.spotPool.target.position.set(0, 0.65, 0.45);

    const tileTex = makeCanvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#f8fafc"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#1e293b"; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
    }, 6, 6);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.35 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.setGroup.add(floor);
    const dWallTex = makeCanvasTex(512, 512, (g, w, h) => {
      g.fillStyle = "#0f766e"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#fef3c7"; g.fillRect(0, h * 0.58, w, h * 0.42);
      g.strokeStyle = "rgba(15,23,42,0.12)"; g.lineWidth = 2;
      for (let ty = Math.floor(h * 0.62); ty < h; ty += 32) { g.beginPath(); g.moveTo(0, ty); g.lineTo(w, ty); g.stroke(); }
      for (let tx = 0; tx < w; tx += 48) { g.beginPath(); g.moveTo(tx, h * 0.58); g.lineTo(tx, h); g.stroke(); }
      g.fillStyle = "#facc15"; g.fillRect(0, h * 0.58, w, 16);
      g.fillStyle = "#dc2626";
      for (let rx = 0; rx < w; rx += 64) { g.fillRect(rx, h * 0.54, 32, 22); }
    });
    const dWall = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 0.4), new THREE.MeshStandardMaterial({ map: dWallTex, roughness: 0.65 }));
    dWall.position.set(0, 3, -2.5); this.setGroup.add(dWall);
    // Framed Retro Menu Board + Brass Sconce Lamps
    const menuTex = makeCanvasTex(320, 180, (g, w, h) => {
      g.fillStyle = "#090d16"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#f43f5e"; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = "#facc15"; g.font = "900 32px Impact"; g.textAlign = "center"; g.fillText("STARLIGHT DINER", w / 2, 52);
      g.fillStyle = "#38bdf8"; g.font = "900 22px Consolas"; g.fillText("BURGERS • FRIES • SHAKES", w / 2, 108);
      g.fillStyle = "#4ade80"; g.fillText("OPEN 24 HOURS", w / 2, 148);
    });
    const menuCab = new THREE.Mesh(makeBevelBox(1.88, 1.06, 0.10, 0.02), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }));
    menuCab.position.set(0, 2.52, -2.26); this.setGroup.add(menuCab);
    const menuScr = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.94), new THREE.MeshBasicMaterial({ map: menuTex }));
    menuScr.position.set(0, 2.52, -2.20); this.setGroup.add(menuScr);
    for (const [px, col] of [[-1.55, "#38bdf8"], [1.55, "#f43f5e"]]) {
      const pFr = new THREE.Mesh(makeBevelBox(0.74, 0.94, 0.06, 0.02), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
      pFr.position.set(px, 2.48, -2.26);
      const pTex = makeCanvasTex(160, 200, (g, w, h) => {
        g.fillStyle = "#0f172a"; g.fillRect(0, 0, w, h);
        g.strokeStyle = col; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
        if (px < 0) {
          g.fillStyle = "#f472b6"; g.fillRect(w / 2 - 24, 52, 48, 72);
          g.fillStyle = "#f8fafc"; g.beginPath(); g.arc(w / 2, 52, 24, Math.PI, 0); g.fill();
          g.fillStyle = "#ef4444"; g.beginPath(); g.arc(w / 2, 28, 7, 0, Math.PI * 2); g.fill();
        } else {
          g.fillStyle = "#f59e0b"; g.beginPath(); g.arc(w / 2, 74, 34, Math.PI, 0); g.fill();
          g.fillStyle = "#78350f"; g.fillRect(w / 2 - 36, 76, 72, 14);
          g.fillStyle = "#facc15"; g.fillRect(w / 2 - 34, 90, 68, 8);
          g.fillStyle = "#d97706"; g.fillRect(w / 2 - 32, 98, 64, 16);
        }
        g.fillStyle = "#f8fafc"; g.font = "900 22px Impact"; g.textAlign = "center"; g.fillText(px < 0 ? "50¢ SHAKES" : "HOT BURGERS", w / 2, 168);
      });
      const pArt = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.82), new THREE.MeshBasicMaterial({ map: pTex }));
      pArt.position.set(px, 2.48, -2.22); this.setGroup.add(pFr, pArt);
    }
    const pendPiv = new THREE.Group(); pendPiv.position.set(0, 4.72, 0.35);
    const pend = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 16), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.65, roughness: 0.25 }));
    pend.position.set(0, -1.40, 0);
    const pCord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.4, 8), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    pCord.position.set(0, -0.70, 0); pendPiv.add(pend, pCord); this.setGroup.add(pendPiv);
    this.animObjs.push({ kind: "swayPend", obj: pendPiv });
    const steamTex = makeCanvasTex(96, 96, (g, w, h) => {
      const rg = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      rg.addColorStop(0.0, "rgba(248, 250, 252, 0.55)");
      rg.addColorStop(1.0, "rgba(248, 250, 252, 0.0)");
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
    });
    for (let si = 0; si < 3; si++) {
      const stm = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.18), new THREE.MeshBasicMaterial({ map: steamTex, transparent: true, depthWrite: false }));
      stm.position.set(-0.06 + si * 0.14, 0.82, 0.48); this.fxGroup.add(stm);
      this.animObjs.push({ kind: "ramenSteam", obj: stm, baseX: -0.06 + si * 0.14, baseY: 0.80, phase: si * 0.3 });
    }

    const boothMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
    const booth = new THREE.Mesh(makeBevelBox(2.2, 0.96, 0.44, 0.06), boothMat);
    booth.position.set(0, 0.48, -0.52);
    const seatCush = new THREE.Mesh(makeBevelBox(2.2, 0.48, 0.56, 0.05), boothMat);
    seatCush.position.set(0, 0.24, -0.18);
    const tbl = new THREE.Mesh(makeBevelBox(2.2, 0.57, 0.94, 0.03), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 }));
    tbl.position.set(0, 0.285, 0.36); tbl.castShadow = true;
    const tblChrome = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.055, 0.96), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.2 }));
    tblChrome.position.set(0, 0.55, 0.36); this.setGroup.add(seatCush, tblChrome);
    const mustard = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.15, 12), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
    mustard.position.set(-0.60, 0.65, 0.40);
    const mTip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.05, 10), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
    mTip.position.set(-0.60, 0.75, 0.40);
    const kTip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.05, 10), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
    kTip.position.set(-0.46, 0.77, 0.38);
    const nap = new THREE.Mesh(makeBevelBox(0.14, 0.16, 0.10, 0.01), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.2 }));
    nap.position.set(0.72, 0.66, 0.40); this.setGroup.add(mustard, mTip, kTip, nap);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.03, 18), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
    plate.position.set(-0.04, 0.59, 0.42);
    const bunB = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 16), new THREE.MeshStandardMaterial({ color: 0xd97706 }));
    bunB.position.set(-0.06, 0.62, 0.42);
    const patty = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.04, 16), new THREE.MeshStandardMaterial({ color: 0x78350f }));
    patty.position.set(-0.06, 0.66, 0.42);
    const cheese = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.22), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
    cheese.position.set(-0.06, 0.685, 0.42);
    const bunT = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf59e0b }));
    bunT.position.set(-0.06, 0.695, 0.42);
    const fryCup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.14, 12), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
    fryCup.position.set(0.24, 0.65, 0.40); this.setGroup.add(fryCup);
    for (let fi = -2; fi <= 2; fi++) {
      const fry = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.12, 0.016), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
      fry.position.set(0.24 + fi * 0.018, 0.73, 0.40 + (fi % 2) * 0.015); fry.rotation.z = fi * 0.12; this.setGroup.add(fry);
    }
    const soda = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.052, 0.22, 14), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.2 }));
    soda.position.set(0.52, 0.69, 0.36);
    const sodaStraw = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 8), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    sodaStraw.position.set(0.53, 0.85, 0.36); sodaStraw.rotation.z = -0.22;
    const ketchup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.040, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
    ketchup.position.set(-0.46, 0.67, 0.38);
    this.setGroup.add(booth, tbl, plate, bunB, patty, cheese, bunT, soda, sodaStraw, ketchup);
  }

  _buildBackyardNightSet() {
    // Rich Suburban Backyard Deck + Warm Patio Glass Door + Striped Grass + Swaying Lights + Rocking Trash Can + Reactive Raccoon Eyes!
    this.scene.fog = new THREE.FogExp2(0x040714, 0.014);
    this._addSkyDome("#02040a", "#081229", "#0f172a", true, false);
    this.hemi.color.setHex(0x64748b); this.hemi.groundColor.setHex(0x020617); this.hemi.intensity = 0.46;
    this.keyLight.color.setHex(0x93c5fd); this.keyLight.intensity = 0.92;

    const bump = makeNoiseBumpTex(128, 22, 4, 4, 91);
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.MeshStandardMaterial({ map: makeGrassTex(true, 8, 8), bumpMap: bump, bumpScale: 0.015, roughness: 0.90 }));
    lawn.rotation.x = -Math.PI / 2; lawn.position.y = -0.14; lawn.receiveShadow = true; this.setGroup.add(lawn);
    const deck = new THREE.Mesh(makeBevelBox(5.2, 0.14, 2.4, 0.02), new THREE.MeshStandardMaterial({ map: makeWoodDeckTex(true, 3, 2), bumpMap: bump, bumpScale: 0.012, roughness: 0.62 }));
    deck.position.set(-0.4, -0.068, 0.15); deck.receiveShadow = true; this.setGroup.add(deck);
    const fMat = new THREE.MeshStandardMaterial({ map: makeWoodDeckTex(true, 1, 2), roughness: 0.82 });
    for (let fx = -3.8; fx <= 3.8; fx += 0.44) {
      const plank = new THREE.Mesh(makeBevelBox(0.40, 2.2, 0.10, 0.01), fMat);
      plank.position.set(fx, 1.1, -2.55); plank.receiveShadow = true; this.setGroup.add(plank);
    }
    const topRail = new THREE.Mesh(makeBevelBox(7.8, 0.12, 0.18, 0.02), fMat);
    topRail.position.set(0, 2.22, -2.54); topRail.receiveShadow = true; this.setGroup.add(topRail);
    const houseEdge = new THREE.Mesh(makeBevelBox(2.2, 3.6, 1.4, 0.02), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }));
    houseEdge.position.set(-2.35, 1.8, -1.35); this.setGroup.add(houseEdge);
    const patioGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.95), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    patioGlow.rotation.y = Math.PI / 2; patioGlow.position.set(-1.24, 1.45, -1.25); this.setGroup.add(patioGlow);
    const R = seededRng(88);
    const shrubColors = [0x064e3b, 0x14532d, 0x065f46];
    for (const [cx, cz] of [[0.75, -1.65], [1.45, -1.45], [-1.35, -1.85]]) {
      for (let li = 0; li < 7; li++) {
        const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + R() * 0.22, 1), new THREE.MeshStandardMaterial({ color: shrubColors[li % 3], bumpMap: bump, bumpScale: 0.02, roughness: 0.90 }));
        s.position.set(cx + (R() - 0.5) * 0.55, 0.25 + R() * 0.55, cz + (R() - 0.5) * 0.35);
        s.castShadow = true; this.setGroup.add(s);
      }
    }
    this._addStreetTree(-2.7, 0.0, -2.0, 1.25);
    this._addStreetTree(2.8, 0.0, -2.1, 1.35);
    const strGrp = new THREE.Group();
    const wirePts = [];
    for (let bx = -1.8; bx <= 1.85; bx += 0.3) wirePts.push(new THREE.Vector3(bx, 3.09 - Math.cos(bx * 0.8) * 0.14, -0.85));
    const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wirePts), 24, 0.012, 6, false), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    strGrp.add(wire);
    for (let bx = -1.6; bx <= 1.6; bx += 0.54) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      bulb.position.set(bx, 3.05 - Math.cos(bx * 0.8) * 0.14, -0.85); strGrp.add(bulb);
    }
    this.setGroup.add(strGrp);
    this.animObjs.push({ kind: "swayPend", obj: strGrp });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.32 });
    const tipCan = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.62, 16), steelMat);
    tipCan.rotation.set(0.05, 0.35, 1.54); tipCan.position.set(0.54, 0.24, -0.78); tipCan.castShadow = true;
    const tipLid = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.045, 16), steelMat);
    tipLid.rotation.set(0.0, 0.25, 0.0); tipLid.position.set(0.12, 0.025, -0.42);
    const lidHandle = new THREE.Mesh(makeBevelBox(0.11, 0.03, 0.03, 0.008), steelMat);
    lidHandle.position.set(0.12, 0.055, -0.42); lidHandle.rotation.y = 0.25;
    const spillCan = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.65 }));
    spillCan.rotation.set(0.0, 0.4, Math.PI / 2); spillCan.position.set(0.20, 0.04, -0.18);
    const spillCrumple = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 1), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }));
    spillCrumple.scale.set(1.15, 0.60, 1.0); spillCrumple.position.set(-0.04, 0.035, -0.22);
    this.setGroup.add(tipCan, tipLid, lidHandle, spillCan, spillCrumple);
    this.animObjs.push({ kind: "canRock", can: tipCan, lid: tipLid });
    const cMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.92 });
    const cheekMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.90 });
    const maskMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.95 });
    const eMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const perchBody = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), cMat);
    perchBody.scale.set(0.92, 1.18, 0.82); perchBody.position.set(-0.45, 2.34, -2.52); this.setGroup.add(perchBody);
    for (let ti = 0; ti < 5; ti++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.036 - ti * 0.003, 0.038 - ti * 0.003, 0.072, 8), ti % 2 === 0 ? cMat : maskMat);
      seg.position.set(-0.62 - ti * 0.048, 2.28 - ti * 0.036, -2.46); seg.rotation.z = 0.85; this.setGroup.add(seg);
    }
    for (const [ex, ey, ez] of [[0.78, 0.88, -0.98], [1.44, 0.72, -0.88], [-0.45, 2.55, -2.44]]) {
      const cHead = new THREE.Group(); cHead.position.set(ex, ey, ez - 0.08);
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), cMat); cHead.add(hd);
      for (const ox of [-0.085, 0.085]) {
        const ck = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), cheekMat);
        ck.position.set(ox, -0.04, 0.09); cHead.add(ck);
      }
      const snout = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), cheekMat);
      snout.scale.set(1.1, 0.82, 1.15); snout.position.set(0, -0.055, 0.145); cHead.add(snout);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), maskMat);
      nose.position.set(0, -0.045, 0.21); cHead.add(nose);
      const mask = new THREE.Mesh(makeBevelBox(0.24, 0.075, 0.055, 0.02), maskMat);
      mask.position.set(0, 0.022, 0.138); cHead.add(mask);
      for (const ox of [-0.10, 0.10]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.13, 4), cMat); ear.position.set(ox, 0.165, 0);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), eMat); eye.position.set(ox * 0.56, 0.022, 0.172);
        cHead.add(ear, eye);
      }
      this.setGroup.add(cHead);
      this.animObjs.push({ kind: "critterTurn", obj: cHead });
      const pt = new THREE.PointLight(0xfef08a, 0.22, 0.85); pt.position.set(ex, ey, ez + 0.22); this.setGroup.add(pt);
    }
  }

  _buildCarDashPOVSet() {
    // Interactive First-Person Car Windshield POV: moving highway stripes, live steering wheel, approaching metallic sedan + expanding LED high beams!
    this.scene.fog = new THREE.FogExp2(0x020617, 0.012);
    this._addSkyDome("#02040a", "#081229", "#0f172a", true, false);
    this.hemi.color.setHex(0x64748b); this.hemi.groundColor.setHex(0x020617); this.hemi.intensity = 0.45;
    this.keyLight.color.setHex(0xfef9c3); this.keyLight.intensity = 1.45;

    const roadBump = makeNoiseBumpTex(256, 36, 10, 14, 44);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(32, 48), new THREE.MeshStandardMaterial({ color: 0x0f172a, bumpMap: roadBump, bumpScale: 0.018, roughness: 0.32 }));
    road.rotation.x = -Math.PI / 2; road.position.z = -10; this.setGroup.add(road);
    const dashes = [];
    for (let rz = 0; rz >= -24; rz -= 2.2) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 1.1), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      dash.position.set(0.35, 0.01, rz); this.setGroup.add(dash); dashes.push(dash);
    }
    this.animObjs.push({ kind: "dashScroll", items: dashes });
    for (const sx of [-2.6, 3.2]) {
      const edgeLine = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 42), new THREE.MeshBasicMaterial({ color: 0xcbd5e1 }));
      edgeLine.position.set(sx, 0.01, -12);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 42), new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7 }));
      rail.position.set(sx + (sx < 0 ? -0.45 : 0.45), 0.36, -12);
      this.setGroup.add(edgeLine, rail);
    }
    for (const [lx, lz] of [[-3.4, -7.2], [3.6, -10.5]]) {
      const sLamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      sLamp.position.set(lx, 2.8, lz); this.setGroup.add(sLamp);
    }
    this._addStreetTree(-3.8, 0.0, -7.5, 1.6, true);
    this._addStreetTree(3.9, 0.0, -9.0, 1.8, true);

    const dash = new THREE.Mesh(makeBevelBox(2.2, 0.44, 0.65, 0.07), new THREE.MeshStandardMaterial({ color: 0x1e293b, bumpMap: roadBump, bumpScale: 0.004, roughness: 0.65 }));
    dash.position.set(0, 0.52, 0.15); this.setGroup.add(dash);
    const gaugeCowl = new THREE.Mesh(makeBevelBox(0.54, 0.26, 0.22, 0.05), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 }));
    gaugeCowl.position.set(-0.35, 0.89, 0.34); this.setGroup.add(gaugeCowl);
    const gaugeTex = makeCanvasTex(256, 112, (g, w, h) => {
      g.fillStyle = "#060b14"; g.fillRect(0, 0, w, h);
      for (const cx of [74, 182]) {
        g.strokeStyle = "#38bdf8"; g.lineWidth = 4; g.beginPath(); g.arc(cx, h / 2, 34, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = "#f97316"; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, h / 2); g.lineTo(cx + 22, h / 2 - 18); g.stroke();
      }
      g.fillStyle = "#e2e8f0"; g.font = "900 13px Consolas"; g.textAlign = "center";
      g.fillText("65 MPH", 74, h - 8); g.fillText("2.4 RPM", 182, h - 8);
    });
    const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.20), new THREE.MeshBasicMaterial({ map: gaugeTex }));
    cluster.position.set(-0.35, 0.89, 0.455); this.setGroup.add(cluster);
    const wheel = new THREE.Group();
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.022, 14, 28), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.32 }));
    const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.04, 16), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
    wheelHub.rotation.x = Math.PI / 2;
    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.044, 14), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85 }));
    emblem.rotation.x = Math.PI / 2;
    const spL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.024, 0.02), new THREE.MeshStandardMaterial({ color: 0x334155 })); spL.position.set(-0.085, -0.01, 0);
    const spR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.024, 0.02), new THREE.MeshStandardMaterial({ color: 0x334155 })); spR.position.set(0.085, -0.01, 0);
    const spB = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.14, 0.02), new THREE.MeshStandardMaterial({ color: 0x334155 })); spB.position.set(0, -0.085, 0);
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.014, 0.016), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    stalk.position.set(-0.11, 0.03, -0.035); stalk.rotation.z = -0.22; wheel.add(stalk);
    const handMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55 });
    for (const side of [-1, 1]) {
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), handMat);
      palm.scale.set(1.1, 0.9, 1.2); palm.position.set(side * 0.145, 0.095, 0.014);
      const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 8), handMat);
      wrist.position.set(side * 0.17, 0.025, 0.04); wrist.rotation.z = side * 0.35; wrist.rotation.x = -0.5;
      wheel.add(palm, wrist);
    }
    wheel.add(wheelRim, wheelHub, emblem, spL, spR, spB);
    wheel.position.set(-0.30, 0.60, 0.58); wheel.rotation.x = 0.25; this.setGroup.add(wheel);
    const mirror = new THREE.Mesh(makeBevelBox(0.32, 0.09, 0.05, 0.015), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    mirror.position.set(0, 1.56, 0.38);
    const mirStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 8), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    mirStem.position.set(0, 1.70, 0.38); this.setGroup.add(mirror, mirStem);
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.14), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    pillarL.position.set(-0.98, 1.25, 0.25); pillarL.rotation.z = -0.25;
    const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.14), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    pillarR.position.set(0.75, 1.25, 0.25); pillarR.rotation.z = 0.25;
    const wiperL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.022, 0.03), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    wiperL.position.set(-0.36, 0.82, 0.28); wiperL.rotation.z = 0.28;
    const wiperR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.022, 0.03), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    wiperR.position.set(0.18, 0.82, 0.28); wiperR.rotation.z = 0.28;
    const navTex = makeCanvasTex(192, 108, (g, w, h) => {
      g.fillStyle = "#082f49"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#38bdf8"; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = "#38bdf8"; g.font = "900 20px Arial Black"; g.textAlign = "center"; g.fillText("NIGHT DRIVE", w / 2, 46);
      g.fillStyle = "#fde047"; g.font = "900 18px Consolas"; g.fillText("101.5 FM", w / 2, 80);
    });
    const nav = new THREE.Mesh(makeBevelBox(0.26, 0.155, 0.04, 0.01), new THREE.MeshStandardMaterial({ map: navTex, emissiveMap: navTex, emissive: 0x38bdf8, emissiveIntensity: 0.72 }));
    nav.position.set(0.11, 0.85, 0.42);
    this.setGroup.add(pillarL, pillarR, wiperL, wiperR, nav);

    // Approaching Glossy Metallic Red Sedan + flaring high beams
    const oncoming = new THREE.Group();
    const redCarMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.16, metalness: 0.62 });
    const sBody = new THREE.Mesh(makeBevelBox(1.48, 0.44, 2.22, 0.10), redCarMat);
    sBody.position.y = 0.46;
    const sHood = new THREE.Mesh(makeBevelBox(1.38, 0.18, 0.88, 0.06), redCarMat);
    sHood.position.set(0, 0.62, 0.68); sHood.rotation.x = 0.14;
    const sRoof = new THREE.Mesh(makeBevelBox(1.24, 0.34, 1.12, 0.08), redCarMat);
    sRoof.position.set(0, 0.86, -0.18);
    const wShield = new THREE.Mesh(makeBevelBox(1.16, 0.30, 0.12, 0.02), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.9 }));
    wShield.position.set(0, 0.82, 0.42); wShield.rotation.x = 0.58;
    const grille = new THREE.Mesh(makeBevelBox(0.66, 0.16, 0.08, 0.02), new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8 }));
    grille.position.set(0, 0.44, 1.13);
    const chromeTrim = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.04, 0.06), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 }));
    chromeTrim.position.set(0, 0.30, 1.13);
    for (const mx of [-0.82, 0.82]) {
      const sm = new THREE.Mesh(makeBevelBox(0.14, 0.09, 0.10, 0.02), redCarMat);
      sm.position.set(mx, 0.72, 0.32); oncoming.add(sm);
    }
    for (const wx of [-0.70, 0.70]) for (const wz of [-0.68, 0.68]) {
      const tw = this._buildWheel3D(0.22, 0.14); tw.rotation.y = Math.PI / 2; tw.position.set(wx, 0.22, wz); oncoming.add(tw);
    }
    oncoming.add(sBody, sHood, sRoof, wShield, grille, chromeTrim);
    const beamFadeTex = makeCanvasTex(64, 256, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, "rgba(254, 250, 224, 0.56)");
      grad.addColorStop(0.55, "rgba(254, 240, 138, 0.18)");
      grad.addColorStop(1.0, "rgba(254, 240, 138, 0.0)");
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
    });
    const haloTex = makeCanvasTex(128, 128, (g, w, h) => {
      const rg = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      rg.addColorStop(0.0, "rgba(255, 255, 255, 0.95)");
      rg.addColorStop(0.32, "rgba(254, 249, 195, 0.62)");
      rg.addColorStop(0.72, "rgba(253, 224, 71, 0.14)");
      rg.addColorStop(1.0, "rgba(253, 224, 71, 0.0)");
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
    });
    const flares = [];
    for (const hx of [-0.52, 0.52]) {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.07, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      hl.rotation.x = Math.PI / 2; hl.position.set(hx, 0.48, 1.14); oncoming.add(hl);
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.76), new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.position.set(hx, 0.48, 1.19); oncoming.add(halo); flares.push(halo);
      const flare = new THREE.Mesh(new THREE.ConeGeometry(0.54, 2.9, 22, 1, true), new THREE.MeshBasicMaterial({ map: beamFadeTex, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      flare.rotation.x = -Math.PI / 2; flare.position.set(hx, 0.48, 2.60); oncoming.add(flare); flares.push(flare);
    }
    oncoming.position.set(0.18, 0.02, -8.5); oncoming.rotation.y = 0.18;
    this.setGroup.add(oncoming);
    this.animObjs.push({ kind: "carApproach", car: oncoming, wheel, flares });
  }

  _buildMailboxCrashSet() {
    // Cohesive Moonlit Suburban Night Lawn + Glowing Warm Porch Light + Brick-Skirt House + Slapstick Mailbox Crash!
    this.scene.fog = new THREE.FogExp2(0x040714, 0.014);
    this._addSkyDome("#02040a", "#091124", "#1e293b", true, false);
    this.hemi.color.setHex(0x64748b); this.hemi.groundColor.setHex(0x020617); this.hemi.intensity = 0.44;
    this.keyLight.color.setHex(0x93c5fd); this.keyLight.intensity = 0.86;
    this.spotPool.color.setHex(0xfef3c7); this.spotPool.intensity = 16;
    this.spotPool.distance = 14; this.spotPool.angle = 0.65; this.spotPool.penumbra = 0.55;
    this.spotPool.position.set(-1.4, 3.6, 2.2); this.spotPool.target.position.set(0.2, 0.4, 0.1);

    const bump = makeNoiseBumpTex(128, 24, 6, 6, 62);
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ map: makeGrassTex(true, 7, 7), bumpMap: bump, bumpScale: 0.015, roughness: 0.90 }));
    grass.rotation.x = -Math.PI / 2; grass.position.y = -0.08; grass.receiveShadow = true; this.setGroup.add(grass);
    const sw = new THREE.Mesh(new THREE.BoxGeometry(16, 0.08, 1.8), new THREE.MeshStandardMaterial({ map: makeConcreteSlabTex(6, 1), bumpMap: bump, bumpScale: 0.012, roughness: 0.78 }));
    sw.position.set(0, -0.038, 0.1); sw.receiveShadow = true; this.setGroup.add(sw);
    this._addStreetTree(-2.4, -0.08, -2.2, 1.3, true);
    this._addStreetTree(2.6, -0.08, -2.4, 1.4, true);
    const sideTex = makeCanvasTex(256, 256, (g, w, h) => {
      g.fillStyle = "#64748b"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(15,23,42,0.28)"; g.lineWidth = 2;
      for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    }, 3, 2);
    const house = new THREE.Mesh(makeBevelBox(5.6, 3.8, 2.4, 0.03), new THREE.MeshStandardMaterial({ map: sideTex, bumpMap: bump, bumpScale: 0.008, roughness: 0.72 }));
    house.position.set(-1.3, 1.9, -4.2); this.setGroup.add(house);
    const brickSkirt = new THREE.Mesh(new THREE.BoxGeometry(5.64, 0.45, 2.44), new THREE.MeshStandardMaterial({ map: makeBrickTex("#7c2d12", "#475569", 5, 1), roughness: 0.85 }));
    brickSkirt.position.set(-1.3, 0.22, -4.2); this.setGroup.add(brickSkirt);
    const hRoof = new THREE.Mesh(new THREE.ConeGeometry(4.3, 1.7, 4), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 }));
    hRoof.rotation.y = Math.PI / 4; hRoof.position.set(-1.3, 4.65, -4.2); this.setGroup.add(hRoof);
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(5.85, 0.16, 2.65), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }));
    roofTrim.position.set(-1.3, 3.84, -4.2); this.setGroup.add(roofTrim);
    const garTex = makeCanvasTex(256, 220, (g, w, h) => {
      g.fillStyle = "#cbd5e1"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#64748b"; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
      for (let ry = 42; ry < h; ry += 44) { g.beginPath(); g.moveTo(0, ry); g.lineTo(w, ry); g.stroke(); }
      g.fillStyle = "#1e293b";
      for (let rx = 18; rx <= w - 58; rx += 58) g.fillRect(rx, 14, 40, 20);
    });
    const garDoor = new THREE.Mesh(makeBevelBox(2.4, 1.92, 0.12, 0.02), new THREE.MeshStandardMaterial({ map: garTex, roughness: 0.55 }));
    garDoor.position.set(-0.4, 0.96, -2.98); this.setGroup.add(garDoor);
    const wFraming = new THREE.Mesh(makeBevelBox(1.52, 1.06, 0.08, 0.02), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    wFraming.position.set(-2.35, 2.15, -2.98); this.setGroup.add(wFraming);
    const hWin = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.88), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    hWin.position.set(-2.35, 2.15, -2.93); this.setGroup.add(hWin);
    const wCrossH = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.05, 0.04), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    wCrossH.position.set(-2.35, 2.15, -2.91);
    const wCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.88, 0.04), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    wCrossV.position.set(-2.35, 2.15, -2.91);
    const porchLamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    porchLamp.position.set(1.02, 1.85, -2.92);
    const porchGlow = new THREE.PointLight(0xfef08a, 1.35, 4.5);
    porchGlow.position.set(1.02, 1.85, -2.6);
    this.setGroup.add(wCrossH, wCrossV, porchLamp, porchGlow);

    const mbGrp = new THREE.Group(); mbGrp.position.set(0.45, 0.0, 0.14);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.18, 0.14), new THREE.MeshStandardMaterial({ color: 0x78350f, bumpMap: bump, bumpScale: 0.015, roughness: 0.72 }));
    post.position.set(0, 0.59, 0); post.castShadow = true;
    const box = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.48, 18, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.35 }));
    box.rotation.z = -Math.PI / 2; box.position.set(0.10, 1.18, 0);
    const mDoor = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.28), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 }));
    mDoor.position.set(-0.14, 1.24, 0);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.08), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
    flag.position.set(0.10, 1.28, 0.17);
    mbGrp.add(post, box, mDoor, flag);
    this.setGroup.add(mbGrp);
    const envMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const env1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.015, 0.16), envMat);
    const env2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.015, 0.16), envMat);
    env1.position.set(0.32, 1.22, 0.14); env2.position.set(0.32, 1.22, 0.14);
    this.setGroup.add(env1, env2);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
    const stars = [];
    for (const [sx, sy] of [[-0.45, 1.95], [0.15, 2.15], [0.55, 1.85]]) {
      const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), starMat);
      st.position.set(sx, sy, 0.35); st.scale.set(0.001, 0.001, 0.001); this.setGroup.add(st); stars.push(st);
    }
    const puffTex = makeCanvasTex(128, 128, (g, w, h) => {
      const rg = g.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2);
      rg.addColorStop(0.0, "rgba(241, 245, 249, 0.68)");
      rg.addColorStop(0.55, "rgba(203, 213, 225, 0.25)");
      rg.addColorStop(1.0, "rgba(203, 213, 225, 0.0)");
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
    });
    const puff = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshBasicMaterial({ map: puffTex, transparent: true, opacity: 0.0, depthWrite: false }));
    puff.position.set(0.38, 0.65, 0.28); this.fxGroup.add(puff);
    this.animObjs.push({ kind: "mailboxBonk", obj: mbGrp, door: mDoor, flag, envs: [env1, env2], stars, puff });
  }

  _buildBrightOfficeSet(opts = {}) {
    const isNV = opts.isNightVision !== false;
    this.scene.fog = new THREE.FogExp2(0xe2e8f0, 0.004);
    this._addSkyDome("#e0f2fe", "#f1f5f9", "#cbd5e1", false, false);
    this.hemi.color.setHex(0xffffff); this.hemi.groundColor.setHex(0x94a3b8); this.hemi.intensity = 1.15;
    this.keyLight.color.setHex(0xffffff); this.keyLight.intensity = 1.85;

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.setGroup.add(floor);
    const offWallTex = makeCanvasTex(512, 512, (g, w, h) => {
      g.fillStyle = "#e2e8f0"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#cbd5e1"; g.fillRect(0, h * 0.68, w, h * 0.32);
      g.fillStyle = "#0284c7"; g.fillRect(0, h * 0.68, w, 12);
    });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 0.4), new THREE.MeshStandardMaterial({ map: offWallTex, roughness: 0.78 }));
    wall.position.set(0, 3.4, -3.1); wall.receiveShadow = true; this.setGroup.add(wall);
    // Ceiling housing + glowing fluorescent tubes
    const ceilBar = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.16, 0.55), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 }));
    ceilBar.position.set(0, 3.92, -1.2); this.setGroup.add(ceilBar);
    for (const lx of [-1.5, 0, 1.5]) {
      const tube = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.09, 0.38), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      tube.position.set(lx, 3.82, -1.2); this.setGroup.add(tube);
    }
    // Framed daytime office window on right
    const wFrame = new THREE.Mesh(makeBevelBox(1.5, 2.0, 0.14, 0.02), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45 }));
    wFrame.position.set(1.68, 2.35, -2.86); this.setGroup.add(wFrame);
    const skyTex = makeCanvasTex(192, 256, (g, w, h) => {
      const sg = g.createLinearGradient(0, 0, 0, h);
      sg.addColorStop(0, "#38bdf8"); sg.addColorStop(1, "#e0f2fe");
      g.fillStyle = sg; g.fillRect(0, 0, w, h);
      for (const [bx, by, bw, bh] of [[16, 130, 44, 126], [78, 96, 56, 160], [142, 148, 38, 108]]) {
        g.fillStyle = "#64748b"; g.fillRect(bx, by, bw, bh);
        g.fillStyle = "#e0f2fe";
        for (let wy = by + 12; wy < 246; wy += 16) for (let wx = bx + 6; wx < bx + bw - 8; wx += 12) g.fillRect(wx, wy, 6, 9);
      }
    });
    const wGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.30, 1.80), new THREE.MeshBasicMaterial({ map: skyTex }));
    wGlass.position.set(1.68, 2.35, -2.78); this.setGroup.add(wGlass);

    // Framed Day Shift Monitor on Center Wall + Desk Props (keyboard, mug, monitors!)
    const mCab = new THREE.Mesh(makeBevelBox(1.68, 1.06, 0.14, 0.03), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 }));
    mCab.position.set(-0.22, 2.52, -2.88); this.setGroup.add(mCab);
    const monTex = makeCanvasTex(320, 200, (g, w, h) => {
      g.fillStyle = "#091426"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#38bdf8"; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = "#38bdf8"; g.font = "900 38px Impact"; g.textAlign = "center"; g.fillText(isNV ? "DAY SHIFT: 9 AM" : "STUDIO HQ", w / 2, 78);
      g.fillStyle = "#fef08a"; g.font = "900 26px Consolas"; g.fillText(isNV ? "LIGHTS: 100% BRIGHT" : "LIVE STATUS: ACTIVE", w / 2, 136);
    });
    const mon = new THREE.Mesh(new THREE.PlaneGeometry(1.54, 0.94), new THREE.MeshBasicMaterial({ map: monTex }));
    mon.position.set(-0.22, 2.52, -2.80); this.setGroup.add(mon);

    const desk = new THREE.Mesh(makeBevelBox(3.6, 0.58, 0.88, 0.03), new THREE.MeshStandardMaterial({ map: makeWoodDeckTex(false, 4, 2), roughness: 0.46 }));
    desk.position.set(0, 0.29, 0.52); desk.castShadow = true; desk.receiveShadow = true; this.setGroup.add(desk);
    const execChair = new THREE.Mesh(makeBevelBox(0.76, 1.02, 0.14, 0.04), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42 }));
    execChair.position.set(0, 0.96, -0.35); this.setGroup.add(execChair);
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.14, 14), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.2 }));
    mug.position.set(-0.08, 0.65, 0.52); mug.castShadow = true;
    const mugEar = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.010, 8, 14, Math.PI), new THREE.MeshStandardMaterial({ color: 0x0284c7 }));
    mugEar.rotation.z = -Math.PI / 2; mugEar.position.set(0.066, 0, 0); mug.add(mugEar);
    const kb = new THREE.Mesh(makeBevelBox(0.65, 0.04, 0.24, 0.01), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
    kb.position.set(0.45, 0.60, 0.56);
    const pStack = new THREE.Mesh(makeBevelBox(0.32, 0.06, 0.24, 0.008), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 }));
    pStack.position.set(-0.62, 0.61, 0.56); pStack.rotation.y = 0.18;
    const pcBack = new THREE.Mesh(makeBevelBox(0.62, 0.42, 0.05, 0.015), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 }));
    pcBack.position.set(-1.10, 0.86, 0.44); pcBack.rotation.y = 0.35;
    const pcStand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.12, 10), new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7 }));
    pcStand.position.set(-1.10, 0.64, 0.44);
    const plaqueTex = makeCanvasTex(160, 48, (g, w, h) => {
      g.fillStyle = "#ca8a04"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#fef08a"; g.fillRect(4, 4, w - 8, h - 8);
      g.fillStyle = "#090d16"; g.font = "900 20px Impact"; g.textAlign = "center"; g.fillText(isNV ? "NO SUNGLASSES" : "DESK 04", w / 2, 31);
    });
    const deskPlate = new THREE.Mesh(makeBevelBox(0.36, 0.10, 0.06, 0.01), new THREE.MeshStandardMaterial({ map: plaqueTex, metalness: 0.45, roughness: 0.35 }));
    deskPlate.position.set(0.45, 0.63, 0.26);
    const penCup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.11, 12), new THREE.MeshStandardMaterial({ color: 0x334155 }));
    penCup.position.set(-0.34, 0.64, 0.48);
    const penBlue = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), new THREE.MeshStandardMaterial({ color: 0x38bdf8 }));
    penBlue.position.set(-0.33, 0.71, 0.48); penBlue.rotation.z = -0.22;
    this._addSunbeams(1.75, 2.35, -1.25, 0xfffbeb, 2, -0.32, 0.028);
    this.setGroup.add(mug, kb, pStack, pcBack, pcStand, deskPlate, penCup, penBlue);
  }

  _rebuildScene(sceneData) {
    this._clearGroup(this.setGroup); this._clearGroup(this.actorGroup); this._clearGroup(this.fxGroup);
    this.charRigs = []; this.billParticles = []; this.animObjs = [];
    this.spotPool.color.setHex(0xfffbeb); this.spotPool.intensity = 14;
    this.spotPool.distance = 18; this.spotPool.angle = Math.PI * 0.30; this.spotPool.penumbra = 0.55;
    this.spotPool.position.set(0, 5.6, 1.6); this.spotPool.target.position.set(0, 0, 0);

    const bg = (sceneData.background || "city_night").toLowerCase();
    const txt = ((sceneData.text || "") + " " + (sceneData.narration || "") + " " + (sceneData.title || "") + " " + (sceneData.props || []).join(" ")).toLowerCase();
    this._sceneTxt = txt;

    let setKind = /\b(atm|bank|cash|card|glitch|vault|steal|money|million|duffel|coupe|alarm)\b/.test(txt) ? "city_atm" : (/\b(alley|midnight|flashlight|shadow)\b/.test(txt) ? "dark_alley" : "day_street");
    if (bg === "mirror_room") setKind = "mirror_room";
    else if (bg === "eye_optics") setKind = "eye_optics";
    else if (bg === "bakery_shop") setKind = "bakery_shop";
    else if (bg === "blind_street") setKind = "blind_street";
    else if (bg === "rain_thermal") setKind = "rain_thermal";
    else if (bg === "modern_lounge") setKind = "modern_lounge";
    else if (bg === "wave_physics") setKind = "wave_physics";
    else if (bg === "history_map") setKind = "history_map";
    else if (bg === "heritage_monument") setKind = "heritage_monument";
    else if (/^usa_(shatter|colonies|monarchy|ww2|nuke|soviet|space|tech|culture|dollar|globe|domino1776)$/.test(bg)) setKind = bg;
    else if (/^india_(map_vanish|zero_math|taj_vanish|spice_ships|isro_moon|tech_health|himalaya|globe_impact)$/.test(bg)) setKind = bg;
    else if (bg === "dark_bedroom") setKind = "dark_bedroom";
    else if (bg === "kitchen_hall") setKind = "kitchen_hall";
    else if (bg === "lego_floor") setKind = "lego_floor";
    else if (bg === "eye_macro" || bg === "eye_lab") setKind = "eye_macro";
    else if (bg === "skyline_office") setKind = "skyline_office";
    else if (bg === "diner_gray") setKind = "diner_gray";
    else if (bg === "backyard_night") setKind = "backyard_night";
    else if (bg === "car_dash_pov") setKind = "car_dash_pov";
    else if (bg === "mailbox_crash") setKind = "mailbox_crash";
    else if (bg === "dark_alley") setKind = "dark_alley";
    else if (bg === "bright_office") setKind = "bright_office";
    else if (bg === "atm_insert") setKind = "atm_insert";
    else if (bg === "server_room") setKind = "server_room";
    else if (bg === "monitor_click") setKind = "monitor_click";
    else if (bg === "police" || bg === "arrest") setKind = "police";
    else if (bg === "jail_corridor") setKind = "jail_corridor";
    else if (bg === "jail") setKind = "jail";
    else if (bg === "tv") setKind = "tv_studio";
    else if (bg === "stage" || bg === "airport" || bg === "airplane") setKind = "party_jet";
    else if (bg === "house") setKind = /\b(cash|stash|money|600|bill|million|atm|bartender|glitch|bank|steal|stole|four months)\b/.test(txt) ? "apartment" : "modern_lounge";
    else if (bg === "office") setKind = /\b(atm|vault|glitch|loophole|security|guard|freeze|froze|confess|server)\b/.test(txt) ? "vault" : "skyline_office";
    else if (bg === "vault") setKind = "vault";
    else if (bg === "street") setKind = "day_street";
    else if (bg === "space") setKind = "space_cosmos";
    else if (bg === "lab") setKind = "science_lab";
    else if (bg === "ocean") setKind = "scenic_ocean";
    else if (bg === "mountain") setKind = "scenic_mountain";
    else if (bg !== "city_night") {
      if (/\bcorridor\b|\bcell 23\b|\bc-4\b/.test(txt)) setKind = "jail_corridor";
      else if (/\bjail\b|\bprison\b|\bbars\b|\bcell/.test(txt)) setKind = "jail";
      else if (/\bserver\b|\brack\b|\breset\b/.test(txt)) setKind = "server_room";
      else if (/\btv\b|\bnews\b|\bconfess|\bbrag/.test(txt)) setKind = "tv_studio";
      else if (/\bjet\b|\bchampagne|\bparty|\bfifty grand/.test(txt)) setKind = "party_jet";
      else if (/\bapartment\b|\bmilk|\bcheat|\bmonths\b/.test(txt)) setKind = "apartment";
      else if (/\bvault\b|\boffline|\balert|\bbalance/.test(txt)) setKind = "vault";
    }

    this._sameSetCut = (this._lastSetKind === setKind);
    this._lastSetKind = setKind;
    const physicsHelpers = { THREE, makeCanvasTex, makeDynCanvasTex, makeBevelBox, makeNoiseBumpTex };
    const hasZeroG = /\b(zero[- ]g|weightless|gravity.*(stop|off|disappear|revers|zero|lost)|float\w* up|lift off|levitat)/i.test(txt);
    if (setKind === "mirror_room") buildMirrorVanishSet(this, physicsHelpers, { alreadyGone: /\b(disappear|gone|empty)\b/.test(txt) && !/\bon command\b/.test(txt) });
    else if (setKind === "eye_optics") buildEyeOpticsPhysicsSet(this, physicsHelpers, { isTransparent: /\b(transparent|invisib|pass\w* straight|0%|blind|nothing)\b/.test(txt) });
    else if (setKind === "bakery_shop") buildBakeryShopSet(this, physicsHelpers);
    else if (setKind === "blind_street") buildBlindCollisionSet(this, physicsHelpers);
    else if (setKind === "rain_thermal") buildRainThermalSet(this, physicsHelpers);
    else if (setKind === "modern_lounge") buildModernLoungeSet(this, physicsHelpers, { txt });
    else if (setKind === "wave_physics") buildWavePhysicsSet(this, physicsHelpers, { isSignal: /\b(wi-?fi|wifi|radio|router|bluetooth|signal|electromagnetic)\b/i.test(txt) });
    else if (setKind === "dark_bedroom") this._buildDarkBedroomSet({ isSunrise: /\b(sunrise|window|morning|sunbeam|sunbeams|blinding|flashbang|7 a\.m|seven a\.m)\b/.test(txt), isGrayscale: /\b(gray|color|rod vision|monochrome)\b/.test(txt), isSwitch: /\b(switch|flick|flipping)\b/.test(txt), hasSnackTable: /\b(snack|snacks|donut|toe|3 a\.m|3 am|midnight)\b/.test(txt), isHorror: /\b(creepiest|midnight rolls)\b/.test(txt), hasFlashlight: /\b(flashlight|five-dollar)\b/.test(txt) });
    else if (setKind === "kitchen_hall") this._buildKitchenHallSet();
    else if (setKind === "lego_floor") this._buildLegoFloorSet();
    else if (setKind === "eye_macro") this._buildEyeMacroSet();
    else if (setKind === "skyline_office") this._buildSkylineOfficeSet(hasZeroG, txt);
    else if (setKind === "diner_gray") this._buildDinerGraySet();
    else if (setKind === "backyard_night") this._buildBackyardNightSet();
    else if (setKind === "car_dash_pov") this._buildCarDashPOVSet();
    else if (setKind === "mailbox_crash") this._buildMailboxCrashSet();
    else if (setKind === "dark_alley") this._buildDarkAlleySet({ isCarLights: /\b(car|high beams|high beam|headlight|headlights|driving|road)\b/.test(txt), isBackyard: /\b(backyard|bush|bushes|closet|raccoon|cat|cats|eyes)\b/.test(txt), hasFriendSpot: (sceneData.characters || []).length > 1 });
    else if (setKind === "bright_office") this._buildBrightOfficeSet({ isNightVision: /\b(night|shift|9 am|sunglass|glare|blind|fluorescent|lights: 100)\b/.test(txt) });
    else if (setKind === "city_atm") this._buildCityATMSet({ isCoupe: /coupe|zipper|backed|stuffed/.test(txt), isAlarm: /alarm|why/.test(txt), isTap: /tap|poured|concrete/.test(txt) });
    else if (setKind === "atm_insert") this._buildATMInsertSet();
    else if (setKind === "server_room") this._buildServerRoomSet();
    else if (setKind === "monitor_click") this._buildMonitorClickSet();
    else if (setKind === "police") this._buildPoliceCruiserSet();
    else if (setKind === "jail_corridor") this._buildJailSet(true);
    else if (setKind === "vault") this._buildVaultControlRoom(/broadcast|spot|froze|confess|donut|break/.test(txt));
    else if (setKind === "apartment") this._buildApartmentStashSet({ isCalendar: /four months|loop|repeated/.test(txt), isStash: /\b(cash|stash|money|600|bill|million|atm|bartender|glitch|bank|steal|stole)\b/.test(txt) });
    else if (setKind === "party_jet") this._buildPrivateJetCabinSet(/\b(champagne|toast|million|vip|party|rich|fifty grand|tip|cash|bartender)\b/.test(txt));
    else if (setKind === "tv_studio") this._buildTVStudioSet({ isATM: /\b(atm|glitch|bank|1\.6|cash|million|bartender|loophole|steal)\b/i.test(txt), isHistory: /\b(histor\w*|mughal\w*|1526|babur|empire|urdu|persian|sanskrit|kingdom|colonial|rajput|maratha|rome)\b/i.test(txt), txt });
    else if (setKind === "day_street") this._buildDayStreetSet(hasZeroG, txt);
    else if (setKind === "space_cosmos") buildSpaceCosmosSet(this, physicsHelpers, { txt });
    else if (setKind === "science_lab") buildScienceLabSet(this, physicsHelpers, { txt, isZeroG: hasZeroG });
    else if (setKind === "history_map") buildHistoryMapSet(this, physicsHelpers, { txt });
    else if (setKind === "heritage_monument") buildHeritageMonumentSet(this, physicsHelpers, { txt });
    else if (setKind === "usa_shatter") buildUsaShatterSet(this, physicsHelpers);
    else if (setKind === "usa_colonies") buildUsaColoniesSet(this, physicsHelpers);
    else if (setKind === "usa_monarchy") buildUsaMonarchySet(this, physicsHelpers);
    else if (setKind === "usa_ww2") buildUsaWw2Set(this, physicsHelpers);
    else if (setKind === "usa_nuke") buildUsaNukeSet(this, physicsHelpers);
    else if (setKind === "usa_soviet") buildUsaSovietSet(this, physicsHelpers);
    else if (setKind === "usa_space") buildUsaSpaceRaceSet(this, physicsHelpers);
    else if (setKind === "usa_tech") buildUsaTechSet(this, physicsHelpers);
    else if (setKind === "usa_culture") buildUsaCultureSet(this, physicsHelpers);
    else if (setKind === "usa_dollar") buildUsaDollarSet(this, physicsHelpers);
    else if (setKind === "usa_globe") buildUsaGlobeSet(this, physicsHelpers);
    else if (setKind === "usa_domino1776") buildUsaDomino1776Set(this, physicsHelpers);
    else if (setKind === "india_map_vanish") buildIndiaMapVanishSet(this, physicsHelpers);
    else if (setKind === "india_zero_math") buildIndiaZeroMathSet(this, physicsHelpers);
    else if (setKind === "india_taj_vanish") buildIndiaTajVanishSet(this, physicsHelpers);
    else if (setKind === "india_spice_ships") buildIndiaSpiceShipsSet(this, physicsHelpers);
    else if (setKind === "india_isro_moon") buildIndiaIsroMoonSet(this, physicsHelpers);
    else if (setKind === "india_tech_health") buildIndiaTechHealthSet(this, physicsHelpers);
    else if (setKind === "india_himalaya") buildIndiaHimalayaSet(this, physicsHelpers);
    else if (setKind === "india_globe_impact") buildIndiaGlobeImpactSet(this, physicsHelpers);
    else if (setKind === "scenic_ocean") this._buildScenicOutdoorSet(true, txt);
    else if (setKind === "scenic_mountain") this._buildScenicOutdoorSet(false, txt);
    else this._buildJailSet(false);
    // Clean Blender architectural PBR surfaces without toy edges (characters keep comic outlines!)

    const chars = (setKind === "eye_macro" || setKind === "eye_optics") ? [] : (sceneData.characters !== undefined ? sceneData.characters : [{ id: "bartender", shirt: "#3b82f6", x: 0.5, emotion: "neutral" }]);
    chars.forEach((ch, idx) => this._buildCharacter3D(ch, idx === 0, sceneData.action, sceneData.props));

    if (hasZeroG && setKind !== "skyline_office" && setKind !== "day_street") {
      const zeroCols = [0x38bdf8, 0xfbbf24, 0xf43f5e, 0x34d399, 0xa855f7, 0xf8fafc];
      for (let zi = 0; zi < 6; zi++) {
        const gObj = new THREE.Mesh(
          zi % 2 === 0 ? makeBevelBox(0.16, 0.16, 0.16, 0.025) : new THREE.CylinderGeometry(0.08, 0.08, 0.18, 12),
          new THREE.MeshStandardMaterial({ color: zeroCols[zi], roughness: 0.35 })
        );
        const bx = (zi - 2.5) * 0.42;
        const bz = -0.55 - (zi % 3) * 0.35;
        gObj.position.set(bx, 0.35, bz);
        this.setGroup.add(gObj);
        this.animObjs.push({ kind: "zeroGFloat", obj: gObj, baseX: bx, baseY: 0.35, baseZ: bz, heightGain: 1.25, phase: zi * 0.7 });
      }
    }

    const propsStr = (sceneData.props || []).join(" ").toLowerCase();
    if (/cash|bill|money/.test(propsStr)) {
      const billTex = makeCanvasTex(140, 70, (g, w, h) => {
        // Authentic pale sage-cream currency notes matching @ricksclips3000 cash textures
        g.fillStyle = "#4d7c5b"; g.fillRect(0, 0, w, h);
        g.fillStyle = "#ecfdf5"; g.fillRect(6, 6, w - 12, h - 12);
        g.strokeStyle = "#166534"; g.lineWidth = 2; g.strokeRect(8, 8, w - 16, h - 16);
        g.fillStyle = "#3f624d"; g.beginPath(); g.ellipse(w * 0.5, h * 0.5, 16, 20, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#14532d"; g.font = "900 18px Impact"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText("$100", 12, h / 2 + 1);
      });
      const billGeo = new THREE.PlaneGeometry(0.4, 0.2);
      const billMat = new THREE.MeshStandardMaterial({ map: billTex, side: THREE.DoubleSide, roughness: 0.45 });
      const R = seededRng(55);
      for (let i = 0; i < 20; i++) {
        const m = new THREE.Mesh(billGeo, billMat);
        const sideSign = i % 2 === 0 ? 1 : -1;
        const sp = [setKind === "city_atm" ? 1.48 + (R() - 0.5) * 0.45 : sideSign * (0.8 + R() * 1.35), 1.1 + R() * 2.5, -0.5 - R() * 1.6];
        m.position.set(...sp); m.rotation.set(R() * 6, R() * 6, R() * 6);
        m.userData = { seed: R() * 10, sx: sp[0], sy: sp[1], spRot: 1.8 + R() * 3.0, fromATM: setKind === "city_atm" };
        this.fxGroup.add(m); this.billParticles.push(m);
      }
    }
  }

  render(sceneData, localT, progress) {
    const key = JSON.stringify([
      sceneData.start, sceneData.background, sceneData.text, sceneData.narration,
      sceneData.props, sceneData.camera, sceneData.action,
      (sceneData.characters || []).map((c) => c.id + c.shirt + c.emotion + c.x + c.z + c.y + c.pose + c.shades + c.headphones + c.wardrobe + c.hand_prop + c.invisible),
    ]);
    if (this._activeSceneKey !== key) { this._activeSceneKey = key; this._rebuildScene(sceneData); }

    const dur = Math.max(0.2, (sceneData.end - sceneData.start) || sceneData.duration || 3.0);
    const camMode = (sceneData.camera || "push").toLowerCase();

    for (const a of this.animObjs) {
      if (a.kind === "pulseLight") a.obj.intensity = a.base * (0.5 + 0.5 * Math.sin(localT * 10));
      else if (a.kind === "sirenRed") { const on = Math.sin(localT * 16) > 0; a.obj.intensity = on ? a.base : 0.2; if (a.halo) a.halo.material.opacity = on ? 0.18 : 0.02; if (a.lens) a.lens.emissiveIntensity = on ? 2.4 : 0.15; }
      else if (a.kind === "sirenBlue") { const on = Math.sin(localT * 16) < 0; a.obj.intensity = on ? a.base : 0.2; if (a.halo) a.halo.material.opacity = on ? 0.18 : 0.02; if (a.lens) a.lens.emissiveIntensity = on ? 2.4 : 0.15; }
      else if (a.kind === "dynCanvas") {
        const b = a.getBucket ? a.getBucket(localT, progress) : 0;
        if (b !== a.lastBucket) {
          a.lastBucket = b;
          a.draw(a.ctx, a.w, a.h, localT, progress);
          a.tex.needsUpdate = true;
        }
      } else if (a.kind === "cursorClick") {
        const gp = ease(Math.min(1, progress / 0.44));
        const press = (progress >= 0.41 && progress <= 0.52) ? -0.04 : 0;
        a.obj.position.set(lerp(0.76, 0.46, gp), lerp(1.06, 1.24, gp), -0.17 + press);
        if (a.mouse) a.mouse.position.y = 0.55 + (press ? -0.018 : 0);
        if (a.hand) a.hand.position.y = (press ? -0.022 : 0);
      } else if (a.kind === "snoozeZ") {
        const cyc = (localT * 0.45 + a.phase) % 1.0;
        a.obj.position.set(a.baseX + Math.sin(cyc * 6) * 0.06, a.baseY + cyc * 0.72, 0.20);
        a.obj.material.opacity = cyc < 0.8 ? 0.92 : (1 - cyc) * 4.5;
      } else if (a.kind === "ramenSteam") {
        const cyc = (localT * 0.55 + a.phase) % 1.0;
        a.obj.position.set(a.baseX + Math.sin(cyc * 5 + a.phase * 6) * 0.05, a.baseY + cyc * 0.42, -0.55);
        a.obj.material.opacity = Math.sin(cyc * Math.PI) * 0.55;
      } else if (a.kind === "pupilDilate") {
        const sc = lerp(0.55, 1.72, ease(clamp(progress * 1.4)));
        a.obj.scale.setScalar(sc);
      } else if (a.kind === "switchDrop") {
        const off = progress >= 0.42;
        a.toggle.rotation.x = off ? 0.55 : -0.45;
        a.glowMat.color.setHex(off ? 0x0f172a : 0x4ade80);
        if (a.bulbMat) a.bulbMat.color.setHex(off ? 0x1e293b : 0xfef9c3);
        if (a.shadeMat) a.shadeMat.color.setHex(off ? 0x334155 : 0xfacc15);
        if (a.bulbPt) a.bulbPt.intensity = off ? 0 : 6.5;
        a.hemi.color.setHex(off ? 0x475569 : 0xffffff);
        a.key.color.setHex(off ? 0x93c5fd : 0xfffbeb);
        a.spot.color.setHex(off ? 0x93c5fd : 0xfef3c7);
        const dim = off ? 0.34 : 1.0;
        a.hemi.intensity = a.baseH * dim;
        a.key.intensity = a.baseK * dim;
        a.spot.intensity = a.baseS * dim;
      } else if (a.kind === "blindsSnap") {
        const op = ease(clamp(progress * 3.8));
        for (const sl of a.slats) sl.rotation.x = lerp(-0.05, 0.58, op);
        a.spot.intensity = a.baseS * lerp(0.35, 1.15, op);
      } else if (a.kind === "sweepSpot") {
        a.spot.target.position.x = 0.65 + Math.sin(localT * 2.4) * 0.55;
      } else if (a.kind === "closetCreak") {
        a.obj.rotation.y = lerp(0.06, 0.58, ease(clamp(progress * 1.4)));
      } else if (a.kind === "lampSpark") {
        const spk = ((Math.sin(localT * 37) + Math.sin(localT * 53)) > 1.35) ? 1.0 : 0.08;
        a.pt.intensity = spk * 4.2;
        a.mat.color.setHex(spk > 0.5 ? 0xfef08a : 0x1e293b);
      } else if (a.kind === "friendFlashSweep") {
        a.spot.target.position.y = 0.92 + Math.sin(localT * 2.4) * 0.25;
        a.spot.target.position.z = 0.15 + Math.cos(localT * 2.4) * 0.28;
      } else if (a.kind === "fridgeSwing") {
        a.obj.rotation.y = lerp(0.25, 1.18, ease(clamp(progress * 1.8)));
        a.spot.intensity = lerp(16, 26, ease(clamp(progress * 1.8)));
      } else if (a.kind === "cloudDrift") {
        a.obj.position.x = ((a.baseX + localT * a.spd + 3) % 5.5) - 1.2;
      } else if (a.kind === "mugWobble") {
        a.obj.rotation.z = Math.sin(localT * 18) * 0.045;
      } else if (a.kind === "swayPend") {
        a.obj.rotation.z = Math.sin(localT * 1.8) * 0.035;
      } else if (a.kind === "canRock") {
        a.can.rotation.x = 0.15 + Math.sin(localT * 3.5) * 0.05;
        a.lid.rotation.y = 0.2 + Math.sin(localT * 4.2) * 0.12;
      } else if (a.kind === "critterTurn") {
        a.obj.rotation.y = -0.32 + Math.sin(localT * 2.2) * 0.16;
      } else if (a.kind === "dashScroll") {
        for (const d of a.items) { d.position.z = ((d.position.z + localT * 6.5 + 24) % 24) - 24; }
      } else if (a.kind === "carApproach") {
        const ap = ease(progress);
        a.car.position.z = lerp(-9.4, -2.9, ap);
        a.car.position.x = lerp(0.24, 0.12, ap);
        a.wheel.rotation.z = Math.sin(localT * 2.5) * 0.06;
        for (const fl of a.flares) { fl.scale.setScalar(lerp(0.85, 1.65, ap)); fl.material.opacity = lerp(0.45, 0.95, ap); }
      } else if (a.kind === "mailboxBonk") {
        if (progress < 0.30) {
          a.obj.rotation.z = -0.06;
          if (a.door) a.door.rotation.z = 0;
          if (a.flag) a.flag.rotation.x = 0;
          if (a.envs) { a.envs[0].position.set(0.32, 1.22, 0.14); a.envs[1].position.set(0.32, 1.22, 0.14); }
        } else {
          const dt = progress - 0.30;
          const tEnv = ease(clamp(dt * 3.2));
          a.obj.rotation.z = -0.52 + Math.sin(dt * 28) * Math.exp(-dt * 4.5) * 0.24;
          if (a.door) a.door.rotation.z = 1.35 * ease(clamp(dt * 5.0));
          if (a.flag) a.flag.rotation.x = -1.25 * ease(clamp(dt * 5.0));
          if (a.envs) {
            a.envs[0].position.set(lerp(0.38, 0.82, tEnv), lerp(1.22, 0.14, tEnv * tEnv) + Math.sin(tEnv * Math.PI) * 0.24, lerp(0.18, 0.62, tEnv));
            a.envs[0].rotation.set(0.3 * tEnv, 0.9 * tEnv, 0.4);
            a.envs[1].position.set(lerp(0.38, 1.05, tEnv), lerp(1.22, 0.12, tEnv * tEnv) + Math.sin(tEnv * Math.PI) * 0.32, lerp(0.18, 0.44, tEnv));
            a.envs[1].rotation.set(-0.2, -0.7 * tEnv, -0.3);
          }
        }
        const sPop = progress >= 0.30 ? ease(clamp((progress - 0.30) * 5.0)) : 0.001;
        for (const st of a.stars) { st.scale.setScalar(sPop); st.rotation.y += 0.14; }
        if (a.puff) {
          if (progress < 0.30) a.puff.material.opacity = 0;
          else {
            const dp = clamp((progress - 0.30) * 2.5);
            a.puff.scale.setScalar(lerp(0.5, 2.2, dp));
            a.puff.material.opacity = (1.0 - dp) * 0.72;
          }
        }
      } else if (a.kind === "vanishRipple") {
        if (progress < a.startP) a.obj.material.opacity = 0;
        else {
          const rp = clamp((progress - a.startP) / 0.45);
          a.obj.scale.setScalar(lerp(0.6, 3.6, ease(rp)));
          a.obj.material.opacity = (1 - rp) * 0.85;
        }
      } else if (a.kind === "eyeOpticsAnim") {
        const ec = a.eyeCenter;
        for (const p of a.photons) {
          const cyc = (localT * 0.85 + p.phase) % 1.0;
          if (a.isTransparent) {
            p.dart.position.set(lerp(p.startX, p.endX, cyc), ec.y + p.dy, ec.z + 0.02);
            p.dart.rotation.z = 0;
          } else if (cyc < 0.44) {
            const u = cyc / 0.44;
            p.dart.position.set(lerp(p.startX, p.lensX, u), ec.y + p.dy, ec.z + 0.02);
            p.dart.rotation.z = 0;
          } else {
            const u = (cyc - 0.44) / 0.56;
            const px = lerp(p.lensX, p.hitX, u);
            const py = lerp(ec.y + p.dy, ec.y, u);
            p.dart.position.set(px, py, ec.z + 0.02);
            p.dart.rotation.z = Math.atan2(-p.dy, p.hitX - p.lensX);
          }
        }
        if (!a.isTransparent) {
          a.focalDot.scale.setScalar(0.85 + Math.sin(localT * 14) * 0.30);
          for (const np of a.neuralPulses) {
            const u = (localT * 1.15 + np.phase) % 1.0;
            np.obj.position.copy(a.nerveCurve.getPoint(u));
          }
          a.brainMat.emissiveIntensity = 0.45 + Math.sin(localT * 10) * 0.25;
        }
      } else if (a.kind === "pastryFloat") {
        a.obj.position.y = a.baseY + Math.sin(localT * 2.8) * 0.14;
        a.obj.rotation.y = localT * 0.9;
      } else if (a.kind === "poleSpringWobble") {
        if (progress < a.hitP) {
          a.obj.rotation.z = 0;
          for (const st of a.stars) st.scale.setScalar(0.001);
          a.puff.scale.setScalar(0.001);
        } else {
          const dt = progress - a.hitP;
          a.obj.rotation.z = -Math.exp(-dt * 4.5) * (0.28 * Math.cos(dt * 30.0) + 0.06);
          const sPop = ease(clamp(dt * 5.0));
          for (const st of a.stars) { st.scale.setScalar(sPop); st.rotation.y += 0.16; }
          const dp = clamp(dt * 3.8);
          a.puff.scale.setScalar(lerp(1.4, 0.01, dp));
          a.puff.rotation.z = dt * 6.0;
        }
      } else if (a.kind === "rainShell") {
        for (const d of a.drops) {
          const cyc = (localT * 1.65 + d.phase) % 1.0;
          d.obj.position.set(d.x, lerp(3.9, 0.05, cyc), d.z);
        }
        for (const b of a.beads) {
          b.obj.position.y = b.by + Math.sin(localT * 11 + b.bx * 8) * 0.025;
        }
        for (const fp of a.footprints) {
          fp.obj.material.opacity = progress >= fp.showP ? ease(clamp((progress - fp.showP) * 6.0)) * 0.92 : 0;
        }
      } else if (a.kind === "wavePhysicsAnim") {
        const taper = (idx) => (idx < 16 ? 1.0 : Math.max(0.0, (20 - idx) / 4.0));
        for (let i = 0; i < a.redNodes.length; i++) {
          const ph = i * 0.48 - localT * 6.5;
          if (a.isSignal) {
            a.redNodes[i].position.y = 2.08 + Math.sin(ph) * 0.14;
          } else {
            const cy = lerp(2.12, 2.08, i / 19);
            a.redNodes[i].position.y = cy + Math.sin(ph) * 0.13 * taper(i);
            const cy2 = lerp(1.82, 2.08, i / 19);
            a.cyanNodes[i].position.y = cy2 - Math.sin(ph) * 0.13 * taper(i);
          }
        }
        for (let j = 0; j < a.calmNodes.length; j++) {
          const ph = (a.redNodes.length + j) * 0.48 - localT * 6.5;
          a.calmNodes[j].position.y = a.isSignal ? (2.08 + Math.sin(ph) * 0.085) : 2.08;
        }
      } else if (a.kind === "labAnim") {
        for (const b of a.bubbles || []) {
          const cyc = (localT * 0.85 + b.phase) % 1.0;
          b.obj.position.set(b.bx + Math.sin(localT * 6 + b.phase) * 0.02, 0.78 + cyc * 0.48, b.bz);
          b.obj.scale.setScalar(1.0 - cyc * 0.45);
        }
        if (a.gyroOuter) { a.gyroOuter.rotation.y = localT * 1.4; a.gyroOuter.rotation.x = Math.sin(localT * 1.1) * 0.35; }
        if (a.gyroInner) { a.gyroInner.rotation.x = localT * 2.1; a.gyroInner.rotation.z = localT * 1.2; }
      } else if (a.kind === "spaceAnim") {
        if (a.satGrp) {
          a.satGrp.position.x = 0.55 + Math.sin(localT * 0.55) * 0.42;
          a.satGrp.position.y = 2.38 + Math.cos(localT * 0.8) * 0.08;
          a.satGrp.rotation.z = 0.18 + Math.sin(localT * 1.2) * 0.06;
        }
        if (a.beacon) a.beacon.visible = Math.sin(localT * 8.0) > 0;
        if (a.spinOrb) {
          if (a.isBlackHole) a.spinOrb.rotation.z = localT * 1.8;
          else a.spinOrb.rotation.y = -0.6 + localT * 0.08;
        }
      } else if (a.kind === "historyFlagAnim") {
        (a.markerPins || []).forEach((pin, pi) => {
          pin.rotation.y = Math.sin(localT * 3.5 + pi * 1.1) * 0.22;
        });
        (a.fleetMini || []).forEach((fm, fi) => {
          fm.obj.position.x = fm.bx + (fi === 0 ? 1 : -1) * ease(clamp(progress * 1.1)) * 0.26;
        });
      } else if (a.kind === "steamRise") {
        for (const p of a.puffs || []) {
          const cyc = (localT * 0.75 + p.phase) % 1.0;
          p.obj.position.set(p.bx + Math.sin(localT * 4 + p.phase * 6) * 0.03, 0.64 + cyc * 0.34, p.bz);
          p.obj.scale.setScalar(0.65 + cyc * 0.75);
        }
      } else if (a.kind === "heritageAnim") {
        if (a.holoGroup) {
          const fadePulse = Math.max(0.14, 0.86 - ease(clamp(progress * 0.95)) * 0.62 + Math.sin(localT * 4.5) * 0.08);
          a.holoGroup.mat.opacity = fadePulse;
          a.holoGroup.spireMat.opacity = Math.min(0.95, fadePulse + 0.12);
          a.holoGroup.group.position.y = 0.1 + Math.sin(localT * 1.4) * 0.04;
        }
        if (a.holoRing) {
          a.holoRing.position.y = 0.4 + ((localT * 1.15) % 2.4);
        }
        if (a.flagMesh) {
          a.flagMesh.rotation.y = Math.sin(localT * 5.2) * 0.28;
          a.flagMesh.rotation.z = Math.cos(localT * 4.1) * 0.04;
        }
        if (a.flagMesh2) {
          a.flagMesh2.rotation.y = Math.cos(localT * 5.2) * 0.28;
        }
        for (let ri = 0; ri < (a.poolRipples || []).length; ri++) {
          a.poolRipples[ri].position.x = Math.sin(localT * 1.8 + ri * 1.2) * 0.16;
        }
        if (a.waterMat) {
          a.waterMat.opacity = 0.84 + Math.sin(localT * 2.6) * 0.06;
        }
      } else if (a.kind === "physShatter") {
        const dt = progress - a.hitP;
        if (dt <= 0) {
          for (const f of a.frags) {
            f.obj.position.set(f.bx, f.by + Math.sin(localT * 3.5) * 0.02, f.bz);
            f.obj.rotation.set(0, 0, 0);
          }
          a.ring.material.opacity = 0; a.flash.material.opacity = 0;
        } else {
          const ts = dt * 2.6;
          for (const f of a.frags) {
            const x = f.bx + f.vx * ts;
            let y = f.by + f.vy * ts - 4.9 * ts * ts;
            if (y < 0.14) { y = 0.14 + Math.abs(Math.sin((ts - 0.5) * 6)) * 0.16 * Math.exp(-ts * 1.4); }
            const z = f.bz + f.vz * ts;
            f.obj.position.set(x, y, z);
            f.obj.rotation.set(f.rx * ts, f.ry * ts, f.rz * ts);
          }
          const rp = clamp(dt * 3.0);
          a.ring.scale.setScalar(1.0 + rp * 5.2); a.ring.material.opacity = (1 - rp) * 0.9;
          a.flash.scale.setScalar(1.0 + rp * 3.2); a.flash.material.opacity = Math.max(0, (1 - dt * 5.5) * 0.85);
        }
      } else if (a.kind === "physFlagSlam") {
        for (const fl of a.flags) {
          const dt = progress - fl.dropP;
          if (dt <= 0) {
            fl.grp.position.y = 3.6; fl.grp.rotation.z = 0; fl.ring.material.opacity = 0;
          } else {
            const dropT = clamp(dt / 0.12);
            const y = lerp(3.6, 0.22, dropT * dropT);
            fl.grp.position.y = y;
            if (dt > 0.12) {
              const wt = dt - 0.12;
              fl.grp.rotation.z = Math.exp(-wt * 6.5) * Math.sin(wt * 32) * 0.18;
              const rp = clamp(wt * 3.5);
              fl.ring.scale.setScalar(1.0 + rp * 3.2); fl.ring.material.opacity = (1 - rp) * 0.85;
            }
          }
        }
      } else if (a.kind === "physMonarchy") {
        // Bouncing golden crown landing on hero head with elastic damping
        const tDrop = clamp(progress / 0.35);
        const hBounce = progress < 0.35 ? lerp(3.35, 1.98, tDrop * tDrop) : 1.98 + Math.abs(Math.sin((progress - 0.35) * 14)) * 0.28 * Math.exp(-(progress - 0.35) * 6.5);
        a.crown.position.y = hBounce;
        a.crown.rotation.y = localT * 1.4;
        // Halted pendulum blade swings and locks hard at 0.35 rad
        a.piv.rotation.z = progress < 0.32 ? lerp(-0.95, 0.28, ease(progress / 0.32)) : 0.28 + Math.exp(-(progress - 0.32) * 8) * Math.sin((progress - 0.32) * 40) * 0.14;
      } else if (a.kind === "physArtillery") {
        for (const s of a.shells) {
          const dt = progress - s.hitP;
          if (dt < -0.22) {
            s.sh.visible = false; s.blast.material.opacity = 0; s.flash.material.opacity = 0;
          } else if (dt < 0) {
            const fp = (dt + 0.22) / 0.22;
            s.sh.visible = true;
            s.sh.position.set(lerp(s.tx - 0.9, s.tx, fp), lerp(4.2, 0.12, fp * fp), lerp(s.tz - 1.2, s.tz, fp));
            s.sh.rotation.z = -0.55;
            s.blast.material.opacity = 0; s.flash.material.opacity = 0;
          } else {
            s.sh.visible = false;
            const rp = clamp(dt * 3.8);
            s.blast.position.set(s.tx, 0.08, s.tz); s.blast.scale.setScalar(0.8 + rp * 4.5); s.blast.material.opacity = (1 - rp) * 0.95;
            s.flash.position.set(s.tx, 0.35, s.tz); s.flash.scale.setScalar(1.0 + rp * 2.8); s.flash.material.opacity = Math.max(0, (1 - dt * 5.0) * 0.9);
          }
        }
      } else if (a.kind === "physFission") {
        const dt = progress - a.hitP;
        if (dt <= 0) {
          const tp = progress / Math.max(0.01, a.hitP);
          a.trigger.visible = true;
          a.trigger.position.set(lerp(-2.4, 0, tp), 1.88, -1.15);
          for (const n of a.nodes) n.obj.position.set(n.bx, n.by + Math.sin(localT * 6 + n.bx * 5) * 0.04, n.bz);
          a.shock.material.opacity = 0; a.flash.material.opacity = 0;
        } else {
          a.trigger.visible = false;
          const ts = dt * 2.3;
          for (const n of a.nodes) {
            let y = n.by + n.vy * ts - 2.2 * ts * ts;
            if (y < 0.18) y = 0.18 + Math.abs(Math.sin(ts * 7)) * 0.25 * Math.exp(-ts);
            n.obj.position.set(n.bx + n.vx * ts, y, n.bz + n.vz * ts);
          }
          const rp = clamp(dt * 2.8);
          a.shock.scale.setScalar(1.0 + rp * 5.6); a.shock.material.opacity = (1 - rp) * 0.95;
          a.flash.scale.setScalar(1.0 + rp * 3.8); a.flash.material.opacity = Math.max(0, (1 - dt * 4.5) * 0.92);
        }
      } else if (a.kind === "physDominoes") {
        if (a.striker) {
          a.striker.position.x = lerp(-2.35, -1.42, clamp(progress / 0.22));
          a.striker.rotation.z = -localT * 7.0;
        }
        for (const d of a.dominos) {
          const dt = progress - d.hitP;
          d.piv.rotation.z = dt <= 0 ? 0 : -Math.min(1.36, ease(clamp(dt / 0.18)) * 1.36);
        }
        if (a.shock) {
          const dt = progress - 0.16;
          if (dt > 0) {
            const rp = clamp(dt * 2.6);
            a.shock.scale.setScalar(1.0 + rp * 6.5); a.shock.material.opacity = (1 - rp) * 0.85;
          } else a.shock.material.opacity = 0;
        }
      } else if (a.kind === "physRocket") {
        const dt = Math.max(0, progress - a.goP);
        const yOff = dt <= 0 ? 0 : Math.pow(dt / (1 - a.goP), 2.35) * 6.8;
        a.rocketGrp.position.y = yOff;
        const flicker = 0.88 + Math.sin(localT * 38) * 0.22;
        a.flame.scale.set(1.0, dt > 0 ? flicker * 1.45 : 0.45, 1.0);
        a.core.scale.set(1.0, dt > 0 ? flicker * 1.35 : 0.35, 1.0);
        for (const s of a.smokeRings) {
          const cyc = (localT * 1.1 + s.phase) % 1.0;
          s.obj.visible = dt > 0 || cyc < 0.4;
          s.obj.position.set(-0.76 + Math.sin(localT * 5 + s.phase * 10) * 0.36 * cyc, 0.15 + cyc * 0.9, -1.65 + Math.cos(localT * 4 + s.phase * 8) * 0.28 * cyc);
          s.obj.scale.setScalar(0.55 + cyc * 1.75);
        }
      } else if (a.kind === "physTechDrop") {
        for (const s of a.sats) {
          const dt = Math.max(0, progress - 0.15);
          s.obj.position.set(s.sx + Math.sin(localT * 3 + s.sx) * 0.18, s.sy - dt * dt * 2.8, -1.35);
          s.obj.rotation.set(dt * 4.5, dt * 3.1, dt * 5.2);
        }
        const dp = progress - a.dropP;
        if (dp <= 0) {
          a.phone.position.set(0.65, 2.35 + Math.sin(localT * 4) * 0.05, -0.55);
          a.phone.rotation.set(0, -0.25, Math.sin(localT * 3) * 0.06);
        } else {
          const t = dp * 2.4;
          let y = 2.35 - 4.9 * t * t;
          if (y < 0.52) y = 0.52 + Math.abs(Math.sin((t - 0.6) * 8.5)) * 0.45 * Math.exp(-t * 1.8);
          a.phone.position.set(0.65, y, -0.55);
          a.phone.rotation.set(clamp(dp * 4) * 0.35, -0.25, clamp(dp * 3) * 0.42);
        }
      } else if (a.kind === "physBounceRoll") {
        for (const it of a.items) {
          const dt = progress - it.startP;
          if (dt <= 0) {
            it.obj.position.set(it.bx, it.by, -0.92);
          } else {
            const t = dt * 2.6;
            let y = it.by - 4.9 * t * t;
            if (y < it.r) y = it.r + Math.abs(Math.sin((t - 0.65) * 9.0)) * 0.55 * Math.exp(-t * 1.6);
            it.obj.position.set(it.bx + it.dx * clamp(dt * 1.4), y, -0.92);
            it.obj.rotation.y = t * 5.0;
          }
        }
      } else if (a.kind === "physBalance") {
        const dt = progress - a.dropP;
        if (dt <= 0) {
          a.beamGrp.rotation.z = 0.02 * Math.sin(localT * 3);
          a.dollarBox.position.y = 0.02; a.goldBox.position.y = 0.02;
        } else {
          // Dollar falls off violently; beam snaps & rings like damped harmonic spring!
          const tilt = -0.38 + Math.exp(-dt * 4.5) * Math.sin(dt * 26) * 0.24;
          a.beamGrp.rotation.z = tilt;
          a.dollarBox.position.y = 0.02 - dt * dt * 8.5;
          a.dollarBox.rotation.z = -dt * 5.5;
          a.goldBox.position.y = 0.02 + Math.sin(clamp(dt * 3.5) * Math.PI) * 0.35;
        }
      } else if (a.kind === "physGlobe") {
        a.sphere.rotation.y = localT * 1.1;
        a.ring1.rotation.z = localT * 0.9;
        a.ring2.rotation.y = 0.8 - localT * 0.7;
        for (const p of a.pins) {
          const rad = 1.18 + ease(clamp(progress * 1.4)) * 0.55;
          const ang = p.ang + localT * 1.3;
          p.obj.position.set(Math.cos(ang) * rad, 2.08 + p.elev * (0.8 + progress * 0.4), -1.95 + Math.sin(ang) * rad * 0.75);
        }
      } else if (a.kind === "indiaBokeh") {
        for (const it of a.items) {
          it.obj.position.y = it.by + Math.sin(localT * it.sp + it.ph) * 0.22;
          it.obj.position.x = it.bx + Math.cos(localT * it.sp * 0.7 + it.ph) * 0.14;
        }
      } else if (a.kind === "indiaMapVanish") {
        const dp = clamp((progress - 0.35) / 0.55);
        a.indiaMesh.rotation.y = Math.sin(localT * 1.1) * 0.24;
        a.indiaMesh.position.y = 1.48 + Math.sin(localT * 2.0) * 0.05;
        if (a.indiaMat) a.indiaMat.opacity = 1 - dp * 0.82;
        a.rings.forEach((r, i) => {
          const s = 1 + ((localT * 0.45 + i * 0.33) % 1.0) * 0.65;
          r.scale.setScalar(s);
          r.material.opacity = (1 - ((localT * 0.45 + i * 0.33) % 1.0)) * 0.6;
        });
        a.shards.forEach((sh) => {
          sh.obj.material.opacity = dp * 0.92;
          sh.obj.position.set(sh.vx * dp * 1.35, 1.48 + sh.vy * dp * 1.1, -1.15 + sh.vz * dp);
          sh.obj.rotation.set(localT * 2.5, localT * 1.8, localT * 2.1);
        });
      } else if (a.kind === "indiaZeroMath") {
        a.zeroRing.rotation.y = localT * 0.95;
        a.halo.rotation.x = Math.PI * 0.35 + localT * 0.6;
        const peel = clamp((progress - 0.45) / 0.5);
        a.digits.forEach((d) => {
          const ang = d.ang + localT * 0.85;
          const rad = 1.12 + peel * 0.92;
          d.obj.position.set(Math.cos(ang) * rad, 1.54 + Math.sin(ang) * rad * 0.78, -1.25 + Math.sin(ang * 2) * 0.20);
          d.obj.material.opacity = 1 - peel * 0.72;
        });
      } else if (a.kind === "indiaTajVanish") {
        const dp = clamp((progress - 0.38) / 0.58);
        a.tajGrp.rotation.y = Math.sin(localT * 0.45) * 0.14;
        a.marble.opacity = 1 - dp * 0.78;
        a.trim.opacity = 1 - dp * 0.78;
        if (a.recess) a.recess.opacity = 1 - dp * 0.78;
        if (a.innerGlow && a.innerGlow.material) a.innerGlow.material.opacity = (1 - dp * 0.78) * 0.42;
        a.embers.forEach((em) => {
          const cyc = (localT * 0.45 + em.phase) % 1.0;
          em.obj.position.set(em.baseX + Math.sin(localT * 2 + em.phase * 6) * 0.12, 0.3 + cyc * 3.1, -1.5);
          em.obj.material.opacity = Math.sin(cyc * Math.PI) * 0.9;
        });
      } else if (a.kind === "indiaSpiceShips") {
        a.ships.forEach((s) => {
          s.grp.position.x = s.sx + Math.sin(localT * 0.9 + s.idx) * 0.14;
          s.grp.position.y = 0.05 + Math.sin(localT * 2.4 + s.idx * 2) * 0.06;
          s.grp.rotation.z = Math.sin(localT * 1.9 + s.idx) * 0.07;
        });
        const broken = progress > 0.45;
        a.arcDots.forEach((d, idx) => {
          d.obj.material.color.setHex(broken ? 0xef4444 : 0xfacc15);
          d.obj.visible = !broken || (Math.abs(idx - 4) > 1);
          d.obj.scale.setScalar(0.85 + 0.25 * Math.sin(localT * 5 + d.t * 8));
        });
      } else if (a.kind === "indiaIsroMoon") {
        const rise = ease(clamp(progress / 0.85));
        a.rGrp.position.set(lerp(-0.68, -0.02, rise * 0.65), lerp(0.10, 1.18, rise), -1.45);
        a.rGrp.rotation.z = -rise * 0.36;
        a.moon.position.y = 2.04;
        a.flame.scale.set(1, 0.85 + Math.sin(localT * 30) * 0.25, 1);
        a.moon.rotation.y = localT * 0.25;
        a.puffs.forEach((sf) => {
          const cyc = (localT * 0.9 + sf.phase) % 1.0;
          sf.obj.position.set(-0.68 + Math.sin(localT * 4 + sf.phase * 8) * 0.32 * cyc, 0.15 + cyc * 0.95, -1.4);
          sf.obj.scale.setScalar(0.45 + cyc * 1.45);
          sf.obj.material.opacity = (1 - cyc) * 0.65;
        });
      } else if (a.kind === "indiaTechHealth") {
        a.chip.rotation.y = Math.sin(localT * 1.15) * 0.34;
        a.chip.rotation.x = Math.sin(localT * 0.85) * 0.14;
        a.vials.forEach((v) => {
          const ang = v.ang + localT * 0.9;
          v.grp.position.set(Math.cos(ang) * 1.24, 0.98 + Math.sin(ang * 2) * 0.12, -1.10 + Math.sin(ang) * 0.45);
          v.grp.rotation.z = Math.sin(localT * 2 + v.ang) * 0.2;
        });
      } else if (a.kind === "indiaHimalaya") {
        a.river.material.emissiveIntensity = 0.28 + Math.sin(localT * 3.0) * 0.14;
      } else if (a.kind === "indiaGlobeImpact") {
        a.globe.rotation.y = localT * 0.55;
        a.ringS.rotation.z = localT * 0.45;
        a.ringG.rotation.y = 0.7 - localT * 0.35;
        a.badges.forEach((b) => {
          const ang = b.ang + localT * 0.55;
          b.obj.position.set(Math.cos(ang) * 1.12, 1.56 + Math.sin(ang) * 0.52, -1.55 + Math.sin(ang) * 1.06);
        });
      } else if (a.kind === "zeroGFloat") {
        const bY = a.baseY !== undefined ? a.baseY : 0.32;
        const hG = a.heightGain !== undefined ? a.heightGain : (1.25 + (a.phase % 0.6));
        a.obj.position.set(
          a.baseX + Math.sin(localT * 1.4 + a.phase) * 0.12,
          bY + ease(clamp(progress * 1.15)) * hG + Math.sin(localT * 2.2 + a.phase) * 0.08,
          a.baseZ
        );
        if (a.gentleRot) {
          a.obj.rotation.z = Math.sin(localT * 1.5 + a.phase) * 0.16;
          a.obj.rotation.x = Math.cos(localT * 1.2 + a.phase) * 0.10;
        } else {
          a.obj.rotation.x += 0.025; a.obj.rotation.y += 0.032;
        }
      }
    }
    for (const b of this.billParticles) {
      const u = b.userData;
      if (u.fromATM) {
        const cyc = (localT * 1.15 + u.seed * 0.15) % 1.0;
        b.position.x = lerp(1.36, 0.72 + (u.seed % 0.65) + Math.sin(u.seed + localT * 3) * 0.14, cyc);
        b.position.y = lerp(0.95, 0.15, cyc * cyc) + Math.sin(cyc * Math.PI) * 0.22;
        b.position.z = lerp(-0.98, -0.38 - (u.seed % 0.45), cyc);
      } else {
        b.position.y = ((u.sy - localT * 0.65 + 4) % 3.6) + 0.2;
        b.position.x = u.sx + Math.sin(localT * 2 + u.seed) * 0.35;
      }
      b.rotation.x += 0.04 * u.spRot; b.rotation.y += 0.03 * u.spRot;
    }

    const p = ease(progress);
    const hhX = Math.sin(localT * 1.45) * 0.03 + Math.cos(localT * 0.8) * 0.012;
    const hhY = Math.cos(localT * 1.75) * 0.02;
    const hasHighChar = (sceneData.characters || []).some((c) => (c.y || 0) >= 1.5);

    let camX = 0, camY = 1.65, camZ = 5.4, lookX = 0, lookY = 1.32, lookZ = -0.2, fov = 44, roll = 0.01;
    if (camMode === "dash_pov") {
      camX = lerp(-0.20, -0.14, p); camY = lerp(1.30, 1.32, p); camZ = 1.56;
      lookX = -0.06; lookY = 0.78; lookZ = -6.5; fov = 60; roll = 0.008;
    } else if (camMode === "floor_pov") {
      camX = lerp(-0.42, 0.22, p); camY = lerp(0.56, 0.46, p); camZ = lerp(2.35, 1.95, p);
      lookX = 0.08; lookY = 0.22; lookZ = 0.05; fov = 48; roll = -0.025;
    } else if (camMode === "orbit" || camMode === "arc") {
      const ang = lerp(-0.42, 0.42, p); const rad = lerp(hasHighChar ? 5.9 : 5.2, hasHighChar ? 5.1 : 4.1, p);
      camX = Math.sin(ang) * rad; camZ = Math.cos(ang) * rad; camY = lerp(hasHighChar ? 2.25 : 1.85, hasHighChar ? 1.95 : 1.5, p);
      if (hasHighChar) lookY = 1.82;
      roll = lerp(-0.025, 0.025, p);
    } else if (camMode === "macro_desk") {
      camX = lerp(-0.14, 0.14, p); camY = lerp(1.62, 1.54, p); camZ = lerp(3.75, 3.25, p);
      lookX = 0.05; lookY = 1.44; lookZ = -0.35; fov = 44; roll = -0.016;
    } else if (camMode === "dutch_low") {
      camX = lerp(-0.32, 0.24, p); camY = hasHighChar ? 1.12 : 0.78; camZ = lerp(4.35, 3.65, p);
      lookX = 0.02; lookY = hasHighChar ? 1.88 : 1.48; lookZ = -0.30; fov = 48; roll = 0.028;
    } else if (camMode === "over_table") {
      camX = lerp(-0.42, 0.32, p); camY = 1.54; camZ = lerp(4.65, 4.15, p);
      lookX = 0.02; lookY = 1.46; lookZ = -0.55; fov = 46; roll = -0.012;
    } else if (camMode === "atm_close") {
      camX = lerp(0.05, 0.30, p); camY = 1.56; camZ = lerp(3.25, 2.75, p);
      lookX = 0.08; lookY = 1.48; lookZ = -0.45; fov = 44; roll = -0.016;
    } else if (camMode === "over_shoulder") {
      camX = lerp(-0.98, -0.68, p); camY = 1.90; camZ = lerp(3.62, 3.18, p);
      lookX = 0.08; lookY = 1.66; lookZ = -1.5; fov = 48; roll = 0.015;
    } else if (camMode === "low_angle") {
      camX = lerp(-0.25, 0.2, p); camY = hasHighChar ? 1.15 : 0.78; camZ = lerp(hasHighChar ? 4.45 : 3.45, hasHighChar ? 4.05 : 2.95, p);
      lookX = 0; lookY = hasHighChar ? 1.68 : 1.48; lookZ = -0.2; fov = 48; roll = -0.02;
    } else if (camMode === "close_up" || camMode === "closeup" || camMode === "tight" || camMode === "bust" || camMode === "zoom_in") {
      camX = lerp(-0.22, 0.12, p); camY = lerp(1.66, 1.72, p); camZ = lerp(3.45, 2.95, p); lookY = 1.36; fov = 41; roll = -0.02;
    } else if (camMode === "dolly_shock" || camMode === "shock") {
      camX = Math.sin(localT * 22) * (localT < 0.6 ? 0.055 : 0.01);
      camY = lerp(1.65, 2.15, p); camZ = lerp(4.8, 2.55, ease(clamp(progress * 1.25)));
      lookY = lerp(1.45, 2.15, p); lookZ = -1.6; fov = lerp(42, 50, p); roll = 0.035;
    } else if (camMode === "crane" || camMode === "wide" || camMode === "high" || camMode === "top_down") {
      camX = lerp(-1.05, 0.42, p); camY = lerp(3.45, 2.05, p); camZ = lerp(6.6, 5.0, p); roll = -0.028;
    } else if (camMode === "pan_left" || camMode === "pan_right") {
      const dir = camMode === "pan_right" ? 1 : -1;
      camX = lerp(-0.68 * dir, 0.68 * dir, p); camY = 1.65; camZ = 4.7; roll = 0.016 * dir;
    } else if (camMode === "pull") {
      camX = lerp(0.25, -0.35, p); camY = lerp(1.55, 2.05, p); camZ = lerp(3.7, 5.9, p); roll = 0.02;
    } else {
      camX = lerp(-0.42, 0.28, p); camY = lerp(1.75, 1.5, p); camZ = lerp(5.4, 3.9, p);
    }

    const heroPose0 = String((sceneData.characters && sceneData.characters[0] && sceneData.characters[0].pose) || "").toLowerCase();
    const heroAct0 = String(sceneData.action || "").toLowerCase();
    let impShakeX = 0, impShakeY = 0;
    if ((heroPose0 === "stumble_bump" && progress >= 0.41 && progress <= 0.62) || (heroPose0 === "crash_mailbox" && progress >= 0.29 && progress <= 0.48) || (heroAct0 === "slap" && progress >= 0.35 && progress <= 0.55)) {
      const hitStart = heroPose0 === "stumble_bump" ? 0.41 : (heroPose0 === "crash_mailbox" ? 0.29 : 0.35);
      const decay = Math.exp(-(progress - hitStart) * 14.0) * 0.075;
      impShakeX = Math.sin(localT * 52.0) * decay;
      impShakeY = Math.cos(localT * 44.0) * decay * 0.7;
    }

    const isUsaBoom = (/^usa_(shatter|ww2|nuke|soviet|space|dollar)$/.test(this._lastSetKind || "") && progress >= 0.18 && progress <= 0.65);
    if (isUsaBoom) {
      const startP = this._lastSetKind === "usa_space" ? 0.18 : 0.22;
      if (progress >= startP) {
        const decay = Math.exp(-(progress - startP) * 8.5) * (this._lastSetKind === "usa_space" ? 0.048 : 0.088);
        impShakeX += Math.sin(localT * 58.0) * decay;
        impShakeY += Math.cos(localT * 46.0) * decay * 0.75;
      }
    }
    this.camera.fov = fov; this.camera.updateProjectionMatrix();
    this.camera.position.set(camX + hhX + impShakeX, camY + hhY + impShakeY, camZ);
    this.camera.lookAt(lookX, lookY, lookZ); this.camera.rotateZ(roll);

    for (const rig of this.charRigs) {
      this._animateCharacter3D(rig, localT, progress, sceneData);
    }
    const heroRig = this.charRigs[0];
    if (heroRig) {
      for (const a of this.animObjs) {
        if (a.kind === "rainShell" && a.splashShell) {
          a.splashShell.position.x = heroRig.root.position.x;
          a.splashShell.position.y = heroRig.root.position.y;
          a.splashShell.position.z = heroRig.root.position.z;
        }
      }
    }

    const grade = String(sceneData.grade || "").toLowerCase();
    this.gradePass.uniforms.uWhip.value = (!this._sameSetCut && progress < 0.048) ? (1 - progress / 0.048) * 0.18 : 0;
    this.gradePass.uniforms.uGray.value = grade === "live_gray" ? ease(clamp((progress - 0.22) * 1.65)) * 0.96 : (grade === "grayscale" ? 0.94 : 0);
    this.gradePass.uniforms.uNight.value = grade === "night_vision" ? 0.24 : 0;
    this.gradePass.uniforms.uFlash.value = grade === "blinding" ? (0.34 + Math.sin(localT * 8.0) * 0.14) : (grade === "headbeam_flash" ? ease(clamp((progress - 0.65) * 2.8)) * 0.85 : 0);
    this.composer.render();
  }

  _buildDayStreetSet(isZeroG = false, txt = "") {
    this.scene.fog = new THREE.FogExp2(0xbae6fd, 0.008);
    this._addSkyDome("#0284c7", "#60a5fa", "#e0f2fe", false, true);
    this.hemi.color.setHex(0xffffff); this.hemi.groundColor.setHex(0x475569); this.hemi.intensity = 1.15;
    this.keyLight.color.setHex(0xfffbeb); this.keyLight.intensity = 1.9;
    const bump = makeNoiseBumpTex(128, 22, 5, 5, 41);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.MeshStandardMaterial({ color: 0x334155, bumpMap: bump, bumpScale: 0.015, roughness: 0.72 }));
    road.rotation.x = -Math.PI / 2; road.position.y = -0.08; road.receiveShadow = true; this.setGroup.add(road);
    const sw = new THREE.Mesh(new THREE.BoxGeometry(18, 0.08, 3.6), new THREE.MeshStandardMaterial({ map: makeConcreteSlabTex(7, 2), bumpMap: bump, bumpScale: 0.01, roughness: 0.7 }));
    sw.position.set(0, -0.038, -0.2); sw.receiveShadow = true; this.setGroup.add(sw);
    for (let cx = -2.2; cx <= 2.2; cx += 0.75) {
      const cw = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.015, 1.4), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
      cw.position.set(cx, -0.07, 2.5); this.setGroup.add(cw);
    }
    const bldgCols = [[-2.35, 1.85, 4.6, "#64748b", "#334155"], [-0.25, 2.05, 5.4, "#7c2d12", "#451a03"], [1.95, 1.85, 4.3, "#475569", "#1e293b"]];
    for (const [bx, bw, bh, cTop, cBot] of bldgCols) {
      const fTex = makeCanvasTex(192, 320, (g, w, h) => {
        g.fillStyle = cTop; g.fillRect(0, 0, w, h);
        g.fillStyle = cBot; g.fillRect(0, h * 0.72, w, h * 0.28);
        g.fillStyle = "#bae6fd";
        for (let wy = 24; wy < h * 0.68; wy += 36) for (let wx = 22; wx < w - 28; wx += 42) g.fillRect(wx, wy, 24, 22);
        g.fillStyle = "#fef08a"; g.fillRect(28, h * 0.76, w - 56, 48);
      });
      const b = new THREE.Mesh(makeBevelBox(bw, bh, 1.5, 0.03), new THREE.MeshStandardMaterial({ map: fTex, roughness: 0.78 }));
      b.position.set(bx, bh / 2, -4.35); b.castShadow = true; b.receiveShadow = true; this.setGroup.add(b);
    }
    const awn = new THREE.Mesh(makeBevelBox(1.85, 0.24, 0.55, 0.02), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }));
    awn.position.set(-0.25, 1.95, -3.45); awn.rotation.x = 0.25; this.setGroup.add(awn);
    const curb = new THREE.Mesh(makeBevelBox(18, 0.08, 0.22, 0.02), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.75 }));
    curb.position.set(0, -0.04, 1.62); curb.receiveShadow = true; this.setGroup.add(curb);
    const cafeSignTex = makeCanvasTex(256, 72, (g, w, h) => {
      g.fillStyle = "#0f172a"; g.fillRect(0, 0, w, h);
      g.strokeStyle = "#facc15"; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = "#fef08a"; g.font = "900 32px Impact"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("PLAZA MARKET", w / 2, h / 2);
    });
    const cafeSign = new THREE.Mesh(makeBevelBox(1.35, 0.36, 0.08, 0.02), new THREE.MeshStandardMaterial({ map: cafeSignTex }));
    cafeSign.position.set(-0.25, 2.34, -3.55); this.setGroup.add(cafeSign);
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 2.9, 12), new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.65, roughness: 0.35 }));
    lampPole.position.set(1.28, 1.45, -1.65); lampPole.castShadow = true;
    const lampGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef08a, emissiveIntensity: 0.45 }));
    lampGlobe.position.set(1.28, 2.98, -1.65);
    const benchGroup = new THREE.Group();
    benchGroup.position.set(-1.32, 0.0, -1.78);
    const benchWood = new THREE.Mesh(makeBevelBox(1.15, 0.07, 0.42, 0.02), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.55 }));
    benchWood.position.set(0, 0.42, 0); benchWood.castShadow = true;
    const benchBack = new THREE.Mesh(makeBevelBox(1.15, 0.34, 0.06, 0.02), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.55 }));
    benchBack.position.set(0, 0.64, -0.18); benchBack.rotation.x = -0.15;
    benchGroup.add(benchWood, benchBack);
    for (const bx of [-0.46, 0.46]) {
      const bLeg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.38), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
      bLeg.position.set(bx, 0.21, 0); benchGroup.add(bLeg);
    }
    this.setGroup.add(lampPole, lampGlobe, benchGroup);
    this._addStreetTree(-2.1, 0, -2.5, 1.25, false);
    this._addStreetTree(2.0, 0, -2.6, 1.35, false);
    const ambItems = [];
    const ambGeo = new THREE.SphereGeometry(0.032, 6, 6);
    const ambMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.38 });
    for (let ai = 0; ai < 14; ai++) {
      const m = new THREE.Mesh(ambGeo, ambMat);
      const bx = -2.2 + ((ai * 0.61) % 4.4);
      const by = 0.6 + ((ai * 0.43) % 2.4);
      m.position.set(bx, by, -1.6 - (ai % 3) * 0.6);
      this.setGroup.add(m);
      ambItems.push({ obj: m, bx, by, sp: 0.55 + (ai % 4) * 0.18, ph: ai * 0.9 });
    }
    this.animObjs.push({ kind: "indiaBokeh", items: ambItems });

    // Parked hatchback + street cone (both lift off in Zero-G scenes!)
    const streetCar = new THREE.Group();
    const carPaint = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.28, metalness: 0.3 });
    const carBody = new THREE.Mesh(makeBevelBox(1.18, 0.34, 0.54, 0.06), carPaint);
    carBody.position.y = 0.30; carBody.castShadow = true; streetCar.add(carBody);
    const carCab = new THREE.Mesh(makeBevelBox(0.62, 0.25, 0.46, 0.05), new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.15 }));
    carCab.position.set(-0.04, 0.56, 0); streetCar.add(carCab);
    const wMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
    for (const [wx, wz] of [[-0.36, 0.28], [0.36, 0.28], [-0.36, -0.28], [0.36, -0.28]]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 14), wMat);
      wh.rotation.x = Math.PI / 2; wh.position.set(wx, 0.13, wz); streetCar.add(wh);
    }
    streetCar.position.set(-0.82, 0.0, -0.95);
    streetCar.rotation.y = 0.22;
    this.setGroup.add(streetCar);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.36, 12), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 }));
    cone.position.set(0.84, 0.18, -0.68); cone.castShadow = true; this.setGroup.add(cone);
    if (/\b(cuisine|food|spice|bazaar|dish|dishes|biryani|curry|naan|chaat|samosa)\b/i.test(txt)) {
      // Vibrant sidewalk Indian street-food spice stall cart beside plaza
      const cartWood = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.55 });
      const cartBody = new THREE.Mesh(makeBevelBox(0.95, 0.65, 0.48, 0.02), cartWood);
      cartBody.position.set(0.96, 0.36, -0.82); cartBody.castShadow = true;
      const canopy = new THREE.Mesh(makeBevelBox(1.06, 0.08, 0.58, 0.02), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 }));
      canopy.position.set(0.96, 1.38, -0.82);
      const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 8), cartWood); poleL.position.set(0.56, 1.02, -0.62);
      const poleR = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 8), cartWood); poleR.position.set(1.36, 1.02, -0.62);
      this.setGroup.add(cartBody, canopy, poleL, poleR);
      for (const [bx, col] of [[0.72, 0xeab308], [0.96, 0xef4444], [1.20, 0xf97316]]) {
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.08, 12), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 }));
        bowl.position.set(bx, 0.72, -0.80); this.setGroup.add(bowl);
      }
    }
    if (isZeroG) {
      this.animObjs.push({ kind: "zeroGFloat", obj: streetCar, baseX: streetCar.position.x, baseY: 0.0, baseZ: streetCar.position.z, heightGain: 0.92, phase: 0.4, gentleRot: true });
      this.animObjs.push({ kind: "zeroGFloat", obj: cone, baseX: cone.position.x, baseY: 0.18, baseZ: cone.position.z, heightGain: 1.25, phase: 1.3 });
      this.animObjs.push({ kind: "zeroGFloat", obj: benchGroup, baseX: benchGroup.position.x, baseY: 0.0, baseZ: benchGroup.position.z, heightGain: 0.65, phase: 2.1, gentleRot: true });
    }
  }

  _buildScenicOutdoorSet(isOcean, txt = "") {
    this.scene.fog = new THREE.FogExp2(isOcean ? 0xbae6fd : 0xe0f2fe, 0.005);
    this._addSkyDome("#0284c7", "#7dd3fc", "#f0f9ff", false, true);
    this.hemi.color.setHex(0xffffff); this.hemi.groundColor.setHex(0x1e3a8a); this.hemi.intensity = 1.1;
    this.keyLight.color.setHex(0xfffbeb); this.keyLight.intensity = 1.8;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: isOcean ? 0x0369a1 : 0x15803d, roughness: isOcean ? 0.18 : 0.85 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.18; this.setGroup.add(ground);
    const isNaval = isOcean && /\b(nav(?:y|ies)|fleet|armada|ships?|ports?|coastal|deccan|maratha)\b/i.test(txt);
    const deck = new THREE.Mesh(makeBevelBox(4.8, 0.16, 2.6, 0.03), isOcean
      ? new THREE.MeshStandardMaterial({ map: makeWoodDeckTex(false, 4, 2), roughness: 0.55 })
      : new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 }));
    deck.position.set(0, -0.078, 0.1); deck.receiveShadow = true; this.setGroup.add(deck);
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
    for (const [cx, cy, cz, cs] of [[-1.1, 3.1, -5.2, 0.95], [1.1, 3.4, -5.8, 1.15]]) {
      const cl = new THREE.Group();
      for (const [ox, oy, sr] of [[0, 0, 0.42], [-0.36, -0.08, 0.3], [0.38, -0.06, 0.32]]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(sr, 12, 10), cloudMat);
        puff.scale.set(1.25, 0.72, 0.85); puff.position.set(ox, oy, 0); cl.add(puff);
      }
      cl.position.set(cx, cy, cz); cl.scale.setScalar(cs); this.setGroup.add(cl);
      this.animObjs.push({ kind: "indiaBokeh", items: [{ obj: cl, bx: cx, by: cy, sp: 0.42 + cs * 0.1, ph: cx * 1.7 }] });
    }
    if (isOcean) {
      const waveMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.24 });
      for (let wi = 0; wi < 4; wi++) {
        const wv = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 16, 12), waveMat);
        wv.rotation.z = Math.PI / 2; wv.scale.set(0.45, 1, 1.4);
        wv.position.set(0, -0.14, -2.0 - wi * 1.4); this.setGroup.add(wv);
      }
      for (const px of [-1.25, 1.25]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.65, 10), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }));
        post.position.set(px, 0.18, -1.05); post.castShadow = true; this.setGroup.add(post);
      }
      if (/\b(ice|freeze|melt|glacier|berg|cold)\b/i.test(txt)) {
        const iceMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.25, metalness: 0.1 });
        for (const [ix, iz, sc] of [[-0.85, -3.2, 0.9], [0.85, -3.8, 1.15]]) {
          const floe = new THREE.Mesh(new THREE.CylinderGeometry(0.55 * sc, 0.72 * sc, 0.35 * sc, 6), iceMat);
          floe.position.set(ix, -0.02, iz);
          const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32 * sc, 0.75 * sc, 5), iceMat);
          spire.position.set(ix, 0.32 * sc, iz);
          this.setGroup.add(floe, spire); this.animObjs.push({ kind: "swayPend", obj: floe });
        }
      } else if (/\b(submarine|sub|periscope)\b/i.test(txt)) {
        const sub = new THREE.Group();
        const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.15, 8, 14), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.5 }));
        hull.rotation.z = Math.PI / 2;
        const sail = new THREE.Mesh(makeBevelBox(0.34, 0.42, 0.16, 0.03), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 }));
        sail.position.set(0.05, 0.28, 0);
        sub.add(hull, sail); sub.position.set(0.75, -0.06, -3.5);
        this.setGroup.add(sub); this.animObjs.push({ kind: "swayPend", obj: sub });
      } else if (isNaval) {
        // Indian Naval Armada: 3 sailing galleons/dhows flanking hero + stone harbor beacon fort!
        for (const [bx, bz, sc, sailCol] of [[-1.32, -4.1, 1.0, 0xf97316], [1.28, -4.4, 0.92, 0xfef3c7], [-0.42, -5.8, 0.76, 0xf59e0b]]) {
          const ship = new THREE.Group();
          const hull = new THREE.Mesh(makeBevelBox(1.15, 0.26, 0.42, 0.06), new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.52 }));
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.35, 8), new THREE.MeshStandardMaterial({ color: 0x92400e }));
          mast.position.y = 0.72;
          const sail = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.08, 3), new THREE.MeshStandardMaterial({ color: sailCol, roughness: 0.45 }));
          sail.position.set(0.12, 0.78, 0); sail.scale.set(0.14, 1, 1); sail.rotation.y = Math.PI / 2;
          ship.add(hull, mast, sail); ship.position.set(bx, -0.04, bz); ship.rotation.y = bx < 0 ? 0.32 : -0.32; ship.scale.setScalar(sc);
          this.setGroup.add(ship); this.animObjs.push({ kind: "swayPend", obj: ship });
        }
        const stone = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.65 });
        const beaconTower = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.75, 10), stone);
        beaconTower.position.set(1.95, 0.68, -2.9);
        const fire = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
        fire.position.set(1.95, 1.66, -2.9);
        this.setGroup.add(beaconTower, fire);
      } else {
        const boat = new THREE.Group();
        const hull = new THREE.Mesh(makeBevelBox(1.05, 0.22, 0.40, 0.06), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }));
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.18, 8), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
        mast.position.y = 0.64;
        const sail = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.96, 3), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
        sail.position.set(0.12, 0.68, 0); sail.scale.set(0.12, 1, 1); sail.rotation.y = Math.PI / 2;
        boat.add(hull, mast, sail); boat.position.set(1.18, -0.06, -3.9); boat.rotation.y = -0.35;
        this.setGroup.add(boat); this.animObjs.push({ kind: "swayPend", obj: boat });
      }
    } else {
      // Winding bright cyan Himalayan river through green valley + stone frontier watchtower!
      const river = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 12), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.16, metalness: 0.35 }));
      river.rotation.x = -Math.PI / 2; river.rotation.z = 0.24; river.position.set(0.55, -0.15, -3.6);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.65, 8), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 }));
      tower.position.set(-1.35, 0.70, -2.4);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      beacon.position.set(-1.35, 1.62, -2.4);
      this.setGroup.add(river, tower, beacon);
      for (const [mx, mh, r] of [[-2.4, 3.2, 1.8], [0.2, 4.1, 2.2], [2.8, 2.9, 1.7]]) {
        const pk = new THREE.Mesh(new THREE.ConeGeometry(r, mh, 5), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 }));
        pk.position.set(mx, mh / 2 - 0.2, -5.8);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.42, mh * 0.38, 5), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }));
        cap.position.set(mx, mh * 0.81 - 0.2, -5.8);
        this.setGroup.add(pk, cap);
      }
      for (const tx of [-2.25, 2.15]) this._addStreetTree(tx, -0.1, -2.55, 1.15, false);
    }
  }

  dispose() {
    this._clearGroup(this.setGroup); this._clearGroup(this.actorGroup); this._clearGroup(this.fxGroup);
    if (this.envTex) this.envTex.dispose();
    if (this.composer && this.composer.dispose) this.composer.dispose();
    if (this.renderer) this.renderer.dispose();
  }
}
