/** Deterministic particle effects + weather. Every particle is a pure function of (emitter, time) => random-access safe. */
import * as THREE from "three";
import type { FxInstance } from "./compile";
import { hash, lerp, clamp, noise1 } from "./math";

const soft = (hard: number) => {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(hard, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};

const VS = `attribute float aSize; attribute vec4 aColor; varying vec4 vColor; uniform float uScale;
void main(){ vColor=aColor; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*uScale/max(0.1,-mv.z); gl_Position=projectionMatrix*mv; }`;
const FS = `uniform sampler2D map; varying vec4 vColor; void main(){ float a=texture2D(map,gl_PointCoord).a; gl_FragColor=vec4(vColor.rgb, vColor.a*a); if(gl_FragColor.a<0.004) discard; }`;

class Layer {
  pts: THREE.Points; n = 0;
  pos: Float32Array; size: Float32Array; color: Float32Array;
  constructor(readonly max: number, additive: boolean, tex: THREE.Texture) {
    this.pos = new Float32Array(max * 3); this.size = new Float32Array(max); this.color = new Float32Array(max * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aColor", new THREE.BufferAttribute(this.color, 4).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { map: { value: tex }, uScale: { value: 500 } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false });
    this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.pts.renderOrder = 6;
  }
  add(x: number, y: number, z: number, s: number, r: number, g: number, b: number, a: number) {
    if (this.n >= this.max || a < 0.004) return;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.size[i] = s;
    this.color[i * 4] = r; this.color[i * 4 + 1] = g; this.color[i * 4 + 2] = b; this.color[i * 4 + 3] = a;
  }
  flush(scale: number) {
    this.pts.geometry.setDrawRange(0, this.n);
    (["position", "aSize", "aColor"] as const).forEach((k) => (this.pts.geometry.attributes[k].needsUpdate = true));
    (this.pts.material as THREE.ShaderMaterial).uniforms.uScale.value = scale;
    this.n = 0;
  }
}

export class Particles {
  add = new Layer(9000, true, soft(0.25));
  norm = new Layer(5000, false, soft(0.1));
  object = new THREE.Group();
  constructor() { this.object.add(this.norm.pts, this.add.pts); }
  flush(scale: number) { this.add.flush(scale); this.norm.flush(scale); }
  dispose() { [this.add, this.norm].forEach((l) => { l.pts.geometry.dispose(); (l.pts.material as THREE.ShaderMaterial).dispose(); }); }
}

/** Emit all particles of one effect instance at scene-time tl. `o` = origin. */
export function emitFx(P: Particles, f: FxInstance, tl: number, o: [number, number, number], wind: number) {
  const age0 = tl - f.t0, dur = f.t1 - f.t0;
  if (age0 < 0) return;
  const S = f.size, seed = f.seed;
  const cyc = (i: number, life: number, n: number) => {
    const phase = (i / n) * life + hash(i, seed) * 0.01;
    const k = Math.floor((age0 - phase) / life);
    if (k < 0) return null;
    const born = phase + k * life;
    if (born > dur) return null;
    return { u: (age0 - born) / life, a: age0 - born, r1: hash(i * 7 + k * 131, seed), r2: hash(i * 11 + k * 17, seed + 3), r3: hash(i * 5 + k * 29, seed + 9), k };
  };
  const wd = wind * 1.2;
  switch (f.fx) {
    case "fire": {
      const n = Math.min(70, Math.round(f.rate * 1.1) + 20);
      for (let i = 0; i < n; i++) {
        const p = cyc(i, 0.9, n); if (!p) continue;
        const u = p.u, sw = Math.sin(p.a * 9 + i) * 0.12 * S;
        P.add.add(o[0] + (p.r1 - 0.5) * 0.7 * S * (1 - u) + sw + wd * u * 0.3, o[1] + u * 2.4 * S, o[2] + (p.r2 - 0.5) * 0.7 * S * (1 - u), (1.6 - u * 1.1) * S * 1.3, 1, 0.62 - 0.45 * u, 0.15, Math.pow(1 - u, 1.3) * 0.75 * Math.min(1, f.intensity));
      }
      return;
    }
    case "smoke": case "steam": {
      const steam = f.fx === "steam", life = steam ? 2.2 : 4, n = Math.min(60, Math.round(f.rate * 0.8) + 6);
      const c = f.color !== undefined ? [((f.color >> 16) & 255) / 255, ((f.color >> 8) & 255) / 255, (f.color & 255) / 255] : steam ? [0.85, 0.87, 0.9] : [0.28, 0.28, 0.3];
      for (let i = 0; i < n; i++) {
        const p = cyc(i, life, n); if (!p) continue;
        const u = p.u;
        P.norm.add(o[0] + (p.r1 - 0.5) * S * 0.8 + u * wd * 2 + Math.sin(p.a * 1.3 + i) * 0.4 * S * u, o[1] + (steam ? 1.2 : 2) * S * u * 2.4 + 0.3, o[2] + (p.r2 - 0.5) * S * 0.8, (0.8 + u * 2.6) * S * 1.4, c[0], c[1], c[2], (1 - u) * Math.min(1, u * 6) * (steam ? 0.28 : 0.32));
      }
      return;
    }
    case "sparks": {
      const n = Math.min(120, Math.round(f.rate * 0.9) + 10);
      for (let i = 0; i < n; i++) {
        const p = cyc(i, 0.8, n); if (!p) continue;
        const th = p.r1 * Math.PI * 2, el = (p.r2 - 0.2) * 1.4, sp = (3 + p.r3 * 6) * S, a = p.a;
        P.add.add(o[0] + Math.cos(th) * Math.cos(el) * sp * a, o[1] + Math.sin(el) * sp * a - 4.9 * a * a, o[2] + Math.sin(th) * Math.cos(el) * sp * a, 0.28 * S, 1, 0.8, 0.4, (1 - p.u) * 0.95);
      }
      return;
    }
    case "dust": {
      const n = Math.min(50, Math.round(f.rate) + 4);
      for (let i = 0; i < n; i++) {
        const p = cyc(i, 2, n); if (!p) continue;
        const u = p.u;
        P.norm.add(o[0] + (p.r1 - 0.5) * 2 * S + u * wd, o[1] + u * 1.2 * S + 0.1, o[2] + (p.r2 - 0.5) * 2 * S, (0.7 + u * 2) * S, 0.52, 0.47, 0.4, (1 - u) * Math.min(1, u * 8) * 0.28);
      }
      return;
    }
    case "embers": {
      const n = Math.min(60, Math.round(f.rate) + 8);
      for (let i = 0; i < n; i++) {
        const p = cyc(i, 4, n); if (!p) continue;
        const u = p.u;
        P.add.add(o[0] + (p.r1 - 0.5) * S * 1.5 + Math.sin(p.a * 1.7 + i) * 0.6 + u * wd * 3, o[1] + u * 5 * S, o[2] + (p.r2 - 0.5) * S * 1.5 + Math.cos(p.a * 1.3 + i) * 0.5, 0.2 * S, 1, 0.55, 0.2, (1 - u) * (0.6 + 0.4 * Math.sin(p.a * 12 + i)) * 0.9);
      }
      return;
    }
    case "explosion": {
      const a = age0;
      if (a > 3.2) return;
      for (let i = 0; i < 60; i++) {
        const th = hash(i, seed) * 6.283, el = (hash(i, seed + 1) - 0.3) * 1.6, sp = (5 + hash(i, seed + 2) * 12) * S, life = 0.5 + hash(i, seed + 3) * 0.9;
        const u = a / life; if (u > 1) continue;
        const d = sp * (1 - Math.exp(-a * 3)) / 3;
        P.add.add(o[0] + Math.cos(th) * Math.cos(el) * d, o[1] + Math.sin(el) * d + 1, o[2] + Math.sin(th) * Math.cos(el) * d, (3.5 - u * 2) * S, 1, 0.65 - 0.5 * u, 0.2, Math.pow(1 - u, 1.4));
      }
      for (let i = 0; i < 36; i++) {
        const th = hash(i, seed + 5) * 6.283, sp = (2 + hash(i, seed + 6) * 5) * S, life = 2.4 + hash(i, seed + 7);
        const u = a / life; if (u > 1) continue;
        P.norm.add(o[0] + Math.cos(th) * sp * a * 0.5, o[1] + 1.5 + a * 2.2 * S, o[2] + Math.sin(th) * sp * a * 0.5, (2 + u * 5) * S, 0.2, 0.2, 0.22, (1 - u) * Math.min(1, a * 3) * 0.55);
      }
      if (a < 0.35) P.add.add(o[0], o[1] + 1, o[2], 14 * S * (a / 0.35 + 0.3), 1, 0.9, 0.7, (1 - a / 0.35) * 0.8);
      return;
    }
    case "magic": {
      const c = f.color ?? 0x9ad0ff, r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255;
      for (let i = 0; i < 40; i++) {
        const a = age0 * (0.8 + hash(i, seed) * 1.2) + hash(i, seed + 1) * 6.28, h = ((age0 * 0.5 + hash(i, seed + 2)) % 1);
        P.add.add(o[0] + Math.cos(a) * S * (0.5 + h * 0.5), o[1] + h * 3 * S, o[2] + Math.sin(a) * S * (0.5 + h * 0.5), 0.35 * S, r, g, b, Math.sin(h * Math.PI) * 0.9 * clamp(age0 * 2));
      }
      return;
    }
    case "fireflies": {
      const n = Math.min(60, Math.round(f.rate));
      for (let i = 0; i < n; i++) {
        const sd = hash(i, seed) * 100, R = S;
        P.add.add(o[0] + noise1(age0 * 0.25 + sd, i) * R, o[1] + 0.6 + (noise1(age0 * 0.3 + sd, i + 50) * 0.5 + 0.5) * 2.5, o[2] + noise1(age0 * 0.22 + sd, i + 99) * R, 0.35, 0.8, 1, 0.4, (0.5 + 0.5 * Math.sin(age0 * (2 + hash(i, seed + 4) * 2) + i)) * 0.85 * clamp(age0));
      }
      return;
    }
  }
}

/* ------------------------------------------------------------------ weather */
const RAIN_VS = `attribute float aEnd; attribute vec3 aSeed; uniform float uTime, uSpeed, uWind, uHeight; uniform vec3 uCam;
varying float vA;
void main(){
  float y = mod(aSeed.y*uHeight - uTime*uSpeed, uHeight);
  vec3 p = vec3(aSeed.x*90.0, y, aSeed.z*90.0);
  p.x += (uHeight - y) * uWind * 0.35;
  p += vec3(uCam.x, 0.0, uCam.z);
  p.x = uCam.x + mod(p.x - uCam.x + 45.0, 90.0) - 45.0; p.z = uCam.z + mod(p.z - uCam.z + 45.0, 90.0) - 45.0;
  vec3 dir = normalize(vec3(uWind*0.35, -1.0, 0.0));
  p -= dir * aEnd * 1.4;
  vA = 1.0 - aEnd*0.7;
  gl_Position = projectionMatrix * viewMatrix * vec4(p,1.0);
}`;
const RAIN_FS = `varying float vA; uniform float uAlpha; void main(){ gl_FragColor = vec4(0.72,0.78,0.88, uAlpha*vA); }`;
const SNOW_VS = `attribute vec3 aSeed; uniform float uTime, uWind, uHeight, uScale; uniform vec3 uCam; varying float vA;
void main(){
  float fall = 2.2 + aSeed.x*1.5;
  float y = mod(aSeed.y*uHeight - uTime*fall, uHeight);
  vec3 p = vec3(aSeed.x*80.0 + sin(uTime*0.7+aSeed.z*20.0)*1.2 + uTime*uWind*2.0, y, aSeed.z*80.0 + cos(uTime*0.6+aSeed.x*20.0)*1.2);
  p.x = uCam.x + mod(p.x - uCam.x + 40.0, 80.0) - 40.0; p.z = uCam.z + mod(p.z - uCam.z + 40.0, 80.0) - 40.0;
  vec4 mv = viewMatrix*vec4(p,1.0); vA = 0.9; gl_PointSize = max(1.5, 0.22*uScale/max(0.1,-mv.z)); gl_Position = projectionMatrix*mv;
}`;
const SNOW_FS = `uniform float uAlpha; varying float vA; void main(){ vec2 c=gl_PointCoord-0.5; float a=smoothstep(0.5,0.1,length(c)); gl_FragColor=vec4(0.95,0.97,1.0,a*uAlpha*vA); if(gl_FragColor.a<0.01) discard; }`;

export class Weather {
  object = new THREE.Group();
  private rain: THREE.LineSegments; private snow: THREE.Points;
  constructor() {
    const N = 5000, seeds = new Float32Array(N * 2 * 3), ends = new Float32Array(N * 2), pos = new Float32Array(N * 2 * 3);
    for (let i = 0; i < N; i++) for (let e = 0; e < 2; e++) {
      const s = [hash(i, 1) - 0.5, hash(i, 2), hash(i, 3) - 0.5];
      seeds.set(s, (i * 2 + e) * 3); ends[i * 2 + e] = e;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 3)); g.setAttribute("aEnd", new THREE.BufferAttribute(ends, 1));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ vertexShader: RAIN_VS, fragmentShader: RAIN_FS, transparent: true, depthWrite: false, fog: false, uniforms: { uTime: { value: 0 }, uSpeed: { value: 38 }, uWind: { value: 0 }, uHeight: { value: 40 }, uCam: { value: new THREE.Vector3() }, uAlpha: { value: 0.3 } } }));
    this.rain.frustumCulled = false; this.rain.visible = false;
    const M = 3500, ss = new Float32Array(M * 3), sp = new Float32Array(M * 3);
    for (let i = 0; i < M; i++) ss.set([hash(i, 11) - 0.5, hash(i, 12), hash(i, 13) - 0.5], i * 3);
    const g2 = new THREE.BufferGeometry(); g2.setAttribute("position", new THREE.BufferAttribute(sp, 3)); g2.setAttribute("aSeed", new THREE.BufferAttribute(ss, 3));
    this.snow = new THREE.Points(g2, new THREE.ShaderMaterial({ vertexShader: SNOW_VS, fragmentShader: SNOW_FS, transparent: true, depthWrite: false, fog: false, uniforms: { uTime: { value: 0 }, uWind: { value: 0 }, uHeight: { value: 30 }, uScale: { value: 500 }, uCam: { value: new THREE.Vector3() }, uAlpha: { value: 0.9 } } }));
    this.snow.frustumCulled = false; this.snow.visible = false;
    this.object.add(this.rain, this.snow);
  }
  update(type: string, intensity: number, wind: number, t: number, cam: THREE.Vector3, scale: number) {
    const isRain = type === "rain" || type === "heavy_rain" || type === "storm", isSnow = type === "snow";
    this.rain.visible = isRain; this.snow.visible = isSnow;
    const ru = (this.rain.material as THREE.ShaderMaterial).uniforms, su = (this.snow.material as THREE.ShaderMaterial).uniforms;
    ru.uTime.value = t; ru.uWind.value = wind; ru.uCam.value.copy(cam); ru.uAlpha.value = 0.12 + 0.3 * intensity;
    this.rain.geometry.setDrawRange(0, Math.floor(5000 * clamp(intensity, 0.1, 1)) * 2);
    su.uTime.value = t; su.uWind.value = wind; su.uCam.value.copy(cam); su.uScale.value = scale;
    this.snow.geometry.setDrawRange(0, Math.floor(3500 * clamp(intensity, 0.1, 1)));
  }
}

/** Deterministic lightning pulses (0..1) for storm weather. */
export function lightning(t: number, seed = 0): number {
  const per = 5.5, k = Math.floor(t / per), st = k * per + hash(k, seed) * 4, d = t - st;
  if (hash(k, seed + 5) < 0.2) return 0;
  const p = (x: number) => (x > 0 && x < 0.18 ? Math.pow(1 - x / 0.18, 1.5) : 0);
  return Math.max(p(d), p(d - 0.28) * 0.7);
}
export const lerpN = lerp;
