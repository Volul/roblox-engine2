/**
 * In-browser offline export: frame-by-frame deterministic rendering -> WebCodecs (H.264/AAC) -> MP4 (mp4-muxer).
 * NOT real-time recording: frame N always shows time N/fps regardless of how slow rendering is.
 * Long videos: stream directly to a file (File System Access API) so memory stays flat; audio is synthesized in 30 s chunks.
 */
import { ArrayBufferTarget, Muxer, StreamTarget } from "mp4-muxer";
import type { CompiledProject } from "./compile";
import type { Studio } from "./runtime";
import { loadNarration, renderAudioChunk } from "./audio";

export interface ExportProgress { stage: "init" | "video" | "audio" | "finalize" | "done"; frame: number; frames: number; fps: number; etaSec: number; message?: string }
export interface ExportOptions {
  bitrate?: number; audio?: boolean; onProgress?: (p: ExportProgress) => void; signal?: AbortSignal;
  /** Stream to a writable file (FileSystemWritableFileStream) instead of memory. */
  writable?: { write(data: unknown): Promise<void>; close(): Promise<void> };
  startFrame?: number; endFrame?: number;
}

export const webCodecsSupported = () => typeof VideoEncoder !== "undefined" && typeof AudioEncoder !== "undefined" && typeof VideoFrame !== "undefined";

export async function exportMP4(project: CompiledProject, studio: Studio, o: ExportOptions = {}): Promise<Blob | null> {
  if (!webCodecsSupported()) throw new Error("WebCodecs (VideoEncoder/AudioEncoder) is not available in this browser. Use Chrome/Edge, or the CLI renderer (tools/render.mjs).");
  const { width, height, fps } = project;
  const w = width & ~1, h = height & ~1; // H.264 needs even dimensions
  const sr = 48000;
  const withAudio = o.audio !== false;
  const bitrate = o.bitrate ?? Math.round(Math.max(2e6, w * h * fps * 0.09));
  const f0 = o.startFrame ?? 0, f1 = Math.min(o.endFrame ?? project.frames, project.frames);
  let errMsg: string | null = null;

  const target = o.writable
    ? new StreamTarget({ onData: (data, position) => o.writable!.write({ type: "write", data, position }), chunked: true })
    : new ArrayBufferTarget();
  const muxer = new Muxer({
    target: target as never, fastStart: o.writable ? false : "in-memory",
    video: { codec: "avc", width: w, height: h, frameRate: fps },
    ...(withAudio ? { audio: { codec: "aac" as const, numberOfChannels: 2, sampleRate: sr } } : {}),
  });
  const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { errMsg = `VideoEncoder: ${e.message}`; } });
  const avcCodec = height >= 1440 ? "avc1.640033" : "avc1.640028";
  const cfg: VideoEncoderConfig = { codec: avcCodec, width: w, height: h, bitrate, framerate: fps, avc: { format: "avc" } as never };
  const sup = await VideoEncoder.isConfigSupported(cfg);
  if (!sup.supported) throw new Error(`H.264 encoding at ${w}x${h} is not supported by this browser/GPU.`);
  venc.configure(cfg);
  let aenc: AudioEncoder | null = null;
  if (withAudio) {
    aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => { errMsg = `AudioEncoder: ${e.message}`; } });
    aenc.configure({ codec: "mp4a.40.2", sampleRate: sr, numberOfChannels: 2, bitrate: 160000 });
  }
  const narration = withAudio ? await loadNarration(project) : new Map<string, AudioBuffer>();

  const t0 = performance.now();
  const CH = 30; // audio chunk seconds
  let audioDone = f0 / fps;
  const pushAudio = async (upto: number) => {
    while (aenc && audioDone < upto - 1e-6) {
      const b = Math.min(audioDone + CH, project.duration, (f1 / fps));
      if (b <= audioDone) break;
      const buf = await renderAudioChunk(project, audioDone, b, narration, sr);
      const total = buf.length, step = sr; // 1 s AudioData frames
      for (let off = 0; off < total; off += step) {
        const n = Math.min(step, total - off), data = new Float32Array(n * 2);
        data.set(buf.getChannelData(0).subarray(off, off + n), 0); data.set(buf.getChannelData(1).subarray(off, off + n), n);
        const ad = new AudioData({ format: "f32-planar", sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(((audioDone * sr + off) / sr) * 1e6 - f0 / fps * 1e6), data });
        aenc.encode(ad); ad.close();
      }
      audioDone = b;
      o.onProgress?.({ stage: "audio", frame: 0, frames: f1 - f0, fps: 0, etaSec: 0, message: `audio synthesized to ${audioDone.toFixed(0)}s` });
    }
  };

  const total = f1 - f0;
  for (let f = f0; f < f1; f++) {
    if (o.signal?.aborted) throw new Error("export cancelled");
    if (errMsg) throw new Error(errMsg);
    let ok = false;
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {
      try { studio.renderFrame(f / fps); ok = true; }
      catch (e) {
        if (attempt === 2) throw new Error(`frame ${f} failed after 3 attempts: ${(e as Error).message}`);
        await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
        if (studio.renderer.getContext().isContextLost()) await new Promise((r) => setTimeout(r, 1500));
      }
    }
    while (venc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4));
    const vf = new VideoFrame(studio.canvas, { timestamp: Math.round(((f - f0) * 1e6) / fps), duration: Math.round(1e6 / fps) });
    venc.encode(vf, { keyFrame: (f - f0) % (fps * 2) === 0 }); vf.close();
    if ((f - f0) % 15 === 0 || f === f1 - 1) {
      const el = (performance.now() - t0) / 1000, done = f - f0 + 1;
      o.onProgress?.({ stage: "video", frame: done, frames: total, fps: done / el, etaSec: (el / done) * (total - done) });
      await pushAudio(Math.min(f1 / fps, (f + 1) / fps + 2));
      await new Promise((r) => setTimeout(r, 0)); // keep UI responsive
    }
  }
  await pushAudio(f1 / fps);
  o.onProgress?.({ stage: "finalize", frame: total, frames: total, fps: 0, etaSec: 0 });
  await venc.flush(); if (aenc) await aenc.flush();
  muxer.finalize();
  venc.close(); aenc?.close();
  if (errMsg) throw new Error(errMsg);
  o.onProgress?.({ stage: "done", frame: total, frames: total, fps: 0, etaSec: 0 });
  if (o.writable) { await o.writable.close(); return null; }
  return new Blob([(target as ArrayBufferTarget).buffer], { type: "video/mp4" });
}
