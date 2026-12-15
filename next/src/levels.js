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

import { CLAY, LIME, LOOSE, SAND, STONE, WATER } from './sim.js';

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
];

// Free build after the story: a random site, heavy rain.
export const FREE_BUILD = { type: 'survival', name: 'Free build', hint: 'Everything unlocked. Grey rock picks into stone blocks; burn the pale rock to lime, wet it into mortar to bind stone; melt sand in a brick kiln for glass.', ground: null, ponds: null, rocks: [{ at: 0.2, width: 30, height: 14 }, { at: 0.8, width: 22, height: 10, kind: 'limestone' }], sands: [{ at: 0.92, width: 44, depth: 6 }], villagers: [[0.6, 8, 0.075]], rain: 12, seconds: 30 };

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
