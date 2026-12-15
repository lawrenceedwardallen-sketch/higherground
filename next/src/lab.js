// The Build Lab: drag-to-build tools. No DOM here.
//
// Every tool works on a grid of UNIT-cell squares. A drag from A to B
// previews a shape; lifting the finger builds it. Shapes:
//   wall  a line one unit thick from A to B (a tap places one unit;
//         a diagonal drag makes a staircase)
//   box   a filled rectangle
//   room  a hollow rectangle, walls one unit thick, with a door at the
//         bottom of the side the drag started from
//   erase clears a rectangle (any material, ground included)
// Builds go into empty space or water only, so they never overwrite your
// work. Everything is undoable.
import { ADOBE, BLOCK, BRICK, BRICK_HEAT, CLAY, DOOR, EMPTY, GLASS, LOOSE, PLATFORM, WATER, heatCell, isSolid, setBack, setCell } from './sim.js';

// Knobs to tune the feel. Change these and reload.
export const LAB = {
  unit: 2,          // grid size in cells: walls are this thick
  doorWidth: 4,     // cells (a villager is 1 wide, 4 tall)
  doorHeight: 6,
  maxUndo: 40,
  roofSlope: 0.5,   // house roofs rise this many cells per cell inward
  footing: 80,      // walls, stairs and piers reach down at most this far to ground
  grab: 22,         // screen px: how close to a handle counts as grabbing it
  tap: 10,          // screen px: a touch that moves less than this is a tap
};

// How far a material reaches from support (see sim.js), for bridge piers.
const REACH = { [LOOSE]: 2, [CLAY]: 8, [BRICK]: 16, [BLOCK]: 24, [GLASS]: 12, [DOOR]: 16, [PLATFORM]: 12 };

// First solid cell at or below (x, y), or -1 within LAB.footing.
function groundBelow(world, x, y) {
  if (!world) return -1;
  for (let yy = y; yy < Math.min(world.height, y + LAB.footing); yy += 1) {
    const c = world.cells[yy * world.width + x];
    if (isSolid(c) && c !== WATER) return yy;
  }
  return -1;
}

export const LAB_MATERIALS = [
  { material: LOOSE, name: 'Dirt' },
  { material: CLAY, name: 'Clay' },
  { material: BRICK, name: 'Brick' },
  { material: BLOCK, name: 'Stone' },
  { material: GLASS, name: 'Glass' },
  { material: DOOR, name: 'Door' },
  { material: PLATFORM, name: 'Platform' },
  { material: 250, name: 'Back wall' },
];

// Not a sim material: building with it paints the back-wall layer (wood).
export const BACKWALL = 250;

const snap = (v) => Math.floor(v / LAB.unit) * LAB.unit;

// The cells a shape covers, as [x, y] pairs, for endpoints a and b (world
// cells; snapped to the grid here).
export function shapeCells(shape, a, b, world, material = BRICK) {
  const u = LAB.unit;
  const ax = snap(a.x); const ay = snap(a.y);
  const bx = snap(b.x); const by = snap(b.y);
  const out = [];
  const unitAt = (ux, uy) => {
    for (let dy = 0; dy < u; dy += 1) for (let dx = 0; dx < u; dx += 1) out.push([ux + dx, uy + dy]);
  };
  // Fill a column of cells from y down to the ground (exclusive), if the
  // ground is within reach: the footing under walls, stairs and piers.
  const footing = (x, y) => {
    const g = groundBelow(world, x, y);
    if (g < 0) return;
    for (let yy = y; yy < g; yy += 1) out.push([x, yy]);
  };
  if (shape === 'house') {
    // Walls, floor, a door on the side the drag started from, a peaked roof,
    // and footings down to the ground under the walls.
    const x0 = Math.min(ax, bx); const x1 = Math.max(ax, bx) + u - 1;
    const y0 = Math.min(ay, by); const y1 = Math.max(ay, by) + u - 1;
    const doorLeft = ax <= bx;
    const floorTop = y1 - u + 1;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const edge = x < x0 + u || x > x1 - u || y < y0 + u || y > y1 - u;
        if (!edge) { out.push([x, y, 'back']); continue; }
        const inDoorX = doorLeft ? x < x0 + u : x > x1 - u;
        if (inDoorX && y < floorTop && y >= floorTop - LAB.doorHeight) out.push([x, y, DOOR]);
        else out.push([x, y]);
      }
    }
    for (let x = x0; x <= x1; x += 1) {
      const rise = Math.floor(Math.min(x - x0, x1 - x) * LAB.roofSlope);
      for (let k = 0; k < u; k += 1) if (rise - k > 0) out.push([x, y0 - rise + k]);
      for (let yy = y0 - rise + u; yy < y0; yy += 1) out.push([x, yy]);
    }
    for (let x = x0; x <= x1; x += 1) footing(x, y1 + 1);
  } else if (shape === 'stairs') {
    // Steps one unit tall from the lower end up to the higher one, each a
    // solid column down to the ground.
    const lowFirst = ay >= by;
    const lo = lowFirst ? { x: ax, y: ay } : { x: bx, y: by };
    const hi = lowFirst ? { x: bx, y: by } : { x: ax, y: ay };
    const steps = Math.max(1, Math.round((lo.y - hi.y) / u) + 1);
    const dir = hi.x >= lo.x ? 1 : -1;
    // Spread the steps evenly over the whole run (each at least a unit wide).
    const total = Math.max(Math.abs(hi.x - lo.x) + u, steps * u);
    // Platform stairs are an open flight: each tread is two units deep so
    // neighbouring steps overlap and hold each other, with a post to the
    // ground every few steps. Villagers can walk under and through them.
    const open = material === PLATFORM;
    for (let i = 0; i < steps; i += 1) {
      const top = lo.y - i * u;
      const from = snap(i * total / steps);
      const to = i === steps - 1 ? total : snap((i + 1) * total / steps);
      for (let k = from; k < Math.max(to, from + u); k += 1) {
        const x = dir > 0 ? lo.x + k : lo.x + u - 1 - k;
        for (let yy = top; yy < top + (open ? 2 * u : u); yy += 1) out.push([x, yy]);
        if (!open) footing(x, top + u);
        else if (i % 4 === 0 && k - from < u) footing(x, top + 2 * u);
      }
    }
  } else if (shape === 'bridge') {
    // A deck one unit thick from A to B, with piers down to the ground at
    // each end and as often as the material needs (its reach).
    const spacing = Math.max(u * 2, 2 * (REACH[material] || 8) - u * 2);
    let x = ax / u; let y = ay / u;
    const x1 = bx / u; const y1 = by / u;
    const dx = Math.abs(x1 - x); const dy = -Math.abs(y1 - y);
    const sx = x < x1 ? 1 : -1; const sy = y < y1 ? 1 : -1;
    let err = dx + dy;
    const deck = [];
    for (let guard = 0; guard < 2000; guard += 1) {
      deck.push([x * u, y * u]);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; if (e2 <= dx) deck.push([x * u, y * u]); }
      if (e2 <= dx) { err += dx; y += sy; }
    }
    for (const [ux, uy] of deck) unitAt(ux, uy);
    const span = Math.abs(bx - ax);
    deck.forEach(([ux, uy], k) => {
      const along = Math.abs(ux - ax);
      const isEnd = k === 0 || k === deck.length - 1;
      if (!isEnd && (along % spacing !== 0 || span - along < u * 2)) return;
      for (let d = 0; d < u; d += 1) footing(ux + d, uy + u);
    });
  } else if (shape === 'wall') {
    // Grid line from A to B (Bresenham on units).
    let x = ax / u; let y = ay / u;
    const x1 = bx / u; const y1 = by / u;
    const dx = Math.abs(x1 - x); const dy = -Math.abs(y1 - y);
    const sx = x < x1 ? 1 : -1; const sy = y < y1 ? 1 : -1;
    let err = dx + dy;
    for (let guard = 0; guard < 2000; guard += 1) {
      unitAt(x * u, y * u);
      if (x === x1 && y === y1) break;
      // Step one axis at a time, so a diagonal wall is a solid staircase
      // (each piece sits on or beside the last), not corners touching.
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; if (e2 <= dx) unitAt(x * u, y * u); }
      if (e2 <= dx) { err += dx; y += sy; }
    }
  } else {
    const x0 = Math.min(ax, bx); const x1 = Math.max(ax, bx) + u - 1;
    const y0 = Math.min(ay, by); const y1 = Math.max(ay, by) + u - 1;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        if (shape === 'room') {
          const edge = x < x0 + u || x > x1 - u || y < y0 + u || y > y1 - u;
          if (!edge) continue;
          // The door: at floor level on the side the drag started from.
          const doorLeft = ax <= bx;
          const inDoorX = doorLeft ? x < x0 + u : x > x1 - u;
          const floorTop = y1 - u + 1;
          if (inDoorX && y < floorTop && y >= floorTop - LAB.doorHeight) { out.push([x, y, DOOR]); continue; }
        }
        out.push([x, y]);
      }
    }
  }
  if (!world) return out;
  // In bounds, and each cell once.
  const seen = new Set();
  return out.filter(([x, y]) => {
    if (x < 0 || y < 0 || x >= world.width || y >= world.height) return false;
    const key = y * world.width + x;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Each stone block (4 by 2 cells on a fixed grid) gets its own shade, so the
// renderer draws joints between blocks. Neighbouring blocks always differ.
function blockShade(x, y) {
  const bx = Math.floor(x / 4);
  const by = Math.floor(y / 2);
  return (((bx * 7 + by * 13) % 5) + 5) % 5 * 50 + 10;
}

// Build the material into the shape's empty (or water) cells. Returns an
// undo record, or null if nothing was placed.
export function build(world, cells, material) {
  const changed = [];
  const old = [];
  const backs = [];
  for (const [x, y, special] of cells) {
    const i = y * world.width + x;
    // Back walls: a house's inside, or anything built with the Back wall
    // material. They go behind whatever is there.
    if (special === 'back' || material === BACKWALL) {
      const look = material === BACKWALL ? PLATFORM : material;
      if (world.back[i] !== look) { backs.push([i, world.back[i]]); setBack(world, x, y, look); }
      continue;
    }
    const c = world.cells[i];
    if (c !== EMPTY && c !== WATER) continue;
    const m = special || material;
    changed.push(i);
    old.push(c);
    setCell(world, x, y, m);
    if (m === BLOCK) world.shade[i] = blockShade(x, y);
  }
  return changed.length || backs.length ? { changed, old, built: material, backs } : null;
}

export function erase(world, cells) {
  const changed = [];
  const old = [];
  const backs = [];
  for (const [x, y] of cells) {
    const i = y * world.width + x;
    if (world.back[i]) { backs.push([i, world.back[i]]); setBack(world, x, y, 0); }
    const c = world.cells[i];
    if (c === EMPTY) continue;
    changed.push(i);
    old.push(c);
    setCell(world, x, y, EMPTY);
  }
  return changed.length || backs.length ? { changed, old, backs } : null;
}

// Undo a build or an erase. A build is taken back only where its material
// still is (what has since fallen elsewhere stays where it landed); an erase
// is put back only where the space is still empty.
export function undo(world, record) {
  if (!record) return;
  for (const [i, was] of record.backs || []) setBack(world, i % world.width, Math.floor(i / world.width), was);
  for (let k = record.changed.length - 1; k >= 0; k -= 1) {
    const i = record.changed[k];
    const now = world.cells[i];
    const ok = record.built !== undefined ? (now === record.built || now === DOOR) : now === EMPTY;
    if (ok) setCell(world, i % world.width, Math.floor(i / world.width), record.old[k]);
  }
}

// The torch on clay fires the whole structure at once: every clay and adobe
// cell joined to the one touched (through clay, adobe, doors and brick; up
// to a limit) turns to brick, still hot.
// Returns how many cells were fired.
export const FIRE_ALL_LIMIT = 6000;
export function fireAll(world, x, y) {
  const cx = Math.round(x);
  const cy = Math.round(y);
  let start = -1;
  for (let r = 0; r <= 3 && start < 0; r += 1) {
    for (let dy = -r; dy <= r && start < 0; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        const px = cx + dx; const py = cy + dy;
        if (px < 0 || py < 0 || px >= world.width || py >= world.height) continue;
        const c = world.cells[py * world.width + px];
        if (c === CLAY || c === ADOBE) { start = py * world.width + px; break; }
      }
    }
  }
  if (start < 0) return 0;
  const seen = new Set([start]);
  const queue = [start];
  for (let head = 0; head < queue.length && queue.length < FIRE_ALL_LIMIT; head += 1) {
    const i = queue[head];
    const ix = i % world.width;
    for (const n of [i - world.width, i + world.width, ix > 0 ? i - 1 : -1, ix + 1 < world.width ? i + 1 : -1]) {
      if (n < 0 || n >= world.cells.length || seen.has(n)) continue;
      const c = world.cells[n];
      // The fire spreads through the whole structure: clay and adobe (which
      // it fires), and doors and brick (which it passes through).
      if (c !== CLAY && c !== ADOBE && c !== DOOR && c !== BRICK) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  let fired = 0;
  for (const i of queue) {
    const c = world.cells[i];
    if (c === CLAY || c === ADOBE) { heatCell(world, i, BRICK_HEAT); fired += 1; }
  }
  return fired;
}

// The grid-snapped corners (A and B) of a pending shape, for its handles.
export function snapPoint(p) {
  return { x: snap(p.x), y: snap(p.y) };
}

// Which cells of a shape won't hold once built: past their material's reach
// from support (up is free, each sideways step costs one, as in the sim),
// or loose dirt with nothing under it. The preview shows these in red.
const SPAN = { [CLAY]: 8, [BRICK]: 16, [BLOCK]: 24, [GLASS]: 12, [DOOR]: 16, [PLATFORM]: 12 };
export function weakCells(world, cells, material) {
  const w = world.width;
  const mine = new Map();
  for (const [x, y, special] of cells) {
    const i = y * w + x;
    if (world.cells[i] !== EMPTY && world.cells[i] !== WATER) continue;
    mine.set(i, special || material);
  }
  const weak = new Set();
  const solidOutside = (i) => i >= world.cells.length || (!mine.has(i) && isSolid(world.cells[i]) && world.cells[i] !== WATER);
  if (material === LOOSE) {
    for (const i of mine.keys()) if (!solidOutside(i + w) && !mine.has(i + w)) weak.add(i);
    return weak;
  }
  const dist = new Map();
  const buckets = [];
  const push = (i, d) => {
    if (d >= (dist.get(i) ?? Infinity)) return;
    dist.set(i, d);
    (buckets[d] || (buckets[d] = [])).push(i);
  };
  for (const i of mine.keys()) {
    const x = i % w;
    if (solidOutside(i + w)) push(i, 0);
    else if ((x > 0 && solidOutside(i - 1)) || (x + 1 < w && solidOutside(i + 1))) push(i, 1);
  }
  for (let d = 0; d < buckets.length; d += 1) {
    for (const i of buckets[d] || []) {
      if (dist.get(i) !== d || d > (SPAN[mine.get(i)] || 8)) continue;
      const x = i % w;
      if (mine.has(i - w)) push(i - w, d);
      if (x > 0 && mine.has(i - 1)) push(i - 1, d + 1);
      if (x + 1 < w && mine.has(i + 1)) push(i + 1, d + 1);
    }
  }
  for (const [i, m] of mine) if ((dist.get(i) ?? Infinity) > (SPAN[m] || 8)) weak.add(i);
  return weak;
}
