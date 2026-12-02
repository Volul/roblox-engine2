import * as THREE from "three";
import { rb } from "./character";

/* ------------------------------------------------------------ utilities */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const mat = (color: number, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...o });

export function B(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  m: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  round = 0
) {
  const g = round > 0 ? rb(w, h, d, round) : new THREE.BoxGeometry(w, h, d);
  const me = new THREE.Mesh(g, m);
  me.position.set(x, y, z);
  me.castShadow = true;
  me.receiveShadow = true;
  parent.add(me);
  return me;
}

export function cyl(
  parent: THREE.Object3D,
  rt: number,
  rb_: number,
  h: number,
  m: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  seg = 16
) {
  const me = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb_, h, seg), m);
  me.position.set(x, y, z);
  me.castShadow = true;
  me.receiveShadow = true;
  parent.add(me);
  return me;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ------------------------------------------------------------ textures */
export const glowTex = canvasTex(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.25, "rgba(255,255,255,0.55)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
});
export const smokeTex = canvasTex(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,0.9)");
  gr.addColorStop(0.6, "rgba(255,255,255,0.35)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
});
export const starTex = canvasTex(128, 128, (g) => {
  g.translate(64, 64);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 60);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 9 : 60;
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
});
export const heartTex = canvasTex(128, 128, (g) => {
  g.fillStyle = "#ff5c8a";
  g.strokeStyle = "#ffd3e0";
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(64, 108);
  g.bezierCurveTo(10, 70, 14, 20, 50, 22);
  g.bezierCurveTo(60, 23, 64, 32, 64, 38);
  g.bezierCurveTo(64, 32, 68, 23, 78, 22);
  g.bezierCurveTo(114, 20, 118, 70, 64, 108);
  g.closePath();
  g.fill();
  g.stroke();
});

export function textTex(text: string, color: string, stroke = "#3a1010", size = 92) {
  return canvasTex(768, 192, (g) => {
    g.font = `800 ${size}px Fredoka, 'Trebuchet MS', sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = 16;
    g.strokeStyle = stroke;
    g.strokeText(text, 384, 100);
    g.fillStyle = color;
    g.fillText(text, 384, 100);
  });
}

const grassTex = (() => {
  const t = canvasTex(128, 128, (g) => {
    g.fillStyle = "#6bb84c";
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "#5aa23e";
    g.lineWidth = 3;
    g.strokeRect(0, 0, 128, 128);
    g.fillStyle = "#5b9f40";
    g.beginPath();
    g.ellipse(64, 70, 26, 21, 0, 0, 7);
    g.fill();
    g.fillStyle = "#7fd05c";
    g.beginPath();
    g.ellipse(64, 63, 25, 20, 0, 0, 7);
    g.fill();
    g.fillStyle = "#93df70";
    g.beginPath();
    g.ellipse(58, 56, 10, 7, -0.5, 0, 7);
    g.fill();
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(220, 220);
  return t;
})();

const cobbleTex = (() => {
  const r = rng(7);
  const t = canvasTex(512, 512, (g) => {
    g.fillStyle = "#6d6a73";
    g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const ox = (y % 2) * 32;
        const v = 140 + Math.floor(r() * 50);
        g.fillStyle = `rgb(${v},${v - 4},${v + 6})`;
        g.beginPath();
        g.roundRect(x * 64 + ox + 3, y * 64 + 3, 58, 58, 14);
        g.fill();
        g.fillStyle = "rgba(255,255,255,0.12)";
        g.beginPath();
        g.roundRect(x * 64 + ox + 8, y * 64 + 7, 30, 14, 7);
        g.fill();
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(7, 7);
  return t;
})();

const brickTex = (() => {
  const r = rng(11);
  const t = canvasTex(256, 256, (g) => {
    g.fillStyle = "#b9b4ac";
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) {
      for (let x = -1; x < 5; x++) {
        const ox = (y % 2) * 32;
        const v = 215 + Math.floor(r() * 40);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(x * 64 + ox + 2, y * 32 + 2, 60, 28);
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
})();

export function brickMat(color: number, rx = 2, ry = 1) {
  const t = brickTex.clone();
  t.needsUpdate = true;
  t.repeat.set(rx, ry);
  return new THREE.MeshStandardMaterial({ color, map: t, roughness: 0.9 });
}

export function signTex(text: string, bg: string, fg: string) {
  return canvasTex(512, 128, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = fg;
    g.lineWidth = 8;
    g.strokeRect(10, 10, 492, 108);
    g.fillStyle = fg;
    g.font = "800 72px Fredoka, 'Trebuchet MS', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 256, 68);
  });
}

/* ------------------------------------------------------------ registry for env-driven emissives */
export const glowMats: THREE.MeshStandardMaterial[] = [];
export const lampGlowMats: THREE.SpriteMaterial[] = [];
const glowMat = (color = 0xffc866) => {
  const m = new THREE.MeshStandardMaterial({
    color: 0x3a3226,
    emissive: color,
    emissiveIntensity: 1,
    roughness: 0.4,
  });
  glowMats.push(m);
  return m;
};
const glowSprite = (parent: THREE.Object3D, x: number, y: number, z: number, size: number, color = 0xffd27a) => {
  const m = new THREE.SpriteMaterial({
    map: glowTex,
    color,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    opacity: 0,
  });
  lampGlowMats.push(m);
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  s.position.set(x, y, z);
  parent.add(s);
  return s;
};

/* ------------------------------------------------------------ building blocks */
export function gable(w: number, d: number, h: number, m: THREE.Material) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  const me = new THREE.Mesh(g, m);
  me.castShadow = true;
  me.receiveShadow = true;
  return me;
}

export interface HouseOpts {
  w: number;
  d: number;
  h: number;
  wall: number;
  roof: number;
  door?: number;
  windows?: number;
  brick?: boolean;
}
export function house(o: HouseOpts) {
  const g = new THREE.Group();
  const wallM = o.brick ? brickMat(o.wall, o.w / 3, o.h / 3) : mat(o.wall, { roughness: 0.85 });
  B(g, o.w, o.h, o.d, wallM, 0, o.h / 2, 0);
  const roofM = mat(o.roof, { roughness: 0.7 });
  const rh = o.w * 0.34;
  const roof = gable(o.w + 1.2, o.d + 1.2, rh, roofM);
  roof.position.y = o.h;
  g.add(roof);
  // chimney
  B(g, 1, 2.6, 1, brickMat(0xa8553f, 1, 2), o.w * 0.28, o.h + rh * 0.6, -o.d * 0.15);
  // door
  const wood = mat(o.door ?? 0x7b4b2a);
  B(g, 2, 3.4, 0.25, wood, 0, 1.7, o.d / 2 + 0.05, 0.05);
  B(g, 0.22, 0.22, 0.2, mat(0xe6c14a, { metalness: 0.7, roughness: 0.3 }), 0.6, 1.7, o.d / 2 + 0.25, 0.05);
  B(g, 2.6, 0.2, 0.9, mat(0xaaa6a0), 0, 0.1, o.d / 2 + 0.5);
  // windows
  const wn = o.windows ?? 2;
  const white = mat(0xf4f1ea);
  for (let i = 0; i < wn; i++) {
    const x = (i - (wn - 1) / 2) * (o.w * 0.55 / Math.max(1, wn - 1 || 1)) * (wn > 1 ? 1 : 0);
    const px = wn === 2 ? (i === 0 ? -o.w * 0.3 : o.w * 0.3) : x;
    B(g, 1.9, 1.9, 0.2, white, px, o.h * 0.58, o.d / 2 + 0.02);
    B(g, 1.55, 1.55, 0.25, glowMat(), px, o.h * 0.58, o.d / 2 + 0.06);
    B(g, 0.12, 1.6, 0.3, white, px, o.h * 0.58, o.d / 2 + 0.09);
    B(g, 1.6, 0.12, 0.3, white, px, o.h * 0.58, o.d / 2 + 0.09);
  }
  return g;
}

function faceCenter(g: THREE.Object3D) {
  g.rotation.y = Math.atan2(-g.position.x, -g.position.z);
}

export function tree(r: () => number, big = 1) {
  const g = new THREE.Group();
  const h = (4 + r() * 3) * big;
  cyl(g, 0.45 * big, 0.65 * big, h, mat(0x7b4f2e), 0, h / 2, 0, 8);
  const leaf = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(0.27 + r() * 0.05, 0.5, 0.33 + r() * 0.06),
    flatShading: true,
    roughness: 0.9,
  });
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry((2.6 - i * 0.55) * big, 1), leaf);
    s.position.set((r() - 0.5) * 0.6, h + i * 1.5 * big - 0.3, (r() - 0.5) * 0.6);
    s.castShadow = true;
    g.add(s);
  }
  return g;
}

/* ------------------------------------------------------------ famous set pieces */
export function makeWell() {
  const g = new THREE.Group();
  const stone = brickMat(0xb7b2ad, 6, 1);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.1, 1.5, 28, 1, true), stone);
  ring.position.y = 0.75;
  ring.castShadow = ring.receiveShadow = true;
  (ring.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  g.add(ring);
  cyl(g, 2.35, 2.35, 0.22, mat(0xc9c4bd), 0, 1.58, 0, 28);
  const inner = cyl(g, 1.75, 1.75, 0.2, mat(0x222222), 0, 1.3, 0, 28);
  inner.castShadow = false;
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x1b5f9a,
    emissive: 0x2a8bff,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.7, 28), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 1.42;
  g.add(water);
  const wood = mat(0x7b4b2a);
  B(g, 0.32, 4.2, 0.32, wood, -2.05, 3.5, 0, 0.05);
  B(g, 0.32, 4.2, 0.32, wood, 2.05, 3.5, 0, 0.05);
  B(g, 4.6, 0.3, 0.3, wood, 0, 5.4, 0, 0.05);
  const roof = gable(5.2, 3.8, 1.8, mat(0x9c3d2f));
  roof.rotation.y = Math.PI / 2;
  roof.position.y = 5.5;
  g.add(roof);
  // rope & bucket
  cyl(g, 0.04, 0.04, 2.2, mat(0xd8c9a0), 0, 4.2, 0, 6);
  const bucket = cyl(g, 0.42, 0.34, 0.6, mat(0x8a5a3c), 0, 3, 0, 12);
  bucket.name = "bucket";
  cyl(g, 0.18, 0.18, 4.6, mat(0x6a4020), 0, 5.4, 0, 8).rotation.z = Math.PI / 2;
  return { group: g, waterMat };
}

export function makeLamp() {
  const g = new THREE.Group();
  const iron = mat(0x25252d, { metalness: 0.5, roughness: 0.4 });
  cyl(g, 0.22, 0.28, 5.4, iron, 0, 2.7, 0, 8);
  cyl(g, 0.5, 0.5, 0.35, iron, 0, 0.18, 0, 8);
  B(g, 0.9, 1.1, 0.9, glowMat(0xffd27a), 0, 5.9, 0, 0.1);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.8, 0.6, 4), iron);
  cap.position.y = 6.75;
  cap.rotation.y = Math.PI / 4;
  cap.castShadow = true;
  g.add(cap);
  glowSprite(g, 0, 5.9, 0, 7);
  return g;
}

export function makeBench() {
  const g = new THREE.Group();
  const wood = mat(0x9a6a3c);
  const iron = mat(0x2b2b33, { metalness: 0.5 });
  B(g, 5.4, 0.2, 1.5, wood, 0, 1.0, 0, 0.05);
  B(g, 5.4, 1.2, 0.18, wood, 0, 1.75, -0.7, 0.05);
  [-2.4, 2.4].forEach((x) => {
    B(g, 0.2, 1.0, 1.5, iron, x, 0.5, 0, 0.04);
    B(g, 0.2, 1.8, 0.2, iron, x, 1.3, -0.7, 0.04);
    B(g, 0.2, 0.2, 1.5, iron, x, 1.5, 0, 0.04);
  });
  return g;
}

export function makeBakery() {
  const g = house({ w: 11, d: 8, h: 5.5, wall: 0xf2dcb0, roof: 0xb5503a, door: 0x6b3a22, windows: 0 });
  // big shop windows
  const white = mat(0xf4f1ea);
  [-3.4, 3.4].forEach((x) => {
    B(g, 3.2, 2.6, 0.2, white, x, 2.3, 4.02);
    B(g, 2.8, 2.2, 0.25, glowMat(0xffc866), x, 2.3, 4.06);
  });
  // awning
  for (let i = 0; i < 6; i++) {
    const s = B(g, 1.84, 0.14, 2.4, mat(i % 2 ? 0xfafafa : 0xd9433b), -4.6 + i * 1.84, 3.9, 5.1);
    s.rotation.x = 0.3;
  }
  // sign
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(5.4, 1.2, 0.25),
    [mat(0x5a3a22), mat(0x5a3a22), mat(0x5a3a22), mat(0x5a3a22), new THREE.MeshStandardMaterial({ map: signTex("BAKERY", "#7a4a28", "#ffe2a0") }), mat(0x5a3a22)]
  );
  sign.position.set(0, 4.85, 4.15);
  sign.castShadow = true;
  g.add(sign);
  // bread crates
  const crate = mat(0xa8763e);
  B(g, 1.4, 0.8, 1.0, crate, -4.3, 0.4, 5.8, 0.05);
  [-0.35, 0.35].forEach((x) => {
    const loaf = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.45, 4, 8), mat(0xd9993f));
    loaf.rotation.z = Math.PI / 2;
    loaf.position.set(-4.3 + x, 0.95, 5.8);
    g.add(loaf);
  });
  return g;
}

function makeOven() {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({
    color: 0xffc933,
    metalness: 0.95,
    roughness: 0.22,
    emissive: 0xaa6a00,
    emissiveIntensity: 0.35,
  });
  B(g, 3.6, 2.8, 2.6, gold, 0, 1.4, 0, 0.25);
  B(g, 3.9, 0.35, 2.9, gold, 0, 2.95, 0, 0.12);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), gold);
  dome.position.set(0, 3.05, 0);
  dome.scale.set(1.1, 0.8, 0.9);
  dome.castShadow = true;
  g.add(dome);
  cyl(g, 0.34, 0.4, 2.0, gold, 1.0, 4.4, -0.5, 14);
  B(g, 2.0, 1.4, 0.2, mat(0x2a1208), 0, 1.5, 1.32, 0.08);
  const fire = new THREE.MeshStandardMaterial({ color: 0x331100, emissive: 0xff8a1f, emissiveIntensity: 2.2 });
  B(g, 1.6, 1.0, 0.22, fire, 0, 1.45, 1.4, 0.06);
  B(g, 0.2, 0.2, 0.2, gold, -0.8, 2.3, 1.45, 0.05);
  return g;
}

function makeMayorHouse() {
  const g = house({ w: 13, d: 9, h: 7, wall: 0xf6e7c2, roof: 0x3d5a8a, door: 0x2f3f66, windows: 2 });
  const col = mat(0xfbf8f0, { roughness: 0.6 });
  [-2.6, 2.6].forEach((x) => {
    cyl(g, 0.34, 0.38, 5.2, col, x, 2.6, 5.4, 14);
    B(g, 1, 0.3, 1, col, x, 5.3, 5.4);
    B(g, 1, 0.3, 1, col, x, 0.15, 5.4);
  });
  B(g, 7, 0.4, 2.4, col, 0, 5.6, 5.0);
  B(g, 7.4, 0.3, 3.0, mat(0xb7b2ad), 0, 0.15, 5.0);
  // flag
  cyl(g, 0.07, 0.07, 3.5, mat(0x555555), 4.8, 9.2, 0, 6);
  B(g, 1.6, 1.0, 0.05, mat(0xd8b24a), 5.6, 10.4, 0);
  return g;
}

export function makeChurch() {
  const g = new THREE.Group();
  const wall = brickMat(0xe9e2d4, 5, 3);
  B(g, 14, 8.5, 16, wall, 0, 4.25, 0);
  const roof = gable(15.4, 17, 5, mat(0x5b5f77));
  roof.position.y = 8.5;
  g.add(roof);
  // tower
  B(g, 5.4, 15, 5.4, brickMat(0xe2dac8, 2, 5), 0, 7.5, 6.2);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(4.1, 7, 4), mat(0x4b5068));
  spire.position.set(0, 18.5, 6.2);
  spire.rotation.y = Math.PI / 4;
  spire.castShadow = true;
  g.add(spire);
  const gold = mat(0xe6c14a, { metalness: 0.7, roughness: 0.3 });
  B(g, 0.3, 2.2, 0.3, gold, 0, 22.9, 6.2);
  B(g, 1.3, 0.3, 0.3, gold, 0, 23.1, 6.2);
  // door
  B(g, 3.4, 4.6, 0.3, mat(0x5a3418), 0, 2.3, 8.95, 0.1);
  const arch = cyl(g, 1.7, 1.7, 0.3, mat(0x5a3418), 0, 4.6, 8.95, 20);
  arch.rotation.x = Math.PI / 2;
  // windows
  [-4.5, 4.5].forEach((x) => {
    B(g, 1.6, 3.4, 0.25, glowMat(0x9ad0ff), x, 4.3, 8.05);
  });
  [-4, 0, 4].forEach((z) => {
    B(g, 0.25, 3, 1.4, glowMat(0xffb36b), 7.02, 4.6, z);
    B(g, 0.25, 3, 1.4, glowMat(0xffb36b), -7.02, 4.6, z);
  });
  B(g, 2, 2.4, 0.3, glowMat(0xffc866), 0, 11.5, 9.0);
  // steps (k=0 nearest door, tallest)
  const st = mat(0xbdb8b0);
  for (let k = 0; k < 3; k++) {
    const h = 0.35 * (3 - k);
    B(g, 7, h, 1.4, st, 0, h / 2, 8.7 + k * 1.4);
  }
  return g;
}

function makePipHouse() {
  const g = new THREE.Group();
  const W = 9,
    D = 7,
    H = 5;
  const wallM = mat(0xf0b9a0, { roughness: 0.9 });
  const inner = mat(0xf7e6c8, { roughness: 0.95 });
  // floor
  B(g, W, 0.2, D, mat(0xa8763e), 0, 0.1, 0);
  // back/left/right
  B(g, W, H, 0.4, wallM, 0, H / 2, -D / 2);
  B(g, 0.4, H, D, wallM, -W / 2, H / 2, 0);
  B(g, 0.4, H, D, wallM, W / 2, H / 2, 0);
  // inner paneling for lighter interior
  B(g, W - 0.5, H - 0.2, 0.05, inner, 0, H / 2, -D / 2 + 0.22);
  B(g, 0.05, H - 0.2, D - 0.5, inner, -W / 2 + 0.22, H / 2, 0);
  B(g, 0.05, H - 0.2, D - 0.5, inner, W / 2 - 0.22, H / 2, 0);
  // front wall around window (opening x:-1.9..1.9, y:1.2..3.9)
  const fz = D / 2;
  const sideW = (W - 3.8) / 2;
  B(g, sideW, H, 0.4, wallM, -(1.9 + sideW / 2), H / 2, fz);
  B(g, sideW, H, 0.4, wallM, 1.9 + sideW / 2, H / 2, fz);
  B(g, 3.8, 1.2, 0.4, wallM, 0, 0.6, fz);
  B(g, 3.8, H - 3.9, 0.4, wallM, 0, 3.9 + (H - 3.9) / 2, fz);
  // frame
  const white = mat(0xfaf6ee);
  B(g, 4.2, 0.2, 0.7, white, 0, 1.15, fz + 0.1);
  B(g, 0.2, 2.9, 0.5, white, -1.95, 2.55, fz + 0.1);
  B(g, 0.2, 2.9, 0.5, white, 1.95, 2.55, fz + 0.1);
  B(g, 4.2, 0.2, 0.5, white, 0, 4.0, fz + 0.1);
  // shutters (open)
  const sh = mat(0x4f8f82);
  const s1 = B(g, 0.14, 2.7, 1.5, sh, -2.5, 2.55, fz + 0.9);
  const s2 = B(g, 0.14, 2.7, 1.5, sh, 2.5, 2.55, fz + 0.9);
  s1.rotation.y = 0.35;
  s2.rotation.y = -0.35;
  // door on the side of the front (small, to the right of window)
  B(g, 1.6, 3.2, 0.3, mat(0x6a8aa8), 3.45, 1.6, fz + 0.1);
  // roof
  const roof = gable(W + 1.4, D + 1.2, 3.2, mat(0x6a4c93));
  roof.position.y = H;
  g.add(roof);
  B(g, 0.9, 2.2, 0.9, brickMat(0xa8553f, 1, 2), -2.5, H + 2.4, -1.2);
  // interior: bed (along z, head at back)
  const bedX = 0.5;
  B(g, 2.8, 0.55, 3.8, mat(0xc89a62), bedX, 0.45, -0.2, 0.05);
  B(g, 2.8, 1.5, 0.2, mat(0xc89a62), bedX, 1.0, -2.2, 0.05);
  B(g, 2.8, 0.9, 0.2, mat(0xc89a62), bedX, 0.7, 1.7, 0.05);
  B(g, 2.6, 0.4, 3.5, mat(0xf4f6ff), bedX, 0.92, -0.2, 0.12);
  B(g, 1.8, 0.34, 1.0, mat(0xffffff), bedX, 1.26, -1.35, 0.14);
  // blanket pile at foot
  // nightstand + lamp
  B(g, 1.1, 1.0, 1.1, mat(0xa8763e), -1.9, 0.6, -2.3, 0.05);
  B(g, 0.5, 0.5, 0.5, glowMat(0xffd89a), -1.9, 1.45, -2.3, 0.15);
  cyl(g, 0.2, 0.3, 0.3, mat(0x7a5a8a), -1.9, 1.2, -2.3, 10);
  glowSprite(g, -1.9, 1.5, -2.3, 3.2, 0xffc27a);
  // rug
  const rug = cyl(g, 1.9, 1.9, 0.04, mat(0x6fbf9a), 2.2, 0.22, 0.4, 24);
  rug.castShadow = false;
  // picture on back wall
  B(g, 1.6, 1.2, 0.08, mat(0x5a3a22), 2.6, 3.2, -D / 2 + 0.3);
  B(g, 1.3, 0.9, 0.1, mat(0xffd89a), 2.6, 3.2, -D / 2 + 0.31);
  // teddy
  const ted = mat(0xb27a4a);
  B(g, 0.6, 0.55, 0.45, ted, -0.6, 1.4, -0.1, 0.15);
  B(g, 0.46, 0.42, 0.4, ted, -0.6, 1.85, -0.1, 0.15);
  return g;
}

/* ---------------- props */
export interface Jar {
  group: THREE.Group;
  candles: THREE.Object3D[];
  glow: THREE.Sprite;
}
export function makeJar(): Jar {
  const g = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({
    color: 0xcfe8ff,
    transparent: true,
    opacity: 0.28,
    roughness: 0.05,
    metalness: 0.1,
    depthWrite: false,
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.8, 20, 1, true), glass);
  body.position.y = 0.9;
  g.add(body);
  const base = cyl(g, 0.85, 0.85, 0.08, glass, 0, 0.04, 0, 20);
  base.castShadow = false;
  const lid = cyl(g, 0.9, 0.9, 0.18, mat(0xe6c14a, { metalness: 0.2, roughness: 0.4, emissive: 0x6a4a10 }), 0, 1.9, 0, 20);
  lid.name = "lid";
  const cols = [0xff8fb3, 0xffd23f, 0x7fd6ff, 0xa6e88a, 0xffa86b, 0xc9a6ff, 0xff6b6b, 0xfff0a8, 0x8affd6, 0xffb3e6, 0xf4f4f4];
  const r = rng(5);
  const candles: THREE.Object3D[] = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + r() * 0.5;
    const rad = i === 10 ? 0.15 : 0.15 + r() * 0.42;
    const h = 0.9 + r() * 0.35;
    const cg = new THREE.Group();
    cyl(cg, 0.1, 0.1, h, mat(cols[i], { roughness: 0.5 }), 0, h / 2, 0, 8).castShadow = false;
    cyl(cg, 0.015, 0.015, 0.1, mat(0x222222), 0, h + 0.05, 0, 4).castShadow = false;
    cg.position.set(Math.cos(a) * rad, 0.08, Math.sin(a) * rad);
    cg.rotation.set((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5);
    g.add(cg);
    candles.push(cg);
  }
  const glowM = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffd27a,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    opacity: 0.0,
  });
  const glow = new THREE.Sprite(glowM);
  glow.position.y = 1.0;
  glow.scale.set(4, 4, 1);
  g.add(glow);
  return { group: g, candles, glow };
}

export interface Cupcake {
  group: THREE.Group;
  flame: THREE.Group;
  candle: THREE.Group;
}
export function makeCupcake(): Cupcake {
  const g = new THREE.Group();
  cyl(g, 0.9, 0.9, 0.08, mat(0xf4f4f4), 0, 0.04, 0, 20); // plate
  cyl(g, 0.6, 0.42, 0.5, mat(0xff9fc6), 0, 0.33, 0, 14); // wrapper
  const frost = mat(0xfff4e6, { roughness: 0.5 });
  [0.52, 0.76].forEach((y, i) => {
    const t = new THREE.Mesh(new THREE.SphereGeometry(0.52 - i * 0.14, 14, 10), frost);
    t.position.y = y;
    t.scale.y = 0.65;
    t.castShadow = true;
    g.add(t);
  });
  const candle = new THREE.Group();
  cyl(candle, 0.06, 0.06, 0.55, mat(0x7fd6ff), 0, 0.28, 0, 8);
  candle.position.y = 0.95;
  g.add(candle);
  const flame = new THREE.Group();
  const fm = new THREE.MeshBasicMaterial({ color: 0xffb02e });
  const fl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), fm);
  fl.scale.y = 1.8;
  flame.add(fl);
  const gs = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color: 0xffb040, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.9 })
  );
  gs.scale.set(1.3, 1.3, 1);
  flame.add(gs);
  flame.position.y = 0.66;
  candle.add(flame);
  return { group: g, flame, candle };
}

export function makePony() {
  const g = new THREE.Group();
  const white = mat(0xfaf6f0, { roughness: 0.6 });
  const pink = mat(0xff7fb8, { roughness: 0.5 });
  const hoof = mat(0xe8a6c4);
  B(g, 1.0, 1.15, 2.6, white, 0, 2.0, 0, 0.3);
  const legs: THREE.Group[] = [];
  [
    [-0.32, 0.95],
    [0.32, 0.95],
    [-0.32, -0.95],
    [0.32, -0.95],
  ].forEach(([x, z]) => {
    const p = new THREE.Group();
    p.position.set(x, 1.55, z);
    B(p, 0.34, 1.4, 0.34, white, 0, -0.7, 0, 0.1);
    B(p, 0.38, 0.22, 0.38, hoof, 0, -1.4, 0, 0.06);
    g.add(p);
    legs.push(p);
  });
  const neck = new THREE.Group();
  neck.position.set(0, 2.4, 1.0);
  neck.rotation.x = -0.5;
  B(neck, 0.5, 1.3, 0.6, white, 0, 0.5, 0, 0.18);
  const head = new THREE.Group();
  head.position.set(0, 1.15, 0.05);
  B(head, 0.55, 0.6, 0.9, white, 0, 0.1, 0.2, 0.2);
  B(head, 0.42, 0.42, 0.45, mat(0xffd9e6), 0, -0.02, 0.62, 0.15);
  B(head, 0.1, 0.1, 0.02, mat(0x222222), -0.23, 0.2, 0.42);
  B(head, 0.1, 0.1, 0.02, mat(0x222222), 0.23, 0.2, 0.42);
  const e1 = B(head, 0.16, 0.34, 0.1, white, -0.17, 0.5, 0.0, 0.05);
  const e2 = B(head, 0.16, 0.34, 0.1, white, 0.17, 0.5, 0.0, 0.05);
  e1.rotation.z = 0.2;
  e2.rotation.z = -0.2;
  neck.add(head);
  // mane
  for (let i = 0; i < 4; i++) B(neck, 0.18, 0.4, 0.4, pink, 0, 0.9 - i * 0.28, -0.35, 0.06);
  B(neck, 0.2, 0.5, 0.55, pink, 0, 1.55, 0.1, 0.06);
  g.add(neck);
  // tail
  const tail = new THREE.Group();
  tail.position.set(0, 2.4, -1.25);
  [0, 1, 2].forEach((i) => B(tail, 0.28, 0.5, 0.3, pink, 0, -i * 0.42, -i * 0.12, 0.08));
  g.add(tail);
  g.userData = { legs, head: neck, tail };
  // sparkly horn! (it's a wish pony)
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 8), mat(0xffd84a, { metalness: 0.8, roughness: 0.3 }));
  horn.position.set(0, 0.62, 0.35);
  head.add(horn);
  return g;
}

export function makePencil() {
  const g = new THREE.Group();
  cyl(g, 0.2, 0.2, 2.0, mat(0xffd23f, { roughness: 0.4 }), 0, 0, 0, 6);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.45, 6), mat(0xe8c79a));
  tip.position.y = 1.22;
  g.add(tip);
  const lead = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.17, 6), mat(0x222222));
  lead.position.y = 1.5;
  g.add(lead);
  cyl(g, 0.21, 0.21, 0.22, mat(0xc0c8d0, { metalness: 0.8, roughness: 0.3 }), 0, -1.05, 0, 6);
  cyl(g, 0.2, 0.2, 0.25, mat(0xff8fb3), 0, -1.27, 0, 6);
  g.rotation.z = -0.5;
  const w = new THREE.Group();
  w.add(g);
  return w;
}

export function makeKite() {
  const g = new THREE.Group();
  const mk = (pts: number[][], color: number, z = 0) => {
    const s = new THREE.Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.7 }));
    m.position.z = z;
    m.castShadow = true;
    g.add(m);
  };
  mk([[0, 1.3], [-0.9, 0.2], [0, 0], [0.9, 0.2]], 0xff5a5a);
  mk([[0, 0], [-0.9, 0.2], [0, -1.1], [0.9, 0.2]], 0x3fa3ff, 0.005);
  mk([[0, 0], [0, 0.0001], [-0.45, 0.1], [0, 0.65]], 0xffd23f, 0.01);
  const tail: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.04), mat(i % 2 ? 0xffd23f : 0xff5a5a));
    g.add(b);
    tail.push(b);
  }
  g.userData = { tail };
  return g;
}

export function makeSandwich() {
  const g = new THREE.Group();
  const bread = mat(0xe3b56d, { roughness: 0.8 });
  B(g, 1.6, 0.3, 1.5, bread, 0, 0, 0, 0.12);
  B(g, 1.7, 0.1, 1.6, mat(0x72c24f), 0, 0.2, 0, 0.04);
  const cheese = B(g, 1.3, 0.1, 1.3, mat(0xffd54a), 0, 0.3, 0);
  cheese.rotation.y = Math.PI / 4;
  cyl(g, 0.55, 0.55, 0.1, mat(0xe5483f), 0.1, 0.4, 0, 14);
  B(g, 1.55, 0.14, 1.45, mat(0xf2a0a8), 0, 0.5, 0, 0.05);
  B(g, 1.6, 0.34, 1.5, bread, 0, 0.74, 0, 0.14);
  return g;
}

export function makeBasket() {
  const g = new THREE.Group();
  const wick = mat(0xb98a4e, { roughness: 1 });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.85, 0.8, 20, 1, true), wick);
  wall.material.side = THREE.DoubleSide;
  wall.position.y = 0.4;
  wall.castShadow = true;
  g.add(wall);
  cyl(g, 0.85, 0.85, 0.06, wick, 0, 0.03, 0, 20);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.07, 8, 24), mat(0x8a6232));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.8;
  g.add(rim);
  for (let i = 0; i < 4; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.97, 0.025, 6, 24), mat(0x8a6232));
    t.rotation.x = Math.PI / 2;
    t.position.y = 0.15 + i * 0.18;
    g.add(t);
  }
  // blanket
  B(g, 1.5, 0.3, 0.95, mat(0xbfe0ff), 0, 0.72, -0.1, 0.1);
  // baby
  const skin = mat(0xf6d2ae, { roughness: 0.7 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 14), skin);
  head.position.set(0, 1.1, 0.12);
  head.castShadow = true;
  g.add(head);
  const bonnet = new THREE.Mesh(new THREE.SphereGeometry(0.43, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), mat(0xffffff));
  bonnet.position.copy(head.position);
  bonnet.position.y += 0.02;
  bonnet.rotation.x = -0.3;
  g.add(bonnet);
  [-0.14, 0.14].forEach((x) => {
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.02), mat(0x2a1a14));
    e.position.set(x, 1.1, 0.5);
    g.add(e);
  });
  const cheek = mat(0xff9fa8);
  [-0.24, 0.24].forEach((x) => {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), cheek);
    c.position.set(x, 1.02, 0.47);
    g.add(c);
  });
  // tiny note
  const note = B(g, 0.45, 0.02, 0.35, mat(0xfff4d6), 0.55, 0.77, 0.45);
  note.rotation.y = 0.5;
  return g;
}

function makeBedroom() {
  const g = new THREE.Group();
  const floor = mat(0xb5834d, { roughness: 0.7 });
  B(g, 15, 0.3, 13, floor, 0, -0.15, 0);
  const wallM = mat(0xdcc0e6, { roughness: 0.95 });
  B(g, 15, 8, 0.4, wallM, 0, 4, -6.4);
  B(g, 0.4, 8, 13, wallM, -7.3, 4, 0);
  B(g, 0.4, 8, 13, wallM, 7.3, 4, 0);
  B(g, 14.6, 0.5, 0.2, mat(0xf4f1ea), 0, 0.25, -6.15);
  // window w/ moonlight
  const frame = mat(0xf4f1ea);
  B(g, 3.6, 3.8, 0.2, frame, -2.2, 4.4, -6.15);
  const moonWin = new THREE.MeshStandardMaterial({ color: 0x0a1030, emissive: 0x6f8bff, emissiveIntensity: 0.9 });
  B(g, 3.2, 3.4, 0.22, moonWin, -2.2, 4.4, -6.1);
  B(g, 0.12, 3.4, 0.3, frame, -2.2, 4.4, -6.0);
  B(g, 3.2, 0.12, 0.3, frame, -2.2, 4.4, -6.0);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: 0xfff8d8 }));
  moon.position.set(-1.5, 5.0, -5.97);
  g.add(moon);
  // curtains
  B(g, 0.8, 4.2, 0.3, mat(0xe07a8a), -4.4, 4.3, -5.9, 0.1);
  B(g, 0.8, 4.2, 0.3, mat(0xe07a8a), 0.0, 4.3, -5.9, 0.1);
  // bed (left)
  const bedFrame = mat(0x8a5a3c);
  B(g, 4.4, 0.8, 6.2, bedFrame, -4.6, 0.6, -3.0, 0.08);
  B(g, 4.4, 2.2, 0.3, bedFrame, -4.6, 1.5, -6.0, 0.08);
  B(g, 4.0, 0.6, 5.8, mat(0xf4f6ff), -4.6, 1.2, -3.0, 0.2);
  B(g, 3.0, 0.5, 1.4, mat(0xffffff), -4.6, 1.7, -5.2, 0.2);
  B(g, 4.1, 0.5, 3.4, mat(0x5b7fd6), -4.6, 1.55, -2.0, 0.2);
  // nightstand (right side of hero, screen right)
  B(g, 2.4, 2.2, 2.0, mat(0x9a6a3c), 4.4, 1.1, -2.2, 0.08);
  B(g, 2.0, 0.08, 0.04, mat(0x5a3a22), 4.4, 1.5, -1.17);
  B(g, 0.3, 0.3, 0.12, mat(0xe6c14a, { metalness: 0.8 }), 4.4, 1.5, -1.14, 0.05);
  // lamp on nightstand
  cyl(g, 0.3, 0.4, 0.3, mat(0x7a5a8a), 5.2, 2.35, -2.8, 10);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 0.8, 12, 1, true), glowMat(0xffc27a));
  shade.material.side = THREE.DoubleSide;
  shade.position.set(5.2, 3.0, -2.8);
  g.add(shade);
  glowSprite(g, 5.2, 3.0, -2.8, 5, 0xffb05a);
  // rug
  const rug = cyl(g, 3.2, 3.2, 0.05, mat(0x6fbf9a), 0.4, 0.03, 0.5, 28);
  rug.castShadow = false;
  const rug2 = cyl(g, 2.2, 2.2, 0.06, mat(0xf4d27a), 0.4, 0.04, 0.5, 28);
  rug2.castShadow = false;
  // shelf with books
  B(g, 4, 0.2, 1, mat(0x8a5a3c), 3.5, 5.5, -5.8);
  [0xd9433b, 0x3fa3d9, 0xffd23f, 0x4caf6a, 0x9b6ad9, 0xff8a4a].forEach((c, i) => {
    B(g, 0.4, 1.0 + (i % 3) * 0.2, 0.7, mat(c), 2.1 + i * 0.5, 6.1 + (i % 3) * 0.1, -5.8, 0.03);
  });
  // poster
  B(g, 1.8, 2.4, 0.08, mat(0xfff4d6), -6.9, 4.6, -2).rotation.y = Math.PI / 2;
  B(g, 0.9, 0.9, 0.1, mat(0xff6b9a), -6.8, 4.9, -2, 0.1);
  return g;
}

/* ------------------------------------------------------------ world */
export interface World {
  scene: THREE.Scene;
  well: THREE.Group;
  wellWater: THREE.MeshStandardMaterial;
  bakery: THREE.Group;
  church: THREE.Group;
  mayor: THREE.Group;
  pipHouse: THREE.Group;
  bench: THREE.Group;
  lampMain: THREE.Group;
  bedroom: THREE.Group;
  oven: THREE.Group;
  pony: THREE.Group;
  basket: THREE.Group;
  pencil: THREE.Group;
  kite: THREE.Group;
  sandwich: THREE.Group;
  jarBed: Jar;
  jarHeld: Jar;
  cupcake: Cupcake;
  skyMat: THREE.ShaderMaterial;
  sky: THREE.Mesh;
  stars: THREE.Points;
  moonMesh: THREE.Group;
  sunGlow: THREE.Sprite;
  beam: THREE.Mesh;
  rings: THREE.Mesh[];
  motes: THREE.Points;
  snow: THREE.Points;
  freeShoe: THREE.Mesh;
  lanternBasket: THREE.Group;
  hideable: THREE.Object3D[];
}

export function buildWorld(scene: THREE.Scene): World {
  const r = rng(42);

  // ground
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // plaza
  const plaza = new THREE.Mesh(
    new THREE.CircleGeometry(14, 72),
    new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.9 })
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.03;
  plaza.receiveShadow = true;
  scene.add(plaza);
  const ringEdge = new THREE.Mesh(new THREE.RingGeometry(13.9, 14.7, 72), mat(0xcfc8bb));
  ringEdge.rotation.x = -Math.PI / 2;
  ringEdge.position.y = 0.04;
  ringEdge.receiveShadow = true;
  scene.add(ringEdge);

  // paths
  const pathM = mat(0xcdb592, { roughness: 1 });
  const path = (a: number[], b: number[], w: number) => {
    const dx = b[0] - a[0],
      dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, len), pathM);
    p.rotation.x = -Math.PI / 2;
    const gp = new THREE.Group();
    gp.position.set((a[0] + b[0]) / 2, 0.02, (a[1] + b[1]) / 2);
    gp.rotation.y = Math.atan2(dx, dz);
    gp.add(p);
    p.receiveShadow = true;
    scene.add(gp);
  };
  path([0, -14], [0, -19], 6);
  path([-14, 1], [-19, 2.5], 5);
  path([14, -1], [19, -3.5], 5);
  path([2, 14], [3, 24], 4.5);
  path([-14, 14], [-40, 40], 4);

  // well
  const wellB = makeWell();
  scene.add(wellB.group);

  // buildings
  const bakery = makeBakery();
  bakery.position.set(-21, 0, 3);
  faceCenter(bakery);
  scene.add(bakery);

  const church = makeChurch();
  church.position.set(0, 0, -28);
  faceCenter(church);
  scene.add(church);

  const mayor = makeMayorHouse();
  mayor.position.set(21, 0, -5);
  faceCenter(mayor);
  scene.add(mayor);

  const pipHouse = makePipHouse();
  pipHouse.position.set(3, 0, 21);
  faceCenter(pipHouse);
  scene.add(pipHouse);

  // generic houses
  const palette = [
    [0xe8a6a0, 0x8a3d3d],
    [0xa6c8e8, 0x3d5a8a],
    [0xf0d98a, 0x8a6a3d],
    [0xb4e0b0, 0x3d6a4a],
    [0xd9b4e8, 0x5a3d8a],
    [0xf2c9a0, 0x7a4a2a],
  ];
  [35, 125, 228, 258, 322].forEach((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const rad = 32 + (i % 2) * 5;
    const [w, ro] = palette[i % palette.length];
    const h = house({ w: 8 + (i % 3), d: 7, h: 4.6, wall: w, roof: ro, windows: 2 });
    h.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad);
    faceCenter(h);
    scene.add(h);
  });

  // lamps & bench
  const lampMain = makeLamp();
  lampMain.position.set(7.6, 0, 8.8);
  scene.add(lampMain);
  [
    [-9.5, 6.5],
    [12, -11],
    [-10, 15],
    [7, -11],
  ].forEach(([x, z]) => {
    const l = makeLamp();
    l.position.set(x, 0, z);
    scene.add(l);
  });
  const bench = makeBench();
  bench.position.set(-10.5, 0, -9.5);
  faceCenter(bench);
  scene.add(bench);
  const lampBench = makeLamp();
  bench.add(lampBench);
  lampBench.position.set(3.9, 0, -0.6);
  const bench2 = makeBench();
  bench2.position.set(9.5, 0, 9);
  faceCenter(bench2);
  scene.add(bench2);

  // trees
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2;
    const rad = 38 + r() * 90;
    const t = tree(r, 1 + r() * 0.5);
    t.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad);
    scene.add(t);
  }
  [
    [-18, -17],
    [12, -14],
    [-25, 14],
    [15, 14],
    [-26, -12],
    [27, 8],
    [16, 32],
    [14, 29],
  ].forEach(([x, z]) => {
    const t = tree(r, 1.05);
    t.position.set(x, 0, z);
    scene.add(t);
  });

  // flowers
  {
    const fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 6, 6), new THREE.MeshStandardMaterial({ roughness: 0.8 }), 220);
    const m4 = new THREE.Matrix4();
    const cols = [0xff6b9a, 0xffd23f, 0xffffff, 0xff8a4a, 0xb48cff];
    for (let i = 0; i < 220; i++) {
      const a = r() * Math.PI * 2;
      const rad = 15.5 + r() * 14;
      m4.makeTranslation(Math.cos(a) * rad, 0.25, Math.sin(a) * rad);
      fl.setMatrixAt(i, m4);
      fl.setColorAt(i, new THREE.Color(cols[i % cols.length]));
    }
    scene.add(fl);
  }

  // mountains
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + r() * 0.3;
    const rad = 260 + r() * 40;
    const h = 60 + r() * 70;
    const m = new THREE.Mesh(
      new THREE.ConeGeometry(50 + r() * 40, h, 6),
      new THREE.MeshStandardMaterial({ color: 0x5b6d93, flatShading: true, roughness: 1 })
    );
    m.position.set(Math.cos(a) * rad, h / 2 - 2, Math.sin(a) * rad);
    scene.add(m);
  }

  // sky
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { top: { value: new THREE.Color(0x4a5a9a) }, bottom: { value: new THREE.Color(0xffb27a) } },
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vP;
      void main(){ float h = clamp(vP.y*1.5+0.05,0.0,1.0); vec3 c = mix(bottom, top, pow(h,0.65)); gl_FragColor = vec4(c,1.0);
      #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), skyMat);
  sky.renderOrder = -10;
  scene.add(sky);

  const sr = rng(99);
  const sp = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) {
    const u = sr() * Math.PI * 2;
    const v = 0.08 + sr() * 0.92;
    const rr = 650;
    const s = Math.sqrt(1 - v * v);
    sp[i * 3] = Math.cos(u) * s * rr;
    sp[i * 3 + 1] = v * rr;
    sp[i * 3 + 2] = Math.sin(u) * s * rr;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(
    sg,
    new THREE.PointsMaterial({ color: 0xffffff, size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })
  );
  scene.add(stars);

  const moonMesh = new THREE.Group();
  moonMesh.add(new THREE.Mesh(new THREE.SphereGeometry(18, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff5d6, fog: false })));
  const mg = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color: 0xbcd0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.8 })
  );
  mg.scale.set(130, 130, 1);
  moonMesh.add(mg);
  moonMesh.position.set(-180, 260, -520);
  scene.add(moonMesh);

  const sunGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color: 0xffa860, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.8 })
  );
  sunGlow.scale.set(420, 420, 1);
  sunGlow.position.set(420, 70, 380);
  scene.add(sunGlow);

  // ---- event props
  const oven = makeOven();
  scene.add(oven);
  const pony = makePony();
  scene.add(pony);
  const pencil = makePencil();
  const kite = makeKite();
  const sandwich = makeSandwich();
  scene.add(pencil, kite, sandwich);
  const basket = makeBasket();
  church.add(basket);
  basket.position.set(0, 1.05, 8.7);
  const lanternBasket = new THREE.Group();
  {
    const iron = mat(0x25252d, { metalness: 0.4 });
    cyl(lanternBasket, 0.28, 0.32, 0.12, iron, 0, 0.06, 0, 8);
    B(lanternBasket, 0.5, 0.7, 0.5, glowMat(0xffc866), 0, 0.5, 0, 0.06);
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.3, 4), iron);
    c.position.y = 1.0;
    c.rotation.y = Math.PI / 4;
    lanternBasket.add(c);
    glowSprite(lanternBasket, 0, 0.5, 0, 4);
    church.add(lanternBasket);
    lanternBasket.position.set(1.7, 1.05, 8.9);
  }

  const bedroom = makeBedroom();
  bedroom.position.set(100, 0, 0);
  scene.add(bedroom);
  const jarBed = makeJar();
  jarBed.group.scale.setScalar(0.62);
  jarBed.group.position.set(4.0, 2.2, -2.0);
  bedroom.add(jarBed.group);
  const jarHeld = makeJar();
  scene.add(jarHeld.group);
  const cupcake = makeCupcake();
  scene.add(cupcake.group);

  // wish effects
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.7, 2.2, 90, 28, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd86a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
  );
  beam.position.set(0, 45, 0);
  scene.add(beam);
  const rings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const rg = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1, 64),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
    );
    rg.rotation.x = -Math.PI / 2;
    rg.position.set(0, 0.2 + i * 0.01, 0);
    scene.add(rg);
    rings.push(rg);
  }
  // gold motes
  const N = 700;
  const mp = new Float32Array(N * 3);
  const mgeo = new THREE.BufferGeometry();
  mgeo.setAttribute("position", new THREE.BufferAttribute(mp, 3));
  const motes = new THREE.Points(
    mgeo,
    new THREE.PointsMaterial({ map: starTex, color: 0xffe08a, size: 0.55, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
  );
  motes.frustumCulled = false;
  scene.add(motes);
  // snow
  const SN = 900;
  const snp = new Float32Array(SN * 3);
  const sgeo = new THREE.BufferGeometry();
  sgeo.setAttribute("position", new THREE.BufferAttribute(snp, 3));
  const snow = new THREE.Points(
    sgeo,
    new THREE.PointsMaterial({ map: smokeTex, color: 0xffffff, size: 0.22, transparent: true, opacity: 0.9, depthWrite: false, fog: false })
  );
  snow.frustumCulled = false;
  snow.visible = false;
  scene.add(snow);

  // lost shoe
  const freeShoe = new THREE.Mesh(rb(1.1, 0.55, 1.28, 0.16), mat(0xf4f4f4, { roughness: 0.5 }));
  freeShoe.scale.setScalar(0.46);
  freeShoe.castShadow = true;
  freeShoe.visible = false;
  scene.add(freeShoe);

  return {
    scene,
    well: wellB.group,
    wellWater: wellB.waterMat,
    bakery,
    church,
    mayor,
    pipHouse,
    bench,
    lampMain,
    bedroom,
    oven,
    pony,
    basket,
    pencil,
    kite,
    sandwich,
    jarBed,
    jarHeld,
    cupcake,
    skyMat,
    sky,
    stars,
    moonMesh,
    sunGlow,
    beam,
    rings,
    motes,
    snow,
    freeShoe,
    lanternBasket,
    hideable: [oven, pony, pencil, kite, sandwich, jarHeld.group, cupcake.group],
  };
}
