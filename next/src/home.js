// The homeworld: the village's own map, saved between visits. Villagers you
// have saved live here; you build them houses from a stockpile of materials.
// No DOM here (saving goes through the storage functions passed in).
import { ADOBE, BLOCK, BRICK, CLAY, CRACKED, DAMP, DOOR, GLASS, GRASS, LIMESTONE, LOOSE, MORTAR, MUD,
  PACKED, PLATFORM, RUBBLE, SAND, SEALED, STONE, setCell } from './sim.js';
import { createVillager } from './villagers.js';
import { EMPTY, isSolid } from './sim.js';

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

// --- Furnishing and planting -------------------------------------------------------
// While you're home, residents slowly furnish their houses (a bed each, then
// a table, a lamp, a shelf; four pieces at most) and plant flowers, bushes
// and the odd tree on open grass nearby. Each adds to the house's happiness.
// Props stand on the ground at (x, y): y is the air cell they sit in.
export const PROP_SIZE = { bed: [4, 2], table: [4, 2], lamp: [1, 4], shelf: [2, 4], flower: [1, 2], bush: [3, 2], tree: [3, 12] };
const MAX_FURNITURE = 4;
const MAX_PLANTS = 4;

function standsOn(world, x, y, width) {
  for (let k = 0; k < width; k += 1) {
    const below = world.cells[(y + 1) * world.width + x + k];
    if (!isSolid(below) || below === 5) return false;
  }
  return true;
}
function airFor(world, x, y, w, h) {
  for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) {
    const yy = y - dy; const xx = x + dx;
    if (yy < 0 || xx < 0 || xx >= world.width) return false;
    if (world.cells[yy * world.width + xx] !== EMPTY) return false;
  }
  return true;
}
const clashes = (props, x, w, y) => props.some((p) => Math.abs(p.y - y) < 3 && x < p.x + (PROP_SIZE[p.kind] || [1])[0] + 1 && p.x < x + w + 1);

// Drop props whose ground or space is gone (a wall knocked down, a floor dug out).
export function pruneProps(world, props) {
  return props.filter((p) => {
    const [w, h] = PROP_SIZE[p.kind] || [1, 1];
    return standsOn(world, p.x, p.y, w) && airFor(world, p.x, p.y, w, Math.min(h, 2));
  });
}

// One round of furnishing and planting. Returns how many props were added.
export function tendVillage(world, houses, props, rng = Math.random) {
  let added = 0;
  for (const h of houses) {
    const residents = h.residents || 0;
    if (!residents) continue;
    const inside = props.filter((p) => p.x >= h.x0 && p.x <= h.x1 && p.y >= h.y0 && p.y <= h.y1 + 1);
    if (inside.length < Math.min(MAX_FURNITURE, residents + 2) && rng() < 0.35) {
      const beds = inside.filter((p) => p.kind === 'bed').length;
      const order = ['table', 'lamp', 'shelf'];
      const kind = beds < Math.min(residents, 2) ? 'bed' : order.find((k) => !inside.some((p) => p.kind === k)) || 'lamp';
      const [w, ht] = PROP_SIZE[kind];
      for (let tries = 0; tries < 8; tries += 1) {
        const x = h.x0 + Math.floor(rng() * Math.max(1, h.x1 - h.x0 - w + 1));
        const y = h.floor;
        if (x + w - 1 > h.x1 || !standsOn(world, x, y, w) || !airFor(world, x, y, w, Math.min(ht, h.floor - h.y0 + 1)) || clashes(props, x, w, y)) continue;
        props.push({ kind, x, y });
        added += 1;
        break;
      }
    }
    const nearby = props.filter((p) => (p.kind === 'flower' || p.kind === 'bush' || p.kind === 'tree') && p.x >= h.x0 - 20 && p.x <= h.x1 + 20);
    if (nearby.length < MAX_PLANTS && rng() < 0.25) {
      const r = rng();
      const kind = r < 0.6 ? 'flower' : r < 0.85 ? 'bush' : 'tree';
      const [w, ht] = PROP_SIZE[kind];
      for (let tries = 0; tries < 10; tries += 1) {
        const side = rng() < 0.5 ? -1 : 1;
        const x = side < 0 ? h.x0 - 3 - Math.floor(rng() * 16) : h.x1 + 2 + Math.floor(rng() * 16);
        if (x < 1 || x + w >= world.width) continue;
        let y = 0;
        while (y < world.height - 1 && world.cells[(y + 1) * world.width + x] === EMPTY) y += 1;
        const ground = world.cells[(y + 1) * world.width + x];
        if (ground !== 3 && ground !== 2) continue; // grass or packed earth only
        if (!standsOn(world, x, y, w) || !airFor(world, x, y, w, ht) || clashes(props, x, w, y)) continue;
        if (kind === 'tree' && props.some((p) => p.kind === 'tree' && Math.abs(p.x - x) < 10)) continue;
        props.push({ kind, x, y, hue: Math.floor(rng() * 6) });
        added += 1;
        break;
      }
    }
  }
  return added;
}
