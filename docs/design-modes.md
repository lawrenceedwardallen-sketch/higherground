# Higher Ground: modes and progression

## The three modes

Higher Ground has three modes: a story campaign that's played once, and two endless modes that keep players coming back.

| Mode | What it is | Goal | Free or premium |
| --- | --- | --- | --- |
| Story | Seven eras of building, each ending in a raid | Shelter villagers, earn stars | Eras 1–2 free, the rest premium |
| Sandbox | Unlimited materials, disasters on demand | None; build freely | Premium |
| Endless raid | Waves of attackers with build phases between | Survive as many waves as possible | Premium |

## Story mode

Story mode follows the seven-era chapter ladder in `design-materials.md`: earthworks, mud and clay, adobe, fire, stone, mortar, glass. Each era has several building levels and ends in a raid.

Every level runs the same loop:

1. **Build.** Calm and untimed. Villagers walk around while the player digs, pours and shapes.
2. **Bring the storm.** The player starts the disaster when ready. Villagers head for safety along whatever route the build gives them.
3. **Score.** Stars for how many villagers made it: one for the minimum, two for everyone, three for everyone plus one bonus condition.
4. **Rebuild and retry,** or move on.

## How each era is built

Every era introduces one new material and runs through three kinds of challenge, in this order:

1. **Height (tutorial).** Introduces the era's material with a building goal and no villagers at risk: reach a mark, hold a shape, survive a test. Low pressure; it's about learning how the material behaves.
2. **Survival (the core).** Villagers plus a disaster, using the new material under pressure. Usually three per era, each with its own twist.
3. **Raid (the boss).** The era finale: defend the village with everything learned so far.

That's about five levels an era (1 height + 3 survival + 1 raid), around 35 across seven eras. Eras 1–2, the free chapter, come to about 10 levels.

Example height tutorials:

| Era | Material | Height tutorial |
| --- | --- | --- |
| 1 | Dirt | Build a mound up to the flag (piling and slopes) |
| 2 | Clay | Build a ledge out over a gap (reach and overhangs) |
| 3 | Adobe | Shape clay, let it dry, survive a light rain (drying and its weakness) |
| 4 | Fired brick | Fire a wall and hold back a flood (committing with fire) |

Ideas to fold in:

- **Forecast line:** in survival levels, a dashed line shows how high the water will reach, so building height stays a skill everywhere.
- **Swappable third star:** stars one and two come from the level's main goal; the third is a level-specific bonus (everyone dry, build above the line, use under 500 dirt, no clay, keep the pond full).

## Difficulty ramps (notes)

Disasters get harder level by level and era by era. Knobs to turn:

- **Rain:** ratchet the rain rate (drops a tick) and storm length up at higher difficulty. Flooding is nonlinear (the valley drains into the low ground), so small steps matter: retune with headless runs, as for era 1.
- **Lightning** (built as level knobs; see `createStorm` in `next/src/storm.js` and `LIGHTNING_PRESETS` in `levels.js`), from gentle to brutal:
  1. More strikes a second, and a longer reach (bolts seek tall things from farther away).
  2. **Storm cell:** strikes come from a dark cloud that drifts across the map, so danger sweeps over the village instead of landing at random. Readable: you see it coming.
  3. **Wet ground conducts:** a strike also kills anyone standing on wet ground (clay, damp dirt, puddles) within a few cells. Ties lightning to the rain ratchet: the wetter the storm, the deadlier each bolt.
  4. **Forked bolts:** one strike splits and hits the two tallest things nearby.
  5. **Wildfire weather:** dry grass and wind push fires toward the village.
- **Earthquakes:** longer shakes, a lower slenderness limit, aftershocks.

## Villagers and scoring

Villagers give every level its purpose. The score is how many make it through the disaster.

- **Villagers:** simple walkers, Lemmings-style. They walk on what you build, climb small steps and turn at walls. They need things (shelter, a route to high ground, a bridge) but have no jobs, hunger or schedules.
- **Stars:** one star for the minimum number sheltered, two for everyone, three for everyone plus one bonus condition (the structure stands, no brick cracks). No scoring for speed or efficiency.
- **Losses:** a villager who doesn't make it disappears in a puff and floats away as a cute angel. Quick and comic: no bodies, no blood.
- **Carry-over:** sheltered villagers move on to the next level and chapter. The village grows, and the campaign score is its population.
- **Preview walker:** a ghost villager walks the route before the storm so problems show in advance.
- **Open question:** are villagers named individuals or a headcount?

## Raids

Raids test what you've built against attackers instead of weather. The rule that keeps them part of this game: **defense through construction, not combat.** No soldiers, turrets or shooting. Attackers walk, climb and dig. The player's structures stop them, redirect them or wash them away.

**Era raids** close each era of story mode. Defenses use that era's materials:

| Era | Attacker (proposed) | Defenses available |
| --- | --- | --- |
| 1. Earthworks | Wolves | Mounds, moats, steep embankments |
| 2. Mud and clay | Wolves | Clay walls, flooded ditches |
| 3. Adobe | Raiders | Shelters, enclosed walls |
| 4. Fire | Raiders | Brick walls, fire channels |
| 5. Stone | Raiders that climb | Stone walls, arches, overhangs |
| 6. Mortar | Raiders that dig | Bonded fortifications |
| 7. Glass | Final siege | Everything |

**Endless raid mode** turns raids into a standalone mode. Waves get bigger and smarter, with a build phase between each. The score is waves survived.

Attackers that dig through walls are the best part, since the falling-sand simulation turns every siege into a crumbling battlefield. They're also the hardest AI in the game, so they come last.

## Sandbox mode

Sandbox is story mode with the goals turned off, so it costs little to build once story mode exists.

- Every unlocked material and tool, in unlimited amounts.
- Disasters on demand: pick the event and its strength, and trigger it any time.
- Optional villagers, so the player can test a build against a storm without scoring.
- Deliberate destruction is welcome. Flooding your own village to watch the angels float up is a feature.

## Player progression

The player grows along three axes, and each one does a different job:

| Axis | What it gives | Design rule |
| --- | --- | --- |
| New tools | New things you can do: shovel, bucket, torch, pickaxe, axe, kiln | Each tool unlocks a material tier; the big moments of the campaign |
| Tool levels | Existing actions feel better: bigger scoops, faster digging | Every level must be visible and audible, never just a stat |
| Carrying capacity | How much you can build in one go | Tie each tier to what it lets you build (a full wall layer), never to saving trips |

Tool switching stays one tap within thumb reach. The toolbar starts with Dig and Pour and grows only as tools unlock. An inventory row shows every material carried (dirt, clay, water so far); tapping one picks it for pouring.

## Business model

A free version with ads, plus a one-time premium unlock. Premium sells the replayable parts of the game.

| | Free | Premium (one-time) |
| --- | --- | --- |
| Story eras 1–2 (dirt and clay) | Yes | Yes |
| Story eras 3–7 | No | Yes |
| Sandbox | No | Yes |
| Endless raid | No | Yes |
| Ads | Yes | None |

Ads only work in the app versions, not the browser build. A sand game will draw kids, which limits ad tracking, so plan for lower ad revenue and the compliance work that comes with child audiences.

At launch: the App Store and Google Play. Steam on PC is a second market for later.

## Open questions

- [ ] Which ad formats? Optional rewarded ads keep the calm; forced full-screen ads break it.
- [ ] Are villagers named individuals or a headcount?
- [ ] Raid attackers by era: are wolves and raiders right, or something else?
- [ ] Does the free version include era 1's raid as a taste of raids?
- [ ] What does the player earn in endless raid: just a high score, or unlocks too?
- [ ] Price of the premium unlock.
