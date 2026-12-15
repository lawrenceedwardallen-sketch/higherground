# AGENTS.md: rules for any AI working on Higher Ground

This file is for Codex, Claude Code and any other coding agent. Read it fully before touching anything.

## What this project is

Higher Ground is a 2D touch-screen construction sandbox. The player digs and pours raw material (dirt, then clay, brick, stone, mortar, glass) with a finger, builds structures that obey simple physics, and protects little villagers from disasters. It is the first game; a 3D sequel, Sky's Limit, comes later.

Core principle: **construction is the game.** The player never places prefab parts; they shape raw matter.

The owner and creative director is Law. He makes the design calls. Agents build.

## Start of every session

1. Read `HANDOFF.md`: where the last session stopped and what to do next.
2. Read `ROADMAP.md`: find the current milestone and its "done when" list.
3. Read the design docs in `docs/` that the milestone touches.
4. Check `docs/DECISIONS.md` before making any choice that might already be settled.

## How to work

- **One milestone per session.** Do the current milestone, nothing beyond it. If you finish early, polish and test that milestone; do not start the next one.
- **Stop at "done when".** Every item on the milestone's list must be true before you call it done.
- **Two builds, two links.** The repo root (`/index.html`) is the last build Law approved. `next/` is the work in progress; all new work goes there. Never edit the root build unless Law approves a milestone; then promote by copying `next/index.html` and `next/src/` to the root.
  - Approved: https://lawrenceedwardallen-sketch.github.io/higherground/
  - In progress: https://lawrenceedwardallen-sketch.github.io/higherground/next/
- **Never leave `main` broken.** `main` is deployed to GitHub Pages and Law playtests it on his phone. Every commit on `main` must load and play, and both test files in `tests/` must pass.
- **Bump the cache version on every push** that changes `next/`: change the `v=` value on every line of the import map and the main script tag at the bottom of `next/index.html`, and the matching build label in the `#build` line near the top. Law reads that label to confirm his phone has the newest build. Otherwise phones keep running old code.
- **Commit messages describe the change.** Format: `M2: water soaks into dirt`. Never commit with a generic message, never commit an empty change, never make a run of near-identical commits. Squash work into a few meaningful commits.
- If you open a pull request instead of pushing to `main`, say so in `HANDOFF.md` so Law knows to merge it.

## End of every session (required)

This is not optional. A session that changes code and doesn't update these files has failed, even if the code works.

Update `HANDOFF.md` with:

- what you finished, what is half-done, and what is next
- anything Law needs to playtest or decide (put questions under "Questions for Law")
- known bugs

Update the milestone's status in `ROADMAP.md`. Add any new design or technical decision to `docs/DECISIONS.md` with the date. The next session may be a different agent with no memory of yours: these files are the only memory.

## Technical rules

- **Plain JavaScript, no build step.** The game must run by opening `index.html` from a static server. ES modules (`<script type="module">`) are fine. No npm runtime dependencies, no frameworks, no bundler, unless `docs/DECISIONS.md` says otherwise.
- **Mobile first.** Design for a phone held upright, touch input, about 390×844 CSS pixels. Desktop with a mouse must also work.
- **Controls:** one finger always acts (dig, pour, etc.). Two fingers move the camera (pan, pinch zoom). Never use one-finger drag for the camera.
- **Performance budget:** 60 fps on a mid-range phone. Simulate only chunks that are awake; settled areas sleep.
- **Platform layer:** anything that exists only in the app version (ads, purchases, haptics beyond `navigator.vibrate`, cloud saves) goes behind one module, `next/src/platform.js`, with browser stand-ins. Game code never calls an ad or store API directly.
- **Simulation is deterministic and testable.** Keep the simulation free of rendering and DOM code so it can run in Node for tests.
- **Test what you build.** Run `for t in tests/*.test.mjs; do node $t || exit 1; done` before every commit (sim, villagers, raid, fire). Add a test for every new material rule or reaction.
- **Browser checks:** open `next/?debug` for an fps and awake-chunk overlay. In debug mode `window.__hg` exposes `world`, `camera` and `screenToWorld` for browser tests.
- **Size the canvas from its real box** (`getBoundingClientRect`), never from `100vh` or `innerHeight`: phone address bars make those differ and stretch the picture.
- **Touch aim is required.** On touch, the tool acts above the finger: a ring marks the spot, and a line runs from the ring's bottom edge straight down to the fingertip, so the finger always sits at the tip of the line, at any zoom (`touchAim` and `TOUCH_LINE_LENGTH` in `next/src/input.js`). Law's spec. Never remove, replace or restyle it.
- **Local run:** `python3 -m http.server 8000` in the repo root, then open http://localhost:8000/next/.

## Design rules

- The design docs in `docs/` are the source of truth. Do not change a design decision on your own; if something in them doesn't work in practice, build the closest version that does and raise it under "Questions for Law" in `HANDOFF.md`.
- No combat. Raids are defended by construction only: walls, moats, water, fire.
- Lost villagers float away as cute angels: quick, comic, no bodies, no blood.
- No speed or efficiency scoring. The build phase is never timed.
- Keep the interface minimal. Big touch targets (at least 44 px), within thumb reach.
- Don't add features, materials or modes that aren't in the docs.

## Where things are

| Path | What it is |
| --- | --- |
| `index.html`, `src/` | The last approved build (a copy of `next/` at approval) |
| `next/` | The work-in-progress build: `next/index.html` and its modules in `next/src/` |
| `tests/*.test.mjs` | Node tests: simulation, villagers, raids, fire and brick |
| `preview/m1/` | Old link; redirects to `next/` |
| `HANDOFF.md` | Session-to-session handoff |
| `ROADMAP.md` | Milestones and "done when" lists |
| `docs/design-materials.md` | Materials, reactions, tools, disasters, chapter ladder |
| `docs/design-modes.md` | Modes, villagers and scoring, raids, progression, business model |
| `docs/DECISIONS.md` | Decision log |
| `docs/original-concept.md` | Law's original 3D concept document, for vision and tone |
