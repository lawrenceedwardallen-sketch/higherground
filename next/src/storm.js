// The storm: rain, its timer, and the level's score. No DOM here.
//
// Rain is drawn as falling drops (cheap particles). A drop that reaches
// anything solid or any water becomes one cell of water just above it, and
// from there the normal simulation takes over: it soaks into the ground
// (turning it to clay) and, once the ground is saturated, pools and floods.
import { EMPTY, LIGHTNING_KILL, WATER, lightning, setCell, strikeTarget } from './sim.js';
import { BODY } from './villagers.js';
import { WOLF_BODY } from './raid.js';

export const STORM_SECONDS = 30;
export const SETTLE_SECONDS = 4;      // after the rain, before scoring
export const MAX_WAIT_SECONDS = 14;   // wait this long at most for swimmers
const DROPS_PER_TICK = 12;            // across the whole world
const DROP_SPEED = 2.2;               // cells per tick

// bolts: lightning strikes a second (0 for plain rain).
export function createStorm(rate = DROPS_PER_TICK, seconds = STORM_SECONDS, bolts = 0) {
  return { phase: 'build', ticks: 0, after: 0, drops: [], wet: new Set(), result: null, rate, seconds, bolts, flashes: [], struck: 0 };
}

// One lightning strike somewhere across the world. It lands on the tallest
// thing near where it comes down (see strikeTarget). Villagers and wolves
// it hits, stands next to, or who are swimming in water it touches are lost.
export function strike(world, storm, x0) {
  const creatures = [
    ...world.villagers.map((v) => ({ x: v.x, y: v.y, height: BODY, v })),
    ...(world.wolves || []).map((w) => ({ x: w.x, y: w.y, height: WOLF_BODY, w })),
  ];
  const hit = strikeTarget(world, x0, creatures);
  if (!hit) return null;
  // The ground under a creature that was hit takes the bolt too.
  let gx = hit.x;
  let gy = hit.y;
  if (hit.creature) gy = hit.creature.y + 1;
  const water = lightning(world, gx, gy);
  const zapped = (x, y) => Math.abs(x - hit.x) <= LIGHTNING_KILL && Math.abs(y - gy) <= LIGHTNING_KILL + 4;
  const inWater = (x, y) => water.has(y * world.width + x) || water.has((y + 1) * world.width + x);
  for (const v of world.villagers) {
    if (zapped(v.x, v.y) || inWater(v.x, v.y)) { v.struck = true; storm.struck += 1; }
  }
  for (const w of world.wolves || []) {
    if (zapped(w.x, w.y) || inWater(w.x, w.y)) {
      w.gone = 'struck';
      if (world.puffs) world.puffs.push({ x: w.fx, y: w.y, t: 0 });
    }
  }
  if (world.wolves) world.wolves = world.wolves.filter((w) => !w.gone);
  const flash = { x: hit.x, y: hit.y, t: 0, seed: Math.floor(Math.random() * 1e9) };
  storm.flashes.push(flash);
  return flash;
}

export function startStorm(world, storm) {
  storm.phase = 'rain';
  storm.ticks = 0;
  storm.after = 0;
  storm.drops = [];
  storm.result = null;
  storm.wet = new Set();
  storm.total = world.villagers.length + (world.lost || 0);
  world.storm = true;
}

function landDrop(world, d) {
  const x = Math.round(d.x);
  let y = Math.floor(d.y);
  if (y < 0) return false;
  if (y >= world.height) return true;
  const c = world.cells[y * world.width + x];
  if (c === EMPTY) return false;
  // Hit something: become water in the open cell just above.
  while (y > 0 && world.cells[(y - 1) * world.width + x] !== EMPTY) y -= 1;
  if (y > 0) setCell(world, x, y - 1, WATER, true);
  return true;
}

// Advance the storm one tick. Returns the result once the level is scored.
export function stepStorm(world, storm, rng = Math.random) {
  for (const f of storm.flashes) f.t += 1;
  storm.flashes = storm.flashes.filter((f) => f.t < 24);
  if (storm.phase === 'build' || storm.phase === 'done') return null;
  storm.ticks += 1;
  for (const v of world.villagers) if (v.swim > 0) storm.wet.add(v);

  if (storm.phase === 'rain') {
    // Fractional rates: the remainder is a chance of one more drop.
    const drops = Math.floor(storm.rate) + (rng() < storm.rate % 1 ? 1 : 0);
    for (let i = 0; i < drops; i += 1) {
      storm.drops.push({ x: 1 + rng() * (world.width - 2), y: -rng() * 20 });
    }
    // Lightning: no strikes in the first two seconds, so it doesn't land
    // before the player sees the storm coming.
    if (storm.bolts > 0 && storm.ticks > 120 && rng() < storm.bolts / 60) {
      strike(world, storm, Math.floor(rng() * world.width));
    }
    if (storm.ticks >= storm.seconds * 60) {
      storm.phase = 'settle';
      world.storm = false;
    }
  }
  for (const d of storm.drops) {
    d.y += DROP_SPEED;
    d.x += 0.15;
    if (d.x >= world.width - 1) d.x -= world.width - 2;
  }
  storm.drops = storm.drops.filter((d) => !landDrop(world, d));

  if (storm.phase === 'settle') {
    storm.after += 1;
    const swimming = world.villagers.some((v) => v.swim > 0 && v.state === 'swim');
    const settled = storm.drops.length === 0 && storm.after > SETTLE_SECONDS * 60;
    if ((settled && !swimming) || storm.after > MAX_WAIT_SECONDS * 60) {
      storm.phase = 'done';
      storm.result = score(world, storm);
      return storm.result;
    }
  }
  return null;
}

// Stars: one for sheltering at least half, two for everyone, three for
// everyone and nobody even getting wet.
export function score(world, storm) {
  const total = storm.total || 0;
  const saved = world.villagers.filter((v) => !v.dead).length;
  const dry = saved === total && world.villagers.every((v) => !storm.wet.has(v));
  let stars = 0;
  if (total > 0 && saved * 2 >= total) stars = 1;
  if (saved === total) stars = 2;
  if (stars === 2 && dry) stars = 3;
  return { saved, total, lost: total - saved, stars, dry };
}

export function secondsLeft(storm) {
  if (storm.phase !== 'rain') return 0;
  return Math.max(0, Math.ceil(storm.seconds - storm.ticks / 60));
}
