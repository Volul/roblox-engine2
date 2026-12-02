/**
 * Offline audio: music (procedural, mood-driven), SFX synthesis, ambient weather beds, narration clips.
 * Rendered in CHUNKS (default 30 s) with OfflineAudioContext, so a 10+ minute soundtrack never sits in memory at once.
 */
import type { CompiledProject, CompiledScene } from "./compile";
import { hash } from "./math";

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const SCALES: Record<string, number[]> = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], phryg: [0, 1, 3, 5, 7, 8, 10] };
interface MoodDef { scale: string; root: number; bpm: number; pad: number; arp: number; pulse: number; sub: number; dark: number }
const MOODS: Record<string, MoodDef> = {
  ambient: { scale: "major", root: 57, bpm: 60, pad: 0.5, arp: 0.15, pulse: 0, sub: 0.2, dark: 0.3 },
  tension: { scale: "phryg", root: 45, bpm: 70, pad: 0.45, arp: 0.0, pulse: 0.5, sub: 0.7, dark: 0.9 },
  horror: { scale: "phryg", root: 40, bpm: 50, pad: 0.55, arp: 0.0, pulse: 0.2, sub: 0.9, dark: 1 },
  sad: { scale: "minor", root: 52, bpm: 56, pad: 0.4, arp: 0.5, pulse: 0, sub: 0.2, dark: 0.5 },
  hopeful: { scale: "major", root: 55, bpm: 84, pad: 0.4, arp: 0.6, pulse: 0, sub: 0.15, dark: 0.1 },
  action: { scale: "minor", root: 43, bpm: 140, pad: 0.3, arp: 0.7, pulse: 0.9, sub: 0.6, dark: 0.6 },
  mystery: { scale: "minor", root: 50, bpm: 66, pad: 0.35, arp: 0.35, pulse: 0.1, sub: 0.4, dark: 0.7 },
  epic: { scale: "minor", root: 45, bpm: 76, pad: 0.7, arp: 0.3, pulse: 0.4, sub: 0.7, dark: 0.4 },
};

type Ctx = OfflineAudioContext;
function noiseBuf(c: Ctx, secs = 2, seed = 1) {
  const b = c.createBuffer(1, Math.floor(c.sampleRate * secs), c.sampleRate), d = b.getChannelData(0);
  let s = seed >>> 0;
  for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; d[i] = (s / 4294967296) * 2 - 1; }
  return b;
}

class Synth {
  noise: AudioBuffer; out: GainNode;
  constructor(public c: Ctx, public w0: number, out: AudioNode) {
    this.noise = noiseBuf(c, 3, 7); this.out = c.createGain(); this.out.connect(out);
  }
  at(t: number) { return t - this.w0; }
  /** Envelope value at `e` seconds into a note (lets notes that began before this chunk start mid-envelope, click-free). */
  private env(e: number, vol: number, atk: number, dur: number) {
    const hold = Math.max(atk, dur * 0.55), tc = Math.max(0.02, dur * 0.22);
    return { g0: e < atk ? (vol * e) / Math.max(1e-4, atk) : e < hold ? vol : vol * Math.exp(-(e - hold) / tc), hold, tc };
  }
  osc(type: OscillatorType, f0: number, f1: number | null, t: number, dur: number, vol: number, atk = 0.01, dest: AudioNode = this.out, det = 0) {
    const c = this.c, s = this.at(t);
    if (s + dur + 0.6 < 0) return;
    const o = c.createOscillator(), g = c.createGain(), e = Math.max(0, -s), s0 = Math.max(0, s), { g0, hold, tc } = this.env(e, vol, atk, dur);
    o.type = type; o.detune.value = det;
    if (f1 !== null) { o.frequency.setValueAtTime(f0 * Math.pow(f1 / f0, Math.min(1, e / dur)), s0); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), s0 + Math.max(0.01, dur - e)); } else o.frequency.setValueAtTime(f0, s0);
    g.gain.setValueAtTime(g0, s0); if (e < atk) g.gain.linearRampToValueAtTime(vol, s0 + atk - e);
    g.gain.setTargetAtTime(0, Math.max(s0, s + hold), tc);
    o.connect(g); g.connect(dest); o.start(s0); o.stop(s0 + Math.max(0, dur - e) + 0.6);
  }
  nz(t: number, dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number | null, q = 1, atk = 0.005, dest: AudioNode = this.out) {
    const c = this.c, s = this.at(t);
    if (s + dur + 0.5 < 0) return;
    const src = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), e = Math.max(0, -s), s0 = Math.max(0, s), { g0, hold, tc } = this.env(e, vol, atk, dur);
    src.buffer = this.noise; src.loop = true; fl.type = type; fl.Q.value = q;
    if (f1 !== null) { fl.frequency.setValueAtTime(f0 * Math.pow(f1 / f0, Math.min(1, e / dur)), s0); fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), s0 + Math.max(0.01, dur - e)); } else fl.frequency.setValueAtTime(f0, s0);
    g.gain.setValueAtTime(g0, s0); if (e < atk) g.gain.linearRampToValueAtTime(vol, s0 + atk - e);
    g.gain.setTargetAtTime(0, Math.max(s0, s + hold), tc);
    src.connect(fl); fl.connect(g); g.connect(dest); src.start(s0, hash(Math.floor(t * 100)) * 2); src.stop(s0 + Math.max(0, dur - e) + 0.5);
  }
  sfx(name: string, t: number, v: number) {
    switch (name) {
      case "footstep": this.osc("sine", 120, 55, t, 0.12, 0.5 * v); this.nz(t, 0.08, 0.22 * v, "lowpass", 900, 300); break;
      case "door": this.nz(t, 0.5, 0.2 * v, "bandpass", 300, 120, 4); this.osc("sine", 90, 40, t + 0.45, 0.3, 0.7 * v); break;
      case "thunder": this.nz(t, 4.5, 0.9 * v, "lowpass", 400, 60, 0.7, 0.15); this.nz(t, 2, 0.5 * v, "lowpass", 900, 100, 0.5, 0.02); this.osc("sine", 50, 28, t, 3, 0.5 * v, 0.2); break;
      case "heartbeat": this.osc("sine", 70, 38, t, 0.16, 0.9 * v); this.osc("sine", 62, 34, t + 0.24, 0.18, 0.7 * v); break;
      case "whoosh": this.nz(t, 0.7, 0.35 * v, "bandpass", 300, 3000, 1.2, 0.25); break;
      case "impact": this.osc("sine", 140, 35, t, 0.4, 1 * v); this.nz(t, 0.25, 0.5 * v, "lowpass", 2500, 200); break;
      case "explosion": this.nz(t, 2.6, 1 * v, "lowpass", 2200, 80, 0.5, 0.01); this.osc("sine", 90, 25, t, 1.8, 1 * v); break;
      case "glass": for (let i = 0; i < 9; i++) this.nz(t + i * 0.035 * hash(i), 0.2, 0.25 * v, "highpass", 3500 + hash(i + 1) * 4000, null, 3); break;
      case "scream": this.osc("sawtooth", 600, 1100, t, 1.2, 0.18 * v, 0.05); this.osc("sawtooth", 900, 1500, t, 1.1, 0.1 * v, 0.05, this.out, 30); break;
      case "creak": this.osc("sawtooth", 180, 95, t, 0.9, 0.08 * v, 0.2); this.nz(t, 0.9, 0.12 * v, "bandpass", 700, 300, 8, 0.2); break;
      case "drip": this.osc("sine", 1400, 700, t, 0.12, 0.3 * v, 0.002); break;
      case "knock": this.osc("sine", 180, 90, t, 0.1, 0.8 * v); this.osc("sine", 175, 85, t + 0.22, 0.1, 0.8 * v); this.osc("sine", 185, 90, t + 0.44, 0.1, 0.8 * v); break;
      case "click": this.nz(t, 0.03, 0.3 * v, "highpass", 3000, null); break;
      case "beep": this.osc("sine", 1000, null, t, 0.25, 0.25 * v, 0.005); break;
      case "sting": [0, 1, 6].forEach((i) => this.osc("sawtooth", mtof(52 + i * 1.0), null, t, 1.8, 0.1 * v, 0.02)); this.osc("sine", 45, 40, t, 1.6, 0.6 * v); break;
      case "wind": this.nz(t, 6, 0.25 * v, "bandpass", 400, 700, 0.8, 1.5); break;
      case "rain": this.nz(t, 6, 0.2 * v, "highpass", 3000, null, 0.4, 0.5); break;
      case "fire": for (let i = 0; i < 12; i++) this.nz(t + i * 0.2 + hash(i) * 0.1, 0.05, 0.2 * v, "highpass", 2500, null); break;
      case "siren": this.osc("sine", 700, 1000, t, 1, 0.12 * v, 0.1); this.osc("sine", 1000, 700, t + 1, 1, 0.12 * v, 0.1); break;
      case "swell": [0, 7, 12].forEach((i) => this.osc("sawtooth", mtof(45 + i), mtof(45 + i + 0.2), t, 4, 0.08 * v, 2.2)); this.nz(t, 4, 0.2 * v, "bandpass", 200, 2000, 1, 2.5); break;
      default: this.nz(t, 0.2, 0.25 * v, "bandpass", 800, 400, 1);
    }
  }
  music(mood: string, vol: number, a: number, b: number, sc: CompiledScene, seed: number) {
    const m = MOODS[mood]; if (!m) return;
    const scale = SCALES[m.scale], beat = 60 / m.bpm, bar = beat * 4;
    const lp = this.c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900 + (1 - m.dark) * 3500; const g = this.c.createGain(); g.gain.value = 0.55 * vol; lp.connect(g); g.connect(this.out);
    const t0 = sc.t0, t1 = sc.t0 + sc.dur;
    const lo = Math.max(a - 6, t0), hi = Math.min(b, t1);
    const fade = (t: number) => Math.min(1, (t - t0) / 1.5, (t1 - t) / 1.5);
    // pads: one chord per 2 bars
    for (let k = Math.floor((lo - t0) / (bar * 2)); k * bar * 2 + t0 < hi; k++) {
      const ts = t0 + k * bar * 2; if (ts + bar * 2.5 < a || ts < t0) continue;
      const deg = [0, 5, 3, 4][Math.floor(hash(k, seed) * 4)] % 7;
      [0, 2, 4].forEach((s, i) => { const n = m.root + scale[(deg + s) % 7] + (deg + s >= 7 ? 12 : 0); const f = mtof(n); this.osc("sawtooth", f, null, ts, bar * 2.2, 0.05 * m.pad * fade(ts), bar * 0.6, lp, (i - 1) * 6); });
      if (m.sub > 0.1) this.osc("sine", mtof(m.root - 12 + scale[deg]), null, ts, bar * 2.2, 0.16 * m.sub * fade(ts), 0.5, g);
    }
    // arp
    if (m.arp > 0) for (let k = Math.floor((lo - t0) / (beat / 2)); k * (beat / 2) + t0 < hi; k++) {
      const ts = t0 + k * (beat / 2); if (ts < a - 0.2 || ts < t0) continue;
      if (hash(k, seed + 1) > m.arp) continue;
      const deg = [0, 2, 4, 7, 4, 2][k % 6], n = m.root + 12 + scale[deg % 7] + (deg >= 7 ? 12 : 0);
      this.osc("triangle", mtof(n), null, ts, beat * 1.2, 0.07 * fade(ts), 0.01, lp);
    }
    // pulse
    if (m.pulse > 0) for (let k = Math.floor((lo - t0) / beat); k * beat + t0 < hi; k++) {
      const ts = t0 + k * beat; if (ts < a - 0.1 || ts < t0) continue;
      this.osc("sine", 80, 45, ts, 0.25, 0.35 * m.pulse * fade(ts), 0.005, g);
      if (m.bpm > 100) this.nz(ts + beat / 2, 0.05, 0.08 * m.pulse * fade(ts), "highpass", 6000, null);
    }
  }
}

export async function renderAudioChunk(p: CompiledProject, a: number, b: number, narration: Map<string, AudioBuffer>, sr = 44100): Promise<AudioBuffer> {
  const len = Math.max(1, Math.ceil((b - a) * sr));
  const c = new OfflineAudioContext(2, len, sr);
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.connect(c.destination);
  const master = c.createGain(); master.gain.value = 0.9; master.connect(comp);
  const S = new Synth(c, a, master);
  p.scenes.forEach((sc, si) => {
    const s0 = sc.t0, s1 = sc.t0 + sc.dur;
    if (s1 < a - 8 || s0 > b) return;
    if (sc.music) S.music(sc.music.mood, sc.music.vol, a, b, sc, si * 13 + 1);
    for (const e of sc.sfx) { const t = s0 + e.t; if (t >= a - 0.1 && t < b) S.sfx(e.sound, t, e.vol); }
    // ambience beds (re-triggered every 5 s so every chunk is self-contained)
    const bed = sc.weather.type;
    const bedSound = bed === "rain" || bed === "heavy_rain" || bed === "storm" ? "rain" : bed === "wind" || bed === "snow" ? "wind" : null;
    if (bedSound) for (let t = Math.max(s0, Math.floor(a / 5) * 5); t < Math.min(s1, b); t += 5) S.sfx(bedSound, t, 0.5 * sc.weather.intensity + 0.2);
    if (sc.weather.type === "storm") for (let k = Math.floor(s0 / 5.5); k * 5.5 < s1; k++) {
      const st = k * 5.5 + hash(k, si) * 4;
      if (hash(k, si + 5) >= 0.2 && st >= s0 && st < s1 && st + 0.6 >= a && st + 0.6 < b) S.sfx("thunder", st + 0.6, 0.8);
    }
    for (const n of sc.narration) {
      const buf = n.audio ? narration.get(n.audio) : undefined;
      const t = s0 + n.t0; if (!buf || t >= b || t + buf.duration < a) continue;
      const src = c.createBufferSource(); src.buffer = buf; const g = c.createGain(); g.gain.value = 1.2; src.connect(g); g.connect(master);
      const off = Math.max(0, a - t); src.start(Math.max(0, t - a), off);
    }
  });
  return c.startRendering();
}

/** Fetch & decode all narration audio referenced by the project. */
export async function loadNarration(p: CompiledProject): Promise<Map<string, AudioBuffer>> {
  const m = new Map<string, AudioBuffer>();
  const urls = new Set<string>();
  p.scenes.forEach((s) => s.narration.forEach((n) => n.audio && urls.add(n.audio)));
  if (!urls.size) return m;
  const ctx = new OfflineAudioContext(2, 44100, 44100);
  for (const u of urls) { try { m.set(u, await ctx.decodeAudioData(await (await fetch(u)).arrayBuffer())); } catch (e) { console.warn("narration load failed", u, e); } }
  return m;
}

/** Interleaved PCM s16le bytes of an AudioBuffer (for ffmpeg / WAV). */
export function toPCM16(buf: AudioBuffer): Uint8Array {
  const n = buf.length, l = buf.getChannelData(0), r = buf.numberOfChannels > 1 ? buf.getChannelData(1) : l, out = new Int16Array(n * 2);
  for (let i = 0; i < n; i++) { out[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767; out[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767; }
  return new Uint8Array(out.buffer);
}
export function hasAudio(p: CompiledProject) { return p.scenes.some((s) => s.music || s.sfx.length || s.weather.type !== "clear" || s.narration.some((n) => n.audio)); }
