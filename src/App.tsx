import { useState } from "react";
import MoviePlayer from "./components/MoviePlayer";
import CharacterLab from "./components/CharacterLab";
import StudioPanel from "./components/StudioPanel";
import "./engine/studio/api"; // installs window.engine (AI / CLI / test entry point)

type Tab = "studio" | "movie" | "lab";

export default function App() {
  const [tab, setTab] = useState<Tab>("studio");
  // `?headless` = only expose window.engine (used by tools/render.mjs and tests)
  if (typeof location !== "undefined" && location.search.includes("headless")) return <div id="headless" />;
  return (
    <div className="min-h-screen bg-[#0d0b20] text-white" style={{ fontFamily: "'Segoe UI', system-ui, -apple-system, Helvetica, Arial, sans-serif" }}>
      <div className="pointer-events-none fixed inset-0 -z-0 bg-[radial-gradient(ellipse_at_top,rgba(255,170,70,0.12),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(110,90,255,0.14),transparent_55%)]" />
      <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-1 text-xs font-bold uppercase tracking-[0.3em] text-amber-300/80">AI-native · data-driven · 3D</div>
            <h1 className="bg-gradient-to-b from-amber-100 to-amber-400 bg-clip-text text-3xl font-extrabold text-transparent sm:text-4xl">Cinematic Animation Engine</h1>
            <p className="mt-2 max-w-2xl text-sm text-white/60">Describe a story as compact JSON — presets, parameters, or raw keyframes — and the engine validates, animates, films and exports it. No Three.js code required.</p>
          </div>
          <nav className="flex rounded-full bg-white/5 p-1 ring-1 ring-white/10">
            {([["studio", "🎞 Studio"], ["movie", "🎬 Original Film"], ["lab", "🧱 Character Lab"]] as const).map(([id, label]) => (
              <button key={id} onClick={() => setTab(id)} className={`rounded-full px-5 py-2 text-sm font-semibold transition ${tab === id ? "bg-amber-300 text-[#2a1408]" : "text-white/60 hover:text-white"}`}>{label}</button>
            ))}
          </nav>
        </header>
        <div className={tab === "studio" ? "" : "hidden"}><StudioPanel /></div>
        {tab === "movie" && <MoviePlayer />}
        {tab === "lab" && <CharacterLab />}
      </div>
    </div>
  );
}
