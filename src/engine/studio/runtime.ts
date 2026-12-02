/**
 * Studio: deterministic frame renderer. renderFrame(T) is a pure function of the compiled project and T.
 * Only the active scene's environment is resident (LRU of 2); characters are reused across scenes (visual consistency).
 */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { makeCharacter, type Character, type HeldKind } from "../character";
import { glowMats, lampGlowMats, glowTex, starTex } from "../world";
import type { CompiledProject, CompiledScene, FxInstance } from "./compile";
import { lightStateAt } from "./compile";
import { evalActor, type ActorEval, type EvalCtx } from "./animation";
import { evalCamera } from "./camera";
import { buildEnvironment, type EnvBuild } from "./environment";
import { emitFx, Particles, Weather, lightning } from "./particles";
import { DEG, clamp, hash, lerp, noise1, smoothstep } from "./math";
import { hipOf, studOf } from "./util";
import type { Vec3 } from "./schema";

const FinalShader = {
  uniforms: { tDiffuse: { value: null }, uTint: { value: new THREE.Color(1, 1, 1) }, uSat: { value: 1 }, uContrast: { value: 1 }, uVig: { value: 0.3 }, uGrain: { value: 0.03 }, uTime: { value: 0 }, uLetter: { value: 0 }, uAb: { value: 0 }, uFade: { value: new THREE.Vector4(0, 0, 0, 0) }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 uTint; uniform float uSat,uContrast,uVig,uGrain,uTime,uLetter,uAb; uniform vec4 uFade,uFlash; varying vec2 vUv;
  void main(){
    vec2 d=vUv-0.5; vec3 c;
    if(uAb>0.0){ c.r=texture2D(tDiffuse,vUv+d*uAb).r; c.g=texture2D(tDiffuse,vUv).g; c.b=texture2D(tDiffuse,vUv-d*uAb).b; } else c=texture2D(tDiffuse,vUv).rgb;
    c*=uTint; float l=dot(c,vec3(0.299,0.587,0.114)); c=mix(vec3(l),c,uSat); c=(c-0.5)*uContrast+0.5;
    c*=1.0-uVig*smoothstep(0.3,0.95,length(d)*1.3);
    float n=fract(sin(dot(vUv*vec2(1731.0,977.0)+uTime,vec2(12.9898,78.233)))*43758.5453); c+=(n-0.5)*uGrain;
    c=mix(c,uFade.rgb,uFade.a); c+=uFlash.rgb*uFlash.a;
    if(vUv.y<uLetter||vUv.y>1.0-uLetter) c=vec3(0.0);
    gl_FragColor=vec4(max(c,0.0),1.0);
  }`,
};

interface Slot { ch: Character; key: string }

export class Studio {
  canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 2000);
  project!: CompiledProject;
  private composer!: EffectComposer;
  private bloom!: UnrealBloomPass; private bokeh!: BokehPass; private fin!: ShaderPass;
  private W = 1280; private H = 720;
  private particles = new Particles(); private weather = new Weather();
  private sky: THREE.Mesh; private stars: THREE.Points; private moon: THREE.Sprite; private sunGlow: THREE.Sprite;
  private amb = new THREE.AmbientLight(0xffffff, 1); private key = new THREE.DirectionalLight(0xffffff, 2); private rim = new THREE.DirectionalLight(0xffffff, 0); private fill = new THREE.DirectionalLight(0xffffff, 0.4);
  private pls: THREE.PointLight[] = [0, 1, 2].map(() => new THREE.PointLight(0xffffff, 0, 0, 2));
  private fxLights: THREE.PointLight[] = [0, 1].map(() => new THREE.PointLight(0xffffff, 0, 0, 2));
  private spot = new THREE.SpotLight(0xffffff, 0, 0, 0.5, 0.5, 1.5);
  private chars = new Map<string, Slot>();
  private envs = new Map<number, EnvBuild>();
  private curScene = -1;
  private tmp = new THREE.Vector3();
  frameStats = { scenesBuilt: 0 };

  constructor(width = 1280, height = 720) {
    this.canvas = document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d", { alpha: false })!;
    this.renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // sky
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() } },
      vertexShader: `varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 top,hor; varying vec3 vP; void main(){ float h=clamp(vP.y,-0.1,1.0); float k=pow(max(h,0.0),0.55); vec3 c=mix(hor,top,k); if(vP.y<0.0) c=hor*0.6; gl_FragColor=vec4(c,1.0); }`,
    }));
    this.sky.renderOrder = -10;
    const sg = new THREE.BufferGeometry(), sp = new Float32Array(1800 * 3);
    for (let i = 0; i < 1800; i++) { const a = hash(i, 1) * 6.283, e = Math.acos(1 - hash(i, 2) * 0.95); sp.set([Math.sin(e) * Math.cos(a) * 850, Math.cos(e) * 850, Math.sin(e) * Math.sin(a) * 850], i * 3); }
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, map: starTex, transparent: true, depthWrite: false, fog: false, color: 0xcfd8ff }));
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xdfe8ff, transparent: true, depthWrite: false, fog: false })); this.moon.scale.setScalar(70);
    this.sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd9a0, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); this.sunGlow.scale.setScalar(380);
    this.scene.add(this.sky, this.stars, this.moon, this.sunGlow, this.amb, this.key, this.key.target, this.rim, this.rim.target, this.fill, this.fill.target, ...this.pls, ...this.fxLights, this.spot, this.spot.target, this.particles.object, this.weather.object);
    this.key.castShadow = true; this.key.shadow.mapSize.set(2048, 2048);
    const sc = this.key.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 220;
    this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.06;
    this.scene.fog = new THREE.FogExp2(0x888888, 0.01);
    this.setSize(width, height);
  }

  /* ---------------------------------------------------------------- setup */
  setSize(w: number, h: number) {
    this.W = w; this.H = h;
    this.canvas.width = w; this.canvas.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    if (this.composer) this.composer.dispose();
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.2, 0.7, 0.82);
    this.bokeh = new BokehPass(this.scene, this.camera, { focus: 10, aperture: 0.0002, maxblur: 0.012 });
    this.bokeh.enabled = false;
    this.composer.addPass(this.bloom); this.composer.addPass(this.bokeh); this.composer.addPass(new OutputPass());
    this.fin = new ShaderPass(FinalShader); this.composer.addPass(this.fin);
  }

  load(p: CompiledProject, previewScale = 1) {
    this.project = p;
    this.setSize(Math.max(64, Math.round(p.width * previewScale)), Math.max(64, Math.round(p.height * previewScale)));
    this.envs.forEach((e) => { this.scene.remove(e.group); e.dispose(); });
    this.envs.clear(); this.curScene = -1;
    this.chars.forEach((s) => this.scene.remove(s.ch.root)); this.chars.clear();
  }

  private sceneAt(T: number): number {
    const ss = this.project.scenes;
    let lo = 0, hi = ss.length - 1, idx = 0;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (ss[m].t0 <= T) { idx = m; lo = m + 1; } else hi = m - 1; }
    return idx;
  }

  private ensureScene(i: number) {
    const sc = this.project.scenes[i];
    if (this.curScene !== i) {
      this.envs.forEach((e, k) => { if (k !== i) { this.scene.remove(e.group); } });
      for (const [k, e] of [...this.envs]) if (Math.abs(k - i) > 1) { e.dispose(); this.envs.delete(k); }
      let env = this.envs.get(i);
      if (!env) { env = buildEnvironment(sc.env.preset, sc.env.params, sc.props as Array<Record<string, unknown>>); this.envs.set(i, env); this.frameStats.scenesBuilt++; }
      this.scene.add(env.group);
      this.curScene = i;
      this.chars.forEach((s) => (s.ch.root.visible = false));
    }
    for (const a of sc.actors) {
      const spec = this.project.characters[a.id];
      const key = JSON.stringify(spec);
      let slot = this.chars.get(a.id);
      if (!slot || slot.key !== key) {
        if (slot) this.scene.remove(slot.ch.root);
        const ch = makeCharacter(spec);
        ch.root.visible = false; this.scene.add(ch.root);
        slot = { ch, key }; this.chars.set(a.id, slot);
      }
    }
    return this.envs.get(i)!;
  }

  /** Pre-build the next scene's environment to avoid hitches during playback. */
  prewarm(T: number) {
    const i = this.sceneAt(T) + 1;
    if (i < this.project.scenes.length && !this.envs.has(i)) { const sc = this.project.scenes[i]; this.envs.set(i, buildEnvironment(sc.env.preset, sc.env.params, sc.props as Array<Record<string, unknown>>)); }
  }

  /* ---------------------------------------------------------------- frame */
  renderFrame(Tin: number) {
    const P = this.project;
    const T = clamp(Tin, 0, Math.max(0, P.duration - 1e-4));
    const si = this.sceneAt(T), sc = P.scenes[si], t = T - sc.t0;
    const env = this.ensureScene(si);
    const ctx: EvalCtx = { actors: Object.fromEntries(sc.actors.map((a) => [a.id, { actor: a, S: studOf(P.characters[a.id]), hipY: hipOf(P.characters[a.id]) }])) };

    /* characters */
    const present = new Set(sc.actors.map((a) => a.id));
    this.chars.forEach((s, id) => { if (!present.has(id)) s.ch.root.visible = false; });
    for (const a of sc.actors) {
      const ch = this.chars.get(a.id)!.ch;
      ch.root.visible = a.visible;
      const ev = evalActor(ctx.actors[a.id], t, ctx);
      this.applyPose(ch, ev);
      let held = a.held0;
      for (const h of a.held) if (h.t <= t) held = h.held;
      if (((ch as unknown as { _held?: string | null })._held ?? null) !== held) { ch.setHeld(held as HeldKind | null); (ch as unknown as { _held?: string | null })._held = held; }
    }

    /* camera */
    const cam = evalCamera(sc, t, ctx);

    /* lighting */
    const L = { ...lightStateAt(sc, t) };
    const wx = sc.weather;
    const lt = wx.type === "storm" ? lightning(T, si) : 0;
    const scr = { flash: lt * 0.35, flashColor: new THREE.Color(0.85, 0.9, 1), fade: 0, fadeColor: new THREE.Color(0, 0, 0), letter: 0, ab: 0, shake: 0, tint: new THREE.Color(1, 1, 1), tintAmt: 0, bloomAdd: 0 };
    const fxl = this.fxLights.map(() => ({ on: false }));
    let fi = 0, spotOn = false;
    this.particles.add.n = 0; this.particles.norm.n = 0;
    const emitAt = (f: FxInstance) => {
      let o: [number, number, number] = f.at ? [...f.at] : [0, 0, 0];
      if (f.target) { const info = ctx.actors[f.target]; if (info) { const m = evalActor(info, t, ctx).m; o = [m.x, m.y, m.z]; } }
      o = [o[0] + f.offset[0], o[1] + f.offset[1], o[2] + f.offset[2]];
      return o;
    };
    for (const f of sc.fx) {
      if (t < f.t0 || t > f.t1 + (f.fx === "explosion" ? 3 : 4)) continue;
      const u = clamp((t - f.t0) / Math.max(0.001, f.t1 - f.t0)), k = f.intensity;
      const env01 = smoothstep(clamp(u * 6)) * smoothstep(clamp((1 - u) * 6));
      switch (f.fx) {
        case "flash": { scr.flash += k * Math.pow(1 - u, 2); if (f.color !== undefined) scr.flashColor.set(f.color); break; }
        case "shake": scr.shake += k * (1 - u) * (t <= f.t1 ? 1 : 0); break;
        case "fade": scr.fade = Math.max(scr.fade, f.mode === "in" ? 1 - u : u); if (f.color !== undefined) scr.fadeColor.set(f.color); break;
        case "vignette": L.vignette = lerp(L.vignette, k * 0.7, env01); break;
        case "grain": L.grain = lerp(L.grain, k * 0.12, env01); break;
        case "letterbox": scr.letter = Math.max(scr.letter, k * env01); break;
        case "bloom": scr.bloomAdd += k * env01; break;
        case "tint": scr.tint.set(f.color ?? 0xffffff); scr.tintAmt = env01; break;
        case "glitch": scr.ab += 0.012 * k * env01 * (hash(Math.floor(t * 18), 3) > 0.4 ? 1 : 0.2); break;
        case "light": if (fi < 2 && t <= f.t1) { const l = this.fxLights[fi++]; const o = emitAt(f); l.position.set(o[0], o[1] + 2, o[2]); l.color.set(f.color ?? 0xffc880); l.intensity = 60 * k * (1 + ((f.flicker as number) ?? 0) * noise1(t * 20, f.seed)); l.visible = true; fxl[fi - 1].on = true; } break;
        case "spot": if (t <= f.t1) {
          spotOn = true; const o = emitAt(f); const to = (f.to as Vec3 | undefined) ?? [o[0] + 8, 1, o[2]];
          this.spot.position.set(o[0], o[1] + (f.target ? 2.1 : 0), o[2]); this.spot.target.position.set(...to); this.spot.color.set(f.color ?? 0xfff0d0); this.spot.intensity = 400 * k; this.spot.angle = ((f.angle as number) ?? 28) * DEG; this.spot.penumbra = 0.6; this.spot.distance = 60;
        } break;
        default: emitFx(this.particles, f, t, emitAt(f), wx.wind);
      }
    }
    this.fxLights.forEach((l, i) => { if (!fxl[i].on) l.intensity = 0; });
    if (!spotOn) this.spot.intensity = 0;
    // environment-provided fx (campfire flames...)
    env.fx.forEach((e, i) => emitFx(this.particles, { fx: e.fx, t0: 0, t1: 1e9, at: e.at, offset: [0, 0, 0], size: e.size, rate: e.rate ?? 22, intensity: 1, seed: 90 + i } as FxInstance, t + 5, e.at, wx.wind));

    // transitions
    const tin = sc.transIn, tout = sc.transOut;
    const tcol = (type: string) => (type === "dip_white" || type === "flash" ? new THREE.Color(1, 1, 1) : new THREE.Color(0, 0, 0));
    if (tin.type !== "cut" && t < tin.dur) { const a = 1 - smoothstep(clamp(t / tin.dur)); if (a > scr.fade) { scr.fade = a; scr.fadeColor = tcol(tin.type); } }
    if (tout.type !== "cut" && t > sc.dur - tout.dur) { const a = smoothstep(clamp((t - (sc.dur - tout.dur)) / tout.dur)); if (a > scr.fade) { scr.fade = a; scr.fadeColor = tcol(tout.type); } }

    /* apply lighting */
    const C = (n: number) => new THREE.Color(n);
    (this.sky.material as THREE.ShaderMaterial).uniforms.top.value.copy(C(L.skyTop)); (this.sky.material as THREE.ShaderMaterial).uniforms.hor.value.copy(C(L.skyHorizon));
    const fog = this.scene.fog as THREE.FogExp2; fog.color.copy(C(L.fogColor)); fog.density = L.fog * (env.interior ? 0.3 : 1) * (wx.type === "fog" ? 2.2 : 1);
    this.amb.color.copy(C(L.ambColor)); this.amb.intensity = L.amb * (env.interior ? 1 : 1) + lt * 3;
    const az = L.keyAz * DEG, el = L.keyEl * DEG;
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const lookV = new THREE.Vector3(...cam.look);
    this.key.color.copy(C(L.keyColor)); this.key.intensity = L.key * (env.interior ? 0.6 : 1);
    this.key.target.position.copy(lookV); this.key.position.copy(lookV).addScaledVector(dir, 80);
    this.rim.color.copy(C(L.rimColor)); this.rim.intensity = L.rim * 2;
    this.rim.target.position.copy(lookV); this.rim.position.set(lookV.x - dir.x * 50, lookV.y + 18, lookV.z - dir.z * 50);
    this.fill.color.copy(C(L.ambColor).lerp(new THREE.Color(1, 1, 1), 0.5)); this.fill.intensity = 0.55;
    this.fill.position.set(...cam.pos); this.fill.target.position.copy(lookV);
    this.renderer.toneMappingExposure = L.exposure;
    const camV = new THREE.Vector3(...cam.pos);
    this.sky.position.copy(camV); this.stars.position.copy(camV);
    (this.stars.material as THREE.PointsMaterial).opacity = clamp(L.stars); this.stars.visible = L.stars > 0.02 && !env.interior;
    this.moon.position.copy(camV).addScaledVector(dir, 700); this.moon.material.opacity = L.moon; this.moon.visible = L.moon > 0.02 && !env.interior;
    this.sunGlow.position.copy(camV).addScaledVector(dir, 700); this.sunGlow.material.opacity = L.sun * 0.5; this.sunGlow.visible = L.sun > 0.02 && !env.interior;
    this.sky.visible = !env.interior;
    glowMats.forEach((m) => (m.emissiveIntensity = 0.15 + L.practical * 1.9));
    lampGlowMats.forEach((m) => (m.opacity = L.practical * 0.85));
    env.windowMats.forEach((m) => (m.emissiveIntensity = L.windows * 1.5));

    // practical lights: nearest to the focus point
    const pr = env.practicals.map((p) => ({ p, d: Math.hypot(p.x - lookV.x, p.z - lookV.z) })).sort((a, b) => a.d - b.d);
    this.pls.forEach((l, i) => {
      const q = pr[i];
      if (!q) { l.intensity = 0; return; }
      l.position.set(q.p.x, q.p.y, q.p.z); l.color.set(q.p.color);
      const fl = 1 + q.p.flicker * (noise1(t * 14 + i * 7, i) + noise1(t * 31, i + 3) * 0.5);
      l.intensity = q.p.intensity * (env.interior ? 1 : L.practical) * fl;
    });

    /* camera */
    const cm = this.camera;
    const aspect = this.W / this.H;
    cm.aspect = aspect;
    const fovBase = cam.fov * (aspect < 1 ? Math.pow(16 / 9 / aspect, 0.55) : 1);
    cm.fov = fovBase; cm.near = 0.1; cm.far = 1800; cm.updateProjectionMatrix();
    const shk = scr.shake;
    cm.position.set(cam.pos[0] + noise1(t * 40, 11) * 0.12 * shk, cam.pos[1] + noise1(t * 43, 12) * 0.12 * shk, cam.pos[2] + noise1(t * 37, 13) * 0.12 * shk);
    cm.up.set(0, 1, 0); cm.lookAt(lookV); if (cam.roll) cm.rotateZ(cam.roll);
    cm.updateMatrixWorld(true);
    const scale = this.H / (2 * Math.tan((fovBase * DEG) / 2));
    this.particles.flush(scale);
    this.weather.update(wx.type, wx.intensity, wx.wind, T, cm.position, scale);

    /* shadow frustum follows focus */
    this.tmp.copy(lookV);
    /* post */
    this.bloom.strength = clamp(L.bloom + scr.bloomAdd, 0, 3);
    const dofOn = cam.dof > 0.01;
    this.bokeh.enabled = dofOn;
    if (dofOn) { const u = (this.bokeh as unknown as { uniforms: Record<string, { value: number }> }).uniforms; u.focus.value = cam.focus; u.aperture.value = 0.00035 * cam.dof; u.maxblur.value = 0.016 * cam.dof; }
    const fu = this.fin.uniforms;
    const tint = new THREE.Color(L.tint).lerp(scr.tint, scr.tintAmt * 0.6);
    fu.uTint.value.copy(tint); fu.uSat.value = L.sat; fu.uContrast.value = L.contrast; fu.uVig.value = L.vignette; fu.uGrain.value = L.grain;
    fu.uTime.value = Math.floor(T * 24) / 24; fu.uLetter.value = scr.letter; fu.uAb.value = scr.ab;
    fu.uFade.value.set(scr.fadeColor.r, scr.fadeColor.g, scr.fadeColor.b, clamp(scr.fade));
    fu.uFlash.value.set(scr.flashColor.r, scr.flashColor.g, scr.flashColor.b, clamp(scr.flash, 0, 1));

    this.composer.render();
    const g = this.ctx;
    g.drawImage(this.renderer.domElement, 0, 0, this.W, this.H);
    if (P.captions) this.drawCaption(g, sc, t);
  }

  private applyPose(ch: Character, ev: ActorEval) {
    const p = ev.pose, S = ch.S, m = ev.m, hipY = ch.hipY;
    const c = Math.cos(m.yaw), s = Math.sin(m.yaw);
    const ox = p[24], oy = p[25], oz = p[26];
    ch.root.position.set(m.x + (ox * c + oz * s) * S, m.y + oy * S, m.z + (-ox * s + oz * c) * S);
    ch.root.rotation.set(p[0], m.yaw + p[1], p[2], "YXZ");
    ch.upper.rotation.set(p[3], p[4], p[5]); ch.head.rotation.set(p[6], p[7], p[8]);
    ch.armL.rotation.set(p[9], p[10], p[11]); ch.armR.rotation.set(p[12], p[13], p[14]);
    ch.legL.rotation.set(p[15], p[16], p[17]); ch.legR.rotation.set(p[18], p[19], p[20]);
    const hy = hipY + p[22];
    ch.upper.position.set(p[21], hy, p[23]);
    ch.legL.position.set(-0.5 + p[21], hy, p[23]); ch.legR.position.set(0.5 + p[21], hy, p[23]);
    const k = (hipY / 2) * ev.legScale;
    ch.legL.scale.y = k; ch.legR.scale.y = k;
    ch.setFace(ev.face);
  }

  private drawCaption(g: CanvasRenderingContext2D, sc: CompiledScene, t: number) {
    const line = sc.narration.find((n) => t >= n.t0 && t < n.t1);
    if (!line) return;
    const a = Math.min(clamp((t - line.t0) / 0.3), clamp((line.t1 - t) / 0.3));
    const size = Math.round(Math.min(this.W, this.H * 1.6) * 0.036), maxW = this.W * 0.82;
    g.save(); g.globalAlpha = a; g.font = `600 ${size}px "Segoe UI", system-ui, Helvetica, Arial, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    const words = line.text.split(" "); const lines: string[] = []; let cur = "";
    words.forEach((w) => { const tt = cur ? cur + " " + w : w; if (g.measureText(tt).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tt; });
    lines.push(cur);
    const lh = size * 1.3, y0 = this.H - this.H * 0.07 - lines.length * lh;
    lines.forEach((l, i) => { const y = y0 + (i + 0.5) * lh; g.lineWidth = size * 0.18; g.strokeStyle = "rgba(0,0,0,0.85)"; g.lineJoin = "round"; g.strokeText(l, this.W / 2, y); g.fillStyle = "#f2efe8"; g.fillText(l, this.W / 2, y); });
    g.restore();
  }

  stats() { const i = this.renderer.info; return { geometries: i.memory.geometries, textures: i.memory.textures, drawCalls: i.render.calls, triangles: i.render.triangles, envsResident: this.envs.size, charactersResident: this.chars.size, scenesBuilt: this.frameStats.scenesBuilt }; }

  dispose() {
    this.envs.forEach((e) => e.dispose()); this.particles.dispose(); this.composer.dispose(); this.renderer.dispose();
  }
}
