import { useCallback, useEffect, useRef, useState } from "react";
import { Movie } from "../engine/movie";
import { SoundPlayer, renderSoundtrack } from "../engine/audio";
import { CAPTIONS, CHAPTERS, DURATION } from "../engine/timeline";

const fmt = (t: number) => {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
};

export default function MoviePlayer() {
  const hostRef = useRef<HTMLDivElement>(null);
  const movieRef = useRef<Movie | null>(null);
  const soundRef = useRef<SoundPlayer>(new SoundPlayer());
  const tRef = useRef(0);
  const playingRef = useRef(false);
  const lastRef = useRef(0);
  const rafRef = useRef(0);
  const lastUi = useRef(0);
  const lastCap = useRef<unknown>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const narrateRef = useRef(true);

  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [audioReady, setAudioReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [narrate, setNarrate] = useState(true);
  const [muted, setMuted] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const [ended, setEnded] = useState(false);

  /* ---- init */
  useEffect(() => {
    let cancelled = false;
    let movie: Movie | null = null;
    (async () => {
      try {
        if (document.fonts) await Promise.race([document.fonts.load("800 40px Fredoka"), new Promise((r) => setTimeout(r, 1500))]);
        if (cancelled) return;
        movie = new Movie();
        movieRef.current = movie;
        (window as unknown as { __movie?: Movie }).__movie = movie;
        const c = movie.canvas;
        c.className = "w-full h-full block";
        hostRef.current?.appendChild(c);
        const samples = [2, 6, 10, 14, 17, 20, 24, 28, 34, 38, 41, 44, 45.6, 47.2, 50, 54, 58];
        for (let i = 0; i < samples.length; i++) {
          movie.render(samples[i]);
          setProgress((i + 1) / samples.length);
          await new Promise((r) => requestAnimationFrame(() => r(null)));
          if (cancelled) return;
        }
        tRef.current = 2.2;
        movie.render(2.2);
        setT(2.2);
        setReady(true);
        renderSoundtrack()
          .then((b) => {
            soundRef.current.setBuffer(b);
            setAudioReady(true);
          })
          .catch(() => setAudioReady(false));
      } catch (e) {
        console.error(e);
        setError("Your browser could not start WebGL, which this 3D movie needs.");
      }
    })();
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafRef.current);
      playingRef.current = false;
      soundRef.current.stop();
      window.speechSynthesis?.cancel();
      if (movie) {
        movie.canvas.remove();
        movie.dispose();
      }
      movieRef.current = null;
    };
  }, []);

  /* ---- narration */
  const speak = useCallback((text: string, dur: number) => {
    const ss = window.speechSynthesis;
    if (!ss) return;
    ss.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[“”]/g, ""));
    const words = text.split(/\s+/).length;
    u.rate = Math.min(1.6, Math.max(0.85, words / dur / 2.6));
    u.pitch = 1.05;
    const vs = ss.getVoices().filter((v) => v.lang.startsWith("en"));
    const v = vs.find((x) => /natural|google us|samantha|aria|jenny/i.test(x.name)) || vs[0];
    if (v) u.voice = v;
    ss.speak(u);
  }, []);

  /* ---- loop */
  const tick = useCallback(() => {
    if (!playingRef.current) return;
    const movie = movieRef.current;
    if (!movie) return;
    const now = performance.now();
    let time = tRef.current + (now - lastRef.current) / 1000;
    lastRef.current = now;
    let finished = false;
    if (time >= DURATION) {
      time = DURATION;
      finished = true;
    }
    tRef.current = time;
    movie.render(time);
    if (now - lastUi.current > 60 || finished) {
      lastUi.current = now;
      setT(time);
    }
    const cap = movie.currentCaption(time);
    if (cap !== lastCap.current) {
      lastCap.current = cap;
      if (cap && narrateRef.current) speak(cap.text, cap.t1 - cap.t0);
    }
    if (finished) {
      playingRef.current = false;
      setPlaying(false);
      setEnded(true);
      soundRef.current.stop();
      const rec = recorderRef.current;
      if (rec && rec.state === "recording") setTimeout(() => rec.stop(), 400);
      return;
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [speak]);

  const play = useCallback(() => {
    if (!movieRef.current) return;
    if (tRef.current >= DURATION - 0.05) tRef.current = 0;
    setEnded(false);
    lastCap.current = null;
    soundRef.current.start(tRef.current);
    lastRef.current = performance.now();
    playingRef.current = true;
    setPlaying(true);
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(tick);
  }, [tick]);

  const pause = useCallback(() => {
    playingRef.current = false;
    setPlaying(false);
    cancelAnimationFrame(rafRef.current);
    soundRef.current.stop();
    window.speechSynthesis?.cancel();
  }, []);

  const seek = useCallback(
    (time: number) => {
      const was = playingRef.current;
      tRef.current = time;
      setT(time);
      setEnded(false);
      movieRef.current?.render(time);
      lastCap.current = null;
      window.speechSynthesis?.cancel();
      if (was) {
        soundRef.current.start(time);
        lastRef.current = performance.now();
      }
    },
    []
  );

  useEffect(() => {
    narrateRef.current = narrate;
    if (!narrate) window.speechSynthesis?.cancel();
  }, [narrate]);
  useEffect(() => {
    soundRef.current.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && (e.target as HTMLElement).tagName !== "BUTTON" && (e.target as HTMLElement).tagName !== "INPUT") {
        e.preventDefault();
        if (!movieRef.current) return;
        playingRef.current ? pause() : play();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [play, pause]);

  /* ---- export */
  const exportVideo = async () => {
    const movie = movieRef.current;
    if (!movie || recording) return;
    if (typeof MediaRecorder === "undefined") {
      setError("Video export needs a browser with MediaRecorder support (Chrome, Edge or Firefox).");
      return;
    }
    pause();
    const prevNarr = narrateRef.current;
    narrateRef.current = false;
    setRecording(true);
    tRef.current = 0;
    movie.render(0);
    const stream = movie.canvas.captureStream(30);
    const audio = soundRef.current.buffer ? soundRef.current.stream : undefined;
    audio?.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    const mimes = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
    const mime = mimes.find((m) => MediaRecorder.isTypeSupported(m)) || "";
    const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 9_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "the-price-of-a-wish.webm";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      recorderRef.current = null;
      narrateRef.current = prevNarr;
      setRecording(false);
    };
    recorderRef.current = rec;
    rec.start(250);
    play();
  };

  const pct = (t / DURATION) * 100;

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl bg-black shadow-[0_20px_80px_rgba(255,170,60,0.18)] ring-1 ring-white/10">
        <div ref={hostRef} className="aspect-video w-full bg-[#0b0a1a]" />

        {!ready && !error && (
          <div className="absolute inset-0 grid place-items-center bg-[#0b0a1a]">
            <div className="w-72 text-center">
              <div className="mb-3 text-lg font-semibold text-amber-200">Building the town…</div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-gradient-to-r from-amber-300 to-pink-400 transition-all" style={{ width: `${progress * 100}%` }} />
              </div>
              <div className="mt-2 text-xs text-white/50">Compiling shaders and warming up the cast</div>
            </div>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 grid place-items-center bg-[#0b0a1a] p-8 text-center text-rose-200">{error}</div>
        )}

        {ready && !playing && !recording && (
          <button
            onClick={play}
            className="group absolute inset-0 grid place-items-center bg-black/20 transition hover:bg-black/10"
            aria-label="Play"
          >
            <span className="grid h-24 w-24 place-items-center rounded-full bg-amber-300 text-[#2a1408] shadow-2xl transition group-hover:scale-110">
              {ended ? (
                <svg width="40" height="40" viewBox="0 0 24 24" fill="currentColor"><path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z" /></svg>
              ) : (
                <svg width="42" height="42" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
              )}
            </span>
          </button>
        )}

        {recording && (
          <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-sm font-semibold text-rose-300 backdrop-blur">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" /> Recording… {fmt(t)} / 1:00
          </div>
        )}
      </div>

      {/* controls */}
      <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10 backdrop-blur">
        <div className="flex items-center gap-4">
          <button
            disabled={!ready || recording}
            onClick={() => (playing ? pause() : play())}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-amber-300 text-[#2a1408] transition hover:bg-amber-200 disabled:opacity-40"
            aria-label={playing ? "Pause" : "Play"}
          >
            {playing ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z" /></svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
            )}
          </button>

          <div className="relative flex-1">
            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-pink-400" style={{ width: `${pct}%` }} />
              {CHAPTERS.slice(1).map((c) => (
                <span key={c.t0} className="absolute top-0 h-full w-0.5 bg-black/60" style={{ left: `${(c.t0 / DURATION) * 100}%` }} />
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={DURATION}
              step={0.01}
              value={t}
              disabled={!ready || recording}
              onChange={(e) => seek(parseFloat(e.target.value))}
              className="relative z-10 h-6 w-full cursor-pointer opacity-0"
              aria-label="Seek"
            />
            <div
              className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow"
              style={{ left: `${pct}%` }}
            />
          </div>

          <div className="w-24 shrink-0 text-right font-mono text-sm tabular-nums text-white/70">
            {fmt(t)} / {fmt(DURATION)}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Toggle on={narrate} onClick={() => setNarrate((v) => !v)} label="Narration voice" icon="🗣️" />
          <Toggle on={!muted} onClick={() => setMuted((v) => !v)} label={audioReady ? "Music" : "Music (rendering…)"} icon="🎵" />
          <div className="flex-1" />
          <button
            onClick={exportVideo}
            disabled={!ready || recording || !audioReady}
            className="rounded-full bg-gradient-to-r from-pink-400 to-amber-300 px-5 py-2 text-sm font-bold text-[#2a1408] shadow-lg transition hover:brightness-110 disabled:opacity-40"
          >
            {recording ? "Recording in real time…" : "⬇ Export video (.webm)"}
          </button>
        </div>
        <p className="mt-2 text-xs text-white/40">
          Export records the full 60-second film with captions and music in real time (narration voice is not recorded). Press Space to play or pause.
        </p>
      </div>

      {/* chapters */}
      <div className="flex flex-wrap gap-2">
        {CHAPTERS.map((c, i) => {
          const next = CHAPTERS[i + 1]?.t0 ?? DURATION + 1;
          const active = t >= c.t0 && t < next;
          return (
            <button
              key={c.t0}
              disabled={!ready || recording}
              onClick={() => seek(c.t0 + 0.05)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                active ? "bg-amber-300 text-[#2a1408]" : "bg-white/8 text-white/70 hover:bg-white/15"
              }`}
            >
              <span className="mr-1 opacity-60">{fmt(c.t0)}</span>
              {c.title}
            </button>
          );
        })}
      </div>

      {/* script */}
      <details className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
        <summary className="cursor-pointer text-sm font-semibold text-amber-200">Condensed 60-second script</summary>
        <ol className="mt-3 space-y-1.5 text-sm text-white/70">
          {CAPTIONS.map((c) => (
            <li key={c.t0} className="flex gap-3">
              <button onClick={() => seek(c.t0 + 0.05)} className="w-12 shrink-0 text-left font-mono text-xs text-amber-300/80 hover:text-amber-200">
                {fmt(c.t0)}
              </button>
              <span>{c.text}</span>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}

function Toggle({ on, onClick, label, icon }: { on: boolean; onClick: () => void; label: string; icon: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ring-1 transition ${
        on ? "bg-amber-300/15 text-amber-200 ring-amber-300/40" : "bg-white/5 text-white/40 ring-white/10"
      }`}
    >
      <span>{icon}</span>
      {label}
      <span className={`h-2 w-2 rounded-full ${on ? "bg-amber-300" : "bg-white/20"}`} />
    </button>
  );
}
