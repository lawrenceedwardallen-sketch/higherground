# Roadmap

The game was rebuilt on 2026-12-16 as a grappling-hook platformer (see `docs/design.md`). The old milestones belong to the archived sand game.

## P0: Brainstorm and art (done)

Art batches 1–5 are in `next/art/`.

## P1: The swing (built, waiting on Law's feel check)

`next/swing/`. Everything below is in except Law's verdict.

Her, a hook and a few rooftops over water. Nothing else.

Done when:
- One thumb: hold to hook the nearest anchor in reach (or where you touch), release to fling
- Rope physics with momentum: long arcs, a hang at the top, a satisfying release
- Falling into the water means slow swimming back to a rooftop, not death
- A short course of rooftops, poles and a steeple over water, in the painted style
- 60 fps on an emulated mid-range phone at 4x CPU throttle
- Law says the swing feels right in the first 30 seconds

## P1.5: Level design (d1 demo failed Law's play; now test rooms, d2)

Test rooms at `/next/demo/?room=spacing` set the numbers; then short rooms one idea each. The d1 demo below is kept for reference only.

### d1 demo (superseded)

`next/demo/`. The level is data (`next/demo/level.js`), drawn as grey shapes; art comes after it's fun.

Done when:
- A full level from a roof near the water to a water tower 1300 px up, with rising water in surges (each starts when she moves on, so resting is free)
- Water as a tool (a boat floats up to a hook) and an obstacle (the low route drowns; a flooding stairwell is the one place she can run out of air)
- Slick (no hook, no climb), rotten (snaps) and opaque (indoor: the hook can't pass) surfaces, readable by colour
- A climb shaft and a stairwell with a camera that fits the space and moves only when she's supported
- The route bot finishes it; playtest report and video with every build
- Law plays it and says what to change

## P2: One drone (first version included in P1)

An evacuation drone with a sweeping searchlight; lock-on sends her to the last checkpoint; she can hide, or hook it into the water.

## P3: Mission to tower

A mission ends with a rescued survivor and salvage that appear at the tower.

## Later

Hook upgrades, crows, the thing under the water, the storm, acts 2 and 3, rising water between missions, story (Law), app wrap.
