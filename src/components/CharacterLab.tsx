import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { Anim, CAST, Character, Expr, animate, makeCharacter } from "../engine/character";

const ANIMS: { id: Anim; label: string }[] = [
  { id: "idle", label: "Idle" },
  { id: "walk", label: "Walk" },
  { id: "run", label: "Run" },
  { id: "cheer", label: "Cheer" },
  { id: "wave", label: "Wave" },
  { id: "cough", label: "Cough" },
  { id: "sit", label: "Sit" },
  { id: "hold", label: "Hold" },
  { id: "hunch", label: "Hunch" },
];
const EXPRS: Expr[] = ["smile", "happy", "neutral", "sad", "worried", "shock", "sleep", "determined", "cough", "cry"];

export default function CharacterLab() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [key, setKey] = useState("wren");
  const [anim, setAnim] = useState<Anim>("idle");
  const [expr, setExpr] = useState<Expr>("smile");
  const [spin, setSpin] = useState(true);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const stateRef = useRef({ key, anim, expr, spin });
  const charRef = useRef<Character | null>(null);
  stateRef.current = { key, anim, expr, spin };

  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff4e0, 0x6a5a8a, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 2.6);
    sun.position.set(4, 8, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -4;
    sun.shadow.camera.right = 4;
    sun.shadow.camera.top = 4;
    sun.shadow.camera.bottom = -4;
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x8fb4ff, 1.2);
    rim.position.set(-5, 3, -5);
    scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 64),
      new THREE.MeshStandardMaterial({ color: 0x2a2450, roughness: 0.6, metalness: 0.2 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 2.75, 64),
      new THREE.MeshBasicMaterial({ color: 0xffc94a, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(ring);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);

    // thumbnails of the whole cast
    const keys = Object.keys(CAST);
    const th: Record<string, string> = {};
    renderer.setSize(220, 280, false);
    camera.aspect = 220 / 280;
    camera.updateProjectionMatrix();
    camera.position.set(0, 1.5, 7.6);
    camera.lookAt(0, 1.3, 0);
    floor.visible = false;
    ring.visible = false;
    keys.forEach((k) => {
      const c = makeCharacter(CAST[k]);
      if (CAST[k].hair === "braids") c.setBraids(CAST[k].braids ?? 3);
      animate(c, "idle", 0.4);
      c.root.rotation.y = -0.45;
      scene.add(c.root);
      renderer.render(scene, camera);
      th[k] = renderer.domElement.toDataURL("image/png");
      scene.remove(c.root);
    });
    setThumbs(th);
    floor.visible = true;
    ring.visible = true;

    let cur: Character | null = null;
    let curKey = "";
    let raf = 0;
    const start = performance.now();
    let spinY = -0.5;
    let last = start;

    const resize = () => {
      const w = host.clientWidth,
        h = host.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      const st = stateRef.current;
      if (curKey !== st.key) {
        if (cur) scene.remove(cur.root);
        cur = makeCharacter(CAST[st.key]);
        cur.root.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : null));
        scene.add(cur.root);
        charRef.current = cur;
        curKey = st.key;
      }
      const t = (now - start) / 1000;
      if (cur) {
        animate(cur, st.anim, t);
        cur.setExpr(st.expr);
        const sitting = st.anim === "sit";
        cur.root.position.y = sitting ? -0.7 * cur.S * 2 : 0;
        if (st.spin) spinY += dt * 0.6;
        cur.root.rotation.y = spinY;
        const h = 5.4 * cur.S;
        camera.position.set(0, h * 0.62 + 0.4, h * 2.4 + 2.2);
        camera.lookAt(0, h * 0.5, 0);
      }
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  const exportGLB = () => {
    const c = charRef.current;
    if (!c) return;
    animate(c, "idle", 0);
    c.setExpr(expr);
    const saveRot = c.root.rotation.y;
    c.root.rotation.y = 0;
    c.root.position.y = 0;
    c.root.updateMatrixWorld(true);
    new GLTFExporter().parse(
      c.root,
      (res) => {
        const blob = new Blob([res as ArrayBuffer], { type: "model/gltf-binary" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `${CAST[key].name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.glb`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 8000);
        c.root.rotation.y = saveRot;
      },
      (err) => console.error(err),
      { binary: true }
    );
  };

  const spec = CAST[key];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-[#2a2260] to-[#120f2a] ring-1 ring-white/10">
          <div ref={hostRef} className="aspect-[4/5] w-full sm:aspect-square" />
          <div className="pointer-events-none absolute left-4 top-4">
            <div className="text-2xl font-extrabold text-amber-200">{spec.name}</div>
            <div className="text-sm text-white/60">{spec.role}</div>
          </div>
        </div>

        <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-white/40">Animation</div>
          <div className="flex flex-wrap gap-2">
            {ANIMS.map((a) => (
              <Chip key={a.id} on={anim === a.id} onClick={() => setAnim(a.id)}>
                {a.label}
              </Chip>
            ))}
          </div>
          <div className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-white/40">Face decal</div>
          <div className="flex flex-wrap gap-2">
            {EXPRS.map((e) => (
              <Chip key={e} on={expr === e} onClick={() => setExpr(e)}>
                {e}
              </Chip>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Chip on={spin} onClick={() => setSpin((s) => !s)}>
              ⟳ Turntable
            </Chip>
            <div className="flex-1" />
            <button
              onClick={exportGLB}
              className="rounded-full bg-gradient-to-r from-pink-400 to-amber-300 px-5 py-2 text-sm font-bold text-[#2a1408] shadow-lg transition hover:brightness-110"
            >
              ⬇ Download model (.glb)
            </button>
          </div>
        </div>
      </div>

      <div>
        <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/40">The cast ({Object.keys(CAST).length} Roblox-style characters)</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Object.entries(CAST).map(([k, s]) => (
            <button
              key={k}
              onClick={() => setKey(k)}
              className={`group overflow-hidden rounded-xl p-2 text-left ring-1 transition ${
                key === k ? "bg-amber-300/15 ring-amber-300/60" : "bg-white/5 ring-white/10 hover:bg-white/10"
              }`}
            >
              <div className="aspect-[220/280] w-full overflow-hidden rounded-lg bg-gradient-to-b from-[#2f2766] to-[#17133a]">
                {thumbs[k] && <img src={thumbs[k]} alt={s.name} className="h-full w-full object-contain transition group-hover:scale-105" />}
              </div>
              <div className="mt-2 text-sm font-bold text-white">{s.name}</div>
              <div className="text-[11px] leading-tight text-white/50">{s.role}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize ring-1 transition ${
        on ? "bg-amber-300 text-[#2a1408] ring-amber-300" : "bg-white/5 text-white/70 ring-white/10 hover:bg-white/10"
      }`}
    >
      {children}
    </button>
  );
}
