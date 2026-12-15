export const EMPTY = 0;
export const LOOSE = 1;
export const PACKED = 2;
export const GRASS = 3;
export const STONE = 4;
export const WATER = 5;
export const DAMP = 6;
export const CLAY = 7;
export const MUD = 8;
export const CHUNK_SIZE = 32;
export const BUCKET_CAPACITY = 1200;
export const WATER_CAPACITY = 1200;

const CAVE_IN_CHANCE = 0.0004;
const SLEEP_AFTER_STEPS = 24;
// Slow processes (drying) run on random cells across the whole world each
// step, awake or asleep, so they never keep chunks awake.
const RANDOM_TICKS_PER_STEP = 300;
const MUD_DRY_CHANCE = 0.15;
const DAMP_DRY_CHANCE = 0.04;
const ABSORB_CHANCE = 0.3;
const DAMP_SLIDE_CHANCE = 0.12;
const MUD_FLOW_CHANCE = 0.12;
const WATER_FLOW_CHANCE = 0.22;
export const MAX_CLAY_SPAN = 8;

export function isSolid(type) {
  return type !== EMPTY && type !== WATER;
}

// Materials that soak up water: any earth that isn't already mud.
// Stone doesn't, which is why the pond (lined with stone) keeps its water.
function absorbs(type) {
  return type === LOOSE || type === PACKED || type === GRASS || type === DAMP || type === CLAY;
}

function random(world) {
  let value = world.randomState >>> 0;
  value ^= value << 13;
  value ^= value >>> 17;
  value ^= value << 5;
  world.randomState = value >>> 0;
  return world.randomState / 0x100000000;
}

function markCellDirty(world, x, y) {
  const chunkX = Math.floor(x / CHUNK_SIZE);
  const chunkY = Math.floor(y / CHUNK_SIZE);
  const index = chunkY * world.chunkColumns + chunkX;
  if (world.chunks[index]) world.chunks[index].dirty = true;
}

export function wakeAround(world, x, y, radius = 1) {
  const centerX = Math.floor(x / CHUNK_SIZE);
  const centerY = Math.floor(y / CHUNK_SIZE);
  for (let cy = centerY - radius; cy <= centerY + radius; cy += 1) {
    for (let cx = centerX - radius; cx <= centerX + radius; cx += 1) {
      if (cx < 0 || cx >= world.chunkColumns || cy < 0 || cy >= world.chunkRows) continue;
      const chunk = world.chunks[cy * world.chunkColumns + cx];
      chunk.awake = true;
      chunk.quietSteps = 0;
    }
  }
}

function touchCell(world, x, y) {
  if (x < 0 || x >= world.width || y < 0 || y >= world.height) return;
  markCellDirty(world, x, y);
  wakeAround(world, x, y);
}

export function createWorld({ width = 450, height = 650, seed = 0x13579bdf, pond = true } = {}) {
  const chunkColumns = Math.ceil(width / CHUNK_SIZE);
  const chunkRows = Math.ceil(height / CHUNK_SIZE);
  const world = {
    width,
    height,
    cells: new Uint8Array(width * height),
    shade: new Uint8Array(width * height),
    chunkColumns,
    chunkRows,
    chunks: Array.from({ length: chunkColumns * chunkRows }, () => ({
      awake: false,
      dirty: true,
      quietSteps: 0,
    })),
    tick: 0,
    randomState: (seed >>> 0) || 1,
    bucket: 0,
    // What's in the bucket, in the order it went in: runs of [material, count].
    // Pouring takes from the top, so you pour back what you dug last.
    load: [],
    waterBucket: 0,
    wetness: new Uint8Array(width * height),
    support: new Uint8Array(width * height),
    moved: 0,
    won: false,
    stableGoalSteps: 0,
    surfaceY: Math.round(height * 0.62),
    stoneY: Math.round(height * 0.86),
    goalX: Math.floor(width * 0.65),
    goalY: 0,
  };
  world.goalY = world.surfaceY - Math.max(20, Math.min(44, Math.round(height * 0.13)));
  seedTerrain(world);
  if (pond) seedPond(world);
  wakeAround(world, Math.floor(width / 2), world.surfaceY);
  return world;
}

// A pond in a stone-lined bowl. The ground around it is levelled so the
// water sits flush with the rim and can't spill out, and the stone lining
// stops the pond soaking into the earth around it.
function seedPond(world) {
  const left = Math.max(6, Math.floor(world.width * 0.4));
  const right = Math.min(world.width - 6, left + 60);
  const level = world.surfaceY;
  const centre = (left + right) / 2;
  const radius = (right - left) / 2;
  for (let x = left - 6; x < right + 6; x += 1) {
    for (let y = 0; y < world.height; y += 1) {
      const index = y * world.width + x;
      if (world.cells[index] === STONE) break;
      if (y < level) {
        world.cells[index] = EMPTY;
      } else {
        world.cells[index] = y < level + 2 ? GRASS : PACKED;
        world.shade[index] = Math.floor(random(world) * 256);
      }
    }
    if (x < left || x >= right) continue;
    const t = (x + 0.5 - centre) / radius;
    const depth = Math.max(2, Math.round(14 * Math.sqrt(Math.max(0, 1 - t * t))));
    for (let y = level; y < level + depth; y += 1) {
      const index = y * world.width + x;
      world.cells[index] = WATER;
      world.shade[index] = 90 + Math.floor(random(world) * 100);
    }
  }
  // Line the bowl: every earth cell touching the water becomes stone.
  for (let x = left - 1; x <= right; x += 1) {
    for (let y = level; y < level + 16; y += 1) {
      const index = y * world.width + x;
      if (world.cells[index] !== WATER) continue;
      for (const near of [index - 1, index + 1, index + world.width]) {
        if (world.cells[near] !== WATER && world.cells[near] !== EMPTY) {
          world.cells[near] = STONE;
          world.shade[near] = Math.floor(random(world) * 256);
        }
      }
    }
  }
}

function seedTerrain(world) {
  const phase = () => random(world) * Math.PI * 2;
  const groundPhases = [phase(), phase(), phase()];
  const stonePhases = [phase(), phase()];
  for (let x = 0; x < world.width; x += 1) {
    const surface = Math.round(
      world.surfaceY
      + Math.sin(x * 0.03 + groundPhases[0]) * 5
      + Math.sin(x * 0.071 + groundPhases[1]) * 2.5
      + Math.sin(x * 0.17 + groundPhases[2]),
    );
    const stone = Math.round(
      world.stoneY
      + Math.sin(x * 0.05 + stonePhases[0]) * 4
      + Math.sin(x * 0.13 + stonePhases[1]) * 2,
    );
    for (let y = Math.max(0, surface); y < world.height; y += 1) {
      const index = y * world.width + x;
      world.cells[index] = y >= stone ? STONE : (y < surface + 2 ? GRASS : PACKED);
      world.shade[index] = Math.floor(random(world) * 256);
    }
  }
}

function moveCell(world, from, to, changedChunks) {
  const x1 = from % world.width;
  const y1 = Math.floor(from / world.width);
  const x2 = to % world.width;
  const y2 = Math.floor(to / world.width);
  world.cells[to] = world.cells[from];
  world.shade[to] = world.shade[from];
  world.wetness[to] = world.wetness[from];
  world.support[to] = world.support[from];
  world.cells[from] = EMPTY;
  world.wetness[from] = 0;
  touchCell(world, x1, y1);
  touchCell(world, x2, y2);
  changedChunks.add(Math.floor(y1 / CHUNK_SIZE) * world.chunkColumns + Math.floor(x1 / CHUNK_SIZE));
  changedChunks.add(Math.floor(y2 / CHUNK_SIZE) * world.chunkColumns + Math.floor(x2 / CHUNK_SIZE));
}

// Try to move a cell straight down, then (with the given chance) diagonally.
// Returns true if it moved.
function fall(world, x, y, index, changedChunks, slideChance) {
  if (y + 1 >= world.height) return false;
  const below = index + world.width;
  if (world.cells[below] === EMPTY) {
    moveCell(world, index, below, changedChunks);
    return true;
  }
  if (slideChance < 1 && random(world) >= slideChance) return false;
  const first = random(world) < 0.5 ? -1 : 1;
  for (const side of [first, -first]) {
    const nextX = x + side;
    if (nextX < 0 || nextX >= world.width) continue;
    if (world.cells[below + side] === EMPTY && world.cells[index + side] === EMPTY) {
      moveCell(world, index, below + side, changedChunks);
      return true;
    }
  }
  return false;
}

// Try to move a cell one step sideways.
function flowSideways(world, x, index, changedChunks) {
  const side = random(world) < 0.5 ? -1 : 1;
  const nextX = x + side;
  if (nextX >= 0 && nextX < world.width && world.cells[index + side] === EMPTY) {
    moveCell(world, index, index + side, changedChunks);
    return true;
  }
  return false;
}

function stepCell(world, x, y, index, chunkIndex, changedChunks) {
  const material = world.cells[index];
  switch (material) {
    case WATER:
      if (reactWater(world, x, y, index, changedChunks)) return;
      if (fall(world, x, y, index, changedChunks, 1)) return;
      if (random(world) < WATER_FLOW_CHANCE) flowSideways(world, x, index, changedChunks);
      return;
    case LOOSE:
      fall(world, x, y, index, changedChunks, 1);
      return;
    case DAMP:
      // Damp dirt drops when undercut but rarely slides, so it holds steep slopes.
      fall(world, x, y, index, changedChunks, DAMP_SLIDE_CHANCE);
      return;
    case MUD:
      if (fall(world, x, y, index, changedChunks, 1)) return;
      if (random(world) < MUD_FLOW_CHANCE) flowSideways(world, x, index, changedChunks);
      return;
    case CLAY: {
      // Clay sticks to what's beside it, so it can overhang, but only so far:
      // each clay cell's support is 0 if something solid is under it, else one
      // more than its best-supported side neighbour. Past MAX_CLAY_SPAN it drops.
      const below = y + 1 < world.height ? world.cells[index + world.width] : STONE;
      let support = 0;
      if (below === EMPTY || below === WATER) {
        let best = 255;
        for (const side of [-1, 1]) {
          const nx = x + side;
          if (nx < 0 || nx >= world.width) continue;
          const t = world.cells[index + side];
          if (!isSolid(t)) continue;
          const v = t === CLAY ? world.support[index + side] : 0;
          if (v < best) best = v;
        }
        support = Math.min(255, best + 1);
      }
      if (support > MAX_CLAY_SPAN) {
        world.support[index] = 0;
        moveCell(world, index, index + world.width, changedChunks);
        return;
      }
      if (world.support[index] !== support) {
        world.support[index] = support;
        changedChunks.add(chunkIndex);
      }
      return;
    }
    case PACKED:
    case GRASS:
      if (y + 1 < world.height && world.cells[index + world.width] === EMPTY && random(world) < CAVE_IN_CHANCE) {
        world.cells[index] = LOOSE;
        touchCell(world, x, y);
        changedChunks.add(chunkIndex);
      }
      return;
    default:
  }
}

function touchesWater(world, x, y, index) {
  return (x > 0 && world.cells[index - 1] === WATER)
    || (x + 1 < world.width && world.cells[index + 1] === WATER)
    || (y > 0 && world.cells[index - world.width] === WATER)
    || (y + 1 < world.height && world.cells[index + world.width] === WATER);
}

// Slow changes: mud dries to clay, damp dirt dries back to loose dirt.
function randomTicks(world) {
  const total = world.width * world.height;
  for (let i = 0; i < RANDOM_TICKS_PER_STEP; i += 1) {
    const index = Math.floor(random(world) * total);
    const material = world.cells[index];
    if (material !== MUD && material !== DAMP) continue;
    const x = index % world.width;
    const y = Math.floor(index / world.width);
    if (touchesWater(world, x, y, index)) continue;
    if (material === MUD && random(world) < MUD_DRY_CHANCE) {
      world.cells[index] = CLAY;
      world.wetness[index] = 2;
      touchCell(world, x, y);
    } else if (material === DAMP && random(world) < DAMP_DRY_CHANCE) {
      world.cells[index] = LOOSE;
      world.wetness[index] = 0;
      touchCell(world, x, y);
    }
  }
}

export function stepWorld(world) {
  world.tick += 1;
  randomTicks(world);
  const active = [];
  for (let i = 0; i < world.chunks.length; i += 1) {
    if (world.chunks[i].awake) active.push(i);
  }
  if (active.length === 0) return;

  const changedChunks = new Set();
  // Bottom rows of chunks first, so falling cells aren't moved twice.
  active.sort((a, b) => b - a);
  for (const chunkIndex of active) {
    const chunkX = chunkIndex % world.chunkColumns;
    const chunkY = Math.floor(chunkIndex / world.chunkColumns);
    const startX = chunkX * CHUNK_SIZE;
    const endX = Math.min(world.width, startX + CHUNK_SIZE);
    const startY = chunkY * CHUNK_SIZE;
    const endY = Math.min(world.height, startY + CHUNK_SIZE);
    for (let y = endY - 1; y >= startY; y -= 1) {
      const leftToRight = ((y + world.tick) & 1) === 0;
      for (let offset = 0; offset < endX - startX; offset += 1) {
        const x = leftToRight ? startX + offset : endX - 1 - offset;
        stepCell(world, x, y, y * world.width + x, chunkIndex, changedChunks);
      }
    }
  }

  for (const chunkIndex of active) {
    const chunk = world.chunks[chunkIndex];
    if (changedChunks.has(chunkIndex)) {
      chunk.quietSteps = 0;
    } else {
      chunk.quietSteps += 1;
      if (chunk.quietSteps > SLEEP_AFTER_STEPS) chunk.awake = false;
    }
  }
}

export function dig(world, x, y) {
  if (world.bucket >= BUCKET_CAPACITY) return { count: 0, stone: false };
  let count = 0;
  let stone = false;
  const centerX = Math.round(x);
  const centerY = Math.round(y);
  const radius = 4.5;
  for (let dy = -5; dy <= 5 && count < 16; dy += 1) {
    for (let dx = -5; dx <= 5 && count < 16; dx += 1) {
      if (dx * dx + dy * dy > radius * radius) continue;
      const cellX = centerX + dx;
      const cellY = centerY + dy;
      if (cellX < 0 || cellX >= world.width || cellY < 0 || cellY >= world.height) continue;
      const index = cellY * world.width + cellX;
      const material = world.cells[index];
      if (material === STONE) {
        stone = true;
        continue;
      }
      if (material === LOOSE || material === PACKED || material === GRASS || material === DAMP || material === CLAY || material === MUD) {
        world.cells[index] = EMPTY;
        loadPush(world, material === CLAY || material === MUD ? CLAY : LOOSE);
        world.bucket += 1;
        world.moved += 1;
        count += 1;
        touchCell(world, cellX, cellY);
      }
    }
  }
  return { count, stone };
}

export function gatherWater(world, x, y) {
  if (world.waterBucket >= WATER_CAPACITY) return 0;
  let gathered = 0;
  const centerX = Math.round(x);
  const centerY = Math.round(y);
  for (let dy = -5; dy <= 5 && gathered < 16; dy += 1) {
    for (let dx = -5; dx <= 5 && gathered < 16; dx += 1) {
      if (dx * dx + dy * dy > 25) continue;
      const cx = centerX + dx;
      const cy = centerY + dy;
      if (cx < 0 || cx >= world.width || cy < 0 || cy >= world.height) continue;
      const index = cy * world.width + cx;
      if (world.cells[index] !== WATER) continue;
      world.cells[index] = EMPTY;
      world.waterBucket += 1;
      gathered += 1;
      touchCell(world, cx, cy);
    }
  }
  return gathered;
}

export function pourWater(world, x, y) {
  if (world.waterBucket <= 0) return 0;
  let placed = 0;
  const cx = Math.round(x);
  const cy = Math.round(y);
  for (let i = 0; i < 14 && world.waterBucket > 0; i += 1) {
    const px = cx + Math.round(random(world) * 4 - 2);
    const py = cy + Math.round(random(world) * 2 - 1);
    if (px < 0 || px >= world.width || py < 0 || py >= world.height) continue;
    const index = py * world.width + px;
    if (world.cells[index] !== EMPTY) continue;
    world.cells[index] = WATER;
    world.shade[index] = 90 + Math.floor(random(world) * 100);
    world.waterBucket -= 1;
    placed += 1;
    touchCell(world, px, py);
  }
  return placed;
}

// Earth that water turns into clay.
function becomesClay(type) {
  return type === LOOSE || type === PACKED || type === GRASS || type === DAMP;
}

// From a cell the water touches, find the nearest earth to turn into clay,
// passing through clay (water soaks through clay). Prefers going down.
// Returns -1 if there's no earth within reach.
function findEarth(world, start) {
  if (becomesClay(world.cells[start])) return start;
  if (world.cells[start] !== CLAY) return -1;
  const queue = [start];
  const seen = new Set(queue);
  for (let head = 0; head < queue.length && head < 60; head += 1) {
    const index = queue[head];
    const x = index % world.width;
    const y = Math.floor(index / world.width);
    const next = [];
    if (y + 1 < world.height) next.push(index + world.width);
    if (x > 0) next.push(index - 1);
    if (x + 1 < world.width) next.push(index + 1);
    for (const n of next) {
      if (seen.has(n)) continue;
      seen.add(n);
      if (becomesClay(world.cells[n])) return n;
      if (world.cells[n] === CLAY) queue.push(n);
    }
  }
  return -1;
}

// One water cell turns one cell of earth into clay (1:1), soaking through
// clay to reach earth below or beside it. Water that touches clay with no
// earth within reach turns that clay to mud instead.
function reactWater(world, x, y, index, changedChunks) {
  if (random(world) >= ABSORB_CHANCE) return false;
  const neighbors = [
    y + 1 < world.height ? index + world.width : -1,
    x > 0 ? index - 1 : -1,
    x + 1 < world.width ? index + 1 : -1,
    y > 0 ? index - world.width : -1,
  ];
  for (const near of neighbors) {
    if (near < 0) continue;
    const type = world.cells[near];
    if (!becomesClay(type) && type !== CLAY) continue;
    let target = findEarth(world, near);
    let result = CLAY;
    if (target < 0) { target = near; result = MUD; }
    world.cells[index] = EMPTY;
    world.wetness[index] = 0;
    world.cells[target] = result;
    world.support[target] = 0;
    touchCell(world, x, y);
    touchCell(world, target % world.width, Math.floor(target / world.width));
    changedChunks.add(Math.floor(y / CHUNK_SIZE) * world.chunkColumns + Math.floor(x / CHUNK_SIZE));
    return true;
  }
  return false;
}

function loadPush(world, type) {
  const top = world.load[world.load.length - 1];
  if (top && top[0] === type) top[1] += 1;
  else world.load.push([type, 1]);
}

function loadPop(world) {
  const top = world.load[world.load.length - 1];
  if (!top) return EMPTY;
  top[1] -= 1;
  if (top[1] <= 0) world.load.pop();
  world.bucket -= 1;
  return top[0];
}

// What the next pour will put down.
export function loadTop(world) {
  const top = world.load[world.load.length - 1];
  return top ? top[0] : EMPTY;
}

export function loadCount(world, type) {
  let n = 0;
  for (const [t, c] of world.load) if (t === type) n += c;
  return n;
}

export function pour(world, x, y) {
  if (world.bucket <= 0) return 0;
  let placed = 0;
  const centerX = Math.round(x);
  const centerY = Math.round(y);
  for (let i = 0; i < 14 && world.bucket > 0; i += 1) {
    const cellX = centerX + Math.round(random(world) * 4 - 2);
    const cellY = centerY + Math.round(random(world) * 2 - 1);
    if (cellX < 0 || cellX >= world.width || cellY < 0 || cellY >= world.height) continue;
    const index = cellY * world.width + cellX;
    if (world.cells[index] !== EMPTY) continue;
    world.cells[index] = loadPop(world);
    world.shade[index] = Math.floor(random(world) * 256);
    world.wetness[index] = 0;
    world.support[index] = 0;
    placed += 1;
    touchCell(world, cellX, cellY);
  }
  return placed;
}

export function goalReached(world) {
  let supportedGrains = 0;
  const row = world.goalY * world.width;
  for (let x = 0; x < world.width; x += 1) {
    const built = world.cells[row + x];
    if ((built === LOOSE || built === DAMP || built === CLAY || built === MUD)
      && world.cells[row + x + world.width] !== EMPTY) {
      supportedGrains += 1;
      if (supportedGrains >= 2) return true;
    }
  }
  return false;
}

export function countAwakeChunks(world) {
  let count = 0;
  for (const chunk of world.chunks) if (chunk.awake) count += 1;
  return count;
}
