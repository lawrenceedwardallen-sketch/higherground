# Decision log

Settled decisions. Don't change one without Law. Newest first.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-15 | Water makes clay 1:1: each water cell turns one cell of earth into clay, soaking through clay to reach earth. Water on clay with no earth in reach makes mud. Damp dirt is no longer made by water. | Law: needs much more clay per water. |
| 2026-12-15 | The bucket keeps what you dig: dug clay (and mud) pours back out as clay. Last in, first out; the Pour button shows what comes next. | Law: dug clay must stay clay. |
| 2026-12-15 | Clay overhangs reach up to 8 cells from support; beyond that, clay drops. | Stops floating clay clusters while keeping ledges. |
| 2026-12-15 | Two builds: the root is the last approved build, `next/` is work in progress. | Law always has a working build and a clear test link. |
| 2026-12-15 | Touch: the tool acts above the finger. Ring at the aim point, a 48 px line from the ring's bottom edge to the fingertip; the gap grows with the ring at higher zoom. A magnifier was tried and rejected. | Law: the finger must sit at the tip of the line, never on the ring. |
| 2026-12-15 | Claude is the main builder. Codex gets only small, fully specified tasks. | Codex's first run ignored the repo rules and needed cleanup. |
| 2026-12-15 | All earth absorbs water; stone doesn't. Ponds are lined with stone. | Water must visibly change the ground, and ponds must hold water. |
| 2026-12-15 | The water tool decides per stroke: start on water to fill, elsewhere to pour. | Pouring beside water kept scooping it back up. |
| 2026-12-14 | Commits go to `main`, which deploys to GitHub Pages; `main` must always play. | Law playtests from one phone link. |
| 2026-12-14 | Three modes: Story, Sandbox, Endless raid. | Story is played once; the endless modes give replay value. |
| 2026-12-14 | Each story era ends in a raid. Raids are defended by construction only, no combat. | Keeps "construction is the game". |
| 2026-12-14 | Lost villagers become cute floating angels. Lost villagers do not come back as attackers. | Comic loss raises the stakes without turning grim. |
| 2026-12-14 | Villagers are simple walkers with needs (shelter, a route), no jobs or hunger. Score = villagers sheltered, in 1–3 stars. | Gives levels a purpose and shows scale. |
| 2026-12-14 | Level flow: untimed build phase; the player chooses when to bring the storm. | Keeps the calm while adding stakes. |
| 2026-12-14 | Business model: free version with ads (eras 1–2) plus a one-time premium unlock (no ads, eras 3–7, sandbox, endless raid). | Free funnel; premium sells the replayable parts. |
| 2026-12-14 | Material ladder follows the history of building: dirt, water and clay, adobe, fired brick, stone, mortar, glass. | Materials are made, not just unlocked. |
| 2026-12-14 | Progression on three axes: new tools, tool levels, carrying capacity. | Each gives a different kind of growth. |
| 2026-12-14 | Gathering is part of play: dig to fill the bucket, switch tools to pour. One finger acts; tool switch is one tap. | Gives material value; avoids gesture conflicts. |
| 2026-12-14 | Built and playtested in the browser; wrapped as an app (Capacitor) at milestones. A Godot port is considered only if the browser can't keep up. | Fastest playtesting; both AIs are strongest in JavaScript. |
| 2026-12-14 | Higher Ground is 2D and touch-first. The 3D version is the sequel, Sky's Limit. | 2D makes the material simulation achievable. |
