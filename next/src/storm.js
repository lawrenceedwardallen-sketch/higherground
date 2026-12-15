// The storm: rain, its timer, and the level's score. No DOM here.
//
// Rain is drawn as falling drops (cheap particles). A drop that reaches
// anything solid or any water becomes one cell of water just above it, and
// from there the normal simulation takes over: it soaks into the ground
// (turning it to clay) and, once the ground is saturated, pools and floods.
import { EMPTY, WATER, setCell } from './sim.js';

export const STORM_SECONDS = 30;
export const SETTLE_SECONDS = 4;      // after the rain, before scoring
export const MAX_WAIT_SECONDS = 14;   // wait this long at most for swimmers
const DROPS_PER_TICK = 12;            // across the whole world
const DROP_SPEED = 2.2;               // cells per tick

export function createStorm(rate = DROPS_PER_TICK, seconds = STORM_SECONDS) {
  return { phase: 'build', ticks: 0, after: 0, drops: [], wet: new Set(), result: null, rate, seconds };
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
  if (storm.phase === 'build' || storm.phase === 'done') return null;
  storm.ticks += 1;
  for (const v of world.villagers) if (v.swim > 0) storm.wet.add(v);

  if (storm.phase === 'rain') {
    // Fractional rates: the remainder is a chance of one more drop.
    const drops = Math.floor(storm.rate) + (rng() < storm.rate % 1 ? 1 : 0);
    for (let i = 0; i < drops; i += 1) {
      storm.drops.push({ x: 1 + rng() * (world.width - 2), y: -rng() * 20 });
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
