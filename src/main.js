import { createCamera, defaultWorldSize, resizeCamera, screenToWorld } from './camera.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createRenderer, renderFrame, resizeRenderer } from './render.js';
import { countAwakeChunks, createWorld, dig, gatherWater, goalReached, pour, pourWater, stepWorld, BUCKET_CAPACITY, WATER_CAPACITY } from './sim.js';
import { createUI } from './ui.js';
import { vibrate } from './platform.js';

const canvas = document.getElementById('c');
const size = defaultWorldSize(window.innerWidth, window.innerHeight);
let world = createWorld(size);
let width = window.innerWidth;
let height = window.innerHeight;
let camera = createCamera(world, width, height);
const renderer = createRenderer(canvas);
const audio = createAudio();
const debugEnabled = new URLSearchParams(location.search).has('debug');
let fps = 0;
let frameCount = 0;
let fpsStartedAt = performance.now();
let lastVibration = 0;

resizeRenderer(renderer, width, height);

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
  width = window.innerWidth;
  height = window.innerHeight;
  resizeRenderer(renderer, width, height);
  resizeCamera(camera, world, width, height);
}

window.addEventListener('resize', resize);

function applyTool() {
  const pointer = input.getAction();
  if (!pointer) {
    audio.play(ui.getTool(), 0);
    return;
  }
  const position = screenToWorld(camera, width, height, pointer.x, pointer.y);
  const tool = ui.getTool();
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
  } else {
    if (world.waterBucket < WATER_CAPACITY) count = gatherWater(world, position.x, position.y);
    if (!count) count = pourWater(world, position.x, position.y);
    if (world.waterBucket <= 0 && !count) ui.showToast('Water bucket empty. Gather from the pond.');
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
