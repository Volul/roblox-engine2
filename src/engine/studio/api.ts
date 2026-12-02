/**
 * The engine's AI-facing API. Provider-independent: any agent (Claude/GPT/Gemini/GLM/MCP/CLI) uses the same JSON in, JSON out.
 * Exposed as `window.engine` in the browser (used by the UI, the CLI renderer and tests).
 *
 *  GET  /engine/capabilities -> engine.capabilities([section])      POST /project/validate -> engine.validate(json)
 *  GET  /engine/characters   -> engine.characters()                 POST /project/preview  -> engine.preview(json, t)
 *  GET  /engine/animations   -> engine.animations()                 POST /project/render   -> engine.render(json, opts)
 */
import type { ProjectJSON } from "./schema";
import * as C from "./capabilities";
import { validateProject } from "./validate";
import { compileProject, type CompiledProject } from "./compile";
import { Studio } from "./runtime";
import { exportMP4, type ExportOptions } from "./exporter";
import { loadNarration, renderAudioChunk, toPCM16 } from "./audio";

let studio: Studio | null = null;
let current: CompiledProject | null = null;
const getStudio = () => (studio ??= new Studio(640, 360));
const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

export const engine = {
  version: C.ENGINE_VERSION,
  capabilities: (section?: string) => C.getCapabilities(section),
  digest: () => C.capabilitiesDigest(),
  characters: C.characters, animations: C.animations, environments: C.environments, effects: C.effects, cameras: C.cameras, lighting: C.lighting, schema: C.schema,
  validate: (json: unknown) => validateProject(json),
  /** Validate + compile + load into the renderer. previewScale shrinks the canvas for fast previews. */
  load(json: ProjectJSON, previewScale = 1) {
    const v = validateProject(json);
    if (!v.ok) return { ...v, ok: false as const };
    const { project } = compileProject(json);
    current = project;
    getStudio().load(project, previewScale);
    return { ...v, ok: true as const };
  },
  getStudio, project: () => current,
  /** Render one frame (at time t seconds) and return it as an image data URL. */
  preview(json: ProjectJSON | null, t: number, opts: { scale?: number; format?: string; quality?: number } = {}) {
    if (json) { const r = engine.load(json, opts.scale ?? 0.5); if (!r.ok) return r; }
    const s = getStudio(); s.renderFrame(t);
    return { ok: true as const, image: s.canvas.toDataURL(opts.format ?? "image/jpeg", opts.quality ?? 0.9), width: s.canvas.width, height: s.canvas.height, stats: s.stats() };
  },
  frame(i: number, format = "image/jpeg", quality = 0.95) { const s = getStudio(); s.renderFrame(i / (current?.fps ?? 30)); return s.canvas.toDataURL(format, quality); },
  /** Synthesize audio for [a,b) seconds; returns base64 PCM s16le stereo 44.1 kHz. */
  async audioChunk(a: number, b: number) {
    if (!current) throw new Error("no project loaded");
    const nar = (engine as unknown as { _nar?: Map<string, AudioBuffer> })._nar ?? ((engine as unknown as { _nar?: Map<string, AudioBuffer> })._nar = await loadNarration(current));
    return b64(toPCM16(await renderAudioChunk(current, a, b, nar, 44100)));
  },
  stats: () => getStudio().stats(),
  /** Render an MP4 in the browser (WebCodecs). Returns a Blob, or null when streamed to `opts.writable`. */
  async render(json: ProjectJSON, opts: ExportOptions & { scale?: number } = {}) {
    const r = engine.load(json, opts.scale ?? 1);
    if (!r.ok) throw new Error("project invalid: " + JSON.stringify(r.errors));
    return exportMP4(current!, getStudio(), opts);
  },
};
(window as unknown as { engine: typeof engine }).engine = engine;
