# Handoff

Update this file at the end of every session. The next session may be a different agent with no memory of yours.

## Last session

- **Date:** 2026-12-15
- **Agent:** Claude
- **Work:** audit and repair of Codex's M1 and M2, repo cleanup

## State of the game

Two builds:

- **Approved** (repo root `index.html`): the original one-screen prototype.
- **In progress** (`next/`): M1 and M2, both **awaiting Law's playtest**. A large world (3×2 screens), two-finger pan and pinch zoom, sleeping chunks, a pond, a water tool, and the water reactions: damp dirt, clay, mud.

## What this session changed

- Moved Codex's build from `preview/m1/` to `next/` (the old link redirects). M2 had been built inside the M1 folder, so there is no separate M1-only build.
- **Touch aim:** the tool acts above the finger. A ring marks the spot and a 48 px line runs from the ring's bottom edge to the fingertip. The old fixed 60 px offset failed when zoomed in: the ring grew until it touched the finger. A magnifier bubble was tried and Law rejected it.
- **Stretched screen (the real cursor bug):** the canvas was drawn at `innerHeight` but displayed at `100vh`. In phone browsers the address bar makes these differ, so the whole picture was stretched downward and the cursor appeared about 50 px below the finger. The canvas is now sized from its real on-screen box. The root prototype has the same flaw; it only looked right inside the Claude app.
- **Cache-busting:** phones were running cached old code. `next/index.html` now versions every module URL (see `AGENTS.md`).
- **Pond:** it drained into its own banks within seconds, leaving no water to gather. Now it sits in a bigger, levelled, stone-lined bowl. All earth (loose, packed, grass, damp, clay) soaks up water; stone doesn't.
- **Water makes clay 1:1** (Law's call): each water cell turns one cell of earth into clay, soaking through clay to reach earth below. Water on clay with no earth in reach makes mud. Damp dirt is no longer made by water.
- **The bucket keeps clay:** dug clay or mud pours back out as clay, last in first out. The bucket shows dirt and clay counts; the Pour button says what comes out next.
- **Clay span:** clay holds overhangs up to 8 cells out from support, then drops. Floating clay clusters no longer stay in the air.
- **Floating materials:** damp dirt and clay used to hang in mid-air when undercut. Now damp dirt drops (and rarely slides, so it holds steep slopes); clay holds if anything solid is beside it (overhangs work) and drops otherwise.
- **Mud** now runs sideways like a thick liquid.
- **Drying:** mud dried, and damp dirt dried, all at once on a global timer (whole areas flipped in one frame), and only in awake chunks. Now drying happens gradually on random cells across the whole world, so it never keeps chunks awake.
- **Water tool:** used to scoop and pour in the same stroke, so pouring next to water scooped it back up. Now each stroke decides once: start on water to fill the bucket, start anywhere else to pour.
- Clearer colours for damp dirt, clay and mud; a water meter; water makes a pouring sound; the goal counts clay and mud as well as dirt.
- Added `tests/sim.test.mjs` (9 tests: conservation, sleeping, pond, reactions, drying, falling, overhangs, goal, speed). All pass.
- Tightened `AGENTS.md`: two builds, cache-version bump, commit message rules, mandatory handoff.

## Next

1. Law playtests `next/` on his phone (M1 and M2 checklists in `ROADMAP.md`).
2. If he approves, promote `next/` to the root build and mark M1 and M2 done.
3. Then **M3: villagers and the first real level.**

## Questions for Law

- Do clay and mud read clearly enough at a glance?
- Is an 8-cell clay overhang the right reach?

## Known bugs

- The world doesn't resize on rotation; it keeps its first size.
- Falling cells can occasionally move twice in one step at chunk edges (a common falling-sand artefact; not visible in play so far).
