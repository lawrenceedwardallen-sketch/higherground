// Test rooms: small spaces that each test one thing, with labelled
// variations side by side, so Law can play them and say which feels right.
// The answers become the numbers real levels are built from (how far apart
// poles go, how high anchors sit, how tall a wall can be before climbing
// gets dull, how fast the water should rise).
//
// Coordinates as in level.js: x right, y DOWN, water at y = 0, she's about
// 60 tall, the hook reaches 420.
import { SHAPES } from './kitshape.js';

const H = 22;
const deep = 600;
// A painted piece whose surfaces follow its art (Law: the art and the surfaces have to match).
// Drawn w wide at x, its highest solid point at `top` (o.deck: its main roof line instead), and the
// level gets one platform per step of the art's top edge (kitshape.js, measured from the picture),
// each down to `bottom`. The first carries the drawing (sprite); the rest are parts of it.
// Steps within o.tol px are one surface; slivers under 10 px join a neighbour. She steps up 14 px
// without jumping (swing.js), so a car's hood to its roof is a step, not a wall.
// o.ext: the picture's bottom slice is stretched down to this y (a tall shed); o.flip: mirrored.
function artSteps(list, n, x, w, top, bottom, base = {}, o = {}) {
  const sh = SHAPES[n];
  if (!sh) { list.push({ x, w, top, bottom, ...base }); return; }
  const tops = o.flip ? [...sh.top].reverse() : sh.top;
  let real = tops.filter((t) => t < 1.5);
  // fit: sized (about its centre) so the picture itself reaches the ground (sunk a few px): nothing stretched to reach it.
  if (o.fit) { const w2 = (bottom + 6 - top) / (1 - Math.min(...real)) / sh.aspect; x += (w - w2) / 2; w = w2; }
  const h = w * sh.aspect;
  const ay = top - (o.deck ? sh.deck : Math.min(...real)) * h, cw = w / tops.length, tol = o.tol ?? 4;
  let groups = [], cur = null;
  tops.forEach((t, i) => {
    const y = Math.round(ay + t * h);
    if (t > 1.5 || y > bottom - 4) { cur = null; return; }
    if (cur && Math.abs(y - cur.ref) <= tol) { cur.x1 = x + (i + 1) * cw; cur.top = Math.min(cur.top, y); }
    else { cur = { x0: x + i * cw, x1: x + (i + 1) * cw, top: y, ref: y }; groups.push(cur); }
  });
  // Slivers join the neighbour nearest in height.
  for (let k = 0; k < groups.length; k += 1) {
    const q = groups[k]; if (q.x1 - q.x0 >= 10 || groups.length < 2) continue;
    const a = groups[k - 1], b = groups[k + 1];
    const into = !a ? b : !b ? a : Math.abs(a.top - q.top) <= Math.abs(b.top - q.top) ? a : b;
    if (into === a && a.x1 >= q.x0 - 0.5) a.x1 = q.x1; else if (into === b && b.x0 <= q.x1 + 0.5) b.x0 = q.x0; else continue;
    groups.splice(k, 1); k -= 1;
  }
  // (cut: where the picture stretches down to its base, if it has to: below its lowest step, so the whole body
  // stretches a little rather than its last row stretching into streaks)
  const first = { sprite: { n, x, y: ay, w, h, ext: o.ext, flip: !!o.flip, cut: Math.min(0.9, Math.max(0.3, Math.max(...real) + 0.03)) } };
  groups.forEach((q, i) => {
    const p = { x: Math.round(q.x0), w: Math.max(4, Math.round(q.x1) - Math.round(q.x0)), top: q.top, bottom, ...base };
    if (i === 0) Object.assign(p, first); else { p.spritePart = true; if (base.alarm) p.alarmOf = list[list.length - i]; }
    list.push(p);
  });
}
// A tree (Level 4's campus): the kit picture at its own shape, standing on the grass, its leaves and branches the hook
// target: touch anywhere on it (nothing to stand on or bump into). n: tree-1..3; x: the trunk; h: its height. The
// hook box is the picture's leafy part (10-90% across, 5-68% down: down to the side branch). [w, h, trunk across].
const TREE_PIC = { 'tree-1': [780, 891, 0.418], 'tree-2': [780, 1013, 0.301], 'tree-3': [780, 1016, 0.362] };
function tree(list, n, x, h, flip = false, base = -90) {
  const [pw, ph, tf] = TREE_PIC[n], w = (h * pw) / ph, left = x - (flip ? 1 - tf : tf) * w, top = base - h;
  list.push({ x: Math.round(left + 0.1 * w), y: Math.round(top + 0.05 * h), w: Math.round(0.8 * w), h: Math.round(0.63 * h), kind: 'canopy', canopy: true, tree: { n, x: left, y: top, w, h, flip } });
}
// A tree centred over a spot (its leaves around x), for trees that replace an old hook point.
function treeOver(list, n, cx, h, flip = false) { const [pw, ph, tf] = TREE_PIC[n], w = (h * pw) / ph; tree(list, n, cx + ((flip ? 1 - tf : tf) - 0.5) * w, h, flip); }
const roof = (x, w, top, kind = 'brick') => ({ x, w, top, kind });
const post = (x, top, w = 14) => ({ x: x - w / 2, y: top, w, h: deep - top, post: true, kind: 'pole' });
const base = (extra) => ({
  props: [], scenery: [], cover: [], drones: [], blocks: [], swimTime: Infinity,
  water: { y: 0, surges: [] }, zones: [], backs: [], labels: [], ...extra,
});

// Drone test: three lanes, one way each to deal with a drone. 1.2 s in
// the light and she's caught and sent back to her last restart point.
//   1 read the sweep: a drone over a two-pole swing
//   2 hide: a long roof with a water tank to stand under (cover)
//   3 hook it: a low drone over a gap; hooked, it drops into the water
// Drone difficulty presets (settings in docs/design.md).
const DRONE_LEVELS = {
  easy: {},
  medium: { damage: 0.34, every: 0.65, aim2: 0.4, spread: 0.03, spot: 0.9, cone: 380, width: 0.36, hear: 1.25, searchTime: 5.5, sweepRate: 1.15, speed: 75 },
  hard: { damage: 0.5, every: 0.5, aim2: 0.9, spread: 0.01, shotSpeed: 650, spot: 0.6, cone: 450, width: 0.42, edge: 0.85, hear: 1.5, searchTime: 7, sweepRate: 1.4, speed: 90 },
};
function drones(level = 'easy') {
  const k = DRONE_LEVELS[level];
  const platforms = [roof(-240, 440, -120), roof(1100, 220, -120), roof(1500, 620, -120, 'concrete'), roof(2700, 260, -120)];
  const blocks = [post(500, -440), post(820, -440), { x: 1760, y: -210, w: 90, h: 40, kind: 'tank' },
    { x: 1767, y: -170, w: 6, h: 50, kind: 'leg', deco: true }, { x: 1837, y: -170, w: 6, h: 50, kind: 'leg', deco: true }];
  return base({ name: `Drones: ${level}`, hint: 'White light: patrolling. Yellow ?: it\u2019s looking. Red !: it shoots. Hide under cover, stay quiet, or hook it to knock its light out.', length: 3100,
    start: { x: 60, y: -120 }, platforms, blocks,
    cover: [{ x: 1760, y: -210, w: 90, h: 40 }],
    drones: [{ x0: 420, x1: 900, y: -400 }, { x0: 1520, x1: 2100, y: -400 }, { x0: 2250, x1: 2550, y: -330 }].map((d) => ({ ...d, ...k })),
    labels: [{ x: 660, y: 34, text: 'read the sweep' }, { x: 1810, y: 34, text: 'hide under the tank' }, { x: 2400, y: 34, text: 'hook it: its light goes out' }],
    route: [[60, -142], [1210, -142], [1600, -142], [2810, -142]], survivor: { x: 2900, y: -120 }, endText: 'Fun or not? Tell Claude.' });
}

// Crawl and climb-down test: start on a tall building, double-tap ▼ to
// lower herself onto its front and climb down; swim over, climb onto a low
// roof, and crawl (hold ▼, then ◀ ▶) under an awning a drone can't see under.
function crawl() {
  const platforms = [roof(-240, 540, -320, 'concrete'), roof(420, 760, -100, 'brick'), roof(1300, 300, -140, 'plaster')];
  const awning = { x: 640, y: -170, w: 320, h: 44, kind: 'awning' };   // its underside 26 above the roof: crawl, don't walk
  return base({ name: 'Crawl & climb down', hint: 'Double-tap \u25bc on a roof to climb down its front. Hold \u25bc to get low, \u25c0 \u25b6 to crawl.', length: 1700,
    start: { x: 100, y: -320 }, platforms, blocks: [awning], cover: [{ x: 640, y: -170, w: 320, h: 44 }],
    drones: [{ x0: 560, x1: 1060, y: -460 }],
    labels: [{ x: 160, y: -200, text: 'double-tap \u25bc' }, { x: 800, y: -60, text: 'crawl under' }],
    route: [[290, -60], [500, -122], [800, -110], [1450, -162]], survivor: { x: 1480, y: -140 }, endText: 'Crawl and climb down: right or not? Tell Claude.' });
}

// Stairstep layout from beats, in units of R (the rulebook in
// docs/design.md). Every roof is higher than the last; each surge raises
// the water to just under the roof she has left.
//   swing: gap 1.3 R, pole 0.4 of the way across, 0.45 R above the higher roof; steps up 0.15 R
//     (tested: a shallower swing from a nearer pole carries her up onto the higher roof)
//   climb: a 0.5 R hop to a building 0.4 R higher (its wall is the climb)
//   glide: a sling pole 0.55 R above the roof, then 1.9 R of open water;
//          lands 0.07 R higher than the roof before the sling
function stairs(beats, { R = 550, start = -120, rate = 24, name, hint, endText } = {}) {
  const r = (k) => Math.round(k * R);
  const platforms = [roof(-240, 440, start)], blocks = [], route = [[60, start - H]], surges = [], cover = [], drones = [], labels = [];
  let x = 200, top = start, i = 0;
  const kinds = ['brick', 'plaster', 'concrete'];
  const step = (nx, ntop, w = r(0.4)) => {
    surges.push({ when: { x: x + 40 }, to: top + 30, rate });   // leaving this roof: water up to just under it
    platforms.push(roof(nx, w, ntop, kinds[++i % 3]));
    route.push([nx + w / 2, ntop - H]);
    x = nx + w; top = ntop;
  };
  for (const beat of beats) {
    if (beat === 'swing') {
      const ntop = top - r(0.15), px = x + r(0.52);
      blocks.push(post(px, Math.min(top, ntop) - r(0.45)));
      route.push([px, ntop - r(0.3)]);
      step(x + r(1.3), ntop);
    } else if (beat === 'climb') {
      route.push([x + r(0.5) - 20, top - r(0.2)]);
      step(x + r(0.5), top - r(0.4));
    } else if (beat === 'crawl' || beat === 'crawlhigh') {
      // A swing onto a long roof a drone sweeps, with an awning to crawl under
      // (its underside 26 above the roof: too low to walk under, and the
      // drone can't see under it).
      const ntop = top - r(0.15), px = x + r(0.52), nx = x + r(1.3), w = r(1.3);
      blocks.push(post(px, Math.min(top, ntop) - r(0.45)));
      route.push([px, ntop - r(0.3)]);
      const ax = nx + r(0.4), aw = r(0.55), aw0 = { x: ax, y: ntop - 70, w: aw, h: 44 };
      blocks.push({ ...aw0, kind: 'awning' }); cover.push(aw0);
      drones.push(beat === 'crawlhigh' ? { x0: nx + 40, x1: nx + w - 40, y: ntop - 600, cone: 760 } : { x0: nx + 40, x1: nx + w - 40, y: ntop - 280 });   // high: out of the hook's reach, hide or nothing
      labels.push({ x: ax + aw / 2, y: ntop + 34, text: 'crawl under' });
      step(nx, ntop, w);
    } else if (beat === 'glide') {
      const px = x + r(0.2), ptop = top - r(0.55);
      blocks.push({ ...post(px, ptop), glide: true });   // the red pennant: sling up here, then the parasol
      route.push([px, ptop + 80], [px + r(1), ptop + r(0.3)]);
      step(px + r(1.9), top - r(0.07));
    }
  }
  return base({ name, hint, endText, length: x + 300, start: { x: 60, y: start }, platforms, blocks, route, cover, drones, labels,
    survivor: { x: x - 60, y: top }, water: { y: 0, surges } });
}

// First room built from the rulebook: swing (introduce), climb (change of
// pace), glide (twist), swing chain at height (resolve), stairstepping up
// with the water rising behind her at 24 px/s.
// Level 4 (Law's): the water rises, first exploration. Out from the tower
// along a street under freezing water to the university. Grey boxes at
// full size for timing: quiet stretches (wading, cars, lamp swings) with the
// action cutting through (the drone scene, sneaking, the truck, searches).
// Sections are named in the readout so recordings show the time each takes.
// The first hook: short and slow, one swing at a time, no hauling up
// buildings, no parasol (c.tune).
// Level 4's live-wire swing course (tuned by simulation: tests/campus.test.mjs).
const WIRE_BRANCHES = [[32980, -390], [33480, -400], [34020, -400]];
const WIRE_POSTS = [[33240, -170], [33780, -190]];
const WIRE_END = 34200;
function level4() {
  const P_ = [], B = [], cover = [], drones = [], backs = [], zones = [], route = [];
  const ROAD = 14;   // the road, just under the surface: she wades
  const road = (x0, x1) => P_.push({ x: x0, w: x1 - x0, top: ROAD, bottom: 40, kind: 'road' });
  const car = (x, van, alarm) => artSteps(P_, van ? 'van-1' : ['car-1', 'car-2', 'car-3'][Math.floor(x / 10) % 3], x, van ? 150 : 120, van ? -36 : -24, ROAD, { kind: 'car', ...(alarm ? { alarm: true } : {}) });   // alarm: blinks; stand on it and it wails
  const lamp = (x, top = -280) => B.push(post(x, top, 10));
  const ladder = (x, top) => B.push({ ...post(x, top, 12), kind: 'ladder', noHook: true });   // climbed (▲), never hooked
  const glass = [];   // broken glass on the road: walking crunches, crawling is quiet
  const awning = (x, w = 160, base = ROAD) => { const a = { x, y: base - 26 - 44, w, h: 44 }; B.push({ ...a, kind: 'awning' }); cover.push(a); };
  const bld = (x, w, top, kind = 'brick', bottom) => P_.push({ x, w, top, kind, ...(bottom !== undefined ? { bottom } : {}) });
  // Swing, land, swing: a landing spot 120–360 past each lamp (where the soft swing comes down); lamps 220 past each spot.
  const hop = (lampXs) => lampXs.forEach((x, i) => { lamp(x); artSteps(P_, 'landing-busroof', x + 120, 240, [-18, -30, -40][i % 3], 60, { kind: 'car' }, { ext: 60 }); });
  const med = { damage: 0.34, every: 0.65, aim2: 0.4, spread: 0.03, spot: 0.9, cone: 380, width: 0.36, hear: 1.25, searchTime: 5.5, sweepRate: 1.15, speed: 75 };
  const LEN = 37900;
  // Street buildings behind (not solid): the street's walls, for scale.
  let bx = -200, k = 7;
  while (bx < LEN) { k = (k * 9301 + 49297) % 233280; const w = 220 + (k % 5) * 70, h = 280 + (k % 7) * 70; backs.push({ x: bx, y: ROAD - h, w, h, street: true }); bx += w + 30 + (k % 3) * 40; }
  backs.unshift({ x: -760, y: -1500, w: 520, h: 1500 + ROAD, street: true, art: 'tower' });   // the tower

  // A (0): out of the tower, along the street (quiet).
  P_.push({ x: -300, w: 440, top: -40, kind: 'concrete' });
  road(140, 3700);
  [420, [800, 1], 1150, [1600, 1], 1950, 2350, [2800, 1], 3200, 3530].forEach((c) => (Array.isArray(c) ? car(c[0], true) : car(c)));
  zones.push({ x0: 1500, x1: 2250, y0: -1200, y1: 200, lead: 300 });   // a long look down the street (starts pulling back 300 before)
  // B (3700): the road dips under: lamp, landing spot, lamp.
  hop([3870, 4450, 5030, 5610, 6190]);
  // C (6560): the road again, low route (cars) or high route (shop roofs).
  road(6560, 10500);
  car(6900); car(7300, true); car(8150); car(8800, true);
  bld(7600, 300, -150, 'plaster'); ladder(7590, -160);   // (in front of its wall, reachable from the road) bld(7970, 330, -160, 'brick'); lamp(7450, -330); lamp(8500, -330);
  // C2 (9060): a dead end. A fire truck at the raised building's near end has its ladder down, and its
  // control needs the key. The road runs on under the building and ends in rubble; the key is in the last
  // car there (with the first collectible). Back to the truck, raise the ladder, up (▲ or hook its top),
  // across the roof, down the steps on the far side.
  bld(9180, 1300, -320, 'brick', -70); Object.assign(P_[P_.length - 1], { wall: true, art: 'garage-building' }); cover.push({ x: 9180, y: -320, w: 1300, h: 250, shade: true });   // over a parking garage: the road runs into it (the drones can't see in); a real wall, no jumping in front of it
  B.push({ x: 10400, y: -70, w: 80, h: 200, kind: 'rubble', surf: 'nohook', opaque: true });   // the dead end
  artSteps(P_, 'firetruck', 8920, 245, -60, ROAD, { kind: 'firetruck' });   // parked nose-in to the building
  B.push({ ...post(9174, -110, 12), kind: 'ladder', noHook: true, hideIf: 'firetruck' });       // the ladder lying down on the truck
  B.push({ ...post(9174, -320, 12), kind: 'ladder', noHook: true, showIf: 'firetruck', raiseFrom: -110, raiseTime: 2.4 });   // raised (slowly): up to the roof, and back down it with ▼
  const levers = [{ x: 8945, y: -60 - 22, id: 'firetruck', requires: 'truckkey', lockedText: 'needs the key' }];   // the ladder control, at the back of the truck
  const items = [{ x: 10350, y: -24 - 22, id: 'truckkey' }];                       // the truck's key, in the last car at the rubble
  car(9700); car(10260);   // dry spots under there: the dead end costs heat, it doesn't kill
  const collectibles = [{ x: 10290, y: -24 - 22, id: 'l4-deadend' }];   // the first: at the dead end, on the last car before the rubble (teaches the idea)
  bld(10480, 160, -200, 'concrete'); bld(10640, 160, -80, 'concrete');           // steps down the far side
  // D (10900): a bus shelter to stop on; from it she sees the drone kill someone in the street.
  road(10500, 16900);
  artSteps(P_, 'shelter', 10900, 170, -95, ROAD, { kind: 'shelter' }, { ext: ROAD });
  zones.push({ x0: 10880, x1: 11550, y0: -900, y1: 200 });   // watching from the shelter: framed on the street ahead
  const scenes = [{ at: 10950, drone: 0, npc: { x: 11530, y: ROAD } }];
  drones.push({ x0: 11850, x1: 13050, y: -330, startX: 11470 });   // already hovering over the person when she arrives
  // E (11450): sneaking along the street under two drones: awnings to hide under, cars to warm up on.
  [11950, 12450, 12950, 13450, 13950].forEach((x) => awning(x));
  [12250, 12750, 13250, 13750, 14250].forEach((x) => car(x, false, x === 12750));
  drones.push({ x0: 13250, x1: 14550, y: -330 });
  // E2 (14650): a stalled bus across the intersection under a slow, wide-sweeping drone.
  // Over the bus in the dark (time the sweep), or swing over it from the lamp.
  awning(14800); lamp(14840, -300); lamp(14950, -330); glass.push({ x0: 14650, x1: 14790 });   // (14840: swing over the glass, far enough from the sleeper that the clank doesn't carry)
  drones.push({ x0: 14520, x1: 14521, y: -200, asleep: true });   // parked before the glass, light off: crunch the glass and it wakes; swing over it from the lamp and it sleeps on
  artSteps(P_, 'bus', 15150, 380, -70, ROAD, { kind: 'bus' });
  awning(15700); car(15900, false, true);
  drones.push({ x0: 14750, x1: 16050, y: -340, width: 0.4, sweepRate: 0.7, speed: 45 });
  // F (16150): the truck under a collapsed overpass: crawl under through the cold water. The only way.
  { const t = { x: 16200, y: ROAD - 26 - 110, w: 280, h: 110 }; B.push({ ...t, kind: 'truck' }); cover.push(t); }
  B.push({ x: 16150, y: -1400, w: 380, h: 1400 + ROAD - 26 - 110, kind: 'overpass', surf: 'nohook', opaque: true });
  P_.push({ x: 16600, w: 150, top: -40, bottom: ROAD, kind: 'concrete' });   // a dry step to warm up on
  // H (16950): the street is blocked: up a building front, across the roofs, swing down.
  bld(16950, 600, -360, 'brick'); ladder(16965, -370); bld(17650, 400, -300, 'plaster'); lamp(18300, -520);
  // I (18450): two drones searching: noise matters, stay low.
  road(18450, 21550);
  [18850, 19450].forEach((x) => awning(x));   // cover in the first half only
  [19150, 19750, 20350, 20950].forEach((x) => car(x, false, x === 19750)); glass.push({ x0: 19900, x1: 20040 });
  drones.push({ x0: 18750, x1: 19950, y: -330, ...med }, { x0: 19900, x1: 19901, y: -250, asleep: true });   // and one parked by the alarm car
  // I2 (20000): open ground, no cover: hook the drones to knock their lights out, and run.
  drones.push({ x0: 20050, x1: 21250, y: -300, ...med }, { x0: 20700, x1: 21450, y: -290, ...med });
  // The end of the street: a wreck across it with its alarm armed. No way round it and no way over it quietly:
  // it goes off, and every drone for a long way comes. Run for the square and lose them under its arcades.
  artSteps(P_, 'van-1', 21180, 210, -40, ROAD, { kind: 'car', alarm: 'any', alarmR: 1700, alarmFor: 9 });
  // Q (21550): a cold square, two ways across. Above, a safe route over the rooftops (climb the first
  // building's front; the middle ones are glass: no climbing). Below, one long swim (just enough heat)
  // to the second collectible on a safe spot, then climb the brick building behind it back up.
  P_.push({ x: 21400, w: 150, top: -40, bottom: ROAD, kind: 'concrete' });   // a dry step: start the swim warm
  bld(21600, 330, -250, 'brick'); ladder(21615, -260);                      // one level roofline: the safe way (up the ladder)
  cover.push({ x: 21600, y: -250, w: 960, h: 190, shade: true });             // the square's arcades over the water: down there the drones lose her
  P_.push({ x: 21930, w: 300, top: -250, kind: 'glass', surf: 'nohook' });
  bld(22230, 330, -250, 'brick');
  P_.push({ x: 22560, w: 200, top: -250, kind: 'glass', surf: 'nohook' });
  bld(22800, 280, -130, 'concrete'); bld(23080, 200, -40, 'concrete');       // steps down to the intersection
  artSteps(P_, 'car-2', 22620, 110, -40, 40, { kind: 'car' }, { ext: 40 });         // a sunken car: from the safe spot, swim on, climb onto it, jump to the steps
  artSteps(P_, 'bench', 22230, 100, -20, 40, { kind: 'bench' });       // the safe spot at the end of the swim
  // J (23280): a wide flooded intersection: lamp, landing spot, lamp.
  hop([23500, 24080, 24660, 25240, 25820]);
  // The second (for the collectors): at the end of the long swim under the square's rooftops.
  collectibles.push({ x: 22280, y: -20 - 22, id: 'l4-swim' });
  // K (26180): the campus wall. Brick, an iron fence on top, a locked gate: the city ends here.
  // The way in: a box truck parked by the gate; up onto its roof, hook the big tree inside the wall and swing across.
  road(26180, 27080);
  artSteps(P_, 'boxtruck', 26760, 260, ROAD - 94, ROAD, { kind: 'truck' }, { flip: true, tol: 5 });   // a box truck parked by the gate, cab to the wall: climb onto its roof, hook the big tree
  // The wall by the gate: a brick gatehouse 100 wide, its roof the top of the wall (a let-go that drifts back still lands on it;
  // a running jump from the bus can't reach it: the swing is the way). Down into the water: no way under. Swinging, she passes
  // in front of it like any building. Tuned by simulation (tests/level4.test.mjs): from the bus roof, hook the branch, hold
  // toward the wall, let go: in about 3 of 4 times across every start and hold time.
  // A real wall: walking, jumping or swimming she can't pass it (no way under to the campus); only swinging she passes in front.
  P_.push({ x: 27060, w: 100, top: -160, bottom: 40, kind: 'campuswall', surf: 'nohook', soft: true, wall: true, ropePass: true });   // (soft: a let-go at the top of the swing rises ~480 px and can drift back onto it)
  tree(B, 'tree-2', 27220, 600, true);   // the big tree just inside the wall, leaning out over it: hook its leaves from the bus
  // L (27100): the campus. The lawn over the culvert (its underside at the water), the pool, the quad.
  P_.push({ x: 27160, w: 840, top: -90, bottom: 40, kind: 'lawn', soft: true });   // the lawn inside the wall, soft: a swing over the wall comes down here from up to ~550 px (tested), and the best launches mustn't kill her (no drain under it any more: over the wall is the way in)
  // The campus walk is long and quiet: dry at last, the camera closes in on her (the opposite of the street's opening wide look).
  // Then the grounds still running on their own: sprinklers on timers (cold spray drains heat; their hiss covers noise; dry
  // under the covered walkway), one drone, and a power line down across the wet grass, live: swing over it from the tree.
  P_.push({ x: 28000, w: 8040, top: -90, kind: 'lawn' });                         // the quad (on under the lab hall's arch)
  zones.push({ x0: 27780, x1: 29850, y0: -2000, y1: 400, zoom: 1.45 });          // close in: the walk
  P_.push({ x: 28240, w: 70, top: -150, bottom: -90, kind: 'plinth' });           // a statue on a plinth
  [27900, 28420, 28800, 29250, 29650].forEach((x, i) => treeOver(B, `tree-${(i % 3) + 1}`, x, 480, i % 2 === 1));   // trees (the walk)
  // Five sprinklers, running most of the time (70/30), staggered: the dry moments and the covered walkway are the way through.
  const SPR = [30100, 30620, 31140, 31660, 32180];
  const sprinklers = SPR.map((x, i) => ({ x, y: -90, r: 120, h: 150, on: 2.94, off: 1.26, phase: i * 1.7 }));
  [30360, 30880, 31400, 31920].forEach((x) => awning(x - 75, 150, -90));          // the covered walkway: dry, and out of the light
  SPR.forEach((x, i) => treeOver(B, `tree-${((i + 1) % 3) + 1}`, x, 520, i % 2 === 0));   // trees over the sprinklers
  drones.push({ x0: 30000, x1: 32300, y: -400, ...med });
  drones.push({ x0: 30620, x1: 30621, y: -400, asleep: true }, { x0: 31660, x1: 31661, y: -400, asleep: true });   // two asleep in the trees: the sprinklers' hiss covers her, until they pause
  // The downed line: the grass is wet and live a long way. Across it: swing from a tree, land on a post, hook the next tree.
  const WX0 = 32800, WX1 = WIRE_END;
  const wires = [{ x0: WX0, x1: WX1, y: -90, back: { x: WX0 - 90, y: -112 } }];
  WIRE_BRANCHES.forEach(([x], i) => treeOver(B, `tree-${(i % 3) + 1}`, x, 560, i === 1));   // (their leaves cover where the old branches were)
  WIRE_POSTS.forEach(([x, top]) => P_.push({ x: x - 65, w: 130, top, bottom: -90, kind: 'post' }));   // (130 wide: the trees are hooked anywhere now, so where she comes down varies more)
  // A broken wall of rubble before the lab: short jumps catch each edge and she pulls herself up; over the top and down.
  [[34600, 130, -190, 'rubble-3'], [34730, 120, -290, 'rubble-4'], [34850, 150, -390, 'rubble-5'], [35000, 110, -260, 'rubble-2'], [35110, 100, -170, 'rubble-1']].forEach(([x, w, top, n]) => artSteps(P_, n, x - 8, w + 16, top, -90, { kind: 'rubble' }, { fit: true, tol: 6, ext: -90 }));
  P_.push({ x: 35500, w: 420, top: -420, bottom: -150, kind: 'hall' });           // the lab hall, raised over an archway
  cover.push({ x: 35500, y: -420, w: 420, h: 270, shade: true });                 // under the arch the drones can't see or shoot her
  // The lab's doors, at the back of the arch: chained shut. ▲ at them: locked. (Somewhere to come back to.)
  levers.push({ id: 'labdoor', x: 35740, y: -112, kind: 'door', press: true, requires: 'labkey', lockedText: 'locked' });
  // The clock tower, on the lab hall's roof by the boathouse. No ladder: from the boathouse roof, hook the flagpole on
  // top and swing up onto it. The top: the whole city.
  P_.push({ x: 35800, w: 110, top: -780, bottom: -420, kind: 'clocktower' });   // as tall as the rope reaches from the boathouse, with a little room
  B.push({ ...post(35855, -880, 8), kind: 'flagpole', h: 100 });                 // the flagpole: hook it
  zones.push({ x0: 35780, x1: 35930, y0: -1230, y1: 70, onY: -795, scale: 0.42 });   // up top: a long look over everything
  // M (35940): the rescue. He's at the lab's door; found, he follows. The boathouse is tall: ▲ beside him and he
  // lifts her to the ladder hanging off its wall; she climbs it, and at the top lowers it for him.
  // Down the sheds on the far side to the dock and the boat: get the engine going (wipe the plug, prime the bulb, pull the cord).
  P_.push({ x: 36040, w: 400, top: -520, kind: 'boathouse', wall: true });   // a real wall: no jumping in front of it (boost up)
  B.push({ x: 36026, y: -530, w: 12, h: 330, post: true, kind: 'ladder', noHook: true, id: 'bhladder' });   // hangs out of reach until lowered
  artSteps(P_, 'shed-2', 36440, 90, -340, -20, { kind: 'shed' }, { ext: -20, tol: 6 });           // down the far side: sheds, a step at a time
  artSteps(P_, 'shed-1', 36530, 90, -170, -20, { kind: 'shed' }, { ext: -20, tol: 6 });
  P_.push({ x: 36620, w: 300, top: -20, bottom: 40, kind: 'dock' });
  P_.push({ x: 36940, w: 170, top: -8, bottom: 40, kind: 'boat' });
  // The last find: out past the boat in the open water, seen only while swimming. There and back takes nearly all her heat.
  collectibles.push({ x: 37465, y: 12, id: 'l4-out', swim: true });

  // Sections: [from x, name, where to start it (x, the top she stands on), dev checkpoint label]. The readout names
  // every section; the dev bar shows only the few with a label.
  const sections = [[-300, 'A street', 60, -40, 'Start'], [3700, 'B lamp swings', 3620, -24], [6560, 'C low or high', 6620, ROAD], [9060, 'C2 parking garage', 9000, -60, 'Garage'],
    [10880, 'D the drone', 10985, -95, 'Drone'], [11450, 'E sneak', 11520, ROAD], [14650, 'E2 bus', 14600, ROAD], [16150, 'F truck', 16100, ROAD],
    [16900, 'H blocked street', 16675, -40], [18450, 'I search', 18520, ROAD], [20000, 'I2 open ground', 19960, ROAD], [21550, 'Q cold square', 21475, -40, 'Cold square'],
    [23280, 'J intersection', 23180, -40], [26180, 'K campus wall', 26300, ROAD, 'Campus'], [27100, 'L campus', 27680, -30], [29900, 'L2 the grounds', 29850, -90], [32550, 'L3 the live wire', 32680, -90], [34300, 'L4 the broken wall', 34400, -90], [35920, 'M the rescue', 35640, -90, 'Rescue']];
  [[60, -62], [2000, -46], [4110, -40], [5270, -40], [6430, -40], [9800, -342], [10985, -117], [16675, -62], [17250, -382], [17850, -322], [21760, -262], [22400, -272], [23200, -62], [24200, -52], [26100, -52], [26880, -95], [27665, -52], [28300, -112], [29850, -112], [33280, -112], [36240, -542], [36670, -42]].forEach((r) => route.push(r));
  return base({ name: 'Level 4', hint: 'Level 4 blockout. The readout shows the section and the time.', endText: 'Home by boat. Level 4 done. How long did it take, and what dragged?',
    hookFrom: 3850,   // nothing before the first lamp can be hooked (aim at it from anywhere)
    // Control hints, projected onto the background like the talk lines; gone once the move's been done.
    hints: [{ x0: 3250, x1: 3900, at: [3640, -200], until: 'attach', lines: ['Touch the pole and hold to swing', 'lift your finger to let go'] },
      { x0: 4150, x1: 4560, at: [4180, -215], lines: ['Use the left and right arrows while on the rope', 'or in the air for extra control'] },
      { x0: 8700, x1: 9180, at: [9060, -180], until: 'ladderon', delay: 30, lines: ['▼ beside the ladder to climb down it'] }],   // (the ladder hint: only after 30 s of looking round here)
    tune: { climbFronts: false, maxRope: 380, swingAssist: 120, pump: 380, launch: 280, releaseBoost: 0.98, releaseForward: 40, releaseLift: 40, maxSpeed: 750, oneHook: true, parasolOn: false, hookBuildings: false },
    hero3d: true,   // the 3D-rendered hero and scientist (the drones are 3D everywhere)
    kit: '../art/level4/kit',   // Law's painted kit over the blockout (street, square, campus, lab, boathouse)
    backdrop: { src: '../art/level4/street-petrol.jpg', par: 0.06, until: 27100, fade: 1400, fog: 'rgb(24,60,66)' },   // Law's petrol painting: the city behind the street (gone by the campus wall)
    backdrop2: { src: '../art/level4/campus-backdrop.jpg', par: 0.05, from: 25900, fade: 1300, fog: 'rgb(43,103,113)' },   // Law's campus painting, from the campus wall on
    length: LEN, start: { x: 140, y: -40 }, platforms: P_, blocks: B, cover, drones, backs, zones, route, scenes, sections, collectibles, levers, items, glass,
    trees: B.filter((b) => b.tree).map((b) => ({ x: b.tree.x + b.tree.w * (b.tree.flip ? 1 - TREE_PIC[b.tree.n][2] : TREE_PIC[b.tree.n][2]), top: b.tree.y + b.tree.h * 0.3 })),   // (for the plain drawing, without the kit)
    sprinklers, wires,
    // Spoken lines, projected onto the walls behind them (Law writes every line: these are empty slots for his words).
    //   meet: when she finds him; the camera closes right in and she can't move until the last line.
    //   boost: the first time they're at the boathouse wall together (a new move, so he says it; then a control hint).
    talks: [
      { id: 'meet', on: 'friend', lock: true, zoom: 2.6, lines: [{ who: 'friend', text: null }, { who: 'hero', text: null }, { who: 'friend', text: null }, { who: 'hero', text: null }] },
      { id: 'engine', lock: true, zoom: 2.2, then: 'engine1', lines: [{ who: 'friend', text: null }, { who: 'friend', text: null }] },   // the plug, then the primer
      { id: 'pull', lock: true, zoom: 2.2, then: 'engine2', lines: [{ who: 'friend', text: null }] },                                    // the cord
      { id: 'boost', near: 36000, lines: [{ who: 'friend', text: null }], hint: '▲ beside him for a boost', hintUntil: 'boost' },
    ],
    friend: { x: 35580, y: -90 }, boost: { x: 36000, dir: 1, ladder: 'bhladder' }, ropeDown: { x: 36065, top: -520, bottom: -90, ladder: 'bhladder' }, boat: { x: 37020 }, gasCan: { x: 36650, y: -20, pourX: 36895 },
    survivor: { x: 999999, y: 0 } });   // (the level ends when the boat's engine catches)
}

// Tutorial: every skill three times, in order, the first time with a
// how-to label: jump · hook a roof, climb down, cold water, climb a front,
// crawl, slide (three rounds) · swing · parasol (short, longer, rulebook) ·
// roll · drones (hide, hook, sneak) · rising water to the survivor.
// Rulebook spacing (R = 550) for swings, glides and the final climbs.
function tutorial() {
  const R = 550, r = (k) => Math.round(k * R);
  const P_ = [], B = [], L = [], cover = [], drones = [], surges = [], route = [];
  const kinds = ['brick', 'plaster', 'concrete'];
  let x = 0, top = -120, n = 0;
  const lab = (lx, ly, text) => L.push({ x: lx, y: ly, text });
  const add = (rx, w, t) => { P_.push(roof(rx, w, t, kinds[n++ % 3])); route.push([rx + w / 2, t - H]); x = rx + w; top = t; };
  const awning = (ax, w) => { B.push({ x: ax, y: top - 70, w, h: 44, kind: 'awning' }); };

  // Jumps: three gaps, wider each time.
  add(-240, 640, -120); lab(60, -70, '\u25c0 \u25b6 run');
  [60, 75, 90].forEach((gap, i) => { if (!i) lab(x + gap / 2, top - 110, 'jump the gaps'); add(x + gap, 260, -120); });

  // Three rounds: hook a roof (it pulls her up), climb down its front into
  // cold water, swim, climb the next building's front, crawl, slide.
  for (let i = 0; i < 3; i++) {
    const ex = x + 200, et = top - 180;
    if (!i) lab(x + 100, top - 220, 'hook a roof: it pulls you up');
    add(ex, 260, et);
    if (!i) { lab(ex + 130, et + 50, 'double-tap \u25bc: climb down'); lab(ex + 130, et + 150, '\u25bc down \u00b7 jump to let go'); lab(x + 120, 34, 'cold water drains your heat'); }
    const fx = x + 240;
    add(fx, 760, -200);
    if (!i) lab(fx + 100, -110, '\u25b2 grab \u00b7 \u25c0 \u25b6 shimmy \u00b7 \u25b2 climb');
    awning(fx + 180, 160); awning(fx + 540, 140);
    if (!i) { lab(fx + 260, -150, 'hold \u25bc \u00b7 \u25c0 \u25b6 crawl'); lab(fx + 610, -150, 'run, then \u25bc: slide'); }
  }

  // Three swings (gap 1.3 R, pole 0.52 R in, 0.45 R above the higher roof, up 0.15 R).
  for (let i = 0; i < 3; i++) {
    const nt = top - r(0.15), px = x + r(0.52);
    B.push(post(px, Math.min(top, nt) - r(0.45)));
    if (!i) lab(px, top - 130, 'hook the pole \u00b7 hold to swing \u00b7 let go to fly');
    add(x + r(1.3), 220, nt);
  }

  // Three glides from sling poles (red pennant): short, longer, the rulebook's 1.9 R.
  [1.2, 1.5, 1.9].forEach((d, i) => {
    const px = x + r(0.2), pt = top - r(0.55);
    B.push({ ...post(px, pt), glide: true });
    if (!i) { lab(px + 60, top - 180, 'swing up \u00b7 hold jump: parasol'); lab(px + r(d) / 2, top - 120, '\u25c0 \u25b6 steer'); }
    add(px + r(d), i < 2 ? 300 : 220, top - r(0.07));
  });

  // Three drops: hold ▼ as she lands to roll.
  [190, 190, 0].forEach((drop, i) => {
    const t = drop ? top + drop : -60;
    if (!i) lab(x + 30, top - 90, 'hold \u25bc as you land: roll (quiet)');
    add(x + 60, 300, t);
  });

  // Drones: hide under cover; hook one; sneak past one (stay low, stay quiet).
  {
    const rx = x + 90; add(rx, 900, -60);
    const tx = rx + 520;
    B.push({ x: tx, y: top - 90, w: 90, h: 40, kind: 'tank' }, { x: tx + 7, y: top - 50, w: 6, h: 50, kind: 'leg', deco: true }, { x: tx + 77, y: top - 50, w: 6, h: 50, kind: 'leg', deco: true });
    cover.push({ x: tx, y: top - 90, w: 90, h: 40 });
    drones.push({ x0: rx + 320, x1: rx + 820, y: top - 280 });
    lab(tx + 45, top - 140, 'hide under cover'); lab(rx + 450, 34, 'white: patrolling \u00b7 yellow ?: looking \u00b7 red !: shooting');
    const hx = x + 90; add(hx, 330, -60);
    drones.push({ x0: hx, x1: hx + 300, y: top - 240 });
    lab(hx + 165, 34, 'hook a drone: its light goes out');
    const sx = x + 90; add(sx, 900, -60);
    awning(sx + 300, 300); cover.push({ x: sx + 300, y: top - 70, w: 300, h: 44 });
    drones.push({ x0: sx + 200, x1: sx + 700, y: top - 280 });
    lab(sx + 450, 34, 'stay low, stay quiet');
  }

  // Rising water: climb, swing, climb (each surge brings the water up under the roof she left).
  lab(x - 120, top - 120, 'the water is rising: go up');
  const rise = (nx, nt, w = r(0.4)) => { surges.push({ when: { x: x + 40 }, to: top + 30, rate: 24 }); add(nx, w, nt); };
  rise(x + r(0.5), top - r(0.4));
  { const nt = top - r(0.15), px = x + r(0.52); B.push(post(px, Math.min(top, nt) - r(0.45))); rise(x + r(1.3), nt); }
  rise(x + r(0.5), top - r(0.4), 300);

  return base({ name: 'Tutorial', hint: 'Every skill three times. Follow the labels.', endText: 'Tutorial done. What was unclear?',
    length: x + 300, start: { x: 60, y: -120 }, platforms: P_, blocks: B, labels: L, cover, drones, route,
    survivor: { x: x - 80, y: top }, water: { y: 0, surges } });
}

// Everything so far in one stairstep run: swing, climb a building's front,
// crawl under a drone, glide.
function run() {
  return stairs(['swing', 'swing', 'climb', 'crawl', 'glide', 'swing', 'climb', 'swing', 'crawlhigh', 'swing'],
    { name: 'Full run', hint: 'Every roof is higher and the water follows you. Swing, climb, crawl, glide.', endText: 'Full run done. What felt off?' });
}
function first() {
  return stairs(['swing', 'swing', 'swing', 'climb', 'glide', 'swing', 'swing'],
    { name: 'First rise', hint: 'Every roof is higher. The water drowns the one behind you.', endText: 'Room done. What felt off?' });
}

// The swing test: one thing only. Roofs 540 apart (Law's spacing), a pole
// halfway between each pair, 300 above the roofs. Law plays it and says
// too far, too short or right; one number changes per round.
function swing() {
  const platforms = [roof(-240, 440, -120)], blocks = [], route = [[60, -142]];
  let x = 200;
  for (let i = 0; i < 6; i += 1) {
    blocks.push(post(x + 270, -420));
    route.push([x + 270, -300], [x + 540 + 60, -142]);
    x += 540;
    platforms.push(roof(x, 220, -120));
    x += 220;
  }
  return base({ name: 'Swing test', hint: 'In the air, hold ⤒ for the parasol: ◀ ▶ steer, ▼ dive, ▲ float.', length: x + 200, start: { x: 60, y: -120 }, platforms, blocks, route, survivor: { x: x - 60, y: -120 } });
}

// Parasol test: a start roof, one tall pole to sling up off, and open air
// with three roofs to land on at different distances. Nothing to finish:
// just the parasol.
function parasol() {
  const platforms = [roof(-240, 440, -120), roof(820, 160, -120), roof(1250, 160, -160), roof(1750, 160, -100)];
  const blocks = [post(330, -470)];
  const labels = [{ x: 900, y: 34, text: 'near' }, { x: 1330, y: 34, text: 'middle' }, { x: 1830, y: 34, text: 'far' }];
  return base({ name: 'Parasol test', hint: 'Sling off the pole, then hold ⤒ in the air: ◀ ▶ steer, ▼ dive.', length: 2100, start: { x: 60, y: -120 }, platforms, blocks, labels,
    route: [[60, -142], [330, -420], [900, -142]], survivor: { x: 99999, y: 0 } });
}

// 1. How far apart can two roofs be with one pole between them?
function spacing() {
  const platforms = [roof(-240, 440, -120)], blocks = [], labels = [], route = [[60, -142]];
  let x = 200;
  for (const gap of [300, 420, 540, 660]) {
    blocks.push(post(x + gap / 2, -400));
    labels.push({ x: x + gap / 2, y: 34, text: `gap ${gap}` });
    route.push([x + gap / 2, -300], [x + gap + 60, -142]);
    x += gap;
    platforms.push(roof(x, 220, -120));
    x += 220;
  }
  return base({ name: 'Pole spacing', hint: 'One pole between two roofs. The gap gets wider each time.', length: x + 200, start: { x: 60, y: -120 }, platforms, blocks, labels, route, survivor: { x: x - 60, y: -120 } });
}

// 2. How high should an anchor be? Same gap, the pole gets taller.
function height() {
  const platforms = [roof(-240, 440, -120)], blocks = [], labels = [], route = [[60, -142]];
  let x = 200;
  const gap = 480;
  for (const above of [140, 220, 300, 380]) {
    const top = -120 - above;
    blocks.push(post(x + gap / 2, top));
    labels.push({ x: x + gap / 2, y: 34, text: `pole ${above} above the roof` });
    route.push([x + gap / 2, -200], [x + gap + 60, -142]);
    x += gap;
    platforms.push(roof(x, 220, -120));
    x += 220;
  }
  return base({ name: 'Anchor height', hint: 'Same gap every time. The pole gets taller.', length: x + 200, start: { x: 60, y: -120 }, platforms, blocks, labels, route, survivor: { x: x - 60, y: -120 } });
}

// 3. Swinging pole to pole over water, no roofs between.
function chain() {
  const platforms = [roof(-240, 440, -120)], blocks = [], labels = [], route = [[60, -142]];
  let x = 200;
  for (const sp of [240, 320, 400]) {
    labels.push({ x: x + sp * 2.5, y: 34, text: `poles ${sp} apart` });
    for (let i = 1; i <= 4; i += 1) { blocks.push(post(x + sp * i, -420)); route.push([x + sp * i, -260]); }
    x += sp * 5;
    platforms.push(roof(x, 240, -140));
    route.push([x + 60, -162]);
    x += 240;
  }
  return base({ name: 'Pole chains', hint: 'Four poles over the water, then a roof. Each set is further apart.', length: x + 200, start: { x: 60, y: -120 }, platforms, blocks, labels, route, survivor: { x: x - 60, y: -140 } });
}

// 4. Climbing: how tall before it gets dull?
function climb() {
  const platforms = [roof(-240, 440, -120)], blocks = [], labels = [], route = [[60, -142]];
  let x = 360;
  for (const tall of [140, 260, 400]) {
    platforms.push(roof(x, 200, -tall, 'concrete'));
    labels.push({ x: x + 100, y: 34, text: `wall ${tall} · about ${Math.round(tall / 55)} s` });
    route.push([x - 20, -20], [x + 100, -tall - H]);
    x += 360;
  }
  blocks.push(post(x, -360));
  labels.push({ x, y: 34, text: 'pole 360' });
  route.push([x, -200]);
  platforms.push(roof(x + 160, 220, -300));
  route.push([x + 220, -322]);
  return base({ name: 'Climbing', hint: 'Drop in and climb out (hold ▲ at the wall). The walls get taller.', length: x + 600, start: { x: 60, y: -120 }, platforms, blocks, labels, route, survivor: { x: x + 320, y: -300 } });
}

// 5. Rising water: three speeds, a staircase of roofs to stay ahead on.
function rising() {
  const platforms = [roof(-240, 440, -120)], blocks = [], labels = [], route = [[60, -142]], surges = [];
  let x = 260, top = -120;
  for (const [rate, steps] of [[6, 4], [12, 4], [24, 4]]) {
    surges.push({ when: { x: x - 40 }, to: top - steps * 50 + 20, rate });
    labels.push({ x: x + 400, y: top + 40, text: `water ${rate} px/s` });
    for (let i = 0; i < steps; i += 1) {
      top -= 50;
      platforms.push(roof(x, 160, top, i % 2 ? 'plaster' : 'brick'));
      if (i % 2 === 1) blocks.push(post(x + 200, top - 230));
      route.push([x + 80, top - H]);
      x += 260;
    }
  }
  return base({ name: 'Rising water', hint: 'The water follows you up three times, faster each time.', length: x + 300, start: { x: 60, y: -120 }, platforms, blocks, labels, route, survivor: { x: x - 160, y: top },
    water: { y: 0, surges } });
}

// 6. Surfaces: can you read slick, rotten and indoor at a glance?
function surfaces() {
  const platforms = [roof(-240, 440, -120)];
  const blocks = [
    // rotten beam over a gap, a sound pole after it
    { x: 300, y: -420, w: 140, h: 12, surf: 'rotten', kind: 'beam' },
    post(600, -400),
    // a slick glass tower with a hookable steel lip on top
    { x: 860, y: -560, w: 200, h: 1160, surf: 'nohook', kind: 'glass' },
    { x: 860, y: -572, w: 200, h: 12, kind: 'lip' },
    // a two-storey room: walls and floors are opaque; hook the gap's edge
    { x: 1300, y: -560, w: 20, h: 290, surf: 'nohook', kind: 'wall', opaque: true },   // door below it
    { x: 1700, y: -560, w: 20, h: 440, surf: 'nohook', kind: 'wall', opaque: true },
    { x: 1320, y: -360, w: 230, h: 16, kind: 'floor', opaque: true }, { x: 1620, y: -360, w: 80, h: 16, kind: 'floor', opaque: true },
    { x: 1300, y: -560, w: 250, h: 20, surf: 'nohook', kind: 'roof', opaque: true }, { x: 1550, y: -560, w: 20, h: 20, kind: 'lip', opaque: true },
    { x: 1620, y: -560, w: 20, h: 20, kind: 'lip', opaque: true }, { x: 1640, y: -560, w: 80, h: 20, surf: 'nohook', kind: 'roof', opaque: true },
  ];
  platforms.push(roof(700, 120, -140), roof(1100, 120, -180), roof(1300, 420, -180, 'concrete'), roof(1760, 400, -300));
  const labels = [
    { x: 370, y: 34, text: 'brown: holds one swing, then snaps' },
    { x: 960, y: 34, text: 'dark: slick (no hook, no grip)' },
    { x: 1510, y: 34, text: 'indoors: the hook can’t pass floors' },
  ];
  return base({ name: 'Surfaces', hint: 'Grey hooks and climbs. Dark is slick. Brown snaps. Indoors, floors block the hook.', length: 2300, start: { x: 60, y: -120 }, platforms, blocks, labels,
    backs: [{ x: 1300, y: -560, w: 420, h: 380 }],
    route: [[60, -142], [600, -260], [760, -162], [960, -594], [1160, -202], [1400, -202], [1590, -382], [1600, -582], [2000, -322]],
    survivor: { x: 2060, y: -300 } });
}

// The boat engine on its own, to tune it: he's by the boat; walk up to it with him and start it.
// Started, step away and back to go again.
function boat() {
  return base({ name: 'Boat engine', hint: 'Walk to the boat with him. Started? Step away and back to go again.', length: 900,
    start: { x: 140, y: -40 }, platforms: [{ x: -240, w: 620, top: -20, bottom: 40, kind: 'dock' }, { x: 400, w: 170, top: -8, bottom: 40, kind: 'boat' }, { x: -60, w: 110, top: -140, bottom: -20, kind: 'shed' }],
    gasCan: { x: 70, y: -20, pourX: 370 },
    talks: [
      { id: 'engine', lock: true, zoom: 2.2, then: 'engine1', lines: [{ who: 'friend', text: null }, { who: 'friend', text: null }] },
      { id: 'pull', lock: true, zoom: 2.2, then: 'engine2', lines: [{ who: 'friend', text: null }] },
    ],
    friend: { x: 230, y: -20 }, boat: { x: 480 }, boatTest: true, survivor: { x: 99999, y: 0 }, route: [[60, -40], [470, -40]] });
}

// The 3D-rendered characters (test): everything she does, in a row. A low
// box and a tall one (jump, pull-up), a building with a ladder and climbable
// fronts, a lamp to swing from, open water to swim, a dock to climb out on.
// The scientist waits near the start.
function hero3d() {
  const lamp = (x, top) => post(x, top, 10);
  return base({ name: 'New hero (3D test)', hint: '◀ ▶ walk and run · jump · ▲ climb · hook the lamp', length: 4300,
    start: { x: 200, y: -40 },
    platforms: [
      { x: -240, w: 2700, top: -20, bottom: 60, kind: 'concrete' },
      { x: 900, w: 160, top: -70, bottom: -20, kind: 'shed' }, { x: 1250, w: 200, top: -120, bottom: -20, kind: 'shed' },
      { x: 1700, w: 320, top: -320, bottom: -20, kind: 'brick' },
      { x: 3500, w: 600, top: -24, bottom: 60, kind: 'dock' },
    ],
    blocks: [{ ...post(1690, -330, 12), kind: 'ladder', noHook: true }, lamp(2620, -300)],
    zones: [{ x0: -1000, x1: 5000, y0: -2000, y1: 400, zoom: 2.0 }], water: { y: 0, surges: [] },
    friend: { x: 640, y: -20 }, hero3d: true, survivor: { x: 99999, y: 0 }, route: [[200, -40], [4000, -40]] });
}

export const ROOMS = { level4, boat, hero3d, tutorial, run, crawl, drones, drones2: () => drones('medium'), drones3: () => drones('hard'), first, parasol, swing, spacing, height, chain, climb, rising, surfaces };
// What the room bar offers. One thing at a time (Law): just the swing test.
// The other rooms still open by name (?room=spacing and so on).
export const ROOM_ORDER = ['level4', 'hero3d', 'boat', 'tutorial', 'swing', 'parasol', 'first', 'drones', 'drones2', 'drones3', 'crawl', 'run'];
