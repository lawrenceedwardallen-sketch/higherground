import { BUCKET_CAPACITY } from './sim.js';

const element = (id) => document.getElementById(id);

export function createUI({ onReset, onToolChange }) {
  const digButton = element('tDig');
  const pourButton = element('tPour');
  const bucketNumber = element('bn');
  const bucketCapacity = element('bc');
  const bucketFill = element('fill');
  const hint = element('hint');
  const toastElement = element('toast');
  const winElement = element('win');
  const winText = element('wtxt');
  const debugElement = element('debug');
  const debugEnabled = new URLSearchParams(location.search).has('debug');
  let tool = 'dig';
  let shownBucket = -1;
  let lastToast = '';
  let toastTime = 0;
  let toastTimer;

  bucketCapacity.textContent = BUCKET_CAPACITY;
  debugElement.hidden = !debugEnabled;

  function setTool(nextTool) {
    tool = nextTool;
    digButton.classList.toggle('on', tool === 'dig');
    pourButton.classList.toggle('on', tool === 'pour');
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
      bucketNumber.textContent = world.bucket;
      bucketFill.style.width = (world.bucket / BUCKET_CAPACITY * 100) + '%';
    }
    if (debugEnabled) {
      debugElement.textContent = fps + ' fps · ' + awakeChunks + ' awake chunks';
    }
  }

  digButton.addEventListener('click', () => setTool('dig'));
  pourButton.addEventListener('click', () => setTool('pour'));
  element('reset').addEventListener('click', onReset);
  element('again').addEventListener('click', onReset);
  element('keep').addEventListener('click', () => { winElement.style.display = 'none'; });
  window.addEventListener('keydown', (event) => {
    if (event.key === '1' || event.key.toLowerCase() === 'd') setTool('dig');
    if (event.key === '2' || event.key.toLowerCase() === 'p') setTool('pour');
  });

  return {
    getTool: () => tool,
    update,
    showToast,
    hideHint() { hint.style.opacity = '0'; },
    showWin(moved) {
      winText.textContent = 'You moved ' + moved.toLocaleString() + ' grains of dirt by hand. Next would come clay and the pickaxe (not built yet).';
      winElement.style.display = 'flex';
    },
  };
}
