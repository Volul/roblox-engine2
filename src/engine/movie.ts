import * as THREE from "three";
import { Story } from "./story";
import { CAPTIONS, DURATION } from "./timeline";

export const W = 1280;
export const H = 720;

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = (x: number) => x * x * (3 - 2 * x);

export class Movie {
  canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer: THREE.WebGLRenderer;
  story: Story;
  private vignette: HTMLCanvasElement;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext("2d", { alpha: false })!;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W, H, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.story = new Story();

    // vignette
    this.vignette = document.createElement("canvas");
    this.vignette.width = W;
    this.vignette.height = H;
    const g = this.vignette.getContext("2d")!;
    const gr = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.0);
    gr.addColorStop(0, "rgba(0,0,0,0)");
    gr.addColorStop(1, "rgba(0,0,0,0.55)");
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }

  dispose() {
    this.renderer.dispose();
  }

  /** Render one frame of the film at time t (seconds). */
  render(t: number) {
    t = clamp(t, 0, DURATION);
    this.story.update(t);
    this.renderer.render(this.story.scene, this.story.camera);
    const g = this.ctx;
    g.drawImage(this.renderer.domElement, 0, 0, W, H);
    g.drawImage(this.vignette, 0, 0);

    // wish flash
    const fl = this.story.flash(t);
    if (fl > 0.01) {
      g.fillStyle = `rgba(255,240,190,${clamp(fl)})`;
      g.fillRect(0, 0, W, H);
    }

    this.drawTitle(g, t);
    this.drawCaption(g, t);

    // fades
    const fin = 1 - clamp(t / 0.7);
    const fout = clamp((t - (DURATION - 1.0)) / 0.9);
    const f = Math.max(fin, fout);
    if (f > 0.001) {
      g.fillStyle = `rgba(8,6,16,${f})`;
      g.fillRect(0, 0, W, H);
    }
  }

  private drawTitle(g: CanvasRenderingContext2D, t: number) {
    // opening
    if (t < 3.6) {
      const a = sm(clamp((t - 0.3) / 0.7)) * (1 - sm(clamp((t - 2.8) / 0.8)));
      this.titleText(g, "THE PRICE OF A WISH", W / 2, 150, 78, a, "A tiny Roblox-style tale");
    }
    // end card
    if (t > 57.4) {
      const a = sm(clamp((t - 57.4) / 0.9)) * (1 - clamp((t - 59.2) / 0.8));
      g.fillStyle = `rgba(10,8,24,${0.55 * a})`;
      g.fillRect(0, 0, W, H);
      this.titleText(g, "THE PRICE OF A WISH", W / 2, H / 2 - 20, 80, a, "…every wish is paid for by the one who loves you most.");
    }
  }

  private titleText(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, a: number, sub?: string) {
    if (a <= 0.003) return;
    g.save();
    g.globalAlpha = a;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.font = `800 ${size}px Fredoka, 'Trebuchet MS', 'Segoe UI', sans-serif`;
    g.shadowColor = "rgba(255,190,70,0.8)";
    g.shadowBlur = 30;
    g.lineWidth = 16;
    g.strokeStyle = "#4a1a0a";
    g.strokeText(text, x, y);
    const gr = g.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    gr.addColorStop(0, "#fff7c2");
    gr.addColorStop(1, "#ffb53d");
    g.shadowBlur = 0;
    g.fillStyle = gr;
    g.fillText(text, x, y);
    if (sub) {
      g.font = `600 28px Fredoka, 'Trebuchet MS', sans-serif`;
      g.lineWidth = 6;
      g.strokeStyle = "rgba(20,10,30,0.85)";
      g.strokeText(sub, x, y + size * 0.82);
      g.fillStyle = "#ffffff";
      g.fillText(sub, x, y + size * 0.82);
    }
    g.restore();
  }

  currentCaption(t: number) {
    return CAPTIONS.find((c) => t >= c.t0 && t < c.t1);
  }

  private drawCaption(g: CanvasRenderingContext2D, t: number) {
    const cap = this.currentCaption(t);
    if (!cap) return;
    const fadeIn = clamp((t - cap.t0) / 0.25);
    const fadeOut = clamp((cap.t1 - t) / 0.2);
    const a = Math.min(fadeIn, fadeOut);
    const size = 38;
    g.save();
    g.globalAlpha = a;
    g.font = `700 ${size}px Fredoka, 'Trebuchet MS', 'Segoe UI', sans-serif`;
    g.textBaseline = "middle";
    g.textAlign = "left";
    const maxW = 1020;
    const words = cap.text.split(" ");
    const lines: string[][] = [[]];
    let cur = "";
    words.forEach((w) => {
      const test = cur ? cur + " " + w : w;
      if (g.measureText(test).width > maxW && cur) {
        lines.push([w]);
        cur = w;
      } else {
        lines[lines.length - 1].push(w);
        cur = test;
      }
    });
    const lh = size * 1.3;
    const boxH = lines.length * lh + 26;
    const boxW = Math.max(...lines.map((l) => g.measureText(l.join(" ")).width)) + 70;
    const bx = W / 2 - boxW / 2;
    const by = H - 40 - boxH;
    g.fillStyle = cap.quote ? "rgba(40,20,70,0.72)" : "rgba(12,10,26,0.68)";
    g.beginPath();
    g.roundRect(bx, by, boxW, boxH, 22);
    g.fill();
    g.strokeStyle = cap.quote ? "rgba(255,210,120,0.8)" : "rgba(255,255,255,0.18)";
    g.lineWidth = 2;
    g.stroke();

    const total = words.length;
    const prog = clamp((t - cap.t0) / (cap.t1 - cap.t0 - 0.3)) * total;
    let wi = 0;
    lines.forEach((line, li) => {
      const lw = g.measureText(line.join(" ")).width;
      let x = W / 2 - lw / 2;
      const y = by + 13 + lh * (li + 0.5);
      line.forEach((w) => {
        const spoken = wi < prog;
        g.fillStyle = spoken ? (cap.quote ? "#ffe38a" : "#ffffff") : "rgba(255,255,255,0.55)";
        g.fillText(w, x, y);
        x += g.measureText(w + " ").width;
        wi++;
      });
    });
    g.restore();
  }
}
