/**
 * Scene interpreter / compiler: ProjectJSON -> CompiledProject.
 * Resolves inheritance (project -> scene -> actor -> action), expands presets & macros into primitives,
 * simulates movement so interactions (walk to/look at/face other characters) resolve, and produces a compact
 * timeline that the runtime can evaluate at ANY time t without state (deterministic, random-access).
 */
import type { Action, Beat, EffectDef, LightingDef, NarrationLine, ProjectJSON, SceneDef, Shot, Target, Vec2, Vec3 } from "./schema";
import type { Spec } from "../character";
import { FACE_PRESETS, type FaceParams } from "../character";
import * as L from "./library";
import { BEATS } from "./beats";
import { applyGrade, blendState, hourState, overrideState } from "./lighting";
import { DEG, clamp, ease as easeFn, lerp, smoothstep, angLerp, type Ease } from "./math";

/* ------------------------------------------------------------------ channels */
export const JOINTS = ["body", "torso", "head", "armL", "armR", "legL", "legR"] as const;
export const NCH = 27; // 7 rot joints * 3 + hip(3) + offset(3)
const AX: Record<string, number> = { x: 0, y: 1, z: 2 };
export const IS_ROT = (ch: number) => ch < 21;
export function chIndex(name: string): number {
  const [j, a] = name.split(".");
  const ax = a === undefined ? 0 : AX[a];
  if (ax === undefined) return -1;
  const ji = (JOINTS as readonly string[]).indexOf(j);
  if (ji >= 0) return ji * 3 + ax;
  if (j === "hip") return 21 + ax;
  if (j === "offset") return 24 + ax;
  return -1;
}
export const CHANNEL_DOC = "Joints (degrees): body(whole-body rotation, pitch=x), torso, head, armL, armR, legL, legR as [x,y,z]; hip=[x,y,z] studs (lowers/shifts pelvis); offset=[x,y,z] studs (moves whole body). Axes: x=pitch(+forward/down), y=yaw(+toward character's left), z=roll.";

/* ------------------------------------------------------------------ compiled types */
export interface Track { ch: number; pts: Array<[number, number, Ease | undefined]> }
export interface Clip {
  kind: "tracks" | "osc" | "look" | "reach";
  t0: number; t1: number; layer: number; w: number; fin: number; fout: number; add: boolean; hold: boolean;
  tracks?: Track[]; osc?: Array<{ ch: number; amp: number; freq: number; phase: number }>;
  at?: Target; arm?: "L" | "R"; amount?: number; ease?: Ease;
}
export interface FaceClip {
  kind: "expr" | "face" | "talk"; t0: number; t1: number; fin: number; fout: number; hold: boolean; w: number;
  params?: Partial<FaceParams>; amount?: number;
}
export interface MoveSeg {
  kind: "move" | "turn" | "place" | "jump";
  t0: number; t1: number; pts: Vec2[]; cum: number[]; len: number; ease?: Ease;
  yaw0: number; yawMode: "travel" | "keep" | "fixed" | "turn"; yawEnd: number; yawFixed: number;
  odo0: number; style: string; jumpH: number;
  endX: number; endZ: number; endYaw: number; odo1: number;
}
export interface CompiledActor {
  id: string; init: { x: number; z: number; yaw: number; y: number };
  visible: boolean; idle: boolean; segs: MoveSeg[]; clips: Clip[]; faceClips: FaceClip[]; held: Array<{ t: number; held: string | null }>; held0: string | null; expr0: string;
}
export interface CompiledShot {
  t0: number; t1: number; preset: string; def: L.CamPreset;
  target?: Target; with?: Target; dist: [number, number]; h: [number, number]; ang: [number, number]; fov: [number, number];
  lookH: number; follow: number; shake: number; roll: number; pos?: Vec3; look?: Target; path?: Shot["path"]; ease?: Ease; blend: number;
  dof: number; focus?: Shot["focus"]; zoom: number;
}
export interface FxInstance { fx: string; t0: number; t1: number; at?: Vec3; target?: string; offset: Vec3; size: number; rate: number; intensity: number; color?: number; to?: Vec3; angle?: number; mode?: string; flicker?: number; seed: number; [k: string]: unknown }
export interface LightKey { t: number; blend: number; state?: L.LightState; hours?: [number, number]; dur?: number; over?: Record<string, unknown>; grade?: string }
export interface Weather { type: string; intensity: number; wind: number }
export interface SfxEvent { t: number; sound: string; vol: number }
export interface CompiledScene {
  id: string; t0: number; dur: number;
  env: { preset: string; params: Record<string, unknown> };
  light: LightKey[]; weather: Weather; actors: CompiledActor[]; shots: CompiledShot[]; fx: FxInstance[];
  props: Array<{ type: string; at?: number[]; [k: string]: unknown }>;
  sfx: SfxEvent[]; music: { mood: string; vol: number } | null;
  narration: Array<{ t0: number; t1: number; text: string; who?: string; audio?: string }>;
  transIn: { type: string; dur: number }; transOut: { type: string; dur: number };
}
export interface CompiledProject {
  title: string; width: number; height: number; fps: number; duration: number; frames: number;
  characters: Record<string, Spec>; scenes: CompiledScene[]; captions: boolean; grade: string;
}
export interface CompileIssue { level: "error" | "warning"; path: string; message: string }

/* ------------------------------------------------------------------ gait styles */
export interface GaitStyle { amp: number; arm: number; bounce: number; lean: number; speed: number; twist: number; hip: number; sway: number; head: number; limp: number }
const G = (o: Partial<GaitStyle>): GaitStyle => ({ amp: 0.7, arm: 0.6, bounce: 0.1, lean: 0.03, speed: 2.4, twist: 0.06, hip: 0, sway: 0, head: 0, limp: 0, ...o });
export const GAIT: Record<string, GaitStyle> = {
  normal: G({}),
  confident: G({ amp: 0.62, arm: 0.38, bounce: 0.07, lean: -0.03, speed: 2.2, twist: 0.1, head: -0.03 }),
  sneak: G({ amp: 0.5, arm: 0.2, bounce: 0.02, lean: 0.2, speed: 1.1, hip: -0.55, head: -0.1 }),
  tired: G({ amp: 0.4, arm: 0.18, bounce: 0.03, lean: 0.24, speed: 1.2, head: 0.25 }),
  limp: G({ amp: 0.45, arm: 0.2, lean: 0.1, speed: 1.1, limp: 1, sway: 0.1 }),
  stagger: G({ amp: 0.5, arm: 0.5, lean: 0.12, speed: 1.4, sway: 0.22, twist: 0.2 }),
  panic: G({ amp: 1.1, arm: 1.3, bounce: 0.3, lean: 0.32, speed: 6.5, twist: 0.2, head: -0.1 }),
  march: G({ amp: 0.75, arm: 0.85, bounce: 0.12, speed: 2.4, twist: 0.02 }),
  run: G({ amp: 1.15, arm: 1.2, bounce: 0.28, lean: 0.28, speed: 5.5, twist: 0.15 }),
  slowmo: G({ amp: 0.75, arm: 0.45, bounce: 0.06, lean: -0.02, speed: 0.9, twist: 0.08, head: -0.02 }),
};

/* ------------------------------------------------------------------ helpers */
export function parseAction(a: Action | string): Action {
  if (typeof a !== "string") {
    const o = { ...a };
    if (o.preset && !o.do) o.do = o.preset;
    if (o.duration !== undefined && o.dur === undefined) o.dur = o.duration;
    return o;
  }
  const toks = a.trim().split(/\s+/);
  const o: Action = { do: toks[0] };
  for (const tk of toks.slice(1)) {
    if (/^@-?[\d.]+$/.test(tk)) o.t = parseFloat(tk.slice(1));
    else if (/^-?[\d.]+s?$/.test(tk)) o.dur = parseFloat(tk);
    else if (tk === "par") o.par = true;
    else if (tk === "hold") o.hold = true;
    else if (tk.includes("=")) {
      const [k, v] = [tk.slice(0, tk.indexOf("=")), tk.slice(tk.indexOf("=") + 1)];
      const val = (x: string): unknown => (/^-?[\d.]+$/.test(x) ? parseFloat(x) : x === "true" ? true : x === "false" ? false : x === "null" ? null : x);
      o[k] = v.includes(",") ? v.split(",").map(val) : val(v);
    }
  }
  return o;
}
/** Shot shorthand: "close_up 3 target=hero zoom=1.2" */
export function parseShot(c: Shot | string): Shot {
  if (typeof c !== "string") return { ...c };
  const a = parseAction(c);
  const { do: d, ...rest } = a;
  return { preset: d, ...rest } as Shot;
}
const sceneEnvName = (s: SceneDef) => (typeof (s.environment ?? s.env) === "string" ? ((s.environment ?? s.env) as string) : ((s.environment ?? s.env) as { preset?: string } | undefined)?.preset);

/* ------------------------------------------------------------------ actor kinematics (shared with runtime) */
export interface Motion { x: number; z: number; y: number; yaw: number; speed: number; fwd: number; odo: number; style: string; jump: boolean }
function polyAt(seg: MoveSeg, s: number): { x: number; z: number; hd: number } {
  const { pts, cum } = seg;
  if (pts.length === 1 || seg.len < 1e-6) return { x: pts[0][0], z: pts[0][1], hd: seg.yaw0 };
  s = clamp(s, 0, seg.len);
  let i = 1;
  while (i < cum.length - 1 && cum[i] < s) i++;
  const a = pts[i - 1], b = pts[i], l = cum[i] - cum[i - 1] || 1, u = (s - cum[i - 1]) / l;
  return { x: lerp(a[0], b[0], u), z: lerp(a[1], b[1], u), hd: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}
function evalSeg(seg: MoveSeg, t: number) {
  const dur = Math.max(1e-6, seg.t1 - seg.t0), u = clamp((t - seg.t0) / dur);
  const e = easeFn(seg.ease, u);
  const s = e * seg.len;
  const p = polyAt(seg, s);
  let yaw = seg.yaw0;
  if (seg.yawMode === "travel" && seg.len > 1e-3) {
    const a = polyAt(seg, s - 0.5).hd, b = polyAt(seg, s + 0.5).hd;
    const hd = angLerp(a, b, 0.5);
    yaw = angLerp(seg.yaw0, hd, smoothstep(clamp((t - seg.t0) / Math.min(0.45, dur * 0.5))));
  } else if (seg.yawMode === "fixed") yaw = angLerp(seg.yaw0, seg.yawFixed, smoothstep(clamp((t - seg.t0) / Math.min(0.5, dur * 0.5))));
  else if (seg.yawMode === "turn") yaw = lerp(seg.yaw0, seg.yawEnd, e);
  let y = 0;
  if (seg.kind === "jump") y = seg.jumpH * 4 * u * (1 - u);
  return { x: p.x, z: p.z, yaw, y, odo: seg.odo0 + s };
}
export function stateAt(a: CompiledActor, t: number): Motion {
  const segs = a.segs;
  let lo = 0, hi = segs.length - 1, idx = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (segs[m].t0 <= t) { idx = m; lo = m + 1; } else hi = m - 1; }
  if (idx < 0) return { x: a.init.x, z: a.init.z, y: a.init.y, yaw: a.init.yaw, speed: 0, fwd: 0, odo: 0, style: "normal", jump: false };
  const s = segs[idx];
  if (t >= s.t1) return { x: s.endX, z: s.endZ, y: a.init.y, yaw: s.endYaw, speed: 0, fwd: 0, odo: s.odo1, style: s.style, jump: false };
  const c = evalSeg(s, t), dt = 0.06;
  const c0 = evalSeg(s, Math.max(s.t0, t - dt)), c1 = evalSeg(s, Math.min(s.t1, t + dt));
  const span = Math.min(s.t1, t + dt) - Math.max(s.t0, t - dt) || 1;
  const vx = (c1.x - c0.x) / span, vz = (c1.z - c0.z) / span;
  const speed = Math.hypot(vx, vz);
  const fwd = vx * Math.sin(c.yaw) + vz * Math.cos(c.yaw);
  return { x: c.x, z: c.z, y: a.init.y + c.y, yaw: c.yaw, speed, fwd, odo: c.odo, style: s.style, jump: s.kind === "jump" };
}

/* ------------------------------------------------------------------ lighting eval */
export function lightStateAt(sc: CompiledScene, t: number): L.LightState {
  const ks = sc.light;
  let i = 0;
  for (let k = 0; k < ks.length; k++) if (ks[k].t <= t) i = k;
  const keyState = (k: LightKey, tt: number) => {
    let s = k.hours ? hourState(lerp(k.hours[0], k.hours[1], clamp((tt - k.t) / Math.max(0.001, k.dur ?? 1)))) : k.state!;
    if (k.over) s = overrideState(s, k.over);
    return applyGrade(s, k.grade);
  };
  const cur = ks[i];
  if (i === 0 || cur.blend <= 0) return keyState(cur, t);
  const u = clamp((t - cur.t) / cur.blend);
  if (u >= 1) return keyState(cur, t);
  return blendState(keyState(ks[i - 1], cur.t), keyState(cur, t), smoothstep(u));
}

/* ------------------------------------------------------------------ main compile */
interface Lane { actor: string; items: Action[]; cursor: number; lastStart: number }

export function compileProject(json: ProjectJSON): { project: CompiledProject; issues: CompileIssue[] } {
  const issues: CompileIssue[] = [];
  const pj = json.project ?? {};
  const style = pj.style ?? {};
  const res = L.RESOLUTIONS[pj.resolution ?? "1920x1080"] ?? (() => {
    const m = /^(\d+)x(\d+)$/.exec(pj.resolution ?? "");
    return m ? ([+m[1], +m[2]] as [number, number]) : ([1920, 1080] as [number, number]);
  })();
  const fps = pj.fps ?? 30;
  const defaults = pj.defaults ?? {};
  const userMacros = json.library?.animations ?? {};
  const userCams = json.library?.cameras ?? {};
  const userLight = json.library?.lighting ?? {};

  const characters: Record<string, Spec> = {};
  for (const c of json.characters ?? []) characters[c.id] = L.buildSpec(c.id, c.template, c.appearance, c.scale, c.name);

  const scenes: CompiledScene[] = [];
  let tCursor = 0;
  (json.scenes ?? []).forEach((sd, si) => {
    try {
      const cs = compileScene(sd, si, tCursor);
      scenes.push(cs);
      tCursor += cs.dur;
    } catch (e) {
      issues.push({ level: "error", path: `scenes[${si}]`, message: `compile failed: ${(e as Error).message}` });
    }
  });
  if (scenes.length) {
    const last = scenes[scenes.length - 1];
    if (last.transOut.type === "cut") last.transOut = { type: "fade", dur: 0.9 };
    scenes[0].transIn = scenes[0].transIn.type === "cut" ? { type: "fade", dur: 0.7 } : scenes[0].transIn;
  }
  const duration = tCursor;
  return {
    project: { title: pj.title ?? "Untitled", width: res[0], height: res[1], fps, duration, frames: Math.ceil(duration * fps), characters, scenes, captions: style.captions !== false, grade: style.grade ?? "cinematic" },
    issues,
  };

  /* ---------------- scene */
  function compileScene(sd: SceneDef, si: number, t0Global: number): CompiledScene {
    const sid = sd.id ?? `scene_${si + 1}`;
    const envName = sceneEnvName(sd) ?? style.environment ?? "void";
    const envObj = (typeof (sd.environment ?? sd.env) === "object" ? (sd.environment ?? sd.env) : {}) as Record<string, unknown>;
    const { preset: _p, ...envParams } = envObj;
    void _p;
    const envDoc = L.ENVIRONMENTS[envName];

    /* actors */
    const actorDefs = sd.actors ?? [];
    const ids = actorDefs.map((a) => (a.character ?? a.c) as string);
    const actors: CompiledActor[] = actorDefs.map((ad, i) => {
      const id = ids[i];
      const at = ad.at ?? [(i - (actorDefs.length - 1) / 2) * 4.5, 0];
      return {
        id, init: { x: at[0], z: at[1], yaw: typeof ad.face === "number" ? ad.face * DEG : 0, y: ad.y ?? 0 },
        visible: ad.visible !== false, idle: ad.idle !== false, segs: [], clips: [], faceClips: [], held: [], held0: ad.held ?? characters[id]?.held ?? null, expr0: ad.expr ?? "neutral",
      };
    });
    const byId: Record<string, CompiledActor> = Object.fromEntries(actors.map((a) => [a.id, a]));
    const scaleOf = (id: string) => 0.5 * (characters[id]?.scale ?? 1) * (characters[id]?.proportions?.height ?? 1);
    const xz = (t: Target | number | undefined, time: number): Vec2 | undefined => {
      if (t === undefined || typeof t === "number") return undefined;
      if (typeof t === "string") {
        if (t === "all") { const ps = actors.map((a) => stateAt(a, time)); return [ps.reduce((s, p) => s + p.x, 0) / (ps.length || 1), ps.reduce((s, p) => s + p.z, 0) / (ps.length || 1)]; }
        const a = byId[t]; if (!a) return undefined; const m = stateAt(a, time); return [m.x, m.z];
      }
      return [t[0], t.length === 3 ? t[2] : t[1]];
    };
    // initial facing toward targets (second pass: positions are known)
    actorDefs.forEach((ad, i) => {
      if (ad.face !== undefined && typeof ad.face !== "number") {
        const p = xz(ad.face as Target, 0);
        if (p) actors[i].init.yaw = Math.atan2(p[0] - actors[i].init.x, p[1] - actors[i].init.z);
      }
    });

    /* ---- primitive compilation */
    const allFx: FxInstance[] = [];
    const sfx: SfxEvent[] = [];
    const lightKeys: LightKey[] = [];
    const shotsRaw: Array<Shot & { t0?: number }> = [];
    let maxEnd = 0;
    const note = (t: number) => { if (t > maxEnd) maxEnd = t; };

    const pushSeg = (a: CompiledActor, seg: MoveSeg) => {
      const prev = a.segs[a.segs.length - 1];
      if (prev && seg.t0 < prev.t1) {
        const m = evalSeg(prev, seg.t0);
        prev.t1 = seg.t0; prev.endX = m.x; prev.endZ = m.z; prev.endYaw = m.yaw; prev.odo1 = m.odo;
      }
      a.segs.push(seg);
    };
    const mkSeg = (a: CompiledActor, kind: MoveSeg["kind"], t0: number, t1: number, pts: Vec2[], o: Partial<MoveSeg>): MoveSeg => {
      const st = stateAt(a, t0);
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const len = cum[cum.length - 1];
      const last = pts[pts.length - 1];
      const seg: MoveSeg = { kind, t0, t1, pts, cum, len, yaw0: st.yaw, yawMode: "keep", yawEnd: st.yaw, yawFixed: st.yaw, odo0: st.odo, style: "normal", jumpH: 0, endX: last[0], endZ: last[1], endYaw: st.yaw, odo1: st.odo + len, ...o };
      if (seg.yawMode === "travel" && len > 1e-3) {
        const n = pts.length; seg.endYaw = Math.atan2(pts[n - 1][0] - pts[n - 2][0], pts[n - 1][1] - pts[n - 2][1]);
      } else if (seg.yawMode === "fixed") seg.endYaw = seg.yawFixed;
      else if (seg.yawMode === "turn") seg.endYaw = seg.yawEnd;
      return seg;
    };

    const compileMove = (a: CompiledActor, ac: Action, t0: number, kind: string): number => {
      const st = stateAt(a, t0);
      const styleName = (ac.style as string) ?? (kind === "run" ? "run" : kind === "sneak" ? "sneak" : "normal");
      const gs = GAIT[styleName] ?? GAIT.normal;
      const pts: Vec2[] = [[st.x, st.z]];
      let yawMode: MoveSeg["yawMode"] = ac.dir && ac.dir !== "fwd" ? "keep" : "travel";
      let yawFixed = st.yaw;
      if (ac.path) ac.path.forEach((p) => pts.push([p[0], p[1]]));
      else if (ac.to !== undefined && typeof ac.to !== "number") {
        const tp = xz(ac.to, t0);
        if (tp) {
          const dx = tp[0] - st.x, dz = tp[1] - st.z, d = Math.hypot(dx, dz) || 1, stop = typeof ac.to === "string" ? (ac.stop ?? 0) : 0;
          pts.push([tp[0] - (dx / d) * stop, tp[1] - (dz / d) * stop]);
        }
      } else if (ac.dist !== undefined) {
        const off = { fwd: 0, back: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 }[ac.dir ?? "fwd"] ?? 0;
        const h = st.yaw + off;
        pts.push([st.x + Math.sin(h) * ac.dist, st.z + Math.cos(h) * ac.dist]);
      }
      if (ac.face === "keep") yawMode = "keep"; else if (ac.face === "travel") yawMode = "travel";
      else if (typeof ac.face === "number") { yawMode = "fixed"; yawFixed = ac.face * DEG; }
      else if (ac.face !== undefined) { const p = xz(ac.face as Target, t0); if (p) { yawMode = "fixed"; yawFixed = Math.atan2(p[0] - st.x, p[1] - st.z); } }
      const seg0 = mkSeg(a, "move", t0, t0 + 1, pts, {});
      const speed = ac.speed ?? gs.speed;
      const dur = ac.dur ?? (seg0.len > 1e-3 ? seg0.len / Math.max(0.05, speed) : 0.4);
      const seg = mkSeg(a, "move", t0, t0 + dur, pts, { yawMode, yawFixed, ease: ac.ease, style: styleName });
      pushSeg(a, seg);
      return t0 + dur;
    };

    const compileTurn = (a: CompiledActor, ac: Action, t0: number): number => {
      const st = stateAt(a, t0);
      let end = st.yaw;
      if (typeof ac.to === "number") end = st.yaw + angDiff(st.yaw, ac.to * DEG);
      else if (typeof ac.by === "number") end = st.yaw + ac.by * DEG;
      else if (typeof ac.face === "number") end = st.yaw + angDiff(st.yaw, ac.face * DEG);
      else {
        const p = xz((ac.face ?? ac.at ?? ac.to) as Target | undefined, t0);
        if (p) end = st.yaw + angDiff(st.yaw, Math.atan2(p[0] - st.x, p[1] - st.z));
      }
      const dur = ac.dur ?? Math.max(0.5, (Math.abs(end - st.yaw) / Math.PI) * 1.2);
      pushSeg(a, mkSeg(a, "turn", t0, t0 + dur, [[st.x, st.z]], { yawMode: "turn", yawEnd: end, ease: ac.ease ?? "inOut", style: "normal" }));
      return t0 + dur;
    };

    const chOf = (joints: Record<string, number[]> | undefined, valueAt?: (ch: number, v: number) => void) => {
      if (!joints) return;
      for (const [j, arr] of Object.entries(joints)) {
        if (!Array.isArray(arr)) continue;
        arr.forEach((v, ax) => {
          if (typeof v !== "number") return;
          const ch = chIndex(`${j}.${"xyz"[ax]}`);
          if (ch >= 0) valueAt?.(ch, IS_ROT(ch) ? v * DEG : v);
        });
      }
    };

    const baseClip = (ac: Action, t0: number, dur: number, kind: Clip["kind"]): Clip => {
      const hold = ac.hold === true;
      const fin = ac.in ?? Math.min(0.3, dur * 0.4);
      const fout = ac.out ?? Math.min(0.3, dur * 0.4);
      return { kind, t0, t1: t0 + dur, layer: ac.layer ?? 1, w: ac.w ?? 1, fin: Math.max(0.001, fin), fout: Math.max(0.001, fout), add: ac.add === true, hold, ease: ac.ease };
    };

    const faceClip = (ac: Action, t0: number, kind: FaceClip["kind"], params: Partial<FaceParams>, hold: boolean, dur: number): FaceClip => ({
      kind, t0, t1: t0 + dur, fin: ac.in ?? Math.min(0.35, Math.max(0.05, dur * 0.4)), fout: ac.out ?? 0.35, hold, w: ac.w ?? 1, params, amount: typeof ac.amount === "number" ? ac.amount : undefined,
    });

    const compilePrim = (a: CompiledActor, ac: Action, t0: number): number => {
      const name = ac.do ?? "";
      const dur = ac.dur;
      switch (name) {
        case "walk": case "run": case "sneak": case "move": return compileMove(a, ac, t0, name);
        case "step": {
          const n = (ac.n as number) ?? 2, S = scaleOf(a.id);
          return compileMove(a, { ...ac, dist: ac.dist ?? n * 1.5 * S, dir: ac.dir ?? "back", dur: dur ?? n * 0.5, face: ac.face ?? "keep", style: ac.style ?? "normal", ease: ac.ease ?? "inOut" }, t0, "walk");
        }
        case "turn": return compileTurn(a, ac, t0);
        case "jump": {
          const st = stateAt(a, t0), d = dur ?? 0.9, dist = ac.dist ?? 0;
          const pts: Vec2[] = [[st.x, st.z], [st.x + Math.sin(st.yaw) * dist, st.z + Math.cos(st.yaw) * dist]];
          pushSeg(a, mkSeg(a, "jump", t0, t0 + d, pts, { jumpH: (ac.height as number) ?? 1.8, yawMode: "keep", ease: "linear", style: "normal" }));
          return t0 + d;
        }
        case "place": {
          const p = xz(ac.to as Target, t0);
          const st = stateAt(a, t0);
          const q = p ?? [st.x, st.z];
          let yaw = st.yaw;
          if (typeof ac.face === "number") yaw = ac.face * DEG; else if (ac.face !== undefined) { const f = xz(ac.face as Target, t0); if (f) yaw = Math.atan2(f[0] - q[0], f[1] - q[1]); }
          pushSeg(a, mkSeg(a, "place", t0, t0, [q], { yawMode: "keep", yawEnd: yaw, endYaw: yaw, endX: q[0], endZ: q[1], odo1: st.odo }));
          return t0;
        }
        case "wait": return t0 + (dur ?? 1);
        case "pose": case "lean": case "shift": {
          const d = dur ?? 0.8, c = baseClip(ac, t0, d, "tracks");
          const tracks: Track[] = [];
          const joints = { ...(ac.joints ?? {}) } as Record<string, number[]>;
          if (name === "lean") { joints.torso = [(ac.amount as number) ?? 15, 0, (ac.side as number) ?? 0]; if (ac.amount) joints.hip = [0, -0.05 * Math.abs(ac.amount as number) / 10, 0]; }
          if (name === "shift") { const s = (ac.side as number) ?? 0.5; joints.hip = [s * 0.3, 0, 0]; joints.torso = [0, 0, -s * 5]; joints.head = [0, 0, s * 3]; joints.legL = [0, 0, s * 4]; joints.legR = [0, 0, s * 4]; }
          chOf(joints, (ch, v) => tracks.push({ ch, pts: [[0, v, undefined]] }));
          c.tracks = tracks; a.clips.push(c); note(t0 + d); return t0 + d;
        }
        case "keys": {
          const keys = [...(ac.keys ?? [])].sort((p, q) => p.t - q.t);
          const d = dur ?? (keys.length ? keys[keys.length - 1].t : 1), c = baseClip(ac, t0, d, "tracks");
          const map = new Map<number, Track>();
          keys.forEach((k) => chOf(k.joints, (ch, v) => { if (!map.has(ch)) map.set(ch, { ch, pts: [] }); map.get(ch)!.pts.push([k.t, v, k.ease ?? ac.ease]); }));
          c.tracks = [...map.values()]; c.ease = undefined; a.clips.push(c); note(t0 + d); return t0 + d;
        }
        case "osc": {
          const d = dur ?? 1, c = baseClip(ac, t0, d, "osc");
          c.add = ac.add !== false;
          c.osc = (ac.osc ?? []).map((o) => { const ch = chIndex(o.ch); return { ch, amp: IS_ROT(ch) ? o.amp * DEG : o.amp, freq: o.freq, phase: o.phase ?? 0 }; }).filter((o) => o.ch >= 0);
          a.clips.push(c); note(t0 + d); return t0 + d;
        }
        case "look": case "reach": {
          const d = dur ?? 1.5, c = baseClip(ac, t0, d, name);
          c.at = (ac.at ?? ac.to) as Target | undefined; c.arm = (ac.arm as "L" | "R") ?? "R"; c.amount = (ac.amount as number) ?? 1;
          a.clips.push(c); note(t0 + d); return t0 + d;
        }
        case "expr": {
          const base = (ac.expr as string) in FACE_PRESETS ? FACE_PRESETS[ac.expr as string] : FACE_PRESETS.neutral;
          const hold = dur === undefined;
          a.faceClips.push(faceClip(ac, t0, "expr", base, hold, dur ?? 0.35)); note(t0 + (dur ?? 0.35)); return t0 + (dur ?? 0);
        }
        case "face": {
          const hold = dur === undefined;
          a.faceClips.push(faceClip(ac, t0, "face", (ac as { face?: Partial<FaceParams> }).face && typeof ac.face === "object" ? (ac.face as Partial<FaceParams>) : {}, hold, dur ?? 0.35)); note(t0 + (dur ?? 0.35)); return t0 + (dur ?? 0);
        }
        case "talk": {
          const d = dur ?? 2; a.faceClips.push(faceClip(ac, t0, "talk", {}, false, d)); note(t0 + d); return t0 + d;
        }
        case "hold": {
          a.held.push({ t: t0, held: (ac.held as string | null) ?? null }); return t0;
        }
        default:
          issues.push({ level: "warning", path: `${sid}.${a.id}`, message: `unknown action "${name}" skipped` });
          return t0;
      }
    };

    /* ---- macro expansion */
    const expand = (ac: Action, t0: number, depth = 0): Action[] => {
      const name = ac.do ?? "";
      const def = (userMacros[name] ? { desc: "", dur: ac.dur ?? 1, steps: userMacros[name] } : L.MACROS[name]) as L.MacroDef | undefined;
      if (!def || depth > 4) return [{ ...ac, t: t0 }];
      const dur = ac.dur ?? def.dur, k = dur / def.dur;
      const out: Action[] = [];
      const inherit: (keyof Action)[] = ["layer", "w", "ease", "speed", "to", "path", "dist", "dir", "stop", "face", "style", "at", "arm", "joints", "held", "amount", "n", "height", "hold", "add", "expr"];
      for (const raw of def.steps) {
        const st = parseAction(raw);
        const s: Action = { ...st };
        s.t = t0 + (st.t ?? 0) * k;
        if (st.dur !== undefined) s.dur = st.dur * k;
        else if (ac.dur !== undefined && (st.do === "walk" || st.do === "run" || st.do === "turn")) s.dur = ac.dur;
        if (st.in !== undefined) s.in = st.in * k;
        if (st.out !== undefined) s.out = st.out * k;
        if (st.keys) s.keys = st.keys.map((q) => ({ ...q, t: q.t * k }));
        // placeholders
        for (const [kk, v] of Object.entries(s)) if (typeof v === "string" && v.startsWith("$")) { const r = (ac as Record<string, unknown>)[v.slice(1)]; if (r === undefined) delete s[kk]; else s[kk] = r; }
        // inheritance from the calling action (only where the step doesn't define it)
        for (const ik of inherit) if (s[ik] === undefined && ac[ik] !== undefined && !(ik === "expr" && s.do !== "expr") && !(ik === "joints" && s.do !== "pose")) s[ik] = ac[ik];
        if (L.MACROS[s.do ?? ""] || userMacros[s.do ?? ""]) out.push(...expand(s, s.t, depth + 1)); else out.push(s);
      }
      return out;
    };

    /* ---- lanes */
    const lanes: Lane[] = [];
    const startOf = (ln: Lane) => { const a = ln.items[0]; return a.t ?? (a.par ? ln.lastStart : ln.cursor); };
    actorDefs.forEach((ad, i) => {
      if (!ad.actions?.length) return;
      lanes.push({ actor: ids[i], items: ad.actions.map((x) => ({ ...defaults, ...parseAction(x) })), cursor: 0, lastStart: 0 });
    });
    const runItem = (ln: Lane) => {
      const ac = ln.items.shift()!;
      const a = byId[ln.actor];
      if (!a) return;
      const t0 = ac.t ?? (ac.par ? ln.lastStart : ln.cursor);
      let end = t0;
      for (const step of expand(ac, t0)) end = Math.max(end, compilePrim(a, step, step.t ?? t0));
      ln.cursor = ac.par ? Math.max(ln.cursor, end) : end;
      ln.lastStart = t0;
      note(end);
    };

    /* ---- beats */
    const beats: Array<{ b: Beat; t: number; d: number }> = [];
    let bc = 0;
    (sd.beats ?? []).forEach((b) => {
      const doc = BEATS[b.preset];
      const d = b.dur ?? b.duration ?? doc?.defaultDur ?? 6;
      const t = b.t ?? bc; bc = t + d; beats.push({ b, t, d });
    });
    let bi = 0;
    const expandBeat = (b: Beat, T: number, d: number) => {
      const doc = BEATS[b.preset];
      if (!doc) { issues.push({ level: "error", path: `${sid}.beats`, message: `unknown preset "${b.preset}"` }); return; }
      const tgt = (b.target as string | undefined) ?? ids[0];
      const env = {
        dur: d, target: tgt, with: b.with as string | undefined, actors: ids,
        pos: (id: string): Vec2 => { const s = byId[id] ? stateAt(byId[id], T) : { x: 0, z: 0 }; return [s.x, s.z]; },
        yaw: (id: string) => (byId[id] ? stateAt(byId[id], T).yaw : 0),
      };
      const out = doc.fn({ ...b, target: tgt }, env);
      // actions -> new lanes (explicit absolute times)
      const addLane = (id: string, list: Array<Action | string>, absolute: boolean) => {
        if (!byId[id]) { issues.push({ level: "error", path: `${sid}.beats`, message: `beat "${b.preset}" references unknown character "${id}"` }); return; }
        const items = list.map((x) => { const p = { ...defaults, ...parseAction(x) }; if (p.t !== undefined) p.t += T; return p; });
        if (absolute) items.sort((p, q) => (p.t ?? 0) - (q.t ?? 0));
        lanes.push({ actor: id, items, cursor: T, lastStart: T });
      };
      for (const [id, list] of Object.entries(out.actions)) addLane(id, list, true);
      for (const [id, list] of Object.entries(b.actions ?? {})) addLane(id, list, false);
      // camera
      let cams = out.camera.map((c) => ({ ...c }));
      const bcam = typeof b.camera === "string" ? parseShot(b.camera) : (b.camera as Partial<Shot> | undefined);
      if (bcam) {
        if (Array.isArray((bcam as { shots?: Shot[] }).shots)) cams = (bcam as { shots: Shot[] }).shots.map((c) => ({ ...c }));
        else {
          const { zoom, dof, shake, blend, focus, ...rest } = bcam as Record<string, unknown>;
          cams = cams.map((c) => {
            const g = { ...c } as Record<string, unknown>;
            for (const [kk, v] of Object.entries({ zoom, dof, shake, blend, focus })) if (v !== undefined) g[kk] = v;
            if (c.main) Object.assign(g, rest);
            return g as Shot;
          });
        }
      }
      let cc = T;
      cams.forEach((c, i) => {
        const cd = (c.dur ?? c.duration) as number | undefined;
        const nextDefined = i === cams.length - 1;
        const dd = cd ?? (nextDefined ? Math.max(0.5, T + d - cc) : d / cams.length);
        shotsRaw.push({ ...c, t0: c.t !== undefined ? T + c.t : cc, dur: dd, duration: undefined });
        cc += dd;
      });
      (out.fx ?? []).forEach((f) => pushFx({ ...f, t: (f.t ?? 0) + T }));
      (out.sfx ?? []).forEach((s) => pushSfx({ ...s, t: s.t + T }));
      const lt = b.lighting ?? out.lighting;
      if (lt) pushLight(lt, T, 1.2);
      if (out.music && !sd.music && !musicOverride) musicOverride = out.music;
      note(T + d);
    };
    let musicOverride: string | undefined;

    /* ---- effects, sfx, lighting pushers */
    const pushFx = (f: EffectDef) => {
      const t0 = f.t ?? 0;
      const dur = f.dur ?? f.duration;
      const kindInfo = L.EFFECTS[f.fx];
      const isOne = f.fx === "explosion";
      const at3: Vec3 | undefined = f.at ? (f.at.length === 2 ? [f.at[0], 0.2, f.at[1]] : (f.at as Vec3)) : undefined;
      allFx.push({
        ...f, fx: f.fx, t0, t1: dur !== undefined ? t0 + dur : kindInfo?.kind === "screen" ? t0 + 1 : isOne ? t0 + 3 : 1e9,
        at: at3, target: f.target, offset: (f.offset as Vec3) ?? [0, 0, 0], size: f.size ?? 1, rate: f.rate ?? 20, intensity: f.intensity ?? 1,
        color: f.color !== undefined ? L.resolveColor(f.color) : undefined, seed: allFx.length + si * 31,
        to: (f.to as Vec3 | undefined),
      } as FxInstance);
    };
    const pushSfx = (s: { t: number; sound: string; vol?: number; n?: number; every?: number }) => {
      const n = s.n ?? 1;
      for (let i = 0; i < n; i++) sfx.push({ t: s.t + i * (s.every ?? 0.5), sound: s.sound, vol: s.vol ?? 1 });
    };
    const resolveLight = (def: LightingDef): { state: L.LightState; blend?: number; t?: number } => {
      const d = typeof def === "string" ? { preset: def } : def;
      const name = (d.preset as string) ?? envDoc?.defaultLighting ?? "daylight";
      const baseState = L.LIGHTING[name]?.state ?? (userLight[name] ? overrideState(L.LIGHTING.daylight.state, userLight[name]) : L.LIGHTING.daylight.state);
      return { state: overrideState(baseState, d as Record<string, unknown>), blend: d.blend as number | undefined, t: d.t };
    };
    const pushLight = (def: LightingDef, t: number, defBlend: number) => {
      const r = resolveLight(def);
      lightKeys.push({ t: r.t ?? t, blend: r.blend ?? (lightKeys.length ? defBlend : 0), state: r.state, grade: style.grade });
    };

    /* ---- initial lighting */
    const ld = sd.lighting ?? style.lighting;
    if (sd.time !== undefined) {
      const hrs: [number, number] = Array.isArray(sd.time) ? sd.time : [sd.time, sd.time];
      lightKeys.push({ t: 0, blend: 0, hours: hrs, dur: 0, over: undefined, grade: style.grade });
      lightKeys[0].dur = 1; // refined after duration known
    } else if (Array.isArray(ld)) ld.forEach((k) => pushLight(k, (typeof k === "object" ? k.t : undefined) ?? 0, 1.5));
    else pushLight(ld ?? { preset: envDoc?.defaultLighting ?? "daylight" }, 0, 0);
    if (sd.time !== undefined && ld && !Array.isArray(ld)) lightKeys[0].over = resolveLight(ld).state as unknown as Record<string, unknown>;

    (sd.fx ?? []).forEach(pushFx);
    (sd.sfx ?? []).forEach((s) => pushSfx(s as { t: number; sound: string; vol?: number; n?: number; every?: number }));

    /* ---- main event loop (global time order across lanes & beats) */
    for (let guard = 0; guard < 100000; guard++) {
      let best: Lane | null = null, bestT = Infinity;
      for (const ln of lanes) if (ln.items.length) { const s = startOf(ln); if (s < bestT) { bestT = s; best = ln; } }
      const nb = beats[bi];
      if (nb && nb.t <= bestT) { expandBeat(nb.b, nb.t, nb.d); bi++; continue; }
      if (!best) break;
      runItem(best);
    }

    /* ---- narration */
    const narration: CompiledScene["narration"] = [];
    let nc = 0.3;
    (sd.narration ?? []).forEach((n: NarrationLine) => {
      const words = n.text.trim().split(/\s+/).length;
      const t0 = n.t ?? nc, d = n.dur ?? Math.max(1.2, words / 2.6);
      narration.push({ t0, t1: t0 + d, text: n.text, who: n.who, audio: n.audio });
      nc = t0 + d + 0.3; note(t0 + d);
      if (n.who && byId[n.who] && n.talk !== false) byId[n.who].faceClips.push(faceClip({}, t0, "talk", {}, false, d));
    });

    /* ---- camera */
    let sc = 0;
    (Array.isArray(sd.camera) ? sd.camera : typeof sd.camera === "string" ? [sd.camera] : []).forEach((c) => {
      const s: Shot = parseShot(c);
      const t0 = s.t ?? sc; const d = (s.dur ?? s.duration) as number | undefined;
      shotsRaw.push({ ...s, t0, dur: d }); sc = t0 + (d ?? 0); if (d) note(t0 + d);
    });

    const dur = Math.max(0.5, sd.duration ?? maxEnd + 0.6);
    if (!shotsRaw.length) shotsRaw.push({ preset: actors.length > 1 ? "wide" : "medium", target: actors.length > 1 ? "all" : ids[0], t0: 0, dur });
    shotsRaw.sort((p, q) => (p.t0 ?? 0) - (q.t0 ?? 0));
    const shots: CompiledShot[] = shotsRaw.map((s, i) => {
      const t0 = s.t0 ?? 0;
      let t1 = t0 + ((s.dur as number | undefined) ?? (i + 1 < shotsRaw.length ? (shotsRaw[i + 1].t0 ?? dur) - t0 : dur - t0));
      if (i + 1 < shotsRaw.length) t1 = Math.min(t1, shotsRaw[i + 1].t0 ?? t1);
      return resolveShot(s, t0, Math.max(t0 + 0.05, t1));
    });

    /* ---- finalize lighting hour range */
    if (lightKeys[0]?.hours) lightKeys[0].dur = dur;

    const weather = ((): Weather => {
      const w = sd.weather ?? style.weather ?? "clear";
      const o = typeof w === "string" ? { type: w } : w;
      const type = o.type ?? "clear";
      return { type, intensity: (o as { intensity?: number }).intensity ?? (type === "heavy_rain" || type === "storm" ? 1 : 0.7), wind: (o as { wind?: number }).wind ?? (type === "storm" || type === "wind" ? 0.8 : 0.25) };
    })();

    const tr = (v: SceneDef["transition"], def: string): { type: string; dur: number } =>
      typeof v === "string" ? { type: v, dur: 0.8 } : v ? { type: v.type ?? def, dur: v.dur ?? 0.8 } : { type: def, dur: 0.8 };
    const music = sd.music === null ? null : typeof sd.music === "string" ? { mood: sd.music, vol: 1 } : sd.music ? { mood: sd.music.mood ?? "ambient", vol: sd.music.vol ?? 1 } : musicOverride ? { mood: musicOverride, vol: 1 } : style.music ? { mood: style.music, vol: 1 } : null;
    const nextTrans = (json.scenes[si + 1] as SceneDef | undefined)?.transition;

    return {
      id: sid, t0: t0Global, dur, env: { preset: envName, params: envParams }, light: lightKeys.sort((p, q) => p.t - q.t), weather, actors, shots, fx: allFx,
      props: (sd.props ?? []) as CompiledScene["props"], sfx: sfx.sort((p, q) => p.t - q.t), music, narration,
      transIn: tr(sd.transition, style.transition ?? "cut"), transOut: tr(nextTrans, "cut"),
    };
  }

  /* ---------------- camera shot resolution */
  function resolveShot(s: Shot & { t0?: number }, t0: number, t1: number): CompiledShot {
    let merged: Shot = { ...s };
    let name = (s.preset as string) ?? "medium";
    for (let i = 0; i < 4 && userCams[name]; i++) { const u = userCams[name]; merged = { ...u, ...merged, preset: u.preset ?? "medium" }; name = merged.preset as string; }
    const def = L.CAMERA[name] ?? L.CAMERA.medium;
    const pair = (v: unknown, d: [number, number] | undefined, fb: number): [number, number] => (Array.isArray(v) ? [v[0], v[1] ?? v[0]] : typeof v === "number" ? [v, v] : d ?? [fb, fb]);
    const zoom = (merged.zoom as number) ?? 1;
    const f = pair(merged.fov, def.fov, 38);
    return {
      t0, t1, preset: name, def, target: merged.target, with: merged.with,
      dist: pair(merged.dist, def.dist, 10), h: pair(merged.height, def.h, 2.5), ang: pair(merged.angle, def.ang, 15), fov: [f[0] / zoom, f[1] / zoom],
      lookH: def.lookH ?? 2, follow: (merged.follow as number | undefined) ?? def.follow ?? 0, shake: (merged.shake as number) ?? def.shake ?? 0, roll: (merged.roll as number) ?? def.roll ?? 0,
      pos: merged.pos, look: merged.look, path: merged.path, ease: merged.ease, blend: (merged.blend as number) ?? 0,
      dof: (merged.dof as number) ?? 0, focus: merged.focus, zoom,
    };
  }
}

const angDiff = (a: number, b: number) => {
  const d = ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return d <= -Math.PI + 1e-6 ? Math.PI : d; // exact 180° turns go counter-clockwise (toward +yaw)
};
