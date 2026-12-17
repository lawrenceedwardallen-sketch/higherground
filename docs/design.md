# Higher Ground: game design

Law's working copy lives in his Claude doc "Higher Ground: game design" (https://claude.ai/artifact/WTFNC3W3X7SVB7e5ja5mW1). This file mirrors it for agents; if the two disagree, ask Law.

The whole-game map (structure and systems, 20-hour campaign, connected world, colony) is Law's Claude doc "Higher Ground: game map" (https://claude.ai/artifact/Rd8dF4jjVf9yDsD47umgvB).

## Pitch and theme

A side-view grappling-hook platformer for phones, set in a flooded, emptied world. One girl swings over drowned towns to rescue survivors and salvage what she can, then brings them home to a tower that has to keep climbing above the water.

- **Theme:** every generation adapts to overcome the obstacles left by the one before. She doesn't fix the world. She stops it getting worse and keeps building.
- **Arc:** one protagonist, start to finish. She inherits her parents' generation's mess, and by the end she is the elder who made it easier for the people she rescued.
- **Tone:** post-apocalyptic emptiness, peaceful but eerie. Quiet water, drowned rooftops, warm lamplight at home.
- **No combat.** Threats are avoided, outwitted or turned against themselves, as in Portal.
- **No other people** out in the world. The only humans are the ones she rescues.
- **Cause of the flood:** open (climate change, aliens terraforming Earth, or both). A human choice must be part of the cause, to fit the theme. The story is Law's to write; agents don't write story or dialogue.

## How it plays

Tower → mission (swing the drowned world, slip past threats) → bring home survivors and salvage → time passes and the water rises (old routes drown, new rooftops come in reach, the tower has to climb) → tower.

## Traversal: the grappling hook

The hook is the whole game; there is no building out in the world.

- One thumb: hold to hook, release to let go and fling.
- Feel first: long, graceful, weighty arcs (Ori or Gris, not Spider-Man speed).
- Hooks onto rooftops, poles, street lamps, cranes, bridge cables, steeples.
- Also pulls things (crates, planks, hatches, water tanks) and pins ropes between two points (tightrope, zipline).
- Falling drops her in the water: slow swimming, maybe a current; a setback, not death.
- Upgrades from the tower workshop: longer rope, reel-in boost, magnet tip, zipline rope, double hook.
- Flow outside, thinking inside: free swinging in the open; puzzle spaces slow down so timing barely matters.

## Threats, never fought

| Threat | Rule | How she deals with it |
| --- | --- | --- |
| Evacuation drones (main antagonist) | Searchlights sweep rooftops. Moods: patrol, search (glimpse or noise), lock on and shoot; hits drain her heat bar, empty sends her back to the last roof (d38). They talk, politely and endlessly. | Hide under cover, stay low and quiet, hook one to knock its light out |
| Something under the water | A huge shadow and a wake; fall in near it and she has seconds | Don't fall there; watch the wake |
| Crows | Spooked flocks give her away to drones | Move around them, or spook them as a distraction |
| The storm | Lightning finds the tallest anchor; wind pushes swings | Let go before the strike; swing with the wind |

## The tower

Home, built on the concrete roof of the last generation's bunker: snap rooms in two columns either side of a ladder shaft, rooftop garden, dock. Rescued survivors live and work there and each adds something (mechanic, radio operator, mapmaker, gardener). Salvaged decor dresses the rooms. The water rises between missions, so the tower grows upward. Prototype: `next/tower/`.

## World, acts and art

| Act | Place | What changes |
| --- | --- | --- |
| 1 | Small town | Learning to swing; rotten anchors that snap |
| 2 | City and bridge | Cranes, bridge cables, drones in force |
| 3 | Storm port | Tides, lightning, wind, the thing under the water |

Rising water reuses maps at new waterlines. Story through places, radio messages, notes, photos. Art: painted, muted blue-grey and olive with warm amber lamplight, from Law's concept art (`next/tower/art/`); water drawn live.

## Proposal: rising water and vertical levels (2026-12-16; built into the demo blockout, `next/demo/`, for Law to play and mark up)

From a brainstorm with Law. Law's calls so far: the rising water is a timer; it is both a tool and an obstacle; risen water can block the path; there must still be places to chill; interior levels are in.

- **Surges, not a steady rise.** Within a level the water comes up in surges with calm stretches between (Mega Man 4's Dive Man, Crash 3's Tomb Wader). The calm is the chill time, on high spots the water can't reach. The rise starts on the player's first input.
- **Slow costs routes, not life.** Each surge drowns the low parts of the route: shortcuts, pickups, maybe a survivor. You can always go on, by a harder way (Riviera). Outside, she can't drown: a rising flood lifts a swimmer.
- **Tool outside.** As the water rises, floating things (crates, cars, boats) rise with it into new routes, and windows and ledges come within swimming reach.
- **Threat inside.** Under a ceiling the water can trap her: flooding stairwells, attics and garages, air pockets, racing up a shaft. That is where a real fail lives, with checkpoints (Ori's Ginso Tree escape was too harsh without them).
- **Level kinds:** crossing (horizontal swinging), climb (a vertical shaft between or inside buildings), dive (optional drowned floors, if underwater swimming is in).
- **Between missions** the waterline is higher and the same district plays as a new level.
- **Camera in climbs:** a phone in landscape shows about 412 px of height. On crossings the camera follows as now; in climb zones it zooms out to fit the shaft and moves up only when she lands, grabs or perches (Super Mario World's platform snapping; Itay Keren, "Scroll Back"). The waterline stays on screen as the visible timer.

## Level rulebook (from Law's swing test, 2026-12-16)

Levels are laid out in units of **R, the level's design reach**: the hook reach that level is built for (act 1: 550). R is fixed per level; when an upgrade raises her reach, older levels get easier and newer ones are built for the new R. Never scale a level with her live reach.

The base pattern (Law: "perfect"; buildings "good restart points"):

| | Ratio | At R 550 |
| --- | --- | --- |
| Pole to pole | 1.4 R | 760 |
| Gap between buildings | 1 R | 540 |
| Pole position | halfway across the gap (0.5 R from each roof) | 270 |
| Pole top above the roof | 0.55 R (about 5 of her heights) | 300 |
| Building width | 0.4 R | 220 |
| Roof above the water | 0.2 R | 120 |
| Rhythm | one building per swing, as a restart point, not a required stop: Law chains pole to pole at 1.4 R straight over the roofs | |

Parasol glide (Law: "felt right", recording of d14): leaping off a pole top 470 up (0.85 R) and holding ▶, she glides about 2000 across (3.6 R) in about 6.4 s before reaching the water: **4.4 across for every 1 down**. (▲ float was removed: ▲ is grab and climb.)

Stairstep (Law: "If the waters rising, then we need the level to stairstep"): every roof is higher than the last. A swing steps up 0.15 R across a gap of 1.3 R, the pole 0.4 of the way across and 0.45 R above the higher roof (a shallower swing from a nearer pole carries her up and over: in a physics check of 90 sloppy swings it cut wall hits from 28 to 16), a climb 0.4 R after a 0.5 R hop; after a glide (1.9 R of open water from a sling pole 0.55 R above the roof) the landing is still 0.07 R higher than the roof before the sling. Each surge raises the water at 24 px/s to just under the roof she has just left, so the step behind her drowns next. `stairs(beats)` in `next/demo/rooms.js` builds a room from a list of beats this way.

Telegraphing: a red pennant on a pole means sling up here, then open the parasol; plain poles mean swing. When the next roof is off screen, an arrow at the edge points to it. Moving fast or gliding, the camera pulls back (up to a quarter) and looks further ahead.

Buildings don't stop a swing: on the rope she goes straight through them; off it, only their roofs catch her (flying, she passes in front of their walls). Letting go inside a building, she drops through it. Swimming, she passes buildings too. A building's whole front is a climbing face: ▲ grabs where she is, ◀ ▶ shimmy, at the top she pulls up right there; hooking the front pulls her to that spot to hold on. Slick blocks are the only walls that stop her, in the air or the water.

Hook rules: poles and other thin things are swung from; buildings pull her in (onto the roof if she hooks the top, onto the wall if she hooks the side).

Climbing (55 px/s) is the slow beat between swings and glides: use walls and poles to break up the pace on purpose.

Flight after letting go depends on gravity and air speed, not reach, so a new R must be checked in play (bot and Law) before levels use it.

## Decided

Grapple platformer, side view, phone first · no building in the world, no falling-sand sim · no combat, drones are in · no people except rescued survivors · one protagonist · tower home base with snap rooms and decor · the old sand game is archived (main at commit `709a00e`).

## Open

Cause of the flood and how much is said · the ending's one clear action · whether tower rooms stay player-built · her name, any radio voice, the survivors' stories.

## First prototype

Just her, a hook and a few rooftops over water, until the swing feels right in the first 30 seconds. Then one drone, then the tower link.

## Drone difficulty (d39, d40)

Each drone in a level can be turned up on its own. Defaults are the gentle first-act drone.

| setting | default | harder | what it does |
|---|---|---|---|
| `every` | 0.85 s | 0.5 s | time between shots |
| `damage` | 0.25 | 0.34–0.5 | share of the heat bar per hit (4 hits → 3 → 2) |
| `aim2` | 0 | 0.5–1 | leads her: 0 shoots where she is (moving dodges it), 1 where she'll be |
| `spread` | 0.05 rad | 0.01 | wobble in its aim |
| `shotSpeed` | 520 | 700 | bolt speed |

Detection, per drone too:

| setting | default | harder | what it does |
|---|---|---|---|
| `spot` | 1.2 s | 0.6 s | time in its full light before it locks on and fires |
| `cone` | 330 | 450 | how far its light reaches |
| `width` | 0.3 rad | 0.42 | half-angle of its light |
| `edge` | 0.7 | 0.9 | inner share of the light that sees her fully (outside it: a glimpse, it gets suspicious) |
| `hear` | 1 | 1.5 | × how far her noise carries for it |
| `searchTime` | 4 s | 7 s | how long it searches a spot |
| `sweepRate` | 0.9 | 1.4 | how fast its light swings |
| `speed` | 60 | 90 | how fast it flies |

Ramp one at a time across the game: first damage, then rate, then lead (lead is the big one: it stops "just keep moving" from working, so it belongs late, where cover is the answer).
