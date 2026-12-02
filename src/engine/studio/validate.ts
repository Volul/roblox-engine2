/** Validates raw project JSON *before* rendering and returns precise, actionable errors. */
import * as L from "./library";
import { BEATS } from "./beats";
import { compileProject, chIndex, parseShot } from "./compile";
import { EASE_NAMES } from "./math";
import { FACE_PRESETS } from "../character";
import type { Issue } from "./schema";
import { LIGHT_FIELDS } from "./lighting";

function lev(a: string, b: string) {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
export function didYouMean(name: string, options: string[]): string | undefined {
  let best: string | undefined, bd = 99;
  for (const o of options) { const d = lev(name.toLowerCase(), o.toLowerCase()); if (d < bd) { bd = d; best = o; } }
  return best && bd <= Math.max(2, Math.floor(name.length / 3)) ? best : undefined;
}

const ACTION_KEYS = new Set(["do", "preset", "t", "par", "dur", "duration", "ease", "layer", "w", "in", "out", "add", "hold", "speed", "to", "path", "dist", "dir", "stop", "face", "joints", "keys", "osc", "expr", "mouth", "at", "arm", "held", "height", "amount", "n", "style", "side", "by"]);
const isNum = (x: unknown): x is number => typeof x === "number" && isFinite(x);
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

export interface ValidationResult {
  ok: boolean; errors: Issue[]; warnings: Issue[];
  summary?: { title: string; scenes: number; characters: number; durationSec: number; frames: number; resolution: string; fps: number };
}

export function validateProject(input: unknown): ValidationResult {
  const issues: Issue[] = [];
  const err = (path: string, message: string, hint?: string) => issues.push({ level: "error", path, message, hint });
  const warn = (path: string, message: string, hint?: string) => issues.push({ level: "warning", path, message, hint });
  const enumCheck = (path: string, v: unknown, list: string[], what: string) => {
    if (typeof v !== "string" || !list.includes(v)) { const dm = typeof v === "string" ? didYouMean(v, list) : undefined; err(path, `unknown ${what} ${JSON.stringify(v)}`, dm ? `did you mean "${dm}"?` : `available: ${list.slice(0, 40).join(", ")}`); return false; }
    return true;
  };

  if (!isObj(input)) { err("$", "project must be a JSON object", 'expected {"scenes":[...]}'); return { ok: false, errors: issues, warnings: [] }; }
  const p = input as Record<string, unknown>;
  const project = isObj(p.project) ? p.project : {};
  const lib = isObj(p.library) ? p.library : {};
  const userAnims = isObj(lib.animations) ? Object.keys(lib.animations) : [];
  const userCams = isObj(lib.cameras) ? Object.keys(lib.cameras) : [];
  const userLights = isObj(lib.lighting) ? Object.keys(lib.lighting) : [];

  if (project.resolution !== undefined && !(typeof project.resolution === "string" && /^\d{3,4}x\d{3,4}$/.test(project.resolution))) err("project.resolution", `invalid resolution ${JSON.stringify(project.resolution)}`, `use "WIDTHxHEIGHT", e.g. ${Object.keys(L.RESOLUTIONS).slice(0, 4).join(", ")}`);
  if (project.fps !== undefined && !(isNum(project.fps) && project.fps >= 1 && project.fps <= 120)) err("project.fps", "fps must be a number between 1 and 120");
  if (isObj(project.style)) {
    const st = project.style;
    if (st.lighting !== undefined && typeof st.lighting === "string") enumCheck("project.style.lighting", st.lighting, [...Object.keys(L.LIGHTING), ...userLights], "lighting preset");
    if (st.grade !== undefined) enumCheck("project.style.grade", st.grade, Object.keys(L.GRADES), "grade");
    if (st.environment !== undefined) enumCheck("project.style.environment", st.environment, Object.keys(L.ENVIRONMENTS), "environment");
  }

  /* characters */
  const charIds: string[] = [];
  if (p.characters !== undefined && !Array.isArray(p.characters)) err("characters", "must be an array");
  (Array.isArray(p.characters) ? p.characters : []).forEach((c, i) => {
    const path = `characters[${i}]`;
    if (!isObj(c) || typeof c.id !== "string" || !c.id) { err(path, "character needs a string `id`"); return; }
    if (charIds.includes(c.id)) err(`${path}.id`, `duplicate character id "${c.id}"`);
    charIds.push(c.id);
    if (c.template !== undefined) enumCheck(`${path}.template`, c.template, Object.keys(L.TEMPLATES), "character template");
    if (c.appearance !== undefined) {
      if (!isObj(c.appearance)) { err(`${path}.appearance`, "must be an object"); return; }
      for (const [k, v] of Object.entries(c.appearance)) {
        if (!(k in L.APPEARANCE_KEYS)) { warn(`${path}.appearance.${k}`, `unknown appearance field "${k}"`, didYouMean(k, Object.keys(L.APPEARANCE_KEYS)) ? `did you mean "${didYouMean(k, Object.keys(L.APPEARANCE_KEYS))}"?` : undefined); continue; }
        if (k === "outfit") enumCheck(`${path}.appearance.outfit`, v, Object.keys(L.OUTFITS), "outfit");
        else if (k === "hair") enumCheck(`${path}.appearance.hair`, v, L.HAIR_STYLES, "hair style");
        else if (k === "hat") enumCheck(`${path}.appearance.hat`, v, L.HATS, "hat");
        else if (k === "held") enumCheck(`${path}.appearance.held`, v, L.HELD, "held item");
        else if (k === "accessories") { if (!Array.isArray(v)) err(`${path}.appearance.accessories`, "must be an array"); else v.forEach((a, j) => enumCheck(`${path}.appearance.accessories[${j}]`, a, L.ACCESSORIES, "accessory")); }
        else if (["skin", "shirt", "pants", "shoes", "sleeve", "jacket", "coat", "belt", "scarf", "hairColor", "hatColor", "bow", "stripe"].includes(k) && L.resolveColor(v, k) === undefined) err(`${path}.appearance.${k}`, `invalid color ${JSON.stringify(v)}`, `use "#rrggbb" or a name: ${Object.keys(L.NAMED_COLORS).slice(0, 12).join(", ")}...`);
      }
    }
  });

  const knownMacro = [...Object.keys(L.MACROS), ...userAnims];
  const knownAction = [...L.PRIMITIVES.map((x) => x.name), ...knownMacro];
  const camNames = [...Object.keys(L.CAMERA), ...userCams];

  const checkTarget = (path: string, v: unknown, ids: string[], allowAll = true) => {
    if (typeof v === "string") { if (!(allowAll && v === "all") && !ids.includes(v)) err(path, `unknown character "${v}" in this scene`, didYouMean(v, ids) ? `did you mean "${didYouMean(v, ids)}"?` : `scene actors: ${ids.join(", ") || "(none)"}`); }
    else if (!(Array.isArray(v) && (v.length === 2 || v.length === 3) && v.every(isNum))) err(path, "target must be a character id or [x,z] / [x,y,z]");
  };

  const checkAction = (path: string, raw: unknown, ids: string[]) => {
    let a: Record<string, unknown>;
    if (typeof raw === "string") {
      if (!raw.trim()) { err(path, "empty action string"); return; }
      // tokens validated through parse
      const toks = raw.trim().split(/\s+/);
      a = { do: toks[0] };
      toks.slice(1).forEach((tk) => { if (tk.includes("=")) { const k = tk.split("=")[0]; if (!ACTION_KEYS.has(k)) warn(path, `unknown parameter "${k}" in action string`); } });
      const m = raw.match(/(?:^|\s)(to|face|at)=([A-Za-z_][\w-]*)/);
      if (m && !ids.includes(m[2])) err(path, `unknown character "${m[2]}"`, didYouMean(m[2], ids) ? `did you mean "${didYouMean(m[2], ids)}"?` : undefined);
      if (!knownAction.includes(toks[0])) enumCheck(path, toks[0], knownAction, "action");
      return;
    }
    if (!isObj(raw)) { err(path, "action must be an object or a string like \"walk 3 to=5,2\""); return; }
    a = raw;
    const name = (a.do ?? a.preset) as string | undefined;
    if (!name) { err(path, "action needs `do` (primitive) or `preset`", `e.g. {"do":"walk","to":[4,0]} — primitives: ${L.PRIMITIVES.map((x) => x.name).join(", ")}`); return; }
    if (!knownAction.includes(name)) { enumCheck(`${path}.do`, name, knownAction, "action"); return; }
    for (const k of Object.keys(a)) if (!ACTION_KEYS.has(k)) warn(`${path}.${k}`, `unknown action parameter "${k}" (ignored)`, didYouMean(k, [...ACTION_KEYS]) ? `did you mean "${didYouMean(k, [...ACTION_KEYS])}"?` : undefined);
    const d = (a.dur ?? a.duration) as unknown;
    if (d !== undefined && !(isNum(d) && d >= 0 && d <= 3600)) err(`${path}.dur`, "dur must be a number of seconds between 0 and 3600");
    if (a.t !== undefined && !(isNum(a.t) && a.t >= 0)) err(`${path}.t`, "t must be a non-negative number of seconds");
    if (a.ease !== undefined && !(Array.isArray(a.ease) && a.ease.length === 4) && !EASE_NAMES.includes(a.ease as never)) enumCheck(`${path}.ease`, a.ease, EASE_NAMES, "ease");
    if (a.to !== undefined && typeof a.to !== "number") checkTarget(`${path}.to`, a.to, ids, false);
    if (a.face !== undefined && typeof a.face !== "number" && a.face !== "keep" && a.face !== "travel") checkTarget(`${path}.face`, a.face, ids, false);
    if (a.at !== undefined) checkTarget(`${path}.at`, a.at, ids, false);
    if (["walk", "run", "sneak", "move"].includes(name) && a.to === undefined && !a.path && a.dist === undefined && !a.dur) err(path, `"${name}" needs one of: to, path, dist`, 'e.g. {"do":"walk","to":[5,0]} or "walk 3 dist=6"');
    if (["walk", "run", "sneak", "move", "cinematic_walk", "sneak_walk", "tired_walk", "limp", "panic_run"].includes(name) && a.to === undefined && !a.path && a.dist === undefined && !knownMacro.includes(name)) { /* covered above */ }
    if (a.dir !== undefined && !["fwd", "back", "left", "right"].includes(a.dir as string)) err(`${path}.dir`, `dir must be one of fwd, back, left, right`);
    if (a.style !== undefined) enumCheck(`${path}.style`, a.style, ["normal", "confident", "sneak", "tired", "limp", "stagger", "panic", "march", "run", "slowmo"], "gait style");
    if (name === "expr" || (a.expr !== undefined && name === "expr")) enumCheck(`${path}.expr`, a.expr, Object.keys(FACE_PRESETS), "expression");
    if ((name === "look" || name === "reach") && a.at === undefined) err(path, `"${name}" needs \`at\` (character id or point)`);
    if (name === "hold" && a.held !== null && a.held !== undefined) enumCheck(`${path}.held`, a.held, L.HELD, "held item");
    const checkJoints = (jp: string, j: unknown) => {
      if (!isObj(j)) { err(jp, "joints must be an object like {\"head\":[0,30,0]}"); return; }
      for (const [k, v] of Object.entries(j)) {
        if (chIndex(k) < 0) { err(`${jp}.${k}`, `unknown joint "${k}"`, `joints: body, torso, head, armL, armR, legL, legR, hip, offset`); continue; }
        if (!Array.isArray(v) || v.length > 3 || !v.every(isNum)) err(`${jp}.${k}`, "joint value must be [x,y,z] numbers (degrees)");
      }
    };
    if (a.joints !== undefined) checkJoints(`${path}.joints`, a.joints);
    if (name === "pose" && a.joints === undefined) err(path, '"pose" needs `joints`');
    if (name === "keys") {
      if (!Array.isArray(a.keys) || !a.keys.length) err(path, '"keys" needs a non-empty `keys` array [{t,joints}]');
      else (a.keys as unknown[]).forEach((k, i) => { if (!isObj(k) || !isNum(k.t)) err(`${path}.keys[${i}]`, "key needs numeric `t`"); else if (k.joints) checkJoints(`${path}.keys[${i}].joints`, k.joints); });
    }
    if (name === "osc") {
      if (!Array.isArray(a.osc) || !a.osc.length) err(path, '"osc" needs `osc:[{ch:"head.y",amp:20,freq:2}]`');
      else (a.osc as unknown[]).forEach((o, i) => { if (!isObj(o) || chIndex(String(o.ch)) < 0 || !isNum(o.amp) || !isNum(o.freq)) err(`${path}.osc[${i}]`, "needs {ch:'joint.axis', amp:number, freq:number}"); });
    }
  };

  /* scenes */
  if (!Array.isArray(p.scenes) || !p.scenes.length) err("scenes", "project needs a non-empty `scenes` array");
  (Array.isArray(p.scenes) ? p.scenes : []).forEach((s, si) => {
    const path = `scenes[${si}]`;
    if (!isObj(s)) { err(path, "scene must be an object"); return; }
    const env = s.environment ?? s.env;
    const envName = typeof env === "string" ? env : isObj(env) ? (env.preset as string) : undefined;
    if (envName !== undefined) enumCheck(`${path}.environment`, envName, Object.keys(L.ENVIRONMENTS), "environment");
    else if (!(isObj(project.style) && (project.style as Record<string, unknown>).environment)) warn(path, "no environment: using empty 'void' ground", `set "environment" to one of: ${Object.keys(L.ENVIRONMENTS).join(", ")}`);
    const lightNames = [...Object.keys(L.LIGHTING), ...userLights];
    const checkLight = (lp: string, l: unknown) => {
      if (typeof l === "string") enumCheck(lp, l, lightNames, "lighting preset");
      else if (isObj(l)) {
        if (l.preset !== undefined) enumCheck(`${lp}.preset`, l.preset, lightNames, "lighting preset");
        for (const k of Object.keys(l)) if (!LIGHT_FIELDS.includes(k) && !["preset", "t", "blend"].includes(k)) warn(`${lp}.${k}`, `unknown lighting field "${k}"`, `fields: ${LIGHT_FIELDS.join(", ")}`);
      } else err(lp, "lighting must be a preset name, an object or an array of keyframes");
    };
    if (Array.isArray(s.lighting)) s.lighting.forEach((l, i) => checkLight(`${path}.lighting[${i}]`, l)); else if (s.lighting !== undefined) checkLight(`${path}.lighting`, s.lighting);
    if (s.time !== undefined && !(isNum(s.time) || (Array.isArray(s.time) && s.time.length === 2 && s.time.every(isNum)))) err(`${path}.time`, "time must be an hour 0-24 or [fromHour,toHour]");
    if (s.weather !== undefined) { const w = typeof s.weather === "string" ? s.weather : isObj(s.weather) ? (s.weather.type as string) : undefined; enumCheck(`${path}.weather`, w, L.WEATHER, "weather"); }
    if (s.duration !== undefined && !(isNum(s.duration) && s.duration > 0 && s.duration <= 3600)) err(`${path}.duration`, "duration must be seconds > 0");
    if (s.music !== undefined && s.music !== null) { const m = typeof s.music === "string" ? s.music : isObj(s.music) ? (s.music.mood as string) : undefined; enumCheck(`${path}.music`, m, Object.keys(L.MUSIC), "music mood"); }
    if (s.transition !== undefined) { const t = typeof s.transition === "string" ? s.transition : isObj(s.transition) ? (s.transition.type as string) : undefined; enumCheck(`${path}.transition`, t, Object.keys(L.TRANSITIONS), "transition"); }

    const ids: string[] = [];
    (Array.isArray(s.actors) ? s.actors : []).forEach((a, ai) => {
      const ap = `${path}.actors[${ai}]`;
      if (!isObj(a)) { err(ap, "actor must be an object"); return; }
      const cid = (a.character ?? a.c) as string | undefined;
      if (!cid) { err(ap, "actor needs `character` (a character id)"); return; }
      if (!charIds.includes(cid)) err(`${ap}.character`, `unknown character "${cid}"`, didYouMean(cid, charIds) ? `did you mean "${didYouMean(cid, charIds)}"?` : `defined characters: ${charIds.join(", ") || "(none — add to \"characters\")"}`);
      if (ids.includes(cid)) warn(ap, `character "${cid}" appears twice in this scene`);
      ids.push(cid);
      if (a.at !== undefined && !(Array.isArray(a.at) && a.at.length === 2 && a.at.every(isNum))) err(`${ap}.at`, "at must be [x,z]");
      if (a.expr !== undefined) enumCheck(`${ap}.expr`, a.expr, Object.keys(FACE_PRESETS), "expression");
      if (a.held !== undefined) enumCheck(`${ap}.held`, a.held, L.HELD, "held item");
    });
    (Array.isArray(s.actors) ? s.actors : []).forEach((a, ai) => {
      if (!isObj(a)) return;
      if (a.face !== undefined && typeof a.face !== "number") checkTarget(`${path}.actors[${ai}].face`, a.face, ids, false);
      if (a.actions !== undefined && !Array.isArray(a.actions)) err(`${path}.actors[${ai}].actions`, "actions must be an array");
      (Array.isArray(a.actions) ? a.actions : []).forEach((ac, k) => checkAction(`${path}.actors[${ai}].actions[${k}]`, ac, ids));
    });
    (Array.isArray(s.beats) ? s.beats : []).forEach((b, bi) => {
      const bp = `${path}.beats[${bi}]`;
      if (!isObj(b)) { err(bp, "beat must be an object"); return; }
      if (!enumCheck(`${bp}.preset`, b.preset, Object.keys(BEATS), "beat preset")) return;
      if (b.target !== undefined) checkTarget(`${bp}.target`, b.target, ids, false);
      if (b.with !== undefined) checkTarget(`${bp}.with`, b.with, ids, false);
      if (!ids.length) err(bp, "beats need actors in the scene");
      if (b.lighting !== undefined) checkLight(`${bp}.lighting`, b.lighting);
      const bcam = b.camera;
      if (isObj(bcam) && bcam.preset !== undefined) enumCheck(`${bp}.camera.preset`, bcam.preset, camNames, "camera preset");
      if (typeof bcam === "string") enumCheck(`${bp}.camera`, parseShot(bcam).preset, camNames, "camera preset");
    });
    const cams = Array.isArray(s.camera) ? s.camera : typeof s.camera === "string" ? [s.camera] : [];
    cams.forEach((c, ci) => {
      const cp = `${path}.camera[${ci}]`;
      const shot = typeof c === "string" ? (parseShot(c) as Record<string, unknown>) : c;
      if (!isObj(shot)) { err(cp, "shot must be an object or preset name"); return; }
      const pr = (shot.preset ?? "medium") as string;
      if (!enumCheck(`${cp}.preset`, pr, camNames, "camera preset")) return;
      if (shot.target !== undefined) checkTarget(`${cp}.target`, shot.target, ids);
      else if (!ids.length && !shot.pos) warn(cp, "shot without target in a scene without actors");
      if (shot.with !== undefined) checkTarget(`${cp}.with`, shot.with, ids);
      if ((pr === "over_shoulder" || pr === "two_shot") && shot.with === undefined) err(cp, `"${pr}" needs a \`with\` target`);
      if (pr === "static" && !shot.pos) err(cp, '"static" needs `pos`:[x,y,z]');
      if (pr === "path" && !(Array.isArray(shot.path) && shot.path.length >= 2)) err(cp, '"path" needs `path` with at least 2 keyframes');
      if (shot.zoom !== undefined && !(isNum(shot.zoom) && shot.zoom > 0.1 && shot.zoom < 10)) err(`${cp}.zoom`, "zoom must be between 0.1 and 10");
    });
    (Array.isArray(s.fx) ? s.fx : []).forEach((f, fi) => {
      const fp = `${path}.fx[${fi}]`;
      if (!isObj(f)) { err(fp, "effect must be an object"); return; }
      if (!enumCheck(`${fp}.fx`, f.fx, Object.keys(L.EFFECTS), "effect")) return;
      if (f.target !== undefined && typeof f.target === "string" && !ids.includes(f.target)) err(`${fp}.target`, `unknown character "${f.target}"`);
      const kind = L.EFFECTS[f.fx as string].kind;
      if (kind === "particle" && !f.at && !f.target) err(fp, "particle effects need `at`:[x,y,z] or `target`: character id");
    });
    (Array.isArray(s.sfx) ? s.sfx : []).forEach((x, i) => {
      if (!isObj(x) || !isNum(x.t) || typeof x.sound !== "string") err(`${path}.sfx[${i}]`, "sfx needs {t:number, sound:string}");
      else if (!L.SFX.includes(x.sound)) warn(`${path}.sfx[${i}].sound`, `unknown sound "${x.sound}"`, `available: ${L.SFX.join(", ")}`);
    });
    (Array.isArray(s.narration) ? s.narration : []).forEach((n, i) => {
      if (!isObj(n) || typeof n.text !== "string" || !n.text) err(`${path}.narration[${i}]`, "narration line needs `text`");
      else if (n.who !== undefined && !ids.includes(n.who as string)) warn(`${path}.narration[${i}].who`, `speaker "${n.who}" is not an actor in this scene`);
    });
    (Array.isArray(s.props) ? s.props : []).forEach((x, i) => {
      if (!isObj(x) || typeof x.type !== "string") err(`${path}.props[${i}]`, "prop needs `type`");
      else if (!(x.type in L.PROPS)) err(`${path}.props[${i}].type`, `unknown prop "${x.type}"`, didYouMean(x.type, Object.keys(L.PROPS)) ? `did you mean "${didYouMean(x.type, Object.keys(L.PROPS))}"?` : `available: ${Object.keys(L.PROPS).join(", ")}`);
    });
  });

  const errors = issues.filter((i) => i.level === "error");
  const result: ValidationResult = { ok: errors.length === 0, errors, warnings: issues.filter((i) => i.level === "warning") };
  if (result.ok) {
    try {
      const { project: cp, issues: ci } = compileProject(input as never);
      ci.forEach((c) => (c.level === "error" ? result.errors : result.warnings).push({ level: c.level, path: c.path, message: c.message }));
      result.ok = result.errors.length === 0;
      result.summary = { title: cp.title, scenes: cp.scenes.length, characters: Object.keys(cp.characters).length, durationSec: +cp.duration.toFixed(2), frames: cp.frames, resolution: `${cp.width}x${cp.height}`, fps: cp.fps };
    } catch (e) { result.ok = false; result.errors.push({ level: "error", path: "$", message: `compile failed: ${(e as Error).message}` }); }
  }
  return result;
}
