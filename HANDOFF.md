# Handoff

## Where we are (2026-12-16)

Higher Ground was rebuilt from scratch. It is now a side-view grappling-hook platformer in a flooded, emptied world, with a tower home base (`docs/design.md`). The falling-sand construction game, its levels, villagers, raids, Build Lab and homeworld are gone from `main`; they live in git history at commit `709a00e` (pushing a separate archive tag or branch was refused by this environment).

What exists:

- `next/tower/`: the tower home-base prototype (build t3). Snap rooms in two columns either side of a ladder shaft on a concrete base in open water; villagers keep a day (work, home, sleep); drag a villager onto a room to house or employ them; collect bubbles; decorate rooms with wallpaper, floors and furniture; scavenging stands in for missions and brings back materials, decor and sometimes a survivor. Painted backdrop from Law's concept art, live water with reflection, lamplight by time of day. Cached layers keep it at about 46 fps under 4x CPU throttle.
- `tests/tower.test.mjs`: tower logic tests.
- The site root and `next/` redirect to the tower prototype.

Law is generating art with ChatGPT from his doc "Higher Ground art prompts". The materials and building-piece prompts there are obsolete since building in the world was dropped.

## Next

P1 in `ROADMAP.md`: the swing prototype. Wait for Law's go-ahead; he asked for brainstorming only.

## Questions for Law

- What caused the flood, and how much does the game say?
- The ending's one clear action.
- Should tower rooms stay player-built, or does the tower grow with the story?
- Her name; whether there is a radio voice.

## Known bugs

- Tower prototype: the "Quarry" room is ground-only and doesn't fit a tower in water; scavenging is a timer, not a mission.
