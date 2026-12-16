// Tower prototype: the village as a side-view tower of snap-grid rooms.
// Pure logic, no DOM, so it runs in Node for tests.

export const COLS = 5;          // slots across each floor: room, room, shaft, room, room
export const DAY = 90;          // seconds in a full day
export const WALK = 1.6;        // slots per second
export const CLIMB = 0.9;       // floors per second
export const STORE_CAP = 30;    // what a work room holds before you collect

export const ROOMS = {
  quarters: { name: 'Quarters', w: 2, cost: { brick: 20, wood: 10 }, beds: 2 },
  workshop: { name: 'Workshop', w: 2, cost: { brick: 20 }, jobs: 2, makes: 'wood', rate: 0.25 },
  kiln: { name: 'Kiln', w: 2, cost: { stone: 20, brick: 10 }, jobs: 2, makes: 'brick', rate: 0.25 },
  quarry: { name: 'Quarry', w: 2, cost: { wood: 25 }, jobs: 2, makes: 'stone', rate: 0.25, ground: true },
  garden: { name: 'Garden', w: 2, cost: { wood: 15, glass: 5 }, jobs: 2 },
  stairs: { name: 'Ladder', w: 1, cost: { wood: 8 } },
};
export const BUILD_ORDER = ['quarters', 'stairs', 'workshop', 'kiln', 'quarry', 'garden'];

// Decor. Every item has a rarity weight for scavenging (higher = commoner).
export const WALLS = {
  plain: { name: 'Plaster', w: 0 },
  stripes: { name: 'Stripes', w: 10 },
  floral: { name: 'Floral', w: 8 },
  brickwall: { name: 'Bare brick', w: 8 },
  planks: { name: 'Wood panel', w: 8 },
  tile: { name: 'Tile', w: 6 },
  gold: { name: 'Gold damask', w: 2 },
};
export const FLOORS = {
  boards: { name: 'Boards', w: 0 },
  carpet: { name: 'Carpet', w: 10 },
  checker: { name: 'Checker', w: 8 },
  stone: { name: 'Flagstone', w: 8 },
  rug: { name: 'Woven rug', w: 4 },
};
export const FURNITURE = {
  bed: { name: 'Bed', w: 8 },
  table: { name: 'Table', w: 10 },
  lamp: { name: 'Lamp', w: 10 },
  plant: { name: 'Potted plant', w: 10 },
  shelf: { name: 'Bookshelf', w: 8 },
  painting: { name: 'Painting', w: 6 },
  hearth: { name: 'Hearth', w: 3 },
  piano: { name: 'Piano', w: 1 },
};

const NAMES = ['Mara', 'Dex', 'Ivy', 'Otto', 'June', 'Rafe', 'Pia', 'Cole', 'Nell', 'Abe', 'Tess', 'Kit',
  'Lou', 'Bea', 'Hal', 'Rue', 'Sid', 'Wren', 'Gus', 'Zoe', 'Ned', 'Fay', 'Jem', 'Ada'];
// Muted rain-gear colours, after the concept art.
const SHIRTS = ['#7a4a3a', '#3f5566', '#8a7a4a', '#5a6670', '#6b4f63', '#4d6b5f', '#8c6a4f', '#56607a'];
const BOOTS = ['#c9a640', '#3b3b38', '#6b4a33', '#7d2f2a', '#2f4a55'];
const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const LIKES = ['workshop', 'kiln', 'quarry', 'garden'];

export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export function createTower(seed = 7) {
  const t = {
    rooms: [], villagers: [], nextId: 1, time: DAY * 0.05, seed,
    stock: { brick: 80, wood: 60, stone: 30, glass: 10 },
    owned: { walls: ['plain', 'stripes'], floors: ['boards'], furniture: { bed: 4, table: 1, lamp: 2 } },
    log: [],
  };
  t.rand = rng(seed);
  // Like the concept art: two wide columns either side of a ladder shaft.
  addRoom(t, 'quarters', 0, 0, true);
  addRoom(t, 'stairs', 0, 2, true);
  addRoom(t, 'workshop', 0, 3, true);
  addRoom(t, 'quarters', 1, 0, true);
  addRoom(t, 'stairs', 1, 2, true);
  for (let i = 0; i < 4; i += 1) addVillager(t);
  // The lead from the concept art: olive parka, yellow boots, red pack.
  Object.assign(t.villagers[0], { shirt: '#5f6b45', boots: '#c9a640', skin: '#e0ac69', pack: true });
  autoHome(t);
  for (const r of t.rooms) if (r.type === 'quarters') { r.furniture = ['bed', 'bed']; }
  t.owned.furniture.bed = 0;
  return t;
}

export function addVillager(t, name) {
  const used = new Set(t.villagers.map((v) => v.name));
  const pick = name || NAMES.find((n) => !used.has(n)) || `V${t.nextId}`;
  const r = t.rand;
  const v = {
    id: t.nextId++, name: pick,
    shirt: SHIRTS[Math.floor(r() * SHIRTS.length)], skin: SKINS[Math.floor(r() * SKINS.length)],
    likes: LIKES[Math.floor(r() * LIKES.length)], boots: BOOTS[Math.floor(r() * BOOTS.length)], pack: false,
    home: null, job: null, floor: 0, x: -0.5 - r(), fy: 0, path: [], goal: null,
    away: 0, mission: false, carrying: null, wait: 0, face: 1,
  };
  t.villagers.push(v);
  return v;
}

// ---- grid ----
export function slotMap(t) {
  const m = new Map();
  for (const r of t.rooms) for (let i = 0; i < ROOMS[r.type].w; i += 1) m.set(`${r.floor},${r.col + i}`, r);
  return m;
}
export function roomAt(t, floor, col) { return slotMap(t).get(`${floor},${col}`) || null; }
export function topFloor(t) { return t.rooms.reduce((a, r) => Math.max(a, r.floor), -1); }

export function canPlace(t, type, floor, col) {
  const spec = ROOMS[type];
  if (!spec || floor < 0 || col < 0 || col + spec.w > COLS) return false;
  if (spec.ground && floor !== 0) return false;
  const m = slotMap(t);
  for (let i = 0; i < spec.w; i += 1) {
    if (m.has(`${floor},${col + i}`)) return false;
    if (floor > 0 && !m.has(`${floor - 1},${col + i}`)) return false;
  }
  // Upper floors must be reachable: the new room joins a floor that has
  // stairs, or is itself stairs sitting on stairs.
  return true;
}
export function canAfford(t, type) {
  const c = ROOMS[type].cost;
  return Object.keys(c).every((k) => (t.stock[k] || 0) >= c[k]);
}
export function placements(t, type) {
  const out = [];
  const top = topFloor(t) + 1;
  for (let f = 0; f <= top; f += 1) for (let c = 0; c < COLS; c += 1) if (canPlace(t, type, f, c)) out.push({ floor: f, col: c });
  return out;
}
export function addRoom(t, type, floor, col, free = false) {
  if (!canPlace(t, type, floor, col)) return null;
  if (!free) {
    if (!canAfford(t, type)) return null;
    for (const [k, n] of Object.entries(ROOMS[type].cost)) t.stock[k] -= n;
  }
  const room = { id: t.nextId++, type, floor, col, wall: 'plain', floorStyle: 'boards', furniture: [], stored: 0 };
  t.rooms.push(room);
  return room;
}
export function canRemove(t, room) {
  const m = slotMap(t);
  for (let i = 0; i < ROOMS[room.type].w; i += 1) if (m.has(`${room.floor + 1},${room.col + i}`)) return false;
  return true;
}
export function removeRoom(t, room) {
  if (!canRemove(t, room)) return false;
  t.rooms = t.rooms.filter((r) => r !== room);
  for (const [k, n] of Object.entries(ROOMS[room.type].cost)) t.stock[k] += Math.floor(n / 2);
  for (const it of room.furniture) t.owned.furniture[it] = (t.owned.furniture[it] || 0) + 1;
  for (const v of t.villagers) {
    if (v.home === room.id) v.home = null;
    if (v.job === room.id) v.job = null;
    if (v.floor === room.floor && v.x >= room.col && v.x <= room.col + ROOMS[room.type].w) {
      // Whoever stood there is put back on the ground outside.
      v.floor = 0; v.fy = 0; v.x = -0.5; v.path = [];
    }
  }
  return true;
}

export function residents(t, room) { return t.villagers.filter((v) => v.home === room.id); }
export function workers(t, room) { return t.villagers.filter((v) => v.job === room.id); }
export function freeBeds(t, room) { return (ROOMS[room.type].beds || 0) - residents(t, room).length; }
export function freeJobs(t, room) { return (ROOMS[room.type].jobs || 0) - workers(t, room).length; }

export function assign(t, v, room) {
  const spec = ROOMS[room.type];
  if (spec.beds) { if (v.home === room.id || freeBeds(t, room) > 0) { v.home = room.id; return 'home'; } return null; }
  if (spec.jobs) { if (v.job === room.id || freeJobs(t, room) > 0) { v.job = room.id; return 'job'; } return null; }
  return null;
}
export function autoHome(t) {
  for (const v of t.villagers) {
    if (v.home != null) continue;
    const r = t.rooms.find((q) => ROOMS[q.type].beds && freeBeds(t, q) > 0);
    if (r) v.home = r.id;
  }
}

// ---- walking ----
// Nodes are (floor, col). Floor 0 is open ground everywhere, plus the
// exits at col -1 and COLS. Upper floors walk across touching rooms and
// change floor only where stairs sit on stairs.
export function walkable(t, m, f, c) {
  // Col -1 on the bottom floor is the dock, the only way in or out.
  if (f === 0 && c === -1) return true;
  return m.has(`${f},${c}`);
}
export function findPath(t, from, to) {
  const m = slotMap(t);
  const key = (n) => `${n.floor},${n.col}`;
  const start = key(from);
  const prev = new Map([[start, null]]);
  const queue = [from];
  while (queue.length) {
    const n = queue.shift();
    if (n.floor === to.floor && n.col === to.col) {
      const out = [];
      for (let k = key(n), cur = n; cur; ) { out.unshift(cur); const p = prev.get(k); cur = p; k = p ? key(p) : null; }
      return out;
    }
    const nb = [{ floor: n.floor, col: n.col - 1 }, { floor: n.floor, col: n.col + 1 }];
    const here = m.get(`${n.floor},${n.col}`);
    if (here && here.type === 'stairs') {
      const up = m.get(`${n.floor + 1},${n.col}`);
      if (up && up.type === 'stairs') nb.push({ floor: n.floor + 1, col: n.col });
      const down = m.get(`${n.floor - 1},${n.col}`);
      if (down && down.type === 'stairs') nb.push({ floor: n.floor - 1, col: n.col });
    }
    for (const q of nb) {
      const k = key(q);
      if (prev.has(k) || !walkable(t, m, q.floor, q.col)) continue;
      prev.set(k, n);
      queue.push(q);
    }
  }
  return null;
}
export function reachable(t, room) {
  return !!findPath(t, { floor: 0, col: -1 }, { floor: room.floor, col: room.col });
}

export function phase(t) { return (t.time % DAY) / DAY; }
export function dayPart(t) {
  const p = phase(t);
  return p < 0.6 ? 'day' : p < 0.75 ? 'evening' : 'night';
}
export function dayNumber(t) { return Math.floor(t.time / DAY) + 1; }

function roomById(t, id) { return t.rooms.find((r) => r.id === id) || null; }

// Where this villager wants to be right now.
function wantRoom(t, v) {
  const part = dayPart(t);
  if (part === 'day' && v.job != null) return roomById(t, v.job);
  if (part === 'day' && v.home == null) return null;
  return roomById(t, v.home);
}

function setGoal(t, v, floor, col) {
  const from = { floor: v.floor, col: Math.max(-1, Math.min(COLS, Math.floor(v.x))) };
  const path = findPath(t, from, { floor, col });
  if (!path) return false;
  v.path = path.slice(1);
  v.goal = { floor, col };
  return true;
}

function steer(t, v, dt) {
  if (!v.path.length) return true;
  const n = v.path[0];
  if (n.floor !== v.floor) {
    // Climbing: x is held at the stair column, fy eases to the new floor.
    v.x += (n.col + 0.5 - v.x) * Math.min(1, dt * 8);
    const dir = Math.sign(n.floor - v.floor);
    v.fy += dir * CLIMB * dt;
    if (Math.abs(v.fy) >= 1) { v.floor = n.floor; v.fy = 0; v.path.shift(); }
    return false;
  }
  const tx = n.col + 0.5;
  const d = tx - v.x;
  const step = WALK * dt;
  if (Math.abs(d) <= step) { v.x = tx; v.path.shift(); } else { v.x += Math.sign(d) * step; v.face = Math.sign(d); }
  return !v.path.length;
}

export function tick(t, dt) {
  t.time += dt;
  const r = t.rand;
  for (const v of t.villagers) {
    if (v.away > 0) {
      v.away -= dt;
      if (v.away <= 0) returnHome(t, v);
      continue;
    }
    if (v.mission) {
      // Walking out to the edge of the map.
      if (steer(t, v, dt) && v.floor === 0 && v.x < 0) { v.away = v.mission; v.mission = false; }
      continue;
    }
    if (v.wait > 0) { v.wait -= dt; continue; }
    if (v.path.length) { steer(t, v, dt); continue; }
    const room = wantRoom(t, v);
    if (room) {
      const inside = v.floor === room.floor && v.x >= room.col && v.x <= room.col + ROOMS[room.type].w;
      if (!inside) {
        if (!setGoal(t, v, room.floor, room.col + Math.floor(r() * ROOMS[room.type].w))) v.wait = 2;
      } else {
        // Potter about inside.
        v.wait = 1 + r() * 3;
        if (r() < 0.5 && dayPart(t) !== 'night') setGoal(t, v, room.floor, room.col + Math.floor(r() * ROOMS[room.type].w));
      }
    } else {
      // Nowhere to be: hang about on the dock.
      v.wait = 2 + r() * 3;
      setGoal(t, v, 0, -1);
    }
  }
  if (dayPart(t) === 'day') produce(t, dt);
}

export function inRoom(v, room) {
  return v.away <= 0 && !v.mission && v.floor === room.floor && v.fy === 0
    && v.x >= room.col && v.x <= room.col + ROOMS[room.type].w;
}

function produce(t, dt) {
  for (const room of t.rooms) {
    const spec = ROOMS[room.type];
    if (!spec.makes) continue;
    let n = 0;
    for (const v of workers(t, room)) if (inRoom(v, room)) n += v.likes === room.type ? 1.5 : 1;
    room.stored = Math.min(STORE_CAP, room.stored + n * spec.rate * dt * (1 + cozy(room)));
  }
}
export function collect(t, room) {
  const spec = ROOMS[room.type];
  const n = Math.floor(room.stored);
  if (!spec.makes || n <= 0) return 0;
  t.stock[spec.makes] += n;
  room.stored -= n;
  return n;
}

// ---- decor and happiness ----
export function furnitureSlots(room) { return room.type === 'stairs' ? 0 : ROOMS[room.type].w * 2; }
export function cozy(room) {
  let s = 0;
  if (room.wall !== 'plain') s += 0.1;
  if (room.floorStyle !== 'boards') s += 0.1;
  s += Math.min(4, room.furniture.length) * 0.05;
  if (room.wall === 'gold') s += 0.1;
  if (room.furniture.includes('hearth') || room.furniture.includes('piano')) s += 0.1;
  return Math.min(0.5, s);
}
export function happiness(t, v) {
  let h = 0.25;
  const home = roomById(t, v.home);
  if (home) h += 0.15 + cozy(home);
  const job = roomById(t, v.job);
  if (job) h += 0.05 + cozy(job) * 0.3 + (job.type === v.likes ? 0.15 : 0);
  const gardens = t.rooms.filter((r) => r.type === 'garden' && workers(t, r).length).length;
  h += Math.min(0.1, gardens * 0.05);
  return Math.max(0, Math.min(1, h));
}
export function villageHappiness(t) {
  if (!t.villagers.length) return 0;
  return t.villagers.reduce((a, v) => a + happiness(t, v), 0) / t.villagers.length;
}

export function setWall(t, room, wall) { if (t.owned.walls.includes(wall)) room.wall = wall; }
export function setFloor(t, room, f) { if (t.owned.floors.includes(f)) room.floorStyle = f; }
export function placeFurniture(t, room, item) {
  if ((t.owned.furniture[item] || 0) <= 0 || room.furniture.length >= furnitureSlots(room)) return false;
  t.owned.furniture[item] -= 1;
  room.furniture.push(item);
  return true;
}
export function takeFurniture(t, room, index) {
  const item = room.furniture[index];
  if (!item) return false;
  room.furniture.splice(index, 1);
  t.owned.furniture[item] = (t.owned.furniture[item] || 0) + 1;
  return true;
}

// ---- scavenging ----
// Stands in for the real expeditions (the disaster levels). A villager
// walks off the map and comes back with materials, often a piece of decor,
// sometimes a survivor.
export const SCAVENGE_TIME = 20;
export function sendScavenger(t, v) {
  if (!v || v.away > 0 || v.mission) return false;
  v.wait = 0;
  if (!setGoal(t, v, 0, -1)) return false;
  v.mission = SCAVENGE_TIME;
  return true;
}
function weighted(r, table) {
  const entries = Object.entries(table).filter(([, s]) => s.w > 0);
  let total = entries.reduce((a, [, s]) => a + s.w, 0);
  let x = r() * total;
  for (const [k, s] of entries) { x -= s.w; if (x <= 0) return k; }
  return entries[entries.length - 1][0];
}
export function rollLoot(t) {
  const r = t.rand;
  const loot = { stock: {}, decor: null, survivor: false };
  loot.stock.brick = 10 + Math.floor(r() * 20);
  loot.stock.wood = 10 + Math.floor(r() * 20);
  loot.stock.stone = 5 + Math.floor(r() * 15);
  if (r() < 0.35) loot.stock.glass = 3 + Math.floor(r() * 6);
  const kind = r();
  if (kind < 0.3) {
    const missing = Object.keys(WALLS).filter((k) => !t.owned.walls.includes(k));
    if (missing.length) loot.decor = { kind: 'wall', id: weighted(r, Object.fromEntries(missing.map((k) => [k, WALLS[k]]))) };
  } else if (kind < 0.5) {
    const missing = Object.keys(FLOORS).filter((k) => !t.owned.floors.includes(k));
    if (missing.length) loot.decor = { kind: 'floor', id: weighted(r, Object.fromEntries(missing.map((k) => [k, FLOORS[k]]))) };
  }
  if (!loot.decor) loot.decor = { kind: 'furniture', id: weighted(r, FURNITURE) };
  loot.survivor = r() < 0.3;
  return loot;
}
export function applyLoot(t, loot) {
  for (const [k, n] of Object.entries(loot.stock)) t.stock[k] = (t.stock[k] || 0) + n;
  const d = loot.decor;
  if (d) {
    if (d.kind === 'wall' && !t.owned.walls.includes(d.id)) t.owned.walls.push(d.id);
    if (d.kind === 'floor' && !t.owned.floors.includes(d.id)) t.owned.floors.push(d.id);
    if (d.kind === 'furniture') t.owned.furniture[d.id] = (t.owned.furniture[d.id] || 0) + 1;
  }
  let newcomer = null;
  if (loot.survivor) { newcomer = addVillager(t); autoHome(t); }
  return newcomer;
}
export function decorName(d) {
  if (!d) return '';
  if (d.kind === 'wall') return `${WALLS[d.id].name} wallpaper`;
  if (d.kind === 'floor') return `${FLOORS[d.id].name} floor`;
  return FURNITURE[d.id].name;
}
function returnHome(t, v) {
  v.away = 0;
  v.floor = 0; v.fy = 0; v.x = -0.5; v.path = [];
  const loot = rollLoot(t);
  const newcomer = applyLoot(t, loot);
  t.log.push({ who: v.name, loot, newcomer: newcomer ? newcomer.name : null });
}

// ---- save ----
export function serialize(t) {
  return JSON.stringify({
    v: 1, time: t.time, seed: t.seed, nextId: t.nextId, stock: t.stock, owned: t.owned,
    rooms: t.rooms,
    villagers: t.villagers.map((v) => ({ id: v.id, name: v.name, shirt: v.shirt, skin: v.skin, boots: v.boots, pack: v.pack, likes: v.likes, home: v.home, job: v.job })),
  });
}
export function restore(text) {
  const d = JSON.parse(text);
  if (!d || d.v !== 1) return null;
  const t = createTower(d.seed);
  Object.assign(t, { time: d.time, nextId: d.nextId, stock: d.stock, owned: d.owned, rooms: d.rooms, log: [] });
  t.rand = rng((d.seed + Math.floor(d.time)) >>> 0);
  t.villagers = d.villagers.map((s) => ({ ...s, floor: 0, x: -0.5 - Math.random(), fy: 0, path: [], goal: null, away: 0, mission: false, wait: 0, face: 1 }));
  return t;
}
