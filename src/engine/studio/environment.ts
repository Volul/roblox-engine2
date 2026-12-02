/**
 * Environment & prop builder. Parametric presets produce a THREE.Group + "practical" lights (lamps, fires, windows)
 * and window materials that light up at night. Reuses the original film's helpers from world.ts (house, lamp, bench, well).
 */
import * as THREE from "three";
import { B, cyl, house, makeBench, makeLamp, makeWell, mat, rng } from "../world";
import { resolveColor } from "./library";
import { hash, lerp, smoothstep } from "./math";

export interface Practical { x: number; y: number; z: number; color: number; intensity: number; flicker: number }
export interface EnvFx { fx: string; at: [number, number, number]; size: number; rate?: number }
export interface EnvBuild {
  group: THREE.Group; practicals: Practical[]; windowMats: THREE.MeshStandardMaterial[]; fx: EnvFx[]; interior: boolean; dispose(): void;
}

const num = (p: Record<string, unknown>, k: string, d: number) => (typeof p[k] === "number" ? (p[k] as number) : d);
const col = (p: Record<string, unknown>, k: string, d: number) => resolveColor(p[k]) ?? d;

/* ------------------------------------------------------------------ textures */
const texCache = new Map<string, THREE.Texture>();
function facade(seed: number, wall: number, lit: number): { map: THREE.Texture; emi: THREE.Texture } {
  const key = `f${seed % 6}-${wall}`;
  const hit = texCache.get(key);
  if (hit) return { map: hit, emi: texCache.get(key + "e")! };
  const mk = (emissive: boolean) => {
    const c = document.createElement("canvas"); c.width = 128; c.height = 256;
    const g = c.getContext("2d")!;
    g.fillStyle = emissive ? "#000" : "#" + wall.toString(16).padStart(6, "0"); g.fillRect(0, 0, 128, 256);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
      const on = hash(y * 7 + x * 13 + seed * 31, 5) < lit;
      if (emissive) { if (!on) continue; g.fillStyle = hash(x + y * 3 + seed, 9) > 0.3 ? "#ffd7a0" : "#a8c8ff"; }
      else g.fillStyle = on ? "#c9b387" : "#1c222c";
      g.fillRect(x * 32 + 7, y * 32 + 8, 18, 18);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  };
  const map = mk(false), emi = mk(true);
  texCache.set(key, map); texCache.set(key + "e", emi);
  return { map, emi };
}

/* ------------------------------------------------------------------ props */
type PropFn = (o: Record<string, unknown>, ctx: Ctx) => THREE.Object3D;
interface Ctx { r: () => number; practicals: Practical[]; windowMats: THREE.MeshStandardMaterial[]; fx: EnvFx[]; seed: number }

const pineGeo = { trunk: new THREE.CylinderGeometry(0.35, 0.55, 5, 7), c1: new THREE.ConeGeometry(3.2, 5, 8), c2: new THREE.ConeGeometry(2.5, 4.6, 8), c3: new THREE.ConeGeometry(1.7, 4, 8) };
const matCache = new Map<number, THREE.MeshStandardMaterial>();
const cm = (c: number, rough = 0.85) => { let m = matCache.get(c * 10 + Math.round(rough * 9)); if (!m) { m = mat(c, { roughness: rough }); matCache.set(c * 10 + Math.round(rough * 9), m); } return m; };

function blobTree(s: number, r: () => number, leaf: number): THREE.Group {
  const g = new THREE.Group(), h = (4.5 + r() * 2.5) * s;
  cyl(g, 0.4 * s, 0.6 * s, h, cm(0x6a4a30), 0, h / 2, 0, 7);
  const lm = new THREE.MeshStandardMaterial({ color: new THREE.Color(leaf).offsetHSL((r() - 0.5) * 0.04, 0, (r() - 0.5) * 0.06), flatShading: true, roughness: 0.95 });
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry((2.6 - i * 0.5) * s, 1), lm);
    b.position.set((r() - 0.5) * 1.4 * s, h + i * 1.3 * s - 0.4, (r() - 0.5) * 1.4 * s); b.castShadow = true; g.add(b);
  }
  return g;
}
function pineTree(s: number, r: () => number, dark = 0x1f3a2c): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(dark).offsetHSL((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.04), flatShading: true, roughness: 0.95 });
  const add = (geo: THREE.BufferGeometry, mm: THREE.Material, y: number) => { const me = new THREE.Mesh(geo, mm); me.position.y = y * s; me.scale.setScalar(s); me.castShadow = true; g.add(me); };
  add(pineGeo.trunk, cm(0x4a3626), 2.5); add(pineGeo.c1, m, 6); add(pineGeo.c2, m, 9); add(pineGeo.c3, m, 11.6);
  return g;
}

const box = (p: THREE.Object3D, w: number, h: number, d: number, c: number, x: number, y: number, z: number, round = 0, rough = 0.8) => B(p, w, h, d, cm(c, rough), x, y, z, round);

const PROPS: Record<string, PropFn> = {
  tree: (o, c) => blobTree(num(o, "s", 1), c.r, col(o, "color", 0x4a6a3a)),
  pine: (o, c) => pineTree(num(o, "s", 1), c.r),
  bush: (o, c) => { const s = num(o, "s", 1); const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1 * s, 1), new THREE.MeshStandardMaterial({ color: col(o, "color", 0x3a5a36), flatShading: true, roughness: 1 })); m.scale.y = 0.75; m.position.y = 0.7 * s; m.castShadow = true; const g = new THREE.Group(); g.add(m); void c; return g; },
  rock: (o, c) => { const s = num(o, "s", 1); const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.2 * s, 0), new THREE.MeshStandardMaterial({ color: col(o, "color", 0x6a6c70), flatShading: true, roughness: 1 })); m.scale.set(1 + c.r() * 0.4, 0.6 + c.r() * 0.3, 1 + c.r() * 0.4); m.position.y = 0.4 * s; m.rotation.y = c.r() * 6; m.castShadow = m.receiveShadow = true; const g = new THREE.Group(); g.add(m); return g; },
  house: (o) => house({ w: num(o, "w", 12), d: num(o, "d", 10), h: num(o, "h", 7), wall: col(o, "wall", 0xc9b49a), roof: col(o, "roof", 0x6a3d36), windows: 2 }),
  building: (o, c) => {
    const w = num(o, "w", 14), d = num(o, "d", 14), h = num(o, "h", 30), wall = col(o, "color", [0x6a5f58, 0x58606a, 0x7a6a5a, 0x4f5660][Math.floor(c.r() * 4)]);
    const f = facade(Math.floor(c.r() * 6), wall, 0.45);
    const m = new THREE.MeshStandardMaterial({ map: f.map.clone(), emissiveMap: f.emi.clone(), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.85 });
    (m.map as THREE.Texture).repeat.set(Math.max(1, Math.round(w / 8)), Math.max(1, Math.round(h / 8))); (m.emissiveMap as THREE.Texture).repeat.copy((m.map as THREE.Texture).repeat);
    m.map!.needsUpdate = true; m.emissiveMap!.needsUpdate = true;
    c.windowMats.push(m);
    const g = new THREE.Group(), me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.y = h / 2; me.castShadow = me.receiveShadow = true; g.add(me);
    box(g, w + 0.6, 0.8, d + 0.6, 0x3a3a40, 0, h + 0.4, 0);
    return g;
  },
  lamp: (_o, c) => { const g = makeLamp(); c.practicals.push({ x: 0, y: 5.9, z: 0, color: 0xffd27a, intensity: 55, flicker: 0.02 }); g.userData.practical = true; return g; },
  lantern: (_o, c) => { const g = new THREE.Group(); box(g, 0.5, 0.7, 0.5, 0x2a2a30, 0, 0, 0, 0.05); const l = B(g, 0.38, 0.5, 0.38, mat(0xffc870, { emissive: 0xffa84a, emissiveIntensity: 1.6 }), 0, 0, 0, 0.05); void l; c.practicals.push({ x: 0, y: 0, z: 0, color: 0xffb860, intensity: 18, flicker: 0.08 }); g.userData.practical = true; return g; },
  bench: () => makeBench(),
  well: () => makeWell().group,
  table: (o) => { const g = new THREE.Group(), w = num(o, "w", 4.5), d = num(o, "d", 2.6), c = col(o, "color", 0x7a5a3c); box(g, w, 0.18, d, c, 0, 1.55, 0, 0.04); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => box(g, 0.2, 1.5, 0.2, c, (x * (w - 0.4)) / 2, 0.75, (z * (d - 0.4)) / 2)); return g; },
  chair: (o) => { const g = new THREE.Group(), c = col(o, "color", 0x6a4a30); box(g, 1.3, 0.16, 1.3, c, 0, 0.95, 0, 0.03); box(g, 1.3, 1.6, 0.14, c, 0, 1.75, -0.62, 0.03); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => box(g, 0.14, 0.9, 0.14, c, x * 0.55, 0.45, z * 0.55)); return g; },
  sofa: (o) => { const g = new THREE.Group(), c = col(o, "color", 0x5a4a52); box(g, 5.2, 0.9, 2.2, c, 0, 0.55, 0, 0.2); box(g, 5.2, 1.7, 0.6, c, 0, 1.4, -0.85, 0.2); box(g, 0.6, 1.3, 2.2, c, -2.5, 1.0, 0, 0.18); box(g, 0.6, 1.3, 2.2, c, 2.5, 1.0, 0, 0.18); box(g, 4.0, 0.35, 1.6, 0x6a5a62, 0, 1.15, 0.1, 0.15); return g; },
  bed: (o) => { const g = new THREE.Group(), c = col(o, "color", 0xb8c0cc); box(g, 3.6, 0.7, 6.4, 0x5a4230, 0, 0.5, 0, 0.05); box(g, 3.4, 0.55, 5.9, c, 0, 1.1, 0.1, 0.15); box(g, 3.4, 2.0, 0.3, 0x5a4230, 0, 1.6, -3.1); box(g, 1.2, 0.35, 0.9, 0xe6e4de, -0.8, 1.55, -2.3, 0.15); box(g, 1.2, 0.35, 0.9, 0xe6e4de, 0.8, 1.55, -2.3, 0.15); return g; },
  shelf: (_o, c) => { const g = new THREE.Group(), w = 4, h = 6; box(g, w, h, 0.9, 0x6a4a30, 0, h / 2, 0); for (let i = 0; i < 4; i++) { box(g, w - 0.3, 0.1, 0.95, 0x4a3422, 0, 0.9 + i * 1.3, 0.02); for (let k = 0; k < 6; k++) box(g, 0.3, 0.7 + c.r() * 0.3, 0.6, [0x7a3a3a, 0x3a5a7a, 0x5a7a4a, 0xa08a4a][Math.floor(c.r() * 4)], -1.5 + k * 0.58, 1.35 + i * 1.3, 0.1); } return g; },
  tv: (_o, c) => { const g = new THREE.Group(); box(g, 4, 0.8, 1.4, 0x3a3228, 0, 0.4, 0); box(g, 3.4, 2, 0.2, 0x111114, 0, 1.9, 0); const sc = B(g, 3.1, 1.7, 0.05, mat(0x4a7ab8, { emissive: 0x4a7ab8, emissiveIntensity: 0.9 }), 0, 1.9, 0.12); void sc; c.practicals.push({ x: 0, y: 2, z: 1.5, color: 0x7aa8ff, intensity: 10, flicker: 0.25 }); return g; },
  rug: (o) => { const g = new THREE.Group(), w = num(o, "w", 7), d = num(o, "d", 5); box(g, w, 0.05, d, col(o, "color", 0x7a3f3a), 0, 0.03, 0, 0.02, 1); box(g, w - 0.8, 0.06, d - 0.8, 0x9a7a52, 0, 0.04, 0, 0.02, 1); return g; },
  wardrobe: () => { const g = new THREE.Group(); box(g, 4, 7, 1.6, 0x6a5038, 0, 3.5, 0, 0.05); box(g, 0.08, 6.4, 0.1, 0x3a2a1c, 0, 3.5, 0.82); return g; },
  desk: (o) => { const g = new THREE.Group(), c = col(o, "color", 0x9a7a52); box(g, 2.2, 0.14, 1.5, c, 0, 1.45, 0, 0.03); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => box(g, 0.1, 1.4, 0.1, 0x3a3a40, x * 0.95, 0.7, z * 0.6)); box(g, 1.3, 0.14, 1.0, c, 0, 0.85, 1.35, 0.03); box(g, 1.3, 1.0, 0.1, c, 0, 1.35, 1.85); return g; },
  blackboard: () => { const g = new THREE.Group(); box(g, 9, 4, 0.2, 0x7a5a3a, 0, 4, 0); box(g, 8.4, 3.4, 0.22, 0x2a3a30, 0, 4, 0.02); return g; },
  monitor: (_o, c) => { const g = new THREE.Group(); box(g, 1.6, 4, 1.2, 0x30343a, 0, 2, 0, 0.05); box(g, 2.2, 1.5, 0.3, 0x15181c, 0, 4.6, 0.2, 0.05); B(g, 1.9, 1.2, 0.05, mat(0x40ff90, { emissive: 0x30e070, emissiveIntensity: 1.2 }), 0, 4.6, 0.38); c.practicals.push({ x: 0, y: 4.6, z: 1.2, color: 0x60ff9a, intensity: 6, flicker: 0.1 }); return g; },
  crate: (o) => { const g = new THREE.Group(), s = num(o, "s", 1); box(g, 1.6 * s, 1.6 * s, 1.6 * s, 0x7a5a38, 0, 0.8 * s, 0, 0.04); box(g, 1.7 * s, 0.15 * s, 1.7 * s, 0x5a4028, 0, 1.0 * s, 0); return g; },
  barrel: () => { const g = new THREE.Group(); cyl(g, 0.7, 0.65, 1.8, cm(0x5a4028), 0, 0.9, 0, 12); cyl(g, 0.72, 0.72, 0.12, cm(0x2a2a2e, 0.4), 0, 0.5, 0, 12); cyl(g, 0.72, 0.72, 0.12, cm(0x2a2a2e, 0.4), 0, 1.3, 0, 12); return g; },
  fence: (o) => { const g = new THREE.Group(), len = num(o, "len", 8); box(g, len, 0.2, 0.15, 0x8a7a62, 0, 1.2, 0); box(g, len, 0.2, 0.15, 0x8a7a62, 0, 0.6, 0); for (let x = 0; x <= len; x += 1) box(g, 0.2, 1.7, 0.2, 0x8a7a62, x - len / 2, 0.85, 0); return g; },
  tombstone: () => { const g = new THREE.Group(); box(g, 1.4, 2.2, 0.4, 0x6a6e72, 0, 1.1, 0, 0.18, 1); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.4, 14, 1, false, 0, Math.PI), cm(0x6a6e72, 1)); t.rotation.set(Math.PI / 2, 0, Math.PI / 2); t.position.y = 2.2; t.rotation.order = "ZXY"; t.rotation.set(0, 0, 0); t.rotation.x = Math.PI / 2; t.rotation.y = Math.PI / 2; g.add(t); return g; },
  sign: () => { const g = new THREE.Group(); box(g, 0.2, 5, 0.2, 0x5a4a38, 0, 2.5, 0); box(g, 3, 1.3, 0.15, 0x7a6a52, 0, 4.6, 0.1, 0.03); return g; },
  door: () => { const g = new THREE.Group(); box(g, 3.2, 0.3, 0.4, 0x3a2a1c, 0, 6.4, 0); box(g, 2.8, 6.2, 0.3, 0x6a4a30, 0, 3.1, 0, 0.03); B(g, 0.2, 0.2, 0.15, mat(0xc8a64a, { metalness: 0.7, roughness: 0.3 }), 0.9, 3, 0.25); return g; },
  window: (_o, c) => { const g = new THREE.Group(); box(g, 3.2, 3.8, 0.25, 0xe4e0d6, 0, 0, 0); B(g, 2.7, 3.3, 0.3, mat(0xbfd4ff, { emissive: 0xaec8ff, emissiveIntensity: 0.7 }), 0, 0, 0.02); box(g, 0.12, 3.4, 0.35, 0xe4e0d6, 0, 0, 0); box(g, 2.8, 0.12, 0.35, 0xe4e0d6, 0, 0, 0); void c; return g; },
  wall: (o) => { const g = new THREE.Group(); box(g, num(o, "w", 8), num(o, "h", 6), 0.4, col(o, "color", 0x8a8a8a), 0, num(o, "h", 6) / 2, 0); return g; },
  car: (o) => {
    const g = new THREE.Group(), c = col(o, "color", [0x5a3a3a, 0x3a4a5a, 0x4a4a4e, 0x5a5a3a][Math.floor(hash(num(o, "seed", 1) * 3) * 4)]);
    box(g, 7, 1.5, 3.2, c, 0, 1.4, 0, 0.3, 0.45); box(g, 3.8, 1.3, 2.9, c, -0.3, 2.7, 0, 0.35, 0.45); box(g, 3.4, 1.0, 2.95, 0x1a2430, -0.3, 2.75, 0, 0.3, 0.2);
    [[-2.2, 1.6], [2.2, 1.6], [-2.2, -1.6], [2.2, -1.6]].forEach(([x, z]) => { const w = cyl(g, 0.7, 0.7, 0.5, cm(0x151517), x, 0.7, z, 14); w.rotation.x = Math.PI / 2; });
    [-1, 1].forEach((z) => B(g, 0.1, 0.4, 0.7, mat(0xfff0c0, { emissive: 0xffe8a0, emissiveIntensity: 0.6 }), 3.5, 1.5, z * 1.0)); return g;
  },
  truck: (o) => { const g = new THREE.Group(), c = col(o, "color", 0xa8a8a0); box(g, 9, 3.6, 3.4, c, -1, 2.6, 0, 0.2); box(g, 2.6, 2.6, 3.3, 0x4a5a6a, 4, 2.1, 0, 0.3); [[-3.5, 1.7], [3, 1.7], [-3.5, -1.7], [3, -1.7]].forEach(([x, z]) => { const w = cyl(g, 0.85, 0.85, 0.6, cm(0x151517), x, 0.85, z, 14); w.rotation.x = Math.PI / 2; }); return g; },
  campfire: (_o, c) => {
    const g = new THREE.Group();
    for (let i = 0; i < 7; i++) { const l = cyl(g, 0.16, 0.18, 2.2, cm(0x4a3220), 0, 0.3, 0, 6); l.rotation.set(Math.PI / 2 - 0.25, (i / 7) * Math.PI * 2, 0); l.position.set(Math.cos((i / 7) * 6.28) * 0.5, 0.3, Math.sin((i / 7) * 6.28) * 0.5); l.rotation.set(1.2, -(i / 7) * 6.28 + Math.PI / 2, 0); }
    for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0), cm(0x5a5a5e, 1)); const a = (i / 9) * Math.PI * 2; s.position.set(Math.cos(a) * 1.5, 0.2, Math.sin(a) * 1.5); g.add(s); }
    c.practicals.push({ x: 0, y: 1.2, z: 0, color: 0xff8a3a, intensity: 70, flicker: 0.35 }); g.userData.fx = [{ fx: "fire", size: 1.3 }, { fx: "embers", size: 1.5 }, { fx: "smoke", size: 1.2 }]; return g;
  },
};
export const PROP_TYPES = Object.keys(PROPS);

/* ------------------------------------------------------------------ builders */
const ground = (grp: THREE.Group, color: number, size = 700, rough = 1, y = 0) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat(color, { roughness: rough }));
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; grp.add(m); return m;
};
const terrain = (grp: THREE.Group, color: number, flat: number, amp: number) => {
  const geo = new THREE.PlaneGeometry(500, 500, 100, 100);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const n = Math.sin(x * 0.05) * Math.cos(y * 0.043) + Math.sin(x * 0.11 + y * 0.07) * 0.5 + Math.cos(y * 0.2) * 0.2;
    pos.setZ(i, n * amp * smoothstep(Math.min(1, Math.max(0, (Math.hypot(x, y) - flat) / 40))));
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; grp.add(m);
};
const scatter = (grp: THREE.Group, n: number, r: () => number, rMin: number, rMax: number, make: (r: () => number) => THREE.Object3D, avoid?: (x: number, z: number) => boolean) => {
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = rMin + Math.sqrt(r()) * (rMax - rMin), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (avoid?.(x, z)) continue;
    const o = make(r); o.position.set(x, 0, z); o.rotation.y = r() * 6.28; grp.add(o);
  }
};

function room(grp: THREE.Group, w: number, d: number, h: number, wall: number, floor: number, rough = 0.9) {
  const plane = (pw: number, ph: number, c: number, p: [number, number, number], rot: [number, number, number], r = 0.9) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat(c, { roughness: r })); m.position.set(...p); m.rotation.set(...rot); m.receiveShadow = true; grp.add(m); return m;
  };
  plane(w, d, floor, [0, 0, 0], [-Math.PI / 2, 0, 0], rough);
  plane(w, h, wall, [0, h / 2, -d / 2], [0, 0, 0]);
  plane(w, h, wall, [0, h / 2, d / 2], [0, Math.PI, 0]);
  plane(d, h, wall, [-w / 2, h / 2, 0], [0, Math.PI / 2, 0]);
  plane(d, h, wall, [w / 2, h / 2, 0], [0, -Math.PI / 2, 0]);
  plane(w, d, 0xdcd8d0, [0, h, 0], [Math.PI / 2, 0, 0]);
  box(grp, w, 0.5, 0.15, 0x4a4036, 0, 0.25, -d / 2 + 0.08);
}

export function buildEnvironment(preset: string, params: Record<string, unknown>, props: Array<Record<string, unknown>>): EnvBuild {
  const group = new THREE.Group();
  const practicals: Practical[] = [], windowMats: THREE.MeshStandardMaterial[] = [], fx: EnvFx[] = [];
  const seed = num(params, "seed", 7);
  const r = rng(seed);
  const ctx: Ctx = { r, practicals, windowMats, fx, seed };
  let interior = false;
  const place = (name: string, x: number, z: number, o: Record<string, unknown> = {}, ry = 0, y = 0) => {
    const fn = PROPS[name]; if (!fn) return;
    const before = practicals.length;
    const obj = fn(o, ctx);
    obj.position.set(x, y, z); obj.rotation.y = ry; group.add(obj);
    for (let i = before; i < practicals.length; i++) { const p = practicals[i]; const c = Math.cos(ry), s = Math.sin(ry); const lx = p.x, lz = p.z; p.x = x + lx * c + lz * s; p.z = z - lx * s + lz * c; p.y += y; }
    (obj.userData.fx as Array<{ fx: string; size: number }> | undefined)?.forEach((f) => fx.push({ fx: f.fx, at: [x, 0.5, z], size: f.size }));
    return obj;
  };
  const dens = num(params, "density", 1);

  switch (preset) {
    case "dark_forest": case "forest": case "meadow": {
      const dark = preset === "dark_forest";
      const gcol = col(params, "ground", dark ? 0x2a3a2c : preset === "meadow" ? 0x6a7a4a : 0x4a6a3a);
      terrain(group, gcol, num(params, "clearing", preset === "meadow" ? 40 : 16) + 6, preset === "meadow" ? 1.6 : 2.6);
      const clear = num(params, "clearing", preset === "meadow" ? 40 : 16);
      const n = Math.round((preset === "meadow" ? 40 : 230) * dens);
      scatter(group, n, r, clear, 120, (rr) => (dark || rr() < 0.55 ? pineTree(0.9 + rr() * 0.9, rr, dark ? 0x1d3629 : 0x2c5035) : blobTree(0.9 + rr() * 0.7, rr, 0x4f7040)), undefined);
      scatter(group, Math.round(40 * dens), r, 5, 60, (rr) => PROPS.bush({ s: 0.8 + rr() }, ctx), (x, z) => Math.hypot(x, z) < clear * 0.6);
      scatter(group, Math.round(26 * dens), r, 4, 70, (rr) => PROPS.rock({ s: 0.6 + rr() * 1.4 }, ctx), (x, z) => Math.hypot(x, z) < 4);
      if (preset === "forest") { const p = new THREE.Mesh(new THREE.PlaneGeometry(5, 140), mat(0x8a7a5a, { roughness: 1 })); p.rotation.x = -Math.PI / 2; p.position.set(0, 0.05, -30); p.receiveShadow = true; group.add(p); }
      break;
    }
    case "park": {
      ground(group, col(params, "ground", 0x5a7a46));
      const path = new THREE.Mesh(new THREE.PlaneGeometry(6, 200), mat(0xa8998a, { roughness: 1 })); path.rotation.x = -Math.PI / 2; path.position.y = 0.04; path.receiveShadow = true; group.add(path);
      const pond = new THREE.Mesh(new THREE.CircleGeometry(11, 36), new THREE.MeshStandardMaterial({ color: 0x3a5a6a, roughness: 0.15, metalness: 0.4 })); pond.rotation.x = -Math.PI / 2; pond.position.set(-24, 0.06, -16); group.add(pond);
      [-9, 9].forEach((x, i) => place("bench", x, 6 - i * 12, {}, i ? -Math.PI / 2 : Math.PI / 2));
      for (let i = -3; i <= 3; i++) place("lamp", i % 2 ? 4.5 : -4.5, i * 16);
      scatter(group, Math.round(55 * dens), r, 14, 110, (rr) => blobTree(1 + rr() * 0.8, rr, 0x4f7040), (x) => Math.abs(x) < 6);
      scatter(group, 14, r, 8, 60, (rr) => PROPS.bush({ s: 1 + rr() * 0.6 }, ctx), (x) => Math.abs(x) < 5);
      break;
    }
    case "city_street": case "downtown": {
      const down = preset === "downtown";
      ground(group, 0x3a3c40, 800, 1);
      const road = new THREE.Mesh(new THREE.PlaneGeometry(500, down ? 22 : 14), mat(0x26282c, { roughness: 0.55, metalness: 0.15 })); road.rotation.x = -Math.PI / 2; road.position.y = 0.03; road.receiveShadow = true; group.add(road);
      for (let x = -240; x < 240; x += 8) box(group, 3.4, 0.03, 0.35, 0xb8b4a0, x, 0.06, 0);
      const rw = down ? 11 : 7;
      [-1, 1].forEach((sd) => { box(group, 500, 0.35, 4, 0x6a6a68, 0, 0.17, sd * (rw + 2)); });
      const bm = down ? 1.7 : 1;
      [-1, 1].forEach((sd) => { let x = -200; while (x < 200) { const w = 12 + r() * 12, h = (14 + r() * 26) * bm; place("building", x + w / 2, sd * (rw + 4 + 9 + 4), { w, d: 18, h, color: undefined }); x += w + 0.6 + r() * 2; } });
      for (let x = -80; x <= 80; x += 22) [-1, 1].forEach((sd) => place("lamp", x + (sd > 0 ? 8 : 0), sd * (rw + 1.5), {}, sd > 0 ? Math.PI : 0));
      const ncars = Math.round(num(params, "cars", down ? 6 : 4));
      for (let i = 0; i < ncars; i++) place(i % 5 === 4 ? "truck" : "car", -60 + i * 26 + r() * 6, (i % 2 ? 1 : -1) * (rw - 2.2), { seed: i + seed }, i % 2 ? Math.PI / 2 : -Math.PI / 2 + Math.PI);
      break;
    }
    case "suburb": case "village": {
      ground(group, col(params, "ground", 0x6a8250));
      const road = new THREE.Mesh(new THREE.PlaneGeometry(400, 10), mat(0x4a4a4c, { roughness: 0.9 })); road.rotation.x = -Math.PI / 2; road.position.y = 0.03; road.receiveShadow = true; group.add(road);
      const nh = Math.round(num(params, "houses", 6));
      const pal: Array<[number, number]> = [[0xc9a79a, 0x6a3d3d], [0xa6b8c8, 0x3d4a6a], [0xe0cf9a, 0x6a5a3d], [0xb4c8b0, 0x3d5a4a]];
      for (let i = 0; i < nh; i++) { const sd = i % 2 ? 1 : -1, p = pal[i % 4]; place("house", -50 + Math.floor(i / 2) * 32 + (sd > 0 ? 10 : 0), sd * 20, { wall: p[0], roof: p[1], w: 12 + r() * 3 }, sd > 0 ? Math.PI : 0); place("fence", -50 + Math.floor(i / 2) * 32 + (sd > 0 ? 10 : 0), sd * 11, { len: 14 }); }
      if (preset === "village") { place("well", 0, -14); place("bench", 10, -12, {}, Math.PI); }
      for (let i = -3; i <= 3; i++) place("lamp", i * 22, 6.5 * (i % 2 ? 1 : -1));
      scatter(group, Math.round(40 * dens), r, 20, 120, (rr) => blobTree(1 + rr() * 0.7, rr, 0x55743f), (x, z) => Math.abs(z) < 14 && Math.abs(x) < 80);
      break;
    }
    case "living_room": case "bedroom": case "hospital_room": case "classroom": case "shop": case "empty_room": case "hospital_corridor": {
      interior = true;
      const bed = preset === "bedroom", hosp = preset.startsWith("hospital");
      const corridor = preset === "hospital_corridor";
      const w = num(params, "w", corridor ? 10 : preset === "classroom" ? 34 : 26), d = num(params, "d", corridor ? num(params, "length", 70) : preset === "classroom" ? 28 : 22), h = num(params, "h", 11);
      const wall = col(params, "wall", hosp ? 0xcdd8dc : bed ? 0x8f8aa0 : preset === "classroom" ? 0xc8c0a0 : 0xb8a58c);
      const floor = col(params, "floor", hosp ? 0x9aa8ac : preset === "classroom" ? 0x8a7a5c : 0x6a4c34);
      ground(group, 0x111214, 600, 1, -0.05);
      room(group, w, d, h, wall, floor, hosp ? 0.35 : 0.8);
      const ceilingLight = (x: number, z: number, c = hosp ? 0xe8f4ff : 0xffe0b0, k = 40) => { B(group, 3.6, 0.15, 1.2, mat(c, { emissive: c, emissiveIntensity: 1.3 }), x, h - 0.1, z); practicals.push({ x, y: h - 1.5, z, color: c, intensity: k, flicker: 0 }); };
      if (preset === "living_room") {
        place("sofa", 0, -d / 2 + 3.2); place("rug", 0, -1, { w: 11, d: 7 }); place("table", 0, -1.5, { w: 4, d: 2.4, color: 0x5a4430 }); place("tv", 0, d / 2 - 1.2, {}, Math.PI);
        place("shelf", -w / 2 + 1, -3, {}, Math.PI / 2); place("window", w / 2 - 0.2, 4.5, {}, -Math.PI / 2, 5.5); place("lantern", -6, -d / 2 + 2.5, {}, 0, 4.5);
        ceilingLight(0, 0, 0xffd7a0, 30); ceilingLight(0, 0, 0xffd7a0, 20);
      } else if (bed) {
        place("bed", -w / 4, -d / 2 + 3.6); place("wardrobe", w / 2 - 2, -d / 2 + 1); place("window", 0, -d / 2 + 0.3, {}, 0, 6); place("table", w / 4 + 3, -d / 2 + 1.5, { w: 1.6, d: 1.4 }); place("lantern", w / 4 + 3, -d / 2 + 1.5, {}, 0, 2.3); place("rug", 3, 2, { w: 8, d: 5, color: 0x5a6a7a });
        ceilingLight(0, 0, 0xffd7a0, 22);
      } else if (preset === "hospital_room") {
        place("bed", 0, -d / 2 + 4.2, { color: 0xdfe8ee }); place("monitor", 3.2, -d / 2 + 2.5); place("chair", -5, -d / 2 + 5, {}, Math.PI / 2); place("window", w / 2 - 0.2, 0, {}, -Math.PI / 2, 6.2);
        box(group, 0.15, 7, 7, 0x9ec0d0, -6.5, 4, -d / 2 + 4, 0, 1); ceilingLight(-3, -2); ceilingLight(3, 3);
      } else if (corridor) {
        for (let z = -d / 2 + 6; z < d / 2; z += 12) { ceilingLight(0, z); [-1, 1].forEach((sd) => place("door", sd * (w / 2 - 0.25), z - 5, {}, sd > 0 ? -Math.PI / 2 : Math.PI / 2)); }
      } else if (preset === "classroom") {
        const rows = num(params, "rows", 4), cols = num(params, "cols", 5);
        for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) place("desk", (j - (cols - 1) / 2) * 5.2, 2 + i * 4.8, {}, Math.PI);
        place("blackboard", 0, -d / 2 + 0.4); place("table", -8, -d / 2 + 4, { w: 5, d: 2.5 }); for (let i = -1; i <= 1; i++) ceilingLight(i * 9, 0), ceilingLight(i * 9, 8);
      } else if (preset === "shop") {
        for (let i = -1; i <= 1; i++) place("shelf", i * 7, -d / 2 + 2); place("table", 5, 4, { w: 8, d: 2.4, color: 0x5a4a38 }); place("crate", -6, 5); place("barrel", -8, 6); ceilingLight(-5, 0, 0xffd7a0, 30); ceilingLight(5, 3, 0xffd7a0, 30);
      } else ceilingLight(0, 0, 0xffe6c0, 35);
      break;
    }
    default: { // void / custom
      const g = typeof params.ground === "string" ? params.ground : "grass";
      const colors: Record<string, number> = { grass: 0x5a7048, dirt: 0x6a5a44, snow: 0xcfd6dc, asphalt: 0x2e3034, tile: 0x8a8e92, wood: 0x6a4c34 };
      if (g !== "none") ground(group, col(params, "color", colors[g] ?? colors.grass), 800, g === "tile" ? 0.35 : 1);
    }
  }
  /* custom props (scene.props) */
  props.forEach((p) => {
    const at = (p.at as number[] | undefined) ?? [0, 0];
    const x = at[0], z = at.length === 3 ? at[2] : at[1], y = at.length === 3 ? at[1] : 0;
    place(p.type as string, x, z, p, ((p.rot as number) ?? 0) * (Math.PI / 180), y);
  });
  group.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = o.castShadow || false; } });
  return { group, practicals, windowMats, fx, interior, dispose() { group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry && !Object.values(pineGeo).includes(m.geometry as never)) m.geometry.dispose(); }); } };
}
void lerp;
