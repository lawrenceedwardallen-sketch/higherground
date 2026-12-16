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

## Workflow (from 2026-12-16, Law on the Max plan)

Law has more usage now, but asked not to burn it. Spend it where it catches problems before he plays, not on ceremony.

- **A video with every playable build.** `node scripts/record.mjs out.mp4 [--level demo]` films the course bot playing the prototype on an emulated Pixel 7 (915×412 landscape) and writes an mp4. Watch it yourself (a contact sheet: `ffmpeg -i out.mp4 -vf "fps=1,scale=458:-1,tile=2x5" -frames:v 1 sheet.jpg`), then send it to Law with the live link. Film once per push, not per tweak.
- **A playtest report on every level change.** `node scripts/playtest.mjs [demo]`: did the bot finish, how long, and for every let-go how much earlier or later a thumb could release and still make the next shot. Tight moments (under 100 ms in total) are the hardest spots; say where they are.
- **A second pair of eyes on big builds only.** A new level, a new system, or a physics change: before pushing, start one fresh agent that hasn't seen the work to read the diff, play the video and the tests, and report problems. Not for small fixes or tuning.
- **Long unattended runs.** Law can hand over a whole milestone and walk away. Keep the task list current, decide reasonable things yourself and note them in HANDOFF.md, and send him a clip whenever there's something worth playing. Stop only for calls that are his (story, design direction, anything hard to undo).
- **Usage budget.** One helper agent at a time unless parallel side jobs were agreed; don't re-read big files you already have; don't re-film or re-run the reviewer to check trivial changes.
- **Tools in a cloud session:** Playwright's own browser download is blocked; install the npm package (`npm i playwright` in a scratch folder, `PLAYWRIGHT=/that/folder/node_modules/playwright`) and use the system Chrome (`CHROME`, default `/usr/bin/google-chrome`). ffmpeg is installed.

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
