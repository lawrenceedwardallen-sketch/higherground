// The homeworld: the village's own map, saved between visits. Villagers you
// have saved live here; you build them houses from a stockpile of materials.
// No DOM here (saving goes through the storage functions passed in).
import { ADOBE, BLOCK, BRICK, CLAY, CRACKED, DAMP, DOOR, GLASS, GRASS, LIMESTONE, LOOSE, MORTAR, MUD,
  PACKED, PLATFORM, RUBBLE, SAND, SEALED, STONE, setCell } from './sim.js';
import { createVillager } from './villagers.js';

export const HOME_KEY = 'higherground.home';
export const FOUNDERS = 4;          // villagers you start with, before any rescues
export const MAX_AT_HOME = 60;      // most villagers shown at once (for speed)

// The stockpile: what building at home spends. Keys are lab materials,
// except wood, which covers doors, planks and back walls.
export const WOOD = 'wood';
export const START_STOCK = { [LOOSE]: 400, [CLAY]: 600, [BRICK]: 300, [BLOCK]: 200, [GLASS]: 40, [WOOD]: 240 };
export const STOCK_ORDER = [LOOSE, CLAY, BRICK, BLOCK, GLASS, WOOD];

// What a built material draws from the stockpile.
export function stockKey(material) {
  if (material === DOOR || material === PLATFORM || material === 250) return WOOD;
  return material;
}

// What demolishing a cell gives back (null: nothing). Digging natural
// ground is how you gather at home.
export function refundKey(cell) {
  switch (cell) {
    case LOOSE: case PACKED: case GRASS: case DAMP: case SEALED: case SAND: return LOOSE;
    case CLAY: case MUD: case ADOBE: return CLAY;
    case BRICK: case CRACKED: return BRICK;
    case STONE: case BLOCK: case RUBBLE: case LIMESTONE: case MORTAR: return BLOCK;
    case GLASS: return GLASS;
    case DOOR: case PLATFORM: return WOOD;
    default: return null;
  }
}

// --- Saving -----------------------------------------------------------------
// Cells and back walls run-length encoded: "value.count" pairs in base 36.
export function encodeRuns(bytes) {
  const out = [];
  let i = 0;
  while (i < bytes.length) {
    const v = bytes[i];
    let n = 1;
    while (i + n < bytes.length && bytes[i + n] === v) n += 1;
    out.push(v.toString(36) + '.' + n.toString(36));
    i += n;
  }
  return out.join(',');
}

export function decodeRuns(text, length) {
  const bytes = new Uint8Array(length);
  let i = 0;
  for (const run of text.split(',')) {
    const [v, n] = run.split('.');
    const value = parseInt(v, 36);
    const count = parseInt(n, 36);
    bytes.fill(value, i, Math.min(length, i + count));
    i += count;
  }
  return bytes;
}

export function serializeHome(world, home) {
  return JSON.stringify({
    v: 1,
    width: world.width,
    height: world.height,
    cells: encodeRuns(world.cells),
    back: encodeRuns(world.back),
    stock: home.stock,
    props: home.props || [],
  });
}

// Apply a saved home to a freshly generated home world (same size).
// Returns the saved stock and props, or null if there's no usable save.
export function restoreHome(world, text) {
  let save;
  try { save = JSON.parse(text); } catch { return null; }
  if (!save || save.v !== 1 || save.width !== world.width || save.height !== world.height) return null;
  const cells = decodeRuns(save.cells, world.cells.length);
  const back = decodeRuns(save.back, world.back.length);
  for (let i = 0; i < cells.length; i += 1) {
    if (world.cells[i] !== cells[i]) setCell(world, i % world.width, Math.floor(i / world.width), cells[i], true);
  }
  world.back.set(back);
  for (let c = 0; c < world.chunks.length; c += 1) world.chunks[c].dirty = true;
  return { stock: { ...START_STOCK, ...save.stock }, props: save.props || [] };
}

// --- Villagers at home --------------------------------------------------------
// Fill houses with villagers (each up to its capacity); the rest camp out
// in the open near the middle of the map. Each villager remembers its house
// (`v.house`, an index) and keeps to it (`v.leash`).
export function settleVillagers(world, houses, population, rng = Math.random) {
  const count = Math.min(MAX_AT_HOME, population);
  const villagers = [];
  let left = count;
  houses.forEach((h, index) => {
    h.residents = 0;
    while (left > 0 && h.residents < h.capacity) {
      const x = h.x0 + 1 + Math.floor(rng() * Math.max(1, h.x1 - h.x0 - 1));
      const v = createVillager(world, x, rng);
      v.y = h.floor;
      v.fx = v.x;
      v.house = index;
      v.leash = { x0: h.x0, x1: h.x1 };
      villagers.push(v);
      h.residents += 1;
      left -= 1;
    }
  });
  // The camp: open, natural ground (not on a roof or a build), nearest the
  // middle of the map.
  const open = (x) => {
    if (houses.some((h) => x >= h.x0 - 4 && x <= h.x1 + 4)) return false;
    let y = 0;
    while (y < world.height - 1 && world.cells[y * world.width + x] === 0) y += 1;
    return Math.abs(y - world.groundTop[x]) <= 3;
  };
  const spots = [];
  const mid = Math.round(world.width * 0.5);
  for (let d = 0; d < world.width / 2 && spots.length < 80; d += 1) {
    for (const x of [mid + d, mid - d]) if (x > 2 && x < world.width - 3 && open(x)) spots.push(x);
  }
  if (!spots.length) spots.push(mid);
  for (let k = 0; k < left; k += 1) {
    const x = spots[Math.floor(rng() * Math.min(spots.length, 60))];
    const v = createVillager(world, x, rng);
    v.house = -1;
    villagers.push(v);
  }
  return villagers;
}

// A short signature of the houses, to notice when they change.
export function housesKey(houses) {
  return houses.map((h) => h.x0 + ':' + h.y0 + ':' + h.area + ':' + h.tier).join('|');
}

// --- Happiness and deliveries ---------------------------------------------------
// A house's happiness, 0 to 1: better walls, room to spare, furniture inside
// and nature nearby. Happier villagers send more home after each level.
export const HAPPY = {
  perTier: 0.15,        // clay 0.15, brick 0.3, stone 0.45
  roomy: 0.15,          // at least ROOMY cells of air per resident
  roomyArea: 45,
  perFurniture: 0.06,   // up to 4 pieces inside
  perPlant: 0.04,       // up to 4 flowers, bushes or trees within 20 cells
};
const FURNITURE = new Set(['bed', 'table', 'lamp', 'shelf']);
const PLANTS = new Set(['flower', 'bush', 'tree']);

export function houseHappiness(house, props = []) {
  let h = Math.min(3, house.tier) * HAPPY.perTier;
  const residents = Math.max(1, house.residents || 1);
  h += HAPPY.roomy * Math.min(1, house.area / residents / HAPPY.roomyArea);
  let furniture = 0;
  let plants = 0;
  for (const p of props) {
    const inside = p.x >= house.x0 && p.x <= house.x1 && p.y >= house.y0 && p.y <= house.y1 + 1;
    if (inside && FURNITURE.has(p.kind)) furniture += 1;
    else if (!inside && PLANTS.has(p.kind) && p.x >= house.x0 - 20 && p.x <= house.x1 + 20) plants += 1;
  }
  h += Math.min(4, furniture) * HAPPY.perFurniture + Math.min(4, plants) * HAPPY.perPlant;
  return Math.min(1, h);
}

// The village's average happiness over everyone housed.
export function villageHappiness(houses, props = []) {
  let sum = 0;
  let n = 0;
  for (const h of houses) {
    const r = h.residents || 0;
    if (!r) continue;
    h.happiness = houseHappiness(h, props);
    sum += h.happiness * r;
    n += r;
  }
  return n ? sum / n : 0;
}

// What the village sends home after a level is won: per housed villager,
// 4 to 12 units (by happiness), split across materials.
export const DELIVERY_SPLIT = [[11, 0.35], [16, 0.25], [7, 0.2], [WOOD, 0.15], [23, 0.05]];
export function delivery(summary) {
  if (!summary || !summary.housed) return null;
  const total = Math.round(summary.housed * (4 + 8 * (summary.happiness || 0)));
  const out = {};
  for (const [key, share] of DELIVERY_SPLIT) {
    const n = Math.round(total * share);
    if (n > 0) out[key] = n;
  }
  return out;
}
