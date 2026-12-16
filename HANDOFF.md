# Handoff

Update this file at the end of every session. The next session may be a different agent with no memory of yours.

## Last session

- **Date:** 2026-12-15
- **Agent:** Claude
- **Work:** approved M1 and M2 (promoted `next/` to the root), then M3a, M3b, M3c, era 1, M4 and **M7 (stone)**, all awaiting Law's playtest.

## State of the game

- **Approved** (root): M1 and M2: big world, camera and arrows, inventory, 1:1 clay, cave-ins, smoothed look, living water.
- **In progress** (`next/`): M3a. Eight villagers (`next/src/villagers.js`) wander the terrain: walk, pause, climb steps up to 2 cells, turn at taller walls, walk off drops and fall, avoid water (if they fall in, they float and paddle back), and dig their way out when buried (upward, tossing each cell aside; stone traps them). Body is 4 cells tall. They look before stepping: no drops over 6 cells, never into water. Digging out runs at 5 cells a second, throwing dirt 5 to 12 cells down the lower side. Losses: a fall over 24 cells (only when ground gives way), swimming over 10 s with no shore, or 5 s trapped under stone; each becomes a puff, a harp chime and an angel that floats away. Count and losses shown under the title.

## Also built this session: M3b, the storm (awaiting playtest)

- `next/src/storm.js`: "Bring the storm" starts 30 s of heavy rain (12 drops a tick, raised 4x at Law's request; an untouched site floods about 45 cells deep) (drops are particles that land as water cells). Then it waits for the water to settle and swimmers to finish (4 s, at most 14 s) and scores: 1 star for half sheltered, 2 for all, 3 for all and nobody got wet.
- Ground soaks only `SOAK_DEPTH` = 4 cells deep; beyond that it's saturated, so rain pools and floods low ground.
- Villagers run for the higher side every so often during the storm and stay put on a high point.
- Try again replays the same site (seeded world and villagers). The goal flag is gone.
- Untouched site at 4x rain: 0 of 8 sheltered. 60 fps throughout.
- Parked for later: lightning striking water and frying swimmers.
- **Leaky clay:** water pressing on clay seeps through into air on the other side (`leakThroughClay`, sampled 2,000 random cells a step so sleeping water still leaks); thicker clay leaks slower. Sealed domes now buy time, not immunity.
- **Real-time clock:** the sim steps on elapsed time (180/s, villagers and storm 60/s, max 6 catch-up steps a frame). Performance work: supported-ground fast path, chunk repaints limited to the visible area and about 7 ms a frame (zoomed-out views catch up faster), reused paint buffers, rain wakes only its own chunk.

## Also built this session: M3c, the era-1 levels (awaiting playtest)

- `next/src/levels.js`: three hand-made levels as data, then Free build. Ground is a smooth curve through points; ponds and villager groups are placed by fraction of the world width.
- Rain per level (measured flood over the villagers with nothing built): The Meadow 2.5 drops a tick for 25 s (about 9 cells deep), Two Hollows 4 for 30 s (about 21, over the 16-cell hill), The Basin 4.5 for 30 s (about 30; walls are 34). Small rate changes make big flood changes because the whole valley drains into the low ground. Use `/tmp`-style headless runs of `createWorld` + `stepStorm` to retune.
- Untouched results: Meadow 2 of 6, Basin 0 of 8. A 16-cell mound wins the Meadow (6 of 6 in a headless test).
- One star unlocks the next level (Next level button on the score screen); progress and best stars are saved in localStorage under `higherground.progress`. The Restart button restarts the level (a new random site in Free build).

## Also built this session: the full era 1 run (awaiting playtest)

Each era now runs height tutorial → survival levels → raid (see `docs/design-modes.md`, "How each era is built"). Era 1:

1. **First Mound** (height): build a mound to the flag; held for a second wins 3 stars. No storm button.
2. **The Meadow**, 3. **Two Hollows**, 4. **The Basin** (survival, as before).
5. **The Wolves** (raid, `next/src/raid.js`): 6 wolves, one every 4 s, from dens 18% in from each edge (inside the ponds, so the ponds don't block them). Wolves climb 2-cell steps, jump down at most 6, never enter water, chase the nearest villager, carry one off on contact (an angel) and go home; after 12 s without a way in they give up. Villagers huddle during raids. Stars: half safe, all safe, all safe and no wolf ever within 15 cells. Untouched: 0 of 6.

Then Free build. The **Skip level ›** button under the level name is a dev tool, always on; it cycles through all levels and wraps.

World state that levels set (villagers, wolves, flags, storm/raid flags) is reset in `createWorld`, because the game reuses the world object between levels.

## Also built this session: M4, fire, adobe and brick (awaiting playtest)

- New materials in `sim.js`: ADOBE, BRICK, CRACKED, FIRE, ASH, STEAM, plus a per-cell `heat` array and a `hot` set of cells that are cooling.
- Clay exposed to air (and not touching water) dries to adobe in about 40 s; adobe touching water softens back to clay in about 10 s. Rates are per step and scaled by world size, so small test worlds behave the same.
- **Torch** tool (third tool button, radius 3): adds heat. Clay or adobe fires to brick at 90 heat (about 0.6 s held), brick cracks at 230 (about 1.5 s). Heated cells glow orange to yellow and cool slowly. The torch also lights grass and boils water.
- Reach: clay 8, adobe 10, brick 16, cracked 4. Brick doesn't absorb, leak or soften and the shovel can't dig it; cracked brick leaks like clay and digs as rubble.
- Fire spreads fast along grass (a whole field in a second or two), bakes clay beside it, and burns out to ash; water puts it out as steam that rises and fades.
- Brick is drawn as coursed brickwork with staggered joints; flames are drawn per frame on top.
- Villagers and wolves ignore fire for now.

## Also built this session: M7, stone (awaiting playtest)

- New materials in `sim.js`: BLOCK (cut stone) and RUBBLE. New helpers `isRigid`, `isHard`, `pick`, `placeBlock`, `seedRock`, `quakeScan`; new world arrays `stamp` and `fallen`, flags `quake` and `shaking`. New module `next/src/quake.js`.
- **Pick** (fourth tool button, key K): one hard cell every other frame, nearest the aim first. Stone and cut stone go into the **Stone** count (fourth inventory slot, key 4); brick and cracked brick break into dirt. On soft ground it says to use the shovel.
- **Pour stone** lays a 4×2 block (8 stone) on a fixed grid, only into empty space. A ghost outline shows where the block will go. Each block has its own shade, and the renderer draws joints wherever shades differ, so joints survive falling.
- **Rigid pieces** (`settleRigid`): when a stone, cut-stone, brick or adobe cell has nothing under it or fails its reach, the connected rigid cells around it are worked out together with a bucket search from real support (up free, sideways +1). Cells standing on settled ground are anchors and aren't explored, so bedrock never gets searched. Everything past its reach falls one cell a step as a piece. Landing after 12+ cells shatters some of it.
- Reach: cut stone 24, natural stone 40 (natural stone used to never fall; now it does when undercut far enough).
- **Earthquake** button under the storm button, Free build only, build phase only. 6 s: screen shake, deep rumble, reaches drop to 45% at once (`world.shaking`), with a scan every quarter second to wake anything now past its reach.
- Free build sites have two stone outcrops (`rocks` in level data); the Free build hint now points at the Pick and the Earthquake. Hints no longer linger from the previous level.
- Toolbar: tools are 70 px wide to fit four; Restart is now a round icon button.
- Villagers can't dig out through stone, cut stone or brick.
- Test fix: `fire.test.mjs` used floating stone cells as walls, which now fall; they stand on the floor now.

## Also built this session: fire hurts, walls stop it

- `nearFire` and `fireAhead` in `sim.js`. Villagers touched by fire become angels (cause 'fire'); wolves touched by fire vanish in a smoke puff (`world.puffs`, drawn by `drawPuffs`). Villagers turn back from fire 3 cells ahead, wolves 2.
- Grass only catches if it touches open air (`exposed`); fire itself doesn't count as air, so fire can't creep under a wall's edge. Any wall on the grass stops a wildfire.
- Tests in `tests/fire.test.mjs`.

## Also built this session: earthquakes with consequences

- Law's video: tall 4-wide piers shrugged off a quake. Now `quakeScan` (every 15 ticks while shaking) also breaks over-tall built columns (`SLENDER` ratios per material, chance `QUAKE_BREAK` per scan), wakes open loose ground so it slumps (`fall()` slides grains two cells out while shaking), and `debris()` (rubble, ash) no longer holds up rigid pieces, which sink through it.
- `crushedAt` in `sim.js`: a rigid cell that has fallen 3+ cells inside a villager's or wolf's body kills it (angel cause 'crushed'; wolves puff).
- Measured in the browser with three 4-wide piers (24 to 40 tall) and a deck over 8 villagers: piers shook down to about 20, the deck fell, 4 villagers lost.
- Tests in `tests/stone.test.mjs`.

## Also built this session: lightning storms

- `sim.js`: `columnTop`, `strikeTarget` (tallest within `LIGHTNING_REACH` 24, creatures by head height), `lightning` (ground effects; returns the connected water set), `LIGHTNING_KILL` 2.
- `storm.js`: `createStorm(rate, seconds, bolts)`; `strike()` marks villagers `struck` (lost as 'lightning' in `villagers.js`) and wolves gone with a puff; `storm.flashes` drive the drawing. No strikes in the first 2 s.
- `render.js`: `drawLightning` (seeded jagged bolt with a fork, sky flash drawn under the bolt). `audio.js`: `thunder()`. Main plays thunder and a buzz on each new strike.
- Free build: **Lightning storm** button (`LIGHTNING_STORM` in `levels.js`: 0.8 rain, 30 s, 0.5 bolts a second). The timer reads "Lightning · Ns".
- Measured on a Free build site: untouched 8/8 one run and 3/8 the next (luck); with three 45-tall stone spires around the village, 8/8 and 7/8.
- Tests: `tests/lightning.test.mjs`.

## Also built this session: lightning difficulty knobs

- `createStorm(rate, seconds, bolts, weather)`; the weather knobs are documented above it in `storm.js`. Levels set `bolts` and `weather` beside `rain` and `seconds`; `main.js` passes them through.
- Storm cell (`storm.cloud`, `cloudSpan`): drawn as a dark cloud bank at the top of the view, lit by strikes; a small cloud icon at the screen edge points to it when it's off screen.
- `onWetGround` in `sim.js`; fork uses `strikeTarget(..., avoid)`; `fireWeather` in `stepFire` applies `world.wind` and `world.dry` (set at storm start, reset when it's scored).
- Free build: the Lightning button cycles gentle, wild, brutal (`LIGHTNING_PRESETS`); its label says which comes next.
- Wading fix in `villagers.js` (see the decision log).
- Balance harness idea: a headless run of `createWorld` + `spawnGroups` + `stepStorm` with a seeded rng, with and without rods; numbers in the decision log.
- Tests: `tests/lightning.test.mjs` (cell, wet ground, fork, wind and dry, reach), `tests/villagers.test.mjs` (wading).

## Also built this session (Law: "do all that stuff"): the full batch

Law asked for everything at once, so this session broke the one-milestone rule at his request; each piece was pushed separately and `main` played after each.

- **Wading fix, then a regression fix:** wading first measured only water below the feet, so villagers survived deep floods standing on the bottom (pushed in zl, fixed in zm with a test).
- **Era 2 (clay), 5 levels.** **Game shell (M5):** title screen, level select by era, era unlocks (`ERAS` in `levels.js`), village population, Menu button. **Mortar and glass (M9):** limestone, lime, paste, mortar binding (`world.bound`), sand, kiln glass, lightning glass; `tests/mortar.test.mjs`. **Eras 3 to 5, 15 levels**, with `goal.materials` and `weather.quakeAt`. **Sandbox (M8):** `SANDBOX` and `SANDBOX_DISASTERS` in `levels.js`, `world.unlimited`. **Visual pass (M6):** caves, transparent sky, parallax hills.
- Story is now 25 levels (eras 1 to 5). Eras 6 (mortar) and 7 (glass) have unlocks defined but no levels yet.
- **Tuning harness** (not in the repo; worth adding as `tools/`): headless runs of each level with and without a "decent player" build, using `createWorld`, `spawnGroups`, `stepStorm`/`stepRaid`, a seeded rng, and builds made with `setCell`. Numbers are in the decision log. Lessons: a mound in a narrow valley raises the flood by displacement; brick domes hold water but can't span past brick's reach; harness builds must not bury villagers.
- **Test runner:** run every suite and stop on failure (a plain `for` loop piped to `grep` hid a failing test once this session):
  `for t in tests/*.test.mjs; do node $t || exit 1; done`

## Also built this session: direction change and the Build Lab

Law: "we built a sand game with villagers"; building should be the core. Agreed plan (not built yet beyond the lab): rescued villagers go to a homeworld where you build them houses; housed villagers gate level unlocks. Open calls for Law: where homeworld materials come from, weather at home, whether levels keep stars.

- **Build Lab** (`next/src/lab.js`, title screen button): `shapeCells(shape, a, b)` for wall, box, room and erase on a `LAB.unit` grid; `build`, `erase`, `undo`. Main tracks the drag (`labDrag`), cancels it if `input.getGestureCount()` changes (a pinch or pan), and draws a preview (`drawGhost` in `render.js`). Lab UI is `#labMats` and `#labTools`, shown with `body.lab`; Undo, Clear all and Test ▾ (the sandbox disasters) at top right.
- **DOOR** material in `sim.js`: rigid, reach like brick, villagers pass (`solidAt` and `bodyClear` in `villagers.js` ignore it), wolves don't.
- Tests: `tests/lab.test.mjs`.

## Also built: Build Lab feel pass

- `main.js`: `labPending` (the shape waiting to be built) and `labDrag` (modes new, a, b, move; relative movement; tap under `LAB.tap` px builds). ✓/✕ bar `#labPending`. Debug: `window.__hg.lab`.
- `lab.js`: `house`, `stairs`, `bridge` shapes (take the material, for pier spacing), `weakCells` (red preview), `fireAll`, `snapPoint`.
- Test harness lesson: read the camera back after setting it (the game clamps it), and keep touches on screen (about 150 cells fit across at default zoom on a Pixel 7); touches near the left and right edges hit the scroll arrows.

## Also built: platforms, back walls, the homeworld and its payoff

- **Platforms** (`PLATFORM` in `sim.js`): villagers (`villagers.js`: `passable`, `groundAt`, `v.dropping`, `v.climb`, `v.flight`) stand on them from above, walk through, climb a flight or pass it, drop through short drops. Lab material "Plank"; platform stairs are open flights with posts.
- **Back walls** (`world.back`, `setBack`): drawn behind empty cells; Lab material "Back" (wood look); the House tool paints its own inside.
- **Houses** (`houses.js`, `findHouses`): air rooms with back wall throughout, a door, 24+ cells; capacity 1 per 30 cells; tier by wall material. Badges drawn by `drawHouses`.
- **Home** (`home.js`; `HOME` level in `levels.js`; `HOME_INDEX` in `main.js`): saved to localStorage `higherground.home` (run-length encoded cells and back walls, stock, props). Stockpile spending and erase refunds (`stockKey`, `refundKey`), undo reverses them. `settleVillagers` fills houses (residents leashed inside: `v.leash`) and camps the rest on open ground. `tendHome` (every half second): recounts residents, re-settles when houses change, furnishes and plants (`tendVillage`, `pruneProps`), saves every 3 s when dirty.
- **Payoff**: `houseHappiness`, `villageHappiness`, `delivery` in `home.js`; `progress.home` ({ housed, total, happiness }) and `progress.delivery` (waiting to be collected at home) in the progress save; `ERA_HOUSED` and `housedNeeded` in `levels.js`; `levelOpen` in `main.js` gates story levels; results show what was sent and offer Go home.
- Tests: `tests/houses.test.mjs`, `tests/home.test.mjs`, more in `tests/lab.test.mjs`.

## Tower prototype (2026-12-16)

`next/tower/` (logic `tower.js`, tested in `tests/tower.test.mjs`; UI `main.js`). Live: /higherground/next/tower/. Law is weighing a bigger direction: play as a character, rising sea levels forcing the tower upward, narrative missions, quiet post-apocalyptic world, fallout-shelter home base. The tower prototype tests the home-base feel for that.

Art pass t2 (after Law's concept art, kept in `next/tower/art/`: `backdrop1-3.jpg` are his three panorama strips (town, city, storm), `ref-character.png` and `ref-tower.png` are references). Layout is now two wide columns either side of a ladder shaft, on a concrete base in open water with a dock (the only way in or out). Drawn in code: timber frame, pendant lamps, rooftop pergola and planters, rain barrel, hooded villagers (the lead: olive parka, yellow boots, red pack), live water with the tower's reflection, mist, and a time-of-day tint with additive lamplight.

Performance (t3): the sky and backdrop, the tower and its reflection are cached in offscreen layers (`paintLayer` in `main.js`) and redraw only when the camera or the rooms change; the reflection is drawn from its cache in 5 px bands for ripples. Measured on an emulated Pixel 7 at 4x CPU throttle: 1 fps before, 46 fps after. Art prompts for Law's ChatGPT pass are in his Claude doc "Higher Ground art prompts".

## Next (before the tower)

Law plays the loop: Home → build houses → story levels → deliveries → better homes. Open: balance of start stock, delivery size and era gates; whether residents should walk out and about (they stay in their house now); weather at home (peaceful for now); moving villagers in by walking rather than appearing; furniture you place yourself. Then: the homeworld (saved map, houses detected as rooms with a door, villagers move in), then gate eras on housed villagers.

Older: Law playtests everything on `next/`: the title screen, eras 1 to 5, Sandbox, Free build (stone, mortar, glass, quakes, lightning). Check frame rate in storms on his phone after the visual pass. Then: eras 6 and 7 levels (mortar, glass), endless raid (M11), app wrap (M12). Next options: stone-era levels with quakes, mortar and lime (M9), or M5 (progression, title screen).

Older note: Law playtests era 1 and M4. Open questions: should fire hurt villagers? Should wildfire be this fast? Era 2 levels (clay) and era 3/4 levels for adobe and brick. Then M4 (fire, adobe, brick). Open: rain erosion of loose dirt; lightning (parked).

## What this session changed

- Moved Codex's build from `preview/m1/` to `next/` (the old link redirects). M2 had been built inside the M1 folder, so there is no separate M1-only build.
- **Touch aim:** the tool acts above the finger. A ring marks the spot and a 48 px line runs from the ring's bottom edge to the fingertip. The old fixed 60 px offset failed when zoomed in: the ring grew until it touched the finger. A magnifier bubble was tried and Law rejected it.
- **Stretched screen (the real cursor bug):** the canvas was drawn at `innerHeight` but displayed at `100vh`. In phone browsers the address bar makes these differ, so the whole picture was stretched downward and the cursor appeared about 50 px below the finger. The canvas is now sized from its real on-screen box. The root prototype has the same flaw; it only looked right inside the Claude app.
- **Cache-busting:** phones were running cached old code. `next/index.html` now versions every module URL (see `AGENTS.md`).
- **Pond:** it drained into its own banks within seconds, leaving no water to gather. Now it sits in a bigger, levelled bowl lined with sealed earth. All other earth soaks up water.
- **Water makes clay 1:1** (Law's call): each water cell turns one cell of earth into clay, soaking through clay to reach earth below. Damp dirt is no longer made by water.
- **Dirt into water:** dirt and clay sink through water; dirt touching water becomes clay 1:1, the same as pouring water on dirt. Clay underwater sinks instead of sticking. Clay with no dirt to soak into holds water, so mud isn't made at the moment (it returns with rain or floods). Enclosed air pockets in clay get filled by the clay above.
- **Inventory** (Law's call): Dig scoops up dirt, clay (mud counts as clay) and water into separate counts, each capped at 1,200. An inventory row above the tools shows all three; tapping one selects it and switches to Pour. The Pour button names the material. The separate Water tool is gone.
- **Scroll arrows:** hold the arrow on the left or right edge to scroll sideways; it speeds up after half a second (Law's request).
- **Calm water:** water used to wander sideways at random forever, so the surface jittered and never slept. Now it only moves toward somewhere it can drop, up to 48 cells away, and otherwise rests, so ponds settle level. The renderer adds life on top: a gently bobbing surface line and drifting glints (`drawWaterLife` in `render.js`).
- **Smoother look (look test, part of M6):** the renderer paints 4 pixels per cell, smooths each chunk with two passes of EPX (rounded corners, clean diagonals), and adds fine grain, depth-shaded water with a bright surface line, and a light rim on top edges. Repainting a chunk also repaints its neighbours' shared edge. Awaiting Law's verdict on whether to pull the rest of M6 forward.
- **Ground reach:** natural ground (packed earth, grass, pond lining) shares clay's support rule with a reach of 5 at the surface, growing by 1 for every 2 cells of depth below the original surface (up to 60), so deep caves hold (`earthSpan` in `sim.js`). A cave up to 10 wide holds; wider roofs cave in as loose dirt. Clay and ground support each other. This replaced the slow random cave-ins.
- **Trapped water:** clay above an air pocket that sits on water fills the pocket, so trapped water works its way up instead of sitting in thin stripes.
- **Clay support:** measured in sideways steps from non-clay ground. Clay resting on clay inherits its support; hanging off clay beside it costs one step; past 8 steps it drops. Pillars stand, ledges reach 8 cells, and diagonal staircases can no longer climb forever (Law flagged this).
- **Pond lining:** sealed earth, which looks and digs like packed dirt (it becomes ordinary dirt when dug) but doesn't absorb water. Replaced the stone lining, which looked wrong and was left floating.
- **Floating materials:** damp dirt and clay used to hang in mid-air when undercut. Now damp dirt drops (and rarely slides, so it holds steep slopes); clay holds if anything solid is beside it (overhangs work) and drops otherwise.
- **Mud** now runs sideways like a thick liquid.
- **Drying:** mud dried, and damp dirt dried, all at once on a global timer (whole areas flipped in one frame), and only in awake chunks. Now drying happens gradually on random cells across the whole world, so it never keeps chunks awake.
- Clearer colours for damp dirt, clay and mud; a water meter; water makes a pouring sound; the goal counts clay and mud as well as dirt.
- Added `tests/sim.test.mjs` (9 tests: conservation, sleeping, pond, reactions, drying, falling, overhangs, goal, speed). All pass.
- Tightened `AGENTS.md`: two builds, cache-version bump, commit message rules, mandatory handoff.

## Next

1. Law playtests `next/` on his phone (M1 and M2 checklists in `ROADMAP.md`).
2. If he approves, promote `next/` to the root build and mark M1 and M2 done.
3. Then **M3: villagers and the first real level.**

## Questions for Law

- Should building be allowed during the storm, or only before it?
- Rain turns the top few cells of ground into clay everywhere. Is that the look you want after a storm?

- Do clay and mud read clearly enough at a glance?
- Is an 8-cell clay reach right, now that diagonals are limited too?

## Known bugs

- Water can still get trapped in thin slots inside clay (looks like stripes). A rule that soaked it into the clay broke the 1:1 clay ratio and was reverted.

- The world doesn't resize on rotation; it keeps its first size.
- Falling cells can occasionally move twice in one step at chunk edges (a common falling-sand artefact; not visible in play so far).
