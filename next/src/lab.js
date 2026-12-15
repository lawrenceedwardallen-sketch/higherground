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
import { BLOCK, BRICK, CLAY, DOOR, EMPTY, GLASS, LOOSE, WATER, setCell } from './sim.js';

// Knobs to tune the feel. Change these and reload.
export const LAB = {
  unit: 2,          // grid size in cells: walls are this thick
  doorWidth: 4,     // cells (a villager is 1 wide, 4 tall)
  doorHeight: 6,
  maxUndo: 40,
};

export const LAB_MATERIALS = [
  { material: LOOSE, name: 'Dirt' },
  { material: CLAY, name: 'Clay' },
  { material: BRICK, name: 'Brick' },
  { material: BLOCK, name: 'Stone' },
  { material: GLASS, name: 'Glass' },
  { material: DOOR, name: 'Door' },
];

const snap = (v) => Math.floor(v / LAB.unit) * LAB.unit;

// The cells a shape covers, as [x, y] pairs, for endpoints a and b (world
// cells; snapped to the grid here).
export function shapeCells(shape, a, b, world) {
  const u = LAB.unit;
  const ax = snap(a.x); const ay = snap(a.y);
  const bx = snap(b.x); const by = snap(b.y);
  const out = [];
  const unitAt = (ux, uy) => {
    for (let dy = 0; dy < u; dy += 1) for (let dx = 0; dx < u; dx += 1) out.push([ux + dx, uy + dy]);
  };
  if (shape === 'wall') {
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
  return out.filter(([x, y]) => x >= 0 && y >= 0 && x < world.width && y < world.height);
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
  for (const [x, y, special] of cells) {
    const i = y * world.width + x;
    const c = world.cells[i];
    if (c !== EMPTY && c !== WATER) continue;
    const m = special || material;
    changed.push(i);
    old.push(c);
    setCell(world, x, y, m);
    if (m === BLOCK) world.shade[i] = blockShade(x, y);
  }
  return changed.length ? { changed, old, built: material } : null;
}

export function erase(world, cells) {
  const changed = [];
  const old = [];
  for (const [x, y] of cells) {
    const i = y * world.width + x;
    const c = world.cells[i];
    if (c === EMPTY) continue;
    changed.push(i);
    old.push(c);
    setCell(world, x, y, EMPTY);
  }
  return changed.length ? { changed, old } : null;
}

// Undo a build or an erase. A build is taken back only where its material
// still is (what has since fallen elsewhere stays where it landed); an erase
// is put back only where the space is still empty.
export function undo(world, record) {
  if (!record) return;
  for (let k = record.changed.length - 1; k >= 0; k -= 1) {
    const i = record.changed[k];
    const now = world.cells[i];
    const ok = record.built !== undefined ? (now === record.built || now === DOOR) : now === EMPTY;
    if (ok) setCell(world, i % world.width, Math.floor(i / world.width), record.old[k]);
  }
}
