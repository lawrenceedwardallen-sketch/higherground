// Story levels. Each era runs: a height tutorial, survival levels, a raid.
// Each level is data: a type, a ground profile, ponds, where the villagers
// start, and its challenge (a flag height, a storm, or wolves).
//
// height: goal { at, height }: reach a flag `height` cells above the ground at
// `at`. raid: `wolves` arrive one every `every` seconds from alternating
// sides, starting from dens `den` of the way in from each edge.
//
// ground: points [x, height]: x from 0 to 1 across the world, height in
// cells above the base line. The ground is a smooth curve through them.
// villagers: groups [x, count, spread] with x and spread as fractions.
// rain: drops per tick across the whole world; seconds: storm length.
// Rain can be fractional. Measured with nothing built, the flood over the
// villagers ends about 9 cells deep in The Meadow, 21 in Two Hollows (over
// the 16-cell middle hill), and 30 in The Basin (walls are 34, so the
// plateau stays dry). The whole valley drains into the low ground, so small
// rate changes make big flood changes.

import { ADOBE, BLOCK, BRICK, CLAY, LIME, LOOSE, SAND, STONE, WATER } from './sim.js';

// What each era gives the player: tools, materials they can carry, and how
// much of each. A level uses its era's set; Free build and Sandbox get all.
export const ERAS = {
  1: { name: 'Dirt', tools: ['dig', 'pour'], carry: [LOOSE], capacity: 600 },
  2: { name: 'Clay', tools: ['dig', 'pour'], carry: [LOOSE, CLAY, WATER], capacity: 800 },
  3: { name: 'Adobe', tools: ['dig', 'pour'], carry: [LOOSE, CLAY, WATER], capacity: 1000 },
  4: { name: 'Brick', tools: ['dig', 'pour', 'torch'], carry: [LOOSE, CLAY, WATER], capacity: 1200 },
  5: { name: 'Stone', tools: ['dig', 'pour', 'torch', 'pick'], carry: [LOOSE, CLAY, WATER, STONE], capacity: 1200 },
  6: { name: 'Mortar', tools: ['dig', 'pour', 'torch', 'pick'], carry: [LOOSE, CLAY, WATER, STONE, LIME], capacity: 1200 },
  7: { name: 'Glass', tools: ['dig', 'pour', 'torch', 'pick'], carry: [LOOSE, CLAY, WATER, STONE, LIME, SAND], capacity: 1200 },
};
export const EVERYTHING = { name: 'Everything', tools: ['dig', 'pour', 'torch', 'pick'], carry: [LOOSE, CLAY, WATER, STONE, LIME, SAND], capacity: 1200 };
export const eraOf = (level) => (level && ERAS[level.era]) || EVERYTHING;

// Each era opens once this many villagers live in houses at home.
export const ERA_HOUSED = { 1: 0, 2: 4, 3: 10, 4: 18, 5: 28, 6: 40, 7: 52 };
export function housedNeeded(level) {
  return (level && ERA_HOUSED[level.era || 1]) || 0;
}

export const LEVELS = [
  {
    type: 'height',
    era: 1,
    name: 'First Mound',
    hint: 'Dig up dirt, then pour it into a mound. Reach the flag.',
    ground: [[0, 6], [0.3, 4], [0.5, 2], [0.7, 4], [1, 8]],
    ponds: [{ at: 0.2, width: 36, depth: 9 }],
    villagers: [[0.62, 3, 0.03]],
    goal: { at: 0.5, height: 18 },
  },
  {
    type: 'survival',
    era: 1,
    name: 'The Meadow',
    hint: 'The meadow floods first. Raise a mound and the villagers will climb it.',
    ground: [[0, 10], [0.18, 8], [0.4, 0], [0.62, 0], [0.82, 12], [1, 16]],
    ponds: [{ at: 0.2, width: 40, depth: 10 }],
    villagers: [[0.5, 6, 0.06]],
    rain: 2.5,
    seconds: 25,
  },
  {
    type: 'survival',
    era: 1,
    name: 'Two Hollows',
    hint: 'Two families, two hollows, one hill between them.',
    ground: [[0, 22], [0.16, 18], [0.3, 0], [0.4, 0], [0.5, 16], [0.6, 0], [0.7, 0], [0.86, 20], [1, 24]],
    ponds: [{ at: 0.92, width: 36, depth: 10 }],
    villagers: [[0.35, 4, 0.03], [0.65, 4, 0.03]],
    rain: 4,
    seconds: 30,
  },
  {
    type: 'survival',
    era: 1,
    name: 'The Basin',
    hint: 'The basin walls are too steep to climb. Give them a way out, or a way up.',
    ground: [[0, 34], [0.29, 34], [0.31, 0], [0.69, 0], [0.71, 34], [1, 34]],
    ponds: [{ at: 0.12, width: 44, depth: 12 }],
    villagers: [[0.5, 8, 0.1]],
    rain: 4.5,
    seconds: 30,
  },
  {
    type: 'raid',
    era: 1,
    name: 'The Wolves',
    hint: "Wolves come from both sides. They can't swim, can't climb more than a step, and won't leap into a deep pit.",
    ground: [[0, 10], [0.25, 6], [0.42, 8], [0.5, 9], [0.58, 8], [0.75, 6], [1, 10]],
    ponds: [{ at: 0.07, width: 30, depth: 10 }, { at: 0.93, width: 30, depth: 10 }],
    villagers: [[0.5, 6, 0.025]],
    wolves: 6,
    every: 4,
    den: 0.18,
  },
  // --- Era 2: clay. Water turns dirt to clay 1:1; clay holds overhangs (8
  // cells out), holds water back (slowly leaking), and dirt dropped into water
  // sinks and turns to clay.
  {
    type: 'height',
    era: 2,
    name: 'The Ledge',
    hint: 'Pour water on dirt to make clay. Clay sticks: build a ledge out over the drop to the flag.',
    ground: [[0, 60], [0.4, 60], [0.402, 2], [0.6, 2], [0.602, 60], [1, 60]],
    ponds: [{ at: 0.2, width: 50, depth: 12 }],
    villagers: [[0.8, 3, 0.03]],
    goal: { at: 0.4135, height: 58 },
  },
  {
    type: 'survival',
    era: 2,
    name: 'Rising Pond',
    hint: 'The rain will fill the pond until it spills down into the valley. A clay wall holds water; dirt just drinks it.',
    ground: [[0, 26], [0.44, 26], [0.5, 0], [0.8, 0], [0.84, 34], [1, 34]],
    ponds: [{ at: 0.3, width: 90, depth: 14 }],
    villagers: [[0.64, 6, 0.06]],
    rain: 2.8,
    seconds: 30,
  },
  {
    type: 'survival',
    era: 2,
    name: 'The Island',
    hint: 'The valley becomes a lake. Dirt dropped into water sinks and turns to clay: raise the island.',
    ground: [[0, 40], [0.28, 40], [0.3, 0], [0.45, 0], [0.5, 5], [0.55, 0], [0.7, 0], [0.72, 40], [1, 40]],
    ponds: [{ at: 0.1, width: 40, depth: 10 }],
    villagers: [[0.5, 6, 0.012]],
    rain: 3.6,
    seconds: 30,
  },
  {
    type: 'survival',
    era: 2,
    name: 'First Thunder',
    hint: 'Lightning strikes the tallest thing near it. On this hill, that is your villagers. Build something taller.',
    ground: [[0, 4], [0.3, 6], [0.45, 20], [0.55, 20], [0.7, 6], [1, 4]],
    ponds: [{ at: 0.12, width: 44, depth: 10 }],
    villagers: [[0.5, 6, 0.035]],
    rain: 0.6,
    seconds: 30,
    bolts: 0.6,
    weather: { cell: { width: 160, sweeps: 1 } },
  },
  {
    type: 'raid',
    era: 2,
    name: 'The Pack',
    hint: 'A bigger pack, and no ponds to slow them. Clay walls stand where dirt would slump.',
    ground: [[0, 8], [0.3, 8], [0.45, 10], [0.55, 10], [0.7, 8], [1, 8]],
    ponds: [{ at: 0.04, width: 24, depth: 8 }],
    villagers: [[0.5, 6, 0.03]],
    wolves: 9,
    every: 3,
    den: 0.12,
  },
  // --- Era 3: adobe. Clay left in the open air dries into adobe (stronger,
  // reaches 10), but rain softens it back to clay. Fire weather starts here.
  {
    type: 'height',
    era: 3,
    name: 'Sun-Dried',
    hint: 'Clay left in the sun dries into adobe. Build to the flag in clay, then wait for it to dry.',
    ground: [[0, 6], [0.3, 4], [0.7, 4], [1, 8]],
    ponds: [{ at: 0.25, width: 50, depth: 12 }],
    villagers: [[0.7, 3, 0.03]],
    goal: { at: 0.5, height: 20, materials: [ADOBE] },
  },
  {
    type: 'survival',
    era: 3,
    name: 'Dry Season',
    hint: 'Dry grass, a wind from the west, and lightning on the way. Fire only burns grass that is open to the air.',
    ground: [[0, 6], [0.3, 8], [0.5, 10], [0.7, 8], [1, 6]],
    ponds: [{ at: 0.9, width: 40, depth: 10 }],
    villagers: [[0.62, 6, 0.05]],
    rain: 0.2,
    seconds: 35,
    bolts: 0.5,
    weather: { cell: { width: 120, sweeps: 1, from: 'left' }, wind: 1, dry: 2.5 },
  },
  {
    type: 'survival',
    era: 3,
    name: 'Long Rain',
    hint: 'A long, steady rain. Adobe softens back into clay in water, and clay leaks.',
    ground: [[0, 36], [0.27, 36], [0.3, 0], [0.7, 0], [0.73, 36], [1, 36]],
    ponds: [{ at: 0.12, width: 40, depth: 10 }],
    villagers: [[0.5, 8, 0.1]],
    rain: 2,
    seconds: 55,
  },
  {
    type: 'survival',
    era: 3,
    name: 'Flash Flood',
    hint: 'A short, violent storm. Water rushes off the hills into the gully.',
    ground: [[0, 40], [0.385, 38], [0.39, 2], [0.5, 0], [0.61, 2], [0.615, 38], [1, 40]],
    ponds: [{ at: 0.1, width: 30, depth: 8 }],
    villagers: [[0.5, 6, 0.04]],
    rain: 8,
    seconds: 14,
  },
  {
    type: 'raid',
    era: 3,
    name: 'Wolf Winter',
    hint: 'A hungry winter pack: ten wolves, quick on each other\'s heels.',
    ground: [[0, 6], [0.3, 6], [0.5, 8], [0.7, 6], [1, 6]],
    ponds: [{ at: 0.04, width: 24, depth: 8 }],
    villagers: [[0.5, 7, 0.03]],
    wolves: 10,
    every: 2.5,
    den: 0.1,
  },
  // --- Era 4: brick. The Torch fires clay and adobe into brick: waterproof,
  // permanent, reaches 16. Too much heat cracks it.
  {
    type: 'height',
    era: 4,
    name: 'Fired',
    hint: 'Hold the Torch on clay until it glows and turns to brick. Not too long, or it cracks. The flag needs brick.',
    ground: [[0, 6], [0.3, 4], [0.7, 4], [1, 8]],
    ponds: [{ at: 0.25, width: 50, depth: 12 }],
    villagers: [[0.72, 3, 0.03]],
    goal: { at: 0.5, height: 24, materials: [BRICK] },
  },
  {
    type: 'survival',
    era: 4,
    name: 'The Sinkhole',
    hint: 'A deep pit with sheer walls, and a heavy storm. Build high, or seal them in a small brick dome: clay leaks and adobe softens, but brick holds water out.',
    ground: [[0, 52], [0.37, 52], [0.38, 0], [0.62, 0], [0.63, 52], [1, 52]],
    ponds: [{ at: 0.15, width: 40, depth: 12 }],
    villagers: [[0.5, 6, 0.06]],
    rain: 1.7,
    seconds: 40,
  },
  {
    type: 'survival',
    era: 4,
    name: 'Wildfire Ridge',
    hint: 'A hot wind blows a wildfire toward the village. Brick walls don\'t burn.',
    ground: [[0, 4], [0.3, 10], [0.6, 16], [0.8, 18], [1, 20]],
    ponds: [{ at: 0.95, width: 30, depth: 8 }],
    villagers: [[0.78, 7, 0.04]],
    rain: 0.2,
    seconds: 35,
    bolts: 0.8,
    weather: { cell: { width: 140, sweeps: 1, from: 'left' }, wind: 1, dry: 3, reach: 28 },
  },
  {
    type: 'survival',
    era: 4,
    name: 'Thunderhead',
    hint: 'A wild storm cell. Wet ground carries the strike: keep rods off soaked earth, and people off it too.',
    ground: [[0, 8], [0.3, 6], [0.45, 14], [0.55, 14], [0.7, 6], [1, 8]],
    ponds: [{ at: 0.15, width: 40, depth: 10 }],
    villagers: [[0.5, 7, 0.05]],
    rain: 1.4,
    seconds: 35,
    bolts: 0.9,
    weather: { reach: 28, cell: { width: 140, sweeps: 1 }, wet: 6, fork: 0.25, dry: 1.3 },
  },
  {
    type: 'raid',
    era: 4,
    name: 'The Siege',
    hint: 'Fourteen wolves. A brick wall is still standing when they give up.',
    ground: [[0, 6], [0.3, 6], [0.5, 9], [0.7, 6], [1, 6]],
    ponds: [],
    villagers: [[0.5, 8, 0.035]],
    wolves: 14,
    every: 2,
    den: 0.1,
  },
  // --- Era 5: stone. The Pick cuts stone; stone is laid as blocks and
  // reaches 24. Earthquakes topple tall, thin builds; lightning seeks them.
  {
    type: 'height',
    era: 5,
    name: 'The Quarry',
    hint: 'Cut stone from the rock with the Pick, then pour it as blocks. Raise a stone tower to the flag.',
    ground: [[0, 6], [0.3, 4], [0.7, 4], [1, 8]],
    ponds: [{ at: 0.12, width: 40, depth: 10 }],
    rocks: [{ at: 0.3, width: 40, height: 18 }],
    villagers: [[0.75, 3, 0.03]],
    goal: { at: 0.5, height: 30, materials: [BLOCK] },
  },
  {
    type: 'survival',
    era: 5,
    name: 'Shaking Ground',
    hint: 'The rain brings an earthquake with it. Tall, thin builds topple; wide ones stand.',
    ground: [[0, 34], [0.27, 34], [0.3, 0], [0.7, 0], [0.73, 34], [1, 34]],
    ponds: [{ at: 0.12, width: 40, depth: 10 }],
    rocks: [{ at: 0.86, width: 40, height: 16 }],
    villagers: [[0.5, 8, 0.08]],
    rain: 2.6,
    seconds: 40,
    weather: { quakeAt: 18 },
  },
  {
    type: 'survival',
    era: 5,
    name: 'Rods and Rubble',
    hint: 'Lightning seeks the tallest thing; the quake fells tall thin things. Build rods tall, on wide feet.',
    ground: [[0, 8], [0.3, 6], [0.45, 14], [0.55, 14], [0.7, 6], [1, 8]],
    ponds: [{ at: 0.12, width: 40, depth: 10 }],
    rocks: [{ at: 0.3, width: 36, height: 16 }, { at: 0.75, width: 36, height: 16 }],
    villagers: [[0.5, 7, 0.04]],
    rain: 1,
    seconds: 40,
    bolts: 0.9,
    weather: { reach: 30, cell: { width: 140, sweeps: 1, from: 'right' }, fork: 0.3, quakeAt: 14 },
  },
  {
    type: 'survival',
    era: 5,
    name: 'The Tempest',
    hint: 'Everything at once: a flood, a brutal storm cell, forked bolts and wet ground.',
    ground: [[0, 30], [0.25, 30], [0.3, 4], [0.7, 4], [0.75, 30], [1, 30]],
    ponds: [{ at: 0.12, width: 40, depth: 10 }],
    rocks: [{ at: 0.4, width: 30, height: 14 }, { at: 0.6, width: 30, height: 14 }],
    villagers: [[0.5, 8, 0.06]],
    rain: 2.4,
    seconds: 40,
    bolts: 1.1,
    weather: { reach: 32, cell: { width: 110, sweeps: 2, from: 'right' }, wet: 8, fork: 0.5, wind: -1, dry: 2 },
  },
  {
    type: 'raid',
    era: 5,
    name: 'The Horde',
    hint: 'Eighteen wolves. Stone walls, moats, fire: everything you have learned.',
    ground: [[0, 6], [0.3, 6], [0.5, 10], [0.7, 6], [1, 6]],
    ponds: [],
    rocks: [{ at: 0.03, width: 22, height: 12 }, { at: 0.97, width: 22, height: 12 }],
    villagers: [[0.5, 8, 0.03]],
    wolves: 18,
    every: 1.8,
    den: 0.08,
  },
];

// Free build after the story: a random site, heavy rain.
export const FREE_BUILD = { type: 'survival', name: 'Free build', hint: 'Everything unlocked. Grey rock picks into stone blocks; burn the pale rock to lime, wet it into mortar to bind stone; melt sand in a brick kiln for glass.', ground: null, ponds: null, rocks: [{ at: 0.2, width: 30, height: 14 }, { at: 0.8, width: 22, height: 10, kind: 'limestone' }], sands: [{ at: 0.92, width: 44, depth: 6 }], villagers: [[0.6, 8, 0.075]], rain: 12, seconds: 30 };

// Home: the village's own map. Gentle ground with a wide flat middle to
// build on, a pond, stone and limestone outcrops and a sand bed to quarry.
export const HOME = {
  type: 'home', name: 'Home',
  hint: 'Your village. Build houses (House tool) and everyone who fits moves in. Building spends your stockpile; erasing gives materials back. Saved villagers come here.',
  ground: [[0, 14], [0.12, 10], [0.25, 4], [0.75, 4], [0.88, 10], [1, 14]],
  ponds: [{ at: 0.2, width: 44, depth: 12 }],
  rocks: [{ at: 0.86, width: 36, height: 16 }, { at: 0.08, width: 26, height: 12, kind: 'limestone' }],
  sands: [{ at: 0.32, width: 30, depth: 5 }],
  villagers: [], rain: 6, seconds: 25,
};

// The Build Lab: flat ground, a pond, nothing to protect. Only the
// drag-to-build tools (see lab.js), unlimited, with the Test menu.
export const BUILD_LAB = {
  type: 'lab', name: 'Build lab',
  hint: 'Drag to sketch a shape, then adjust it: drag a handle to resize, drag inside to move. Tap it (or Build ✓) to build. Torch a clay build to fire it all to brick. Test ▾ brings villagers and weather.',
  ground: [[0, 6], [0.12, 6], [0.16, 2], [1, 2]],
  ponds: [{ at: 0.07, width: 40, depth: 10 }],
  rocks: null, villagers: [], rain: 6, seconds: 25,
};

// Sandbox: a random site with every material nearby, everything unlimited,
// disasters on demand from the Disasters menu, villagers optional, no score.
export const SANDBOX = {
  type: 'sandbox', name: 'Sandbox', hint: 'Everything unlimited. Bring any disaster from the Disasters menu, any time. Tap Villagers to add or clear them.',
  ground: null, ponds: null,
  rocks: [{ at: 0.18, width: 30, height: 14 }, { at: 0.82, width: 24, height: 12, kind: 'limestone' }],
  sands: [{ at: 0.95, width: 30, depth: 6 }],
  villagers: [[0.6, 8, 0.075]], rain: 6, seconds: 25,
};
export const SANDBOX_DISASTERS = {
  'Light rain': { rain: 3, seconds: 20 },
  'Heavy rain': { rain: 10, seconds: 30 },
  'Lightning: gentle': { rain: 0.8, seconds: 30, bolts: 0.5 },
  'Lightning: wild': { rain: 1.4, seconds: 30, bolts: 0.9, weather: { reach: 28, cell: { width: 140, sweeps: 1 }, wet: 6, fork: 0.25, dry: 1.3 } },
  'Lightning: brutal': { rain: 2, seconds: 30, bolts: 1.1, weather: { reach: 32, cell: { width: 110, sweeps: 2, from: 'right' }, wet: 8, fork: 0.5, wind: -1, dry: 2 } },
  'Dry storm': { rain: 0.2, seconds: 30, bolts: 0.6, weather: { wind: 1, dry: 3 } },
  Earthquake: { quake: true },
  Wolves: { wolves: 8, every: 2.5, den: 0.1 },
  Villagers: { villagers: true },
};

// Lightning storms in Free build, from gentle to brutal. The Lightning
// button cycles through these. Story levels set the same fields on the level
// itself: rain, seconds, bolts and weather (see createStorm in storm.js for
// what each weather knob does). Rain can ratchet up with difficulty too.
export const LIGHTNING_PRESETS = [
  { name: 'gentle', rain: 0.8, seconds: 30, bolts: 0.5, weather: {} },
  { name: 'wild', rain: 1.4, seconds: 30, bolts: 0.9, weather: { reach: 28, cell: { width: 140, sweeps: 1 }, wet: 6, fork: 0.25, dry: 1.3 } },
  { name: 'brutal', rain: 2, seconds: 30, bolts: 1.1, weather: { reach: 32, cell: { width: 110, sweeps: 2, from: 'right' }, wet: 8, fork: 0.5, wind: -1, dry: 2 } },
];

// Smooth (smoothstep) curve through the level's ground points.
export function groundProfile(points) {
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i += 1) {
      const [x1, h1] = points[i];
      const [x0, h0] = points[i - 1];
      if (x <= x1) {
        const t = (x - x0) / Math.max(1e-6, x1 - x0);
        const s = t * t * (3 - 2 * t);
        return h0 + (h1 - h0) * s;
      }
    }
    return points[points.length - 1][1];
  };
}

// Saved progress: which levels are unlocked and the best stars on each.
const KEY = 'higherground.progress';
export function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY));
    if (p && Array.isArray(p.stars)) { if (!Array.isArray(p.saved)) p.saved = []; return p; }
  } catch { /* no storage, or nothing saved */ }
  return { level: 0, stars: [], saved: [] };
}

// The village: everyone you've ever brought through a level (best result
// per level), shown on the title screen.
export function villagePopulation(p) {
  return (p.saved || []).reduce((a, n) => a + (n || 0), 0);
}
export function saveProgress(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage may be unavailable */ }
}
