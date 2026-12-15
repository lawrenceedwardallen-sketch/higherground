// The storm: rain, its timer, and the level's score. No DOM here.
//
// Rain is drawn as falling drops (cheap particles). A drop that reaches
// anything solid or any water becomes one cell of water just above it, and
// from there the normal simulation takes over: it soaks into the ground
// (turning it to clay) and, once the ground is saturated, pools and floods.
import { EMPTY, LIGHTNING_KILL, LIGHTNING_REACH, WATER, lightning, onWetGround, setCell, strikeTarget } from './sim.js';
import { BODY } from './villagers.js';
import { WOLF_BODY } from './raid.js';

export const STORM_SECONDS = 30;
export const SETTLE_SECONDS = 4;      // after the rain, before scoring
export const MAX_WAIT_SECONDS = 14;   // wait this long at most for swimmers
const DROPS_PER_TICK = 12;            // across the whole world
const DROP_SPEED = 2.2;               // cells per tick

// bolts: lightning strikes a second (0 for plain rain). weather: the
// lightning knobs a level can turn up or down, all optional:
//   reach  how far a bolt looks for the tallest thing (cells, default 24)
//   cell   { width, sweeps, from }: strikes come only from a storm cloud
//          `width` cells wide that drifts across the map, crossing it
//          `sweeps` times in the storm (bouncing at the edges), starting
//          from 'left' or 'right'. Without it, strikes land anywhere.
//   wet    cells: a strike also kills anyone this close standing on wet
//          ground (clay, mud, damp dirt, puddles). 0 = off.
//   fork   chance (0..1) a bolt forks and also hits the next tallest thing
//          at least 8 cells from the first.
//   wind   -1 or 1: fires spread fast downwind, slowly upwind. 0 = still.
//   dry    multiplier on how fast fire spreads (1 = normal).
//   quakeAt seconds into the storm at which an earthquake hits (the storm's
//          `quake` hook, set by main, starts it).
export function createStorm(rate = DROPS_PER_TICK, seconds = STORM_SECONDS, bolts = 0, weather = {}) {
  return {
    phase: 'build', ticks: 0, after: 0, drops: [], wet: new Set(), result: null,
    rate, seconds, bolts, weather: weather || {}, flashes: [], struck: 0, cloud: null,
  };
}

function creaturesOf(world) {
  return [
    ...world.villagers.map((v) => ({ x: v.x, y: v.y, height: BODY, v })),
    ...(world.wolves || []).map((w) => ({ x: w.x, y: w.y, height: WOLF_BODY, w })),
  ];
}

// Mark a villager or wolf as hit by lightning.
function zap(world, storm, c) {
  if (c.v && !c.v.struck) { c.v.struck = true; storm.struck += 1; }
  if (c.w && !c.w.gone) {
    c.w.gone = 'struck';
    if (world.puffs) world.puffs.push({ x: c.w.fx, y: c.w.y, t: 0 });
  }
}

// One bolt landing near column x0 (see strikeTarget). Returns the hit.
function bolt(world, storm, x0, avoid) {
  const weather = storm.weather;
  const creatures = creaturesOf(world);
  const hit = strikeTarget(world, x0, creatures, weather.reach || LIGHTNING_REACH, avoid);
  if (!hit) return null;
  // The ground under a creature that was hit takes the bolt too.
  const gx = hit.x;
  const gy = hit.creature ? hit.creature.y + 1 : hit.y;
  const water = lightning(world, gx, gy);
  const wet = weather.wet || 0;
  for (const c of creatures) {
    const dx = Math.abs(c.x - gx);
    const dy = Math.abs(c.y - gy);
    const near = dx <= LIGHTNING_KILL && dy <= LIGHTNING_KILL + 4;
    const swimming = water.has(c.y * world.width + c.x) || water.has((c.y + 1) * world.width + c.x);
    // A rod carries the strike down to the ground, so wet-ground distance is
    // sideways only: anyone on wet ground near the rod's foot is at risk.
    const conducted = wet > 0 && dx <= wet && c.y >= gy - 4 && onWetGround(world, c.x, c.y);
    if (near || swimming || conducted || hit.creature === c) zap(world, storm, c);
  }
  if (world.wolves) world.wolves = world.wolves.filter((w) => !w.gone);
  const flash = { x: hit.x, y: hit.y, t: 0, seed: Math.floor(Math.random() * 1e9), wet: wet > 0 ? wet : 0 };
  storm.flashes.push(flash);
  return hit;
}

// One lightning strike aimed at column x0, forking if the weather says so.
export function strike(world, storm, x0, rng = Math.random) {
  const hit = bolt(world, storm, x0, null);
  if (hit && storm.weather.fork && rng() < storm.weather.fork) bolt(world, storm, x0, { x: hit.x, r: 8 });
  return hit;
}

// The storm cloud's span this tick, or null if strikes can land anywhere.
export function cloudSpan(storm) {
  return storm.cloud ? { x0: storm.cloud.x - storm.cloud.width / 2, x1: storm.cloud.x + storm.cloud.width / 2 } : null;
}

export function startStorm(world, storm) {
  storm.phase = 'rain';
  storm.ticks = 0;
  storm.after = 0;
  storm.drops = [];
  storm.result = null;
  storm.wet = new Set();
  storm.total = world.villagers.length + (world.lost || 0);
  storm.flashes = [];
  storm.struck = 0;
  world.storm = true;
  const weather = storm.weather || {};
  world.wind = weather.wind || 0;
  world.dry = weather.dry || 1;
  storm.cloud = null;
  if (storm.bolts > 0 && weather.cell) {
    // The cloud starts just off one edge and crosses the map `sweeps` times.
    const width = weather.cell.width || 120;
    const dir = weather.cell.from === 'right' ? -1 : 1;
    const speed = (weather.cell.sweeps || 1) * (world.width + width) / (storm.seconds * 60);
    storm.cloud = { x: dir > 0 ? -width / 2 : world.width + width / 2, width, dir, speed };
  }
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
  for (const v of world.villagers) if (v.swim > 0 || v.wading) storm.wet.add(v);

  if (storm.phase === 'rain') {
    // Fractional rates: the remainder is a chance of one more drop.
    const drops = Math.floor(storm.rate) + (rng() < storm.rate % 1 ? 1 : 0);
    for (let i = 0; i < drops; i += 1) {
      storm.drops.push({ x: 1 + rng() * (world.width - 2), y: -rng() * 20 });
    }
    // Lightning: no strikes in the first two seconds, so it doesn't land
    // before the player sees the storm coming.
    if (storm.weather.quakeAt && storm.ticks === Math.round(storm.weather.quakeAt * 60) && storm.onQuake) storm.onQuake();
    const cloud = storm.cloud;
    if (cloud) {
      cloud.x += cloud.dir * cloud.speed;
      if ((cloud.dir > 0 && cloud.x > world.width + cloud.width / 2) || (cloud.dir < 0 && cloud.x < -cloud.width / 2)) cloud.dir = -cloud.dir;
    }
    if (storm.bolts > 0 && storm.ticks > 120 && rng() < storm.bolts / 60) {
      // Under the cloud if there is one (and only while it's over the map).
      const x0 = cloud ? Math.floor(cloud.x + (rng() - 0.5) * cloud.width) : Math.floor(rng() * world.width);
      if (x0 >= 0 && x0 < world.width) strike(world, storm, x0, rng);
    }
    if (storm.ticks >= storm.seconds * 60) {
      storm.phase = 'settle';
      world.storm = false;
    }
  }
  for (const d of storm.drops) {
    d.y += DROP_SPEED;
    d.x += 0.15 + (world.wind || 0) * 0.5;
    if (d.x < 1) d.x += world.width - 2;
    if (d.x >= world.width - 1) d.x -= world.width - 2;
  }
  storm.drops = storm.drops.filter((d) => !landDrop(world, d));

  if (storm.phase === 'settle') {
    storm.after += 1;
    const swimming = world.villagers.some((v) => v.swim > 0 && v.state === 'swim');
    const settled = storm.drops.length === 0 && storm.after > SETTLE_SECONDS * 60;
    if ((settled && !swimming) || storm.after > MAX_WAIT_SECONDS * 60) {
      storm.phase = 'done';
      world.wind = 0;
      world.dry = 1;
      storm.cloud = null;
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
