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
// Stone era (M7).
export const BLOCK = 16;    // cut stone laid as blocks: the strongest reach
export const RUBBLE = 17;   // broken stone; falls like loose dirt, shovels up as stone
// Mortar and glass (M9).
export const LIMESTONE = 18; // pale rock; the torch burns it to lime; picks as stone
export const LIME = 19;      // white powder; falls like dirt; with water, mortar paste
export const PASTE = 20;     // wet mortar; sticky like clay; sets into mortar
export const MORTAR = 21;    // set mortar: binds the stone and brick around it
export const SAND = 22;      // falls like dirt, doesn't turn to clay; melts to glass in a kiln
export const GLASS = 23;     // clear, waterproof, brittle
// A door: solid to water, weather and structure (it holds a wall up like
// brick), but villagers walk through it. Wolves can't open it.
export const DOOR = 24;
// A wooden platform: villagers stand on it from above and walk or drop
// through it; to everything else (water, wolves, structure) it's solid.
export const PLATFORM = 25;
export const CHUNK_SIZE = 32;
// How much of each material the player can carry, at most. Each era sets
// its own limit (world.capacity), growing as the story goes on.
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
// Mortar paste sets in about 4 s.
const PASTE_SET_PER_STEP = 1 / (4 * 180);
const ABSORB_CHANCE = 0.3;
const DAMP_SLIDE_CHANCE = 0.12;
const MUD_FLOW_CHANCE = 0.12;
export const MAX_CLAY_SPAN = 8;
export const MAX_ADOBE_SPAN = 10;
export const MAX_BRICK_SPAN = 16;
export const MAX_CRACKED_SPAN = 4;
export const MAX_BLOCK_SPAN = 24;
export const MAX_STONE_SPAN = 40;
export const MAX_MORTAR_SPAN = 30;
export const MAX_GLASS_SPAN = 12;
// Bound by mortar: half as far again, and earthquakes don't shorten it.
export const BOUND_REACH = 1.5;
// Cut stone is laid in blocks BLOCK_W wide and BLOCK_H tall on a fixed
// grid, so a column of blocks makes a straight pier. (A running bond made
// piers zigzag.) Two tall, so villagers can climb a block step.
export const BLOCK_W = 4;
export const BLOCK_H = 2;
// A rigid piece that falls at least this far shatters a little on landing.
export const SHATTER_FALL = 12;
// Earthquake: while it shakes, every bonded material reaches only this
// fraction of its usual span, so long overhangs and bridges break off.
export const QUAKE_SPAN = 0.45;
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

// Rigid materials break off and fall as one piece instead of grain by grain.
export function isRigid(type) {
  return type === STONE || type === BLOCK || type === BRICK || type === ADOBE || type === CRACKED
    || type === LIMESTONE || type === MORTAR || type === GLASS || type === DOOR || type === PLATFORM;
}

// Loose debris can't hold up stone, brick or adobe: rigid pieces sink
// through it (pushing it up and aside), so a quake-cracked column comes down.
function debris(type) {
  return type === RUBBLE || type === ASH;
}

// Too hard for the shovel (and for villagers digging out): needs the pickaxe.
export function isHard(type) {
  return type === STONE || type === BLOCK || type === BRICK || type === LIMESTONE || type === MORTAR || type === GLASS || type === DOOR || type === PLATFORM;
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
// Set or clear the back wall at a cell.
export function setBack(world, x, y, material) {
  if (x < 0 || y < 0 || x >= world.width || y >= world.height) return;
  const i = y * world.width + x;
  if (world.back[i] === material) return;
  world.back[i] = material;
  markCellDirty(world, x, y);
}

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
export function createWorld({ width = 450, height = 650, seed = 0x13579bdf, pond = true, terrain = null, ponds = null, rocks = null, sands = null } = {}) {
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
    inv: { [LOOSE]: 0, [CLAY]: 0, [WATER]: 0, [STONE]: 0, [LIME]: 0, [SAND]: 0 },
    // What the player can carry in this level (unlocked materials) and how
    // much of each. Clay dug before clay is unlocked comes up as dirt;
    // locked materials (water, stone) are left where they are.
    carry: { [LOOSE]: true, [CLAY]: true, [WATER]: true, [STONE]: true, [LIME]: true, [SAND]: true },
    // Stone, brick and adobe bound by set mortar (1) reach farther and stand
    // up to earthquakes. Moves with the cell.
    bound: new Uint8Array(width * height),
    // Back walls: a background layer behind empty space (0 for none, else
    // the material it's made of, for its look). No physics; houses are
    // rooms of air with back wall behind every cell (see houses.js).
    back: new Uint8Array(width * height),
    capacity: CAPACITY,
    wetness: new Uint8Array(width * height),
    support: new Uint8Array(width * height),
    // Heat from the torch or fire, per cell. Cells with heat are tracked in
    // `hot` so they can cool without scanning the world.
    heat: new Uint8Array(width * height),
    hot: new Set(),
    // Step number at which a rigid cell was last settled as part of a
    // piece, so each piece is worked out once a step.
    stamp: new Uint32Array(width * height),
    // How far each cell of a falling rigid piece has dropped (for shattering).
    fallen: new Uint8Array(width * height),
    // Earthquake: strength 0..1 for the shake you see and hear, and whether
    // the ground is shaking at all. Reaches shorten all at once while it
    // shakes, so pieces snap off cleanly instead of sagging a cell at a time.
    quake: 0,
    lightning: false,
    // Fire weather (see fireWeather): set by storms.
    wind: 0,
    dry: 1,
    shaking: false,
    // The original ground surface in each column; deeper ground is stronger.
    groundTop: new Int16Array(width),
    moved: 0,
    // Level state, reset with every new world (the game reuses the object).
    villagers: [],
    wolves: [],
    angels: [],
    // Smoke puffs where a wolf burned.
    puffs: [],
    lost: 0,
    storm: false,
    raid: false,
    showGoal: false,
    unlimited: false,
    // Home and Build Lab: houses found, furnishings, the village status line.
    houses: [],
    props: [],
    homeStatus: '',
    // Height levels can require a material at the flag (null: any built ground).
    goalMaterials: null,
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
  if (rocks) for (const r of rocks) seedRock(world, r);
  if (sands) for (const sd of sands) seedSand(world, sd);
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

// A stone outcrop: a rounded boulder half buried at the surface, so stone
// can be quarried without digging down to bedrock.
export function seedRock(world, { at = 0.5, width = 24, height = 12, kind = 'stone' } = {}) {
  const material = kind === 'limestone' ? LIMESTONE : STONE;
  const cx = Math.round(world.width * at);
  const half = width / 2;
  for (let x = Math.max(0, Math.round(cx - half)); x < Math.min(world.width, Math.round(cx + half)); x += 1) {
    const t = (x + 0.5 - cx) / half;
    const h = Math.round(height * Math.sqrt(Math.max(0, 1 - t * t)) + Math.sin(x * 0.9) * 0.8);
    const top = world.groundTop[x] - h;
    const bottom = world.groundTop[x] + Math.round(h * 0.6);
    for (let y = Math.max(0, top); y < Math.min(world.height, bottom); y += 1) {
      const index = y * world.width + x;
      world.cells[index] = material;
      world.shade[index] = Math.floor(random(world) * 256);
    }
  }
}

// A sand bed: the top few cells of ground across `width` cells turn to sand.
export function seedSand(world, { at = 0.5, width = 40, depth = 6 } = {}) {
  const cx = Math.round(world.width * at);
  for (let x = Math.max(0, cx - width / 2); x < Math.min(world.width, cx + width / 2); x += 1) {
    const top = world.groundTop[x];
    const edge = Math.min(x - (cx - width / 2), cx + width / 2 - x);
    const d = Math.min(depth, 1 + Math.floor(edge / 2));
    for (let y = top; y < top + d && y < world.height; y += 1) {
      const index = y * world.width + x;
      if (world.cells[index] === PACKED || world.cells[index] === GRASS) world.cells[index] = SAND;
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
  world.fallen[to] = world.fallen[from];
  world.fallen[from] = 0;
  world.bound[to] = world.bound[from];
  world.bound[from] = 0;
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
  t = world.bound[a]; world.bound[a] = world.bound[b]; world.bound[b] = t;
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
  // Shaking ground: grains on top of a pile also slide two cells out, so
  // piles slump flatter than their usual slope.
  if (world.shaking && sinks && y > 0 && world.cells[index - world.width] === EMPTY && random(world) < 0.25) {
    const nextX = x + first * 2;
    if (nextX >= 0 && nextX < world.width && world.cells[index + first] === EMPTY
      && world.cells[below + first * 2] === EMPTY && world.cells[index + first * 2] === EMPTY) {
      moveCell(world, index, index + first, changedChunks);
      return true;
    }
  }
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
    || type === ADOBE || type === BRICK || type === CRACKED || type === STONE || type === BLOCK
    || type === LIMESTONE || type === PASTE || type === MORTAR || type === GLASS || type === DOOR || type === PLATFORM;
}

// How far a bonded material reaches from support, shortened while the
// ground shakes.
function spanOf(world, type, x, y) {
  let span;
  switch (type) {
    case CLAY: span = MAX_CLAY_SPAN; break;
    case ADOBE: span = MAX_ADOBE_SPAN; break;
    case BRICK: case DOOR: span = MAX_BRICK_SPAN; break;
    case CRACKED: span = MAX_CRACKED_SPAN; break;
    case BLOCK: span = MAX_BLOCK_SPAN; break;
    case STONE: case LIMESTONE: span = MAX_STONE_SPAN; break;
    case PASTE: span = MAX_CLAY_SPAN; break;
    case MORTAR: span = MAX_MORTAR_SPAN; break;
    case GLASS: case PLATFORM: span = MAX_GLASS_SPAN; break;
    default: span = earthSpan(world, x, y);
  }
  if (world.bound[y * world.width + x]) return Math.floor(span * BOUND_REACH);
  if (world.shaking && type !== MORTAR) span = Math.max(1, Math.floor(span * QUAKE_SPAN));
  return span;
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
      if (updateSupport(world, x, y, index, chunkIndex, changedChunks, spanOf(world, CLAY, x, y))) return;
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
      if (updateSupport(world, x, y, index, chunkIndex, changedChunks, spanOf(world, material, x, y))) return;
      // Too far from support: the ground caves in as loose dirt.
      world.cells[index] = LOOSE;
      world.support[index] = 0;
      touchCell(world, x, y);
      changedChunks.add(chunkIndex);
      return;
    }
    case PASTE:
      // Wet mortar holds like clay until it sets (see randomTicks).
      if (updateSupport(world, x, y, index, chunkIndex, changedChunks, spanOf(world, PASTE, x, y))) return;
      if (y + 1 < world.height && (world.cells[index + world.width] === EMPTY || world.cells[index + world.width] === WATER)) enter(world, index, index + world.width, changedChunks);
      return;
    case LIMESTONE:
    case MORTAR:
    case GLASS:
    case DOOR:
    case PLATFORM:
    case STONE:
    case BLOCK:
    case ADOBE:
    case BRICK:
    case CRACKED: {
      if (world.stamp[index] === world.tick) return;
      // Nothing underneath: work out the whole piece (cheap, and immune to
      // stale support values).
      if (y + 1 < world.height && (!isSolid(world.cells[index + world.width]) || debris(world.cells[index + world.width]))) {
        settleRigid(world, index, changedChunks);
        return;
      }
      if (updateSupport(world, x, y, index, chunkIndex, changedChunks, spanOf(world, material, x, y))) {
        if (world.fallen[index]) landCell(world, index, changedChunks);
        return;
      }
      settleRigid(world, index, changedChunks);
      return;
    }
    case LIME:
      // Lime and water make mortar paste (one water each), like dirt and clay.
      for (const n of [index + world.width, index - 1, index + 1, index - world.width]) {
        if (n < 0 || n >= world.cells.length || world.cells[n] !== WATER) continue;
        if ((n === index - 1 && x === 0) || (n === index + 1 && x + 1 === world.width)) continue;
        world.cells[n] = EMPTY;
        world.cells[index] = PASTE;
        world.support[index] = 0;
        touchCell(world, x, y);
        touchCell(world, n % world.width, Math.floor(n / world.width));
        changedChunks.add(chunkIndex);
        return;
      }
      fall(world, x, y, index, changedChunks, 1);
      return;
    case SAND:
    case RUBBLE:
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

// --- Mortar -------------------------------------------------------------------
// When paste sets into mortar, it binds every stone, brick and adobe cell
// joined to it (through other such cells) within BIND_REACH steps. Bound
// cells reach half as far again and don't topple or lose reach in quakes.
export const BIND_REACH = 8;
export function setMortar(world, index) {
  world.cells[index] = MORTAR;
  world.bound[index] = 1;
  world.support[index] = 0;
  const x = index % world.width;
  touchCell(world, x, Math.floor(index / world.width));
  bindAround(world, index);
}

export function bindAround(world, start) {
  const w = world.width;
  const seen = new Map([[start, 0]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const i = queue[head];
    const d = seen.get(i);
    if (d >= BIND_REACH) continue;
    const x = i % w;
    for (const n of [i - w, i + w, x > 0 ? i - 1 : -1, x + 1 < w ? i + 1 : -1]) {
      if (n < 0 || n >= world.cells.length || seen.has(n)) continue;
      const c = world.cells[n];
      if (c !== BLOCK && c !== BRICK && c !== ADOBE && c !== MORTAR && c !== GLASS) continue;
      seen.set(n, d + 1);
      queue.push(n);
      if (!world.bound[n]) { world.bound[n] = 1; markCellDirty(world, n % w, Math.floor(n / w)); }
    }
  }
}

// --- Rigid pieces ----------------------------------------------------------
// Stone, cut stone, brick and adobe don't crumble grain by grain. When a
// rigid cell finds itself out of reach, the connected rigid cells around it
// are worked out together: each one's real support is recomputed from the
// ground (up costs nothing, each sideways step costs one), and every cell
// past its reach falls together, one cell a step, as a single piece. Cells
// resting on solid ground with a settled support of 0 count as anchors and
// aren't explored, so a wall standing on bedrock doesn't drag the whole
// bedrock into the search.
const MAX_PIECE = 5000;
const pieceSeen = new Map();

// A rigid cell standing (through a settled column of rigid cells) on solid,
// non-rigid ground or the world's floor.
function anchoredRigid(world, i) {
  const w = world.width;
  for (let k = 0; k < 400; k += 1) {
    if (world.support[i] !== 0) return false;
    const below = i + w;
    if (below >= world.cells.length) return true;
    const b = world.cells[below];
    if (!isSolid(b) || debris(b)) return false;
    if (!isRigid(b)) return true;
    i = below;
  }
  return true;
}

function settleRigid(world, start, changedChunks) {
  const w = world.width;
  const cells = world.cells;
  // 1. Gather the loose part of the piece.
  pieceSeen.clear();
  const list = [start];
  pieceSeen.set(start, 0);
  for (let head = 0; head < list.length; head += 1) {
    const i = list[head];
    const x = i % w;
    const near = [i - w, i + w];
    if (x > 0) near.push(i - 1);
    if (x + 1 < w) near.push(i + 1);
    for (const n of near) {
      if (n < 0 || n >= cells.length || pieceSeen.has(n)) continue;
      if (!isRigid(cells[n]) || anchoredRigid(world, n)) continue;
      pieceSeen.set(n, list.length);
      list.push(n);
      if (list.length > MAX_PIECE) {
        // Too big to work out this step (a huge cave under bedrock): the
        // start cell just drops on its own if it can.
        const under = start + w;
        if (under < cells.length && (cells[under] === EMPTY || cells[under] === WATER)) enter(world, start, under, changedChunks);
        return;
      }
    }
  }
  // 2. Support from outside the piece, then spread it through the piece.
  const n = list.length;
  const dist = new Uint16Array(n).fill(0xffff);
  const span = new Uint8Array(n);
  const buckets = [];
  const push = (k, d) => {
    if (d >= dist[k]) return;
    dist[k] = d;
    (buckets[d] || (buckets[d] = [])).push(k);
  };
  for (let k = 0; k < n; k += 1) {
    const i = list[k];
    const x = i % w;
    span[k] = spanOf(world, cells[i], x, Math.floor(i / w));
    world.stamp[i] = world.tick;
    const below = i + w;
    if (below >= cells.length) { push(k, 0); continue; }
    if (!pieceSeen.has(below)) {
      const b = cells[below];
      if (bonded(b)) push(k, world.support[below]);
      else if (isSolid(b) && !debris(b)) push(k, 0);
    }
    for (const side of [-1, 1]) {
      const nx = x + side;
      if (nx < 0 || nx >= w) continue;
      const j = i + side;
      if (pieceSeen.has(j)) continue;
      const t = cells[j];
      if (!isSolid(t) || debris(t)) continue;
      push(k, bonded(t) ? world.support[j] + 1 : 1);
    }
  }
  for (let d = 0; d < buckets.length; d += 1) {
    const bucket = buckets[d];
    if (!bucket) continue;
    for (const k of bucket) {
      if (dist[k] !== d || d > span[k]) continue;
      const i = list[k];
      const x = i % w;
      const up = pieceSeen.get(i - w);
      if (up !== undefined) push(up, d);
      if (x > 0) { const l = pieceSeen.get(i - 1); if (l !== undefined) push(l, d + 1); }
      if (x + 1 < w) { const r = pieceSeen.get(i + 1); if (r !== undefined) push(r, d + 1); }
    }
  }
  // 3. Cells within reach settle; the rest fall one cell, bottom first.
  const falling = [];
  for (let k = 0; k < n; k += 1) {
    const i = list[k];
    if (dist[k] <= span[k]) {
      if (world.support[i] !== dist[k]) world.support[i] = dist[k];
      if (world.fallen[i]) landCell(world, i, changedChunks);
    } else {
      world.support[i] = span[k] + 1;
      falling.push(i);
    }
  }
  if (!falling.length) return;
  falling.sort((a, b) => b - a);
  for (const i of falling) {
    const below = i + w;
    if (below >= cells.length) continue;
    const b = cells[below];
    if (b !== EMPTY && b !== WATER && b !== STEAM && b !== FIRE && !debris(b)) continue;
    const drop = Math.min(255, world.fallen[i] + 1);
    enter(world, i, below, changedChunks);
    if (world.cells[i] !== EMPTY) world.fallen[i] = 0;
    world.fallen[below] = drop;
    world.stamp[below] = world.tick;
  }
}

// A rigid cell that has just landed after a fall. A long fall breaks some
// of it: stone to rubble, brick to cracked brick, adobe and cracked brick
// to dirt.
function landCell(world, index, changedChunks) {
  const drop = world.fallen[index];
  world.fallen[index] = 0;
  const m = world.cells[index];
  // Glass breaks back into sand from even a short fall.
  if (m === GLASS && drop >= 4) {
    world.cells[index] = SAND;
    world.support[index] = 0;
    touchCell(world, index % world.width, Math.floor(index / world.width));
    return;
  }
  if (drop < SHATTER_FALL) return;
  const r = random(world);
  let into = -1;
  if ((m === STONE || m === BLOCK || m === LIMESTONE || m === MORTAR) && r < 0.35) into = RUBBLE;
  else if (m === BRICK && r < 0.4) into = CRACKED;
  else if ((m === ADOBE || m === CRACKED) && r < 0.35) into = LOOSE;
  if (into < 0) return;
  world.cells[index] = into;
  world.support[index] = 0;
  const x = index % world.width;
  const y = Math.floor(index / world.width);
  touchCell(world, x, y);
  changedChunks.add(Math.floor(y / CHUNK_SIZE) * world.chunkColumns + Math.floor(x / CHUNK_SIZE));
}

// How tall a built column can stand, per cell of its width, before a quake
// shakes it apart. A pier of cut stone 4 wide stands 20 tall in a quake; a
// wall 8 wide, 40. Wide bases (pyramids, buttresses) survive; spires don't.
const SLENDER = { [BLOCK]: 5, [BRICK]: 4, [ADOBE]: 3, [CLAY]: 3, [CRACKED]: 2, [GLASS]: 2, [MORTAR]: 12 };
const BOUND_SLENDER = 12;   // mortar-bound columns stand far taller in a quake
const QUAKE_BREAK = 0.22;   // chance per scan that an over-tall cell breaks
let aboveBuf = null;

// Built materials that count towards a column's height in a quake.
function built(type) {
  return type === BLOCK || type === BRICK || type === ADOBE || type === CLAY || type === CRACKED
    || type === GLASS || type === MORTAR;
}

// What a cell shaken apart becomes: stone to rubble, brick to cracked
// brick (then dirt), adobe and clay to dirt.
function shakenInto(type) {
  if (type === BLOCK || type === MORTAR) return RUBBLE;
  if (type === GLASS) return SAND;
  if (type === BRICK) return CRACKED;
  return LOOSE;
}

// Run several times a second while the ground shakes:
// 1. Wake every chunk holding a bonded cell now past its shortened reach,
//    so it breaks off.
// 2. Break built columns that are too tall for their width. A cell is too
//    tall when the built column above it (itself included) is more than
//    SLENDER times as tall as the built row it's part of is wide. Broken
//    cells turn to rubble; what stood on them falls and shatters.
// 3. Wake loose ground open to the air, so piles slump (see fall()).
export function quakeScan(world, rng = () => random(world)) {
  const w = world.width;
  const cells = world.cells;
  const n = cells.length;
  if (!aboveBuf || aboveBuf.length < n) aboveBuf = new Uint16Array(n);
  const above = aboveBuf;
  for (let i = 0; i < n; i += 1) {
    const c = cells[i];
    above[i] = built(c) ? (i >= w && built(cells[i - w]) ? above[i - w] + 1 : 1) : 0;
    if (bonded(c) && world.support[i] !== 0) {
      const x = i % w;
      const y = (i - x) / w;
      if (world.support[i] > spanOf(world, c, x, y)) wakeAround(world, x, y, 0);
    }
    if ((c === LOOSE || c === DAMP || c === RUBBLE || c === ASH) && i >= w && cells[i - w] === EMPTY) {
      const x = i % w;
      const chunk = world.chunks[Math.floor(i / w / CHUNK_SIZE) * world.chunkColumns + Math.floor(x / CHUNK_SIZE)];
      chunk.awake = true;
      chunk.quietSteps = 0;
    }
  }
  if (!world.shaking) return;
  for (let y = 0; y < world.height; y += 1) {
    const row = y * w;
    let x = 0;
    while (x < w) {
      if (!built(cells[row + x])) { x += 1; continue; }
      let end = x;
      while (end < w && built(cells[row + end])) end += 1;
      const width = end - x;
      for (let k = x; k < end; k += 1) {
        const i = row + k;
        const c = cells[i];
        if (above[i] <= (world.bound[i] ? BOUND_SLENDER : SLENDER[c]) * width) continue;
        if (rng() >= QUAKE_BREAK) continue;
        cells[i] = shakenInto(c);
        world.support[i] = 0;
        world.fallen[i] = 0;
        touchCell(world, k, y);
      }
      x = end;
    }
  }
}

// --- Lightning ---------------------------------------------------------------
// A bolt strikes the tallest thing within LIGHTNING_REACH cells of where it
// comes down: a hilltop, a tower, or a villager standing on top of one. So a
// tall spire works as a lightning rod for everything around it.
export const LIGHTNING_REACH = 24;
export const LIGHTNING_KILL = 2;   // cells: creatures this close to a strike are lost

// Highest open-to-the-sky surface in a column (water counts), or -1.
export function columnTop(world, x) {
  for (let y = 0; y < world.height; y += 1) {
    const c = world.cells[y * world.width + x];
    if (c !== EMPTY && c !== STEAM && c !== FIRE) return y;
  }
  return -1;
}

// Where a bolt aimed at column x0 lands. Creatures count as tall as their
// heads: { x, y, creature } (creature is the villager or wolf hit, or null).
// reach: how far the bolt looks for something tall. avoid: { x, r } to skip
// columns near an earlier strike (for a forked bolt's second branch).
export function strikeTarget(world, x0, creatures = [], reach = LIGHTNING_REACH, avoid = null) {
  let best = null;
  const lo = Math.max(0, x0 - reach);
  const hi = Math.min(world.width - 1, x0 + reach);
  const skip = (x) => avoid && Math.abs(x - avoid.x) <= avoid.r;
  for (let x = lo; x <= hi; x += 1) {
    if (skip(x)) continue;
    const y = columnTop(world, x);
    if (y < 0) continue;
    if (!best || y < best.y || (y === best.y && Math.abs(x - x0) < Math.abs(best.x - x0))) best = { x, y, creature: null };
  }
  for (const c of creatures) {
    if (c.x < lo || c.x > hi || skip(c.x)) continue;
    const head = c.y - (c.height || 4) + 1;
    if (!best || head < best.y) best = { x: c.x, y: head, creature: c };
  }
  return best;
}

// Wet ground conducts a strike outward: is a creature standing at (x, y)
// on wet ground (clay, mud, damp dirt) or in a puddle?
export function onWetGround(world, x, y) {
  const at = (yy) => (yy >= 0 && yy < world.height ? world.cells[yy * world.width + x] : EMPTY);
  const feet = at(y);
  const under = at(y + 1);
  return feet === WATER || under === WATER || under === CLAY || under === MUD || under === DAMP;
}

// The bolt's effect on the ground where it lands: grass catches fire, clay
// and adobe fire to brick, brick cracks, stone chips, water boils. Returns
// the set of water cells connected to the strike (everyone swimming in them
// is struck too), or an empty set.
export function lightning(world, x, y) {
  const r = 2.5;
  for (let dy = -3; dy <= 3; dy += 1) {
    for (let dx = -3; dx <= 3; dx += 1) {
      const d2 = dx * dx + dy * dy;
      if (d2 > r * r) continue;
      const cx = x + dx;
      const cy = y + dy;
      if (cx < 0 || cx >= world.width || cy < 0 || cy >= world.height) continue;
      const i = cy * world.width + cx;
      const c = world.cells[i];
      if (c === GRASS) heatCell(world, i, IGNITE_HEAT * 2);
      else if (c === CLAY || c === ADOBE) heatCell(world, i, BRICK_HEAT);
      else if (c === BRICK && random(world) < 0.4) turnInto(world, i, CRACKED);
      else if ((c === BLOCK || c === STONE) && d2 <= 2 && random(world) < 0.35) turnInto(world, i, RUBBLE);
      else if (c === WATER && d2 <= 2) heatCell(world, i, 40);
      else if (c === SAND) turnInto(world, i, GLASS);
      else if (c === LIMESTONE && d2 <= 2) turnInto(world, i, LIME);
    }
  }
  // Water touching the strike conducts it through the whole connected body.
  const water = new Set();
  const start = [];
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const cx = x + dx;
      const cy = y + dy;
      if (cx < 0 || cx >= world.width || cy < 0 || cy >= world.height) continue;
      const i = cy * world.width + cx;
      if (world.cells[i] === WATER && !water.has(i)) { water.add(i); start.push(i); }
    }
  }
  for (let head = 0; head < start.length && water.size < 40000; head += 1) {
    const i = start[head];
    const ix = i % world.width;
    for (const n of [i - world.width, i + world.width, ix > 0 ? i - 1 : -1, ix + 1 < world.width ? i + 1 : -1]) {
      if (n < 0 || n >= world.cells.length || water.has(n) || world.cells[n] !== WATER) continue;
      water.add(n);
      start.push(n);
    }
  }
  wakeAround(world, x, y);
  return water;
}

// --- Fire, heat and steam -------------------------------------------------

export const BRICK_HEAT = 90;     // heat at which clay or adobe fires to brick
export const OVERFIRE_HEAT = 230; // heat at which brick cracks
export const IGNITE_HEAT = 24;    // heat at which grass catches fire
export const LIME_HEAT = 120;     // heat at which limestone burns to lime
export const GLASS_HEAT = 150;    // heat at which sand melts to glass (in a kiln)
export const KILN_BRICKS = 12;    // brick cells within 3 of the sand that make a kiln

// Is this cell inside a kiln: at least KILN_BRICKS brick cells within 3
// cells around it?
export function inKiln(world, index) {
  const x0 = index % world.width;
  const y0 = Math.floor(index / world.width);
  let n = 0;
  for (let dy = -3; dy <= 3; dy += 1) {
    for (let dx = -3; dx <= 3; dx += 1) {
      const x = x0 + dx;
      const y = y0 + dy;
      if (x < 0 || x >= world.width || y < 0 || y >= world.height) continue;
      if (world.cells[y * world.width + x] === BRICK && ++n >= KILN_BRICKS) return true;
    }
  }
  return false;
}
const FIRE_LIFE = 100;            // steps a fire burns (about half a second)
const FIRE_SPREAD = 0.06;         // chance a step to light each grass neighbour
const FIRE_BAKE = 2;              // heat a fire gives each neighbour per step
const STEAM_LIFE = 70;

// Grass burns only where it's open to the air. Grass buried under anything
// you've built doesn't, so a wall (of any material) stops a wildfire.
function exposed(world, index) {
  const x = index % world.width;
  const open = (i) => {
    const t = world.cells[i];
    return t === EMPTY || t === STEAM;
  };
  if (index >= world.width && open(index - world.width)) return true;
  if (x > 0 && open(index - 1)) return true;
  if (x + 1 < world.width && open(index + 1)) return true;
  return false;
}

// Is there fire touching a creature standing at (x, y) with a body this
// tall? Used to burn villagers and wolves caught by a wildfire.
export function nearFire(world, x, y, height) {
  for (let dy = -height; dy <= 1; dy += 1) {
    const yy = y + dy;
    if (yy < 0 || yy >= world.height) continue;
    for (let dx = -1; dx <= 1; dx += 1) {
      const xx = x + dx;
      if (xx < 0 || xx >= world.width) continue;
      if (world.cells[yy * world.width + xx] === FIRE) return true;
    }
  }
  return false;
}

// Is a falling rigid piece (stone, brick, adobe) dropping through a
// creature's body? Used to crush villagers and wolves under collapses.
export const CRUSH_FALL = 3;
export function crushedAt(world, x, y, height) {
  if (x < 0 || x >= world.width) return false;
  for (let dy = 0; dy < height; dy += 1) {
    const yy = y - dy;
    if (yy < 0 || yy >= world.height) continue;
    const i = yy * world.width + x;
    if (isRigid(world.cells[i]) && world.fallen[i] >= CRUSH_FALL) return true;
  }
  return false;
}

// Fire this many cells ahead turns a creature back.
export function fireAhead(world, x, y, dir, height, reach = 3) {
  for (let k = 1; k <= reach; k += 1) if (nearFire(world, x + dir * k, y, height)) return true;
  return false;
}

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
  if (material !== CLAY && material !== ADOBE && material !== BRICK && material !== GRASS
    && material !== LIMESTONE && material !== SAND) return false;
  // Sand only gets hot enough to melt inside a kiln (brick all around).
  if (material === SAND && !inKiln(world, index)) amount *= 0.12;
  const h = Math.min(255, world.heat[index] + amount);
  world.heat[index] = h;
  world.hot.add(index);
  const x = index % world.width;
  const y = Math.floor(index / world.width);
  markCellDirty(world, x, y);
  if (material === GRASS && h >= IGNITE_HEAT && exposed(world, index)) { turnInto(world, index, FIRE); world.heat[index] = FIRE_LIFE; return true; }
  if ((material === CLAY || material === ADOBE) && h >= BRICK_HEAT) { turnInto(world, index, BRICK); return true; }
  if (material === BRICK && h >= OVERFIRE_HEAT) { turnInto(world, index, CRACKED); return true; }
  if (material === LIMESTONE && h >= LIME_HEAT) { turnInto(world, index, LIME); world.support[index] = 0; return true; }
  if (material === SAND && h >= GLASS_HEAT) { turnInto(world, index, GLASS); world.support[index] = 0; return true; }
  return false;
}

function turnInto(world, index, type) {
  world.cells[index] = type;
  world.bound[index] = 0;
  world.wetness[index] = 0;
  const x = index % world.width;
  const y = Math.floor(index / world.width);
  touchCell(world, x, y);
}

// Weather for wildfires, set by the storm: dry (a multiplier on how fast
// fire spreads) and wind (-1 blowing left, 1 blowing right, 0 still).
// Downwind fire spreads three times as fast; upwind, a quarter as fast.
function fireWeather(world, dx) {
  let k = world.dry || 1;
  if (world.wind && dx) k *= dx === world.wind ? 3 : 0.25;
  return k;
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
    if (t === GRASS && random(world) < FIRE_SPREAD * fireWeather(world, n % world.width - x) && exposed(world, n)) heatCell(world, n, IGNITE_HEAT);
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
      if (t === CLAY || t === ADOBE || t === BRICK || t === GRASS || t === WATER || t === LIMESTONE || t === SAND) {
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
  const PASTE_SET_CHANCE = Math.min(1, PASTE_SET_PER_STEP * perTick);
  for (let i = 0; i < RANDOM_TICKS_PER_STEP; i += 1) {
    const index = Math.floor(random(world) * total);
    const material = world.cells[index];
    if (material !== MUD && material !== DAMP && material !== CLAY && material !== ADOBE && material !== PASTE) continue;
    const x = index % world.width;
    const y = Math.floor(index / world.width);
    if (material === PASTE) {
      // Mortar sets in a few seconds, even underwater (lime mortar is
      // hydraulic), and binds the stone and brick around it.
      if (random(world) < PASTE_SET_CHANCE) setMortar(world, index);
      continue;
    }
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
  if (material === RUBBLE) return STONE;
  if (material === LIME || material === PASTE) return LIME;
  if (material === SAND) return SAND;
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
      if (isHard(material)) {
        stone = true;
        continue;
      }
      let kind = carriedAs(material);
      if (kind === CLAY && !world.carry[CLAY]) kind = LOOSE;
      if (kind === EMPTY || !world.carry[kind]) continue;
      if (world.inv[kind] >= world.capacity && !world.unlimited) {
        full = true;
        continue;
      }
      world.cells[index] = EMPTY;
      world.wetness[index] = 0;
      world.support[index] = 0;
      world.bound[index] = 0;
      world.inv[kind] += 1;
      if (kind !== WATER) world.moved += 1;
      count += 1;
      touchCell(world, cellX, cellY);
    }
  }
  return { count, stone, full };
}

// The pickaxe breaks one hard cell at a time, nearest the tool first:
// natural stone and cut stone go into the stone count, brick and cracked
// brick break into dirt. Soft ground is left for the shovel.
export const PICK_RADIUS = 2.5;
export function pick(world, x, y) {
  const cx = Math.round(x);
  const cy = Math.round(y);
  let best = -1;
  let bestD = Infinity;
  for (let dy = -3; dy <= 3; dy += 1) {
    for (let dx = -3; dx <= 3; dx += 1) {
      const d = dx * dx + dy * dy;
      if (d > PICK_RADIUS * PICK_RADIUS || d >= bestD) continue;
      const px = cx + dx;
      const py = cy + dy;
      if (px < 0 || px >= world.width || py < 0 || py >= world.height) continue;
      const m = world.cells[py * world.width + px];
      if (m !== STONE && m !== BLOCK && m !== BRICK && m !== CRACKED && m !== LIMESTONE && m !== MORTAR && m !== GLASS && m !== DOOR && m !== PLATFORM) continue;
      best = py * world.width + px;
      bestD = d;
    }
  }
  if (best < 0) return { count: 0, full: false, soft: true };
  const m = world.cells[best];
  const kind = m === STONE || m === BLOCK || m === LIMESTONE ? STONE : m === GLASS ? SAND : LOOSE;
  if (!world.carry[kind]) return { count: 0, full: true, soft: false };
  if (world.inv[kind] >= world.capacity && !world.unlimited) return { count: 0, full: true, soft: false };
  world.cells[best] = EMPTY;
  world.support[best] = 0;
  world.heat[best] = 0;
  world.fallen[best] = 0;
  world.bound[best] = 0;
  world.inv[kind] += 1;
  world.moved += 1;
  touchCell(world, best % world.width, Math.floor(best / world.width));
  return { count: 1, full: false, soft: false };
}

// Lay one cut-stone block on the block grid at (x, y), if the
// player has the stone and the space is clear. Each block gets one shade,
// so the renderer can draw the joints between blocks wherever they move.
export function placeBlock(world, x, y) {
  const need = BLOCK_W * BLOCK_H;
  if ((world.inv[STONE] || 0) < need) return 0;
  const bx = Math.floor(x / BLOCK_W) * BLOCK_W;
  const by = Math.floor(y / BLOCK_H) * BLOCK_H;
  if (bx < 0 || by < 0 || bx + BLOCK_W > world.width || by + BLOCK_H > world.height) return 0;
  for (let j = 0; j < BLOCK_H; j += 1) {
    for (let i = 0; i < BLOCK_W; i += 1) {
      if (world.cells[(by + j) * world.width + bx + i] !== EMPTY) return 0;
    }
  }
  // Neighbouring blocks must differ in shade or the joint between them vanishes.
  let shade = Math.floor(random(world) * 250);
  const neighbours = [];
  for (let i = -1; i <= BLOCK_W; i += 1) {
    neighbours.push((by - 1) * world.width + bx + i, (by + BLOCK_H) * world.width + bx + i);
  }
  for (let j = 0; j < BLOCK_H; j += 1) neighbours.push((by + j) * world.width + bx - 1, (by + j) * world.width + bx + BLOCK_W);
  for (let tries = 0; tries < 6; tries += 1) {
    if (!neighbours.some((n) => n >= 0 && n < world.cells.length && world.cells[n] === BLOCK && Math.abs(world.shade[n] - shade) < 12)) break;
    shade = (shade + 41) % 250;
  }
  for (let j = 0; j < BLOCK_H; j += 1) {
    for (let i = 0; i < BLOCK_W; i += 1) {
      const index = (by + j) * world.width + bx + i;
      world.cells[index] = BLOCK;
      world.bound[index] = 0;
      world.shade[index] = shade;
      world.support[index] = 0;
      world.fallen[index] = 0;
      world.wetness[index] = 0;
      touchCell(world, bx + i, by + j);
    }
  }
  world.inv[STONE] -= need;
  return need;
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
  world.bound[index] = 0;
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
  if (material === STONE) return placeBlock(world, x, y);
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
    world.bound[index] = 0;
    world.shade[index] = material === WATER ? 90 + Math.floor(random(world) * 100) : Math.floor(random(world) * 256);
    world.wetness[index] = 0;
    world.support[index] = 0;
    world.inv[material] -= 1;
    placed += 1;
    touchCell(world, cellX, cellY);
  }
  return placed;
}

export const GOAL_NEAR = 4;
export function goalReached(world) {
  let supportedGrains = 0;
  const row = world.goalY * world.width;
  // Only built ground at the flag counts (within GOAL_NEAR cells of it).
  const lo = Math.max(0, world.goalX - GOAL_NEAR);
  const hi = Math.min(world.width - 1, world.goalX + GOAL_NEAR);
  for (let x = lo; x <= hi; x += 1) {
    const built = world.cells[row + x];
    const counts = world.goalMaterials ? world.goalMaterials.includes(built)
      : (built === LOOSE || built === DAMP || built === CLAY || built === MUD || built === ADOBE
        || built === BRICK || built === BLOCK || built === RUBBLE);
    if (counts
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
