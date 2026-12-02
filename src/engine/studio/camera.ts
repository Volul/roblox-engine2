/** Cinematic camera evaluation. Pure function of (scene, t): returns camera pose, lens and focus. */
import type { CompiledScene, CompiledShot } from "./compile";
import { anchorOf, type Anchor, type EvalCtx } from "./animation";
import { DEG, catmull, clamp, ease, lerp, noise1, smoothstep } from "./math";

export interface CamPose { pos: [number, number, number]; look: [number, number, number]; fov: number; roll: number; focus: number; dof: number; shake: number }

const sub3 = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len3 = (a: number[]) => Math.hypot(a[0], a[1], a[2]);

function evalShot(s: CompiledShot, t: number, ctx: EvalCtx, defaultTarget: string | undefined): CamPose {
  const dur = Math.max(1e-3, s.t1 - s.t0);
  const raw = clamp((t - s.t0) / dur);
  const u = s.ease !== undefined ? ease(s.ease, raw) : smoothstep(raw);
  const tgt = s.target ?? defaultTarget ?? "all";
  const sp = s.def.special;
  const first = (Object.values(ctx.actors)[0]?.S ?? 0.5) / 0.5;
  const lag = s.follow;
  const A: Anchor = anchorOf(tgt, t - lag, ctx, "feet") ?? { x: 0, y: 0, z: 0, yaw: 0 };
  const Anow: Anchor = anchorOf(tgt, t, ctx, "feet") ?? A;
  const sc = typeof tgt === "string" && tgt !== "all" && ctx.actors[tgt] ? ctx.actors[tgt].S / 0.5 : first;
  let pos: [number, number, number], look: [number, number, number];
  let fov = lerp(s.fov[0], s.fov[1], u);
  let focus = -1;

  if (sp === "static") {
    pos = (s.pos ?? [0, 3, 14]) as [number, number, number];
    const l = anchorOf(s.look ?? tgt, t, ctx, "chest") ?? Anow;
    look = [l.x, l.y, l.z];
  } else if (sp === "path" && s.path && s.path.length > 1) {
    const kf = [...s.path].sort((a, b) => a.t - b.t);
    const norm = kf.every((k) => k.t <= 1.0001);
    const tt = norm ? u : raw * dur;
    let k = 0;
    while (k < kf.length - 2 && kf[k + 1].t <= tt) k++;
    const f = clamp((tt - kf[k].t) / Math.max(1e-6, kf[k + 1].t - kf[k].t));
    const gp = (k + smoothstep(f)) / (kf.length - 1);
    pos = catmull(kf.map((q) => q.pos), gp) as [number, number, number];
    look = catmull(kf.map((q) => q.look ?? [Anow.x, Anow.y + 2 * sc, Anow.z]), gp) as [number, number, number];
    if (kf.every((q) => q.fov !== undefined)) fov = catmull(kf.map((q) => [q.fov!]), gp)[0] / s.zoom;
  } else if (sp === "ots" && s.with !== undefined) {
    const a = anchorOf(tgt, t, ctx, "head") ?? { x: 0, y: 3, z: 0, yaw: 0 }, b = anchorOf(s.with, t, ctx, "head") ?? { x: 4, y: 3, z: 0, yaw: 0 };
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
    const back = lerp(s.dist[0], s.dist[1], u) * sc, side = Math.sin(s.ang[0] * DEG) * back * 0.55;
    pos = [a.x - nx * back - nz * side, a.y + lerp(s.h[0], s.h[1], u), a.z - nz * back + nx * side];
    look = [b.x, b.y - 0.15 * sc, b.z];
    focus = Math.hypot(look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]);
  } else if (sp === "two" && s.with !== undefined) {
    const a = anchorOf(tgt, t, ctx, "feet") ?? { x: 0, y: 0, z: 0, yaw: 0 }, b = anchorOf(s.with, t, ctx, "feet") ?? { x: 4, y: 0, z: 0, yaw: 0 };
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, dx = b.x - a.x, dz = b.z - a.z, sep = Math.hypot(dx, dz) || 1;
    const px = -dz / sep, pz = dx / sep, side = s.ang[0] >= 0 ? 1 : -1;
    const dist = (sep * 1.35 + 8.5) * lerp(s.dist[0], s.dist[1], u);
    pos = [mx + px * dist * side, lerp(s.h[0], s.h[1], u), mz + pz * dist * side];
    look = [mx, 2.1 * sc, mz];
  } else if (sp === "pov") {
    const a = anchorOf(tgt, t, ctx, "head") ?? { x: 0, y: 3, z: 0, yaw: 0 };
    const yw = Anow.yaw;
    pos = [a.x + Math.sin(yw) * 0.7 * sc, a.y, a.z + Math.cos(yw) * 0.7 * sc];
    const bob = Math.sin(t * 7) * 0.02;
    look = [pos[0] + Math.sin(yw) * 10, pos[1] + bob - 0.2, pos[2] + Math.cos(yw) * 10];
  } else {
    // generic subject-relative orbit/dolly/crane/pan/tilt
    const spread = tgt === "all" ? Math.max(0, ...Object.values(ctx.actors).map((i) => { const p = anchorOf(i.actor.id, t, ctx, "feet")!; return Math.hypot(p.x - A.x, p.z - A.z); })) : 0;
    const dMul = tgt === "all" ? Math.max(1, 0.5 + spread / 7) : sc;
    const dist = lerp(s.dist[0], s.dist[1], u) * dMul;
    const h = lerp(s.h[0], s.h[1], u) * (sp ? 1 : Math.max(0.8, sc));
    const yawRef = lag > 0 ? A.yaw : (anchorOf(tgt, s.t0, ctx, "feet") ?? A).yaw;
    const az = yawRef + lerp(s.ang[0], s.ang[1], u) * DEG;
    let cx = A.x, cz = A.z;
    if (sp === "pan" || sp === "tilt") { const A0 = anchorOf(tgt, s.t0, ctx, "feet") ?? A; cx = A0.x; cz = A0.z; }
    pos = [cx + Math.sin(az) * dist, A.y + h, cz + Math.cos(az) * dist];
    if (sp === "pan" && s.with !== undefined) {
      const a = anchorOf(tgt, t, ctx, "chest") ?? Anow, b = anchorOf(s.with, t, ctx, "chest") ?? Anow;
      look = [lerp(a.x, b.x, u), lerp(a.y, b.y, u), lerp(a.z, b.z, u)];
    } else if (sp === "tilt") look = [Anow.x, lerp(0.3, 3.4 * sc, u), Anow.z];
    else look = [Anow.x, Anow.y + s.lookH * sc, Anow.z];
    if (tgt === "all") look[1] = 1.8;
  }
  if (focus < 0) focus = len3(sub3(look, pos));

  // explicit focus / rack focus
  if (s.focus !== undefined) {
    const f = s.focus as unknown;
    const fd = (x: unknown) => (typeof x === "number" ? x : (() => { const a = anchorOf(x as never, t, ctx, "head"); return a ? len3(sub3([a.x, a.y, a.z], pos)) : focus; })());
    if (typeof f === "object" && f !== null && !Array.isArray(f) && "from" in f) focus = lerp(fd((f as { from: unknown; to: unknown }).from), fd((f as { from: unknown; to: unknown }).to), smoothstep(raw));
    else focus = fd(f);
  }
  return { pos, look, fov, roll: s.roll * DEG, focus, dof: s.dof, shake: s.shake };
}

const mixPose = (a: CamPose, b: CamPose, u: number): CamPose => ({
  pos: [lerp(a.pos[0], b.pos[0], u), lerp(a.pos[1], b.pos[1], u), lerp(a.pos[2], b.pos[2], u)],
  look: [lerp(a.look[0], b.look[0], u), lerp(a.look[1], b.look[1], u), lerp(a.look[2], b.look[2], u)],
  fov: lerp(a.fov, b.fov, u), roll: lerp(a.roll, b.roll, u), focus: lerp(a.focus, b.focus, u), dof: lerp(a.dof, b.dof, u), shake: lerp(a.shake, b.shake, u),
});

export function evalCamera(sc: CompiledScene, t: number, ctx: EvalCtx): CamPose {
  const shots = sc.shots;
  let i = 0;
  for (let k = 0; k < shots.length; k++) if (shots[k].t0 <= t) i = k;
  const dt = sc.actors[0]?.id;
  const cur = shots[i];
  let p = evalShot(cur, t, ctx, dt);
  if (i > 0 && cur.blend > 0 && t - cur.t0 < cur.blend) {
    p = mixPose(evalShot(shots[i - 1], t, ctx, dt), p, smoothstep(clamp((t - cur.t0) / cur.blend)));
  }
  // handheld / shake: smooth layered noise (never robotic)
  if (p.shake > 0) {
    const k = p.shake;
    p.pos = [p.pos[0] + noise1(t * 1.3, 1) * 0.07 * k, p.pos[1] + noise1(t * 1.7, 2) * 0.05 * k, p.pos[2] + noise1(t * 1.1, 3) * 0.07 * k];
    p.look = [p.look[0] + noise1(t * 2.1, 4) * 0.12 * k, p.look[1] + noise1(t * 2.5, 5) * 0.1 * k, p.look[2] + noise1(t * 1.9, 6) * 0.12 * k];
    p.roll += noise1(t * 1.5, 7) * 0.012 * k;
  }
  if (p.pos[1] < 0.35) p.pos[1] = 0.35;
  return p;
}
