/**
 * Level-1 PRESETS ("beats"): one name expands into coordinated actor actions + camera shots + fx + sfx + lighting.
 * Every beat is overridable (see mergeBeatCamera in compile.ts) and takes the same compact parameters.
 */
import type { Action, Beat, EffectDef, LightingDef, Shot, Vec2 } from "./schema";

export interface BeatEnv {
  dur: number;
  target?: string;
  with?: string;
  actors: string[];
  pos: (id: string) => Vec2;
  yaw: (id: string) => number;
}
export interface BeatOut {
  actions: Record<string, Action[]>;
  camera: Shot[];
  fx?: EffectDef[];
  sfx?: Array<{ t: number; sound: string; vol?: number; n?: number; every?: number }>;
  lighting?: LightingDef;
  music?: string;
}
export interface BeatDoc { desc: string; defaultDur: number; params: string; fn: (b: Beat, e: BeatEnv) => BeatOut }

const fwd = (yaw: number): Vec2 => [Math.sin(yaw), Math.cos(yaw)];
const add = (p: Vec2, d: Vec2, k: number): Vec2 => [p[0] + d[0] * k, p[1] + d[1] * k];
const deg = (r: number) => (r * 180) / Math.PI;
const other = (e: BeatEnv, id: string) => e.actors.find((a) => a !== id);

export const BEATS: Record<string, BeatDoc> = {
  scary_reveal: {
    desc: "A threatening figure is slowly revealed. `target` = the figure, `with` = the frightened witness (optional). Slow dolly-in, heartbeat, witness hears, turns, backs away.",
    defaultDur: 8, params: "target, with, dur, camera{zoom,preset,duration,...}, lighting",
    fn: (b, e) => {
      const tgt = b.target ?? e.actors[0], wit = b.with ?? other(e, tgt), d = e.dur;
      const actions: Record<string, Action[]> = {};
      actions[tgt] = wit
        ? [{ t: 0, do: "turn", face: wit, dur: 0.05 }, { t: 0, do: "expr", expr: "neutral" }, { t: 1, do: "walk", to: wit, stop: 8, style: "confident", dur: d - 2, ease: "inOut" }]
        : [{ t: 0, do: "expr", expr: "neutral" }, { t: 1, do: "walk", dist: 7, dir: "fwd", style: "confident", dur: d - 2, ease: "inOut" }];
      if (wit) actions[wit] = [
        { t: 0.4, do: "hear_noise", dur: 1.6 }, { t: 1.6, do: "turn", face: tgt, dur: 2.4, ease: "inOut" }, { t: 3.7, do: "expr", expr: "scared" },
        ...(d >= 6 ? [{ t: 4.3, do: "scared_backstep", dur: 1.8 } as Action] : [])];
      const camera: Shot[] = [
        { preset: "wide", target: wit ?? tgt, dur: d * 0.3 },
        { preset: "dolly_in", target: tgt, dur: d * 0.4, main: true, dof: 0.35, blend: 0 },
        wit ? { preset: "close_up", target: wit, dur: d * 0.3, zoom: 1.1, dof: 0.5 } : { preset: "extreme_close_up", target: tgt, dur: d * 0.3, dof: 0.5 },
      ];
      return { actions, camera, fx: [{ fx: "vignette", t: 0, dur: d, intensity: 0.65 }], sfx: [{ t: 0.3, sound: "sting" }, { t: 1, sound: "heartbeat", n: Math.max(1, Math.floor(d / 0.9)), every: 0.9 }], music: "tension" };
    },
  },
  dramatic_entrance: {
    desc: "A character strides in from distance toward its current position and stops with presence. Low-angle tracking then close-up.",
    defaultDur: 6, params: "target, from:[x,z], dur, camera, lighting",
    fn: (b, e) => {
      const tgt = b.target ?? e.actors[0], d = e.dur, P = e.pos(tgt), yaw = e.yaw(tgt);
      const S = (b.from as Vec2 | undefined) ?? add(P, fwd(yaw), -16);
      const wd = d * 0.65;
      return {
        actions: { [tgt]: [
          { t: 0, do: "place", to: S, face: deg(yaw) }, { t: 0.2, do: "walk", to: P, style: "confident", dur: wd, ease: "out" },
          { t: wd + 0.2, do: "expr", expr: "determined" }, { t: wd + 0.2, do: "pose", dur: d - wd - 0.2, joints: { torso: [-4, 0, 0], head: [-6, 0, 0], armL: [0, 0, -9], armR: [0, 0, 9] } }] },
        camera: [{ preset: "tracking_shot", target: tgt, dur: d * 0.5, height: 1.2 }, { preset: "low_angle", target: tgt, dur: d * 0.5, main: true, blend: 0.6, zoom: 1.15 }],
        fx: [{ fx: "dust", target: tgt, offset: [0, 0.2, 0], t: wd - 0.8, dur: 1.6, size: 1.2 }],
        sfx: [{ t: 0.2, sound: "footstep", n: Math.round(wd / 0.55), every: 0.55 }],
      };
    },
  },
  cinematic_walk: {
    desc: "Weighty confident walk filmed by a tracking shot, then a follow shot, then a wide. Use `to` or `dist`.",
    defaultDur: 8, params: "target, to:[x,z], dist, style, dur, camera, lighting",
    fn: (b, e) => {
      const tgt = b.target ?? e.actors[0], d = e.dur;
      const w: Action = { t: 0, do: "walk", style: (b.style as string) ?? "confident", dur: d, ease: "inOut" };
      if (b.to) w.to = b.to as Action["to"]; else { w.dist = (b.dist as number) ?? 14; w.dir = "fwd"; }
      return {
        actions: { [tgt]: [w] },
        camera: [{ preset: "tracking_shot", target: tgt, dur: d * 0.45, main: true }, { preset: "follow", target: tgt, dur: d * 0.35, blend: 0.8 }, { preset: "wide", target: tgt, dur: d * 0.2, blend: 1 }],
        sfx: [{ t: 0, sound: "footstep", n: Math.round(d / 0.55), every: 0.55 }],
      };
    },
  },
  emotional_conversation: {
    desc: "Two characters talk. `target` speaks first. Alternating over-the-shoulder shots and close-ups. `mood`: sad|happy|tense|tender.",
    defaultDur: 12, params: "target, with, mood, dur, camera, lighting",
    fn: (b, e) => {
      const A = b.target ?? e.actors[0], B = b.with ?? other(e, A) ?? A, d = e.dur;
      const mood = (b.mood as string) ?? "sad";
      const ex: Record<string, [string, string]> = { sad: ["sad", "worried"], happy: ["happy", "smile"], tense: ["angry", "suspicious"], tender: ["smile", "smile"] };
      const [ea, eb] = ex[mood] ?? ex.sad;
      return {
        actions: {
          [A]: [{ t: 0, do: "turn", face: B, dur: 0.6 }, { t: 0, do: "expr", expr: ea }, { t: 0.6, do: "talk_gesture", dur: d * 0.45 }, { t: d * 0.55, do: "look", at: B, dur: d * 0.4 }, { t: d * 0.75, do: "nod", dur: 1.2 }],
          [B]: [{ t: 0, do: "turn", face: A, dur: 0.6 }, { t: 0, do: "expr", expr: eb }, { t: d * 0.1, do: "nod", dur: 1.2 }, { t: d * 0.5, do: "talk_gesture", dur: d * 0.45 }],
        },
        camera: [
          { preset: "two_shot", target: A, with: B, dur: d * 0.2, main: true },
          { preset: "over_shoulder", target: B, with: A, dur: d * 0.25, dof: 0.35, blend: 0 },
          { preset: "close_up", target: A, dur: d * 0.1, dof: 0.4, angle: 20 },
          { preset: "over_shoulder", target: A, with: B, dur: d * 0.25, dof: 0.35 },
          { preset: "close_up", target: B, dur: d * 0.2, dof: 0.4, angle: -20, zoom: 1.1 },
        ],
        music: mood === "happy" ? "hopeful" : mood === "tense" ? "tension" : "sad",
      };
    },
  },
  chase_sequence: {
    desc: "`target` flees in panic along its facing direction (or `dir` degrees); `with` chases. Tracking, handheld follow and lead shots, dust, footsteps.",
    defaultDur: 8, params: "target, with, dir:deg, dur, camera, lighting",
    fn: (b, e) => {
      const tgt = b.target ?? e.actors[0], chaser = b.with ?? other(e, tgt), d = e.dur;
      const P = e.pos(tgt), h = b.dir !== undefined ? ((b.dir as number) * Math.PI) / 180 : e.yaw(tgt), f = fwd(h);
      const actions: Record<string, Action[]> = {
        [tgt]: [{ t: 0, do: "turn", to: deg(h), dur: 0.05 }, { t: 0.1, do: "panic_run", dist: 6.2 * (d - 0.5), dir: "fwd", dur: d - 0.5 }],
      };
      if (chaser) actions[chaser] = [{ t: 0, do: "place", to: add(P, f, -9), face: deg(h) }, { t: 0.1, do: "run", dist: 6.8 * (d - 0.5), dir: "fwd", dur: d - 0.5, ease: "in" }, { t: 0.1, do: "expr", expr: "angry" }];
      return {
        actions,
        camera: [
          { preset: "tracking_shot", target: tgt, dur: d * 0.3, main: true, shake: 0.4 },
          { preset: "follow", target: tgt, dur: d * 0.3, shake: 0.7, blend: 0 },
          { preset: "lead", target: tgt, dur: d * 0.25, shake: 0.5, blend: 0 },
          { preset: "low_angle", target: chaser ?? tgt, dur: d * 0.15, shake: 0.6, blend: 0, follow: 0.2 },
        ],
        fx: [{ fx: "dust", target: tgt, rate: 14, t: 0, dur: d, size: 1.2 }, { fx: "shake", t: 0, dur: d, intensity: 0.15 }],
        sfx: [{ t: 0.1, sound: "footstep", n: Math.round(d / 0.3), every: 0.3 }], music: "action",
      };
    },
  },
  action_fight: {
    desc: "Two characters trade punches, kicks, blocks and dodges; ends with `with` falling. Orbit/handheld cameras, impact sparks and shakes.",
    defaultDur: 9, params: "target, with, dur, camera, lighting",
    fn: (b, e) => {
      const A = b.target ?? e.actors[0], B = b.with ?? other(e, A) ?? A, d = e.dur, k = d / 9;
      const PA = e.pos(A), h = e.yaw(A), f = fwd(h), PB = add(PA, f, 5);
      const T = (x: number) => x * k;
      const mid = add(PA, f, 2.5);
      const hit = (t: number): EffectDef[] => [{ fx: "sparks", at: [mid[0], 2.4, mid[1]], t: T(t), dur: 0.35, size: 1, rate: 60 }, { fx: "shake", t: T(t), dur: 0.3, intensity: 0.5 }];
      return {
        actions: {
          [A]: [{ t: 0, do: "place", to: PA, face: deg(h) }, { t: 0.1, do: "pose", dur: d, joints: { armL: [-70, 0, 20], armR: [-80, 0, -20], torso: [10, 0, 0] }, add: false, layer: 0.5, w: 0.5, in: 0.4, out: 0.4 },
            { t: T(1.5), do: "punch" }, { t: T(2.9), do: "block" }, { t: T(4), do: "kick" }, { t: T(5.4), do: "dodge" }, { t: T(6.4), do: "punch", dur: 0.6 }, { t: T(7.6), do: "expr", expr: "determined" }],
          [B]: [{ t: 0, do: "place", to: PB, face: deg(h) + 180 }, { t: 0.1, do: "pose", dur: d, joints: { armL: [-70, 0, 20], armR: [-80, 0, -20], torso: [10, 0, 0] }, layer: 0.5, w: 0.5, in: 0.4, out: 0.4 },
            { t: T(1.75), do: "hit_reaction" }, { t: T(2.7), do: "punch" }, { t: T(4.15), do: "hit_reaction" }, { t: T(5.2), do: "punch", dur: 0.6 }, { t: T(6.7), do: "fall_back" }],
        },
        camera: [
          { preset: "two_shot", target: A, with: B, dur: T(2.2), main: true, shake: 0.2 },
          { preset: "handheld", target: A, dur: T(1.8), angle: 40, blend: 0 },
          { preset: "orbit", target: B, dur: T(3), dist: 11, angle: [20, 150] },
          { preset: "low_angle", target: B, dur: T(2), blend: 0, shake: 0.5 },
        ],
        fx: [...hit(1.75), ...hit(2.9), ...hit(4.15), ...hit(6.8)],
        sfx: [1.75, 2.9, 4.15, 6.8].map((t) => ({ t: T(t), sound: "impact" })), music: "action",
      };
    },
  },
  character_death: {
    desc: "`target` staggers, loses strength and collapses; camera pushes in then cranes up. Heartbeat fades, vignette closes in.",
    defaultDur: 8, params: "target, dur, camera, lighting",
    fn: (b, e) => {
      const tgt = b.target ?? e.actors[0], d = e.dur;
      return {
        actions: { [tgt]: [{ t: 0, do: "walk", style: "stagger", dist: 5, dir: "fwd", dur: d * 0.45 }, { t: d * 0.45, do: "stumble", dur: 1.1 }, { t: d * 0.58, do: "collapse", dur: 2.6 }] },
        camera: [{ preset: "tracking_shot", target: tgt, dur: d * 0.4 }, { preset: "dolly_in", target: tgt, dur: d * 0.3, main: true, dof: 0.4 }, { preset: "crane_up", target: tgt, dur: d * 0.3, blend: 0 }],
        fx: [{ fx: "vignette", t: d * 0.4, dur: d * 0.6, intensity: 0.85 }, { fx: "dust", target: tgt, offset: [0, 0.3, 0], t: d * 0.58 + 1.6, dur: 1.2, size: 1.4 }],
        sfx: [{ t: d * 0.3, sound: "heartbeat", n: 5, every: 1.1 }, { t: d * 0.58 + 1.7, sound: "impact", vol: 0.6 }], music: "sad",
      };
    },
  },
  slow_motion_reveal: {
    desc: "Hero walk toward camera in cinematic slow motion: long strides, shallow depth of field, bloom, letterbox, floating dust/embers.",
    defaultDur: 8, params: "target, dist, dur, camera, lighting",
    fn: (b, e) => {
      const tgt = b.target ?? e.actors[0], d = e.dur, h = e.yaw(tgt);
      return {
        actions: { [tgt]: [{ t: 0, do: "walk", style: "slowmo", dist: (b.dist as number) ?? 7, dir: "fwd", dur: d }, { t: d * 0.7, do: "expr", expr: "determined" }] },
        camera: [{ preset: "lead", target: tgt, dur: d * 0.65, main: true, dof: 0.6, height: 2.2, shake: 0.1 }, { preset: "extreme_close_up", target: tgt, dur: d * 0.35, dof: 0.7, blend: 0.5, angle: 8 }],
        fx: [{ fx: "letterbox", t: 0, dur: d, intensity: 0.12 }, { fx: "bloom", t: 0, dur: d, intensity: 0.55 },
          { fx: "dust", target: tgt, offset: [0, 0.3, 0], t: 0, dur: d, size: 1.2, rate: 7 }, { fx: "embers", target: tgt, offset: [Math.sin(h) * 2, 1.5, Math.cos(h) * 2], t: 0, dur: d, size: 4, rate: 12 }],
        sfx: [{ t: 0, sound: "swell" }, { t: 0.4, sound: "heartbeat", n: Math.max(1, Math.floor(d / 1.4)), every: 1.4 }], music: "epic",
      };
    },
  },
};
