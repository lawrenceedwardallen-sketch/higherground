# Roadmap

Each milestone ends with Law playtesting the build on his phone (GitHub Pages link in `README.md`). A milestone counts as done only when every "done when" item is true **and** Law has played it. Agents do one milestone per session (see `AGENTS.md`).

Status values: `not started`, `in progress`, `awaiting playtest`, `done`.

---

## M0: Repo setup (done)

- Prototype in `index.html`: dig and pour dirt, bucket limit, cave-ins, stone layer, goal flag, sound.
- `AGENTS.md`, `HANDOFF.md`, `ROADMAP.md`, design docs, decision log.
- The root `index.html` stays the approved build until Law approves a later milestone.

## M1: World, camera and engine structure (done, approved 2026-12-15)

Built by Codex, audited and fixed by Claude on 2026-12-15. Lives in `next/`.

Goal: a world bigger than the screen that stays smooth, plus code that later milestones can build on.

Done when:

- [x] Code split into ES modules under `next/src/` (for example: `sim.js`, `render.js`, `input.js`, `audio.js`, `ui.js`, `platform.js`, `main.js`), loaded from `index.html` with no build step.
- [x] The world is at least 3 screens wide and 2 screens tall at default zoom.
- [x] One finger always digs or pours. Two fingers pan; pinch zooms between about 0.5× and 3×. Edge arrows scroll sideways. Lifting one of two fingers never triggers a dig.
- [x] Desktop: mouse wheel zooms, right-drag or space-drag pans.
- [x] The world is split into chunks (about 32×32 or 64×64 cells). Chunks with nothing moving sleep and are skipped by the simulation; touching or changing a chunk wakes it and its neighbours.
- [x] A dev overlay (toggle with `?debug` in the URL) shows fps and the number of awake chunks.
- [x] Holds about 60 fps on a mid-range phone with the camera anywhere in the world.
- [x] `node tests/sim.test.mjs` runs headless and checks that dirt is conserved (pour then settle loses no grains) and that sleeping chunks wake when disturbed.
- [x] Everything the prototype did still works: dig, pour, bucket limit, cave-ins, stone, goal flag, sound.

## M2: Water and clay (done, approved 2026-12-15)

Built by Codex, audited and largely rewritten by Claude on 2026-12-15. Lives in `next/`.

Goal: the first material reactions, the heart of the game.

Done when:

- [x] Water: a new tool (bucket) pours water that flows, pools and spreads.
- [x] Reactions 1–3 from `docs/design-materials.md`: dirt + a little water becomes damp dirt (holds steeper slopes); more water makes clay (holds overhangs, doesn't slide); too much water makes mud (runny), which dries back to clay.
- [x] Each state is clearly different at a glance.
- [x] Water is gathered (dug from a pond or river) into its own carry limit, separate from dirt.
- [x] Tool switching stays one tap. Toolbar: Dig and Pour, plus an inventory row (dirt, clay, water) to choose what to pour.
- [x] Tests for each reaction.

## M3: Villagers and the first real level (awaiting playtest)

Delivered in two playtests: **M3a** walking villagers, **M3b** the storm, level flow and scoring.

Goal: give building a purpose.

Done when:

- [x] Villagers: simple walkers that walk on any surface, climb one- or two-cell steps, turn at walls, and react (cheer, flee water). (M3a: walking, climbing, falling, wary of water, swim back if they fall in, climb out when buried. Cheering comes with M3b.)
- [x] Level flow: calm untimed build phase, then a "Bring the storm" button, then the event, then the score screen, then retry or continue. (M3b: Try again replays the same site; Keep building closes the score.)
- [ ] A rainstorm event: rain falls as water, softens clay and erodes loose dirt.
- [x] When the storm starts, villagers head for the highest safe ground they can reach.
- [x] Stars: one for the minimum number sheltered, two for everyone, three for everyone plus the level's bonus condition. (M3b: one star for half, two for all, three for all and nobody got wet.)
- [x] Lost villagers puff away as small floating angels (quick, comic, no bodies). Causes so far: long falls, tiring out in water, trapped under stone.
- [ ] A ghost villager can preview the escape route before the storm.
- [x] Era 1 built from level data (`next/src/levels.js`): First Mound (height tutorial), The Meadow, Two Hollows, The Basin (survival), The Wolves (raid); then Free build. A dev Skip level button cycles through them.

## M4: Fire, adobe and brick (awaiting playtest)

Built 2026-12-15 in `next/`. Tests: `tests/fire.test.mjs`.

Done when:

- [x] Torch tool. Reactions 4–6: clay dries to adobe over time; clay or adobe plus fire becomes fired brick; too much fire cracks brick.
- [x] Fire spreads through grass and wood, leaves ash; water puts fire out as steam (reactions 10 and 12).
- [x] Rain softens adobe but not fired brick.
- [x] Tests for each reaction.

## M5: Progression and the free chapter (awaiting playtest)

Done when:

- [x] Save and load progress in the browser (localStorage, with try/catch).
- [x] Tool unlocks and carrying capacity per era (`ERAS` in `levels.js`). Tool levels (bigger shovel and so on) not yet.
- [x] The village population is shown (title screen): the sum of each level's best number saved.
- [x] Eras 1–2 playable start to finish, each ending with a raid (The Wolves, The Pack).
- [x] Simple title screen and level select.

## M6: Visual pass (awaiting playtest)

Done when:

- [x] Materials drawn with textures, not flat colours (grain, coursed brick, dressed stone joints, mortar joints, rubble, see-through glass).
- [x] Smooth edges on solid regions.
- [x] Simple lighting: dark earth inside holes and caves, a rim light on top edges. Warm sky gradient.
- [x] Parallax background layers (two hill layers).
- [ ] Still 60 fps: holds 60 headless unthrottled; about 2 fps lower than before under 4× throttling in storms. Check on Law's phone.

## M7: Stone and structural stability (awaiting playtest)

Built 2026-12-15 in `next/`. Tests: `tests/stone.test.mjs`. Stone-era levels are not built yet; try it in Free build.

Done when:

- [x] Pickaxe; stone can be cut (limestone comes with M9). Cut stone is laid as blocks.
- [x] Stability rule: each solid cell's support weakens with distance from the ground through its material; strength differs by material; unsupported regions break off. (Built on the existing reach rule; "overloaded" by weight is not modelled.)
- [x] Pieces that break off fall as solid pieces, then shatter partly into rubble on a long fall, or settle.
- [x] Earthquake event (Free build button for now).

## M8: Sandbox mode (awaiting playtest)

- [x] All materials unlimited, disasters on demand, optional villagers, no scoring. (Everything is unlocked in Sandbox for now; later it could follow story progress.)

## M9: Mortar, glass and the kiln (awaiting playtest)

Tests: `tests/mortar.test.mjs`.

- [x] Reactions 7–9: lime, mortar, glass. The kiln is built from bricks (charcoal skipped for now: the torch in a brick kiln is enough).
- [x] Lightning turns sand to glass.

## M10: Era raids (era 1 done early: The Wolves)

- [x] An attacker walker that walks and climbs toward the village (`next/src/raid.js`: wolves).
- [x] One raid level at the end of each era; defence by construction only (eras 1 to 5: The Wolves, The Pack, Wolf Winter, The Siege, The Horde).

## M11: Endless raid mode (not started)

- [ ] Waves with build phases between; score is waves survived.
- [ ] Attackers that dig through walls, last.

## M12: App release (not started)

- [ ] Wrap with Capacitor for iOS and Android.
- [ ] Platform layer implements ads (free version) and the premium unlock.
- [ ] Store builds and listings.
