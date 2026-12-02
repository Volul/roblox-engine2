/* Node test harness: validation, compile, animation, camera. Run: npx tsx tests/engine.test.ts */
import { readFileSync, readdirSync } from "node:fs";
import { validateProject } from "../src/engine/studio/validate";
import { compileProject, stateAt, lightStateAt, type CompiledScene } from "../src/engine/studio/compile";
import { evalActor, type EvalCtx } from "../src/engine/studio/animation";
import { evalCamera } from "../src/engine/studio/camera";
import { makeLongProject } from "../src/examples/long";
import { hipOf, studOf } from "../src/engine/studio/util";

let pass = 0, fail = 0;
const check = (name: string, ok: boolean, info = "") => { (ok ? pass++ : fail++); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  — " + info : ""}`); };
const dir = "src/examples/";
const load = (f: string) => JSON.parse(readFileSync(dir + f, "utf8"));
const ctxFor = (sc: CompiledScene, specs: Record<string, never>): EvalCtx => ({
  actors: Object.fromEntries(sc.actors.map((a) => [a.id, { actor: a, S: studOf(specs[a.id]), hipY: hipOf(specs[a.id]) }])),
});
const deg = (r: number) => (r * 180) / Math.PI;

for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
  const json = load(f);
  const v = validateProject(json);
  check(`validate ${f}`, v.ok, v.ok ? `${v.summary!.scenes} scene(s), ${v.summary!.durationSec}s, ${v.summary!.frames} frames, ${v.summary!.resolution}@${v.summary!.fps}` : JSON.stringify(v.errors));
  if (v.warnings.length) console.log("      warnings:", v.warnings.map((w) => `${w.path}: ${w.message}`).join(" | "));
}

/* TEST 1/2: simple + 3 characters concurrent */
{
  const { project } = compileProject(load("02_three_characters.json"));
  const sc = project.scenes[0], ctx = ctxFor(sc, project.characters as never);
  const ann = sc.actors.find((a) => a.id === "ann")!, bob = sc.actors.find((a) => a.id === "bob")!, kid = sc.actors.find((a) => a.id === "kid")!;
  const t = 2;
  const ma = stateAt(ann, t), mb = stateAt(bob, t), mk = stateAt(kid, t);
  check("T2 three actors move simultaneously at t=2", ma.speed > 0.5 && mb.speed > 0.5 && mk.speed > 0.5, `speeds ann=${ma.speed.toFixed(2)} bob=${mb.speed.toFixed(2)} kid=${mk.speed.toFixed(2)}`);
  const pa = evalActor(ctx.actors.ann, 5, ctx), pb = evalActor(ctx.actors.bob, 5, ctx), pk = evalActor(ctx.actors.kid, 5, ctx);
  check("T2 different poses at same instant", Math.abs(pa.pose[12 + 2] - pb.pose[12 + 2]) + Math.abs(pa.pose[9 + 2] - pk.pose[9 + 2]) > 0.05, `ann.armR.z=${deg(pa.pose[14]).toFixed(0)}° bob.armR.z=${deg(pb.pose[14]).toFixed(0)}° kid.armL.z=${deg(pk.pose[11]).toFixed(0)}°`);
  check("T2 ann arrived at target", Math.hypot(stateAt(ann, 4.5).x + 1, stateAt(ann, 4.5).z - 3) < 0.05, JSON.stringify([stateAt(ann, 4.5).x, stateAt(ann, 4.5).z].map((x) => +x.toFixed(2))));
}
/* TEST 4: composed animation */
{
  const { project } = compileProject(load("04_custom_animation.json"));
  const sc = project.scenes[0], ctx = ctxFor(sc, project.characters as never), h = sc.actors[0];
  const yawAt = (t: number) => deg(stateAt(h, t).yaw);
  check("T4 hero turns slowly 0->180°", Math.abs(yawAt(1.5)) < 1 && yawAt(2.9) > 60 && yawAt(2.9) < 150 && Math.abs(yawAt(4.3) - 180) < 1, `yaw@1.5=${yawAt(1.5).toFixed(0)} @2.9=${yawAt(2.9).toFixed(0)} @4.3=${yawAt(4.3).toFixed(0)}`);
  const z0 = stateAt(h, 4.3).z, z1 = stateAt(h, 5.9).z;
  check("T4 two steps backward (toward +z) while still facing away", z1 - z0 > 1.0 && Math.abs(deg(stateAt(h, 5.5).yaw) - 180) < 1, `dz=${(z1 - z0).toFixed(2)}`);
  const e0 = evalActor(ctx.actors.hero, 1.4, ctx), e1 = evalActor(ctx.actors.hero, 8.5, ctx);
  check("T4 head snaps toward noise", deg(e0.pose[7]) > 25, `head.y=${deg(e0.pose[7]).toFixed(0)}°`);
  check("T4 character ends lying on back", deg(e1.pose[0]) < -80 && e1.pose[25] > 0.5, `body.x=${deg(e1.pose[0]).toFixed(0)}° offset.y=${e1.pose[25].toFixed(2)}`);
  check("T4 scared face", evalActor(ctx.actors.hero, 4, ctx).face.tilt > 0.6, `tilt=${evalActor(ctx.actors.hero, 4, ctx).face.tilt.toFixed(2)}`);
}
/* TEST 5 camera */
{
  const { project } = compileProject(load("05_camera_sequence.json"));
  const sc = project.scenes[0], ctx = ctxFor(sc, project.characters as never);
  let ok = true, maxJump = 0, prev = evalCamera(sc, 0, ctx), cuts = 0;
  for (let t = 0.05; t < sc.dur; t += 0.05) {
    const c = evalCamera(sc, t, ctx);
    if (![...c.pos, ...c.look, c.fov].every(Number.isFinite)) ok = false;
    const j = Math.hypot(c.pos[0] - prev.pos[0], c.pos[1] - prev.pos[1], c.pos[2] - prev.pos[2]);
    if (j > 4) cuts++; else maxJump = Math.max(maxJump, j);
    prev = c;
  }
  check("T5 camera finite over all frames", ok);
  check("T5 6 shots, smooth motion between cuts", sc.shots.length === 6 && maxJump < 2.5, `shots=${sc.shots.map((s) => s.preset).join(">")} maxStep/0.05s=${maxJump.toFixed(2)} cuts=${cuts}`);
}
/* TEST 6 lighting */
{
  const { project } = compileProject(load("06_dynamic_lighting.json"));
  const sc = project.scenes[0];
  const a = lightStateAt(sc, 0), b = lightStateAt(sc, 11.9);
  check("T6 time-of-day sweep changes lighting", a.key !== b.key && b.stars > a.stars && b.practical > a.practical, `key ${a.key.toFixed(2)}->${b.key.toFixed(2)} stars ${a.stars.toFixed(2)}->${b.stars.toFixed(2)} practical ${a.practical.toFixed(2)}->${b.practical.toFixed(2)}`);
}
/* TEST 7 multi scene + presets */
{
  const { project, issues } = compileProject(load("07_multi_scene_story.json"));
  check("T7 3 scenes with sequential timing", project.scenes.length === 3 && Math.abs(project.scenes[2].t0 - 17) < 1e-6 && project.duration === 26, `scene starts=${project.scenes.map((s) => s.t0).join(",")} total=${project.duration}`);
  check("T7 beats expanded into actions/shots", project.scenes[2].shots.length >= 3 && project.scenes[2].actors[1].segs.length >= 1, `shots=${project.scenes[2].shots.map((s) => s.preset).join(">")} stranger.segs=${project.scenes[2].actors[1].segs.length}`);
  check("T7 no compile issues", issues.length === 0, JSON.stringify(issues));
  const sc = project.scenes[2], camMain = sc.shots.find((s) => s.preset === "dolly_in")!;
  check("T7 beat override: camera.zoom 1.3 applied to dolly shot", Math.abs(camMain.fov[0] - 36 / 1.3) < 0.01, `fov=${camMain.fov[0].toFixed(1)}`);
}
/* TEST 8 */
{
  const { project, issues } = compileProject(load("08_film_60s.json"));
  check("T8 60 s film compiles", Math.abs(project.duration - 60) < 1e-6 && project.frames === 1800, `duration=${project.duration}s frames=${project.frames} issues=${issues.length}`);
}
/* TEST 9 memory (long) */
{
  const before = process.memoryUsage().heapUsed;
  const j = makeLongProject(10);
  const t0 = performance.now();
  const v = validateProject(j);
  const { project } = compileProject(j);
  const ms = performance.now() - t0;
  const jsonKB = JSON.stringify(j).length / 1024;
  const after = process.memoryUsage().heapUsed;
  check("T9 10-minute project validates & compiles", v.ok && project.duration >= 600, `${project.scenes.length} scenes, ${project.duration}s, ${project.frames} frames, source JSON ${jsonKB.toFixed(1)} KB, compile ${ms.toFixed(0)} ms, heap +${((after - before) / 1048576).toFixed(1)} MB`);
  let ok = true;
  for (let f = 0; f < project.frames; f += 997) {
    const t = f / 30; const sc = project.scenes.find((s) => t >= s.t0 && t < s.t0 + s.dur)!;
    const ctx = ctxFor(sc, project.characters as never);
    const c = evalCamera(sc, t - sc.t0, ctx); const e = evalActor(ctx.actors.hero, t - sc.t0, ctx);
    if (!Number.isFinite(c.pos[0]) || !Number.isFinite(e.pose[0])) ok = false;
  }
  check("T9 random-access evaluation of frames across 10 min (no state)", ok);
}
/* validation error quality */
{
  const bad = { characters: [{ id: "hero", template: "survivr" }], scenes: [{ environment: "dark_forst", actors: [{ character: "hreo", actions: [{ do: "wlak" }, { do: "walk" }, "turn to=nobody", { do: "pose", joints: { hed: [0, 1, 0] } }] }], camera: [{ preset: "dolly_inn" }], lighting: "moonlite" }] };
  const v = validateProject(bad);
  console.log("\n--- sample validation output for a broken project ---");
  v.errors.forEach((e) => console.log(`  ✗ ${e.path}: ${e.message}${e.hint ? "  → " + e.hint : ""}`));
  check("Validation reports >=7 precise errors with suggestions", v.errors.length >= 7 && v.errors.some((e) => e.hint?.includes("did you mean")), `${v.errors.length} errors`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
