import { COUGHS, DURATION, T } from "./timeline";

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Renders the whole 60s soundtrack (music box + pads + sfx) into one buffer. */
export async function renderSoundtrack(): Promise<AudioBuffer> {
  const sr = 44100;
  const ctx = new OfflineAudioContext(2, sr * DURATION, sr);
  const rand = mulberry(2024);

  // master chain
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 3;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.9, 0);
  master.gain.setValueAtTime(0.9, DURATION - 1.2);
  master.gain.linearRampToValueAtTime(0, DURATION - 0.05);
  comp.connect(master);
  master.connect(ctx.destination);

  // reverb
  const irLen = Math.floor(sr * 3.2);
  const ir = ctx.createBuffer(2, irLen, sr);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < irLen; i++) d[i] = (rand() * 2 - 1) * Math.pow(1 - i / irLen, 2.6);
  }
  const verb = ctx.createConvolver();
  verb.buffer = ir;
  const verbGain = ctx.createGain();
  verbGain.gain.value = 0.55;
  verb.connect(verbGain);
  verbGain.connect(comp);
  const dry = ctx.createGain();
  dry.connect(comp);

  const noiseBuf = ctx.createBuffer(1, sr * 2, sr);
  {
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = rand() * 2 - 1;
  }

  const out = (node: AudioNode, send: number, pan = 0) => {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    node.connect(p);
    p.connect(dry);
    if (send > 0) {
      const s = ctx.createGain();
      s.gain.value = send;
      p.connect(s);
      s.connect(verb);
    }
  };

  const tone = (
    t: number,
    midi: number,
    dur: number,
    o: { type?: OscillatorType; gain?: number; attack?: number; send?: number; pan?: number } = {}
  ) => {
    if (t >= DURATION) return;
    const osc = ctx.createOscillator();
    osc.type = o.type ?? "sine";
    osc.frequency.value = mtof(midi);
    const g = ctx.createGain();
    const a = o.attack ?? 0.008;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.gain ?? 0.15, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    out(g, o.send ?? 0.45, o.pan ?? 0);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  };

  const bell = (t: number, midi: number, dur = 1.6, gain = 0.12, pan = 0) => {
    tone(t, midi, dur, { gain, pan });
    tone(t, midi + 24, dur * 0.35, { gain: gain * 0.35, pan, send: 0.6 });
    tone(t, midi + 12, dur * 0.6, { gain: gain * 0.25, pan });
  };

  const pad = (t: number, midis: number[], dur: number, gain = 0.045) => {
    midis.forEach((m, i) => {
      [-7, 7].forEach((det) => {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = mtof(m);
        osc.detune.value = det;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 700;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(gain / midis.length * 2, t + Math.min(1.6, dur * 0.4));
        g.gain.linearRampToValueAtTime(0.0001, t + dur);
        osc.connect(lp);
        lp.connect(g);
        out(g, 0.5, i % 2 ? 0.3 : -0.3);
        osc.start(t);
        osc.stop(t + dur + 0.1);
      });
    });
  };

  const noise = (
    t: number,
    dur: number,
    o: { type?: BiquadFilterType; f0: number; f1?: number; q?: number; gain: number; attack?: number; send?: number }
  ) => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.type ?? "bandpass";
    f.frequency.setValueAtTime(o.f0, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
    f.Q.value = o.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.gain, t + (o.attack ?? dur * 0.3));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    out(g, o.send ?? 0.3);
    src.start(t, rand() * 1.5);
    src.stop(t + dur + 0.05);
  };

  const thump = (t: number, gain = 0.5) => {
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(95, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    osc.connect(g);
    out(g, 0.05);
    osc.start(t);
    osc.stop(t + 0.3);
  };

  const chime = (t: number, base: number, gain = 0.1) => {
    [0, 4, 7, 12, 16].forEach((iv, i) => bell(t + i * 0.07, base + iv, 1.4, gain, (i - 2) * 0.2));
  };

  /* chords */
  const Am = [57, 60, 64, 69],
    F = [53, 57, 60, 65],
    C = [60, 64, 67, 72],
    G = [55, 59, 62, 67],
    E = [52, 56, 59, 64];
  const BAR = 2.0;
  const BEAT = BAR / 3;

  const arpBar = (t: number, ch: number[], vel: number, melody: boolean, density = 1) => {
    const pat = [0, 1, 2, 3, 2, 1];
    pat.forEach((p, i) => {
      const tt = t + (i * BAR) / 6;
      bell(tt, ch[p], 1.5, vel * (i === 0 ? 1.25 : 0.85), (p - 1.5) * 0.15);
    });
    if (melody) {
      for (let b = 0; b < 3; b++) {
        if (rand() < 0.7 * density) {
          const m = ch[Math.floor(rand() * ch.length)] + 12 + (rand() < 0.25 ? 2 : 0);
          bell(t + b * BEAT + (rand() < 0.3 ? BEAT / 2 : 0), m, 2.0, vel * 1.1, 0.25);
        }
      }
    }
  };

  /* 0 – 36 : minor, tender */
  const prog = [Am, F, C, G];
  for (let i = 0; i < 18; i++) {
    const t = 0.4 + i * BAR;
    if (t > 36) break;
    const ch = prog[i % 4];
    arpBar(t, ch, 0.075 + Math.min(i, 8) * 0.004, i >= 2);
    if (i >= 3 && i % 2 === 1) pad(t, ch.map((m) => m - 12), BAR * 2.2);
    if (i >= 6) tone(t, ch[0] - 24, BAR * 0.95, { gain: 0.12, send: 0.15, attack: 0.05 });
  }

  /* 36 – 43 : tension */
  const tens = [Am, E, Am, E];
  for (let i = 0; i < 4; i++) {
    const t = 36.4 + i * BAR;
    if (t + 0.2 > 42.9) break;
    arpBar(t, tens[i], 0.085, i > 0, 0.5);
    tone(t, tens[i][0] - 24, BAR, { gain: 0.14, send: 0.1, attack: 0.05 });
  }
  pad(36, [45, 52, 57, 60], 7.2, 0.07);
  let hb = 36.2;
  while (hb < 42.8) {
    const k = (hb - 36) / 7;
    thump(hb, 0.28 + k * 0.3);
    thump(hb + 0.2, 0.18 + k * 0.2);
    hb += 1.0 - k * 0.45;
  }
  noise(39, 4.1, { type: "bandpass", f0: 300, f1: 5200, q: 2, gain: 0.07, attack: 3.6, send: 0.5 });

  /* 43.2 : the wish */
  const w = T.wishWell;
  noise(w - 0.05, 2.4, { type: "highpass", f0: 2500, q: 0.5, gain: 0.16, attack: 0.15, send: 0.6 });
  thump(w, 0.55);
  [72, 76, 79, 84, 88, 91, 96].forEach((m, i) => bell(w + 0.05 + i * 0.09, m, 3.2, 0.11, -0.6 + i * 0.2));
  pad(w, [48, 55, 60, 64, 67, 71], 5.2, 0.12);
  tone(w, 36, 4, { gain: 0.25, send: 0.2, attack: 0.05 });
  for (let i = 0; i < 20; i++) {
    const m = [84, 88, 91, 93, 96][Math.floor(rand() * 5)];
    bell(w + 1.0 + i * 0.17 + rand() * 0.05, m, 1.8, 0.06 * (1 - i / 26), rand() * 1.6 - 0.8);
  }

  /* 46 – 60 : warm resolution */
  const warm = [C, G, Am, F, C, G, Am];
  for (let i = 0; i < 7; i++) {
    const t = 46.4 + i * BAR;
    if (t >= 58) break;
    arpBar(t, warm[i], 0.1 + i * 0.004, true, 1);
    tone(t, warm[i][0] - 24, BAR * 0.95, { gain: 0.14, send: 0.15, attack: 0.05 });
    pad(t, warm[i].map((m) => m - 12), BAR * 2.2, 0.07);
  }
  // final chord
  [48, 55, 60, 64, 67, 71, 76].forEach((m, i) => bell(57.9 + i * 0.12, m, 3.2, 0.11, (i - 3) * 0.2));
  pad(57.8, [48, 55, 60, 64, 71], 2.3, 0.1);

  /* SFX */
  chime(T.wishKid, 76, 0.07);
  chime(T.oven, 79, 0.08);
  noise(T.oven, 0.9, { type: "highpass", f0: 3000, q: 0.5, gain: 0.05, send: 0.6 });
  chime(T.pony, 83, 0.08);
  [T.pencil, T.kite, T.sandwich].forEach((t, i) => chime(t, 72 + i * 4, 0.06));
  chime(T.mumPay, 60, 0.05);
  [T.wifeWhite, T.cane].forEach((t) => {
    [64, 59, 55].forEach((m, i) => bell(t + i * 0.18, m, 1.4, 0.06));
  });
  noise(T.blow, 0.7, { type: "bandpass", f0: 1400, f1: 700, q: 0.8, gain: 0.1, attack: 0.15, send: 0.15 });
  bell(T.candle11, 64, 2.2, 0.09);
  bell(T.candle11 + 0.2, 71, 2.4, 0.08);
  COUGHS.forEach((t) => noise(t - 0.12, 0.28, { type: "bandpass", f0: 900, f1: 500, q: 1.4, gain: 0.07, attack: 0.04, send: 0.1 }));
  noise(T.shoe - 0.1, 0.12, { type: "lowpass", f0: 300, q: 0.7, gain: 0.12, attack: 0.01, send: 0.05 });
  chime(T.grow, 79, 0.07);
  chime(T.wake, 84, 0.07);
  chime(T.hearts, 72, 0.07);
  // footsteps while running
  for (let t = 46.6; t < 48.7; t += 0.26) noise(t, 0.08, { type: "lowpass", f0: 260, q: 0.5, gain: 0.07, attack: 0.01, send: 0.05 });

  return ctx.startRendering();
}

/** Plays the pre-rendered soundtrack, mirrored into a MediaStream for recording. */
export class SoundPlayer {
  ctx?: AudioContext;
  buffer?: AudioBuffer;
  private src?: AudioBufferSourceNode;
  private spk?: GainNode;
  dest?: MediaStreamAudioDestinationNode;
  muted = false;

  setBuffer(b: AudioBuffer) {
    this.buffer = b;
  }

  private ensure() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ sampleRate: 44100 });
      this.spk = this.ctx.createGain();
      this.spk.connect(this.ctx.destination);
      this.dest = this.ctx.createMediaStreamDestination();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  start(offset: number) {
    this.stop();
    if (!this.buffer) return;
    this.ensure();
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.connect(this.spk!);
    src.connect(this.dest!);
    this.spk!.gain.value = this.muted ? 0 : 1;
    src.start(0, Math.max(0, Math.min(DURATION - 0.01, offset)));
    this.src = src;
  }

  stop() {
    try {
      this.src?.stop();
    } catch {
      /* already stopped */
    }
    this.src?.disconnect();
    this.src = undefined;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.spk) this.spk.gain.value = m ? 0 : 1;
  }

  get stream(): MediaStream | undefined {
    this.ensure();
    return this.dest?.stream;
  }
}
