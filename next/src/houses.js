// Houses: rooms of air (empty, or platforms) enclosed so that every cell
// has a back wall behind it, big enough for at least one villager, with a
// door. Found by flood fill; a room that reaches a cell with no back wall is
// open to the outside and doesn't count. No DOM here.
import { ADOBE, BLOCK, BRICK, CLAY, DOOR, EMPTY, GLASS, MORTAR, PLATFORM, STONE } from './sim.js';

export const HOUSE = {
  minArea: 24,        // cells of air: one villager (1 wide, 4 tall) and room to move
  areaPerVillager: 30,
  maxArea: 3000,      // bigger than this is a whole sky painted with back wall
};

// How good a house's walls are: clay or adobe 1, brick 2, stone or mortar 3.
const TIER = { [CLAY]: 1, [ADOBE]: 1, [BRICK]: 2, [BLOCK]: 3, [MORTAR]: 3, [STONE]: 3, [GLASS]: 2, [DOOR]: 0, [PLATFORM]: 0 };

const inside = (c) => c === EMPTY || c === PLATFORM;

// All houses in the world (or in columns x0..x1). Each: { x0, y0, x1, y1,
// area, capacity, tier, floor (the lowest air row), door: {x, y} }.
export function findHouses(world, x0 = 0, x1 = world.width - 1) {
  const w = world.width;
  const seen = new Uint8Array(world.cells.length);
  const houses = [];
  for (let y = 0; y < world.height; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const start = y * w + x;
      if (seen[start] || !world.back[start] || !inside(world.cells[start])) continue;
      const room = [start];
      seen[start] = 1;
      let open = false;
      let door = null;
      const walls = new Map();
      for (let head = 0; head < room.length; head += 1) {
        const i = room[head];
        const ix = i % w;
        for (const n of [i - w, i + w, ix > 0 ? i - 1 : -1, ix + 1 < w ? i + 1 : -1]) {
          if (n < 0 || n >= world.cells.length) { open = true; continue; }
          const c = world.cells[n];
          if (inside(c)) {
            if (seen[n]) continue;
            seen[n] = 1;
            if (!world.back[n]) { open = true; continue; }
            room.push(n);
            if (room.length > HOUSE.maxArea) open = true;
          } else {
            if (c === DOOR && !door) door = { x: n % w, y: Math.floor(n / w) };
            walls.set(c, (walls.get(c) || 0) + 1);
          }
        }
        if (open && room.length > HOUSE.maxArea) break;
      }
      if (open || !door || room.length < HOUSE.minArea) continue;
      let bx0 = Infinity; let by0 = Infinity; let bx1 = -1; let by1 = -1;
      for (const i of room) {
        const rx = i % w; const ry = (i - rx) / w;
        if (rx < bx0) bx0 = rx; if (rx > bx1) bx1 = rx; if (ry < by0) by0 = ry; if (ry > by1) by1 = ry;
      }
      // The house's tier: the most common wall material's.
      let main = 0; let most = -1;
      for (const [m, n] of walls) if ((TIER[m] || 0) > 0 && n > most) { most = n; main = m; }
      houses.push({
        x0: bx0, y0: by0, x1: bx1, y1: by1,
        area: room.length,
        capacity: Math.max(1, Math.floor(room.length / HOUSE.areaPerVillager)),
        tier: TIER[main] || 1,
        material: main,
        floor: by1,
        door,
      });
    }
  }
  return houses;
}
