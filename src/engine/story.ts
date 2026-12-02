import * as THREE from "three";
import { Anim, CAST, Character, Spec, animate, makeCharacter } from "./character";
import {
  World,
  buildWorld,
  glowMats,
  glowTex,
  heartTex,
  lampGlowMats,
  rng,
  smokeTex,
  starTex,
  textTex,
} from "./world";
import { COUGHS, DURATION, T } from "./timeline";

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const sm = (x: number) => x * x * (3 - 2 * x);
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const ease = (t: number, a: number, b: number) => sm(seg(t, a, b));
const back = (u: number) => {
  const c1 = 1.70158,
    c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
};
const angLerp = (a: number, b: number, u: number) => {
  const d = ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return a + d * u;
};

/* ------------------------------------------------------------------ environments */
interface Env {
  top: THREE.Color;
  bottom: THREE.Color;
  fog: number;
  amb: THREE.Color;
  ambI: number;
  sun: THREE.Color;
  sunI: number;
  sunDir: THREE.Vector3;
  stars: number;
  glow: number;
  moon: number;
}
const mkEnv = (
  top: number,
  bottom: number,
  fog: number,
  amb: number,
  ambI: number,
  sun: number,
  sunI: number,
  dir: number[],
  stars: number,
  glow: number,
  moon: number
): Env => ({
  top: new THREE.Color(top),
  bottom: new THREE.Color(bottom),
  fog,
  amb: new THREE.Color(amb),
  ambI,
  sun: new THREE.Color(sun),
  sunI,
  sunDir: V(dir[0], dir[1], dir[2]).normalize(),
  stars,
  glow,
  moon,
});
const ENVS = {
  dusk: mkEnv(0x4d5fa8, 0xffb98a, 0.0038, 0xffd6c0, 0.95, 0xffb27a, 2.6, [0.7, 0.42, 0.6], 0.1, 0.55, 0),
  day: mkEnv(0x6fb6f2, 0xffe6c0, 0.003, 0xfff0e0, 1.15, 0xffe4b8, 3.0, [0.5, 0.8, 0.6], 0, 0.1, 0),
  night: mkEnv(0x070a22, 0x24356e, 0.0042, 0x7f95e8, 0.95, 0xa9bdff, 1.5, [-0.4, 0.8, 0.5], 1, 1, 1),
  dusk2: mkEnv(0x2b2f78, 0xe08a98, 0.0042, 0xc6a4dc, 0.9, 0xff9c80, 1.9, [0.6, 0.38, 0.7], 0.45, 0.85, 0.3),
  indoor: mkEnv(0x151a3a, 0x2a2f55, 0.002, 0xffd8b0, 1.15, 0x9fb4ff, 0.7, [0.3, 0.8, 0.6], 0, 1, 0),
  gold: mkEnv(0xffd36b, 0xfff1b0, 0.0034, 0xffefc0, 1.35, 0xffd36e, 3.2, [0.4, 0.7, 0.6], 0, 1, 0),
  dawn: mkEnv(0x78a8ea, 0xffc9a4, 0.0032, 0xffe4d4, 1.1, 0xffd29c, 3.0, [0.6, 0.5, 0.5], 0, 0.45, 0),
};
type EnvName = keyof typeof ENVS;

const goldMix = (t: number) => {
  if (t < T.wishWell) return 0;
  if (t < 44.3) return ease(t, T.wishWell, 44.3);
  if (t < 48.5) return 1;
  if (t < 52) return lerp(1, 0.4, ease(t, 48.5, 52));
  if (t < 56) return lerp(0.4, 0, ease(t, 52, 56));
  return 0;
};

/* ------------------------------------------------------------------ effects pool */
class Fx {
  pool: THREE.Sprite[] = [];
  idx = 0;
  constructor(scene: THREE.Scene, n = 120) {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false }));
      s.visible = false;
      s.renderOrder = 5;
      scene.add(s);
      this.pool.push(s);
    }
  }
  begin() {
    this.idx = 0;
    this.pool.forEach((s) => (s.visible = false));
  }
  add(
    tex: THREE.Texture,
    x: number,
    y: number,
    z: number,
    size: number,
    opacity: number,
    color = 0xffffff,
    additive = true,
    rot = 0
  ) {
    if (this.idx >= this.pool.length || opacity <= 0.003) return;
    const s = this.pool[this.idx++];
    const m = s.material;
    s.visible = true;
    m.map = tex;
    m.color.set(color);
    m.opacity = Math.min(1, opacity);
    m.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    m.rotation = rot;
    s.scale.set(size, size, 1);
    s.position.set(x, y, z);
  }
}

/* ------------------------------------------------------------------ extras */
const EXTRAS: Spec[] = [
  { name: "e1", role: "", skin: 0xf0be85, shirt: 0x5b8def, pants: 0x394261, hair: "tidy", hairColor: 0x2b2118, scale: 0.98 },
  { name: "e2", role: "", skin: 0xc98f68, shirt: 0xe9a23b, pants: 0x4b3a5a, hair: "long", hairColor: 0x1d1612, scale: 0.92 },
  { name: "e3", role: "", skin: 0xf3cfa8, shirt: 0x6bbf7a, pants: 0x2f4a3a, hair: "messy", hairColor: 0x8a4a22, scale: 0.78 },
  { name: "e4", role: "", skin: 0xd9a37a, shirt: 0xb05fd1, pants: 0x333b55, hair: "bun", hairColor: 0x3a2a22, dress: true, scale: 0.95 },
  { name: "e5", role: "", skin: 0xe8b894, shirt: 0xd9544f, pants: 0x3a3a46, hair: "tidy", hairColor: 0x5a5a5a, scale: 1.0 },
];

/* ------------------------------------------------------------------ Story */
interface Shot {
  t0: number;
  t1: number;
  env: EnvName;
  run: (t: number, u: number) => void;
}

export class Story {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 1600);
  world: World;
  fx: Fx;
  shots: Shot[] = [];

  private amb = new THREE.AmbientLight(0xffffff, 1);
  private sun = new THREE.DirectionalLight(0xffffff, 2);
  private pl1 = new THREE.PointLight(0xffc27a, 0, 0, 2);
  private pl2 = new THREE.PointLight(0xffd86a, 0, 0, 2);
  private camPos = V();
  private camLook = V();
  private camFov = 42;
  private env: Env = mkEnv(0, 0, 0.004, 0xffffff, 1, 0xffffff, 1, [0, 1, 0], 0, 0, 0);
  private chars: Character[] = [];
  private texts: Record<string, THREE.Sprite> = {};

  private wren: Character;
  private pip: Character;
  private pipPJ: Character;
  private baker: Character;
  private wife: Character;
  private mayor: Character;
  private daughter: Character;
  private mom: Character;
  private kid1: Character;
  private kids: Character[];
  private ex: Character[];

  private pf = V();
  private pfRy = 0;
  private runFrom = V(0, 0, 5.0);
  private runHeading = 0;
  private walkFrom = V(5, 0, 9);
  private walkTo = V(0, 0, 5.0);
  private walkHeading = 0;

  private moteData: Float32Array;
  private snowData: Float32Array;

  constructor() {
    const scene = this.scene;
    this.world = buildWorld(scene);
    const W = this.world;
    this.fx = new Fx(scene);

    scene.fog = new THREE.FogExp2(0xffffff, 0.004);
    scene.add(this.amb, this.sun, this.sun.target, this.pl1, this.pl2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -26;
    sc.right = 26;
    sc.top = 26;
    sc.bottom = -26;
    sc.near = 1;
    sc.far = 180;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;

    // cast
    const mk = (k: string | Spec) => {
      const c = makeCharacter(typeof k === "string" ? CAST[k] : k);
      c.root.visible = false;
      scene.add(c.root);
      this.chars.push(c);
      return c;
    };
    this.wren = mk("wren");
    this.pip = mk("pip");
    this.pipPJ = mk("pipPJ");
    this.baker = mk("baker");
    this.wife = mk("wife");
    this.mayor = mk("mayor");
    this.daughter = mk("daughter");
    this.mom = mk("mom");
    this.kid1 = mk("kid1");
    this.kids = [mk("kid2"), mk("kid3"), mk("kid4")];
    this.ex = EXTRAS.map((e) => mk(e));
    this.pip.setBraids(2);

    // text sprites
    const mkText = (key: string, text: string, color: string, stroke: string) => {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: textTex(text, color, stroke), transparent: true, depthWrite: false, fog: false })
      );
      s.scale.set(4.8, 1.2, 1);
      s.renderOrder = 8;
      s.visible = false;
      scene.add(s);
      this.texts[key] = s;
    };
    mkText("minus", "−1 YEAR", "#ffd2d2", "#7a1020");
    mkText("eleven", "ELEVEN", "#ffe9a0", "#5a3a08");

    scene.updateMatrixWorld(true);
    // fonts may arrive late: rebuild text textures once loaded
    if (document.fonts) {
      void document.fonts.load("800 80px Fredoka").then(() => {
        mkText("minus", "−1 YEAR", "#ffd2d2", "#7a1020");
        mkText("eleven", "ELEVEN", "#ffe9a0", "#5a3a08");
      });
    }

    // choreography anchors
    this.pf = W.pipHouse.localToWorld(V(-1.6, 0, 6.4));
    this.pfRy = W.pipHouse.rotation.y + Math.PI;
    this.runHeading = Math.atan2(this.pf.x - this.runFrom.x, this.pf.z - this.runFrom.z);
    this.walkHeading = Math.atan2(this.walkTo.x - this.walkFrom.x, this.walkTo.z - this.walkFrom.z);

    // particle seeds
    const r = rng(77);
    this.moteData = new Float32Array(700 * 4);
    for (let i = 0; i < this.moteData.length; i++) this.moteData[i] = r();
    this.snowData = new Float32Array(900 * 4);
    for (let i = 0; i < this.snowData.length; i++) this.snowData[i] = r();

    this.buildShots();
    this.update(2);
  }

  /* ---------------------------------------------------------------- helpers */
  private wl(g: THREE.Object3D, x: number, y: number, z: number) {
    return g.localToWorld(V(x, y, z));
  }

  private cam(p: V3 | number[], l: V3 | number[], fov = 42) {
    if (Array.isArray(p)) this.camPos.set(p[0], p[1], p[2]);
    else this.camPos.copy(p);
    if (Array.isArray(l)) this.camLook.set(l[0], l[1], l[2]);
    else this.camLook.copy(l);
    this.camFov = fov;
  }

  private P(c: Character, x: number, y: number, z: number, ry: number, anim: Anim, t: number, o?: { lift?: number; phase?: number }) {
    if (c.root.parent !== this.scene) this.scene.add(c.root);
    c.root.visible = true;
    c.root.position.set(x, y, z);
    c.root.rotation.set(0, ry, 0);
    animate(c, anim, t, o);
  }

  private PL(c: Character, g: THREE.Object3D, x: number, y: number, z: number, ry: number, anim: Anim, t: number, o?: { lift?: number; phase?: number }) {
    if (c.root.parent !== g) g.add(c.root);
    c.root.visible = true;
    c.root.position.set(x, y, z);
    c.root.rotation.set(0, ry, 0);
    animate(c, anim, t, o);
  }

  private placeProp(o: THREE.Object3D, g: THREE.Object3D, x: number, y: number, z: number, ry: number, s: number) {
    const p = this.wl(g, x, y, z);
    o.position.copy(p);
    o.rotation.y = g.rotation.y + ry;
    o.scale.setScalar(s);
    o.visible = s > 0.001;
  }

  private legs(c: Character, t: number, amp = 0.7, speed = 7) {
    c.legL.rotation.x = Math.sin(t * speed) * amp;
    c.legR.rotation.x = -Math.sin(t * speed) * amp;
  }

  private burst(t: number, t0: number, x: number, y: number, z: number, n = 8, radius = 2, color = 0xffe08a, size = 0.7) {
    const dt = t - t0;
    if (dt < 0 || dt > 1.4) return;
    const k = dt / 1.4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + i * 0.7;
      const rr = radius * (1 - Math.pow(1 - k, 2.2)) * (0.6 + 0.4 * ((i * 37) % 10) / 10);
      this.fx.add(starTex, x + Math.cos(a) * rr, y + Math.sin(a * 1.3) * rr * 0.6 + k * 0.6, z + Math.sin(a) * rr * 0.5, size * (1 - k * 0.5), (1 - k) * 1.1, color, true, a);
    }
    this.fx.add(glowTex, x, y, z, radius * 1.6 * (0.6 + k), (1 - k) * 0.7, color);
  }

  private hearts(t: number, t0: number, n: number, c: V3, spread: number) {
    for (let i = 0; i < n; i++) {
      const b = t0 + i * 0.26;
      const life = 3.2;
      const dt = t - b;
      if (dt < 0 || dt > life) continue;
      const ox = Math.sin(i * 12.9898) * spread;
      const oz = Math.cos(i * 7.233) * spread * 0.4;
      const op = sm(seg(dt, 0, 0.4)) * (1 - sm(seg(dt, life - 1.1, life)));
      this.fx.add(heartTex, c.x + ox + Math.sin(dt * 2 + i) * 0.3, c.y + dt * 0.85, c.z + oz, 0.85 + (i % 3) * 0.25, op, 0xffffff, false);
    }
  }

  private coughBurst(t: number) {
    let b = 0;
    for (const c of COUGHS) b += Math.exp(-Math.pow((t - c) / 0.2, 2));
    return Math.min(1, b);
  }

  private walkPos(t: number) {
    const s = ease(t, 39.7, 42.0);
    return V(lerp(this.walkFrom.x, this.walkTo.x, s), 0, lerp(this.walkFrom.z, this.walkTo.z, s));
  }
  private runPos(t: number) {
    const s = seg(t, 46.6, 48.25);
    return V(lerp(this.runFrom.x, this.pf.x, s), 0, lerp(this.runFrom.z, this.pf.z, s));
  }

  private extras(t: number, n: number, rad = 8) {
    for (let i = 0; i < n; i++) {
      const dir = i % 2 ? 1 : -1;
      const w = 0.15 * dir;
      const r = rad + i * 1.3;
      const th = i * 1.4 + 0.5 + t * w;
      const x = Math.cos(th) * r;
      const z = Math.sin(th) * r;
      const vx = -Math.sin(th) * r * w;
      const vz = Math.cos(th) * r * w;
      this.P(this.ex[i], x, 0, z, Math.atan2(vx, vz), "walk", t, { phase: i * 1.7 });
      this.ex[i].setExpr("smile");
    }
  }

  /* ---------------------------------------------------------------- shots */
  private buildShots() {
    const W = this.world;
    const { wren, pip, pipPJ, baker, wife, mayor, daughter, mom, kid1, kids } = this;
    const fx = this.fx;
    const add = (t0: number, t1: number, env: EnvName, run: (t: number, u: number) => void) =>
      this.shots.push({ t0, t1, env, run });
    const jar = W.jarHeld;

    // holds the glowing jar in the hero's hands
    const holdJar = (t: number, visible = true, glow = 0.55) => {
      if (!visible) return;
      wren.root.updateMatrixWorld(true);
      const p = wren.upper.localToWorld(V(0, 0.35 + (wren.armL.rotation.x < -1.5 ? 0.6 : 0), 1.9));
      jar.group.visible = true;
      jar.group.position.copy(p);
      jar.group.rotation.set(0, wren.root.rotation.y, 0);
      jar.group.scale.setScalar(wren.S * 0.75);
      jar.candles.forEach((c) => (c.visible = true));
      (jar.glow.material as THREE.SpriteMaterial).opacity = glow + Math.sin(t * 5) * 0.06;
      jar.glow.scale.set(5, 5, 1);
      this.pl2.position.copy(p).add(V(0, 0.5, 0.4));
      this.pl2.color.set(0xffd27a);
      this.pl2.intensity = 5;
    };

    /* 1 — establishing */
    add(0, 4.5, "dusk", (t, u) => {
      const e = sm(u);
      this.cam([lerp(-15, -9.5, e), lerp(19, 5.4, e), lerp(35, 19.5, e)], [0, lerp(2, 3, e), 0]);
      this.extras(t, 5, 6);
      this.P(wren, -7, 0, 11, 0.55, "idle", t);
      wren.setExpr("neutral");
    });

    /* 2 — the price of a wish */
    add(4.5, 8.5, "dusk", (t, u) => {
      this.cam([lerp(-3.8, -2.6, sm(u)), lerp(2.9, 2.6, sm(u)), lerp(15, 12.8, sm(u))], [-1.3, 2.1, 6.2]);
      this.extras(t, 3, 9);
      const kidAnim: Anim = t > 5.3 && t < 6.5 ? "cheer" : "idle";
      this.P(kid1, -2.3, 0, 6.2, 0.2, kidAnim, t);
      kid1.setExpr(t < 7.3 ? "happy" : "worried");
      this.P(mom, -0.2, 0, 6.5, -0.25, "idle", t);
      mom.setExpr(t > 7.8 ? "smile" : "happy");
      const gray = ease(t, T.mumPay + 0.2, T.mumPay + 1.4);
      mom.setHairColor(new THREE.Color(0x2a2a2a).lerp(new THREE.Color(0xd6dae0), gray));
      // wish ring from the kid
      const ring = W.rings[2];
      const d = t - T.wishKid;
      if (d > 0 && d < 1.2) {
        ring.visible = true;
        ring.position.set(-2.3, 0.25, 6.2);
        ring.scale.setScalar(0.5 + d * 6);
        (ring.material as THREE.MeshBasicMaterial).opacity = (1 - d / 1.2) * 0.9;
      }
      this.burst(t, T.wishKid, -2.3, 2.9, 6.2, 8, 1.6);
      // stars fly from kid to mum
      const f = seg(t, 5.9, T.mumPay);
      if (f > 0 && f < 1) {
        for (let i = 0; i < 6; i++) {
          const ff = clamp(f - i * 0.05);
          const x = lerp(-2.3, -0.2, ff);
          const y = lerp(2.5, 2.7, ff) + Math.sin(ff * Math.PI) * 1.4;
          fx.add(starTex, x, y, 6.3, 0.9 - i * 0.1, 1 - i * 0.12, 0xffe08a, true, ff * 6);
        }
      }
      const g = t - T.mumPay;
      if (g > 0 && g < 1.4) {
        fx.add(glowTex, -0.2, 2.6, 6.5, 5 * (0.5 + g), (1 - g / 1.4) * 0.9, 0xffc0a0);
        fx.add(heartTex, -0.2, 3.6 + g * 0.3, 6.6, 0.7, (1 - g / 1.4), 0xffffff, false);
      }
      const ts = this.texts.minus;
      const o = sm(seg(t, T.mumPay, T.mumPay + 0.3)) * (1 - sm(seg(t, 8.0, 8.5)));
      if (o > 0.01) {
        ts.visible = true;
        ts.position.set(-0.2, 4.6 + (t - T.mumPay) * 0.55, 6.6);
        ts.material.opacity = o;
      }
    });

    /* 3 — golden oven */
    add(8.5, 12, "day", (t, u) => {
      const b = W.bakery;
      this.cam(this.wl(b, lerp(0.8, 0.6, u), lerp(2.9, 2.6, u), lerp(16, 14.6, sm(u))), this.wl(b, 0.8, 2.1, 7.6), 47);
      const bakerAnim: Anim = t > 8.9 && t < 10.3 ? "cheer" : "idle";
      this.PL(baker, b, -0.4, 0, 7.8, 0, bakerAnim, t);
      baker.setExpr(t < 10.5 ? "happy" : "shock");
      this.PL(wife, b, -3.2, 0, 8.0, 0.1, "idle", t);
      const white = ease(t, T.wifeWhite, T.wifeWhite + 0.9);
      wife.setHairColor(new THREE.Color(0x6b3f23).lerp(new THREE.Color(0xf6f6fa), white));
      wife.setExpr(t < T.wifeWhite ? "happy" : t < 11.2 ? "shock" : "worried");
      const s = t < T.oven ? 0 : back(seg(t, T.oven, T.oven + 0.5));
      this.placeProp(W.oven, b, 3.4, 0, 7.4, 0, s * 0.95);
      const oc = this.wl(b, 3.4, 2.4, 8);
      if (t > T.oven) {
        this.pl1.position.copy(oc).add(V(0, 1, 2));
        this.pl1.color.set(0xffc060);
        this.pl1.intensity = 40;
      }
      this.burst(t, T.oven, oc.x, oc.y + 0.5, oc.z, 10, 3);
      const hp = this.wl(b, -3.2, 3.6, 8.0);
      this.burst(t, T.wifeWhite, hp.x, hp.y, hp.z, 6, 1.1, 0xffffff, 0.5);
    });

    /* 4 — the pony */
    add(12, 15.5, "day", (t, u) => {
      const m = W.mayor;
      const pan = ease(t, 12.6, 14.4);
      this.cam(
        this.wl(m, lerp(-3.6, 1.6, pan), lerp(3.0, 2.8, pan), 17.5 - u * 1.2),
        this.wl(m, lerp(-3.4, 1.8, pan), 1.9, 8.2),
        54
      );
      const dAnim: Anim = t > 12.6 && t < 13.7 ? "cheer" : "idle";
      this.PL(daughter, m, -2.6, 0, 9.0, 0.15, dAnim, t);
      daughter.setExpr("happy");
      const ps = t < T.pony ? 0 : back(seg(t, T.pony, T.pony + 0.5));
      this.placeProp(W.pony, m, -4.9, 0, 10.2, 0.6, ps * 0.95);
      const pd = W.pony.userData as { legs: THREE.Group[]; head: THREE.Group; tail: THREE.Group };
      pd.head.rotation.x = -0.5 + Math.sin(t * 2.4) * 0.12;
      pd.tail.rotation.z = Math.sin(t * 3) * 0.25;
      pd.legs.forEach((l, i) => (l.rotation.x = i === 1 ? Math.max(0, Math.sin(t * 3)) * 0.4 : 0));
      const pc = this.wl(m, -4.9, 1.8, 10.2);
      this.burst(t, T.pony, pc.x, pc.y, pc.z, 10, 2.6, 0xffb0e0);
      // father
      const aged = ease(t, T.cane, T.cane + 0.8);
      mayor.setHairColor(new THREE.Color(0x3a3a3a).lerp(new THREE.Color(0xe6e6ea), aged));
      this.PL(mayor, m, 3.8, 0, 7.6, -0.15, t < T.cane ? "idle" : "hunch", t);
      mayor.cane.visible = t > T.cane + 0.2;
      mayor.setExpr(t < T.cane ? "smile" : "worried");
      const mc = this.wl(m, 3.8, 3.6, 7.6);
      this.burst(t, T.cane, mc.x, mc.y, mc.z, 6, 1.2, 0xffffff, 0.5);
    });

    /* 5 — small wishes */
    add(15.5, 18.5, "day", (t, u) => {
      this.cam([0, lerp(3.0, 2.8, u), lerp(19.5, 17, sm(u))], [0, 2.9, 8]);
      const xs = [-3.4, 0, 3.4];
      const ts = [T.pencil, T.kite, T.sandwich];
      kids.forEach((k, i) => {
        this.P(k, xs[i], 0, 8.2, 0.0, "cheer", t, { phase: i * 1.3 });
        k.setExpr("happy");
      });
      const items = [W.pencil, W.kite, W.sandwich];
      items.forEach((it, i) => {
        const s = t < ts[i] ? 0 : back(seg(t, ts[i], ts[i] + 0.45));
        const bob = Math.sin(t * 2.4 + i) * 0.18;
        it.position.set(xs[i], 4.7 + bob, 8.2);
        it.scale.setScalar(s * 0.85);
        it.visible = s > 0.01;
        it.rotation.set(0, i === 2 ? t * 1.6 : Math.sin(t * 1.2) * 0.3, i === 1 ? Math.sin(t * 1.5) * 0.15 : 0);
        this.burst(t, ts[i], xs[i], 4.7, 8.2, 8, 1.8);
        if (s > 0.2) fx.add(glowTex, xs[i], 4.7 + bob, 8, 2.6, 0.3 * s, 0xfff0b0);
      });
      const kt = W.kite.userData as { tail: THREE.Mesh[] };
      kt.tail.forEach((b, i) => {
        b.position.set(Math.sin(t * 3 + i * 0.7) * 0.25 * (i + 1) * 0.35, -1.25 - i * 0.3, 0);
        b.rotation.z = Math.sin(t * 3 + i) * 0.4;
      });
    });

    /* 6 — the basket */
    add(18.5, 22, "night", (t, u) => {
      const c = W.church;
      this.cam(this.wl(c, lerp(4.4, 2.2, sm(u)), lerp(4.2, 3.4, sm(u)), lerp(16.5, 13.4, sm(u))), this.wl(c, 0, 1.4, 8.7));
      const lp = this.wl(c, 1.7, 1.6, 8.9);
      this.pl1.position.copy(lp);
      this.pl1.color.set(0xffc27a);
      this.pl1.intensity = 24;
      W.basket.scale.y = 1 + Math.sin(t * 1.8) * 0.01;
      W.snow.visible = true;
      const a = this.snowData;
      const pos = W.snow.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < 900; i++) {
        const k = i * 4;
        const sp = 0.6 + a[k + 3] * 0.9;
        const y = (((a[k + 1] * 12 - t * sp) % 12) + 12) % 12;
        pos.setXYZ(i, (a[k] - 0.5) * 22 + Math.sin(t * 0.8 + i) * 0.4, y, -12 + (a[k + 2] - 0.5) * 16);
      }
      pos.needsUpdate = true;
    });

    /* 7 — eleven candles */
    add(22, 26, "indoor", (t, u) => {
      const r = W.bedroom;
      this.cam(this.wl(r, lerp(-0.6, 0.9, sm(u)), lerp(3.5, 3.0, sm(u)), lerp(11.5, 9.2, sm(u))), this.wl(r, 1.4, 2.1, 0.2));
      const turn = ease(t, 24.9, 25.4);
      const ry = lerp(0.0, 0.95, turn);
      this.PL(wren, r, 0.2, 0, 1.4, ry, "hold", t);
      wren.head.rotation.x += t > 23.6 && t < 24.4 ? 0.25 : 0;
      wren.setExpr(t < 23.5 ? "sad" : t < 24.35 ? "sleep" : t < 24.9 ? "cough" : "neutral");
      wren.root.updateMatrixWorld(true);
      const cp = wren.upper.localToWorld(V(0, 1.05, 1.9));
      const cc = W.cupcake;
      cc.group.visible = true;
      cc.group.position.copy(cp);
      cc.group.scale.setScalar(wren.S * 1.5);
      cc.group.rotation.y = wren.root.rotation.y;
      cc.flame.visible = t < T.blow;
      cc.flame.scale.set(1, 1 + Math.sin(t * 25) * 0.15, 1);
      cc.candle.visible = t < 25.0;
      this.pl1.position.copy(this.wl(r, 5.2, 3.4, -1.4));
      this.pl1.color.set(0xffb868);
      this.pl1.intensity = 60;
      if (t < T.blow) {
        this.pl2.position.copy(cp).add(V(0, 0.8, 0.3));
        this.pl2.color.set(0xffb040);
        this.pl2.intensity = 3;
      }
      // smoke
      const bd = t - T.blow;
      if (bd > 0 && bd < 1.4) {
        for (let i = 0; i < 4; i++) {
          const k = clamp(bd - i * 0.12) / 1.4;
          fx.add(smokeTex, cp.x + Math.sin(i * 2 + bd * 3) * 0.15, cp.y + 0.9 + k * 1.4, cp.z + 0.1 + k * 0.5, 0.3 + k * 1.1, (1 - k) * 0.5, 0xdddddd, false);
        }
      }
      // jar gets its eleventh candle
      const j = W.jarBed;
      j.candles.forEach((c, i) => {
        if (i < 10) c.visible = true;
        else {
          c.visible = t > 25.0;
          const k = ease(t, 25.0, T.candle11);
          c.position.y = lerp(1.6, 0.08, k);
        }
      });
      const gl = ease(t, T.candle11, T.candle11 + 0.6);
      (j.glow.material as THREE.SpriteMaterial).opacity = gl * 0.6;
      const jp = this.wl(r, 4.0, 3.9, -2.0);
      this.burst(t, T.candle11, jp.x, jp.y - 0.8, jp.z, 8, 1.4);
      const te = this.texts.eleven;
      const o = sm(seg(t, 25.4, 25.7)) * (1 - sm(seg(t, 25.95, 26)));
      if (o > 0.01) {
        te.visible = true;
        te.position.set(jp.x, jp.y + 0.7 + (t - 25.4) * 0.3, jp.z + 0.5);
        te.material.opacity = o;
        te.scale.set(4, 1, 1);
      }
    });

    /* bench scenes */
    const benchScene = (t: number) => {
      const b = W.bench;
      const bu = this.coughBurst(t);
      const seatY = 1.1;
      this.PL(pip, b, -1.1, seatY - 1.5 * pip.S, 0.05, 0, "sit", t);
      pip.setBraids(2);
      pip.upper.rotation.x += 0.35 * bu;
      pip.head.rotation.x += 0.3 * bu;
      pip.upper.position.y -= 0.1 * bu;
      pip.setExpr(bu > 0.35 ? "cough" : "sad");
      this.PL(wren, b, 1.4, seatY - 1.5 * wren.S, 0.05, 0.0, "sit", t);
      wren.head.rotation.y = -0.55;
      wren.head.rotation.x = 0.1;
      wren.setExpr("worried");
      pip.root.updateMatrixWorld(true);
      const mp = pip.head.localToWorld(V(0, 0.4, 0.9));
      for (const c of COUGHS) {
        const dt = t - c;
        if (dt < -0.1 || dt > 1.4) continue;
        const red = c >= 33.5;
        for (let i = 0; i < 4; i++) {
          const k = clamp(dt - 0.1 - i * 0.07, 0, 1.2) / 1.2;
          if (dt - 0.1 - i * 0.07 < 0) continue;
          const sx = (i - 1.5) * 0.12;
          fx.add(
            smokeTex,
            mp.x + sx + k * 0.1 * (i % 2 ? 1 : -1),
            mp.y - 0.05 + k * 0.5,
            mp.z + 0.1 + k * 1.3,
            0.28 + k * 0.7,
            (1 - k) * (red ? 0.95 : 0.55),
            red ? 0xe0202e : 0xf0f0f0,
            false
          );
        }
      }
      const lamp = this.wl(b, 3.9, 6.0, -0.6);
      this.pl1.position.copy(lamp);
      this.pl1.color.set(0xffc27a);
      this.pl1.intensity = 30;
    };
    add(26, 33, "dusk2", (t, u) => {
      const b = W.bench;
      this.cam(this.wl(b, lerp(4.4, 2.8, sm(u)), lerp(2.4, 2.1, sm(u)), lerp(9.0, 7.0, sm(u))), this.wl(b, 0.0, 1.9, 0));
      benchScene(t);
    });
    add(33, 36, "dusk2", (t, u) => {
      const b = W.bench;
      this.cam(this.wl(b, lerp(0.7, -0.1, u), lerp(2.5, 2.3, u), lerp(5.4, 3.9, u)), this.wl(b, -0.9, 1.95, 0));
      benchScene(t);
    });

    /* 10a — the plan */
    add(36, 39.5, "night", (t, u) => {
      this.P(wren, 5, 0, 9, 0.15, "hold", t);
      wren.setExpr(t < 38 ? "sad" : "determined");
      holdJar(t);
      this.cam([lerp(4.6, 5.1, sm(u)), 2.4, lerp(14.8, 12.4, sm(u))], [5, 2.2, 9]);
      this.pl1.position.set(7.6, 6, 8.8);
      this.pl1.color.set(0xffc27a);
      this.pl1.intensity = 90;
    });

    /* 10b — walking to the well */
    add(39.5, 42.2, "night", (t) => {
      const p = this.walkPos(t);
      const moving = t > 39.7 && t < 42.0;
      const ry =
        t < 42.0
          ? angLerp(0.15, this.walkHeading, ease(t, 39.5, 39.9))
          : angLerp(this.walkHeading, Math.PI, ease(t, 42.0, 42.5));
      this.P(wren, p.x, 0, p.z, ry, "hold", t);
      if (moving) this.legs(wren, t);
      wren.setExpr("determined");
      holdJar(t);
      this.cam([p.x + 3.6, 1.7, p.z + 4.4], [p.x - Math.sin(ry) * -0.5, 1.7, p.z + 0.2]);
      this.pl1.position.set(p.x + 1.5, 4, p.z + 1.5);
      this.pl1.color.set(0xffc27a);
      this.pl1.intensity = 28;
    });

    /* 11 — the wish */
    add(42.2, 45, "night", (t, u) => {
      const lift = ease(t, 42.4, 43.1) * (1 - ease(t, 44.4, 44.9));
      this.P(wren, 0, 0, 5.0, Math.PI, "hold", t, { lift });
      wren.setExpr(t < 43.1 ? "determined" : "sleep");
      holdJar(t, t < 44.3, 0.6 + ease(t, 43, 43.5) * 0.9);
      const sh = t > T.wishWell ? 0.14 * Math.exp(-(t - T.wishWell) * 2.2) : 0;
      this.cam(
        [lerp(2.4, 1.3, sm(u)) + Math.sin(t * 61) * sh, lerp(2.9, 2.5, sm(u)) + Math.cos(t * 53) * sh, lerp(9.2, 7.8, sm(u))],
        [0, 2.4 + Math.sin(t * 47) * sh * 0.5, 0.8]
      );
      if (t > 44.2 && t < 45.4) {
        const p = wren.upper.localToWorld(V(0, 2, 2));
        this.burst(t, 44.2, p.x, p.y, p.z, 10, 1.8);
      }
    });

    /* 11b — Nothing happened */
    add(45, 46.5, "night", (t, u) => {
      this.P(wren, 0, 0, 5.0, Math.PI, "look", t);
      wren.setExpr(t < 45.6 ? "worried" : "shock");
      this.cam([lerp(1.3, 0.9, u), 2.0, lerp(3.0, 3.2, u)], [0, 2.0, 5.0], 40);
    });

    /* 12 — running */
    add(46.5, 48.3, "night", (t) => {
      const p = this.runPos(t);
      const running = t < 48.25;
      const ry = running
        ? angLerp(Math.PI, this.runHeading, ease(t, 46.5, 46.85))
        : angLerp(this.runHeading, this.pfRy, ease(t, 48.25, 48.55));
      this.P(wren, p.x, 0, p.z, ry, running ? "run" : "idle", t);
      wren.setExpr("worried");
      const perp = V(Math.cos(this.runHeading), 0, -Math.sin(this.runHeading));
      this.cam(V(p.x, 1.6, p.z).addScaledVector(perp, 5.2), V(p.x, 1.5, p.z + 0.9));
      this.pl1.position.copy(this.wl(W.pipHouse, 0.5, 3.6, 3.0));
      this.pl1.color.set(0xffc27a);
      this.pl1.intensity = 20;
    });

    /* 13 — through the window */
    const pipHouse = W.pipHouse;
    const pipInBed = (t: number) => {
      const g = ease(t, T.grow, T.grow + 1.0);
      pipPJ.setScale(lerp(0.72, 0.8, g));
      pipPJ.setBraids(Math.round(lerp(2, 5, g)));
      pipPJ.setCoverage(lerp(1, 0.66, g), lerp(1, 0.62, g));
      const S = pipPJ.S;
      const zf = -1.35 + 4.62 * S;
      this.PL(pipPJ, pipHouse, 0.5, 1.12 + 0.5 * S + 0.03, zf, 0, t < 51.4 ? "sleep" : "wave", t);
      pipPJ.root.rotation.set(-Math.PI / 2, 0, 0);
      const sit = ease(t, T.wake + 0.1, T.wake + 1.0);
      pipPJ.upper.rotation.x += sit * (Math.PI / 2 - 0.1);
      pipPJ.setExpr(t < T.wake ? "sleep" : "happy");
      // sparkles on growth
      const wp = this.wl(pipHouse, 0.5, 2.0, 0.0);
      this.burst(t, T.grow, wp.x, wp.y, wp.z, 12, 2.2, 0xffe08a, 0.45);
      this.pl1.position.copy(this.wl(pipHouse, 0.5, 3.6, 0.6));
      this.pl1.color.set(0xffc88a);
      this.pl1.intensity = 26;
    };
    const heroAtWindow = (t: number, anim: Anim = "idle") => {
      this.P(wren, this.pf.x, 0, this.pf.z, this.pfRy, anim, t);
    };
    add(48.3, 52, "night", (t, u) => {
      heroAtWindow(t);
      wren.setExpr(t < T.wake ? "shock" : "happy");
      pipInBed(t);
      this.cam(
        this.wl(pipHouse, lerp(1.9, 1.2, sm(u)), lerp(3.9, 3.4, sm(u)), lerp(11.2, 9.8, sm(u))),
        this.wl(pipHouse, 0.0, 2.0, 0.6),
        38
      );
    });

    /* 14 — realisation */
    add(52, 55.5, "night", (t, u) => {
      heroAtWindow(t);
      wren.setExpr(t < 53.6 ? "cry" : "happy");
      pipInBed(t);
      this.cam(this.wl(pipHouse, lerp(0.5, -0.4, u), 2.25, lerp(5.1, 4.6, u)), this.wl(pipHouse, -1.6, 2.15, 6.4), 40);
      const hc = this.wl(pipHouse, -1.6, 3.0, 5.8);
      this.hearts(t, 54.0, 8, hc, 1.0);
      this.pl2.position.copy(this.wl(pipHouse, -1.0, 2.6, 4.4));
      this.pl2.color.set(0xffc88a);
      this.pl2.intensity = 14;
    });

    /* 15 — pull back */
    add(55.5, DURATION + 1, "dawn", (t, u) => {
      heroAtWindow(t);
      wren.setExpr("happy");
      pipInBed(t);
      const e = ease(u, 0, 1);
      this.cam(
        this.wl(pipHouse, lerp(0.6, 4.0, e), lerp(2.7, 6.4, e), lerp(9.8, 21.0, e)),
        this.wl(pipHouse, lerp(-0.6, -0.4, e), lerp(2.2, 2.6, e), lerp(2.5, 3.5, e)),
        lerp(42, 46, e)
      );
      this.hearts(t, T.hearts, 20, this.wl(pipHouse, -0.5, 2.8, 4.9), 1.6);
    });
  }

  /* ---------------------------------------------------------------- frame */
  flash(t: number) {
    return 0.95 * Math.exp(-Math.pow((t - (T.wishWell + 0.12)) / 0.28, 2)) + 0.25 * Math.exp(-Math.pow((t - 49.0) / 0.3, 2));
  }

  private applyEnv(t: number, shotIdx: number) {
    const W = this.world;
    const shot = this.shots[shotIdx];
    const prev = this.shots[Math.max(0, shotIdx - 1)];
    const k = shotIdx === 0 ? 1 : ease(t, shot.t0, shot.t0 + 0.7);
    const a = ENVS[prev.env];
    const b = ENVS[shot.env];
    const e = this.env;
    const gm = goldMix(t) * 0.88;
    const G = ENVS.gold;
    const mix = (x: THREE.Color, y: THREE.Color, out: THREE.Color, gcol: THREE.Color) => {
      out.copy(x).lerp(y, k).lerp(gcol, gm);
    };
    const num = (x: number, y: number, gv: number) => lerp(lerp(x, y, k), gv, gm);
    const o = e;
    mix(a.top, b.top, o.top, G.top);
    mix(a.bottom, b.bottom, o.bottom, G.bottom);
    mix(a.amb, b.amb, o.amb, G.amb);
    mix(a.sun, b.sun, o.sun, G.sun);
    o.fog = num(a.fog, b.fog, G.fog);
    o.ambI = num(a.ambI, b.ambI, G.ambI);
    o.sunI = num(a.sunI, b.sunI, G.sunI);
    o.stars = num(a.stars, b.stars, 0);
    o.glow = num(a.glow, b.glow, G.glow);
    o.moon = num(a.moon, b.moon, 0);
    o.sunDir.copy(a.sunDir).lerp(b.sunDir, k).normalize();

    const u = W.skyMat.uniforms;
    u.top.value.copy(o.top);
    u.bottom.value.copy(o.bottom);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(o.bottom);
    fog.density = o.fog;
    this.amb.color.copy(o.amb);
    this.amb.intensity = o.ambI;
    this.sun.color.copy(o.sun);
    this.sun.intensity = o.sunI;
    (W.stars.material as THREE.PointsMaterial).opacity = o.stars;
    W.moonMesh.visible = o.moon > 0.02;
    W.moonMesh.children.forEach((c) => {
      const m = (c as THREE.Mesh | THREE.Sprite).material as THREE.Material;
      m.opacity = o.moon;
      m.transparent = true;
    });
    const sgl = W.sunGlow.material as THREE.SpriteMaterial;
    sgl.opacity = clamp(1 - o.stars - (o.moon > 0.5 ? 1 : 0), 0, 1) * 0.55 * (1 - gm);
    glowMats.forEach((m) => (m.emissiveIntensity = 0.15 + o.glow * 1.9));
    lampGlowMats.forEach((m) => (m.opacity = o.glow * 0.85));
  }

  update(tIn: number) {
    const t = clamp(tIn, 0, DURATION - 0.001);
    const W = this.world;
    // frame reset
    this.fx.begin();
    this.chars.forEach((c) => (c.root.visible = false));
    W.hideable.forEach((o) => (o.visible = false));
    W.snow.visible = false;
    W.rings.forEach((r) => {
      r.visible = false;
      r.scale.setScalar(1);
    });
    Object.values(this.texts).forEach((s) => (s.visible = false));
    this.pl1.intensity = 0;
    this.pl2.intensity = 0;
    W.jarBed.candles.forEach((c) => (c.visible = true));

    let si = this.shots.findIndex((s) => t >= s.t0 && t < s.t1);
    if (si < 0) si = this.shots.length - 1;
    const shot = this.shots[si];

    this.applyEnv(t, si);
    this.globalFx(t);
    shot.run(t, (t - shot.t0) / (shot.t1 - shot.t0));

    // camera
    this.camera.fov = this.camFov;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // sky follows camera
    const cp = this.camera.position;
    W.stars.position.copy(cp);
    W.moonMesh.position.set(cp.x - 180, cp.y + 260, cp.z - 520);
    W.sunGlow.position.set(cp.x + 420, cp.y + 70, cp.z + 380);
    W.sky.position.copy(cp);

    // sun / shadows follow focus
    this.sun.target.position.copy(this.camLook);
    this.sun.position.copy(this.camLook).addScaledVector(this.env.sunDir, 70);
    this.scene.updateMatrixWorld(true);
  }

  private globalFx(t: number) {
    const W = this.world;
    const gm = goldMix(t);
    // hero's lost shoe
    this.wren.shoeR.visible = t < T.shoe;
    const fs = W.freeShoe;
    if (t >= T.shoe) {
      const p0 = this.runPos(T.shoe);
      const dir = V(Math.sin(this.runHeading), 0, Math.cos(this.runHeading));
      const dt = Math.min(t - T.shoe, 0.55);
      fs.visible = true;
      fs.position.set(p0.x + dir.x * (0.2 + dt * 1.2) + 0.3, Math.max(0.28, 0.5 + 3.2 * dt - 9 * dt * dt), p0.z + dir.z * (0.2 + dt * 1.2));
      fs.rotation.set(dt * 9, dt * 4, dt * 3);
    } else fs.visible = false;

    // wish effects
    const dt = t - T.wishWell;
    const wb = W.beam.material as THREE.MeshBasicMaterial;
    wb.opacity = dt > 0 ? 0.2 * sm(seg(dt, 0, 0.3)) * (1 - ease(t, 45.5, 53)) : 0;
    W.beam.visible = wb.opacity > 0.01;
    W.rings.forEach((r, i) => {
      const d = dt - i * 0.3;
      if (i < 2 && d > 0 && d < 2.4) {
        r.visible = true;
        r.scale.setScalar(1 + d * 26);
        (r.material as THREE.MeshBasicMaterial).opacity = (1 - d / 2.4) * 0.85;
      }
    });
    const ww = W.wellWater;
    ww.emissive.set(0x2a8bff).lerp(new THREE.Color(0xffd54a), gm);
    ww.emissiveIntensity = lerp(0.45, 1.5, gm);
    if (dt > 0) {
      this.pl2.position.set(0, 2.2, 0);
      this.pl2.color.set(0xffd86a);
      this.pl2.intensity = 80 * sm(seg(dt, 0, 0.4)) * (1 - 0.6 * ease(t, 46, 50)) * (t < 52 ? 1 : 0);
    }
    // motes
    const mp = W.motes;
    (mp.material as THREE.PointsMaterial).opacity = gm * 0.9;
    mp.visible = gm > 0.02;
    if (mp.visible) {
      const a = this.moteData;
      const pos = mp.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < 700; i++) {
        const k = i * 4;
        const y = (((a[k + 1] * 14 + (t - 43) * (0.5 + a[k + 3] * 1.0)) % 14) + 14) % 14;
        pos.setXYZ(i, (a[k] - 0.5) * 46 + Math.sin(t * 0.9 + i) * 0.5, y + 0.2, 6 + (a[k + 2] - 0.5) * 44 + Math.cos(t * 0.7 + i) * 0.5);
      }
      pos.needsUpdate = true;
    }
  }
}
