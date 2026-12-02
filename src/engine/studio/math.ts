/** Shared math: easing curves, interpolation, deterministic noise. Pure functions only. */

export type EaseName =
  | "linear" | "in" | "out" | "inOut" | "smooth" | "cubicIn" | "cubicOut" | "cubicInOut"
  | "back" | "elastic" | "bounce" | "step" | "hold";
/** An ease is either a name or a CSS-style cubic-bezier [x1,y1,x2,y2]. */
export type Ease = EaseName | [number, number, number, number];

export const EASE_NAMES: EaseName[] = [
  "linear", "in", "out", "inOut", "smooth", "cubicIn", "cubicOut", "cubicInOut", "back", "elastic", "bounce", "step", "hold",
];

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
export const smoothstep = (x: number) => x * x * (3 - 2 * x);
export const DEG = Math.PI / 180;

function bezier(x1: number, y1: number, x2: number, y2: number, x: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 24; i++) {
    const v = sx(t);
    if (Math.abs(v - x) < 1e-5) break;
    if (v < x) lo = t; else hi = t;
    t = (lo + hi) / 2;
  }
  return sy(t);
}

export function ease(e: Ease | undefined, u: number): number {
  u = clamp(u);
  if (Array.isArray(e)) return bezier(e[0], e[1], e[2], e[3], u);
  switch (e) {
    case undefined:
    case "linear": return u;
    case "in": return u * u;
    case "out": return 1 - (1 - u) * (1 - u);
    case "inOut":
    case "smooth": return smoothstep(u);
    case "cubicIn": return u * u * u;
    case "cubicOut": return 1 - Math.pow(1 - u, 3);
    case "cubicInOut": return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    case "back": { const c = 1.70158; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); }
    case "elastic": return u === 0 || u === 1 ? u : Math.pow(2, -10 * u) * Math.sin((u * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
    case "bounce": {
      const n = 7.5625, d = 2.75;
      if (u < 1 / d) return n * u * u;
      if (u < 2 / d) return n * (u -= 1.5 / d) * u + 0.75;
      if (u < 2.5 / d) return n * (u -= 2.25 / d) * u + 0.9375;
      return n * (u -= 2.625 / d) * u + 0.984375;
    }
    case "step": return u < 1 ? 0 : 1;
    case "hold": return u > 0 ? 1 : 0;
    default: return u;
  }
}

/** Deterministic integer hash -> [0,1). */
export function hash(n: number, seed = 0): number {
  let h = (Math.imul(Math.floor(n) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(seed + 1, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2d); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
/** Smooth 1D value noise in [-1,1]. */
export function noise1(t: number, seed = 0): number {
  const i = Math.floor(t), f = t - i;
  const a = hash(i, seed) * 2 - 1, b = hash(i + 1, seed) * 2 - 1;
  return lerp(a, b, smoothstep(f));
}

/** Catmull-Rom through numeric arrays (all same length). u in [0,1] over whole path. */
export function catmull(pts: number[][], u: number): number[] {
  const n = pts.length;
  if (n === 1) return pts[0].slice();
  const f = clamp(u) * (n - 1);
  const i = Math.min(n - 2, Math.floor(f));
  const t = f - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
  return p1.map((_, k) => {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
  });
}

export const angLerp = (a: number, b: number, u: number) => {
  const d = ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return a + d * u;
};

/** Parse "#rrggbb" | 0xrrggbb into a 0xrrggbb number. */
export function toColor(c: unknown, fallback = 0xffffff): number {
  if (typeof c === "number") return c;
  if (typeof c === "string") {
    const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
    if (m) return parseInt(m[1], 16);
    const m3 = /^#([0-9a-f]{3})$/i.exec(c.trim());
    if (m3) return parseInt(m3[1].split("").map((x) => x + x).join(""), 16);
  }
  return fallback;
}
