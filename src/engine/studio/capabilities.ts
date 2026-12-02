/** AI capability discovery. Pure data (works in Node & browser). Mirrors the REST-style endpoints from the design:
 *  GET /engine/capabilities | /characters | /animations | /environments | /effects | /cameras | /lighting | /schema */
import * as L from "./library";
import { BEATS } from "./beats";
import { CHANNEL_DOC, GAIT } from "./compile";
const PROP_TYPES = Object.keys(L.PROPS);
import { EASE_NAMES } from "./math";
import { EXPRESSIONS } from "../character";

export const ENGINE_VERSION = "1.0.0";

export function characters() {
  return {
    templates: Object.fromEntries(Object.entries(L.TEMPLATES).map(([k, v]) => [k, v.desc])),
    outfits: Object.keys(L.OUTFITS), skinTones: Object.keys(L.SKIN_TONES), colors: Object.keys(L.NAMED_COLORS),
    appearanceFields: L.APPEARANCE_KEYS, hair: L.HAIR_STYLES, hats: L.HATS, accessories: L.ACCESSORIES, held: L.HELD, expressions: EXPRESSIONS,
    note: 'Define once in "characters":[{id,template,appearance:{...},scale}] and reuse by id in every scene — appearance is identical across scenes.',
  };
}
export function animations() {
  return {
    primitives: L.PRIMITIVES,
    macros: Object.fromEntries(Object.entries(L.MACROS).map(([k, v]) => [k, `${v.desc} (default ${v.dur}s)`])),
    scenePresets: Object.fromEntries(Object.entries(BEATS).map(([k, v]) => [k, { desc: v.desc, defaultDur: v.defaultDur, params: v.params }])),
    gaitStyles: Object.keys(GAIT), easings: [...EASE_NAMES, "[x1,y1,x2,y2] cubic-bezier"], joints: CHANNEL_DOC,
    actionShorthand: 'String form: "walk 3 to=5,2" = {do:"walk",dur:3,to:[5,2]}; "@2.5" sets start time; "par" runs concurrently; "hold" keeps final pose.',
    timing: "Actions of one actor run sequentially unless `t` (absolute scene seconds) or `par:true` is given. Different actors run concurrently.",
    layering: "layer (default 1) orders blending; w=weight; in/out=fade seconds; add=true is additive. Gait is layer 0, idle is the base.",
    customMacros: 'Declare reusable animations once: library.animations:{name:[actions...]} then use {do:"name"}.',
  };
}
export function environments() {
  return { environments: L.ENVIRONMENTS, props: Object.fromEntries(PROP_TYPES.map((p) => [p, L.PROPS[p] ?? p])), weather: L.WEATHER, usage: 'environment:"dark_forest" or {preset:"forest",density:0.5,clearing:20,seed:3}; props:[{type:"campfire",at:[3,1]}]', worldScale: "A character is ~3 units tall. +z points toward the default camera, characters face +z at face=0. face degrees: 0=+z, 90=+x." };
}
export function effects() {
  return { effects: L.EFFECTS, sfx: L.SFX, music: L.MUSIC, transitions: L.TRANSITIONS, usage: '{fx:"fire",at:[x,y,z]|target:"id",t:2,dur:4,size:1}' };
}
export function cameras() {
  return {
    presets: Object.fromEntries(Object.entries(L.CAMERA).map(([k, v]) => [k, v.desc])),
    params: { target: "character id | [x,z] | [x,y,z] | 'all'", with: "second subject", zoom: ">1 = tighter lens", dist: "number|[from,to]", height: "number|[from,to]", angle: "deg relative to subject facing at shot start; number|[from,to] sweeps (orbit)", fov: "number|[from,to]", roll: "deg", shake: "0..1 handheld", dof: "0..1 depth of field", focus: "target | distance | {from,to} rack focus", blend: "seconds to glide from previous shot (0 = cut)", ease: "curve", path: "[{t,pos,look,fov}] custom path", pos: "[x,y,z]" },
    shorthand: '"close_up 3 target=hero zoom=1.2" = {preset:"close_up",dur:3,target:"hero",zoom:1.2}',
  };
}
export function lighting() {
  return { presets: Object.fromEntries(Object.entries(L.LIGHTING).map(([k, v]) => [k, v.desc])), grades: Object.fromEntries(Object.entries(L.GRADES).map(([k, v]) => [k, v.desc])), fields: "any LightState field can override a preset: " + Object.keys(L.LIGHTING.daylight.state).join(", "), timeOfDay: 'scene.time: 18 or [17,22] sweeps the day/night cycle', timeline: 'scene.lighting:[{preset:"dusk"},{t:6,preset:"moonlight",blend:3}]' };
}
export function resolutions() {
  return { resolutions: Object.keys(L.RESOLUTIONS), fps: [24, 25, 30, 60], aspects: { "16:9": "1920x1080 / 3840x2160", "9:16": "1080x1920 / 2160x3840", "1:1": "1080x1080" } };
}
export function schema() {
  return {
    project: { title: "string", resolution: "WxH", fps: 30, style: { lighting: "preset", environment: "preset", grade: "cinematic|natural|warm|cold|noir|faded", music: "mood", transition: "cut|fade|dip_white|flash", captions: true }, defaults: "Action fields applied to all actions" },
    library: { animations: "{name:[actions]}", cameras: "{name:{preset,...shot params}}", lighting: "{name:{...LightState overrides}}" },
    characters: [{ id: "string", template: "name", appearance: "{outfit,skin,hair,...}", scale: 1 }],
    scenes: [{ id: "string", duration: "seconds (auto if omitted)", environment: "name | {preset,...params}", lighting: "name | {..} | [keyframes]", time: "hour | [from,to]", weather: "name | {type,intensity,wind}", actors: [{ character: "id", at: "[x,z]", face: "deg | target", expr: "name", held: "item", actions: ["Action | string"] }], beats: [{ preset: "scene preset", target: "id", with: "id", dur: "s", camera: "overrides", lighting: "..." , actions: "{id:[Action]}" }], camera: ["Shot | string"], fx: ["Effect"], props: [{ type: "prop", at: "[x,z]" }], sfx: [{ t: 1, sound: "thunder" }], music: "mood", narration: [{ t: 0, text: "…", who: "id", audio: "url" }], transition: "type | {type,dur}" }],
    tokenTips: ["Prefer presets (beats) and shorthand strings.", "Define characters once; scenes inherit project.style.", "Only use keys/joints/path when no preset fits."],
  };
}
export function getCapabilities(section?: string) {
  const all = { engine: { name: "Cinematic Animation Engine", version: ENGINE_VERSION, coordinate: "x right, y up, z toward camera. Heading degrees: 0=+z, 90=+x." }, characters: characters(), animations: animations(), environments: environments(), effects: effects(), cameras: cameras(), lighting: lighting(), output: resolutions(), schema: schema() };
  return section ? (all as Record<string, unknown>)[section] ?? { error: `unknown section "${section}"`, sections: Object.keys(all) } : all;
}

/** Ultra-compact text digest for putting into an LLM prompt (~1.5k tokens). */
export function capabilitiesDigest(): string {
  const j = (o: object) => Object.keys(o).join(" ");
  return [
    `ENGINE v${ENGINE_VERSION}: write project JSON {project,library?,characters,scenes}. Heading deg 0=+z(toward camera) 90=+x. Char ~3 units tall.`,
    `TEMPLATES: ${j(L.TEMPLATES).replace(/legacy_\w+ ?/g, "")}`, `OUTFITS: ${j(L.OUTFITS)}`, `HAIR: ${L.HAIR_STYLES.join(" ")} HATS: ${L.HATS.join(" ")} ACC: ${L.ACCESSORIES.join(" ")} HELD: ${L.HELD.join(" ")}`,
    `ENVIRONMENTS: ${j(L.ENVIRONMENTS)}  PROPS: ${PROP_TYPES.join(" ")}  WEATHER: ${L.WEATHER.join(" ")}`,
    `LIGHTING: ${j(L.LIGHTING)}  scene.time=hour|[from,to]  GRADES: ${j(L.GRADES)}`,
    `SCENE PRESETS(beats {preset,target,with,dur,camera:{zoom,preset,..},lighting}): ${j(BEATS)}`,
    `PRIMITIVES: ${L.PRIMITIVES.map((p) => p.name).join(" ")}`, `MACROS: ${j(L.MACROS)}`, `GAIT: ${j(GAIT)} EXPR: ${EXPRESSIONS.join(" ")}`,
    `CAMERA: ${j(L.CAMERA)}  params target with zoom dist height angle fov roll shake dof focus blend ease path pos`,
    `FX: ${j(L.EFFECTS)}  SFX: ${L.SFX.join(" ")}  MUSIC: ${j(L.MUSIC)}  TRANSITIONS: ${j(L.TRANSITIONS)}`,
    `ACTION STRING: "walk 3 to=5,2" "@2 turn to=180 dur=2" "par" "hold". JOINTS(deg): ${CHANNEL_DOC}`,
  ].join("\n");
}
