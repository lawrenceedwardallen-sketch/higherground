# Higher Ground

A side-view grappling-hook platformer for phones. The world has flooded and emptied; one girl swings over drowned towns to rescue survivors and bring them home to a tower that keeps climbing above the water.

**Live:** https://lawrenceedwardallen-sketch.github.io/higherground/ (currently the tower prototype)

## For AI agents

Start with `AGENTS.md`, then `HANDOFF.md`, `ROADMAP.md` and `docs/design.md`.

## Run locally

`python3 -m http.server 8000` in the repo root, then open http://localhost:8000/next/tower/.

Tests: `for t in tests/*.test.mjs; do node $t || exit 1; done`
