// Browser test: renders real frames headlessly (SwiftShader WebGL). Usage: node tests/browser.mjs  (see tools/ENV.md)
import { chromium } from "/tmp/pw/node_modules/playwright/index.mjs";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { serve } from "../tools/serve.mjs";
const { srv, url } = await serve();
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
const logs = []; p.on("console", (m) => { if (["error", "warning"].includes(m.type())) logs.push(m.text().slice(0, 300)); }); p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message));
await p.goto(url); await p.waitForFunction(() => window.engine);
const jobs = JSON.parse(process.argv[2] ?? "[]");
for (const [file, times, scale] of jobs) {
  const json = JSON.parse(readFileSync("src/examples/" + file, "utf8"));
  for (const t of times) {
    const t0 = Date.now();
    const r = await p.evaluate(([j, t, s]) => { const r = window.engine.preview(j, t, { scale: s, format: "image/png" }); return r.ok ? { image: r.image, stats: r.stats, w: r.width, h: r.height } : r; }, [json, t, scale ?? 0.5]);
    if (!r.image) { console.log(file, t, "FAILED", JSON.stringify(r).slice(0, 400)); continue; }
    const out = `/tmp/shots/${file.replace(".json", "")}_${String(t).replace(".", "p")}.png`;
    writeFileSync(out, Buffer.from(r.image.split(",")[1], "base64"));
    console.log(`${file} t=${t}  ${r.w}x${r.h}  ${Date.now() - t0}ms  ${JSON.stringify(r.stats)} -> ${out}`);
  }
}
console.log("console issues:", logs.length ? logs.slice(0, 8) : "none");
await b.close(); srv.close();
