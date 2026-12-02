import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { engine } from "../engine/studio/api";
import { renderAudioChunk, loadNarration } from "../engine/studio/audio";
import { webCodecsSupported, type ExportProgress } from "../engine/studio/exporter";
import { makeLongProject } from "../examples/long";
import type { Issue } from "../engine/studio/schema";

const files = import.meta.glob("../examples/*.json", { eager: true, import: "default" }) as Record<string, unknown>;
const EXAMPLES: Record<string, unknown> = Object.fromEntries(Object.entries(files).map(([k, v]) => [k.split("/").pop()!.replace(".json", ""), v]));
EXAMPLES["09_long_10min (generated)"] = makeLongProject(10);

const fmt = (t: number) => `${Math.floor(t / 60)}:${Math.floor(t % 60).toString().padStart(2, "0")}`;

export default function StudioPanel() {
  const names = Object.keys(EXAMPLES);
  const [sel, setSel] = useState("08_film_60s");
  const [text, setText] = useState(JSON.stringify(EXAMPLES["08_film_60s"], null, 2));
  const [issues, setIssues] = useState<{ errors: Issue[]; warnings: Issue[]; summary?: Record<string, unknown> } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(true);
  const [side, setSide] = useState<"json" | "caps">("json");
  const [capSec, setCapSec] = useState("digest");
  const [prog, setProg] = useState<ExportProgress | null>(null);
  const [err, setErr] = useState("");
  const [aspect, setAspect] = useState<"16:9" | "9:16">("16:9");
  const host = useRef<HTMLDivElement>(null);
  const tRef = useRef(0), playRef = useRef(false), lastRef = useRef(0), raf = useRef(0);
  const audio = useRef<{ ctx: AudioContext; src: AudioBufferSourceNode | null }>({ ctx: null as never, src: null });
  const abort = useRef<AbortController | null>(null);

  const dur = engine.project()?.duration ?? 0;
  const draw = useCallback((tt: number) => { try { engine.getStudio().renderFrame(tt); } catch (e) { setErr(String((e as Error).message)); } }, []);

  const apply = useCallback((raw: string, asp = aspect) => {
    setErr("");
    let json;
    try { json = JSON.parse(raw); } catch (e) { setIssues({ errors: [{ level: "error", path: "$", message: "invalid JSON: " + (e as Error).message }], warnings: [] }); return false; }
    if (json?.project) { const r = json.project.resolution ?? "1920x1080"; const [w, h] = r.split("x").map(Number); if ((asp === "9:16") !== (h > w)) json.project.resolution = asp === "9:16" ? "1080x1920" : "1920x1080"; }
    const r = engine.load(json, 0.5);
    setIssues({ errors: r.errors, warnings: r.warnings, summary: r.summary as never });
    if (!r.ok) { setLoaded(false); return false; }
    const s = engine.getStudio();
    s.canvas.className = "w-full h-full block";
    host.current?.replaceChildren(s.canvas);
    setLoaded(true); tRef.current = 0; setT(0); draw(0.01);
    return true;
  }, [aspect, draw]);

  useEffect(() => { apply(text); /* initial */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopAudio = () => { try { audio.current.src?.stop(); } catch { /* */ } audio.current.src = null; window.speechSynthesis?.cancel(); };
  const play = async () => {
    const p = engine.project(); if (!p) return;
    if (tRef.current >= p.duration - 0.05) tRef.current = 0;
    playRef.current = true; setPlaying(true); lastRef.current = performance.now();
    if (sound) {
      try {
        audio.current.ctx ??= new AudioContext();
        const from = tRef.current, to = Math.min(p.duration, from + 90);
        const buf = await renderAudioChunk(p, from, to, await loadNarration(p), 44100);
        const src = audio.current.ctx.createBufferSource(); src.buffer = buf; src.connect(audio.current.ctx.destination); src.start(); audio.current.src = src;
        lastRef.current = performance.now();
      } catch (e) { console.warn(e); }
    }
  };
  const pause = () => { playRef.current = false; setPlaying(false); stopAudio(); };

  useEffect(() => {
    const loop = (now: number) => {
      const p = engine.project();
      if (playRef.current && p) {
        tRef.current += (now - lastRef.current) / 1000; lastRef.current = now;
        if (tRef.current >= p.duration) { tRef.current = p.duration - 0.01; pause(); }
        draw(tRef.current); setT(tRef.current);
        engine.getStudio().prewarm(tRef.current);
      }
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf.current); stopAudio(); };
  }, [draw]);

  const doRender = async () => {
    setErr(""); let json;
    try { json = JSON.parse(text); } catch (e) { setErr("invalid JSON"); return; }
    if (aspect === "9:16" && json.project) json.project.resolution = "1080x1920";
    pause();
    try {
      abort.current = new AbortController();
      let writable;
      const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<{ createWritable(): Promise<never> }> };
      const longVideo = (json.scenes?.length ?? 0) > 6;
      if (w.showSaveFilePicker && longVideo) { const h = await w.showSaveFilePicker({ suggestedName: `${json.project?.title ?? "film"}.mp4`, types: [{ accept: { "video/mp4": [".mp4"] } }] }); writable = await h.createWritable(); }
      const blob = await engine.render(json, { writable, signal: abort.current.signal, onProgress: setProg });
      if (blob) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${json.project?.title ?? "film"}.mp4`; a.click(); }
    } catch (e) { setErr((e as Error).message); }
    apply(text);
  };

  const caps = useMemo(() => (capSec === "digest" ? engine.digest() : JSON.stringify(engine.capabilities(capSec), null, 2)), [capSec]);
  const bad = issues && issues.errors.length > 0;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="space-y-3">
        <div className={`relative overflow-hidden rounded-2xl bg-black ring-1 ring-white/10 ${aspect === "16:9" ? "aspect-video" : "mx-auto aspect-[9/16] max-h-[640px]"}`}>
          <div ref={host} className="absolute inset-0" />
          {!loaded && <div className="absolute inset-0 grid place-items-center text-sm text-white/50">{bad ? "Fix the errors to preview" : "Loading…"}</div>}
        </div>
        <div className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2 ring-1 ring-white/10">
          <button onClick={playing ? pause : play} disabled={!loaded} className="rounded-full bg-amber-300 px-4 py-1.5 text-sm font-bold text-[#2a1408] disabled:opacity-40">{playing ? "⏸ Pause" : "▶ Play"}</button>
          <input type="range" min={0} max={Math.max(0.1, dur)} step={0.01} value={t} disabled={!loaded} className="flex-1 accent-amber-300"
            onChange={(e) => { pause(); const v = +e.target.value; tRef.current = v; setT(v); draw(v); }} />
          <span className="w-24 text-right font-mono text-xs text-white/70">{fmt(t)} / {fmt(dur)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1 text-white/70"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /> sound</label>
          <div className="flex rounded-full bg-white/5 p-0.5 ring-1 ring-white/10">
            {(["16:9", "9:16"] as const).map((a) => <button key={a} onClick={() => { setAspect(a); apply(text, a); }} className={`rounded-full px-3 py-1 ${aspect === a ? "bg-white/20 text-white" : "text-white/50"}`}>{a}</button>)}
          </div>
          <button onClick={doRender} disabled={!loaded || !!prog && prog.stage !== "done"} className="rounded-full bg-emerald-400/90 px-4 py-1.5 font-bold text-[#06240f] disabled:opacity-40" title={webCodecsSupported() ? "" : "WebCodecs unavailable — use CLI"}>⬇ Render MP4</button>
          {prog && prog.stage !== "done" && <button onClick={() => abort.current?.abort()} className="rounded-full bg-red-400/80 px-3 py-1.5 font-bold text-[#2a0606]">Cancel</button>}
          {prog && <span className="font-mono text-white/70">{prog.stage} {prog.frame}/{prog.frames} {prog.fps ? `· ${prog.fps.toFixed(1)} fps · ETA ${Math.round(prog.etaSec)}s` : ""}</span>}
        </div>
        {prog && prog.frames > 0 && <div className="h-1.5 overflow-hidden rounded bg-white/10"><div className="h-full bg-emerald-400" style={{ width: `${(prog.frame / prog.frames) * 100}%` }} /></div>}
        {err && <div className="rounded-lg bg-red-500/15 p-3 text-sm text-red-200 ring-1 ring-red-400/30">{err}</div>}
        {issues && (
          <div className="max-h-56 space-y-1 overflow-auto rounded-xl bg-black/30 p-3 text-xs ring-1 ring-white/10">
            {issues.summary && <div className="text-emerald-300">✓ valid — {JSON.stringify(issues.summary)}</div>}
            {issues.errors.map((e, i) => <div key={i} className="text-red-300">✗ <b>{e.path}</b>: {e.message}{e.hint && <span className="text-amber-200"> → {e.hint}</span>}</div>)}
            {issues.warnings.map((e, i) => <div key={i} className="text-amber-200">⚠ <b>{e.path}</b>: {e.message}</div>)}
          </div>
        )}
      </div>

      <div className="flex min-h-[520px] flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="flex rounded-full bg-white/5 p-0.5 text-xs ring-1 ring-white/10">
            {([["json", "Project JSON"], ["caps", "AI capabilities"]] as const).map(([k, l]) => <button key={k} onClick={() => setSide(k)} className={`rounded-full px-3 py-1 ${side === k ? "bg-white/20 text-white" : "text-white/50"}`}>{l}</button>)}
          </div>
          {side === "json" && (
            <>
              <select value={sel} onChange={(e) => { const k = e.target.value; setSel(k); const s = JSON.stringify(EXAMPLES[k], null, 1); setText(s); apply(s); }} className="rounded-lg bg-[#1a1633] px-2 py-1 text-xs ring-1 ring-white/10">
                {names.map((n) => <option key={n}>{n}</option>)}
              </select>
              <button onClick={() => apply(text)} className="rounded-full bg-amber-300 px-3 py-1 text-xs font-bold text-[#2a1408]">Validate & Load</button>
            </>
          )}
          {side === "caps" && (
            <select value={capSec} onChange={(e) => setCapSec(e.target.value)} className="rounded-lg bg-[#1a1633] px-2 py-1 text-xs ring-1 ring-white/10">
              {["digest", "engine", "characters", "animations", "environments", "effects", "cameras", "lighting", "output", "schema"].map((n) => <option key={n}>{n}</option>)}
            </select>
          )}
        </div>
        {side === "json" ? (
          <textarea value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} className="min-h-[520px] flex-1 resize-y rounded-xl bg-black/40 p-3 font-mono text-[11px] leading-relaxed text-amber-50/90 ring-1 ring-white/10 focus:outline-none focus:ring-amber-300/50" />
        ) : (
          <pre className="max-h-[640px] min-h-[520px] flex-1 overflow-auto whitespace-pre-wrap rounded-xl bg-black/40 p-3 font-mono text-[11px] text-emerald-100/90 ring-1 ring-white/10">{caps}</pre>
        )}
        <p className="text-[11px] text-white/40">Agents can use the same API from the console: <code>engine.capabilities()</code>, <code>engine.validate(json)</code>, <code>engine.preview(json, t)</code>, <code>engine.render(json)</code>.</p>
      </div>
    </div>
  );
}
