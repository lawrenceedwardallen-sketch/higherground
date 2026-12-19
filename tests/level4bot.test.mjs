// Level 4, start to finish, by a bot (tests/routebot.mjs): from the start it
// tries every kind of input a thumb could give and keeps the runs that get
// furthest along the level's route, until one reaches the dock by the boat.
// Drones off: this checks the level can be got through, piece by piece; a
// failure prints how far it got (the last route point reached), so the
// stuck section is named. Slow (a few minutes): it runs before every push.
import assert from 'node:assert/strict';
import { solveRoute } from './routebot.mjs';
import { ROOMS } from '../next/demo/rooms.js';

const lv = ROOMS.level4();
const t0 = Date.now();
const r = solveRoute(lv, { width: 4, rounds: 200, toEnd: true });
const reached = r.rescued ? lv.route.length - 1 : Math.floor(r.prog);
const at = lv.route[Math.min(reached + 1, lv.route.length - 1)];
console.log(`level 4 bot: ${r.rescued ? 'reached the end' : `stuck after route point ${reached}, heading for ${at}`} in ${r.t.toFixed(0)} s of play (${((Date.now() - t0) / 1000).toFixed(0)} s to search)`);
assert.ok(r.rescued, `Level 4: the bot can't get past route point ${reached} (stuck near ${Math.round(r.x)},${Math.round(r.y)})`);
