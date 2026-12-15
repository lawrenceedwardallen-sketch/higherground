# Higher Ground

A 2D touch-screen construction sandbox. Dig and pour raw earth with your finger, turn it into clay, brick, stone and glass, and keep your villagers safe from the storm.

**Approved build:** https://lawrenceedwardallen-sketch.github.io/higherground/

**Work in progress:** https://lawrenceedwardallen-sketch.github.io/higherground/next/

## For AI agents

Start with `AGENTS.md`, then `HANDOFF.md` and `ROADMAP.md`.

## Docs

- `docs/design-materials.md`: materials, reactions, tools, disasters, chapters
- `docs/design-modes.md`: modes, villagers and scoring, raids, progression, business model
- `docs/DECISIONS.md`: decision log
- `docs/original-concept.md`: the original 3D concept

## Run locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000/next/. Run the simulation tests with `node tests/sim.test.mjs`.
