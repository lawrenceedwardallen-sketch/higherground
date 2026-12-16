import assert from 'node:assert/strict';
import * as T from '../next/tower/tower.js';

const t = T.createTower(3);
// Starter tower: two quarters and stairs on the ground, workshop and stairs above.
assert.equal(t.rooms.length, 5);
assert.equal(t.villagers.length, 4);
assert.ok(t.villagers.every((v) => v.home != null), 'founders all have a bed');

// Snap and support.
assert.equal(T.canPlace(t, 'quarters', 0, 0), false, 'slot taken');
assert.equal(T.canPlace(t, 'kiln', 1, 3), true, 'sits on the workshop');
assert.equal(T.canPlace(t, 'quarters', 2, 0), true, 'sits on the upper quarters');
assert.equal(T.canPlace(t, 'quarters', 2, 3), false, 'nothing under col 3-4 on floor 1');
assert.equal(T.canPlace(t, 'quarry', 1, 3), false, 'quarry is ground only');
assert.equal(T.canPlace(t, 'kiln', 0, 4), false, 'runs off the edge');
assert.ok(T.placements(t, 'stairs').some((p) => p.floor === 2 && p.col === 2));

// Paths: from the dock, up the ladder, only where ladder sits on ladder.
const up = T.findPath(t, { floor: 0, col: -1 }, { floor: 1, col: 0 });
assert.ok(up && up.some((n) => n.floor === 0 && n.col === 2) && up.at(-1).floor === 1);
const lonely = T.addRoom(t, 'quarters', 2, 0, true);
assert.equal(T.reachable(t, lonely), false, 'no ladder to floor 2 yet');
T.addRoom(t, 'stairs', 2, 2, true);
assert.equal(T.reachable(t, lonely), true, 'ladder on ladder reaches floor 2');
assert.equal(T.walkable(t, T.slotMap(t), 0, 5), false, 'no walking on the water');

// Removal: can't pull a room out from under another.
const low = t.rooms.find((r) => r.type === 'quarters' && r.floor === 0);
assert.equal(T.canRemove(t, low), false);
assert.equal(T.removeRoom(t, lonely), true);

// Cost.
const before = t.stock.brick;
assert.ok(T.addRoom(t, 'quarters', 0, 4) === null, 'two wide does not fit at col 4');
const k = T.addRoom(t, 'kiln', 1, 3);
assert.ok(k, 'kiln built on the workshop');
assert.equal(t.stock.brick, before - 10);

// Work: a worker walks to the workshop in the day and makes wood.
const w = T.createTower(5);
const shop = w.rooms.find((r) => r.type === 'workshop');
const v = w.villagers[3];  // lives upstairs, works downstairs
assert.equal(w.rooms.find((r) => r.id === v.home).floor, 1);
assert.equal(T.assign(w, v, shop), 'job');
for (let i = 0; i < 60 * 40; i += 1) T.tick(w, 1 / 60);
assert.ok(T.inRoom(v, shop), 'worker came down the ladder');
assert.ok(shop.stored > 1, `made wood: ${shop.stored}`);
const wood = w.stock.wood;
const got = T.collect(w, shop);
assert.ok(got > 0 && w.stock.wood === wood + got);

// Evening into night: everyone goes home.
w.time = Math.ceil(w.time / T.DAY) * T.DAY + T.DAY * 0.62;
for (let i = 0; i < 60 * 20; i += 1) T.tick(w, 1 / 60);
assert.equal(T.dayPart(w), 'night');
for (const p of w.villagers) {
  const home = w.rooms.find((r) => r.id === p.home);
  assert.ok(T.inRoom(p, home), `${p.name} is home at night`);
}

// Decor and happiness.
const q = w.rooms.find((r) => r.type === 'quarters');
const h0 = T.happiness(w, w.villagers.find((p) => p.home === q.id));
w.owned.walls.push('floral'); T.setWall(w, q, 'floral');
w.owned.furniture.plant = 1; assert.ok(T.placeFurniture(w, q, 'plant'));
assert.equal(w.owned.furniture.plant, 0);
assert.ok(T.happiness(w, w.villagers.find((p) => p.home === q.id)) > h0, 'decor makes residents happier');
T.setWall(w, q, 'gold'); assert.equal(q.wall, 'floral', 'cannot use wallpaper you have not found');
assert.ok(T.takeFurniture(w, q, q.furniture.indexOf('plant')));
assert.equal(w.owned.furniture.plant, 1);

// Scavenging: walks off, comes back with loot.
const s = w.villagers[1];
w.time = Math.floor(w.time / T.DAY) * T.DAY + T.DAY;  // morning
assert.ok(T.sendScavenger(w, s));
for (let i = 0; i < 60 * 60; i += 1) T.tick(w, 1 / 60);
assert.equal(w.log.length, 1, 'scavenger came back');
assert.ok(w.log[0].loot.decor, 'brought decor');

// Save and restore.
const back = T.restore(T.serialize(w));
assert.equal(back.rooms.length, w.rooms.length);
assert.deepEqual(back.stock, w.stock);
assert.equal(back.villagers.length, w.villagers.length);
assert.deepEqual(back.rooms.find((r) => r.id === q.id).furniture, q.furniture);

console.log('tower: all passed');
