import { createCamera, defaultWorldSize, resizeCamera, screenToWorld } from './camera.js';
import { createAudio } from './audio.js';
import { createInput, touchAim } from './input.js';
import { createRenderer, renderFrame, resizeRenderer } from './render.js';
import { countAwakeChunks, createWorld, dig, gatherWater, goalReached, pour, pourWater, stepWorld, BUCKET_CAPACITY, WATER, WATER_CAPACITY } from './sim.js';
import { createUI } from './ui.js';
import { vibrate } from './platform.js';

const canvas = document.getElementById('c');
const size = defaultWorldSize(window.innerWidth, window.innerHeight);
let world = createWorld(size);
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

resizeRenderer(renderer, width, height);

// With ?debug in the URL, expose state for browser tests and inspection.
if (debugEnabled) window.__hg = { get world() { return world; }, camera, screenToWorld };

function resetWorld() {
  const next = createWorld({
    width: world.width,
    height: world.height,
    seed: (Math.random() * 0xffffffff) >>> 0,
  });
  Object.assign(world, next);
  Object.assign(camera, createCamera(world, width, height));
}

const ui = createUI({
  onReset: resetWorld,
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

// The water tool decides per stroke: a stroke that starts on water scoops it
// up; a stroke that starts anywhere else pours.
let strokeActive = false;
let waterStroke = 'pour';

function waterNear(x, y) {
  const cx = Math.round(x);
  const cy = Math.round(y);
  for (let dy = -4; dy <= 4; dy += 1) {
    for (let dx = -4; dx <= 4; dx += 1) {
      const px = cx + dx;
      const py = cy + dy;
      if (px < 0 || py < 0 || px >= world.width || py >= world.height) continue;
      if (world.cells[py * world.width + px] === WATER) return true;
    }
  }
  return false;
}

function applyTool() {
  const pointer = input.getAction();
  if (!pointer) {
    strokeActive = false;
    audio.play(ui.getTool(), 0);
    return;
  }
  const tool = ui.getTool();
  const aim = pointer.touch ? touchAim(pointer.x, pointer.y, tool, camera) : pointer;
  const position = screenToWorld(camera, width, height, aim.x, aim.y);
  if (!strokeActive) {
    strokeActive = true;
    waterStroke = waterNear(position.x, position.y) ? 'gather' : 'pour';
  }
  let count = 0;
  if (tool === 'dig') {
    const result = dig(world, position.x, position.y);
    count = result.count;
    if (result.stone && !count) ui.showToast('Solid stone. You’ll need a pickaxe.');
    if (world.bucket >= BUCKET_CAPACITY && !count) ui.showToast('Bucket full. Tap Pour.');
    if (count) {
      const now = performance.now();
      if (now - lastVibration > 90) {
        vibrate(6);
        lastVibration = now;
      }
    }
  } else if (tool === 'pour') {
    count = pour(world, position.x, position.y);
    if (world.bucket <= 0 && !count) ui.showToast('Bucket empty. Tap Dig.');
  } else if (waterStroke === 'gather') {
    count = gatherWater(world, position.x, position.y);
    if (world.waterBucket >= WATER_CAPACITY && !count) ui.showToast('Water bucket full. Drag somewhere dry to pour.');
  } else {
    count = pourWater(world, position.x, position.y);
    if (world.waterBucket <= 0 && !count) ui.showToast('Water bucket empty. Drag on the pond to fill it.');
  }
  if (count) ui.hideHint();
  audio.play(tool, count);
}

function updateWinState() {
  if (world.won) return;
  world.stableGoalSteps = goalReached(world) ? world.stableGoalSteps + 1 : 0;
  if (world.stableGoalSteps > 60) {
    world.won = true;
    ui.showWin(world.moved);
  }
}

function frame(now) {
  frameCount += 1;
  if (now - fpsStartedAt >= 1000) {
    fps = Math.round(frameCount * 1000 / (now - fpsStartedAt));
    frameCount = 0;
    fpsStartedAt = now;
  }

  applyTool();
  for (let i = 0; i < 3; i += 1) stepWorld(world);
  updateWinState();
  renderFrame(renderer, world, camera, input.getPointer(), ui.getTool());
  ui.update(world, debugEnabled ? fps : 0, countAwakeChunks(world));
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
