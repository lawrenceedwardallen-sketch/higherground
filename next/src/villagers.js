// Villagers: simple Lemmings-style walkers. No DOM or drawing here, so this
// runs in Node tests. Positions are in cells: x is the column under the
// villager's feet, y is the row their feet stand in (the cell above solid
// ground). A villager's body is BODY cells tall.
import { EMPTY, WATER, isSolid } from './sim.js';

export const BODY = 4;
export const MAX_STEP = 2;
const WALK_SPEED = 0.16;
const LOOKS = 6;

function cell(world, x, y) {
  if (x < 0 || x >= world.width || y >= world.height) return 255;
  if (y < 0) return EMPTY;
  return world.cells[y * world.width + x];
}

const solidAt = (world, x, y) => {
  const c = cell(world, x, y);
  return c === 255 || isSolid(c);
};

// Can a villager stand with feet at (x, y)? Body clear, something solid
// (not water) underfoot.
function bodyClear(world, x, y) {
  if (x < 0 || x >= world.width) return false;
  for (let i = 0; i < BODY; i += 1) {
    const c = cell(world, x, y - i);
    if (c !== EMPTY) return false;
  }
  return true;
}

export function createVillager(world, x, rng = Math.random) {
  let y = 0;
  while (y < world.height - 1 && !solidAt(world, x, y + 1)) y += 1;
  return {
    x,
    y,
    fx: x,
    dir: rng() < 0.5 ? -1 : 1,
    state: 'walk',
    pause: 0,
    look: Math.floor(rng() * LOOKS),
    phase: rng() * 10,
    fallen: 0,
  };
}

// Place villagers on dry ground near the middle of the world.
export function spawnVillagers(world, count, rng = Math.random) {
  const list = [];
  const centre = Math.floor(world.width * 0.6);
  for (let tries = 0; list.length < count && tries < 400; tries += 1) {
    const x = centre + Math.floor((rng() - 0.5) * world.width * 0.15);
    const v = createVillager(world, Math.max(2, Math.min(world.width - 3, x)), rng);
    if (cell(world, v.x, v.y + 1) === WATER) continue;
    if (!bodyClear(world, v.x, v.y)) continue;
    list.push(v);
  }
  return list;
}

function stepVillager(world, v, rng) {
  v.phase += 1;

  // Buried by poured dirt: climb up out of it, one cell at a time.
  if (!bodyClear(world, v.x, v.y)) {
    for (let up = 1; up <= BODY + 2; up += 1) {
      if (bodyClear(world, v.x, v.y - up)) { v.y -= up; v.state = 'dig'; v.pause = 20; return; }
    }
    v.y -= 1;
    v.state = 'dig';
    return;
  }

  // Falling.
  const under = cell(world, v.x, v.y + 1);
  if (under === EMPTY) {
    v.y += 1;
    v.fallen += 1;
    v.state = 'fall';
    return;
  }
  if (under === WATER) {
    // Villagers float at the surface and paddle back toward land.
    if (cell(world, v.x, v.y) === WATER) { v.y -= 1; }
    v.state = 'swim';
  } else if (v.state === 'fall' || v.state === 'dig' || v.state === 'swim') {
    v.state = 'walk';
    v.fallen = 0;
  }

  if (v.pause > 0) {
    v.pause -= 1;
    return;
  }
  if (v.state === 'walk' && rng() < 0.002) {
    v.pause = 40 + Math.floor(rng() * 80);
    if (rng() < 0.5) v.dir = -v.dir;
    return;
  }

  v.fx += v.dir * WALK_SPEED;
  const nx = Math.round(v.fx);
  if (nx === v.x) return;

  // Water ahead at foot level or underfoot ahead: turn back (they're wary of it).
  if (v.state !== 'swim' && (cell(world, nx, v.y) === WATER || cell(world, nx, v.y + 1) === WATER)) {
    turn(v);
    return;
  }
  // Level ground, or a drop ahead (they walk off and fall).
  if (bodyClear(world, nx, v.y)) {
    v.x = nx;
    return;
  }
  // A step up of up to MAX_STEP cells.
  for (let up = 1; up <= MAX_STEP; up += 1) {
    if (bodyClear(world, nx, v.y - up) && bodyClear(world, v.x, v.y - up)) {
      v.x = nx;
      v.y -= up;
      return;
    }
  }
  turn(v);
}

function turn(v) {
  v.dir = -v.dir;
  v.fx = v.x;
}

export function stepVillagers(world, rng = Math.random) {
  for (const v of world.villagers) stepVillager(world, v, rng);
}
