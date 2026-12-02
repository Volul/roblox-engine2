import type { ProjectJSON, SceneDef } from "../engine/studio/schema";

/**
 * Programmatic generator for a LONG project (default 10 minutes). It emits only compact JSON (presets + params),
 * demonstrating that the engine handles 10+ min videos: scenes are compiled to tiny timelines and built lazily at render time.
 */
export function makeLongProject(minutes = 10, resolution = "1280x720", fps = 30): ProjectJSON {
  const envs: Array<[string, string]> = [["dark_forest", "moonlight"], ["city_street", "night_street"], ["park", "golden_hour"], ["suburb", "dusk"], ["meadow", "dawn"], ["forest", "daylight"], ["living_room", "interior_warm"], ["hospital_corridor", "hospital_cold"]];
  const beats = ["cinematic_walk", "scary_reveal", "emotional_conversation", "dramatic_entrance", "chase_sequence", "action_fight", "slow_motion_reveal", "character_death"];
  const scenes: SceneDef[] = [];
  const per = 15, n = Math.ceil((minutes * 60) / per);
  for (let i = 0; i < n; i++) {
    const [env, light] = envs[i % envs.length];
    const b = beats[i % beats.length];
    scenes.push({
      id: `scene_${i + 1}`, environment: env, lighting: light, duration: per, music: ["ambient", "tension", "sad", "hopeful", "action"][i % 5],
      weather: i % 6 === 1 ? "rain" : i % 7 === 3 ? "snow" : "clear",
      actors: [{ character: "hero", at: [-6, 2], face: 90 }, { character: i % 2 ? "stranger" : "kid", at: [6, 0], face: -90 }],
      beats: [{ preset: b, target: "hero", with: i % 2 ? "stranger" : "kid", dur: per - 1 }],
      narration: [{ t: 1, text: `Chapter ${i + 1}: ${b.replace(/_/g, " ")}.` }],
    });
  }
  return {
    project: { title: `Long Form ${minutes} min`, resolution, fps, style: { transition: "fade" } },
    characters: [{ id: "hero", template: "survivor" }, { id: "stranger", template: "stranger" }, { id: "kid", template: "child" }],
    scenes,
  };
}
