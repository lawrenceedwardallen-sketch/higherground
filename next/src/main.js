import { createCamera, defaultWorldSize, panBy, resizeCamera, screenToWorld } from './camera.js';
import { createAudio } from './audio.js';
import { createInput, touchAim } from './input.js';
import { createRenderer, renderFrame, resizeRenderer } from './render.js';
import { countAwakeChunks, createWorld, dig, invCount, pick, pour, stepWorld, torch, BLOCK_H, BLOCK_W, STONE, WATER } from './sim.js';
import { createQuake, startQuake, stepQuake } from './quake.js';
import { findHouses } from './houses.js';
import { FOUNDERS, HOME_KEY, START_STOCK, delivery, housesKey, pruneProps, refundKey, restoreHome, serializeHome, settleVillagers, stockKey, tendVillage, villageHappiness } from './home.js';
import { LAB, build as labBuild, erase as labErase, fireAll, shapeCells, snapPoint, undo as labUndo, weakCells } from './lab.js';
import { createStorm, secondsLeft, startStorm, stepStorm } from './storm.js';
import { createRaid, startRaid, stepRaid, wolvesLeft } from './raid.js';
import { goalReached } from './sim.js';
import { createUI } from './ui.js';
import { seededRandom, spawnGroups, stepVillagers } from './villagers.js';
import { BUILD_LAB, ERAS, FREE_BUILD, HOME, LEVELS, SANDBOX, SANDBOX_DISASTERS, LIGHTNING_PRESETS, eraOf, groundProfile, housedNeeded, loadProgress, saveProgress, villagePopulation } from './levels.js';
import { vibrate } from './platform.js';

const canvas = document.getElementById('c');
const size = defaultWorldSize(window.innerWidth, window.innerHeight);
// Levels: the story levels in order, then free build on random sites.
const progress = loadProgress();
let levelIndex = Math.min(progress.level, LEVELS.length);
// Level indexes: the story levels, then Free build, then Sandbox.
const FREE_INDEX = LEVELS.length;
const SANDBOX_INDEX = LEVELS.length + 1;
const LAB_INDEX = LEVELS.length + 2;
const HOME_INDEX = LEVELS.length + 3;
const levelAt = (i) => (i < LEVELS.length ? LEVELS[i] : i === FREE_INDEX ? FREE_BUILD : i === LAB_INDEX ? BUILD_LAB : i === HOME_INDEX ? HOME : SANDBOX);
// Sandbox and the Build Lab: unlimited, no scores, disasters on demand.
const inSandbox = () => levelIndex === SANDBOX_INDEX || levelIndex === LAB_INDEX;
// The Build Lab and home share the building tools; home spends a stockpile.
const inHome = () => levelIndex === HOME_INDEX;
const inLab = () => levelIndex === LAB_INDEX || inHome();
// Home state: the stockpile, villagers' furnishings, and saving.
const home = { stock: { ...START_STOCK }, props: [], dirty: false, key: '', saveTick: 0 };
// Build Lab state: the touch in progress, the shape waiting to be built
// (adjust it, then tap it or ✓), and the undo stack.
let labDrag = null;
let labPending = null;
let labTorchStarted = false;
let houseTick = 0;
const labUndoStack = [];
let siteSeed = (Math.random() * 0xffffffff) >>> 0;

function buildWorld(level, seed) {
  const w = createWorld({
    ...size,
    seed,
    terrain: level.ground ? groundProfile(level.ground) : null,
    ponds: level.ponds,
    rocks: level.rocks,
    sands: level.sands,
  });
  w.villagers = spawnGroups(w, level.villagers, seededRandom(seed));
  // The era's unlocks: what can be carried, and how much.
  const era = eraOf(level);
  w.carry = {};
  for (const material of era.carry) w.carry[material] = true;
  w.capacity = era.capacity;
  w.wolves = [];
  if (level.type === 'height') {
    const gx = Math.round(level.goal.at * (w.width - 1));
    w.goalX = gx;
    w.goalY = w.groundTop[gx] - level.goal.height;
    w.showGoal = true;
    w.goalMaterials = level.goal.materials || null;
  }
  return w;
}

let world = buildWorld(levelAt(levelIndex), siteSeed);
const storm = createStorm(levelAt(levelIndex).rain, levelAt(levelIndex).seconds, levelAt(levelIndex).bolts, levelAt(levelIndex).weather);
let presetIndex = 0;
let flashesSeen = 0;
const raid = createRaid();
const quake = createQuake();
let pickFrame = 0;
let heightHeld = 0;
let heightDone = false;
// The canvas's real on-screen size. Never use 100vh or innerHeight for this:
// on phones the address bar makes them differ from what's shown, which
// stretched the picture and put the cursor in the wrong place.
const screenSize = () => {
  const rect = canvas.getBoundingClientRect();
  return { w: Math.max(1, Math.round(rect.width)), h: Math.max(1, Math.round(rect.height)) };
};
let { w: width, h: height } = screenSize();
let camera = createCamera(world, width, height);
const renderer = createRenderer(canvas);
const audio = createAudio();
const debugEnabled = new URLSearchParams(location.search).has('debug');
let fps = 0;
let frameCount = 0;
let fpsStartedAt = performance.now();
let lastVibration = 0;
let lastFrame = performance.now();
let prevFrame = performance.now();
let simClock = 0;
let simStep = 0;

resizeRenderer(renderer, width, height);

// With ?debug in the URL, expose state for browser tests and inspection.
if (debugEnabled) window.__hg = { get world() { return world; }, camera, screenToWorld, storm, quake, get raid() { return raid; }, get lab() { return { pending: labPending, drag: labDrag, gestures: input.getGestureCount() }; } };

// Start the current level: the same site again ('Try again'), or a fresh
// one. Story levels always use the same seed, so a retry is identical.
function resetWorld(sameSite = false) {
  const level = levelAt(levelIndex);
  if (!sameSite && !level.ground) siteSeed = (Math.random() * 0xffffffff) >>> 0;
  if (level.ground) siteSeed = 1000 + levelIndex;
  Object.assign(world, buildWorld(level, siteSeed));
  Object.assign(storm, createStorm(level.rain, level.seconds, level.bolts || 0, level.weather));
  storm.onQuake = () => startQuake(world, quake);
  world.lightning = (level.bolts || 0) > 0;
  Object.assign(raid, createRaid(level.wolves || 0, level.every || 4, level.den || 0.02));
  Object.assign(quake, createQuake());
  heightHeld = 0;
  heightDone = false;
  Object.assign(camera, createCamera(world, width, height));
  // Height levels open on the flag; the others on the villagers.
  if (level.type === 'height') {
    camera.x = world.goalX;
    camera.y = world.goalY + 12;
    resizeCamera(camera, world, width, height);
  } else focusOnVillagers();
  ui.setLevel(levelIndex < LEVELS.length ? (levelIndex + 1) + '. ' + level.name : level.name, level.hint, level.type || 'survival');
  world.unlimited = inSandbox();
  ui.setLab(inLab(), inHome());
  if (inHome()) openHome();
  labDrag = null;
  labPending = null;
  labUndoStack.length = 0;
  const era = eraOf(level);
  ui.setUnlocks(era.tools, era.carry, era.capacity);
}

// Dev tool (for now): jump to the next level, wrapping round to the start.
function skipLevel() {
  if (inLab()) return;
  levelIndex = levelIndex >= FREE_INDEX ? 0 : levelIndex + 1;
  resetWorld(false);
}

// Which challenge is running, for the UI: its phase and seconds or wolves left.
function challengeStatus() {
  if (inHome()) return { type: 'home', phase: 'build', left: 0 };
  if (inSandbox()) {
    if (raid.phase === 'raid') return { type: 'raid', phase: 'raid', left: wolvesLeft(raid) + world.wolves.length };
    return { type: inLab() ? 'lab' : 'sandbox', phase: storm.phase === 'done' ? 'build' : storm.phase, left: secondsLeft(storm) };
  }
  const type = levelAt(levelIndex).type || 'survival';
  if (type === 'raid') return { type, phase: raid.phase, left: wolvesLeft(raid) + world.wolves.length };
  if (type === 'height') return { type, phase: heightDone ? 'done' : 'build', left: 0 };
  return { type, phase: storm.phase, left: secondsLeft(storm) };
}

function focusOnVillagers() {
  if (!world.villagers.length) return;
  const vs = world.villagers;
  camera.x = vs.reduce((a, v) => a + v.x, 0) / vs.length;
  camera.y = vs.reduce((a, v) => a + v.y, 0) / vs.length - 20;
  resizeCamera(camera, world, width, height);
}

function nextLevel() {
  const next = Math.min(levelIndex + 1, LEVELS.length);
  progress.level = Math.max(progress.level, next);
  saveProgress(progress);
  playLevel(next);
}

// Height levels: built ground (dirt or clay) held at the flag line for a second.
function checkHeight() {
  if (!world.showGoal || heightDone) return null;
  heightHeld = goalReached(world) ? heightHeld + 1 : 0;
  if (heightHeld < 60) return null;
  heightDone = true;
  return { stars: 3, height: true };
}

function recordResult(result) {
  // Sandbox: no scores. The disaster just ends and you can bring another.
  if (inSandbox()) {
    storm.phase = 'build';
    raid.phase = 'build';
    world.storm = false;
    world.raid = false;
    return;
  }
  if (levelIndex < LEVELS.length) {
    progress.stars[levelIndex] = Math.max(progress.stars[levelIndex] || 0, result.stars);
    if (typeof result.saved === 'number') progress.saved[levelIndex] = Math.max(progress.saved[levelIndex] || 0, result.saved);
    if (result.stars > 0) progress.level = Math.max(progress.level, levelIndex + 1);
    // The village sends materials home for every level won.
    if (result.stars > 0) {
      const sent = delivery(progress.home);
      if (sent) {
        progress.delivery = progress.delivery || {};
        for (const [key, n] of Object.entries(sent)) progress.delivery[key] = (progress.delivery[key] || 0) + n;
        const names = { 7: 'clay', 11: 'brick', 16: 'stone', 23: 'glass', wood: 'wood' };
        result.note = 'Your village sent home ' + Object.entries(sent).map(([k, n]) => '+' + n + ' ' + names[k]).join(', ') + '.';
      } else result.note = 'Build homes at Home: housed villagers send materials after every level.';
    }
    saveProgress(progress);
  }
  ui.showResult(result, result.stars > 0 && levelIndex < LEVELS.length ? (levelIndex + 1 < LEVELS.length ? 'Next level' : 'Free build') : null);
}

// The title screen: the village, a Play/Continue button and the level list.
function showTitle() {
  const eras = [];
  LEVELS.forEach((level, index) => {
    const era = level.era || 1;
    if (!eras[era - 1]) eras[era - 1] = { name: (ERAS[era] || {}).name || 'Era ' + era, levels: [] };
    const need = housedNeeded(level);
    eras[era - 1].levels.push({ index, name: level.name, stars: progress.stars[index] || 0, locked: !levelOpen(index), need: index <= progress.level && housedNow() < need ? need : 0, next: index === progress.level });
  });
  const next = Math.min(progress.level, FREE_INDEX);
  const fresh = progress.level === 0 && !progress.stars.length;
  const gated = next < LEVELS.length && !levelOpen(next);
  const label = fresh ? 'Play' : gated ? 'Continue (needs ' + housedNeeded(LEVELS[next]) + ' housed)' : next < LEVELS.length ? 'Continue: ' + (next + 1) + '. ' + LEVELS[next].name : 'Free build';
  ui.showTitle(villageSize(), label, eras.filter(Boolean));
}

function playLevel(index) {
  // A story level whose era needs more housed villagers sends you home.
  if (index < LEVELS.length && index <= progress.level && !levelOpen(index)) {
    const need = housedNeeded(LEVELS[index]);
    levelIndex = HOME_INDEX;
    resetWorld(false);
    ui.showToast('The next era needs ' + need + ' villagers housed. You have ' + housedNow() + '. Build them homes!');
    return;
  }
  levelIndex = Math.max(0, Math.min(index, HOME_INDEX));
  resetWorld(false);
}

// --- Home -----------------------------------------------------------------
const STOCK_NAMES = { 1: 'dirt', 7: 'clay', 11: 'brick', 16: 'stone', 23: 'glass', wood: 'wood' };
const stockName = (key) => STOCK_NAMES[key] || 'material';

function villageSize() {
  return FOUNDERS + villagePopulation(progress);
}

// Load the saved home over the freshly generated map, then move everyone in.
function openHome() {
  home.stock = { ...START_STOCK };
  home.props = [];
  let saved = null;
  try { saved = localStorage.getItem(HOME_KEY); } catch { saved = null; }
  if (saved) {
    const restored = restoreHome(world, saved);
    if (restored) { home.stock = restored.stock; home.props = restored.props; }
  }
  // Deliveries from finished levels wait in the progress save until you come home.
  if (progress.delivery) {
    for (const [key, n] of Object.entries(progress.delivery)) home.stock[key] = (home.stock[key] || 0) + n;
    progress.delivery = null;
    saveProgress(progress);
    home.dirty = true;
  }
  world.props = home.props;
  world.houses = findHouses(world);
  home.key = housesKey(world.houses);
  world.villagers = settleVillagers(world, world.houses, villageSize());
  home.dirty = home.dirty || !saved;
  updateHomeStatus();
  focusOnVillagers();
}

function updateHomeStatus() {
  const total = Math.min(villageSize(), 60);
  const housed = world.villagers.filter((v) => v.house >= 0).length;
  const happiness = villageHappiness(world.houses || [], home.props);
  world.homeStatus = 'Village ' + villageSize() + ' · housed ' + housed
    + (housed ? ' · happy ' + Math.round(happiness * 100) + '%' : '')
    + (total - housed > 0 ? ' · ' + (total - housed) + ' need a home' : '');
  progress.home = { housed, total: villageSize(), happiness };
}

const housedNow = () => (progress.home && progress.home.housed) || 0;

// Is this story level open? It must be reached, and its era needs enough
// villagers housed at home.
function levelOpen(index) {
  return index <= progress.level && housedNow() >= housedNeeded(LEVELS[index]);
}

function saveHome() {
  if (!inHome()) return;
  try { localStorage.setItem(HOME_KEY, serializeHome(world, home)); } catch { /* storage full or blocked */ }
  saveProgress(progress);
  home.dirty = false;
}

// Every half second at home: notice new or changed houses and move people
// in; save now and then if something changed.
function tendHome() {
  world.houses = findHouses(world);
  // Fresh house objects: count who lives where (villagers keep their house index).
  for (const h of world.houses) h.residents = 0;
  for (const v of world.villagers) if (v.house >= 0 && world.houses[v.house]) world.houses[v.house].residents += 1;
  const key = housesKey(world.houses);
  if (key !== home.key) {
    const before = world.villagers.filter((v) => v.house >= 0).length;
    home.key = key;
    world.villagers = settleVillagers(world, world.houses, villageSize());
    const after = world.villagers.filter((v) => v.house >= 0).length;
    if (after > before) { audio.chime(); ui.showToast((after - before) + (after - before === 1 ? ' villager moved in!' : ' villagers moved in!')); }
    updateHomeStatus();
    home.dirty = true;
  }
  home.saveTick += 1;
  // Villagers furnish and plant now and then; props lose their footing if
  // what they stood on is gone.
  const kept = pruneProps(world, home.props);
  if (kept.length !== home.props.length) { home.props.length = 0; home.props.push(...kept); home.dirty = true; }
  if (home.saveTick % 4 === 0 && tendVillage(world, world.houses, home.props)) { home.dirty = true; updateHomeStatus(); }
  if (home.dirty && home.saveTick % 6 === 0) saveHome();
}

// Sandbox disasters, by name (see SANDBOX_DISASTERS in levels.js).
function sandboxDisaster(name) {
  audio.unlock();
  const d = SANDBOX_DISASTERS[name];
  if (!d) return;
  if (d.villagers) {
    // Toggle villagers: clear them all quietly, or bring a group in view.
    if (world.villagers.length) { world.villagers = []; world.angels = []; world.lost = 0; }
    else world.villagers = spawnGroups(world, [[camera.x / world.width, 8, 0.06]], seededRandom((Math.random() * 1e9) >>> 0));
    return;
  }
  if (storm.phase === 'rain' || storm.phase === 'settle' || raid.phase === 'raid') return;
  if (d.quake) { startQuake(world, quake); return; }
  if (d.wolves) {
    Object.assign(raid, createRaid(d.wolves, d.every, d.den));
    startRaid(world, raid);
    return;
  }
  Object.assign(storm, createStorm(d.rain, d.seconds, d.bolts || 0, d.weather || {}));
  storm.onQuake = () => startQuake(world, quake);
  world.lightning = (d.bolts || 0) > 0;
  startStorm(world, storm);
}

const ui = createUI({
  onPlay: () => { audio.unlock(); playLevel(Math.min(progress.level, FREE_INDEX)); },
  onPickLevel: (index) => { audio.unlock(); playLevel(index); },
  onFree: () => { audio.unlock(); playLevel(FREE_INDEX); },
  onSandbox: () => { audio.unlock(); playLevel(SANDBOX_INDEX); },
  onLab: () => { audio.unlock(); playLevel(LAB_INDEX); },
  onUndo: () => {
    if (labPending) { labPending = null; return; }
    const record = labUndoStack.pop();
    labUndo(world, record);
    if (record && record.stock && inHome()) {
      for (const [key, n] of record.stock) home.stock[key] = Math.max(0, (home.stock[key] || 0) - n);
      home.dirty = true;
    }
  },
  onConfirm: () => commitPending(),
  onCancel: () => { labPending = null; },
  hasPending: () => !!labPending,
  onClear: () => { resetWorld(true); },
  onDisaster: sandboxDisaster,
  // New game: forget all progress and start again from the first level.
  onNewGame: () => {
    Object.assign(progress, { level: 0, stars: [], saved: [] });
    saveProgress(progress);
    levelIndex = 0;
    resetWorld(true);
    showTitle();
  },
  disasterNames: Object.keys(SANDBOX_DISASTERS),
  onMenu: () => { if (inHome()) saveHome(); showTitle(); },
  onHome: () => { audio.unlock(); playLevel(HOME_INDEX); },
  onReset: () => resetWorld(false),
  onRetry: () => resetWorld(true),
  onNext: nextLevel,
  onSkip: skipLevel,
  onStorm: () => {
    audio.unlock();
    if ((levelAt(levelIndex).type || 'survival') === 'raid') startRaid(world, raid);
    else startStorm(world, storm);
  },
  // Free build: lightning storms on demand.
  // Each press uses the next preset (gentle, wild, brutal, then round again).
  onLightning: () => {
    audio.unlock();
    const preset = LIGHTNING_PRESETS[presetIndex];
    presetIndex = (presetIndex + 1) % LIGHTNING_PRESETS.length;
    Object.assign(storm, createStorm(preset.rain, preset.seconds, preset.bolts, preset.weather));
    world.lightning = true;
    startStorm(world, storm);
  },
  lightningLabel: () => 'Lightning: ' + LIGHTNING_PRESETS[presetIndex].name,
  onQuake: () => {
    audio.unlock();
    startQuake(world, quake);
  },
  onToolChange: audio.unlock,
});

const input = createInput({
  canvas,
  camera,
  world,
  getViewport: () => ({ width, height }),
  onInteract: audio.unlock,
});

function resize() {
  ({ w: width, h: height } = screenSize());
  resizeRenderer(renderer, width, height);
  resizeCamera(camera, world, width, height);
}

window.addEventListener('resize', resize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

// Build Lab tools. Drag to sketch a shape; lifting leaves it pending (a
// ghost with two handles). Then: drag a handle to resize, drag inside to
// move, tap inside (or ✓) to build, ✕ to drop it. Starting a drag outside a
// pending shape sketches a new one. A touch that turns into a two-finger pan
// or pinch is cancelled. The torch fires a whole clay structure on touch.
const worldToScreen = (p) => ({
  x: (p.x - camera.x) * camera.scale + width / 2,
  y: (p.y - camera.y) * camera.scale + height / 2,
});

function pendingBox() {
  const cells = shapeCells(labPending.shape, labPending.a, labPending.b, world, ui.getLabMaterial());
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const [x, y] of cells) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return { x0, y0, x1, y1 };
}

// At home, what a pending shape would cost: { key, count } (count of cells
// that would actually be filled; back walls are free).
function pendingCost(p) {
  const material = ui.getLabMaterial();
  const cells = shapeCells(p.shape, p.a, p.b, world, material);
  const costs = new Map();
  for (const [x, y, special] of cells) {
    if (special === 'back' || material === 250) continue;
    const c = world.cells[y * world.width + x];
    if (c !== 0 && c !== 5) continue;
    const key = stockKey(special || material);
    costs.set(key, (costs.get(key) || 0) + 1);
  }
  return costs;
}

function commitPending() {
  if (!labPending) return;
  const p = labPending;
  if (inHome() && p.shape !== 'erase') {
    for (const [key, n] of pendingCost(p)) {
      if ((home.stock[key] || 0) < n) {
        ui.showToast('Not enough ' + stockName(key) + ': this needs ' + n + ', you have ' + (home.stock[key] || 0) + '. Erase ground or old builds to gather more.');
        return;
      }
    }
  }
  labPending = null;
  const cells = shapeCells(p.shape, p.a, p.b, world, ui.getLabMaterial());
  const costs = inHome() && p.shape !== 'erase' ? pendingCost(p) : null;
  const record = p.shape === 'erase' ? labErase(world, cells) : labBuild(world, cells, ui.getLabMaterial());
  if (record && inHome()) {
    // Spend for a build; refund what an erase cleared.
    const delta = new Map();
    if (costs) for (const [key, n] of costs) delta.set(key, -n);
    if (p.shape === 'erase') for (const c of record.old) { const key = refundKey(c); if (key !== null) delta.set(key, (delta.get(key) || 0) + 1); }
    for (const [key, n] of delta) home.stock[key] = Math.max(0, (home.stock[key] || 0) + n);
    record.stock = delta;
    home.dirty = true;
  }
  if (record) {
    labUndoStack.push(record);
    if (labUndoStack.length > LAB.maxUndo) labUndoStack.shift();
    audio.play(p.shape === 'erase' ? 'dig' : 'pour', 8);
    setTimeout(() => audio.play('pour', 0), 90);
  }
}

function applyLabTool(pointer, tool) {
  if (tool === 'torch') {
    labDrag = null;
    if (!pointer) { audio.play('torch', 0); labTorchStarted = false; return; }
    const aim = pointer.touch ? touchAim(pointer.x, pointer.y, tool, camera) : pointer;
    const p = screenToWorld(camera, width, height, aim.x, aim.y);
    // The first touch fires every connected clay cell; holding keeps heating.
    if (!labTorchStarted) { labTorchStarted = true; if (fireAll(world, p.x, p.y)) { audio.play('torch', 40); home.dirty = true; } }
    audio.play('torch', torch(world, p.x, p.y));
    ui.hideHint();
    return;
  }
  if (labPending) labPending.shape = tool;
  const gestures = input.getGestureCount();
  if (labDrag && labDrag.gestures !== gestures) { labDrag = null; return; }
  if (pointer) {
    const aim = pointer.touch ? touchAim(pointer.x, pointer.y, tool, camera) : pointer;
    const p = screenToWorld(camera, width, height, aim.x, aim.y);
    if (!labDrag) {
      labDrag = { mode: 'new', start: p, last: p, moved: 0, gestures, screen: aim, a0: null, b0: null };
      if (labPending) {
        labDrag.a0 = labPending.a;
        labDrag.b0 = labPending.b;
        const dist = (q) => { const sp = worldToScreen(snapPoint(q)); return Math.hypot(sp.x - aim.x, sp.y - aim.y); };
        const da = dist(labPending.a);
        const db = dist(labPending.b);
        const box = pendingBox();
        const inside = p.x >= box.x0 - 1 && p.x <= box.x1 + 1 && p.y >= box.y0 - 1 && p.y <= box.y1 + 1;
        if (Math.min(da, db) <= LAB.grab) labDrag.mode = db <= da ? 'b' : 'a';
        else if (inside) labDrag.mode = 'move';
      }
      if (labDrag.mode === 'new') labPending = { shape: tool, a: p, b: p };
      ui.hideHint();
    }
    labDrag.moved = Math.max(labDrag.moved, Math.hypot(aim.x - labDrag.screen.x, aim.y - labDrag.screen.y));
    // Handles and moves follow the finger's movement (never jump to it), and
    // only once it has moved more than a tap.
    const dx = p.x - labDrag.start.x;
    const dy = p.y - labDrag.start.y;
    const moving = labDrag.moved >= LAB.tap;
    if (labDrag.mode === 'new') labPending.b = p;
    else if (labDrag.mode === 'a' && moving) labPending.a = { x: labDrag.a0.x + dx, y: labDrag.a0.y + dy };
    else if (labDrag.mode === 'b' && moving) labPending.b = { x: labDrag.b0.x + dx, y: labDrag.b0.y + dy };
    else if (labDrag.mode === 'move' && moving) {
      labPending.a = { x: labDrag.a0.x + dx, y: labDrag.a0.y + dy };
      labPending.b = { x: labDrag.b0.x + dx, y: labDrag.b0.y + dy };
    }
    labDrag.last = p;
    return;
  }
  if (!labDrag) return;
  const drag = labDrag;
  labDrag = null;
  // A tap (no real movement) on a pending shape or its handles builds it.
  if (drag.mode !== 'new' && drag.moved < LAB.tap) commitPending();
}

// The pending shape (or the one being sketched), for the preview.
function labGhost() {
  if (!labPending) return null;
  const cells = shapeCells(labPending.shape, labPending.a, labPending.b, world, ui.getLabMaterial());
  const erase = labPending.shape === 'erase';
  return {
    cells,
    weak: erase ? null : weakCells(world, cells, ui.getLabMaterial()),
    width: world.width,
    erase,
    material: ui.getLabMaterial(),
    handles: labDrag && labDrag.mode === 'new' ? [] : [snapPoint(labPending.a), snapPoint(labPending.b)],
  };
}

function applyTool() {
  const pointer = input.getAction();
  const tool = ui.getTool();
  if (inLab()) { applyLabTool(pointer, tool); return; }
  if (!pointer) {
    audio.play(tool, 0);
    return;
  }
  const aim = pointer.touch ? touchAim(pointer.x, pointer.y, tool, camera) : pointer;
  const position = screenToWorld(camera, width, height, aim.x, aim.y);
  let count = 0;
  if (tool === 'dig') {
    const result = dig(world, position.x, position.y);
    count = result.count;
    if (result.stone && !count) ui.showToast('Solid stone. You’ll need a pickaxe.');
    else if (result.full && !count) ui.showToast('Can’t carry any more of that.');
    if (count) {
      const now = performance.now();
      if (now - lastVibration > 90) {
        vibrate(6);
        lastVibration = now;
      }
    }
  } else if (tool === 'torch') {
    count = torch(world, position.x, position.y);
  } else if (tool === 'pick') {
    // The pickaxe is slow: one cell every other frame.
    pickFrame += 1;
    if (pickFrame % 2 === 0) {
      const result = pick(world, position.x, position.y);
      count = result.count;
      if (count) audio.clink();
      else if (result.full) ui.showToast('Can’t carry any more of that.');
      else if (result.soft) ui.showToast('The pickaxe is for stone and brick. Dig soft ground.');
    }
  } else {
    const material = ui.getMaterial();
    count = pour(world, position.x, position.y, material);
    if (!count && material === STONE && invCount(world, STONE) < BLOCK_W * BLOCK_H) ui.showToast('A block takes ' + BLOCK_W * BLOCK_H + ' stone. Cut some with the pickaxe.');
    else if (!count && invCount(world, material) === 0) ui.showToast('No ' + ui.name(material) + ' left. Dig some up.');
  }
  if (count) ui.hideHint();
  if (tool === 'torch') { audio.play('torch', count); return; }
  if (tool === 'pick') { audio.play('pick', 0); return; }
  audio.play(tool === 'pour' && ui.getMaterial() === WATER ? 'water' : tool, count);
}

function frame(now) {
  frameCount += 1;
  if (now - fpsStartedAt >= 1000) {
    fps = Math.round(frameCount * 1000 / (now - fpsStartedAt));
    frameCount = 0;
    fpsStartedAt = now;
  }

  const scroll = ui.getScroll(now);
  if (scroll) panBy(camera, world, width, height, -scroll * Math.min(0.05, (now - lastFrame) / 1000), 0);
  lastFrame = now;
  applyTool();
  // Run the simulation on real time: 180 steps a second (villagers and the
  // storm 60 a second), whatever the frame rate, so a 30-second storm takes
  // 30 seconds on a slower phone too. Capped so a very slow frame can't
  // snowball.
  simClock = Math.min(simClock + Math.min(0.1, (now - prevFrame) / 1000) * 180, 6);
  prevFrame = now;
  while (simClock >= 1) {
    simClock -= 1;
    stepWorld(world);
    simStep += 1;
    if (simStep % 3 === 0) {
      stepQuake(world, quake);
      if (stepVillagers(world)) audio.chime();
      const result = stepStorm(world, storm) || stepRaid(world, raid) || checkHeight();
      if (result) recordResult(result);
    }
  }
  // Houses (Build Lab and home): found every half second.
  if (houseTick % 30 === 0) {
    if (inHome()) tendHome();
    else if (inLab()) world.houses = findHouses(world);
  }
  if (inHome()) ui.setStock(home.stock, labPending ? pendingCost(labPending) : null);
  houseTick += 1;
  audio.rumble(world.quake);
  // Thunder with each new strike.
  if (storm.flashes.length && storm.flashes[storm.flashes.length - 1] !== flashesSeen) {
    const latest = storm.flashes[storm.flashes.length - 1];
    if (latest.t < 6) { audio.thunder(); vibrate(40); }
    flashesSeen = latest;
  }
  renderFrame(renderer, world, camera, input.getPointer(), ui.getTool(), storm, ui.getMaterial(), inLab() ? labGhost() : null);
  const status = challengeStatus();
  // Earthquakes are on demand in Free build for now; stone-era levels will
  // bring their own.
  const quakeReady = levelIndex === FREE_INDEX && status.phase === 'build' && quake.phase === 'idle';
  // Sandbox: everything unlocked is unlimited.
  if (inSandbox()) for (const material of Object.keys(world.carry)) world.inv[material] = world.capacity;
  ui.update(world, debugEnabled ? fps : 0, countAwakeChunks(world), status.phase, status.left, status.type, quakeReady, inSandbox());
  requestAnimationFrame(frame);
}

resetWorld(true);
showTitle();
requestAnimationFrame(frame);
