import { BUCKET_CAPACITY, CLAY, LOOSE, WATER_CAPACITY, loadCount, loadTop } from './sim.js';

const element = (id) => document.getElementById(id);

export function createUI({ onReset, onToolChange }) {
  const digButton = element('tDig');
  const pourButton = element('tPour');
  const waterButton = element('tWater');
  const bucketNumber = element('bn');
  const bucketCapacity = element('bc');
  const bucketFill = element('fill');
  const clayFill = element('cfill');
  const dirtNumber = element('dn');
  const clayNumber = element('cn');
  const pourLabel = element('pourLabel');
  const waterNumber = element('wn');
  const waterFill = element('wfill');
  const waterCapacity = element('wc');
  const hint = element('hint');
  const toastElement = element('toast');
  const winElement = element('win');
  const winText = element('wtxt');
  const debugElement = element('debug');
  const debugEnabled = new URLSearchParams(location.search).has('debug');
  let tool = 'dig';
  let shownBucket = -1;
  let shownWater = -1;
  let lastToast = '';
  let toastTime = 0;
  let toastTimer;

  bucketCapacity.textContent = BUCKET_CAPACITY;
  waterCapacity.textContent = WATER_CAPACITY;
  debugElement.hidden = !debugEnabled;

  function setTool(nextTool) {
    tool = nextTool;
    digButton.classList.toggle('on', tool === 'dig');
    pourButton.classList.toggle('on', tool === 'pour');
    waterButton.classList.toggle('on', tool === 'water');
    onToolChange();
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
    if (world.bucket !== shownBucket) {
      shownBucket = world.bucket;
      const dirt = loadCount(world, LOOSE);
      const clay = loadCount(world, CLAY);
      bucketNumber.textContent = world.bucket;
      dirtNumber.textContent = dirt;
      clayNumber.textContent = clay;
      bucketFill.style.width = (dirt / BUCKET_CAPACITY * 100) + '%';
      clayFill.style.width = (clay / BUCKET_CAPACITY * 100) + '%';
      const next = loadTop(world);
      pourLabel.textContent = next === CLAY ? 'Pour clay' : next === LOOSE ? 'Pour dirt' : 'Pour';
    }
    if (world.waterBucket !== shownWater) {
      shownWater = world.waterBucket;
      waterNumber.textContent = world.waterBucket;
      waterFill.style.width = (world.waterBucket / WATER_CAPACITY * 100) + '%';
    }
    if (debugEnabled) {
      debugElement.textContent = fps + ' fps · ' + awakeChunks + ' awake chunks';
    }
  }

  digButton.addEventListener('click', () => setTool('dig'));
  pourButton.addEventListener('click', () => setTool('pour'));
  waterButton.addEventListener('click', () => setTool('water'));
  element('reset').addEventListener('click', onReset);
  element('again').addEventListener('click', onReset);
  element('keep').addEventListener('click', () => { winElement.style.display = 'none'; });
  window.addEventListener('keydown', (event) => {
    if (event.key === '1' || event.key.toLowerCase() === 'd') setTool('dig');
    if (event.key === '2' || event.key.toLowerCase() === 'p') setTool('pour');
    if (event.key === '3' || event.key.toLowerCase() === 'w') setTool('water');
  });

  return {
    getTool: () => tool,
    update,
    showToast,
    hideHint() { hint.style.opacity = '0'; },
    showWin(moved) {
      winText.textContent = 'You moved ' + moved.toLocaleString() + ' grains of earth by hand.';
      winElement.style.display = 'flex';
    },
  };
}
