# Handoff

Update this file at the end of every session. The next session may be a different agent with no memory of yours.

## Last session

- **Date:** 2026-12-14
- **Agent:** Codex
- **Milestone:** M2, Water and clay — in progress; touch aim offset restored
- **Branch:** `codex/m1-world-camera` (updated in draft PR #1; phone preview mirrored on GitHub Pages)

## State of the game

The single-file prototype has been split into ES modules under `src/`. The world now scales to at least three screen widths and two screen heights at its default zoom. It uses 32×32 simulation chunks that sleep when quiet and wake with their neighbours when touched. Touch actions have a 56 px upward aim offset with a tether to the finger. M2 adds a water tool, separate water carry limit, a pond, cellular water flow, and damp dirt/clay/mud reactions with mud drying back to clay. Add `?debug` to show fps and awake chunk count.

The build has not been run or playtested on a phone. M1 remains incomplete: headless simulation tests, phone performance, and the original prototype regression check remain. M2 reaction tests are also outstanding.

## Next

Review and playtest the touch offset and water/clay loop on the GitHub Pages preview. Add and run the M1 and M2 headless checks, verify grain conservation, chunk wake/sleep, water reactions and original prototype interactions, then complete the phone performance check before merging.

## Questions for Law

Please confirm the 56 px touch aim offset feels right on your phone.

## Known bugs

- Camera, touch aim offset, and water/clay reactions have not been playtested on a phone.
- Performance at 60 fps and the original prototype interactions remain unverified.
