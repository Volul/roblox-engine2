// TEST 9: 10-minute project — render sampled frames across the whole timeline and watch memory.
import { chromium } from "/tmp/pw/node_modules/playwright/index.mjs";
import { serve } from "../tools/serve.mjs";
const { srv, url } = await serve();
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox", "--enable-precise-memory-info"] });
const p = await b.newPage(); await p.goto(url); await p.waitForFunction(() => window.engine);
const out = await p.evaluate(async () => {
  const mod = await import("data:text/javascript,"); void mod;
  return null;
}).catch(() => null); void out;
const res = await p.evaluate(async () => {
  const e = window.engine;
  // generate the same 10-minute project as src/examples/long.ts, inline (compact JSON, presets only)
  const envs = [["dark_forest","moonlight"],["city_street","night_street"],["park","golden_hour"],["suburb","dusk"],["meadow","dawn"],["forest","daylight"],["living_room","interior_warm"],["hospital_corridor","hospital_cold"]];
  const beats = ["cinematic_walk","scary_reveal","emotional_conversation","dramatic_entrance","chase_sequence","action_fight","slow_motion_reveal","character_death"];
  const scenes = []; for (let i = 0; i < 40; i++) { const [env, light] = envs[i % 8]; scenes.push({ environment: env, lighting: light, duration: 15, actors: [{ character: "hero", at: [-6, 2], face: 90 }, { character: i % 2 ? "stranger" : "kid", at: [6, 0], face: -90 }], beats: [{ preset: beats[i % 8], target: "hero", with: i % 2 ? "stranger" : "kid", dur: 14 }], narration: [{ t: 1, text: "Chapter " + (i + 1) }] }); }
  const json = { project: { title: "Long", resolution: "1920x1080", fps: 30 }, characters: [{ id: "hero", template: "survivor" }, { id: "stranger", template: "stranger" }, { id: "kid", template: "child" }], scenes };
  const r = e.load(json, 0.25);
  const rows = [];
  for (let s = 0; s < 40; s++) {
    e.getStudio().renderFrame(s * 15 + 7.5);
    const st = e.stats(); const heap = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1;
    if (s % 5 === 4 || s === 0) rows.push({ scene: s + 1, t: s * 15 + 7.5, heapMB: heap, ...st });
  }
  return { ok: r.ok, summary: r.summary, rows };
});
console.log(JSON.stringify(res.summary)); console.table(res.rows);
await b.close(); srv.close();
