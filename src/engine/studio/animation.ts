/**
 * Animation evaluation: CompiledActor + time -> pose (27 channels) + face params.
 * Pure & stateless (no Three.js) so it can be unit-tested in Node and sampled at any frame.
 * Layering: base idle < gait(layer 0) < clips sorted by (layer, start). Clips blend (override) or add.
 */
import { FACE_DEFAULT, FACE_PRESETS, type FaceParams } from "../character";
import { GAIT, IS_ROT, NCH, stateAt, type Clip, type CompiledActor, type FaceClip, type Motion } from "./compile";
import type { Target } from "./schema";
import { DEG, clamp, ease, hash, lerp, noise1, smoothstep } from "./math";

export interface ActorInfo { actor: CompiledActor; S: number; hipY: number }
export interface EvalCtx { actors: Record<string, ActorInfo> }

export interface Anchor { x: number; y: number; z: number; yaw: number }
export const headY = (S: number, hipY: number) => S * (hipY + 2.62);
export const chestY = (S: number, hipY: number) => S * (hipY + 1.5);

/** World position of a Target at time t (character -> head position, point -> given). */
export function anchorOf(tg: Target | undefined, t: number, ctx: EvalCtx, level: "head" | "chest" | "feet" = "head"): Anchor | undefined {
  if (tg === undefined) return undefined;
  if (typeof tg === "string") {
    if (tg === "all") {
      const all = Object.values(ctx.actors).filter((a) => a.actor.visible);
      if (!all.length) return undefined;
      const ms = all.map((a) => stateAt(a.actor, t));
      return { x: ms.reduce((s, m) => s + m.x, 0) / ms.length, y: 0, z: ms.reduce((s, m) => s + m.z, 0) / ms.length, yaw: ms[0].yaw };
    }
    const info = ctx.actors[tg];
    if (!info) return undefined;
    const m = stateAt(info.actor, t);
    const y = m.y + (level === "head" ? headY(info.S, info.hipY) : level === "chest" ? chestY(info.S, info.hipY) : 0);
    return { x: m.x, y, z: m.z, yaw: m.yaw };
  }
  if (tg.length === 2) return { x: tg[0], y: level === "feet" ? 0 : 1.6, z: tg[1], yaw: 0 };
  return { x: tg[0], y: tg[1], z: tg[2], yaw: 0 };
}

const wEnv = (c: { t0: number; t1: number; fin: number; fout: number; hold: boolean; w: number }, t: number) => {
  if (t < c.t0) return 0;
  const a = smoothstep(clamp((t - c.t0) / c.fin));
  if (c.hold) return a * c.w;
  if (t >= c.t1) return 0;
  return a * smoothstep(clamp((c.t1 - t) / c.fout)) * c.w;
};

function trackValue(pts: Array<[number, number, unknown]>, tl: number, defEase: unknown): number {
  if (pts.length === 1 || tl <= pts[0][0]) return pts[0][1];
  const last = pts[pts.length - 1];
  if (tl >= last[0]) return last[1];
  let i = 0;
  while (i < pts.length - 2 && pts[i + 1][0] <= tl) i++;
  const a = pts[i], b = pts[i + 1];
  const u = (tl - a[0]) / Math.max(1e-6, b[0] - a[0]);
  return lerp(a[1], b[1], ease((b[2] ?? defEase) as never, u));
}

const ARM_CH = { L: 9, R: 12 };
const normA = (a: number) => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

/** Blink factor (0..1 eye openness multiplier) — deterministic. */
export function blink(t: number, seed: number) {
  const per = 3.4, k = Math.floor(t / per), st = k * per + 0.4 + hash(k, seed) * (per - 1.2);
  const d = t - st;
  const f = (x: number) => (x > 0 && x < 0.17 ? 1 - Math.sin((x / 0.17) * Math.PI) : 1);
  let v = f(d);
  if (hash(k, seed + 7) > 0.75) v = Math.min(v, f(d - 0.28)); // double blink
  return v;
}
const speech = (t: number) => {
  const a = Math.abs(Math.sin(t * 9.3 + noise1(t * 2.3) * 3)) * (0.55 + 0.45 * noise1(t * 3.7 + 11));
  return clamp(a * 1.25 - 0.1, 0, 1);
};

export interface ActorEval { pose: Float64Array; face: FaceParams; m: Motion; legScale: number }

export function evalActor(info: ActorInfo, t: number, ctx: EvalCtx): ActorEval {
  const a = info.actor, S = info.S;
  const m = stateAt(a, t);
  const pose = new Float64Array(NCH);
  const ph = hash(a.id.length * 131 + a.id.charCodeAt(0), 3) * 6.28;
  /* base idle (layer -1) */
  if (a.idle) {
    const br = Math.sin(t * 2 + ph) * 0.025;
    pose[9 + 2] = -0.07 - br; pose[12 + 2] = 0.07 + br;
    pose[6 + 1] = Math.sin(t * 0.7 + ph) * 0.12; pose[6] = Math.sin(t * 0.9 + ph) * 0.03;
    pose[3] = Math.sin(t * 2 + ph) * 0.012;
  } else { pose[11] = -0.07; pose[14] = 0.07; }

  type Contrib = { layer: number; order: number; vals: Array<[number, number]>; w: number; add: boolean };
  const contribs: Contrib[] = [];

  /* gait (layer 0) */
  const gs = GAIT[m.style] ?? GAIT.normal;
  const gw = m.jump ? 0 : smoothstep(clamp(m.speed / 0.35));
  if (gw > 0.001) {
    const stride = Math.max(0.2, 4 * S * Math.sin(gs.amp) * 0.95);
    const k = clamp((m.fwd / Math.max(m.speed, 0.05)) * 2, -1, 1);
    const phase = (m.odo / stride) * Math.PI * (k < 0 ? -1 : 1);
    const sp = Math.sin(phase);
    const limpR = 1 - 0.5 * gs.limp;
    const dir = k < 0 ? -1 : 1;
    contribs.push({ layer: 0, order: 0, w: gw, add: false, vals: [
      [15, sp * gs.amp * dir], [18, -sp * gs.amp * limpR * dir],
      [9, -sp * gs.arm * dir], [12, sp * gs.arm * dir],
      [11, -0.07 - gs.arm * 0.1], [14, 0.07 + gs.arm * 0.1],
      [4, sp * gs.twist], [3, gs.lean], [6, gs.head],
      [22, gs.bounce * Math.abs(sp) + gs.hip - gs.limp * 0.12 * (1 + sp)],
      [5, sp * gs.sway],
    ] });
  }
  if (m.jump) {
    const j = clamp(m.y / 0.4);
    contribs.push({ layer: 0, order: 0, w: Math.max(0.3, j), add: false, vals: [[11, -1.4], [14, 1.4], [9, -0.5], [12, -0.5], [15, -0.5], [18, -0.5], [22, -0.3 * (1 - j)]] });
  }

  /* clips */
  for (const c of a.clips as Clip[]) {
    const w = wEnv(c, t);
    if (w <= 0.0005) continue;
    const tl = t - c.t0;
    const vals: Array<[number, number]> = [];
    if (c.kind === "tracks" && c.tracks) {
      const dur = c.t1 - c.t0;
      for (const tr of c.tracks) vals.push([tr.ch, trackValue(tr.pts, Math.min(tl, c.hold ? 1e9 : dur), c.ease)]);
    } else if (c.kind === "osc" && c.osc) {
      for (const o of c.osc) vals.push([o.ch, o.amp * Math.sin(2 * Math.PI * o.freq * tl + o.phase)]);
    } else if (c.kind === "look") {
      const tg = anchorOf(c.at, t, ctx, "head");
      if (tg) {
        const dx = tg.x - m.x, dz = tg.z - m.z, dy = tg.y - (m.y + headY(S, info.hipY));
        const rel = normA(Math.atan2(dx, dz) - m.yaw);
        const pitch = Math.atan2(dy, Math.hypot(dx, dz));
        const am = c.amount ?? 1;
        const limit = 100 * DEG, over = Math.abs(rel) > limit ? 0.3 : 1;
        vals.push([7, clamp(rel * 0.7, -70 * DEG, 70 * DEG) * am * over], [4, clamp(rel * 0.3, -30 * DEG, 30 * DEG) * am * over], [6, -clamp(pitch, -35 * DEG, 35 * DEG) * am]);
      }
    } else if (c.kind === "reach") {
      const tg = anchorOf(c.at, t, ctx, "chest");
      if (tg) {
        const side = c.arm === "L" ? -1 : 1;
        const shoulder = { x: m.x + Math.cos(m.yaw) * side * 1.55 * S, y: m.y + S * (info.hipY + 2), z: m.z - Math.sin(m.yaw) * side * 1.55 * S };
        let dx = tg.x - shoulder.x, dy = tg.y - shoulder.y, dz = tg.z - shoulder.z;
        const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        // into character-local frame (yaw)
        const lx = dx * Math.cos(m.yaw) - dz * Math.sin(m.yaw), lz = dx * Math.sin(m.yaw) + dz * Math.cos(m.yaw);
        const az = Math.asin(clamp(lx, -1, 1)), ax = Math.atan2(-lz, -dy);
        const base = ARM_CH[c.arm ?? "R"];
        vals.push([base, ax], [base + 2, az]);
      }
    }
    contribs.push({ layer: c.layer, order: c.t0, vals, w, add: c.add });
  }
  contribs.sort((p, q) => p.layer - q.layer || p.order - q.order);
  for (const c of contribs) {
    for (const [ch, v] of c.vals) {
      if (c.add) pose[ch] += v * c.w;
      else pose[ch] = lerp(pose[ch], v, c.w);
    }
  }

  /* face */
  const face = { ...FACE_DEFAULT } as FaceParams;
  const e0 = FACE_PRESETS[a.expr0];
  if (e0) Object.assign(face, e0);
  const fcs = a.faceClips as FaceClip[];
  const sorted = fcs.length > 1 ? [...fcs].sort((p, q) => p.t0 - q.t0) : fcs;
  let talk = 0;
  for (const c of sorted) {
    const w = wEnv(c, t);
    if (w <= 0.0005) continue;
    if (c.kind === "expr") {
      const target = { ...FACE_DEFAULT, ...(c.params ?? {}) } as FaceParams;
      (Object.keys(face) as (keyof FaceParams)[]).forEach((k) => (face[k] = lerp(face[k], target[k], w)));
    } else if (c.kind === "face") {
      for (const [k, v] of Object.entries(c.params ?? {})) face[k as keyof FaceParams] = lerp(face[k as keyof FaceParams], v as number, w);
    } else talk = Math.max(talk, w * (c.amount ?? 1));
  }
  if (talk > 0) face.mouth = Math.max(face.mouth, talk * speech(t) * 0.85);
  if (a.idle) face.eye *= blink(t, a.id.length + a.id.charCodeAt(0));

  let legScale = 1;
  const hy = pose[22];
  if (hy < 0 && info.hipY > 0) legScale = clamp((info.hipY + hy) / info.hipY, 0.35, 1);
  return { pose, face, m, legScale };
}

export { IS_ROT };
