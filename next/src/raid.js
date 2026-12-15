// Raids: wolves that come for the village. No DOM here.
//
// Wolves follow the same ground rules as villagers, with their own limits:
// they climb steps of up to WOLF_STEP cells, jump down drops of up to
// WOLF_LEAP cells, and won't go into water. So walls, deep pits and moats
// all stop them. A wolf that reaches a villager carries one off (an angel)
// and runs home; a wolf that can't find a way in gives up after a while and
// slinks off. The raid ends when every wolf has come and gone.
import { EMPTY, WATER, crushedAt, fireAhead, isSolid, nearFire } from './sim.js';

export const WOLF_BODY = 3;
export const WOLF_STEP = 2;
export const WOLF_LEAP = 6;
const WOLF_SPEED = 0.22;
const GIVE_UP = 60 * 12;            // ticks a wolf keeps trying before it leaves
const REACH = 2;                    // cells: close enough to catch a villager

function cell(world, x, y) {
  if (x < 0 || x >= world.width || y >= world.height) return 255;
  if (y < 0) return EMPTY;
  return world.cells[y * world.width + x];
}
const solidAt = (world, x, y) => { const c = cell(world, x, y); return c === 255 || isSolid(c); };
function clear(world, x, y) {
  if (x < 0 || x >= world.width) return false;
  for (let i = 0; i < WOLF_BODY; i += 1) if (cell(world, x, y - i) !== EMPTY) return false;
  return true;
}
function ground(world, x) {
  let y = 0;
  while (y < world.height - 1 && !solidAt(world, x, y + 1) && cell(world, x, y + 1) !== WATER) y += 1;
  return y;
}

export function createRaid(count = 0, every = 4, den = 0.02) {
  return { phase: 'build', ticks: 0, count, every, den, spawned: 0, turnedAway: 0, caught: 0, closest: Infinity, result: null, total: 0 };
}

export function startRaid(world, raid) {
  raid.phase = 'raid';
  raid.ticks = 0;
  raid.spawned = 0;
  raid.turnedAway = 0;
  raid.caught = 0;
  raid.closest = Infinity;
  raid.total = world.villagers.length + (world.lost || 0);
  world.wolves = [];
  world.raid = true;
}

function spawnWolf(world, raid) {
  const fromLeft = raid.spawned % 2 === 0;
  const x = Math.round(fromLeft ? world.width * raid.den : world.width * (1 - raid.den));
  world.wolves.push({ x, y: ground(world, x), fx: x, dir: fromLeft ? 1 : -1, home: x, state: 'hunt', t: 0, phase: 0, fallen: 0 });
  raid.spawned += 1;
}

function stepWolf(world, raid, w) {
  w.t += 1;
  w.phase += 1;
  // Falling.
  const under = cell(world, w.x, w.y + 1);
  if (under === EMPTY) { w.y += 1; w.fallen += 1; return; }
  if (under === WATER || cell(world, w.x, w.y) === WATER) { w.gone = 'swept'; return; }
  // Caught by fire or crushed by falling stone: gone in a puff.
  if (nearFire(world, w.x, w.y, WOLF_BODY) || crushedAt(world, w.x, w.y, WOLF_BODY)) {
    w.gone = 'burned';
    raid.turnedAway += 1;
    if (world.puffs) world.puffs.push({ x: w.fx, y: w.y, t: 0 });
    return;
  }
  w.fallen = 0;

  if (w.state === 'hunt') {
    // Head for the nearest villager.
    let target = null;
    let best = Infinity;
    for (const v of world.villagers) {
      const d = Math.abs(v.x - w.x) + Math.abs(v.y - w.y) * 0.5;
      if (d < best) { best = d; target = v; }
    }
    if (target) raid.closest = Math.min(raid.closest, Math.abs(target.x - w.x));
    if (target && Math.abs(target.x - w.x) <= REACH && Math.abs(target.y - w.y) <= 3) {
      target.caught = true;
      raid.caught += 1;
      w.state = 'home';
      w.dir = Math.sign(w.home - w.x) || 1;
      w.fx = w.x;
      return;
    }
    if (!target || w.t > GIVE_UP) { w.state = 'leave'; raid.turnedAway += 1; w.dir = Math.sign(w.home - w.x) || 1; w.fx = w.x; return; }
    const want = Math.sign(target.x - w.x);
    if (want && want !== w.dir && w.t % 30 === 0) { w.dir = want; w.fx = w.x; }
  }
  // Back at the den (or the world's edge): gone.
  if ((w.state === 'home' || w.state === 'leave') && (Math.abs(w.x - w.home) <= 1 || w.x <= 1 || w.x >= world.width - 2)) { w.gone = w.state; return; }

  w.fx += w.dir * WOLF_SPEED;
  const nx = Math.round(w.fx);
  if (nx === w.x) return;
  if (nx < 0 || nx >= world.width) { w.gone = w.state; return; }
  if (cell(world, nx, w.y) === WATER || cell(world, nx, w.y + 1) === WATER) { turn(w); return; }
  // Wolves won't walk into fire: a burning line turns them back.
  if (fireAhead(world, w.x, w.y, w.dir, WOLF_BODY, 2)) { turn(w); return; }
  if (clear(world, nx, w.y)) {
    if (!solidAt(world, nx, w.y + 1)) {
      let drop = 1;
      let c = cell(world, nx, w.y + 1);
      while (c === EMPTY && drop <= WOLF_LEAP + 1) { drop += 1; c = cell(world, nx, w.y + drop); }
      if (c === WATER || drop > WOLF_LEAP) { turn(w); return; }
    }
    w.x = nx;
    return;
  }
  for (let up = 1; up <= WOLF_STEP; up += 1) {
    if (clear(world, nx, w.y - up) && clear(world, w.x, w.y - up)) { w.x = nx; w.y -= up; return; }
  }
  turn(w);
}

function turn(w) {
  w.dir = -w.dir;
  w.fx = w.x;
}

// Advance the raid one tick (60 a second). Returns the result when done.
export function stepRaid(world, raid) {
  if (raid.phase !== 'raid') return null;
  raid.ticks += 1;
  if (raid.spawned < raid.count && raid.ticks % Math.round(raid.every * 60) === 1) spawnWolf(world, raid);
  for (const w of world.wolves) stepWolf(world, raid, w);
  world.wolves = world.wolves.filter((w) => !w.gone);
  if (raid.spawned >= raid.count && world.wolves.length === 0) {
    raid.phase = 'done';
    world.raid = false;
    const saved = world.villagers.length;
    const total = raid.total;
    let stars = 0;
    if (total > 0 && saved * 2 >= total) stars = 1;
    if (saved === total) stars = 2;
    // Third star: no wolf ever got within 15 cells of a villager.
    if (stars === 2 && raid.closest > 15) stars = 3;
    raid.result = { saved, total, lost: total - saved, stars, raid: true, turnedAway: raid.turnedAway };
    return raid.result;
  }
  return null;
}

export function wolvesLeft(raid) {
  return Math.max(0, raid.count - raid.spawned);
}
