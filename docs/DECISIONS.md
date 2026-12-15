# Decision log

Settled decisions. Don't change one without Law. Newest first.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-15 | Deep ground is stronger: natural ground's reach is 5 at the surface plus 1 for every 2 cells below the original surface, up to 60. Caves and tunnels dug deep hold; near the surface, wide roofs still cave in. | Law: digging deep underground shouldn't bring everything down. |
| 2026-12-15 | Storm turned up to 4x rain (12 drops a tick) for 30 s. An untouched site now floods about 45 cells deep and loses everyone. Lightning that strikes water and fries swimmers is wanted later. | Law: 6 of 8 survived with no building; too easy. |
| 2026-12-15 | The storm (M3b): "Bring the storm" starts 20 s of rain across the world. Drops are particles that land as water. Ground soaks water up to 4 cells deep (SOAK_DEPTH), turning it to clay; beyond that it's saturated and water pools and floods. Villagers run for higher ground. Score after the water settles: 1 star for half sheltered, 2 for all, 3 for all and nobody wet. Try again replays the same site (seeded); building is allowed during the storm for now. The goal flag is gone. | Law: start M3; make the storm the level. |
| 2026-12-15 | Villagers look before stepping: they won't step down more than 6 cells or into water (falls still happen when ground gives way). Digging out is slower (5 cells a second) and dug dirt is thrown 5 to 12 cells away down the lower side, so heaps don't refill the hole. | Law: villagers were reckless and dug out too fast; one got stuck as if in quicksand. |
| 2026-12-15 | Buried villagers dig upward through dirt and clay, tossing each cell aside (nothing created or destroyed); stone traps them. Villagers are lost by a fall over 24 cells, swimming over 10 s with no shore, or 5 s trapped under stone. Each loss is a puff of cloud, a soft harp chime, and a little angel (white robe, gold halo, flapping wings, closed happy eyes) that drifts up, swaying, and fades over 3.5 s. | Law: villagers floated up through dirt; losses need the cute angels. |
| 2026-12-15 | Water moves sideways only toward a place it can drop (looking up to 48 cells along its row, enough to level a pond); otherwise it rests. Life on still water is drawn, not simulated: a gently bobbing surface line and drifting glints. | Law: random wandering jittered; fully still water looked dead. |
| 2026-12-15 | Look test (pulled from M6): the world is painted at 4 pixels per cell, smoothed with two passes of EPX, with fine grain, water darkening with depth, a bright water surface and a light rim on top edges. Simulation unchanged. | Law: dirt and water felt too pixelated. |
| 2026-12-15 | Natural ground (packed earth, grass, pond lining) follows the same reach rule as clay, with a reach of 5. Past it, ground caves in as loose dirt. Replaces the old slow random cave-ins. | Law: dug-out roofs hung on too long; "dig under your own stuff and it collapses" should be a readable rule. |
| 2026-12-15 | Dirt and clay sink through water. Dirt that touches water becomes clay 1:1 either way round. Clay underwater can't stick, so it sinks. Clay with no dirt to soak into holds water instead of turning to mud. | Law: dirt poured into water must feel like water poured on dirt. |
| 2026-12-15 | Hold-to-scroll arrows on the left and right screen edges, in addition to two-finger pan. | Law: zooming to move sideways felt janky. |
| 2026-12-15 | Water makes clay 1:1: each water cell turns one cell of earth into clay, soaking through clay to reach earth. Damp dirt is no longer made by water. | Law: needs much more clay per water. |
| 2026-12-15 | Inventory: Dig scoops dirt, clay (mud counts as clay) and water into separate counts, each with its own 1,200 limit. An inventory row shows all three; tapping one selects it and switches to Pour. The separate Water tool is gone. | Law: see everything carried and pick what to pour. |
| 2026-12-15 | Clay support is measured in sideways steps from non-clay ground: resting on clay costs nothing, hanging off clay beside it costs one step. Past 8 steps, clay drops. | Stops endless diagonal staircases (Law); pillars stand, ledges reach 8 cells, arches can span about 16. |
| 2026-12-15 | The pond is lined with sealed earth: looks and digs like packed dirt (dug up, it's ordinary dirt) but doesn't absorb water. | Law: the stone lining looked wrong and stayed behind floating. |
| 2026-12-15 | Two builds: the root is the last approved build, `next/` is work in progress. | Law always has a working build and a clear test link. |
| 2026-12-15 | Touch: the tool acts above the finger. Ring at the aim point, a 48 px line from the ring's bottom edge to the fingertip; the gap grows with the ring at higher zoom. A magnifier was tried and rejected. | Law: the finger must sit at the tip of the line, never on the ring. |
| 2026-12-15 | Claude is the main builder. Codex gets only small, fully specified tasks. | Codex's first run ignored the repo rules and needed cleanup. |
| 2026-12-15 | All earth absorbs water; stone and sealed earth don't. | Water must visibly change the ground, and ponds must hold water. |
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
