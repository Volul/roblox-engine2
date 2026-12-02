# PROJECT_STATUS

## Phase: 9 (integration) — core complete, see limitations

### Phase 1 audit (existing repo Volul/roblox-engine, ~4.5k LOC)
| File | Verdict |
|---|---|
| `engine/character.ts` | **Preserved + extended** (backward compatible): proportions, head shape, jacket/coat/belt, 4 new hairs, 4 new hats, 7 accessories, 8 held items, parametric face (`FaceParams`, `setFace`), `hipY`. Legacy `animate()`/`Expr` untouched. |
| `engine/world.ts` | **Preserved**; builders exported (`house, tree, makeLamp, makeBench, makeWell, B, cyl`) and reused by the new environment system. |
| `engine/story.ts`, `timeline.ts`, `movie.ts`, `audio.ts`, `MoviePlayer`, `CharacterLab` | **Preserved untouched** (hardcoded 60 s film = "Original Film" tab, Character Lab tab). They are the *legacy* path; the new engine does not depend on them except `character.ts`/`world.ts`. |
| `App.tsx` | **Refactored**: new default tab "Studio"; old tabs kept. |
| `engine/studio/*` | **New** data-driven engine (below). |

### Architecture (`src/engine/studio/`)
`schema.ts` JSON types · `library.ts` data registry (templates, outfits, lighting, camera presets, primitives, macros, effects) · `beats.ts` Level-1 scene presets ·
`validate.ts` · `compile.ts` (interpreter: inheritance, macro/preset expansion, movement simulation, camera/lighting/fx/sfx timelines) ·
`animation.ts` (27-channel layered pose blending, gait synced to distance, look-at/reach IK, oscillators, keyframes, face) · `camera.ts` · `environment.ts` · `particles.ts` (deterministic fx + rain/snow) ·
`runtime.ts` (`Studio.renderFrame(t)` pure function of t; bloom, DOF, grade, transitions, captions) · `audio.ts` (offline chunked synth) · `exporter.ts` (WebCodecs MP4) · `capabilities.ts` · `api.ts` (`window.engine`).
Tools: `tools/render.mjs` (offline, resumable CLI), `tools/mcp-server.mjs` (MCP), `tools/serve.mjs`.

### Implemented & verified
JSON schema + validator with did-you-mean · 8 scene presets · ~35 action macros · 20 primitives · layering/blending/IK/procedural/keyframes · 18 character templates (+11 legacy) · 15 outfits ·
27 camera presets with easing/blend/DOF/rack-focus/shake/custom path · 15 environments · ~32 props · 15 lighting presets + day/night cycle + timelines + 6 grades · rain/snow/fog/wind/lightning ·
fire/smoke/sparks/dust/explosion/embers/steam/magic/fireflies + screen fx · offline audio (music moods, ~20 SFX, ambience, narration clips) · UI · API · MCP · CLI render.

### Tests (see TEST_RESULTS.md for evidence)
All 10 required tests executed. `tests/engine.test.ts`: 27/27 pass. Real WebGL frames rendered headlessly; real MP4s produced (16:9, 9:16, 60 s film).

### Known limitations (honest)
* Characters are the blocky Roblox-style rig (1 rigid segment per limb: no elbows/knees). Crouch/sneak shorten the legs instead of bending knees. Arm IK is aim-at (1 bone). **Imported rigs (GLTF) are NOT implemented** — extension point: `makeCharacter` returns a `Character` interface; a GLTF adapter must provide the same joint groups.
* No 3840x2160 testing here (sandbox is CPU/SwiftShader); code path is resolution-agnostic. Software WebGL ≈ 3–4 fps at 480x270; a GPU is far faster.
* Browser WebCodecs export could not be exercised in the sandbox's headless Chromium (no H.264 encoder); verified compile/typecheck only. The CLI/ffmpeg path was run end-to-end.
* Narration audio needs supplied audio files; no offline TTS. Music/SFX are synthesized (functional, not studio quality).
* No scene cross-dissolve (dip-to-black/white/flash only). Only 3 practical point lights are active at once (nearest to focus).
* Camera does not avoid walls/props. Characters do not collide.
* Environments are procedural low-poly; "village" does not reuse the original film's town in full.
* Heap grows slowly (~15→65 MB over 40 scenes, GC noise); GPU resources stay flat.

### Next steps
1. GLTF/Mixamo import adapter (rig mapping table → joint channels). 2. Cross-dissolve transitions (render-to-texture A/B). 3. Elbow/knee 2-bone IK on a new character rig. 4. Optional TTS provider hook producing `audio` files. 5. Ship `render.mjs` dependencies in package.json (`playwright`).
