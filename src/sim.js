export const EMPTY = 0;
export const LOOSE = 1;
export const PACKED = 2;
export const GRASS = 3;
export const STONE = 4;
export const CHUNK_SIZE = 32;
export const BUCKET_CAPACITY = 1200;

const CAVE_IN_CHANCE = 0.0004;
const SLEEP_AFTER_STEPS = 24;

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

export function createWorld({ width = 450, height = 650, seed = 0x13579bdf } = {}) {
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
  wakeAround(world, Math.floor(width / 2), world.surfaceY);
  return world;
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
  world.cells[from] = EMPTY;
  touchCell(world, x1, y1);
  touchCell(world, x2, y2);
  changedChunks.add(Math.floor(y1 / CHUNK_SIZE) * world.chunkColumns + Math.floor(x1 / CHUNK_SIZE));
  changedChunks.add(Math.floor(y2 / CHUNK_SIZE) * world.chunkColumns + Math.floor(x2 / CHUNK_SIZE));
}

export function stepWorld(world) {
  world.tick += 1;
  const active = [];
  for (let i = 0; i < world.chunks.length; i += 1) {
    if (world.chunks[i].awake) active.push(i);
  }
  if (active.length === 0) return;

  const changedChunks = new Set();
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
        const index = y * world.width + x;
        const material = world.cells[index];
        if (material === LOOSE && y + 1 < world.height) {
          const below = index + world.width;
          if (world.cells[below] === EMPTY) {
            moveCell(world, index, below, changedChunks);
            continue;
          }
          const firstSide = random(world) < 0.5 ? -1 : 1;
          const sides = [firstSide, -firstSide];
          for (const side of sides) {
            const nextX = x + side;
            const diagonal = below + side;
            if (nextX >= 0 && nextX < world.width
              && world.cells[diagonal] === EMPTY
              && world.cells[index + side] === EMPTY) {
              moveCell(world, index, diagonal, changedChunks);
              break;
            }
          }
        } else if ((material === PACKED || material === GRASS)
          && y + 1 < world.height
          && world.cells[index + world.width] === EMPTY
          && random(world) < CAVE_IN_CHANCE) {
          world.cells[index] = LOOSE;
          touchCell(world, x, y);
          changedChunks.add(chunkIndex);
        }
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
      if (material === LOOSE || material === PACKED || material === GRASS) {
        world.cells[index] = EMPTY;
        world.bucket += 1;
        world.moved += 1;
        count += 1;
        touchCell(world, cellX, cellY);
      }
    }
  }
  return { count, stone };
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
    world.cells[index] = LOOSE;
    world.shade[index] = Math.floor(random(world) * 256);
    world.bucket -= 1;
    placed += 1;
    touchCell(world, cellX, cellY);
  }
  return placed;
}

export function goalReached(world) {
  let supportedGrains = 0;
  const row = world.goalY * world.width;
  for (let x = 0; x < world.width; x += 1) {
    if (world.cells[row + x] === LOOSE && world.cells[row + x + world.width] !== EMPTY) {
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
