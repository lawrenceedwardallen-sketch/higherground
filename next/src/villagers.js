// Villagers: simple Lemmings-style walkers. No DOM or drawing here, so this
// runs in Node tests. Positions are in cells: x is the column under the
// villager's feet, y is the row their feet stand in (the cell above solid
// ground). A villager's body is BODY cells tall.
//
// Villagers can be lost three ways, each shown as a cute angel floating up:
// a long fall, swimming until they tire out, or being trapped under
// something they can't dig through (stone).
import { DOOR, EMPTY, LOOSE, PLATFORM, STONE, WATER, crushedAt, fireAhead, isHard, isSolid, nearFire, setCell } from './sim.js';

export const BODY = 4;
export const MAX_STEP = 2;
export const SAFE_FALL = 24;        // cells; a longer fall is fatal
export const SWIM_LIMIT = 600;      // ticks (10 s) before a swimmer tires out
export const TRAPPED_LIMIT = 300;   // ticks (5 s) stuck under stone
export const ANGEL_LIFE = 210;      // ticks an angel takes to float away
const WALK_SPEED = 0.16;
const RUN_SPEED = 0.26;
const DIG_EVERY = 12;               // ticks per cell dug when buried (5 a second)
export const CAUTION = 6;          // biggest drop a villager will step down on purpose
const LOOKS = 6;

function cell(world, x, y) {
  if (x < 0 || x >= world.width || y >= world.height) return 255;
  if (y < 0) return EMPTY;
  return world.cells[y * world.width + x];
}

// Doors are open to villagers (and only to them). Platforms they walk
// through, but stand on from above (see stepVillager).
const passable = (c) => c === EMPTY || c === DOOR || c === PLATFORM;
const solidAt = (world, x, y) => {
  const c = cell(world, x, y);
  return c === 255 || (isSolid(c) && c !== DOOR && c !== PLATFORM);
};
// Ground under the feet: solid, or a platform (unless dropping through).
const groundAt = (world, x, y, v) => solidAt(world, x, y) || (cell(world, x, y) === PLATFORM && !v.dropping);

// Is the villager's whole body clear of ground and water at feet (x, y)?
function bodyClear(world, x, y) {
  if (x < 0 || x >= world.width) return false;
  for (let i = 0; i < BODY; i += 1) {
    const c = cell(world, x, y - i);
    if (!passable(c)) return false;
  }
  return true;
}

function bodyHasSolid(world, x, y) {
  for (let i = 0; i < BODY; i += 1) if (solidAt(world, x, y - i)) return true;
  return false;
}

// A small seeded random generator, so 'Try again' gives the same villagers.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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

// Place villagers in groups: [[x, count, spread], ...] with x and spread as
// fractions of the world's width. Each lands on dry ground.
export function spawnGroups(world, groups, rng = Math.random) {
  const list = [];
  for (const [at, count, spread] of groups) {
    let placed = 0;
    for (let tries = 0; placed < count && tries < 400; tries += 1) {
      const x = Math.round((at + (rng() - 0.5) * 2 * spread) * world.width);
      const v = createVillager(world, Math.max(2, Math.min(world.width - 3, x)), rng);
      if (cell(world, v.x, v.y + 1) === WATER || !bodyClear(world, v.x, v.y)) continue;
      list.push(v);
      placed += 1;
    }
  }
  world.angels = [];
  world.lost = 0;
  return list;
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

// Height of the ground surface in column x, searching down from row y0.
function surfaceY(world, x, y0) {
  let y = Math.max(0, y0);
  while (y < world.height && !solidAt(world, x, y)) y += 1;
  while (y > 0 && solidAt(world, x, y - 1)) y -= 1;
  return y;
}

// Throw a dug-out cell well clear, down the lower side of the pile, so it
// doesn't slide straight back in. Nothing is created or destroyed.
function tossAside(world, v, rng) {
  const top = v.y - BODY - 14;
  const left = surfaceY(world, Math.max(0, v.x - 7), top);
  const right = surfaceY(world, Math.min(world.width - 1, v.x + 7), top);
  const side = left === right ? (rng() < 0.5 ? -1 : 1) : (left > right ? -1 : 1);
  for (const dist of [7, 8, 9, 10, 6, 5, 11, 12]) {
    for (const d of [side, -side]) {
      const x = v.x + d * dist;
      if (x < 0 || x >= world.width) continue;
      const y = surfaceY(world, x, top) - 1;
      if (y >= 0 && y < world.height && world.cells[y * world.width + x] === EMPTY) {
        setCell(world, x, y, LOOSE);
        return;
      }
    }
  }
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
  if ((isSolid(above) && above !== DOOR && above !== PLATFORM) || above === 255) {
    if (isHard(above) || above === 255 || v.y - BODY < 0) { v.stuck += DIG_EVERY; return; }
    setCell(world, v.x, v.y - BODY, EMPTY);
    tossAside(world, v, rng);
    v.y -= 1;
    return;
  }
  for (let i = BODY - 1; i >= 0; i -= 1) {
    const c = cell(world, v.x, v.y - i);
    if (!isSolid(c) || c === DOOR || c === PLATFORM) continue;
    if (isHard(c)) { v.stuck += DIG_EVERY; return; }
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
  if (v.caught) { lose(world, v, 'wolf'); return; }
  if (v.struck) { lose(world, v, 'lightning'); return; }
  if (nearFire(world, v.x, v.y, BODY)) { lose(world, v, 'fire'); return; }
  if (crushedAt(world, v.x, v.y, BODY)) { lose(world, v, 'crushed'); return; }

  // Buried by poured dirt or clay: dig out.
  if (bodyHasSolid(world, v.x, v.y)) {
    digOut(world, v, rng);
    if (v.stuck > TRAPPED_LIMIT) lose(world, v, 'trapped');
    return;
  }
  v.stuck = 0;
  v.dug = 0;

  // Shallow water (2 cells or less over solid ground, like a puddle on a
  // brick floor) is wading, not swimming: stand on the bottom, get wet, but
  // don't tire out.
  v.wading = false;
  {
    // Measure the whole water column here: up from the feet to the surface
    // and down to the bottom.
    let yy = cell(world, v.x, v.y) === WATER ? v.y : v.y + 1;
    let depth = 0;
    for (let up = yy - 1; depth < 3 && cell(world, v.x, up) === WATER; up -= 1) depth += 1;
    while (depth < 3 && cell(world, v.x, yy) === WATER) { depth += 1; yy += 1; }
    if (depth > 0 && depth <= 2 && solidAt(world, v.x, yy)) {
      v.wading = true;
      v.y = yy - 1;
    }
  }
  // In water: float up to the surface and paddle; tire out eventually.
  if (!v.wading && (cell(world, v.x, v.y) === WATER || cell(world, v.x, v.y + 1) === WATER)) {
    if (v.state === 'fall' && v.fallen > SAFE_FALL * 2) { lose(world, v, 'fall'); return; }
    v.swim += 1;
    v.state = 'swim';
    v.fallen = 0;
    if (cell(world, v.x, v.y) === WATER && !solidAt(world, v.x, v.y - BODY)) v.y -= 1;
    if (v.swim > SWIM_LIMIT) { lose(world, v, 'swim'); return; }
  } else {
    const under = cell(world, v.x, v.y + 1);
    // Dropping through a platform: fall through it, then stop dropping.
    if (under === PLATFORM && v.dropping) {
      v.y += 1;
      v.fallen += 1;
      v.state = 'fall';
      return;
    }
    if (under !== PLATFORM) v.dropping = false;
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

  // In a storm, head for higher ground: every so often, compare the ground
  // a little way off on each side and run toward the higher side; at a
  // local high point, stay put.
  if (world.storm && v.state === 'walk') {
    v.seek = (v.seek || 0) - 1;
    if (v.seek <= 0) {
      v.seek = 40;
      const feetTop = v.y + 1;
      const look = (dx) => {
        const x = v.x + dx;
        if (x < 1 || x >= world.width - 1) return Infinity;
        return surfaceY(world, x, v.y - 30);
      };
      let best = feetTop - 1;
      let dir = 0;
      for (const dx of [-12, -6, 6, 12]) {
        const top = look(dx);
        if (top < best) { best = top; dir = Math.sign(dx); }
      }
      if (dir) { v.dir = dir; v.fx = v.x; v.pause = 0; } else { v.pause = 30; }
    }
  }

  // During a raid, villagers huddle where they are.
  if (world.raid && v.state === 'walk') return;

  if (v.pause > 0) {
    v.pause -= 1;
    return;
  }
  if (v.state === 'walk' && !world.storm && rng() < 0.002) {
    v.pause = 40 + Math.floor(rng() * 80);
    if (rng() < 0.5) v.dir = -v.dir;
    return;
  }

  // On a platform, now and then drop down through it (if it's a short drop).
  if (v.state === 'walk' && cell(world, v.x, v.y + 1) === PLATFORM && !world.storm && rng() < 0.004) {
    let below = v.y + 2;
    while (below < v.y + 2 + CAUTION && cell(world, v.x, below) === PLATFORM) below += 1;
    let drop = 0;
    while (drop <= CAUTION && passable(cell(world, v.x, below + drop))) drop += 1;
    if (drop <= CAUTION && cell(world, v.x, below + drop) !== WATER) { v.dropping = true; return; }
  }

  v.fx += v.dir * (world.storm ? RUN_SPEED : WALK_SPEED);
  const nx = Math.round(v.fx);
  if (nx === v.x) return;
  // At home, a villager with a house keeps to it.
  if (v.leash && (nx <= v.leash.x0 || nx >= v.leash.x1)) { turn(v); return; }

  // On land, villagers are wary of water and fire and turn back from them.
  if (v.state === 'walk' && (cell(world, nx, v.y) === WATER || cell(world, nx, v.y + 1) === WATER
    || fireAhead(world, v.x, v.y, v.dir, BODY))) {
    turn(v);
    return;
  }
  // Platform stairs ahead: climb them, or walk on through. Villagers already
  // on platforms keep climbing; on the ground, they choose each time they
  // meet a new flight.
  for (let up = 1; up <= MAX_STEP; up += 1) {
    const tread = cell(world, nx, v.y - up + 1);
    if (tread !== PLATFORM || cell(world, nx, v.y - up) === PLATFORM) continue;
    const onPlatform = cell(world, v.x, v.y + 1) === PLATFORM;
    if (!onPlatform && v.flight !== nx) {
      v.flight = nx;
      v.climb = world.storm || rng() < 0.6;
    }
    if ((onPlatform || v.climb) && bodyClear(world, nx, v.y - up) && bodyClear(world, v.x, v.y - up)) {
      v.x = nx;
      v.y -= up;
      return;
    }
    break;
  }
  if (bodyClear(world, nx, v.y)) {
    // Look before stepping off an edge: never into water, never down more
    // than CAUTION cells. (Falls still happen when the ground gives way.)
    if (v.state === 'walk' && !groundAt(world, nx, v.y + 1, v)) {
      let drop = 1;
      let c = cell(world, nx, v.y + 1);
      while ((c === EMPTY || c === DOOR) && drop <= CAUTION + 1) { drop += 1; c = cell(world, nx, v.y + drop); }
      if (c === WATER || drop > CAUTION) { turn(v); return; }
    }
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
  if (world.puffs) {
    for (const p of world.puffs) p.t += 1;
    world.puffs = world.puffs.filter((p) => p.t < 90);
  }
  world.angels = world.angels.filter((a) => a.t < ANGEL_LIFE);
  return lostNow;
}
