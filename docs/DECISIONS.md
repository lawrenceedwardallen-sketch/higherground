# Decisions

Newest first. Decisions about the archived sand game (before 2026-12-16) are in git history at commit `709a00e`.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-16 | Point and shoot: touching the screen throws the hook at that spot; it sticks to the first solid thing on the line within 360 px (roofs, walls, poles, signs, branches, drones), with a little aim assist (up to ±0.2 rad). No auto-reel: the rope takes 94% of the shot length, capped so the bottom of the arc stays above the water (a longer shot tugs her in). When the rope goes taut her speed is turned along the arc, not lost. Jump on the rope zips her up it. The hook button is gone. | Law: choose where the hook goes; swinging felt clunky; wants a Spider-Man feel. |
| 2026-12-16 | Swing goes landscape-only with on-screen buttons: a ◀ ▶ pad on the left (walk on roofs at 150 px/s, swim, pump the swing, a little air control) and jump + hook buttons on the right. The hook fires toward the held direction, else the way she faces. On an upright phone the whole game is turned 90° so it works with rotation lock on; ⛶ asks Android for full screen and a landscape lock. Replaces the one-thumb press-left/right scheme. | Law: turn it horizontal, add directional buttons to walk and swim. |
| 2026-12-16 | Swing controls: press on her right or left side to reach that way. Hold = hook the best anchor in reach (320 px) on that side and above her, reeling in while held; let go = fly, keeping 110% of the speed plus a small lift. A quick tap on a roof is a hop. Grabs longer than 230 px yank her in to 230 so swings stay above the water. | First pass at "feel first"; all numbers are in `P` at the top of `next/swing/swing.js` for tuning. |
| 2026-12-16 | Falling in: she floats and swims (hold to swim that way); low wrecks, rafts and boats can be climbed onto; after 7 s she's pulled back to the last roof she landed on. | A setback, not death (design). |
| 2026-12-16 | Drones sweep a searchlight; once it touches her it locks on and follows until she breaks line of sight (the bus shelter roof is cover) or leaves its reach. 1.2 s in the light = caught, back to the last roof. Hooking a drone yanks it into the water for 10 s. | Portal-style rule: predictable, telegraphed, beaten without combat. |
| 2026-12-16 | Swing prototype camera: about 760 world px across in landscape, 520 in portrait. Landscape plays best. | Side-scrolling needs width. |
| 2026-12-16 | The game is rebuilt as a side-view grappling-hook platformer in a flooded, emptied world, with a tower home base. The falling-sand construction game is archived (removed from `main`, kept in history at `709a00e`). | Law: building in the sand game wasn't fun; the village concept and the flooded world are the game. |
| 2026-12-16 | No building out in the world; the hook is the only tool (swing, pull, pin ropes). | Law. |
| 2026-12-16 | No combat. Threats follow Portal's turrets: evacuation drones (main antagonist), something under the water, crows, the storm. | Law: enemies without combat, like Portal. |
| 2026-12-16 | No people in the world except the survivors you rescue. | Law. |
| 2026-12-16 | One protagonist. Theme: every generation adapts to overcome the obstacles left by the one before; the world isn't fixed, it stops getting worse and you keep building. | Law. |
| 2026-12-16 | Art direction: painted, muted blue-grey and olive, warm amber lamplight, from Law's concept art; Law makes art with ChatGPT from the prompts doc. | Law's concept images. |
| 2026-12-16 | Tower prototype layout: two wide room columns either side of a ladder shaft, on a concrete base in open water, dock as the only way in or out. | Law's tower concept image. |
