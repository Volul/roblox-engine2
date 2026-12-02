#!/usr/bin/env node
/**
 * Offline renderer: project.json -> MP4. Deterministic frame-by-frame (never real-time recording).
 *   node tools/render.mjs project.json out.mp4 [--scale 1] [--fps 30] [--res 1080x1920] [--segment 20] [--work dir] [--no-audio]
 * - Frames are rendered in headless Chromium (window.engine), piped to ffmpeg one at a time => memory stays flat for 10+ min films.
 * - Work is split into SEGMENTS (default 20 s). Each finished segment is kept on disk; re-running the same command RESUMES
 *   after a crash/cancel by skipping completed segments. Segments are concatenated losslessly at the end.
 * Requires: npm i -D playwright (+ `npx playwright install chromium`) and ffmpeg on PATH (or FFMPEG=/path/to/ffmpeg).
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import path from "node:path";
import { serve } from "./serve.mjs";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : d; };
const [inFile, outFile] = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--") && args[i - 1] !== "--no-audio"));
if (!inFile || !outFile) { console.error("usage: render.mjs project.json out.mp4 [--scale n] [--fps n] [--res WxH] [--segment sec] [--work dir] [--no-audio]"); process.exit(2); }
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const scale = parseFloat(opt("scale", "1")), segSec = parseFloat(opt("segment", "20")), audio = !args.includes("--no-audio");
const work = opt("work", outFile + ".work"); mkdirSync(work, { recursive: true });
const json = JSON.parse(readFileSync(inFile, "utf8"));
json.project ??= {};
if (opt("fps")) json.project.fps = +opt("fps");
if (opt("res")) json.project.resolution = opt("res");

let pw; try { pw = await import("playwright"); } catch { pw = await import(process.env.PLAYWRIGHT_PATH || "playwright"); }
const { srv, url } = await serve();
const launch = () => pw.chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"] });
let browser = await launch(), page;
const boot = async () => {
  page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.on("pageerror", (e) => console.error("[page]", e.message));
  await page.goto(url); await page.waitForFunction(() => window.engine);
  const r = await page.evaluate(([j, s]) => { const r = window.engine.load(j, s); return r.ok ? { ok: true, p: (({ width, height, fps, frames, duration }) => ({ width, height, fps, frames, duration }))(window.engine.project()) } : r; }, [json, scale]);
  if (!r.ok) { console.error("PROJECT INVALID:"); (r.errors ?? []).forEach((e) => console.error(` ✗ ${e.path}: ${e.message}${e.hint ? "  → " + e.hint : ""}`)); process.exit(1); }
  return r.p;
};
let info = await boot();
const W = Math.round(info.width * scale) & ~1, H = Math.round(info.height * scale) & ~1;
console.log(`render ${W}x${H} @${info.fps}fps  ${info.duration.toFixed(1)}s  ${info.frames} frames  segments of ${segSec}s -> ${outFile}`);

const segFrames = Math.round(segSec * info.fps), nSeg = Math.ceil(info.frames / segFrames);
const segs = [];
const t0 = Date.now(); let doneFrames = 0;
for (let k = 0; k < nSeg; k++) {
  const f0 = k * segFrames, f1 = Math.min(info.frames, f0 + segFrames), seg = path.join(work, `seg_${String(k).padStart(4, "0")}.mp4`), mark = seg + ".done";
  segs.push(seg);
  if (existsSync(mark) && statSync(seg).size > 0) { console.log(`segment ${k + 1}/${nSeg} already done — skipping (resume)`); doneFrames += f1 - f0; continue; }
  const ffArgs = ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(info.fps), "-c:v", "mjpeg", "-i", "-"];
  if (audio) {
    const pcm = seg + ".pcm";
    const b64 = await page.evaluate(([a, b]) => window.engine.audioChunk(a, b), [f0 / info.fps, f1 / info.fps]);
    writeFileSync(pcm, Buffer.from(b64, "base64"));
    ffArgs.push("-f", "s16le", "-ar", "44100", "-ac", "2", "-i", pcm);
  }
  ffArgs.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(info.fps), "-vf", `scale=${W}:${H}`);
  if (audio) ffArgs.push("-c:a", "aac", "-b:a", "160k", "-shortest");
  ffArgs.push("-movflags", "+faststart", seg);
  const ff = spawn(FFMPEG, ffArgs, { stdio: ["pipe", "inherit", "inherit"] });
  const closed = new Promise((res, rej) => { ff.on("close", (c) => (c === 0 ? res() : rej(new Error("ffmpeg exit " + c)))); ff.on("error", rej); });
  for (let f = f0; f < f1; f++) {
    let data;
    for (let attempt = 0; attempt < 4 && !data; attempt++) {
      try { data = await page.evaluate((i) => window.engine.frame(i, "image/jpeg", 0.95), f); }
      catch (e) {
        console.error(`frame ${f} failed (attempt ${attempt + 1}): ${e.message.split("\n")[0]} — recovering renderer`);
        try { await browser.close(); } catch {}
        browser = await launch(); info = await boot();
      }
    }
    if (!data) { ff.stdin.destroy(); throw new Error(`frame ${f} could not be rendered`); }
    if (!ff.stdin.write(Buffer.from(data.split(",")[1], "base64"))) await new Promise((r) => ff.stdin.once("drain", r));
    doneFrames++;
    if (f % 30 === 0) { const el = (Date.now() - t0) / 1000; console.log(`  seg ${k + 1}/${nSeg} frame ${f}/${info.frames}  ${(doneFrames / el).toFixed(2)} fps  ETA ${Math.round((el / doneFrames) * (info.frames - doneFrames))}s`); }
  }
  ff.stdin.end(); await closed; writeFileSync(mark, "ok");
  const st = await page.evaluate(() => window.engine.stats());
  console.log(`segment ${k + 1}/${nSeg} done  renderer resident: ${JSON.stringify(st)}`);
}
writeFileSync(path.join(work, "list.txt"), segs.map((s) => `file '${path.resolve(s)}'`).join("\n"));
await new Promise((res, rej) => spawn(FFMPEG, ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(work, "list.txt"), "-c", "copy", outFile], { stdio: "inherit" }).on("close", (c) => (c === 0 ? res() : rej(new Error("concat failed")))));
console.log(`DONE ${outFile}  ${(statSync(outFile).size / 1048576).toFixed(2)} MB in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
await browser.close(); srv.close();
