import { CAPACITY, CLAY, LOOSE, STONE, WATER, invCount } from './sim.js';

const element = (id) => document.getElementById(id);
const NAMES = { [LOOSE]: 'dirt', [CLAY]: 'clay', [WATER]: 'water', [STONE]: 'stone' };

export function createUI({ onReset, onRetry, onNext, onSkip, onStorm, onQuake, onLightning, lightningLabel = () => 'Lightning storm', onToolChange }) {
  const digButton = element('tDig');
  const pourButton = element('tPour');
  const torchButton = element('tTorch');
  const pickButton = element('tPick');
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
    torchButton.classList.toggle('on', tool === 'torch');
    pickButton.classList.toggle('on', tool === 'pick');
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

  const stormButton = element('storm');
  const stormTimer = element('stormTimer');
  const quakeButton = element('quake');
  const boltButton = element('bolt');
  let shownQuake = null;
  const goal = element('goal');
  let shownPhase = '';
  let shownLeft = -1;

  let shownType = '';
  function update(world, fps, awakeChunks, phase = 'build', left = 0, type = 'survival', quakeReady = false) {
    if (quakeReady !== shownQuake) {
      shownQuake = quakeReady;
      quakeButton.hidden = !quakeReady;
      boltButton.hidden = !quakeReady;
      boltButton.textContent = lightningLabel();
    }
    if (phase !== shownPhase || left !== shownLeft || type !== shownType) {
      shownPhase = phase;
      shownLeft = left;
      shownType = type;
      stormButton.hidden = phase !== 'build' || type === 'height';
      stormButton.textContent = type === 'raid' ? 'Let them come' : 'Bring the storm';
      stormTimer.hidden = phase === 'build';
      if (type === 'raid') {
        stormTimer.textContent = phase === 'done' ? 'The wolves are gone' : 'Wolves · ' + left + ' to go';
        goal.textContent = phase === 'build' ? 'Keep the wolves away from the village' : 'Hold them off!';
      } else if (type === 'height') {
        stormTimer.textContent = 'You reached the flag';
        goal.textContent = 'Build a mound up to the flag';
      } else {
        if (phase === 'rain') stormTimer.textContent = (world.lightning ? 'Lightning · ' : 'Storm · ') + left + 's';
        else if (phase === 'settle') stormTimer.textContent = 'The rain has stopped…';
        else if (phase === 'done') stormTimer.textContent = 'Storm over';
        goal.textContent = phase === 'build' ? 'Keep your villagers safe from the storm' : 'Get them to high ground!';
      }
    }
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
  torchButton.addEventListener('click', () => setTool('torch'));
  pickButton.addEventListener('click', () => setTool('pick'));
  quakeButton.addEventListener('click', () => { hint.style.opacity = '0'; onQuake(); });
  boltButton.addEventListener('click', () => { hint.style.opacity = '0'; onLightning(); });
  for (const slot of slots) slot.button.addEventListener('click', () => setMaterial(slot.material));
  element('reset').addEventListener('click', onReset);
  element('again').addEventListener('click', () => { winElement.style.display = 'none'; onRetry(); });
  element('next').addEventListener('click', () => { winElement.style.display = 'none'; onNext(); });
  element('keep').addEventListener('click', () => { winElement.style.display = 'none'; });
  stormButton.addEventListener('click', () => { hint.style.opacity = '0'; onStorm(); });
  // Dev tool for now: always available. Later: replay or skip beaten levels.
  element('skip').addEventListener('click', () => { winElement.style.display = 'none'; onSkip(); });
  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'd') setTool('dig');
    if (key === 'p') setTool('pour');
    if (key === 't') setTool('torch');
    if (key === 'k') setTool('pick');
    if (key === '4') setMaterial(STONE);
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
    setLevel(title, hintText, type) {
      element('level').textContent = title;
      if (hintText) { hint.textContent = hintText; hint.style.opacity = '1'; } else hint.style.opacity = '0';
      shownPhase = '';
    },
    showResult(r, nextLabel) {
      const nextButton = element('next');
      nextButton.hidden = !nextLabel;
      if (nextLabel) nextButton.textContent = nextLabel;
      const stars = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars);
      element('wstars').textContent = stars;
      const angels = r.lost ? ' · ' + r.lost + (r.lost === 1 ? ' angel' : ' angels') : '';
      if (r.height) {
        element('wtitle').textContent = 'Mound complete';
        winText.textContent = 'You built it up to the flag by hand.';
      } else if (r.raid) {
        element('wtitle').textContent = r.stars === 3 ? 'They never got close'
          : r.stars === 2 ? 'Everyone made it' : r.stars === 1 ? 'Most made it' : 'The wolves won';
        winText.textContent = r.saved + ' of ' + r.total + ' villagers safe' + angels
          + (r.stars === 2 ? '. Keep every wolf well away for the third star.' : '.');
      } else {
        element('wtitle').textContent = r.stars === 3 ? 'Not a drop on them'
          : r.stars === 2 ? 'Everyone made it'
            : r.stars === 1 ? 'Most made it' : 'The storm took them';
        winText.textContent = r.saved + ' of ' + r.total + ' villagers sheltered' + angels
          + (r.stars === 2 ? '. Keep everyone dry for the third star.' : '.');
      }
      winElement.style.display = 'flex';
    },

  };
}
