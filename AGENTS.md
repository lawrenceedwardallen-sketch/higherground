# AGENTS.md: rules for any AI working on Higher Ground

This file is for Codex, Claude Code and any other coding agent. Read it fully before touching anything.

## What this project is

Higher Ground is a side-view grappling-hook platformer for phones, set in a flooded, emptied world, with a tower home base that keeps climbing above the water. Read `docs/design.md`.

Core principles: **the swing is the game** (it has to feel right before anything else gets built), **no combat**, **no people except the survivors you rescue**, **peaceful but eerie**.

The owner and creative director is Law. He makes the design calls and writes the story. Agents build. Agents never write story, lore or dialogue; leave placeholders and ask.

The game was rebuilt from scratch on 2026-12-16. The old falling-sand construction game is archived in git history (main at commit `709a00e`); don't bring its code or rules back unless Law asks.

## Start of every session

1. Read `HANDOFF.md`: where the last session stopped and what to do next.
2. Read `ROADMAP.md`: find the current milestone and its "done when" list.
3. Read `docs/design.md`.
4. Check `docs/DECISIONS.md` before making any choice that might already be settled.

## How to work

- **Brainstorm mode:** when Law says "no coding" or "just brainstorming", don't touch code.
- **One milestone per session.** Do the current milestone, nothing beyond it.
- **Stop at "done when".** Every item on the milestone's list must be true before you call it done.
- **Work in `next/`.** The site root only redirects into the current prototype.
  - Live: https://lawrenceedwardallen-sketch.github.io/higherground/
- **Never leave `main` broken.** `main` is deployed to GitHub Pages and Law playtests it on his phone. Every commit must load and play, and every test in `tests/` must pass.
- **Bump the cache version on every push** that changes a prototype: the `v=` values in its import map and script tag, and its visible build label.
- **Commit messages describe the change.** Squash work into a few meaningful commits.

## Workflow (from 2026-12-16)

Law: "stop the bots and videos. Youre wasting time." So:

- **No bot runs and no videos** unless Law asks for one. Don't film builds, don't run the route bot or the playtest report on rooms, don't run a reviewer agent. The tools stay (`scripts/record.mjs`, `scripts/playtest.mjs`, `tests/routebot.mjs`) for when he asks.
- **Do run the unit tests** (`for t in tests/*.test.mjs; do node $t || exit 1; done`) before every push; they take seconds. Push only when they all pass.
- **One thing at a time**, Law plays it on his phone and says what's off; change it and push. Keep replies short.
- **Bump the build label** every push so he can see which version he's on (top left of the screen).
- **Tools in a cloud session:** Playwright's own browser download is blocked; install the npm package and use the system Chrome (`CHROME`, default `/usr/bin/google-chrome`). ffmpeg is installed. Blender: `pip install bpy` (Python 3.13).

## End of every session (required)

Update `HANDOFF.md` (finished, half-done, next; questions for Law under "Questions for Law"; known bugs), the milestone status in `ROADMAP.md`, and add any new decision to `docs/DECISIONS.md` with the date. The next session may be a different agent with no memory of yours: these files are the only memory.

## Technical rules

- **Plain JavaScript, no build step.** ES modules, canvas 2D, no frameworks, no bundler, no npm runtime dependencies, unless `docs/DECISIONS.md` says otherwise.
- **Mobile first.** A phone held upright, touch input, about 390×844 CSS pixels. Desktop with a mouse must also work.
- **Controls (swing):** landscape only; on a phone held upright the game box is turned 90° (`layout()` in `next/swing/main.js`). Left thumb: a round d-pad (8 directions, slide around it). ◀ ▶ walk, swim and pump the swing; on a wall or pole a fresh ◀ ▶ press jumps that way (toward a building's wall does nothing). ▲ grabs a wall or pole she's at (nothing grabs on its own) and climbs; ▼ climbs down (at the bottom she lets go). On the rope ▲ climbs it and ▼ lets it out. On a pole top she perches: ◀ ▶ leaps that way, ▼ climbs back down. Anywhere else on the screen: the hook goes exactly where you touch (any solid thing within reach, past anything in the way), hold to swing, lift to let go (Spider-Man is the reference). Right thumb: jump (on the rope: spring off; in the water: leap out; on a wall or pole: aimed with ◀ ▶, otherwise onward past a pole or away from a wall). Every touch takes its own finger. Keyboard: arrows/WASD, space or X jump, Z or Shift hook. Two fingers move the camera in the tower.
- **Performance budget:** 60 fps on a mid-range phone. Cache what doesn't change every frame (see `paintLayer` in `next/tower/main.js`); measure with CPU throttling before pushing visual work.
- **Platform layer:** anything that exists only in the app version (ads, purchases, haptics beyond `navigator.vibrate`, cloud saves) goes behind one module, `platform.js`, with browser stand-ins.
- **Game logic is testable.** Keep rules and physics free of rendering and DOM code so they run in Node. Run `for t in tests/*.test.mjs; do node $t || exit 1; done` before every commit and add a test for every new rule.
- **Size the canvas from its real box** (`getBoundingClientRect`), never from `100vh` or `innerHeight`. Exception: inside the turned landscape box, use its `clientWidth`/`clientHeight` (the bounding rect reports the turned size).
- **Art:** Law supplies painted art made from the prompts in his doc "Higher Ground art prompts". Keep it in the prototype's `art/` folder. Code-drawn art must match its palette: muted blue-grey and olive, warm amber lamplight.

## Where things are

| Path | What it is |
| --- | --- |
| `index.html` | Redirects to the current prototype |
| `next/tower/` | Tower home-base prototype: `tower.js` (logic), `main.js` (render and UI), `art/` |
| `next/swing/` | Swing prototype (painted course); `swing.js` is the physics every level uses |
| `next/demo/` | Demo level blockout: `level.js` (the level as data), `main.js` (renderer) |
| `tests/routebot.mjs` | Bot for data levels (follows `level.route`) |
| `tests/*.test.mjs` | Node tests |
| `tests/bot.mjs` | The course bot (beam search), replay and let-go windows |
| `scripts/record.mjs` | Films the bot playing a build (mp4) |
| `scripts/playtest.mjs` | Playtest report |
| `HANDOFF.md` | Session-to-session handoff |
| `ROADMAP.md` | Milestones and "done when" lists |
| `docs/design.md` | The design |
| `docs/DECISIONS.md` | Decision log |
