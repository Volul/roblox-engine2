/**
 * Project JSON schema (v1). Everything is optional except `scenes`.
 * Designed so the AI writes the *minimum*: presets + overrides, inheritance from project -> scene -> actor -> action.
 */
import type { Ease } from "./math";

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
/** Reference to something in the world: a character id, or an [x,z] / [x,y,z] point. */
export type Target = string | Vec2 | Vec3;
/** Joint rotations in DEGREES: joint -> [x,y,z]. Joints: body torso head armL armR legL legR hip(translation, studs). */
export type Joints = Record<string, number[]>;

export interface Action {
  /** Primitive or preset name (e.g. "walk", "turn", "pose", "scared_flinch"). `preset` is an alias. */
  do?: string;
  preset?: string;
  /** Absolute start time in seconds (scene time). Default: right after the previous action of this actor. */
  t?: number;
  /** Start together with the previous action (concurrent). */
  par?: boolean;
  /** Duration in seconds. `duration` is an alias. */
  dur?: number;
  duration?: number;
  ease?: Ease;
  /** Layer (higher overrides lower). Default 1. */
  layer?: number;
  /** Blend weight 0..1 (default 1) and fade in/out seconds. */
  w?: number;
  in?: number;
  out?: number;
  /** Additive blend instead of override. */
  add?: boolean;
  /** Keep the final pose after the action ends (until another action on the same layer starts). */
  hold?: boolean;
  /** Speed multiplier for the whole action (presets / loops). */
  speed?: number;
  // ---- movement
  to?: Target | number;
  path?: Array<Vec2>;
  dist?: number;
  dir?: "fwd" | "back" | "left" | "right";
  stop?: number;
  face?: Target | number | "keep" | "travel";
  // ---- pose / keyframes
  joints?: Joints;
  keys?: Array<{ t: number; joints?: Joints; ease?: Ease }>;
  osc?: Array<{ ch: string; amp: number; freq: number; phase?: number }>;
  // ---- face
  expr?: string;
  mouth?: number;
  // ---- look / reach
  at?: Target;
  arm?: "L" | "R";
  // ---- misc
  held?: string | null;
  height?: number;
  amount?: number;
  n?: number;
  [k: string]: unknown;
}

export interface Shot {
  /** Camera preset (wide, close_up, over_shoulder, tracking_shot, orbit, dolly_in, crane_up ...). */
  preset?: string;
  t?: number;
  dur?: number;
  duration?: number;
  target?: Target;
  /** Second subject (over_shoulder / two_shot / pan end / rack focus). */
  with?: Target;
  /** Distance multiplier: >1 closer (zoom in), <1 further. */
  zoom?: number;
  dist?: number | [number, number];
  height?: number | [number, number];
  /** Azimuth in degrees relative to the subject's facing (0 = front, 90 = its left side, 180 = behind). */
  angle?: number | [number, number];
  fov?: number | [number, number];
  roll?: number;
  /** Camera position/look-at for static or custom framing. */
  pos?: Vec3;
  look?: Target;
  /** Custom path: keyframes of {t (0..1 or seconds), pos, look, fov}. */
  path?: Array<{ t: number; pos: Vec3; look?: Vec3; fov?: number }>;
  ease?: Ease;
  /** Seconds to smoothly blend from the previous shot (0 = hard cut). */
  blend?: number;
  shake?: number;
  /** Depth of field amount 0..1 and focus target (character id / point / distance number). */
  dof?: number;
  focus?: Target | number | { from: Target; to: Target };
  [k: string]: unknown;
}

export type LightingDef =
  | string
  | ({ preset?: string; t?: number; blend?: number; [k: string]: unknown });

export interface EffectDef {
  /** fire smoke sparks dust explosion embers steam magic fireflies | screen: flash shake fade vignette grain letterbox bloom tint glitch | light */
  fx: string;
  t?: number;
  dur?: number;
  duration?: number;
  at?: Vec3 | Vec2;
  target?: string;
  offset?: Vec3;
  size?: number;
  rate?: number;
  intensity?: number;
  color?: string | number;
  [k: string]: unknown;
}

export interface ActorDef {
  character?: string;
  c?: string;
  at?: Vec2;
  y?: number;
  /** Initial facing: degrees (0 = toward +z / default camera) or a Target to face. */
  face?: number | Target;
  expr?: string;
  held?: string;
  actions?: Array<Action | string>;
  /** Character visible during this scene (default true). */
  visible?: boolean;
  /** Automatic blinking & idle breathing (default true). */
  idle?: boolean;
}

export interface Beat {
  preset: string;
  /** Start time; default: right after the previous beat. */
  t?: number;
  dur?: number;
  duration?: number;
  target?: string;
  with?: string;
  camera?: Partial<Shot> | string;
  lighting?: LightingDef;
  /** Extra actions appended (and overriding) for the named characters. */
  actions?: Record<string, Array<Action | string>>;
  [k: string]: unknown;
}

export interface NarrationLine {
  t?: number;
  text: string;
  who?: string;
  /** Optional audio file URL (data: or http). Enables narration in exported video. */
  audio?: string;
  dur?: number;
  /** Make `who` talk (mouth movement) while the line is spoken. */
  talk?: boolean;
}

export interface SceneDef {
  id?: string;
  duration?: number;
  environment?: string | { preset?: string; [k: string]: unknown };
  env?: string | { preset?: string; [k: string]: unknown };
  lighting?: LightingDef | LightingDef[];
  /** Hour of day 0-24: drives the day/night cycle (alternative to lighting presets). */
  time?: number | [number, number];
  weather?: string | { type: string; intensity?: number; wind?: number };
  actors?: ActorDef[];
  beats?: Beat[];
  camera?: Array<Shot | string> | string;
  fx?: EffectDef[];
  props?: Array<{ type: string; at?: Vec2 | Vec3; [k: string]: unknown }>;
  sfx?: Array<{ t: number; sound: string; vol?: number }>;
  music?: string | { mood?: string; vol?: number } | null;
  narration?: NarrationLine[];
  transition?: string | { type?: string; dur?: number };
  [k: string]: unknown;
}

export interface CharacterDef {
  id: string;
  template?: string;
  name?: string;
  /** Overrides on top of the template (Spec fields + `outfit`). Colors as "#rrggbb". */
  appearance?: Record<string, unknown>;
  scale?: number;
}

export interface ProjectJSON {
  project?: {
    title?: string;
    resolution?: string;
    fps?: number;
    /** Project-wide defaults inherited by every scene. */
    style?: { lighting?: LightingDef; environment?: string; weather?: string; grade?: string; music?: string; transition?: string; captions?: boolean };
    /** Default values applied to every action (e.g. {"ease":"inOut","in":0.3}). */
    defaults?: Partial<Action>;
  };
  /** Reusable definitions the AI can declare once and reference by name. */
  library?: {
    animations?: Record<string, Array<Action | string>>;
    cameras?: Record<string, Partial<Shot>>;
    lighting?: Record<string, Record<string, unknown>>;
  };
  characters?: CharacterDef[];
  scenes: SceneDef[];
}

export interface Issue {
  level: "error" | "warning";
  path: string;
  message: string;
  hint?: string;
}
