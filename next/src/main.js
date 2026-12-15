import { createCamera, defaultWorldSize, panBy, resizeCamera, screenToWorld } from './camera.js';
import { createAudio } from './audio.js';
import { createInput, touchAim } from './input.js';
import { createRenderer, renderFrame, resizeRenderer } from './render.js';
import { countAwakeChunks, createWorld, dig, invCount, pour, stepWorld, WATER } from './sim.js';
import { createStorm, secondsLeft, startStorm, stepStorm } from './storm.js';
import { createUI } from './ui.js';
import { seededRandom, spawnVillagers, stepVillagers } from './villagers.js';
import { vibrate } from './platform.js';

const canvas = document.getElementById('c');
const size = defaultWorldSize(window.innerWidth, window.innerHeight);
const VILLAGERS = 8;
let siteSeed = (Math.random() * 0xffffffff) >>> 0;
let world = createWorld({ ...size, seed: siteSeed });
world.villagers = spawnVillagers(world, VILLAGERS, seededRandom(siteSeed));
const storm = createStorm();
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
if (debugEnabled) window.__hg = { get world() { return world; }, camera, screenToWorld, storm };

// New site, or the same site again ('Try again').
function resetWorld(sameSite = false) {
  if (!sameSite) siteSeed = (Math.random() * 0xffffffff) >>> 0;
  const next = createWorld({ width: world.width, height: world.height, seed: siteSeed });
  next.villagers = spawnVillagers(next, VILLAGERS, seededRandom(siteSeed));
  Object.assign(world, next);
  Object.assign(storm, createStorm());
  Object.assign(camera, createCamera(world, width, height));
}

const ui = createUI({
  onReset: () => resetWorld(false),
  onRetry: () => resetWorld(true),
  onStorm: () => { audio.unlock(); startStorm(world, storm); },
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
      if (stepVillagers(world)) audio.chime();
      const result = stepStorm(world, storm);
      if (result) ui.showResult(result);
    }
  }
  renderFrame(renderer, world, camera, input.getPointer(), ui.getTool(), storm);
  ui.update(world, debugEnabled ? fps : 0, countAwakeChunks(world), storm.phase, secondsLeft(storm));
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
