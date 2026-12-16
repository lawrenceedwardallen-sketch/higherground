# Handoff

## Where we are (2026-12-16)

Higher Ground was rebuilt from scratch. It is now a side-view grappling-hook platformer in a flooded, emptied world, with a tower home base (`docs/design.md`). The falling-sand construction game, its levels, villagers, raids, Build Lab and homeworld are gone from `main`; they live in git history at commit `709a00e` (pushing a separate archive tag or branch was refused by this environment).

What exists:

- `next/tower/`: the tower home-base prototype (build t3). Snap rooms in two columns either side of a ladder shaft on a concrete base in open water; villagers keep a day (work, home, sleep); drag a villager onto a room to house or employ them; collect bubbles; decorate rooms with wallpaper, floors and furniture; scavenging stands in for missions and brings back materials, decor and sometimes a survivor. Painted backdrop from Law's concept art, live water with reflection, lamplight by time of day. Cached layers keep it at about 46 fps under 4x CPU throttle.
- `tests/tower.test.mjs`: tower logic tests.
- The site root and `next/` redirect to the tower prototype.

Law is generating art with ChatGPT from his doc "Higher Ground art prompts". The materials and building-piece prompts there are obsolete since building in the world was dropped.

## Swing prototype (P1, build s20)

`next/swing/`: `swing.js` (physics and course, no DOM; tested by `tests/swing.test.mjs`, which includes a beam-search bot that aims at the tops and corners of things, like a thumb, and must finish the course), `main.js` (render, camera, input), `sprites/` (cut from `next/art/` with a manifest of grip points; props and the old single-frame hero poses, still reachable with `?sprites`). The hero is a cutout rig: `rigmotion.js` (skeleton, forward kinematics, two-bone IK, a pose for every state, springs for the coat and pack) drawing the painted parts in `rig/` with their joints in `rig/pivots.js` (cut from `next/art/characters/hero-rig-parts.png`). `water.js` (the live water surface and the painted water drawn on it: surface strip in columns on the waves, baked deep water, wall foam), `fx.js` (painted sprite-sheet animations: splashes, ripple rings, wake, bubbles, roof splashes, drips), `rain.js` (weather: painted rain layers, wind, gusts, drops landing; `weather.rain` 0–1 is the knob for levels), `sound.js` (generated rain hiss, splashes, swim strokes; starts on first touch). `riglab.html?s=walk,swing,climb,mantle,swim,jump,release,idle` runs the real physics with scripted input and lays out frames for checking each move. The site root opens a menu (`next/index.html`) with Swing and Tower.

- Landscape only (an upright phone shows it turned 90°). Left: ◀ ▶ pad (slide between halves) to walk, swim and pump the swing. Touch anywhere else and the hook goes exactly there, onto any painted foreground pixel (a mask baked from the art: `bakeMask` in `main.js`, `pickAt`/`maskHit` in `swing.js`; reference: Just Cause's grapple), hold to swing (Spider-Man: rope as long as the shot, momentum kept, swing assist), lift to let go. Jump button: hop off a roof, spring off the rope, or leap out of the water. A hook shot from the water hauls her out. Climbing (`climbables`, `wallTouch`, `stepClimb` in `swing.js`): steer into a building side or a pole to grab and climb; pull-up at roof tops (`mantle` state); jump = wall jump.
- Look and feel (render only): rope chain (`stepRope`), squash/stretch and angle easing (`feel`), particles (`puff`, `ring`), shake, drizzle, crows (`stepBirds`), drifting sky (CSS `#sky`), rotor blur. Next step for animation is a puppet rig from `next/art/characters/hero-parts.png`. Keyboard: arrows or A D to move, space or Z to hook the nearest anchor, up / W / X to jump.
- Course: start roof → pole → light → sign (car to climb onto) → roof → tree → billboard → bus-shelter roof with a drone overhead → poles (boat) → roof → light → water tower with the kid. About 10 swings.
- Rendering: painted sky is a CSS layer (`#sky`); far and mid backdrops are pre-scaled tiles; the course and its reflection are baked once per zoom and cut into non-empty 256 px tiles. 37–56 fps on an emulated Pixel 7 at 4x CPU throttle (software rendering; real phones should do better).
- Tuning: every feel number is in `P` and `DRONE` at the top of `swing.js`. The ⚙ panel in the game tunes 18 of them live; when Law pastes a "Higher Ground swing tune: {...}" line, copy those values into `P` as the new defaults.

## Next

Law plays the swing on his phone (landscape) and says whether it feels right. Then tune, then P3 (mission to tower).

## Questions for Law

- What caused the flood, and how much does the game say?
- The ending's one clear action.
- Should tower rooms stay player-built, or does the tower grow with the story?
- Her name; whether there is a radio voice.

## Known bugs

- Swing: hanging pose is the art's single "hang" frame rotated along the rope; no in-between frames yet. The swim pose reads as crawling (Law has a redo prompt).

- Tower prototype: the "Quarry" room is ground-only and doesn't fit a tower in water; scavenging is a timer, not a mission.
