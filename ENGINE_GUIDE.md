# Cinematic Animation Engine — Guide

The AI writes **compact JSON**; the engine validates, animates, films and exports it. No Three.js code is needed for ordinary scenes.

```
AI  ──JSON──▶  validate (src/engine/studio/validate.ts)
               compile  (compile.ts: inheritance, presets→primitives, movement sim)
               runtime  (runtime.ts: deterministic renderFrame(t) → canvas)
               render   (tools/render.mjs offline → MP4, or exporter.ts WebCodecs in browser)
```

## 3 levels of detail (token efficiency)
1. **Presets** – `{"preset":"scary_reveal","target":"stranger","with":"hero"}` expands to actions + camera + fx + sfx + music.
   Scene presets: `scary_reveal dramatic_entrance cinematic_walk emotional_conversation chase_sequence action_fight character_death slow_motion_reveal`.
   Action macros: `wave cheer shrug nod look_around hear_noise flinch scared_backstep stumble fall_back collapse getup sit crouch punch kick block dodge cough shiver laugh cry …`
2. **Configuration** – override anything: `{"preset":"scary_reveal","target":"stranger","camera":{"zoom":1.4,"duration":3},"lighting":"moonlight"}`.
   Camera overrides (`zoom, dof, shake, blend, focus`) hit every shot of the preset; other keys (`preset, duration, angle, dist…`) hit the main shot; `camera:{shots:[…]}` replaces it entirely.
3. **Custom** – primitives (`walk run step turn jump pose lean shift look reach osc keys expr face talk hold`), joint rotations in degrees
   (`body torso head armL armR legL legR`, `hip`/`offset` translations), keyframes with easing/bezier, layers (`layer`, `w`, `in`, `out`, `add`, `hold`),
   custom camera `path`, lighting fields, `library.animations` (define a macro once, reuse by name).

### Shorthand
`"walk 3 to=5,2"` = `{do:"walk",dur:3,to:[5,2]}` · `"@2.5 turn to=180"` start time · `par` concurrent · `hold` keep pose. Camera: `"close_up 3 target=hero zoom=1.2"`.

### Inheritance
`project.style` (lighting, environment, grade, music, transition, captions) → scene → actor → action; `project.defaults` for all actions.
Characters are defined once (`characters`) and are identical in every scene.

### Timing
Per actor: actions run sequentially unless `t` (absolute scene seconds) or `par`. Different actors are concurrent. Scenes run in order; scene `duration` optional (auto).

## Minimal example
```json
{"project":{"title":"Hi","resolution":"1920x1080","fps":30},
 "characters":[{"id":"hero","template":"survivor","appearance":{"outfit":"dark_jacket","hat":"cap"}}],
 "scenes":[{"environment":"dark_forest","lighting":"moonlight",
   "actors":[{"character":"hero","at":[-8,0],"face":90}],
   "beats":[{"preset":"cinematic_walk","target":"hero","to":[8,0],"dur":8}]}]}
```

## Discovery & validation (for AIs)
* Browser console: `engine.capabilities([section])`, `engine.digest()` (≈1.5k tokens), `engine.validate(json)`, `engine.preview(json,t)`, `engine.render(json)`.
* MCP: `node --import tsx tools/mcp-server.mjs` → tools `get_capabilities get_digest validate_project list_examples get_example render_video`.
* Validation errors carry `path`, `message`, `hint` ("did you mean …").

## Rendering
* **UI**: Studio tab → *Render MP4* (WebCodecs H.264/AAC; Chrome/Edge; long films stream to a file picked with the File System Access API).
* **CLI (recommended for long films, resumable)**:
  `npm run build && node tools/render.mjs project.json out.mp4 [--scale 1] [--fps 30] [--res 1080x1920] [--segment 20] [--no-audio]`
  Needs `playwright` (+chromium) and `ffmpeg` (or `FFMPEG=/path`). Frames are rendered one at a time (flat memory), in resumable segments; re-run the same command after a crash to resume.
* 16:9 and 9:16: set `project.resolution` (`1920x1080`, `3840x2160`, `1080x1920`, …) or use `--res`.

## Narration
Lines with `text` become captions and (with `who`) lip-flap animation. For *audible* narration in exported video give each line an `audio` URL (wav/mp3 or data: URI); it is mixed into the soundtrack. (No offline TTS is bundled — browser `speechSynthesis` cannot be captured.)

## Coordinates
x right, y up, +z toward the default camera. Heading degrees: 0 = +z, 90 = +x. A character is ~3 units tall.

## Tests
`npx tsx tests/engine.test.ts` (data/animation/camera), `node tests/browser.mjs`, `node tests/longform.mjs` (need chromium; see PROJECT_STATUS.md).
