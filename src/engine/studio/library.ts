/**
 * The engine's DATA library: everything an AI can reference by name. Pure data (no Three.js),
 * so it can be validated and described in Node as well as in the browser.
 */
import type { Action, Shot } from "./schema";
import { CAST, type Spec } from "../character";

/* ------------------------------------------------------------------ colors */
export const NAMED_COLORS: Record<string, number> = {
  black: 0x16171b, charcoal: 0x2a2d34, gray: 0x6f747c, silver: 0xb4b9c0, white: 0xe9e9e6, cream: 0xe4d8c0,
  red: 0x9a3d38, maroon: 0x5e2428, orange: 0xb8703a, yellow: 0xc9a94a, olive: 0x59603f, green: 0x4a6a48, teal: 0x3f7a80,
  blue: 0x3f5f8f, navy: 0x232f4f, purple: 0x5e4778, pink: 0xb5778a, brown: 0x65472c, tan: 0xb59a74, gold: 0xc8a64a,
  blonde: 0xc8a96a, auburn: 0x7a3e2a, ginger: 0xa5552c, silverhair: 0xb6b8bc,
};
export const SKIN_TONES: Record<string, number> = {
  pale: 0xf1d3b8, fair: 0xeec9a4, light: 0xe3b98f, tan: 0xc99a6c, brown: 0x9c6b46, dark: 0x6a4630,
};

/* ------------------------------------------------------------------ characters */
const BASE: Spec = { name: "Character", role: "", skin: 0xe3b98f, shirt: 0x6a6f78, pants: 0x34373f, shoes: 0x25262b, hair: "tidy", hairColor: 0x4a3a2c, scale: 1 };

export interface TemplateDef { desc: string; spec: Partial<Spec> }
export const OUTFITS: Record<string, Partial<Spec>> = {
  dark_jacket: { jacket: 0x24272e, shirt: 0x4a4d52, pants: 0x2d2f36, shoes: 0x1a1b1f },
  hoodie: { hoodie: true, shirt: 0x46607f, pants: 0x303443 },
  lab_coat: { coat: 0xe2e4e6, shirt: 0x7e92a6, pants: 0x3a3f4a },
  hospital_gown: { shirt: 0xaecbd6, pants: 0xaecbd6, shoes: 0xd8d8d8 },
  school_uniform: { jacket: 0x28324f, shirt: 0xe4e4e6, pants: 0x4a4e58 },
  suit_black: { jacket: 0x1b1c21, shirt: 0xe2e2e3, pants: 0x1b1c21, shoes: 0x101010 },
  trench_coat: { coat: 0x7d6a4f, shirt: 0x403c38, pants: 0x2e2c2a, belt: 0x4a3a28 },
  casual_red: { shirt: 0x9a4a42, pants: 0x39425a },
  nurse_scrubs: { shirt: 0x5b9aa6, pants: 0x5b9aa6, shoes: 0xdadada },
  soldier_fatigues: { jacket: 0x4e5a3e, shirt: 0x4e5a3e, pants: 0x424c34, shoes: 0x1e1e1a, belt: 0x2e2a22 },
  winter_coat: { coat: 0x4a5468, shirt: 0x8a8f98, pants: 0x2a2d36, scarf: 0x8f4a3a },
  pajamas: { shirt: 0x8aa0c0, pants: 0x8aa0c0, shoes: 0xcfc7bd },
  dress_blue: { dress: true, shirt: 0x4a6a8a },
  farmer: { shirt: 0x9a6a4a, pants: 0x4a5a78, shoes: 0x4a3a2a },
  hero_armor: { jacket: 0x39414f, shirt: 0x58606d, pants: 0x2b2f38, belt: 0x6a5a2a, shoes: 0x1e1f24 },
};

export const TEMPLATES: Record<string, TemplateDef> = {
  survivor: { desc: "Weathered survivor: dark jacket, backpack, messy hair.", spec: { ...OUTFITS.dark_jacket, hair: "messy", hairColor: 0x4a3524, accessories: ["backpack"], scarf: 0x6b3f33 } },
  stranger: { desc: "Tall mysterious figure in a long dark coat and wide hat.", spec: { ...OUTFITS.trench_coat, coat: 0x17181d, shirt: 0x2a2a2e, pants: 0x17181d, hair: "none", hat: "cowboy", hatColor: 0x17181d, proportions: { height: 1.12, legs: 1.12 } } },
  child: { desc: "Small child with a big head, hoodie, messy hair.", spec: { ...OUTFITS.hoodie, hair: "messy", hairColor: 0x6a4a2a, scale: 0.72, proportions: { head: 1.15 } } },
  elder: { desc: "Elderly person: gray hair, glasses, cardigan, mustache.", spec: { shirt: 0x7a6a58, pants: 0x4a4a52, hair: "tidy", hairColor: 0xb0b2b6, mustache: true, accessories: ["glasses"], scale: 0.95, proportions: { width: 0.95 } } },
  detective: { desc: "Noir detective in a trench coat and scarf.", spec: { ...OUTFITS.trench_coat, hair: "tidy", hairColor: 0x2a2220, hat: "cap", hatColor: 0x4a4036 } },
  scientist: { desc: "Scientist in a lab coat with glasses.", spec: { ...OUTFITS.lab_coat, hair: "messy", hairColor: 0x8a8a90, accessories: ["glasses"] } },
  doctor: { desc: "Doctor: lab coat, mask optional via accessories.", spec: { ...OUTFITS.lab_coat, hair: "tidy", hairColor: 0x3a2a22 } },
  nurse: { desc: "Nurse in teal scrubs, hair in a bun.", spec: { ...OUTFITS.nurse_scrubs, hair: "bun", hairColor: 0x5a3a28 } },
  soldier: { desc: "Soldier in fatigues, helmet and backpack.", spec: { ...OUTFITS.soldier_fatigues, hair: "none", hat: "helmet", hatColor: 0x4a5238, accessories: ["backpack"], proportions: { width: 1.08 } } },
  villager: { desc: "Plain villager (farmer clothes, cap).", spec: { ...OUTFITS.farmer, hair: "tidy", hat: "cap", hatColor: 0x6a5a3a } },
  student: { desc: "Student in school uniform with a backpack.", spec: { ...OUTFITS.school_uniform, hair: "messy", hairColor: 0x2e2420, accessories: ["backpack"], scale: 0.85 } },
  businessman: { desc: "Businessman in a black suit.", spec: { ...OUTFITS.suit_black, hair: "tidy", hairColor: 0x2a2420 } },
  athlete: { desc: "Athlete with ponytail and cap.", spec: { shirt: 0x3f6a80, pants: 0x2a2e38, hair: "ponytail", hairColor: 0x3a2a20, hat: "cap", hatColor: 0x2a3a4a, proportions: { legs: 1.1 } } },
  hero: { desc: "Heroic figure: armor, cape, sword.", spec: { ...OUTFITS.hero_armor, hair: "spiky", hairColor: 0x3a2a1a, accessories: ["cape"], held: "sword" } },
  girl: { desc: "Young girl in a blue dress with braids.", spec: { ...OUTFITS.dress_blue, hair: "braids", hairColor: 0x6a4a2a, scale: 0.8 } },
  woman: { desc: "Adult woman, long hair, winter coat.", spec: { ...OUTFITS.winter_coat, hair: "long", hairColor: 0x4a2a1e } },
  man: { desc: "Average adult man in casual clothes.", spec: { ...OUTFITS.casual_red, hair: "tidy", hairColor: 0x3a2a20 } },
};
// Preserve the original film cast as reusable templates ("legacy_wren", "legacy_pip", ...).
Object.entries(CAST).forEach(([k, spec]) => {
  TEMPLATES[`legacy_${k}`] = { desc: `Original film character "${spec.name}" (${spec.role}).`, spec };
});

export const HAIR_STYLES = ["messy", "long", "braids", "tidy", "bun", "none", "ponytail", "afro", "mohawk", "spiky"];
export const HATS = ["chef", "tophat", "party", "cap", "beanie", "cowboy", "helmet"];
export const ACCESSORIES = ["glasses", "sunglasses", "backpack", "cape", "beard", "mask", "earmuffs"];
export const HELD = ["flashlight", "sword", "torch", "umbrella", "bag", "phone", "book", "bat"];

export const APPEARANCE_KEYS: Record<string, string> = {
  outfit: `preset: ${Object.keys(OUTFITS).join("|")}`,
  skin: `color or tone: ${Object.keys(SKIN_TONES).join("|")}`,
  shirt: "color", pants: "color", shoes: "color", sleeve: "color", jacket: "color", coat: "color (long coat)", belt: "color", scarf: "color",
  hair: HAIR_STYLES.join("|"), hairColor: "color", hat: HATS.join("|"), hatColor: "color",
  accessories: `array of: ${ACCESSORIES.join("|")}`, held: HELD.join("|"),
  dress: "bool", hoodie: "bool", apron: "bool", mustache: "bool", bow: "color", stripe: "color",
  scale: "number overall size (1 = ~3 world units tall)",
  proportions: "{height,width,head,arms,legs} multipliers",
  headShape: "{w,h,d,round 0.05..0.55}",
  rough: "number clothes roughness", name: "string", role: "string", width: "number", braids: "number",
};
const COLOR_KEYS = new Set(["skin", "shirt", "pants", "shoes", "sleeve", "jacket", "coat", "belt", "scarf", "hairColor", "hatColor", "bow", "stripe"]);

export function resolveColor(v: unknown, key?: string): number | undefined {
  if (typeof v === "number") return v;
  if (typeof v !== "string") return undefined;
  const s = v.trim().toLowerCase();
  if (key === "skin" && SKIN_TONES[s] !== undefined) return SKIN_TONES[s];
  if (NAMED_COLORS[s] !== undefined) return NAMED_COLORS[s];
  const m = /^#?([0-9a-f]{6})$/i.exec(s);
  if (m) return parseInt(m[1], 16);
  const m3 = /^#([0-9a-f]{3})$/i.exec(s);
  if (m3) return parseInt(m3[1].split("").map((x) => x + x).join(""), 16);
  return undefined;
}

/** Build a final Spec from template + appearance overrides. */
export function buildSpec(id: string, template: string | undefined, appearance: Record<string, unknown> = {}, scale?: number, name?: string): Spec {
  const t = TEMPLATES[template ?? "man"]?.spec ?? {};
  let spec: Spec = { ...BASE, name: name ?? id, ...t } as Spec;
  const ap = { ...appearance };
  if (typeof ap.outfit === "string" && OUTFITS[ap.outfit]) {
    // an outfit replaces the template's clothing entirely
    for (const k of ["jacket", "coat", "belt", "dress", "hoodie", "scarf"]) delete (spec as unknown as Record<string, unknown>)[k];
    spec = { ...spec, ...OUTFITS[ap.outfit] };
  }
  delete ap.outfit;
  for (const [k, v] of Object.entries(ap)) {
    if (COLOR_KEYS.has(k)) {
      const c = resolveColor(v, k);
      if (c !== undefined) (spec as unknown as Record<string, unknown>)[k] = c;
    } else if (k === "proportions" || k === "headShape") {
      (spec as unknown as Record<string, unknown>)[k] = { ...((spec as unknown as Record<string, object>)[k] ?? {}), ...(v as object) };
    } else (spec as unknown as Record<string, unknown>)[k] = v;
  }
  if (scale !== undefined) spec.scale = scale;
  return spec;
}

/* ------------------------------------------------------------------ lighting */
export interface LightState {
  skyTop: number; skyHorizon: number; fogColor: number; fog: number;
  ambColor: number; amb: number; keyColor: number; key: number; keyAz: number; keyEl: number;
  rimColor: number; rim: number; stars: number; moon: number; sun: number;
  exposure: number; bloom: number; practical: number; windows: number;
  tint: number; sat: number; contrast: number; vignette: number; grain: number;
}
const LS = (o: Partial<LightState>): LightState => ({
  skyTop: 0x5f7fa6, skyHorizon: 0xcfd3cf, fogColor: 0xc4ccd0, fog: 0.007, ambColor: 0xd5dce8, amb: 0.8,
  keyColor: 0xffecd2, key: 2.4, keyAz: 40, keyEl: 45, rimColor: 0xaebfe0, rim: 0.0, stars: 0, moon: 0, sun: 0,
  exposure: 1, bloom: 0.1, practical: 0, windows: 0, tint: 0xffffff, sat: 0.92, contrast: 1.05, vignette: 0.3, grain: 0.03, ...o,
});
export const LIGHTING: Record<string, { desc: string; state: LightState }> = {
  daylight: { desc: "Clear soft daylight, muted colors.", state: LS({ sun: 0.5 }) },
  overcast: { desc: "Flat grey overcast daylight, soft shadows.", state: LS({ skyTop: 0x7d8791, skyHorizon: 0xb2b8bc, fogColor: 0xaab0b4, fog: 0.012, amb: 1.15, key: 0.9, sat: 0.75 }) },
  golden_hour: { desc: "Warm low sun, long shadows.", state: LS({ skyTop: 0x5d78a2, skyHorizon: 0xe9ad78, fogColor: 0xdab08c, fog: 0.008, ambColor: 0xd8b9a2, amb: 0.6, keyColor: 0xffb06a, key: 3.1, keyEl: 14, keyAz: 70, sun: 1, bloom: 0.2, tint: 0xfff0e0 }) },
  dawn: { desc: "Cool pink-blue pre-sunrise light.", state: LS({ skyTop: 0x4f6590, skyHorizon: 0xe6b4a4, fogColor: 0xc3b0b8, fog: 0.011, ambColor: 0xb4bcd8, amb: 0.7, keyColor: 0xffc4a0, key: 1.6, keyEl: 8, keyAz: 100, stars: 0.15, sun: 0.7, bloom: 0.18 }) },
  dusk: { desc: "Fading twilight, first lamps on.", state: LS({ skyTop: 0x2a3560, skyHorizon: 0xcf8a7c, fogColor: 0x6a5a78, fog: 0.011, ambColor: 0x8a8ab6, amb: 1.0, keyColor: 0xff9a74, key: 2.0, keyEl: 5, keyAz: 80, stars: 0.25, practical: 0.7, windows: 0.7, bloom: 0.25 }) },
  moonlight: { desc: "Cold blue moonlit night, stars, lamps/windows lit.", state: LS({ skyTop: 0x060a1c, skyHorizon: 0x1b2b4b, fogColor: 0x0d1527, fog: 0.010, ambColor: 0x7488c0, amb: 1.5, keyColor: 0x9db4ec, key: 2.8, keyEl: 38, keyAz: -35, stars: 1, moon: 1, practical: 1, windows: 1, bloom: 0.38, tint: 0xe6eeff, sat: 0.8, vignette: 0.42 }) },
  night_street: { desc: "Dark city night lit by lamps and windows.", state: LS({ skyTop: 0x080a16, skyHorizon: 0x262a44, fogColor: 0x14182a, fog: 0.014, ambColor: 0x7a86b4, amb: 1.1, keyColor: 0x8ea0d0, key: 1.4, keyEl: 50, keyAz: -20, stars: 0.5, moon: 0.4, practical: 1, windows: 1, bloom: 0.45, sat: 0.85, vignette: 0.45 }) },
  neon_night: { desc: "City night with magenta/cyan rim light.", state: LS({ skyTop: 0x0a0818, skyHorizon: 0x3a2a5a, fogColor: 0x1a1230, fog: 0.014, ambColor: 0x6a5a9a, amb: 1.0, keyColor: 0x6ac8e8, key: 1.5, keyEl: 35, keyAz: 60, rimColor: 0xe05ab0, rim: 1.4, practical: 1, windows: 1, bloom: 0.6, sat: 1.0, vignette: 0.45 }) },
  horror_red: { desc: "Oppressive dark red light, heavy fog.", state: LS({ skyTop: 0x1a0608, skyHorizon: 0x4a1418, fogColor: 0x2a0c0e, fog: 0.022, ambColor: 0x6a2a2a, amb: 0.9, keyColor: 0xc83a30, key: 1.8, keyEl: 12, keyAz: 90, rimColor: 0xff5a40, rim: 0.6, stars: 0, moon: 0, practical: 0.6, bloom: 0.4, sat: 0.9, vignette: 0.6, grain: 0.06 }) },
  interior_warm: { desc: "Warm indoor lamp light.", state: LS({ skyTop: 0x2a2a38, skyHorizon: 0x4a4458, fogColor: 0x2a2630, fog: 0.002, ambColor: 0xffd6a8, amb: 1.3, keyColor: 0xffd2a0, key: 1.3, keyEl: 62, keyAz: 30, practical: 1, windows: 1, bloom: 0.2, sat: 0.9 }) },
  hospital_cold: { desc: "Sterile cold fluorescent light.", state: LS({ skyTop: 0x9aa8b4, skyHorizon: 0xc8d4da, fogColor: 0xc8d6dc, fog: 0.002, ambColor: 0xdceaf2, amb: 1.25, keyColor: 0xe8f4ff, key: 1.5, keyEl: 70, keyAz: 20, bloom: 0.1, tint: 0xeaf4ff, sat: 0.7, contrast: 1.04 }) },
  firelight: { desc: "Dark night lit by flickering fire (pair with a fire effect).", state: LS({ skyTop: 0x05060e, skyHorizon: 0x151a2c, fogColor: 0x0c0e18, fog: 0.015, ambColor: 0x5a5a80, amb: 1.0, keyColor: 0xff8a40, key: 1.2, keyEl: 20, keyAz: 0, stars: 0.8, moon: 0.3, practical: 1, bloom: 0.4, tint: 0xfff0e0, vignette: 0.5 }) },
  noir: { desc: "High-contrast desaturated noir.", state: LS({ skyTop: 0x1a1c22, skyHorizon: 0x585c64, fogColor: 0x3a3d44, fog: 0.014, ambColor: 0x6a6e78, amb: 0.4, keyColor: 0xf0f0f0, key: 2.6, keyEl: 30, keyAz: 55, practical: 0.8, sat: 0.1, contrast: 1.25, vignette: 0.55, grain: 0.08, bloom: 0.2 }) },
  storm: { desc: "Dark stormy sky, heavy fog (use weather: storm).", state: LS({ skyTop: 0x2a303a, skyHorizon: 0x5a626c, fogColor: 0x4a525c, fog: 0.018, ambColor: 0x8a94a4, amb: 0.7, key: 0.8, keyEl: 55, practical: 0.5, windows: 0.4, sat: 0.65, vignette: 0.42, bloom: 0.2 }) },
  foggy_morning: { desc: "Thick pale fog, diffuse light.", state: LS({ skyTop: 0x9aa4ac, skyHorizon: 0xc8cdcc, fogColor: 0xbec4c4, fog: 0.026, ambColor: 0xdce0e0, amb: 1.0, key: 1.0, keyEl: 25, sat: 0.7, bloom: 0.25 }) },
};
export const DAY_CYCLE: Array<[number, string]> = [[0, "moonlight"], [5, "moonlight"], [6.2, "dawn"], [8, "daylight"], [16, "daylight"], [18, "golden_hour"], [19.5, "dusk"], [21, "moonlight"], [24, "moonlight"]];

export const GRADES: Record<string, { desc: string; over: Partial<LightState> }> = {
  cinematic: { desc: "Default: slightly desaturated, soft contrast, vignette.", over: {} },
  natural: { desc: "Clean, little grading.", over: { sat: 1, contrast: 1, vignette: 0.12, grain: 0.0 } },
  warm: { desc: "Warm nostalgic tint.", over: { tint: 0xfff0dc, sat: 0.95 } },
  cold: { desc: "Cold blue tint.", over: { tint: 0xdce8ff, sat: 0.85 } },
  noir: { desc: "Black & white high contrast.", over: { sat: 0.0, contrast: 1.25, vignette: 0.55, grain: 0.08 } },
  faded: { desc: "Washed out low contrast.", over: { sat: 0.6, contrast: 0.92, grain: 0.05 } },
};

/* ------------------------------------------------------------------ camera */
export interface CamPreset {
  desc: string;
  dist?: [number, number]; h?: [number, number]; ang?: [number, number]; fov?: [number, number];
  lookH?: number;
  /** Follow subject motion (position lag in seconds). */
  follow?: number; shake?: number; roll?: number;
  special?: "ots" | "two" | "pov" | "pan" | "tilt" | "static" | "path";
}
const cp = (desc: string, o: Omit<CamPreset, "desc">): CamPreset => ({ desc, ...o });
export const CAMERA: Record<string, CamPreset> = {
  establishing: cp("High wide shot revealing the location.", { dist: [46, 40], h: [16, 13], ang: [30, 30], fov: [38, 38], lookH: 1 }),
  wide: cp("Wide shot of the subject in its surroundings.", { dist: [24, 24], h: [5, 5], ang: [20, 20], fov: [40, 40], lookH: 1.6 }),
  full: cp("Full body shot.", { dist: [13, 13], h: [2.4, 2.4], ang: [12, 12], fov: [38, 38], lookH: 1.5 }),
  medium: cp("Waist-up medium shot.", { dist: [8.5, 8.5], h: [2.6, 2.6], ang: [14, 14], fov: [36, 36], lookH: 2 }),
  close_up: cp("Close-up on the face.", { dist: [4.6, 4.6], h: [2.7, 2.7], ang: [10, 10], fov: [32, 32], lookH: 2.6 }),
  extreme_close_up: cp("Extreme close-up on eyes/face.", { dist: [2.4, 2.4], h: [2.7, 2.7], ang: [6, 6], fov: [30, 30], lookH: 2.7 }),
  low_angle: cp("Looking up at the subject: powerful, threatening.", { dist: [9, 9], h: [0.4, 0.4], ang: [15, 15], fov: [40, 40], lookH: 2.6 }),
  high_angle: cp("Looking down on the subject: vulnerable.", { dist: [10, 10], h: [11, 11], ang: [15, 15], fov: [38, 38], lookH: 1 }),
  top_down: cp("Directly overhead.", { dist: [1, 1], h: [26, 26], ang: [0, 0], fov: [38, 38], lookH: 0 }),
  dutch: cp("Tilted camera for unease.", { dist: [8, 8], h: [2.6, 2.6], ang: [18, 18], fov: [36, 36], lookH: 2, roll: 12 }),
  dolly_in: cp("Camera pushes toward the subject.", { dist: [18, 6], h: [3.5, 2.6], ang: [14, 8], fov: [36, 34], lookH: 2.2 }),
  dolly_out: cp("Camera pulls away from the subject.", { dist: [5, 17], h: [2.6, 3.6], ang: [8, 14], fov: [34, 36], lookH: 2.2 }),
  push_in: cp("Very slow subtle push-in (tension).", { dist: [10, 7.5], h: [2.6, 2.6], ang: [12, 10], fov: [34, 33], lookH: 2.2 }),
  orbit: cp("Camera circles the subject.", { dist: [10, 10], h: [3, 3.5], ang: [0, 140], fov: [36, 36], lookH: 2 }),
  crane_up: cp("Camera rises up and away.", { dist: [14, 22], h: [1.5, 20], ang: [15, 25], fov: [38, 38], lookH: 1.5 }),
  crane_down: cp("Camera descends toward the subject.", { dist: [24, 11], h: [20, 2.5], ang: [25, 12], fov: [38, 36], lookH: 1.5 }),
  tracking_shot: cp("Camera moves alongside a moving subject.", { dist: [9, 9], h: [2.6, 2.6], ang: [90, 90], fov: [36, 36], lookH: 2, follow: 0.25 }),
  follow: cp("Camera follows behind a moving subject.", { dist: [8, 8], h: [3.4, 3.4], ang: [180, 180], fov: [38, 38], lookH: 2.4, follow: 0.35 }),
  lead: cp("Camera moves backward in front of a walking subject.", { dist: [9, 9], h: [2.6, 2.6], ang: [0, 0], fov: [36, 36], lookH: 2.2, follow: 0.2 }),
  handheld: cp("Medium shot with natural handheld shake.", { dist: [8, 8], h: [2.8, 2.8], ang: [20, 20], fov: [38, 38], lookH: 2, follow: 0.2, shake: 0.6 }),
  over_shoulder: cp("Over the shoulder of `target`, looking at `with`.", { special: "ots", dist: [3.6, 3.6], h: [0.7, 0.7], ang: [30, 30], fov: [34, 34] }),
  two_shot: cp("Frames `target` and `with` together.", { special: "two", dist: [1, 1], h: [2.8, 2.8], ang: [90, 90], fov: [36, 36] }),
  pov: cp("First-person view from `target`'s eyes.", { special: "pov", fov: [55, 55] }),
  pan: cp("Camera stays put and rotates from `target` to `with` (or by angle).", { special: "pan", dist: [14, 14], h: [3, 3], ang: [20, 20], fov: [38, 38] }),
  tilt: cp("Camera stays put and tilts vertically (e.g. feet to face).", { special: "tilt", dist: [10, 10], h: [2, 2], ang: [15, 15], fov: [38, 38] }),
  static: cp("Fixed camera at `pos` looking at `look`.", { special: "static", fov: [40, 40] }),
  path: cp("Custom camera path through `path` keyframes (Catmull-Rom).", { special: "path", fov: [40, 40] }),
};

/** Merge library-defined camera presets (project.library.cameras) over a shot. */
export const resolveShotDefaults = (s: Shot): Shot => s;

/* ------------------------------------------------------------------ actions */
export interface PrimDoc { name: string; cat: "movement" | "body" | "facial" | "advanced"; desc: string; params: string }
export const PRIMITIVES: PrimDoc[] = [
  { name: "walk", cat: "movement", desc: "Walk. Gait is synchronized to distance traveled.", params: "to:[x,z]|charId | path:[[x,z]..] | dist+dir(fwd|back|left|right) | stop:distance-from-target | speed | dur | style(normal|confident|sneak|tired|limp|stagger|panic|march) | face(keep|travel|target|deg) | ease(in=accelerate,out=decelerate)" },
  { name: "run", cat: "movement", desc: "Run (same params as walk, faster).", params: "same as walk" },
  { name: "sneak", cat: "movement", desc: "Slow crouched walk.", params: "same as walk" },
  { name: "move", cat: "movement", desc: "Generic move; `speed` decides gait (walk/run).", params: "same as walk" },
  { name: "step", cat: "movement", desc: "A few steps in a direction without turning.", params: "dir:back|fwd|left|right, n:steps(default 2), dur" },
  { name: "turn", cat: "movement", desc: "Rotate body to a heading or toward a target.", params: "to:deg | face:charId|[x,z] | dur | ease" },
  { name: "jump", cat: "movement", desc: "Jump (optionally forward) with crouch/land.", params: "height(world units) | dist | dur" },
  { name: "place", cat: "movement", desc: "Instantly teleport.", params: "to:[x,z], face" },
  { name: "wait", cat: "movement", desc: "Do nothing for dur (cursor advances).", params: "dur" },
  { name: "pose", cat: "body", desc: "Blend to a custom pose (joint rotations in degrees), optionally held.", params: "joints:{head:[x,y,z],torso,armL,armR,legL,legR,body,hip:[x,y,z studs],offset} | dur | in | out | hold | add | layer | w" },
  { name: "lean", cat: "body", desc: "Lean the torso (weight shift).", params: "amount:deg forward(-=back) | side:deg | dur | hold" },
  { name: "shift", cat: "body", desc: "Shift weight to one leg.", params: "side:-1..1 | dur | hold" },
  { name: "look", cat: "body", desc: "Head (and eyes) track a target using look-at IK.", params: "at:charId|[x,z]|[x,y,z] | dur | amount(0..1) | hold" },
  { name: "reach", cat: "body", desc: "Arm IK: point/reach toward a target.", params: "at:charId|point | arm:L|R | dur | hold" },
  { name: "osc", cat: "body", desc: "Procedural oscillation on any channel (shake, bob, flail).", params: "osc:[{ch:'head.y',amp:deg,freq:Hz,phase}] | dur" },
  { name: "keys", cat: "advanced", desc: "Keyframe animation: joints & face over time (times relative to action start).", params: "keys:[{t,joints,face,ease}] | dur | hold | layer | w | add" },
  { name: "expr", cat: "facial", desc: "Facial expression (blends smoothly; held until next expr).", params: "expr:name | w intensity 0..1 | in | dur(optional, then returns to neutral)" },
  { name: "face", cat: "facial", desc: "Direct face params: eye smile mouth brow tilt blush tear look lookY.", params: "face:{...} | dur | hold" },
  { name: "talk", cat: "facial", desc: "Mouth movement (speaking).", params: "dur | amount" },
  { name: "hold", cat: "advanced", desc: "Give/take a held prop instantly.", params: "held:flashlight|sword|torch|umbrella|bag|phone|book|bat|null" },
];

type Step = Action | string;
export interface MacroDef { desc: string; dur: number; steps: Step[]; tags?: string[] }
const J = (o: Record<string, number[]>) => o;
export const MACROS: Record<string, MacroDef> = {
  wave: { desc: "Friendly wave.", dur: 2, steps: [
    { do: "pose", t: 0, dur: 2, joints: J({ armR: [0, 0, 145], head: [0, 0, -5] }), in: 0.3, out: 0.3 },
    { do: "osc", t: 0.2, dur: 1.6, add: true, osc: [{ ch: "armR.z", amp: 18, freq: 2.2 }] }, { do: "expr", t: 0, expr: "smile" }] },
  cheer: { desc: "Arms up celebrating.", dur: 2, steps: [
    { do: "pose", t: 0, dur: 2, joints: J({ armL: [0, 0, -155], armR: [0, 0, 155], head: [-12, 0, 0] }), in: 0.2, out: 0.3 },
    { do: "osc", t: 0, dur: 2, add: true, osc: [{ ch: "hip.y", amp: 0.18, freq: 2.4 }, { ch: "armL.z", amp: 8, freq: 2.4 }, { ch: "armR.z", amp: 8, freq: 2.4, phase: 1 }] },
    { do: "expr", t: 0, expr: "laugh" }] },
  shrug: { desc: "Shrug with open hands.", dur: 1.4, steps: [
    { do: "pose", t: 0, dur: 1.4, joints: J({ armL: [-25, 0, -35], armR: [-25, 0, 35], head: [0, 0, 8], torso: [0, 0, -3] }), in: 0.3, out: 0.3 }] },
  nod: { desc: "Nod yes.", dur: 1.2, steps: [{ do: "osc", t: 0, dur: 1.2, add: true, osc: [{ ch: "head.x", amp: 13, freq: 1.8 }] }] },
  shake_head: { desc: "Shake head no.", dur: 1.4, steps: [{ do: "osc", t: 0, dur: 1.4, add: true, osc: [{ ch: "head.y", amp: 24, freq: 2.2 }] }] },
  look_around: { desc: "Scan the surroundings nervously.", dur: 3, steps: [
    { do: "keys", t: 0, dur: 3, keys: [{ t: 0, joints: J({ head: [0, 0, 0] }) }, { t: 0.7, joints: J({ head: [0, -55, 0], torso: [0, -12, 0] }) }, { t: 1.5, joints: J({ head: [4, 0, 0] }) }, { t: 2.2, joints: J({ head: [0, 55, 0], torso: [0, 12, 0] }) }, { t: 3, joints: J({ head: [0, 0, 0] }) }], ease: "inOut" }, { do: "expr", t: 0, expr: "worried" }] },
  hear_noise: { desc: "Freeze and snap the head toward a sound; set `to`/`at` for direction in degrees (head yaw).", dur: 1.6, steps: [
    { do: "pose", t: 0, dur: 1.6, joints: J({ head: [-4, 40, 4], torso: [0, 14, 0], armL: [0, 0, -12], armR: [0, 0, 12] }), in: 0.12, out: 0.35 }, { do: "expr", t: 0, expr: "worried" }] },
  flinch: { desc: "Sudden recoil of fear.", dur: 0.9, steps: [
    { do: "keys", t: 0, dur: 0.9, keys: [{ t: 0, joints: J({ torso: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0] }) }, { t: 0.12, joints: J({ torso: [-18, 0, 0], head: [-14, 0, 0], armL: [-70, 0, -40], armR: [-70, 0, 40] }), ease: "out" }, { t: 0.9, joints: J({ torso: [-6, 0, 0], armL: [-40, 0, -25], armR: [-40, 0, 25] }) }] },
    { do: "expr", t: 0, expr: "scared" }] },
  scared_backstep: { desc: "Stumble backwards 2 steps in fear.", dur: 1.8, steps: [
    { do: "step", t: 0, dur: 1.8, dir: "back", n: 2 }, { do: "pose", t: 0, dur: 1.8, joints: J({ armL: [-50, 0, -35], armR: [-50, 0, 35], torso: [-10, 0, 0] }), in: 0.2, out: 0.3 }, { do: "expr", t: 0, expr: "scared" }] },
  stumble: { desc: "Lose balance, flailing arms.", dur: 1.2, steps: [
    { do: "keys", t: 0, dur: 1.2, keys: [{ t: 0, joints: J({ torso: [0, 0, 0] }) }, { t: 0.4, joints: J({ torso: [-22, 0, 8], hip: [0, -0.2, 0] }) }, { t: 0.9, joints: J({ torso: [-30, 0, -10] }) }, { t: 1.2, joints: J({ torso: [-28, 0, 0] }) }], ease: "inOut" },
    { do: "osc", t: 0, dur: 1.2, add: true, osc: [{ ch: "armL.z", amp: 40, freq: 3 }, { ch: "armR.z", amp: 40, freq: 3, phase: 2 }, { ch: "armL.x", amp: 30, freq: 2.4 }, { ch: "armR.x", amp: 30, freq: 2.4, phase: 1 }, { ch: "legL.x", amp: 18, freq: 3.4 }] }, { do: "expr", t: 0, expr: "shock" }] },
  fall_back: { desc: "Fall flat on the back and stay down (hold).", dur: 1.3, steps: [
    { do: "keys", t: 0, dur: 1.3, hold: true, keys: [
      { t: 0, joints: J({ body: [0, 0, 0], offset: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], head: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0] }) },
      { t: 0.55, joints: J({ body: [-38, 0, 0], offset: [0, 0, 0], armL: [-20, 0, -70], armR: [-20, 0, 70], head: [-15, 0, 0] }), ease: "in" },
      { t: 0.95, joints: J({ body: [-90, 0, 0], offset: [0, 0.55, 0], armL: [-10, 0, -55], armR: [-10, 0, 55], head: [-10, 0, 0] }), ease: "in" },
      { t: 1.1, joints: J({ body: [-84, 0, 0], offset: [0, 0.6, 0], armL: [-10, 0, -60], armR: [-10, 0, 60], head: [-6, 0, 0] }), ease: "out" },
      { t: 1.3, joints: J({ body: [-90, 0, 0], offset: [0, 0.55, 0], armL: [0, 0, -50], armR: [0, 0, 50], head: [0, 0, 0] }), ease: "inOut" }] },
    { do: "expr", t: 0.1, expr: "shock" }, { do: "expr", t: 1.3, expr: "worried" }] },
  fall_forward: { desc: "Fall face-first and stay down (hold).", dur: 1.2, steps: [
    { do: "keys", t: 0, dur: 1.2, hold: true, keys: [
      { t: 0, joints: J({ body: [0, 0, 0], offset: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], head: [0, 0, 0] }) },
      { t: 0.5, joints: J({ body: [40, 0, 0], armL: [-120, 0, -20], armR: [-120, 0, 20] }), ease: "in" },
      { t: 0.9, joints: J({ body: [90, 0, 0], offset: [0, 0.55, 0], armL: [-150, 0, -15], armR: [-150, 0, 15], head: [-30, 0, 0] }), ease: "in" },
      { t: 1.2, joints: J({ body: [90, 0, 0], offset: [0, 0.55, 0], armL: [-150, 0, -15], armR: [-150, 0, 15], head: [-30, 0, 0] }), ease: "out" }] }] },
  collapse: { desc: "Knees give way, slump sideways (hold). Death/exhaustion.", dur: 2.6, steps: [
    { do: "keys", t: 0, dur: 2.6, hold: true, keys: [
      { t: 0, joints: J({ body: [0, 0, 0], offset: [0, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0] }) },
      { t: 0.8, joints: J({ hip: [0, -0.9, 0], torso: [25, 0, 6], head: [20, 0, 0], armL: [10, 0, -10], armR: [10, 0, 10], legL: [-20, 0, 0], legR: [-12, 0, 0] }), ease: "out" },
      { t: 1.7, joints: J({ body: [10, 0, -60], hip: [0, -0.9, 0], torso: [25, 0, 6], offset: [0, 0.2, 0], head: [25, 0, 0], armL: [30, 0, -20], armR: [20, 0, 20] }), ease: "in" },
      { t: 2.6, joints: J({ body: [0, 0, -90], offset: [0, 0.55, 0], hip: [0, 0, 0], torso: [0, 0, 0], head: [10, 0, 0], armL: [0, 0, -15], armR: [0, 0, 20], legL: [0, 0, 0], legR: [0, 0, 0] }), ease: "inOut" }] },
    { do: "expr", t: 0.3, expr: "sad" }, { do: "expr", t: 1.8, expr: "sleep" }] },
  getup: { desc: "Get up from the ground (after a fall).", dur: 2, steps: [
    { do: "keys", t: 0, dur: 2, hold: true, keys: [
      { t: 0, joints: J({ body: [-90, 0, 0], offset: [0, 0.55, 0] }) },
      { t: 0.9, joints: J({ body: [-50, 0, 0], offset: [0, 0.25, 0], armL: [-60, 0, -30], armR: [-60, 0, 30], torso: [30, 0, 0] }), ease: "out" },
      { t: 2, joints: J({ body: [0, 0, 0], offset: [0, 0, 0], torso: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0] }), ease: "inOut" }] }, { do: "expr", t: 0.2, expr: "worried" }] },
  sit: { desc: "Sit down (hold). Place near a chair/bench/sofa.", dur: 0.9, steps: [
    { do: "pose", t: 0, dur: 0.9, hold: true, joints: J({ legL: [-90, 0, 0], legR: [-90, 0, 0], armL: [-30, 0, -8], armR: [-30, 0, 8], hip: [0, -0.15, 0] }), in: 0.5 }] },
  stand_up: { desc: "Stand from sitting (cancels sit hold).", dur: 0.8, steps: [{ do: "pose", t: 0, dur: 0.8, joints: J({ legL: [0, 0, 0], legR: [0, 0, 0], armL: [0, 0, -5], armR: [0, 0, 5], hip: [0, 0, 0] }), in: 0.4, hold: true }] },
  crouch: { desc: "Crouch low (hold).", dur: 0.7, steps: [{ do: "pose", t: 0, dur: 0.7, hold: true, joints: J({ hip: [0, -0.9, 0], torso: [28, 0, 0], head: [-18, 0, 0], armL: [-40, 0, -10], armR: [-40, 0, 10], legL: [-10, 0, 0], legR: [10, 0, 0] }), in: 0.4 }] },
  lie_down: { desc: "Lie on the back (hold). Sleeping/dead.", dur: 1.2, steps: [{ do: "pose", t: 0, dur: 1.2, hold: true, joints: J({ body: [-90, 0, 0], offset: [0, 0.55, 0], armL: [0, 0, -10], armR: [0, 0, 10] }), in: 0.9 }] },
  punch: { desc: "Right straight punch.", dur: 0.7, steps: [
    { do: "keys", t: 0, dur: 0.7, keys: [{ t: 0, joints: J({ armR: [0, 0, 0], torso: [0, 0, 0] }) }, { t: 0.2, joints: J({ armR: [-40, 0, 25], torso: [0, 28, 0] }), ease: "out" }, { t: 0.32, joints: J({ armR: [-100, 0, 5], torso: [8, -22, 0], hip: [0, 0, 0.0] }), ease: "in" }, { t: 0.7, joints: J({ armR: [0, 0, 0], torso: [0, 0, 0] }), ease: "inOut" }] }, { do: "expr", t: 0, expr: "angry" }] },
  kick: { desc: "Right kick.", dur: 0.9, steps: [
    { do: "keys", t: 0, dur: 0.9, keys: [{ t: 0, joints: J({ legR: [0, 0, 0], torso: [0, 0, 0] }) }, { t: 0.3, joints: J({ legR: [30, 0, 0], torso: [8, 0, 0] }), ease: "out" }, { t: 0.45, joints: J({ legR: [-85, 0, 0], torso: [-18, 0, 0], armL: [0, 0, -40] }), ease: "in" }, { t: 0.9, joints: J({ legR: [0, 0, 0], torso: [0, 0, 0], armL: [0, 0, 0] }), ease: "inOut" }] }] },
  block: { desc: "Raise both arms to block.", dur: 1, steps: [{ do: "pose", t: 0, dur: 1, joints: J({ armL: [-120, 0, 30], armR: [-120, 0, -30], torso: [12, 0, 0], head: [10, 0, 0] }), in: 0.1, out: 0.25 }] },
  dodge: { desc: "Quick sidestep lean.", dur: 0.7, steps: [{ do: "keys", t: 0, dur: 0.7, keys: [{ t: 0, joints: J({ body: [0, 0, 0] }) }, { t: 0.2, joints: J({ body: [0, 0, -18], hip: [0.6, -0.3, 0] }), ease: "out" }, { t: 0.7, joints: J({ body: [0, 0, 0], hip: [0, 0, 0] }), ease: "inOut" }] }] },
  hit_reaction: { desc: "Get hit: head snaps back, torso recoils.", dur: 0.9, steps: [
    { do: "keys", t: 0, dur: 0.9, keys: [{ t: 0, joints: J({ torso: [0, 0, 0], head: [0, 0, 0] }) }, { t: 0.1, joints: J({ torso: [-22, 10, 0], head: [-25, 25, 0], armL: [0, 0, -35], armR: [0, 0, 35] }), ease: "out" }, { t: 0.9, joints: J({ torso: [8, 0, 0], head: [5, 0, 0] }), ease: "inOut" }] }, { do: "expr", t: 0, expr: "shock" }] },
  cough: { desc: "Cough into a fist.", dur: 1.8, steps: [
    { do: "pose", t: 0, dur: 1.8, joints: J({ armR: [-105, 0, -20], torso: [14, 0, 0] }), in: 0.2, out: 0.3 }, { do: "osc", t: 0.2, dur: 1.4, add: true, osc: [{ ch: "torso.x", amp: 9, freq: 4.5 }, { ch: "head.x", amp: 8, freq: 4.5 }] }, { do: "expr", t: 0, expr: "cough" }] },
  shiver: { desc: "Shiver from cold or fear.", dur: 2, steps: [
    { do: "pose", t: 0, dur: 2, joints: J({ armL: [-60, 0, 20], armR: [-60, 0, -20], torso: [10, 0, 0] }), in: 0.3, out: 0.3 }, { do: "osc", t: 0, dur: 2, add: true, osc: [{ ch: "torso.z", amp: 2.5, freq: 13 }, { ch: "head.z", amp: 3, freq: 11 }] }] },
  clap: { desc: "Clap hands.", dur: 2, steps: [{ do: "pose", t: 0, dur: 2, joints: J({ armL: [-80, 0, -12], armR: [-80, 0, 12] }), in: 0.2, out: 0.2 }, { do: "osc", t: 0.2, dur: 1.6, add: true, osc: [{ ch: "armL.z", amp: 14, freq: 4 }, { ch: "armR.z", amp: -14, freq: 4 }] }, { do: "expr", t: 0, expr: "happy" }] },
  talk_gesture: { desc: "Talking with hand gestures.", dur: 3, steps: [
    { do: "pose", t: 0, dur: 3, joints: J({ armR: [-50, 0, 14], armL: [-30, 0, -10] }), in: 0.3, out: 0.3 }, { do: "osc", t: 0, dur: 3, add: true, osc: [{ ch: "armR.x", amp: 22, freq: 1.1 }, { ch: "armL.x", amp: 14, freq: 0.8, phase: 1.5 }, { ch: "head.y", amp: 6, freq: 0.5 }, { ch: "head.x", amp: 4, freq: 1.3 }] }, { do: "talk", t: 0, dur: 3 }] },
  laugh: { desc: "Laugh out loud.", dur: 2, steps: [{ do: "expr", t: 0, expr: "laugh" }, { do: "osc", t: 0, dur: 2, add: true, osc: [{ ch: "torso.x", amp: 6, freq: 7 }, { ch: "head.x", amp: 8, freq: 7 }] }, { do: "talk", t: 0, dur: 2, amount: 0.6 }] },
  cry: { desc: "Cry with hands near the face.", dur: 3, steps: [
    { do: "expr", t: 0, expr: "cry" }, { do: "pose", t: 0, dur: 3, joints: J({ armL: [-120, 0, 25], armR: [-120, 0, -25], torso: [16, 0, 0], head: [20, 0, 0] }), in: 0.5, out: 0.4 }, { do: "osc", t: 0, dur: 3, add: true, osc: [{ ch: "torso.x", amp: 3, freq: 5 }] }] },
  cover_face: { desc: "Hands over face in terror/grief.", dur: 2, steps: [{ do: "pose", t: 0, dur: 2, joints: J({ armL: [-135, 0, 20], armR: [-135, 0, -20], head: [18, 0, 0], torso: [12, 0, 0] }), in: 0.2, out: 0.3 }] },
  hands_up: { desc: "Surrender: hands raised.", dur: 1.5, steps: [{ do: "pose", t: 0, dur: 1.5, joints: J({ armL: [0, 0, -150], armR: [0, 0, 150] }), in: 0.3, out: 0.3 }, { do: "expr", t: 0, expr: "scared" }] },
  point: { desc: "Point at `at` (character or position).", dur: 1.5, steps: [{ do: "reach", t: 0, dur: 1.5, at: "$at", arm: "R", in: 0.3, out: 0.3 }, { do: "look", t: 0, dur: 1.5, at: "$at", in: 0.3, out: 0.3 }] },
  stare: { desc: "Fix gaze on `at`, unblinking, still body.", dur: 3, steps: [{ do: "look", t: 0, dur: 3, at: "$at", in: 0.4, out: 0.4 }, { do: "expr", t: 0, expr: "suspicious" }] },
  sleep: { desc: "Lie down and sleep.", dur: 3, steps: [{ do: "pose", t: 0, dur: 3, hold: true, joints: J({ body: [-90, 0, 0], offset: [0, 0.55, 0] }), in: 1 }, { do: "expr", t: 0, expr: "sleep" }] },
  // --- locomotion presets
  cinematic_walk: { desc: "Confident, weighty walk (head level, relaxed arms). Use `to`/`path`/`dist`.", dur: 5, steps: [{ do: "walk", t: 0, style: "confident", ease: "inOut" }] },
  sneak_walk: { desc: "Cautious stealth walk, looking around.", dur: 5, steps: [{ do: "walk", t: 0, style: "sneak" }, { do: "expr", t: 0, expr: "worried" }] },
  tired_walk: { desc: "Exhausted slow walk.", dur: 5, steps: [{ do: "walk", t: 0, style: "tired" }, { do: "expr", t: 0, expr: "tired" }] },
  limp: { desc: "Injured limp.", dur: 5, steps: [{ do: "walk", t: 0, style: "limp" }, { do: "expr", t: 0, expr: "sad" }] },
  panic_run: { desc: "Frantic sprint, looking scared.", dur: 4, steps: [{ do: "run", t: 0, style: "panic" }, { do: "expr", t: 0, expr: "scared" }] },
  slow_turn: { desc: "Slowly turn around (target heading `to` degrees or `face` target).", dur: 3, steps: [{ do: "turn", t: 0, ease: "inOut" }] },
};

/* ------------------------------------------------------------------ environments */
export interface EnvDoc { desc: string; interior: boolean; params: string; defaultLighting: string }
export const ENVIRONMENTS: Record<string, EnvDoc> = {
  dark_forest: { desc: "Dense pine forest with a small clearing, rocks, mist.", interior: false, params: "density, clearing(radius), seed, ground", defaultLighting: "moonlight" },
  forest: { desc: "Daytime mixed forest with a clearing and path.", interior: false, params: "density, clearing, seed", defaultLighting: "daylight" },
  meadow: { desc: "Open grassland with scattered trees and rocks.", interior: false, params: "density, seed", defaultLighting: "golden_hour" },
  park: { desc: "City park: paths, benches, lamps, trees, pond.", interior: false, params: "density, seed", defaultLighting: "daylight" },
  city_street: { desc: "Street (along X axis) lined with buildings, lamps, parked cars.", interior: false, params: "buildings(density), seed, cars, lamps", defaultLighting: "night_street" },
  downtown: { desc: "Taller dense city block with a wide avenue.", interior: false, params: "seed, cars", defaultLighting: "dusk" },
  suburb: { desc: "Quiet street of small houses with fences and trees.", interior: false, params: "seed, houses", defaultLighting: "golden_hour" },
  village: { desc: "Cobbled village square with the original film's well, lamps and houses.", interior: false, params: "seed", defaultLighting: "golden_hour" },
  living_room: { desc: "Cozy living room (sofa, table, shelf, TV, rug, window).", interior: true, params: "w, d, wall, floor", defaultLighting: "interior_warm" },
  bedroom: { desc: "Bedroom (bed, nightstand, wardrobe, window).", interior: true, params: "w, d, wall, floor", defaultLighting: "interior_warm" },
  hospital_room: { desc: "Hospital room with bed, monitor, curtain, chair.", interior: true, params: "w, d", defaultLighting: "hospital_cold" },
  hospital_corridor: { desc: "Long hospital corridor with doors and ceiling lights.", interior: true, params: "length", defaultLighting: "hospital_cold" },
  classroom: { desc: "School classroom: desks in rows, blackboard.", interior: true, params: "rows, cols", defaultLighting: "interior_warm" },
  shop: { desc: "Small shop with shelves, counter and goods.", interior: true, params: "w, d", defaultLighting: "interior_warm" },
  empty_room: { desc: "Bare room (w x d x h) — decorate with `props`.", interior: true, params: "w, d, h, wall, floor", defaultLighting: "interior_warm" },
  void: { desc: "Flat ground with sky only. Good base for fully custom sets via `props`.", interior: false, params: "ground (grass|dirt|snow|asphalt|tile|wood|none), color", defaultLighting: "daylight" },
};
export const PROPS: Record<string, string> = {
  tree: "broadleaf tree {s}", pine: "pine tree {s}", bush: "bush {s}", rock: "rock {s}", house: "small house {w,d,h,wall,roof}", building: "city building {w,d,h,color}",
  lamp: "street lamp (practical light)", bench: "park bench", table: "table", chair: "chair (seat height matches `sit`)", sofa: "sofa", bed: "bed", shelf: "bookshelf", tv: "television",
  car: "car {color}", truck: "van/truck {color}", fence: "fence segment {len}", crate: "crate/box", barrel: "barrel", campfire: "campfire with fire effect + light", tombstone: "tombstone",
  sign: "signpost", door: "standalone door", desk: "school desk", blackboard: "blackboard", rug: "rug", wardrobe: "wardrobe", monitor: "hospital monitor", wall: "wall panel {w,h}", well: "stone well (from original film)", lantern: "hanging lantern (practical)", window: "window frame with glow",
};
export const WEATHER = ["clear", "rain", "heavy_rain", "storm", "snow", "fog", "wind"];

/* ------------------------------------------------------------------ effects / audio / transitions */
export const EFFECTS: Record<string, { kind: "particle" | "screen" | "light"; desc: string; params: string }> = {
  fire: { kind: "particle", desc: "Flames + embers (additive).", params: "at|target+offset, size, rate, t, dur" },
  smoke: { kind: "particle", desc: "Rising smoke.", params: "at, size, rate, color" },
  sparks: { kind: "particle", desc: "Bright sparks flying outward with gravity.", params: "at, size, rate" },
  dust: { kind: "particle", desc: "Dust puffs / floating dust motes.", params: "at, size, rate" },
  explosion: { kind: "particle", desc: "Fireball burst + smoke + shockwave flash (one-shot).", params: "at, size, t" },
  embers: { kind: "particle", desc: "Floating glowing embers.", params: "at, size, rate" },
  steam: { kind: "particle", desc: "White steam.", params: "at, size, rate" },
  magic: { kind: "particle", desc: "Swirling glowing motes.", params: "at, size, color" },
  fireflies: { kind: "particle", desc: "Wandering glowing fireflies.", params: "at, size(radius), rate" },
  flash: { kind: "screen", desc: "Full-screen flash (lightning/explosion).", params: "t, dur, color, intensity" },
  shake: { kind: "screen", desc: "Camera shake.", params: "t, dur, intensity" },
  fade: { kind: "screen", desc: "Fade to/from a color.", params: "t, dur, color, mode:in|out" },
  vignette: { kind: "screen", desc: "Animate vignette strength.", params: "t, dur, intensity" },
  grain: { kind: "screen", desc: "Film grain strength.", params: "t, dur, intensity" },
  letterbox: { kind: "screen", desc: "Cinematic bars.", params: "t, dur, intensity(0..1)" },
  bloom: { kind: "screen", desc: "Bloom boost.", params: "t, dur, intensity" },
  tint: { kind: "screen", desc: "Color tint over the frame.", params: "t, dur, color" },
  glitch: { kind: "screen", desc: "Chromatic aberration glitch.", params: "t, dur, intensity" },
  light: { kind: "light", desc: "Scripted point light (flicker, muzzle flash, etc).", params: "at|target, color, intensity, flicker, t, dur" },
  spot: { kind: "light", desc: "Spot light (flashlight) attached to a character's hand or fixed, aiming at `to`.", params: "target|at, to, color, intensity, angle, t, dur" },
};
export const SFX: string[] = ["footstep", "door", "thunder", "wind", "heartbeat", "whoosh", "impact", "explosion", "glass", "scream", "creak", "drip", "knock", "click", "beep", "sting", "rain", "fire", "siren", "swell"];
export const MUSIC: Record<string, string> = {
  ambient: "Calm evolving pads.", tension: "Low drones, slow pulse, dissonance.", horror: "Dark drones with stingers and sub-bass.", sad: "Slow minor piano-like notes.",
  hopeful: "Warm major arpeggios.", action: "Driving pulse, fast arpeggios.", mystery: "Sparse plucks over a drone.", epic: "Big slow pads and rising swells.", none: "Silence.",
};
export const TRANSITIONS: Record<string, string> = { cut: "Hard cut (default).", fade: "Dip to black.", dip_white: "Dip to white.", flash: "Quick white flash cut." };
export const RESOLUTIONS: Record<string, [number, number]> = {
  "1920x1080": [1920, 1080], "3840x2160": [3840, 2160], "1280x720": [1280, 720], "854x480": [854, 480], "640x360": [640, 360],
  "1080x1920": [1080, 1920], "720x1280": [720, 1280], "360x640": [360, 640], "2160x3840": [2160, 3840], "1080x1080": [1080, 1080],
};
