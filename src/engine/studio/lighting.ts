import { DAY_CYCLE, GRADES, LIGHTING, resolveColor, type LightState } from "./library";
import { clamp, lerp, smoothstep } from "./math";

const COLOR_KEYS: (keyof LightState)[] = ["skyTop", "skyHorizon", "fogColor", "ambColor", "keyColor", "rimColor", "tint"];

const lerpColor = (a: number, b: number, u: number) => {
  const r = lerp((a >> 16) & 255, (b >> 16) & 255, u), g = lerp((a >> 8) & 255, (b >> 8) & 255, u), bl = lerp(a & 255, b & 255, u);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
};

export function blendState(a: LightState, b: LightState, u: number): LightState {
  const out = { ...a } as LightState;
  (Object.keys(a) as (keyof LightState)[]).forEach((k) => {
    (out as unknown as Record<string, number>)[k] = COLOR_KEYS.includes(k) ? lerpColor(a[k], b[k], u) : lerp(a[k], b[k], u);
  });
  return out;
}

/** Day/night cycle: continuous light state for an hour of day (0-24). */
export function hourState(h: number): LightState {
  h = ((h % 24) + 24) % 24;
  for (let i = 0; i < DAY_CYCLE.length - 1; i++) {
    const [h0, p0] = DAY_CYCLE[i], [h1, p1] = DAY_CYCLE[i + 1];
    if (h >= h0 && h <= h1) return blendState(LIGHTING[p0].state, LIGHTING[p1].state, smoothstep(clamp((h - h0) / (h1 - h0))));
  }
  return LIGHTING.daylight.state;
}

/** Apply user overrides (partial numeric/color fields) to a state. */
export function overrideState(base: LightState, o: Record<string, unknown>): LightState {
  const s = { ...base } as LightState;
  for (const [k, v] of Object.entries(o)) {
    if (!(k in base)) continue;
    const key = k as keyof LightState;
    if (COLOR_KEYS.includes(key)) {
      const c = resolveColor(v);
      if (c !== undefined) (s as unknown as Record<string, number>)[k] = c;
    } else if (typeof v === "number") (s as unknown as Record<string, number>)[k] = v;
  }
  return s;
}

export function applyGrade(s: LightState, grade: string | undefined): LightState {
  if (!grade || grade === "cinematic" || !GRADES[grade]) return s;
  return { ...s, ...GRADES[grade].over };
}

export const LIGHT_FIELDS = Object.keys(LIGHTING.daylight.state);
