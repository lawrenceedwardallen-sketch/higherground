# Handoff

Update this file at the end of every session. The next session may be a different agent with no memory of yours.

## Last session

- **Date:** 2026-12-14
- **Agent:** Codex
- **Milestone:** M1, World, camera and engine structure — in progress
- **Branch:** `codex/m1-world-camera`

## State of the game

The single-file prototype has been split into ES modules under `src/`. The world now scales to at least three screen widths and two screen heights at its default zoom. It uses 32×32 simulation chunks that sleep when quiet and wake with their neighbours when touched or changed. Touch controls latch into a camera gesture when a second finger lands; desktop controls include wheel zoom and right- or space-drag panning. Add `?debug` to show fps and awake chunk count.

The build has not been run or playtested on a phone. M1 is not complete: the headless simulation tests, phone performance check and regression check for the original prototype loop remain.

## Next

This work is on a draft pull request from `codex/m1-world-camera`. Finish the M1 checks in `ROADMAP.md` before merging it to `main`: add and run the headless simulation tests, verify grain conservation and chunk wake/sleep behavior, and have Law play the deployed build on his phone. Record any issues first.

## Questions for Law

None yet.

## Known bugs

- The new camera and chunked simulation have not been playtested on a phone.
- Performance at 60 fps and all original prototype interactions remain unverified.
