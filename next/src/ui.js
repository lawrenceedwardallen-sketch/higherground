import { CAPACITY, CLAY, LOOSE, WATER, invCount } from './sim.js';

const element = (id) => document.getElementById(id);
const NAMES = { [LOOSE]: 'dirt', [CLAY]: 'clay', [WATER]: 'water' };

export function createUI({ onReset, onToolChange }) {
  const digButton = element('tDig');
  const pourButton = element('tPour');
  const pourLabel = element('pourLabel');
  const slots = Array.from(document.querySelectorAll('#inv .slot')).map((button) => ({
    button,
    material: Number(button.dataset.m),
    count: button.querySelector('span'),
    fill: button.querySelector('u'),
    shown: -1,
  }));
  const hint = element('hint');
  const toastElement = element('toast');
  const winElement = element('win');
  const winText = element('wtxt');
  const debugElement = element('debug');
  const debugEnabled = new URLSearchParams(location.search).has('debug');
  const popElement = element('pop');
  let shownPop = '';
  let tool = 'dig';
  let material = LOOSE;
  // Edge arrows: hold to scroll sideways.
  let scrollDir = 0;
  let scrollSince = 0;
  for (const [id, dir] of [['goLeft', -1], ['goRight', 1]]) {
    const button = element(id);
    const start = (event) => {
      event.preventDefault();
      scrollDir = dir;
      scrollSince = performance.now();
      button.classList.add('held');
      try { button.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    };
    const stop = () => {
      if (scrollDir === dir) scrollDir = 0;
      button.classList.remove('held');
    };
    button.addEventListener('pointerdown', start);
    button.addEventListener('pointerup', stop);
    button.addEventListener('pointercancel', stop);
    button.addEventListener('lostpointercapture', stop);
  }
  let lastToast = '';
  let toastTime = 0;
  let toastTimer;

  debugElement.hidden = !debugEnabled;

  function setTool(nextTool) {
    tool = nextTool;
    digButton.classList.toggle('on', tool === 'dig');
    pourButton.classList.toggle('on', tool === 'pour');
    onToolChange();
  }

  // Picking a material selects it for pouring and switches to Pour.
  function setMaterial(next) {
    material = next;
    for (const slot of slots) slot.button.classList.toggle('on', slot.material === material);
    pourLabel.textContent = 'Pour ' + NAMES[material];
    setTool('pour');
  }

  function showToast(message) {
    const now = performance.now();
    if (message === lastToast && now - toastTime < 1800) return;
    lastToast = message;
    toastTime = now;
    toastElement.textContent = message;
    toastElement.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastElement.style.opacity = '0'; }, 1300);
  }

  function update(world, fps, awakeChunks) {
    for (const slot of slots) {
      const n = invCount(world, slot.material);
      if (n === slot.shown) continue;
      slot.shown = n;
      slot.count.textContent = n;
      slot.fill.style.width = (n / CAPACITY * 100) + '%';
      slot.button.classList.toggle('empty', n === 0);
    }
    const popText = world.villagers ? world.villagers.length + (world.lost ? ' · lost ' + world.lost : '') : '';
    if (popText !== shownPop) {
      shownPop = popText;
      popElement.textContent = popText;
    }
    if (debugEnabled) {
      debugElement.textContent = fps + ' fps · ' + awakeChunks + ' awake chunks';
    }
  }

  digButton.addEventListener('click', () => setTool('dig'));
  pourButton.addEventListener('click', () => setTool('pour'));
  for (const slot of slots) slot.button.addEventListener('click', () => setMaterial(slot.material));
  element('reset').addEventListener('click', onReset);
  element('again').addEventListener('click', onReset);
  element('keep').addEventListener('click', () => { winElement.style.display = 'none'; });
  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'd') setTool('dig');
    if (key === 'p') setTool('pour');
    if (key === '1') setMaterial(LOOSE);
    if (key === '2') setMaterial(CLAY);
    if (key === '3') setMaterial(WATER);
  });

  setMaterial(LOOSE);
  setTool('dig');

  return {
    getTool: () => tool,
    // Sideways scroll speed in screen pixels per second: starts gentle,
    // speeds up the longer an arrow is held.
    getScroll(now) {
      if (!scrollDir) return 0;
      const held = (now - scrollSince) / 1000;
      return scrollDir * (held < 0.5 ? 420 : 900);
    },
    getMaterial: () => material,
    name: (m) => NAMES[m],
    update,
    showToast,
    hideHint() { hint.style.opacity = '0'; },
    showWin(moved) {
      winText.textContent = 'You moved ' + moved.toLocaleString() + ' grains of earth by hand.';
      winElement.style.display = 'flex';
    },
  };
}
