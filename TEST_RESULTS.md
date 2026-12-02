# TEST_RESULTS (executed in sandbox: Node 20, headless Chromium + SwiftShader WebGL, ffmpeg 7)

## Unit/data tests (npx tsx tests/engine.test.ts)
```
PASS  validate 01_simple.json  — 1 scene(s), 6.6s, 198 frames, 1280x720@30
PASS  validate 02_three_characters.json  — 1 scene(s), 9s, 270 frames, 1280x720@30
PASS  validate 03_custom_character.json  — 1 scene(s), 8s, 240 frames, 1280x720@30
PASS  validate 04_custom_animation.json  — 1 scene(s), 9s, 270 frames, 1280x720@30
PASS  validate 05_camera_sequence.json  — 1 scene(s), 20s, 600 frames, 1280x720@30
PASS  validate 06_dynamic_lighting.json  — 1 scene(s), 12s, 360 frames, 1280x720@30
PASS  validate 07_multi_scene_story.json  — 3 scene(s), 26s, 780 frames, 1280x720@30
PASS  validate 08_film_60s.json  — 5 scene(s), 60s, 1800 frames, 1920x1080@30
PASS  T2 three actors move simultaneously at t=2  — speeds ann=1.46 bob=1.33 kid=3.33
PASS  T2 different poses at same instant  — ann.armR.z=127° bob.armR.z=35° kid.armL.z=-3°
PASS  T2 ann arrived at target  — [-1,3]
PASS  T4 hero turns slowly 0->180°  — yaw@1.5=0 @2.9=90 @4.3=180
PASS  T4 two steps backward (toward +z) while still facing away  — dz=1.50
PASS  T4 head snaps toward noise  — head.y=35°
PASS  T4 character ends lying on back  — body.x=-88° offset.y=0.55
PASS  T4 scared face  — tilt=1.00
PASS  T5 camera finite over all frames
PASS  T5 6 shots, smooth motion between cuts  — shots=establishing>crane_down>tracking_shot>over_shoulder>orbit>path maxStep/0.05s=1.67 cuts=3
PASS  T6 time-of-day sweep changes lighting  — key 2.75->2.80 stars 0.00->1.00 practical 0.00->1.00
PASS  T7 3 scenes with sequential timing  — scene starts=0,8,17 total=26
PASS  T7 beats expanded into actions/shots  — shots=wide>dolly_in>close_up stranger.segs=2
PASS  T7 no compile issues  — []
PASS  T7 beat override: camera.zoom 1.3 applied to dolly shot  — fov=27.7
PASS  T8 60 s film compiles  — duration=60s frames=1800 issues=0
PASS  T9 10-minute project validates & compiles  — 40 scenes, 600s, 18000 frames, source JSON 14.1 KB, compile 30 ms, heap +0.9 MB
PASS  T9 random-access evaluation of frames across 10 min (no state)

--- sample validation output for a broken project ---
  ✗ characters[0].template: unknown character template "survivr"  → did you mean "survivor"?
  ✗ scenes[0].environment: unknown environment "dark_forst"  → did you mean "dark_forest"?
  ✗ scenes[0].lighting: unknown lighting preset "moonlite"  → available: daylight, overcast, golden_hour, dawn, dusk, moonlight, night_street, neon_night, horror_red, interior_warm, hospital_cold, firelight, noir, storm, foggy_morning
  ✗ scenes[0].actors[0].character: unknown character "hreo"  → did you mean "hero"?
  ✗ scenes[0].actors[0].actions[0].do: unknown action "wlak"  → did you mean "walk"?
  ✗ scenes[0].actors[0].actions[1]: "walk" needs one of: to, path, dist  → e.g. {"do":"walk","to":[5,0]} or "walk 3 dist=6"
  ✗ scenes[0].actors[0].actions[2]: unknown character "nobody"
  ✗ scenes[0].actors[0].actions[3].joints.hed: unknown joint "hed"  → joints: body, torso, head, armL, armR, legL, legR, hip, offset
  ✗ scenes[0].camera[0].preset: unknown camera preset "dolly_inn"  → did you mean "dolly_in"?
PASS  Validation reports >=7 precise errors with suggestions  — 9 errors

27 passed, 0 failed
```

## Evidence files
- evidence/01_simple_1.png
- evidence/01_simple_3.png
- evidence/01_simple_4.png
- evidence/02_three_characters_3p5.png
- evidence/03_custom_character_2p5.png
- evidence/04_custom_animation_2p5.png
- evidence/04_custom_animation_3p5.png
- evidence/04_custom_animation_5.png
- evidence/04_custom_animation_7p4.png
- evidence/04_custom_animation_8p5.png
- evidence/05_camera_sequence_8.png
- evidence/06_dynamic_lighting_10.png
- evidence/06_dynamic_lighting_3.png
- evidence/07_multi_scene_story_20.png
- evidence/film60_t20.png
- evidence/film60_t37.png
- evidence/film60_t5.png
- evidence/film60_t50.png
- evidence/test10_9x16_frame.png

## Videos (offline CLI renderer)
- out/test10_16x9.mp4 (480x270) and out/test10_9x16.mp4 (324x576): H.264+AAC, 9.02 s (TEST 10)
- out/film_60s.mp4: 60 s, 5 scenes, 8 presets (TEST 8); rendered in 15 s segments with resume verified (segment 1 skipped after crash fix)
- TEST 9: tests/longform.mjs rendered sampled frames across a generated 40-scene/600 s/18000-frame project: textures flat at 55, <=2 environments resident, heap 15->65 MB; the CLI renders one frame at a time in segments, so memory is independent of length. A full 10-minute render was NOT run (≈1 h on SwiftShader).
