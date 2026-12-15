import { createCamera, defaultWorldSize, panBy, resizeCamera, screenToWorld } from './camera.js';
import { createAudio } from './audio.js';
import { createInput, touchAim } from './input.js';
import { createRenderer, renderFrame, resizeRenderer } from './render.js';
import { countAwakeChunks, createWorld, dig, goalReached, invCount, pour, stepWorld, WATER } from './sim.js';
import { createUI } from './ui.js';
import { spawnVillagers, stepVillagers } from './villagers.js';
import { vibrate } from './platform.js';

const canvas = document.getElementById('c');
const size = defaultWorldSize(window.innerWidth, window.innerHeight);
let world = createWorld(size);
const VILLAGERS = 8;
world.villagers = spawnVillagers(world, VILLAGERS);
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

resizeRenderer(renderer, width, height);

// With ?debug in the URL, expose state for browser tests and inspection.
if (debugEnabled) window.__hg = { get world() { return world; }, camera, screenToWorld };

function resetWorld() {
  const next = createWorld({
    width: world.width,
    height: world.height,
    seed: (Math.random() * 0xffffffff) >>> 0,
  });
  next.villagers = spawnVillagers(next, VILLAGERS);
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

function applyTool() {
  const pointer = input.getAction();
  const tool = ui.getTool();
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
  } else {
    const material = ui.getMaterial();
    count = pour(world, position.x, position.y, material);
    if (!count && invCount(world, material) === 0) ui.showToast('No ' + ui.name(material) + ' left. Dig some up.');
  }
  if (count) ui.hideHint();
  audio.play(tool === 'pour' && ui.getMaterial() === WATER ? 'water' : tool, count);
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

  const scroll = ui.getScroll(now);
  if (scroll) panBy(camera, world, width, height, -scroll * Math.min(0.05, (now - lastFrame) / 1000), 0);
  lastFrame = now;
  applyTool();
  for (let i = 0; i < 3; i += 1) stepWorld(world);
  if (stepVillagers(world)) audio.chime();
  updateWinState();
  renderFrame(renderer, world, camera, input.getPointer(), ui.getTool());
  ui.update(world, debugEnabled ? fps : 0, countAwakeChunks(world));
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
