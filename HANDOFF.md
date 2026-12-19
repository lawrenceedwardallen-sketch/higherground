# Handoff

## Latest: d101 (2026-12-19)

Campus ground is dry earth to the bottom of the screen (`drawDryGround`, after the water). Close-ups use sharp sheets: `SCALE=2 RATE=24 HERO_GLB=... python3 -I tools/hero3d/build_meshy.py OUT anim Idle_Loop Idle_Talking_Loop`, then `python3 -I tools/hero3d/pack_close.py OUT next/art/<hero3d|scientist>` (adds `anims[clip].hd`; loaded only during a talk). Scientist GLB: /tmp/sci/dl/sci_rigged.glb (re-download from Meshy if gone). The van is a box truck (`artSteps 'boxtruck'`); rubble uses `fit` (sized to reach the ground). Clock tower drawn at true shape, cut at the hall roof; flagpole drawn.

### d100

Campus trees are the kit pictures at their own shape (`tree()` / `treeOver()` in rooms.js); each tree's leaves are a `canopy` block: hooked anywhere on them, passed through, out-of-reach touches clamp to the furthest leaves in reach. The campus gate is a real wall (`wall: true`) that she passes in front of only on the rope (`ropePass`); let go in front of it below its top and she's put on the street side. Wire-course posts are 130 wide. Art still needed (Law to generate): see DECISIONS d100.

### d99

A bot plays Level 4 start to finish before every push (`tests/level4bot.test.mjs`, ~4.5 min, drones off; on failure it names the last route point it reached). The campus entry has its own test (`tests/level4.test.mjs`): every let-go on the forward swing from the bus roof gets in. Ground marked `soft: true` never gives a deadly fall (the wall top and the lawn inside it). If you change Level 4's route or layout, keep `route` in rooms.js passing through each section.

### d98

Surfaces follow the art: `tools/art/shapes.py next/art/level4/kit next/demo/kitshape.js` after any kit change, then pieces placed with `artSteps` in rooms.js. Check with `?boxes&debug`. Waiting on Law: flat-roof boathouse, overpass that fills its block.

### d97

Level 4 has both of Law's kits (street; square/campus/lab/boathouse) and both backdrops. Kit pieces: `tools/art/pack_kit.py <concept dir> next/art/level4/kit` (adds to kit.json; PPW 2.6 to stay in the 260 MB budget). Angry drones wake sleepers (d96). Open: overpass redo from Law.

### d95

Memory budget: Level 4's pictures must stay under ~260 MB unpacked (test in tests/hero3d.test.mjs); character sheets are per-clip boxes at 0.75 (`tools/hero3d/repack_sprites.py`, run once on fresh packs). Death resets alarms and drones; heat regen ignores drones.

### d94

Level 4's street uses Law's painted kit (d94): pieces in `next/art/level4/kit/` (from `next/art/concept/level4/street-kit/` via `tools/art/pack_kit.py`), drawn by `drawArt` in main.js over the blockout boxes. Batch 2 prompts (square, campus, boathouse) are with Law. Open: overpass redo.

### d93

Level 4 street has Law's petrol painting as its backdrop (d93). Level art plan: layers + a kit of cut-out pieces placed on the collision boxes (see DECISIONS d93). Next: Law generates the street kit from the prompts doc, then cut and place.

### d92

Level 4 runs with the 3D hero, scientist and drones (d92; `?hero=rig` for the old figure). Law is playing it through.

### d91

The drone is 3D (d91): Meshy model task 01a289be-6cb5-7700-9993-46ba12d0231a (re-downloadable), rendered by `tools/hero3d/build_drone.py MODEL.glb OUTDIR` and packed by `tools/hero3d/pack_drone.py OUTDIR next/art/drone3d`; game side `next/demo/drone3d.js`. Level 4's art breakdown for ChatGPT is a Claude doc: https://claude.ai/artifact/NFsKnFtAyhUu1C9oQVsBub (matches `level4-part01..13` map shots).

### Before that: d89

The drones are Law's new design (d89: his game-size redraw, six fin paddles and a thick striped tail; fins row together): his side view cut out and animated in code (`next/demo/drone.js`, art in `next/art/drone/`). Lamp = beam origin, shell trails 40 px behind; `d.face` and `droneBody()` in swing.js keep hook targeting on the drawn body. Next: Law checks it on his phone. Note: at 4x CPU throttle and phone pixel density level 4 runs about 30 fps with or without the new drones (the drones cost nothing measurable); the general frame rate needs a look.

## Where we are (2026-12-16)

Higher Ground was rebuilt from scratch. It is now a side-view grappling-hook platformer in a flooded, emptied world, with a tower home base (`docs/design.md`). The falling-sand construction game, its levels, villagers, raids, Build Lab and homeworld are gone from `main`; they live in git history at commit `709a00e` (pushing a separate archive tag or branch was refused by this environment).

What exists:

- `next/tower/`: the tower home-base prototype (build t3). Snap rooms in two columns either side of a ladder shaft on a concrete base in open water; villagers keep a day (work, home, sleep); drag a villager onto a room to house or employ them; collect bubbles; decorate rooms with wallpaper, floors and furniture; scavenging stands in for missions and brings back materials, decor and sometimes a survivor. Painted backdrop from Law's concept art, live water with reflection, lamplight by time of day. Cached layers keep it at about 46 fps under 4x CPU throttle.
- `tests/tower.test.mjs`: tower logic tests.
- The site root and `next/` redirect to the tower prototype.

Law is generating art with ChatGPT from his doc "Higher Ground art prompts". The materials and building-piece prompts there are obsolete since building in the world was dropped.

## Swing prototype (P1, build s21)

`next/swing/`: `swing.js` (physics and course, no DOM; tested by `tests/swing.test.mjs`, which includes a beam-search bot that aims at the tops and corners of things, like a thumb, and must finish the course), `main.js` (render, camera, input), `sprites/` (cut from `next/art/` with a manifest of grip points; props and the old single-frame hero poses, still reachable with `?sprites`). The hero is a cutout rig: `rigmotion.js` (skeleton, forward kinematics, two-bone IK, a pose for every state, springs for the coat and pack) drawing the painted parts in `rig/` with their joints in `rig/pivots.js` (cut from `next/art/characters/hero-rig-parts.png`). `water.js` (the live water surface and the painted water drawn on it: surface strip in columns on the waves, baked deep water, wall foam), `fx.js` (painted sprite-sheet animations: splashes, ripple rings, wake, bubbles, roof splashes, drips), `rain.js` (weather: painted rain layers, wind, gusts, drops landing; `weather.rain` 0–1 is the knob for levels), `sound.js` (generated rain hiss, splashes, swim strokes; starts on first touch). `riglab.html?s=walk,swing,climb,mantle,swim,jump,release,idle` runs the real physics with scripted input and lays out frames for checking each move. The site root opens a menu (`next/index.html`) with Swing and Tower.

- Landscape only (an upright phone shows it turned 90°). Left: ◀ ▶ pad (slide between halves) to walk, swim and pump the swing. Touch anywhere else and the hook goes exactly there, onto any painted foreground pixel (a mask baked from the art: `bakeMask` in `main.js`, `pickAt`/`maskHit` in `swing.js`; reference: Just Cause's grapple), hold to swing (Spider-Man: rope as long as the shot, momentum kept, swing assist), lift to let go. Jump button: hop off a roof, spring off the rope, or leap out of the water. A hook shot from the water hauls her out. Climbing (`climbables`, `wallTouch`, `stepClimb` in `swing.js`): steer into a building side or a pole to grab and climb; pull-up at roof tops (`mantle` state); jump = wall jump.
- Look and feel (render only): rope chain (`stepRope`), squash/stretch and angle easing (`feel`), particles (`puff`, `ring`), shake, drizzle, crows (`stepBirds`), drifting sky (CSS `#sky`), rotor blur. Next step for animation is a puppet rig from `next/art/characters/hero-parts.png`. Keyboard: arrows or A D to move, space or Z to hook the nearest anchor, up / W / X to jump.
- Course: start roof → pole → light → sign (car to climb onto) → roof → tree → billboard → bus-shelter roof with a drone overhead → poles (boat) → roof → light → water tower with the kid. About 10 swings.
- Rendering: painted sky is a CSS layer (`#sky`); far and mid backdrops are pre-scaled tiles; the course and its reflection are baked once per zoom and cut into non-empty 256 px tiles. 37–56 fps on an emulated Pixel 7 at 4x CPU throttle (software rendering; real phones should do better).
- Tuning: every feel number is in `P` and `DRONE` at the top of `swing.js`. The ⚙ panel in the game tunes 18 of them live; when Law pastes a "Higher Ground swing tune: {...}" line, copy those values into `P` as the new defaults.

## Workflow tools (s22)

`scripts/record.mjs` films the bot playing the swing prototype (mp4 at 915×412); `scripts/playtest.mjs` prints the playtest report; `tests/bot.mjs` holds the bot, `replay` and `releaseWindows`. The swing page's `?rec` mode has no clock: `window.__rec.load(plan)` then `__rec.frame()` per video frame. Rules for using them are in AGENTS.md under Workflow. Frame rate: this cloud machine measured s21 and s22 alike at 15–24 fps under 4x throttle (DPR 2.6, software rendering); earlier sessions' 37–56 fps were on a faster machine, so compare builds side by side on the same machine.

## Demo level blockout (d1)

`next/demo/`: `level.js` (the level as data, with comments on each section), `main.js` (blockout renderer, camera zones with platform snapping, controls, `?rec`), `index.html`. Physics is `next/swing/swing.js`, generalized: `g.waterY` and surges (`stepWater`), `blocks` (free boxes with ceilings), floating platforms, `surf: 'nohook' | 'rotten'`, `opaque` blocks (`lineBlocked`: hook and drone light), air under flooded ceilings (`h.air`, `P.breath`), checkpoints that snapshot the water. The painted course behaves as before (its bot run is identical). Tests: `tests/water.test.mjs`. Bot: `tests/routebot.mjs` follows `level.route` (beam search with shots, rope climbing, walking, waiting for the water, swimming, climbing). `node scripts/playtest.mjs demo` and `node scripts/record.mjs out.mp4 --level demo`.

Sections: start roof → crossing (low route drowns in surge 1; high route on poles and a slick billboard with hookable legs; a rotten sign arm) → chill roof → pool (leave the roof, surge 2 floats the boat until the crane hook is in reach; the glass podium can't be climbed or hooked) → shaft (glass left, brick right, balconies; surge 3 follows; drone at the top, water tank on the right roof is cover) → stairwell (door checkpoint; surge 4 rushes to the door then floods it floor by floor; hook the edge of each floor's gap and climb the rope) → mast → water tower.

The bot finishes in about 31 s of game time (perfect play); expect a person to take a few minutes.

Reviewed by a fresh agent before pushing; fixed from it: a touch at the waterline beside a painted roof hooked it (regression, fixed; old vs new physics fuzzed on the painted course, 0 of 600 runs differ); the underside of a thin floor counted as a ledge, so she could be hauled up through stairwell floors (now only a top edge is a ledge); level checkpoints now save once; no checkpoints inside a drone's reach in data levels; she rides a fast-rising float; floats aren't ceilings; slick-through-a-wall gives the blocked thud; keyboard hook works on blocks.

Known: the bot plays without drones (it would need to learn hiding), so 'finished' says nothing about the shaft drone; the stairwell flood never reaches a perfect bot (it's there for a person who fumbles); the swing prototype's build is s23 (physics changed underneath it, same behaviour).

## Test rooms (d2)

Law played the d1 demo and couldn't finish it (recording 2026-12-16): poles were solid so swings off them slammed into them; the billboard, the most obvious target, was slick; after the low route drowned the only way up was slow pole climbing; air dots showed in open water. Law stopped the rebuild: the process was wrong (the agent designed alone, on paper, and checked with a bot that plays nothing like a person). New process, from research (paper sketch → blockout → playtest loop; Celeste's in-house editor and short rooms; Nintendo's introduce/develop/twist/resolve; one mechanic per level):

1. Test rooms (now): `next/demo/rooms.js`, played at `/next/demo/?room=spacing` (bar at the top switches rooms). Six rooms, each one thing with labelled variations: pole spacing (gaps 300–660), anchor height (140–380 above the roof), pole chains (240–400 apart), climbing (walls 140–400, a pole), rising water (6, 12, 24 px/s), surfaces (rotten, slick, indoor). Law plays and says which version of each feels best; those become the numbers for levels.
2. Then short rooms, one idea each, built from those numbers; Law plays each as it's made.
3. Later a simple on-phone editor for nudging things.
4. ChatGPT for ideas and concept paintings per area, not layouts.

Physics fixes in d2: poles (`block.post`) don't collide (hook and climb only, `ghost`), like the painted course; `h.under` only when pinned under a ceiling. Camera (demo renderer): about 540 world px tall, she sits below the middle so anchors 400+ above the water are on screen.

The d1 demo level is still at `/next/demo/` but is not the way forward; don't tune it.

## Next

First rulebook room "First rise" (`?room=first`, d16) is waiting on Law's play. `node scripts/record.mjs out.mp4 --room first` films the bot in a room.


The swing is approved (d11); its numbers are logged in DECISIONS as the baseline. Next: the next one thing, Law's pick.


3D-to-2D hero (d81): Law's turnaround → Meshy model + rig (task ids and credits in `docs/meshy-credits.md`; the rigged GLB is re-downloadable with the Meshy connector's download_model on task 01a2879e-cf26-71de-b1d2-df8e22cd6359) → `tools/hero3d/build_meshy.py` (Quaternius clips) → `tools/hero3d/pack_sprites.py` → `next/art/hero3d/*.webp`. `?room=hero3d` (a course of everything) and `next/demo/anims.html` (every clip) show them; `?hero=3d` uses them anywhere. d84: every state has frames except the army crawl (old rig). Render: `build_meshy.py OUT anim Clip ... Name=/path/meshy_clip.glb` (Meshy clips on her own rig; INPLACE=clip holds root motion), pack several dirs with `pack_sprites.py dirA,dirB OUT 30` (EXCLUDE=clip drops one). Meshy clip GLBs are re-downloadable from the task ids in `docs/meshy-credits.md`. Next: pose the crawl, check each state with Law, then make 3D the default and retire the rig. The scientist (a woman, d82) is done the same way: `next/art/scientist/`, rigged GLB re-downloadable from Meshy task 01a287ab-52b5-7132-97b6-f1d144aed0cb; render with `HERO_GLB=... HEAD_UP=6 build_meshy.py`. Her sit/hang/boost/climb/carry poses still use the block figure. Walk speed note: her walk (half her run) is 2.7 m/s against the walk clip's 1 m/s; the clip plays up to 1.8x.

Superseded 3D hero (h2, three.js turntable): `next/hero3d/` shows the model turning, with her in-game size at the bottom right. Rebuild with `python3 tools/hero3d/build_hero.py --out next/hero3d/hero.glb` (needs `pip install bpy`, Python 3.13). Waiting on Law's verdict on the look; then rig, animate (CMU mocap + key poses), and put her in the game. The swing test (d8) is also waiting on his verdict.


One thing at a time (Law, 2026-12-16): the swing first. `/next/demo/?room=swing` (build d6): six roofs 540 apart, a pole halfway between each pair, 300 above the roofs. Law says too far, too short or right; change one number per round and log it. Round 1 is d5's physics (calmer release + air brake 0.8): Law liked the floatiness, wanted her slower in the air. Round 2 (d7): `airSlow` 0.85. Round 3 (d8): Law set air speed 0.75 and reach 550 himself; aim help 56 (prefers hookable over slick); zip down to anything hooked below her (`h.zip`, `stepZip`). Level numbers chosen with reach 420 (pole spacing 540) may need rechecking at 550. The six test rooms are off the bar (still open by name).


Law's answers so far: rising water 24 px/s; pole spacing 540 (roof to roof, one pole between). Release was flinging her too far: calmed, then (still too far) an air brake added (d5). The ⚙ panel is on the rooms now; if Law pastes "Higher Ground swing tune: {...}", copy those into `P` as the defaults. Waiting on his verdict for rooms 1–4 and 6. Then the first short room built from those numbers.

## Demo rooms now (d32)

d76: health (h.health, healTime, numbTime, numbSwim), walk (g.walking via S.setWalk; pad inner ring), drawHeat draws both bars.
d74: engine close-up in next/demo/engine.js (runEngine), talks 'engine'/'pull' with `then`, c.gasCan; friend 'fetch' state.
d70: clock tower now x 35800 w110 top -700, flagpole post 35855 (-800..-700), view zone onY -715; no hall/tower ladders; bhladder bottom -200; boost lift phases in stepMantle (m.ladder), rig pose for h.boostLift.
d68: lab door lever (press, door) at 35740; clock tower plat 35600 w110 top -820 + ladders 35490 (hall) and 35586 (tower), view zone; boathouse top -520 with hanging ladder 'bhladder'; sheds 36440/36530; dock 36620; boat 36940.
d67: `c.talks` (rooms.js level4: meet ×4 slots, boost ×1, text null = placeholder) drawn by main.js drawTalk; staged boost in stepMantle (`m.boost`), friend state 'boosting'.
d66: campus spread: sprinklers 30100–32180 (520 apart), wire 32800–34200 (`WIRE_*`), rubble wall 34600–35210, hall 35500, friend 35580, boathouse 36040, LEN 37240.
d64: sprinklers ×5 at 70/30, live wire 31900–33300 with posts 32340/32880 and branches 32080/32580/33120 (`WIRE_*` at the top of level4), hall 33360, rescue from 33800, LEN 35100.
d63: level 4 campus rebuilt: calm walk 27780–29850 (zone `zoom: 1.45`), the grounds 29900– (sprinklers 30030/30400/30770, awnings, drone, live wire 31030–31390 with a branch at 31210,-380), hall 31660, rescue from 32100, LEN 33400. `tests/campus.test.mjs`.

d62: roped, a roof she comes down onto catches her (collide); plats with `wall: true` and lawns block her sides even flying/swinging; level `cover` entries with `shade: true` only stop drone light/shots and hide her (not hookable): the lab hall arch, the raised building at C2. d61: pull-up out of water (mantle), no climb-down on ladders-only levels. Law likes the ledge-catch pull-up on the shuttle-bus/campus-wall blocks and wants more places for it.

d47: first hook in level 4 (`c.tune` per level in main.js restart(); `P.oneHook`, `h.spent`). d46: Level 4 blockout (`level4()`, first on the bar): wading, scenes, sections + clock. d45: tutorial ×3. d44: Tutorial room (`tutorial()` in rooms.js, first on the bar). d43: slide (`h.slide`, `slideSpeed`, `slideFriction`, running + fresh ▼ via `g.downPress`) and landing roll (`h.roll`, `rollWindow`, `rollTime`, renderer spins her). d42: shots fly in front of buildings; drones calm on respawn. d41: drone rooms easy/medium/hard (`DRONE_LEVELS`, rooms 4–6; crawl 7, full run 8). d38: drones shoot in data levels (`stepShots`, `g.shots`, `DRONE.fireDelay/fireEvery/shotSpeed/hitDamage`, `h.hurtT`, `h.warmWait`; no 'caught' state there), camera frames nearby drones, off-screen drone marker. d37: heat (`h.heat`, `coldTime`, `warmTime`, numb → respawn), drone moods (`stepDronesData`, `d.mood` patrol/suspect/alert/stun, `d.search`, glimpse via `d.edgeHit`), noise (`noise(g, r)`, `g.noises`, rings drawn), hook stuns drones in data levels, per-drone `cone`, `h.hidden` (dark tint via offscreen buffer). d36: room 6 "Full run" (`run()` in rooms.js, `crawl` beat in `stairs()`). d35: crawl is prone (army crawl, 14 tall). d34: crawl (▼ to get low, ◀ ▶ crawls, `h.crouch`, `crawlSpeed`, `crouchDrop`; `roomToStand`, `supportBox`) and climb down (double-tap ▼ on a roof, `climbDown` → a reversed mantle `m.down` → facade climb). Room 5 "Crawl & climb down". Drone light drawn as a fan of rays cut at cover. Shimmy speed 70. Rooms show a small readout at the bottom left (state, wall kind, d-pad, position) so Law's recordings show what the game thinks. d32 fixed the shimmy: she moved but the climb pose was drawn from the grab point (`wall.x`), so she looked stuck. `stepClimb` now moves `wall.x` with her. Check pictures, not only numbers, when verifying anything visual.

## Questions for Law

- Keep passing in front of building walls while flying/swinging (d21), or should walls stop her again? Kept for now; per-piece `wall: true` (d62) makes a real wall.

- Demo: is outside water harmless the right call (no swim timer)? Is the stairwell's 5 s of air under a flooded floor too harsh or too soft?

- What caused the flood, and how much does the game say?
- The ending's one clear action.
- Should tower rooms stay player-built, or does the tower grow with the story?
- Her name; whether there is a radio voice.

## Known bugs

- Swing: hanging pose is the art's single "hang" frame rotated along the rope; no in-between frames yet. The swim pose reads as crawling (Law has a redo prompt).

- Tower prototype: the "Quarry" room is ground-only and doesn't fit a tower in water; scavenging is a timer, not a mission.
