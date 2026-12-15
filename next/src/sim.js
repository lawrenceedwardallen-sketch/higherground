export const EMPTY = 0;
export const LOOSE = 1;
export const PACKED = 2;
export const GRASS = 3;
export const STONE = 4;
export const WATER = 5;
export const DAMP = 6;
export const CLAY = 7;
export const MUD = 8;
// Packed earth that lines the pond: looks and digs like packed dirt but
// doesn't absorb water. Dug up, it's ordinary dirt.
export const SEALED = 9;
// Era 2+ building materials (M4).
export const ADOBE = 10;    // clay dried in the air: stronger, but rain softens it
export const BRICK = 11;    // clay or adobe fired with heat: strong, waterproof, permanent
export const CRACKED = 12;  // overfired brick: weak and leaky
export const FIRE = 13;     // burning grass; brief
export const ASH = 14;      // what fire leaves; falls like loose dirt
export const STEAM = 15;    // water boiled by fire or the torch; rises and fades
export const CHUNK_SIZE = 32;
// How much of each material the player can carry.
export const CAPACITY = 1200;

const SLEEP_AFTER_STEPS = 24;
// Slow processes (drying) run on random cells across the whole world each
// step, awake or asleep, so they never keep chunks awake.
const RANDOM_TICKS_PER_STEP = 300;
const MUD_DRY_CHANCE = 0.15;
// Clay dries to adobe in about 40 s on average once it's out of the water;
// adobe touching water softens back to clay in about 10 s. These are per
// step; the random-tick chance is scaled by world size so the timing holds
// in any world.
const CLAY_DRY_PER_STEP = 1 / (40 * 180);
const ADOBE_SOFTEN_PER_STEP = 1 / (10 * 180);
const DAMP_DRY_CHANCE = 0.04;
const ABSORB_CHANCE = 0.3;
const DAMP_SLIDE_CHANCE = 0.12;
const MUD_FLOW_CHANCE = 0.12;
export const MAX_CLAY_SPAN = 8;
export const MAX_ADOBE_SPAN = 10;
export const MAX_BRICK_SPAN = 16;
export const MAX_CRACKED_SPAN = 4;
// Natural ground (packed earth, grass) is weaker than clay.
export const MAX_EARTH_SPAN = 5;
// Deep ground holds wider: one more cell of reach for every DEPTH_PER_REACH
// cells below the original surface, up to MAX_DEEP_SPAN. So you can dig big
// caves and tunnels deep down without the ground above coming in.
export const DEPTH_PER_REACH = 2;
export const MAX_DEEP_SPAN = 60;

export function earthSpan(world, x, y) {
  const depth = y - world.groundTop[x];
  if (depth <= 0) return MAX_EARTH_SPAN;
  return Math.min(MAX_DEEP_SPAN, MAX_EARTH_SPAN + Math.floor(depth / DEPTH_PER_REACH));
}

export function isSolid(type) {
  return type !== EMPTY && type !== WATER && type !== FIRE && type !== STEAM;
}

// Materials that soak up water: any earth that isn't already mud.
// Stone and sealed earth don't, which is why the pond keeps its water.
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

// Mark a cell's chunk for repainting. The renderer smooths each cell using
// its neighbours, so a cell on a chunk edge also dirties the chunk next door.
function markCellDirty(world, x, y) {
  const chunkX = Math.floor(x / CHUNK_SIZE);
  const chunkY = Math.floor(y / CHUNK_SIZE);
  const lx = x - chunkX * CHUNK_SIZE;
  const ly = y - chunkY * CHUNK_SIZE;
  const x0 = lx === 0 ? chunkX - 1 : chunkX;
  const x1 = lx === CHUNK_SIZE - 1 ? chunkX + 1 : chunkX;
  const y0 = ly === 0 ? chunkY - 1 : chunkY;
  const y1 = ly === CHUNK_SIZE - 1 ? chunkY + 1 : chunkY;
  for (let cy = y0; cy <= y1; cy += 1) {
    if (cy < 0 || cy >= world.chunkRows) continue;
    for (let cx = x0; cx <= x1; cx += 1) {
      if (cx < 0 || cx >= world.chunkColumns) continue;
      world.chunks[cy * world.chunkColumns + cx].dirty = true;
    }
  }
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

// terrain (optional): a function from x (0..1 across the world) to ground
// height in cells above the base line, for hand-made levels. ponds
// (optional): [{ at, width, depth }] with at as a fraction of the width.
export function createWorld({ width = 450, height = 650, seed = 0x13579bdf, pond = true, terrain = null, ponds = null } = {}) {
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
    // What the player is carrying: material -> count.
    inv: { [LOOSE]: 0, [CLAY]: 0, [WATER]: 0 },
    wetness: new Uint8Array(width * height),
    support: new Uint8Array(width * height),
    // Heat from the torch or fire, per cell. Cells with heat are tracked in
    // `hot` so they can cool without scanning the world.
    heat: new Uint8Array(width * height),
    hot: new Set(),
    // The original ground surface in each column; deeper ground is stronger.
    groundTop: new Int16Array(width),
    moved: 0,
    // Level state, reset with every new world (the game reuses the object).
    villagers: [],
    wolves: [],
    angels: [],
    lost: 0,
    storm: false,
    raid: false,
    showGoal: false,
    won: false,
    stableGoalSteps: 0,
    surfaceY: Math.round(height * 0.62),
    stoneY: Math.round(height * 0.86),
    goalX: Math.floor(width * 0.65),
    goalY: 0,
  };
  world.goalY = world.surfaceY - Math.max(20, Math.min(44, Math.round(height * 0.13)));
  seedTerrain(world, terrain);
  if (ponds) for (const p of ponds) seedPond(world, p);
  else if (pond) seedPond(world);
  wakeAround(world, Math.floor(width / 2), world.surfaceY);
  return world;
}

// A pond in a bowl lined with sealed earth. The ground around it is levelled so the
// water sits flush with the rim and can't spill out, and the stone lining
// stops the pond soaking into the earth around it.
function seedPond(world, { at = 0.4, width = 60, depth = 14 } = {}) {
  const left = Math.max(6, Math.floor(world.width * at - width / 2));
  const right = Math.min(world.width - 6, left + width);
  const level = world.groundTop[Math.floor((left + right) / 2)];
  const centre = (left + right) / 2;
  const radius = (right - left) / 2;
  for (let x = left - 6; x < right + 6; x += 1) {
    world.groundTop[x] = level;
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
    const bowl = Math.max(2, Math.round(depth * Math.sqrt(Math.max(0, 1 - t * t))));
    for (let y = level; y < level + bowl; y += 1) {
      const index = y * world.width + x;
      world.cells[index] = WATER;
      world.shade[index] = 90 + Math.floor(random(world) * 100);
    }
  }
  // Line the bowl: every earth cell touching the water becomes sealed earth.
  for (let x = left - 1; x <= right; x += 1) {
    for (let y = level; y < level + depth + 2; y += 1) {
      const index = y * world.width + x;
      if (world.cells[index] !== WATER) continue;
      for (const near of [index - 1, index + 1, index + world.width]) {
        if (world.cells[near] !== WATER && world.cells[near] !== EMPTY && world.cells[near] !== STONE) {
          world.cells[near] = SEALED;
          world.shade[near] = Math.floor(random(world) * 256);
        }
      }
    }
  }
}

function seedTerrain(world, terrain) {
  const phase = () => random(world) * Math.PI * 2;
  const groundPhases = [phase(), phase(), phase()];
  const stonePhases = [phase(), phase()];
  for (let x = 0; x < world.width; x += 1) {
    const surface = terrain
      ? Math.round(world.surfaceY - terrain(x / (world.width - 1)) + Math.sin(x * 0.17 + groundPhases[2]) * 0.8)
      : Math.round(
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
    world.groundTop[x] = Math.max(0, surface);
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
  world.heat[to] = world.heat[from];
  world.heat[from] = 0;
  world.cells[from] = EMPTY;
  world.wetness[from] = 0;
  touchCell(world, x1, y1);
  touchCell(world, x2, y2);
  changedChunks.add(Math.floor(y1 / CHUNK_SIZE) * world.chunkColumns + Math.floor(x1 / CHUNK_SIZE));
  changedChunks.add(Math.floor(y2 / CHUNK_SIZE) * world.chunkColumns + Math.floor(x2 / CHUNK_SIZE));
}

// Swap two cells. Used when something heavier sinks through water.
function swapCell(world, a, b, changedChunks) {
  const cells = world.cells; const shade = world.shade; const wet = world.wetness; const sup = world.support;
  let t = cells[a]; cells[a] = cells[b]; cells[b] = t;
  t = shade[a]; shade[a] = shade[b]; shade[b] = t;
  t = wet[a]; wet[a] = wet[b]; wet[b] = t;
  t = sup[a]; sup[a] = sup[b]; sup[b] = t;
  for (const i of [a, b]) {
    const x = i % world.width;
    const y = Math.floor(i / world.width);
    touchCell(world, x, y);
    changedChunks.add(Math.floor(y / CHUNK_SIZE) * world.chunkColumns + Math.floor(x / CHUNK_SIZE));
  }
}

// Move a cell into a space that is empty, or sink it through water.
function enter(world, from, to, changedChunks) {
  if (world.cells[to] === EMPTY) moveCell(world, from, to, changedChunks);
  else swapCell(world, from, to, changedChunks);
}

// Try to move a cell straight down, then (with the given chance) diagonally.
// Returns true if it moved.
function fall(world, x, y, index, changedChunks, slideChance) {
  if (y + 1 >= world.height) return false;
  // Earth sinks through water; water only falls into empty space.
  const sinks = world.cells[index] !== WATER;
  const open = (t) => t === EMPTY || (sinks && t === WATER);
  const below = index + world.width;
  if (open(world.cells[below])) {
    enter(world, index, below, changedChunks);
    return true;
  }
  if (slideChance < 1 && random(world) >= slideChance) return false;
  const first = random(world) < 0.5 ? -1 : 1;
  for (const side of [first, -first]) {
    const nextX = x + side;
    if (nextX < 0 || nextX >= world.width) continue;
    if (open(world.cells[below + side]) && open(world.cells[index + side])) {
      enter(world, index, below + side, changedChunks);
      return true;
    }
  }
  return false;
}

// Water levels out: it moves sideways only toward somewhere it can drop,
// looking up to WATER_REACH cells along its row (wide enough to level a pond). Water with nowhere lower
// to go stays still, so a resting pond is calm instead of jittering.
const WATER_REACH = 48;
function flowToLower(world, x, y, index, changedChunks) {
  if (y + 1 >= world.height) return false;
  const first = random(world) < 0.5 ? -1 : 1;
  for (const side of [first, -first]) {
    for (let step = 1; step <= WATER_REACH; step += 1) {
      const nx = x + side * step;
      if (nx < 0 || nx >= world.width) break;
      if (world.cells[index + side * step] !== EMPTY) break;
      if (world.cells[index + side * step + world.width] === EMPTY) {
        moveCell(world, index, index + side, changedChunks);
        return true;
      }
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

// Solid materials that hold together: clay, and natural ground.
function bonded(type) {
  return type === CLAY || type === PACKED || type === GRASS || type === SEALED
    || type === ADOBE || type === BRICK || type === CRACKED;
}

// Support is how far a bonded cell hangs from anything that holds it up,
// counted in sideways steps. Resting on a bonded cell passes that cell's
// support straight down (stacking costs nothing); hanging off a bonded cell
// beside it costs one step; anything else solid below or beside (stone,
// loose dirt resting on something) counts as ground. Each material has a
// maximum reach. Returns true if the cell is held; false if it's past its
// reach and must give way. Every diagonal step is a sideways step, so no
// material can build endless diagonals.
function updateSupport(world, x, y, index, chunkIndex, changedChunks, maxSpan) {
  let support = 255;
  if (y + 1 >= world.height) {
    support = 0;
  } else {
    const below = world.cells[index + world.width];
    if (bonded(below)) support = world.support[index + world.width];
    else if (isSolid(below)) support = 0;
  }
  for (const side of [-1, 1]) {
    if (support === 0) break;
    const nx = x + side;
    if (nx < 0 || nx >= world.width) continue;
    const t = world.cells[index + side];
    if (!isSolid(t)) continue;
    const v = bonded(t) ? world.support[index + side] + 1 : 1;
    if (v < support) support = v;
  }
  if (support > maxSpan) {
    world.support[index] = maxSpan + 1;
    changedChunks.add(chunkIndex);
    return false;
  }
  if (world.support[index] !== support) {
    world.support[index] = support;
    changedChunks.add(chunkIndex);
  }
  return true;
}

// Water pressing on clay slowly seeps through it into air on the other side,
// so a sealed clay dome under a flood fills up over time. Thicker clay leaks
// slower (chance divided by thickness squared). Clay is the weakest building
// material; stronger ones (brick, stone) won't leak.
export const CLAY_LEAK = 0.005;
const MAX_LEAK_THICKNESS = 6;
// Leaks are rare, and still water sleeps, so instead of checking every
// water cell every step, LEAK_SAMPLES random cells are checked per step
// across the whole world, with the chance scaled up to match.
const LEAK_SAMPLES = 2000;
function sampleLeaks(world) {
  const total = world.width * world.height;
  const scale = total / LEAK_SAMPLES;
  const changed = new Set();
  for (let n = 0; n < LEAK_SAMPLES; n += 1) {
    const index = Math.floor(random(world) * total);
    if (world.cells[index] !== WATER) continue;
    leakThroughClay(world, index % world.width, Math.floor(index / world.width), index, changed, scale);
  }
}

function leakThroughClay(world, x, y, index, changedChunks, scale = 1) {
  const dirs = [world.width];
  if (x > 0) dirs.push(-1);
  if (x + 1 < world.width) dirs.push(1);
  const step = dirs[Math.floor(random(world) * dirs.length)];
  let i = index + step;
  let k = 0;
  while (k < MAX_LEAK_THICKNESS && i >= 0 && i < world.cells.length && (world.cells[i] === CLAY || world.cells[i] === CRACKED)) {
    i += step;
    k += 1;
  }
  if (k === 0 || i < 0 || i >= world.cells.length || world.cells[i] !== EMPTY) return false;
  if (step !== world.width && Math.abs((i % world.width) - x) !== k + 1) return false;
  if (random(world) >= CLAY_LEAK * scale / (k * k)) return false;
  moveCell(world, index, i, changedChunks);
  return true;
}

function stepCell(world, x, y, index, chunkIndex, changedChunks) {
  const material = world.cells[index];
  switch (material) {
    case WATER:
      if (reactWater(world, x, y, index, changedChunks)) return;

      if (fall(world, x, y, index, changedChunks, 1)) return;
      flowToLower(world, x, y, index, changedChunks);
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
      // Clay can't stick to anything underwater: with water under it and
      // beside it, it sinks. (A clay ceiling with a drip under it still holds.)
      if (y + 1 < world.height && world.cells[index + world.width] === WATER
        && ((x > 0 && world.cells[index - 1] === WATER) || (x + 1 < world.width && world.cells[index + 1] === WATER))) {
        enter(world, index, index + world.width, changedChunks);
        return;
      }
      // A pocket closed in on the left, right and below (by anything solid,
      // or by water) gets filled by the clay above it, so clay settles solid
      // and water trapped under clay works its way up instead of hiding in
      // thin stripes.
      if (y + 2 < world.height && x > 0 && x + 1 < world.width) {
        const b = index + world.width;
        const floor = world.cells[b + world.width];
        if (world.cells[b] === EMPTY && isSolid(world.cells[b - 1]) && isSolid(world.cells[b + 1])
          && (isSolid(floor) || floor === WATER)) {
          moveCell(world, index, b, changedChunks);
          return;
        }
      }
      if (updateSupport(world, x, y, index, chunkIndex, changedChunks, MAX_CLAY_SPAN)) return;
      // Too far from support: clay drops as clay.
      const under = y + 1 < world.height ? world.cells[index + world.width] : STONE;
      if (under === EMPTY || under === WATER) enter(world, index, index + world.width, changedChunks);
      return;
    }
    case PACKED:
    case GRASS:
    case SEALED: {
      // Fast path for the common case: resting on solid ground that's itself
      // fully supported. Most of the world is this, so skip the full check.
      if (y + 1 < world.height) {
        const b = world.cells[index + world.width];
        if (b !== EMPTY && b !== WATER && (!bonded(b) || world.support[index + world.width] === 0)) {
          if (world.support[index] !== 0) { world.support[index] = 0; changedChunks.add(chunkIndex); }
          return;
        }
      }
      if (updateSupport(world, x, y, index, chunkIndex, changedChunks, earthSpan(world, x, y))) return;
      // Too far from support: the ground caves in as loose dirt.
      world.cells[index] = LOOSE;
      world.support[index] = 0;
      touchCell(world, x, y);
      changedChunks.add(chunkIndex);
      return;
    }
    case ADOBE:
    case BRICK:
    case CRACKED: {
      const span = material === BRICK ? MAX_BRICK_SPAN : material === ADOBE ? MAX_ADOBE_SPAN : MAX_CRACKED_SPAN;
      if (updateSupport(world, x, y, index, chunkIndex, changedChunks, span)) return;
      const under = y + 1 < world.height ? world.cells[index + world.width] : STONE;
      if (under === EMPTY || under === WATER) enter(world, index, index + world.width, changedChunks);
      return;
    }
    case ASH:
      fall(world, x, y, index, changedChunks, 1);
      return;
    case FIRE:
      stepFire(world, x, y, index, chunkIndex, changedChunks);
      return;
    case STEAM:
      stepSteam(world, x, y, index, chunkIndex, changedChunks);
      return;
    default:
  }
}

// --- Fire, heat and steam -------------------------------------------------

export const BRICK_HEAT = 90;     // heat at which clay or adobe fires to brick
export const OVERFIRE_HEAT = 230; // heat at which brick cracks
export const IGNITE_HEAT = 24;    // heat at which grass catches fire
const FIRE_LIFE = 100;            // steps a fire burns (about half a second)
const FIRE_SPREAD = 0.06;         // chance a step to light each grass neighbour
const FIRE_BAKE = 2;              // heat a fire gives each neighbour per step
const STEAM_LIFE = 70;

function neighbours8(world, x, y) {
  const list = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < world.width && ny >= 0 && ny < world.height) list.push(ny * world.width + nx);
    }
  }
  return list;
}

// Add heat to a cell and apply what heat does to it. Returns true if the
// cell changed into something else.
export function heatCell(world, index, amount) {
  const material = world.cells[index];
  if (material === WATER) {
    // Boil: a little heat turns water to steam.
    world.heat[index] = Math.min(255, world.heat[index] + amount);
    if (world.heat[index] >= 20) { turnInto(world, index, STEAM); world.heat[index] = STEAM_LIFE; world.hot.add(index); return true; }
    world.hot.add(index);
    return false;
  }
  if (material !== CLAY && material !== ADOBE && material !== BRICK && material !== GRASS) return false;
  const h = Math.min(255, world.heat[index] + amount);
  world.heat[index] = h;
  world.hot.add(index);
  const x = index % world.width;
  const y = Math.floor(index / world.width);
  markCellDirty(world, x, y);
  if (material === GRASS && h >= IGNITE_HEAT) { turnInto(world, index, FIRE); world.heat[index] = FIRE_LIFE; return true; }
  if ((material === CLAY || material === ADOBE) && h >= BRICK_HEAT) { turnInto(world, index, BRICK); return true; }
  if (material === BRICK && h >= OVERFIRE_HEAT) { turnInto(world, index, CRACKED); return true; }
  return false;
}

function turnInto(world, index, type) {
  world.cells[index] = type;
  world.wetness[index] = 0;
  const x = index % world.width;
  const y = Math.floor(index / world.width);
  touchCell(world, x, y);
}

function stepFire(world, x, y, index, chunkIndex, changedChunks) {
  changedChunks.add(chunkIndex);
  const around = neighbours8(world, x, y);
  // Water puts fire out, boiling into steam.
  for (const n of around) {
    if (world.cells[n] === WATER) {
      turnInto(world, n, STEAM);
      world.heat[n] = STEAM_LIFE;
      world.hot.add(n);
      turnInto(world, index, ASH);
      world.heat[index] = 0;
      return;
    }
  }
  for (const n of around) {
    const t = world.cells[n];
    if (t === GRASS && random(world) < FIRE_SPREAD) heatCell(world, n, IGNITE_HEAT);
    else if (t === CLAY || t === ADOBE || t === BRICK) heatCell(world, n, FIRE_BAKE);
  }
  if (world.heat[index] > 0) world.heat[index] -= 1;
  if (world.heat[index] === 0) turnInto(world, index, ASH);
}

function stepSteam(world, x, y, index, chunkIndex, changedChunks) {
  changedChunks.add(chunkIndex);
  if (world.heat[index] > 0) world.heat[index] -= 1;
  if (world.heat[index] === 0) { turnInto(world, index, EMPTY); return; }
  if (y > 0 && world.cells[index - world.width] === EMPTY) {
    moveCell(world, index, index - world.width, changedChunks);
    world.heat[index - world.width] = world.heat[index];
    world.heat[index] = 0;
    return;
  }
  const side = random(world) < 0.5 ? -1 : 1;
  if (x + side >= 0 && x + side < world.width && world.cells[index + side] === EMPTY) {
    moveCell(world, index, index + side, changedChunks);
    world.heat[index + side] = world.heat[index];
    world.heat[index] = 0;
  }
}

// Heated cells cool slowly; fire and steam keep their own clocks.
function coolDown(world) {
  if (!world.hot.size || world.tick % 6) return;
  for (const index of world.hot) {
    const t = world.cells[index];
    if (t === FIRE || t === STEAM) { if (world.heat[index] === 0) world.hot.delete(index); continue; }
    if (world.heat[index] > 0) world.heat[index] -= 1;
    const x = index % world.width;
    const y = Math.floor(index / world.width);
    markCellDirty(world, x, y);
    if (world.heat[index] === 0) world.hot.delete(index);
  }
}

// The torch: heat everything within a small radius. Returns how many cells
// it affected.
export const TORCH_RADIUS = 3;
export function torch(world, x, y, amount = 3) {
  let n = 0;
  const cx = Math.round(x);
  const cy = Math.round(y);
  for (let dy = -TORCH_RADIUS; dy <= TORCH_RADIUS; dy += 1) {
    for (let dx = -TORCH_RADIUS; dx <= TORCH_RADIUS; dx += 1) {
      if (dx * dx + dy * dy > TORCH_RADIUS * TORCH_RADIUS + 1) continue;
      const px = cx + dx;
      const py = cy + dy;
      if (px < 0 || py < 0 || px >= world.width || py >= world.height) continue;
      const index = py * world.width + px;
      const t = world.cells[index];
      if (t === CLAY || t === ADOBE || t === BRICK || t === GRASS || t === WATER) {
        heatCell(world, index, amount);
        n += 1;
      }
    }
  }
  return n;
}

// Clay only dries where air can reach it: an open cell beside or above.
function exposedToAir(world, x, y, index) {
  return (y > 0 && world.cells[index - world.width] === EMPTY)
    || (x > 0 && world.cells[index - 1] === EMPTY)
    || (x + 1 < world.width && world.cells[index + 1] === EMPTY);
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
  const perTick = total / RANDOM_TICKS_PER_STEP;
  const CLAY_DRY_CHANCE = Math.min(1, CLAY_DRY_PER_STEP * perTick);
  const ADOBE_SOFTEN_CHANCE = Math.min(1, ADOBE_SOFTEN_PER_STEP * perTick);
  for (let i = 0; i < RANDOM_TICKS_PER_STEP; i += 1) {
    const index = Math.floor(random(world) * total);
    const material = world.cells[index];
    if (material !== MUD && material !== DAMP && material !== CLAY && material !== ADOBE) continue;
    const x = index % world.width;
    const y = Math.floor(index / world.width);
    if (material === ADOBE) {
      // Rain softens adobe back into clay.
      if (touchesWater(world, x, y, index) && random(world) < ADOBE_SOFTEN_CHANCE) turnInto(world, index, CLAY);
      continue;
    }
    if (touchesWater(world, x, y, index)) continue;
    if (material === CLAY) {
      // Clay left in the open air dries into adobe.
      if (random(world) < CLAY_DRY_CHANCE && exposedToAir(world, x, y, index)) turnInto(world, index, ADOBE);
      continue;
    }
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
  sampleLeaks(world);
  coolDown(world);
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

// What a dug cell goes into the inventory as.
function carriedAs(material) {
  if (material === LOOSE || material === PACKED || material === GRASS || material === DAMP || material === SEALED
    || material === ASH || material === CRACKED) return LOOSE;
  if (material === CLAY || material === MUD || material === ADOBE) return CLAY;
  if (material === WATER) return WATER;
  return EMPTY;
}

// Scoop up dirt, clay and water under the tool. Each material has its own
// carry limit; a full one is left in the ground.
export function dig(world, x, y) {
  let count = 0;
  let stone = false;
  let full = false;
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
      if (material === STONE || material === BRICK) {
        stone = true;
        continue;
      }
      const kind = carriedAs(material);
      if (kind === EMPTY) continue;
      if (world.inv[kind] >= CAPACITY) {
        full = true;
        continue;
      }
      world.cells[index] = EMPTY;
      world.wetness[index] = 0;
      world.support[index] = 0;
      world.inv[kind] += 1;
      if (kind !== WATER) world.moved += 1;
      count += 1;
      touchCell(world, cellX, cellY);
    }
  }
  return { count, stone, full };
}

// Earth that water turns into clay.
function becomesClay(type) {
  return type === LOOSE || type === PACKED || type === GRASS || type === DAMP;
}

// How far water soaks through clay to reach earth. Ground soaked deeper than
// this is saturated, so heavy rain pools and floods.
export const SOAK_DEPTH = 4;

// From a cell the water touches, find the nearest earth to turn into clay,
// passing through clay (water soaks through clay). Prefers going down.
// Returns -1 if there's no earth within reach.
function findEarth(world, start) {
  if (becomesClay(world.cells[start])) return start;
  if (world.cells[start] !== CLAY) return -1;
  // Breadth-first through clay, at most SOAK_DEPTH cells from where the water
  // touched. Deeper than that the ground is saturated and water pools.
  const queue = [start];
  const dist = [0];
  const seen = new Set(queue);
  for (let head = 0; head < queue.length; head += 1) {
    const index = queue[head];
    const d = dist[head];
    if (d >= SOAK_DEPTH) continue;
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
      if (world.cells[n] === CLAY) { queue.push(n); dist.push(d + 1); }
    }
  }
  return -1;
}

// One water cell turns one cell of earth into clay (1:1), soaking through
// clay to reach earth below or beside it. Water touching clay with no earth
// within reach just sits there: clay holds water (that's why clay lines ponds).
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
    const target = findEarth(world, near);
    if (target < 0) continue;
    const result = CLAY;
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

// Set a cell from outside the simulation (villagers digging) and wake it.
// With quiet set (rain landing), only the cell's own chunk is woken; the
// water wakes its neighbours itself as soon as it moves.
export function setCell(world, x, y, type, quiet = false) {
  if (x < 0 || x >= world.width || y < 0 || y >= world.height) return;
  const index = y * world.width + x;
  world.cells[index] = type;
  world.wetness[index] = 0;
  world.support[index] = 0;
  world.shade[index] = Math.floor(random(world) * 256);
  if (!quiet) { touchCell(world, x, y); return; }
  markCellDirty(world, x, y);
  const chunk = world.chunks[Math.floor(y / CHUNK_SIZE) * world.chunkColumns + Math.floor(x / CHUNK_SIZE)];
  chunk.awake = true;
  chunk.quietSteps = 0;
}

export function invCount(world, material) {
  return world.inv[material] || 0;
}

// Pour the chosen material (LOOSE, CLAY or WATER) from the inventory.
export function pour(world, x, y, material = LOOSE) {
  if (!world.inv[material]) return 0;
  let placed = 0;
  const centerX = Math.round(x);
  const centerY = Math.round(y);
  for (let i = 0; i < 14 && world.inv[material] > 0; i += 1) {
    const cellX = centerX + Math.round(random(world) * 4 - 2);
    const cellY = centerY + Math.round(random(world) * 2 - 1);
    if (cellX < 0 || cellX >= world.width || cellY < 0 || cellY >= world.height) continue;
    const index = cellY * world.width + cellX;
    if (world.cells[index] !== EMPTY) continue;
    world.cells[index] = material;
    world.shade[index] = material === WATER ? 90 + Math.floor(random(world) * 100) : Math.floor(random(world) * 256);
    world.wetness[index] = 0;
    world.support[index] = 0;
    world.inv[material] -= 1;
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
