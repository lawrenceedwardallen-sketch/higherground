// Villagers: simple Lemmings-style walkers. No DOM or drawing here, so this
// runs in Node tests. Positions are in cells: x is the column under the
// villager's feet, y is the row their feet stand in (the cell above solid
// ground). A villager's body is BODY cells tall.
//
// Villagers can be lost three ways, each shown as a cute angel floating up:
// a long fall, swimming until they tire out, or being trapped under
// something they can't dig through (stone).
import { EMPTY, LOOSE, STONE, WATER, isSolid, setCell } from './sim.js';

export const BODY = 4;
export const MAX_STEP = 2;
export const SAFE_FALL = 24;        // cells; a longer fall is fatal
export const SWIM_LIMIT = 600;      // ticks (10 s) before a swimmer tires out
export const TRAPPED_LIMIT = 300;   // ticks (5 s) stuck under stone
export const ANGEL_LIFE = 210;      // ticks an angel takes to float away
const WALK_SPEED = 0.16;
const DIG_EVERY = 4;                // ticks per cell dug when buried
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

// Is the villager's whole body clear of ground and water at feet (x, y)?
function bodyClear(world, x, y) {
  if (x < 0 || x >= world.width) return false;
  for (let i = 0; i < BODY; i += 1) {
    if (cell(world, x, y - i) !== EMPTY) return false;
  }
  return true;
}

function bodyHasSolid(world, x, y) {
  for (let i = 0; i < BODY; i += 1) if (solidAt(world, x, y - i)) return true;
  return false;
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
    swim: 0,
    stuck: 0,
    dug: 0,
  };
}

// Place villagers on dry ground near where the camera starts.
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
  world.angels = [];
  world.lost = 0;
  return list;
}

// Put a dug-out cell somewhere nearby: the first open spot on top of the
// ground a couple of cells to one side, so nothing is created or destroyed.
function tossAside(world, v, rng) {
  const side = rng() < 0.5 ? -1 : 1;
  for (const dx of [side * 2, -side * 2, side * 3, -side * 3, side * 4, -side * 4]) {
    const x = v.x + dx;
    if (x < 0 || x >= world.width) continue;
    for (let y = Math.max(0, v.y - BODY - 12); y <= v.y + 2; y += 1) {
      if (cell(world, x, y) === EMPTY && solidAt(world, x, y + 1)) {
        setCell(world, x, y, LOOSE);
        return;
      }
    }
  }
  // Nowhere to put it: drop it on top of the villager's own column.
  for (let y = v.y - BODY; y >= 0; y -= 1) {
    if (cell(world, v.x, y) === EMPTY) { setCell(world, v.x, y, LOOSE); return; }
  }
}

// Buried: dig upward and out, one cell at a time, tossing each cell aside.
// While there's ground above their head they dig it and climb up a cell;
// once their head is in the open they clear what's left around their body.
// Stone can't be dug.
function digOut(world, v, rng) {
  v.state = 'dig';
  v.dug += 1;
  if (v.dug % DIG_EVERY !== 0) return;
  const above = cell(world, v.x, v.y - BODY);
  if (isSolid(above) || above === 255) {
    if (above === STONE || above === 255 || v.y - BODY < 0) { v.stuck += DIG_EVERY; return; }
    setCell(world, v.x, v.y - BODY, EMPTY);
    tossAside(world, v, rng);
    v.y -= 1;
    return;
  }
  for (let i = BODY - 1; i >= 0; i -= 1) {
    const c = cell(world, v.x, v.y - i);
    if (!isSolid(c)) continue;
    if (c === STONE) { v.stuck += DIG_EVERY; return; }
    setCell(world, v.x, v.y - i, EMPTY);
    tossAside(world, v, rng);
    return;
  }
}

function lose(world, v, cause) {
  v.dead = true;
  world.lost = (world.lost || 0) + 1;
  world.angels.push({ x: v.fx, y: v.y, look: v.look, dir: v.dir, t: 0, cause });
}

function stepVillager(world, v, rng) {
  v.phase += 1;

  // Buried by poured dirt or clay: dig out.
  if (bodyHasSolid(world, v.x, v.y)) {
    digOut(world, v, rng);
    if (v.stuck > TRAPPED_LIMIT) lose(world, v, 'trapped');
    return;
  }
  v.stuck = 0;
  v.dug = 0;

  // In water: float up to the surface and paddle; tire out eventually.
  if (cell(world, v.x, v.y) === WATER || cell(world, v.x, v.y + 1) === WATER) {
    if (v.state === 'fall' && v.fallen > SAFE_FALL * 2) { lose(world, v, 'fall'); return; }
    v.swim += 1;
    v.state = 'swim';
    v.fallen = 0;
    if (cell(world, v.x, v.y) === WATER && !solidAt(world, v.x, v.y - BODY)) v.y -= 1;
    if (v.swim > SWIM_LIMIT) { lose(world, v, 'swim'); return; }
  } else {
    const under = cell(world, v.x, v.y + 1);
    if (under === EMPTY) {
      v.y += 1;
      v.fallen += 1;
      v.state = 'fall';
      return;
    }
    if (v.state === 'fall' && v.fallen > SAFE_FALL) { lose(world, v, 'fall'); return; }
    if (v.state !== 'walk') { v.state = 'walk'; v.fallen = 0; }
    v.swim = Math.max(0, v.swim - 2);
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

  // On land, villagers are wary of water and turn back at its edge.
  if (v.state === 'walk' && (cell(world, nx, v.y) === WATER || cell(world, nx, v.y + 1) === WATER)) {
    turn(v);
    return;
  }
  if (bodyClear(world, nx, v.y)) {
    v.x = nx;
    return;
  }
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

// Advance villagers and angels one tick. Returns how many villagers were
// lost this tick.
export function stepVillagers(world, rng = Math.random) {
  if (!world.angels) world.angels = [];
  let lostNow = 0;
  for (const v of world.villagers) {
    stepVillager(world, v, rng);
    if (v.dead) lostNow += 1;
  }
  if (lostNow) world.villagers = world.villagers.filter((v) => !v.dead);
  for (const a of world.angels) a.t += 1;
  world.angels = world.angels.filter((a) => a.t < ANGEL_LIFE);
  return lostNow;
}
