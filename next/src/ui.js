import { CAPACITY, CLAY, LIME, LOOSE, SAND, STONE, WATER, invCount } from './sim.js';

const element = (id) => document.getElementById(id);
const NAMES = { [LOOSE]: 'dirt', [CLAY]: 'clay', [WATER]: 'water', [STONE]: 'stone', [LIME]: 'lime', [SAND]: 'sand' };

export function createUI({ onReset, onRetry, onNext, onSkip, onStorm, onQuake, onLightning, lightningLabel = () => 'Lightning storm', onToolChange, onPlay = () => {}, onFree = () => {}, onSandbox = () => {}, onMenu = () => {}, onPickLevel = () => {}, onDisaster = () => {}, disasterNames = [], onNewGame = () => {}, onLab = () => {}, onUndo = () => {}, onClear = () => {}, onConfirm = () => {}, onCancel = () => {}, hasPending = () => false, onHome = () => {} }) {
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
  let shownCapacity = CAPACITY;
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
    const button = { dig: digButton, pour: pourButton, torch: torchButton, pick: pickButton }[nextTool];
    if (button && button.hidden) return;
    tool = nextTool;
    digButton.classList.toggle('on', tool === 'dig');
    pourButton.classList.toggle('on', tool === 'pour');
    torchButton.classList.toggle('on', tool === 'torch');
    pickButton.classList.toggle('on', tool === 'pick');
    onToolChange();
  }

  // Picking a material selects it for pouring and switches to Pour.
  function setMaterial(next) {
    const slot = slots.find((s) => s.material === next);
    if (slot && slot.button.hidden) return;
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
  const disastersButton = element('disasters');
  const disasterPanel = element('dpanel');
  let shownSandbox = null;
  for (const name of disasterNames) {
    const b = document.createElement('button');
    b.textContent = name;
    b.addEventListener('click', () => { disasterPanel.hidden = true; hint.style.opacity = '0'; onDisaster(name); });
    disasterPanel.append(b);
  }
  disastersButton.addEventListener('click', () => { disasterPanel.hidden = !disasterPanel.hidden; if (!disasterPanel.hidden) hint.style.opacity = '0'; });
  let shownQuake = null;
  const goal = element('goal');
  let shownPhase = '';
  let shownLeft = -1;

  let shownType = '';
  let shownHouses = '';
  function update(world, fps, awakeChunks, phase = 'build', left = 0, type = 'survival', quakeReady = false, sandbox = false) {
    updatePending();
    if (type === 'lab' || type === 'home') {
      const houses = world.houses || [];
      const room = houses.reduce((a, h) => a + h.capacity, 0);
      const text = world.homeStatus || (houses.length ? 'Houses: ' + houses.length + ' · room for ' + room : 'Sketch it, adjust it, tap it to build');
      if (text !== shownHouses) { shownHouses = text; goal.textContent = text; }
    }
    if (sandbox !== shownSandbox) {
      shownSandbox = sandbox;
      disastersButton.hidden = !sandbox;
      disasterPanel.hidden = true;
      shownPhase = '';
    }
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
      stormButton.hidden = phase !== 'build' || type === 'height' || type === 'sandbox' || type === 'lab' || type === 'home';
      stormButton.textContent = type === 'raid' ? 'Let them come' : 'Bring the storm';
      stormTimer.hidden = phase === 'build';
      if (type === 'raid') {
        stormTimer.textContent = phase === 'done' ? 'The wolves are gone' : 'Wolves · ' + left + ' to go';
        goal.textContent = phase === 'build' ? 'Keep the wolves away from the village' : 'Hold them off!';
      } else if (type === 'sandbox' || type === 'lab' || type === 'home') {
        stormTimer.hidden = phase === 'build';
        stormTimer.textContent = phase === 'rain' ? (world.lightning ? 'Lightning · ' : 'Storm · ') + left + 's' : 'Settling…';
        if (type === 'sandbox') goal.textContent = 'Sandbox: build anything, break anything';
      } else if (type === 'height') {
        stormTimer.textContent = 'You reached the flag';
        goal.textContent = 'Build up to the flag';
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
      slot.fill.style.width = Math.min(100, n / shownCapacity * 100) + '%';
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
  element('wHome').addEventListener('click', () => { winElement.style.display = 'none'; onHome(); });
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
    if (key === '5') setMaterial(LIME);
    if (key === '6') setMaterial(SAND);
    if (key === '1') setMaterial(LOOSE);
    if (key === '2') setMaterial(CLAY);
    if (key === '3') setMaterial(WATER);
  });

  setMaterial(LOOSE);
  setTool('dig');

  // --- Title screen and level select -------------------------------------
  const titleScreen = element('title');
  const levelsScreen = element('levels');
  const toolButtons = { dig: digButton, pour: pourButton, torch: torchButton, pick: pickButton };
  element('tPlay').addEventListener('click', () => { hideScreens(); onPlay(); });
  element('tLevels').addEventListener('click', () => { titleScreen.classList.remove('on'); levelsScreen.classList.add('on'); });
  element('tFree').addEventListener('click', () => { hideScreens(); onFree(); });
  element('tSandbox').addEventListener('click', () => { hideScreens(); onSandbox(); });
  // --- Build Lab ------------------------------------------------------------
  let labOn = false;
  let labShape = 'wall';
  let labMaterial = Number(document.querySelector('#labMats .slot').dataset.m);
  const labShapeButtons = Array.from(document.querySelectorAll('#labTools .tool'));
  const labMatButtons = Array.from(document.querySelectorAll('#labMats .slot'));
  for (const b of labShapeButtons) b.addEventListener('click', () => {
    labShape = b.dataset.shape;
    for (const o of labShapeButtons) o.classList.toggle('on', o === b);
    onToolChange();
  });
  for (const b of labMatButtons) b.addEventListener('click', () => {
    labMaterial = Number(b.dataset.m);
    for (const o of labMatButtons) o.classList.toggle('on', o === b);
    // Picking a material while erasing or torching goes back to building.
    if (labShape === 'erase' || labShape === 'torch') labShapeButtons[0].click();
  });
  element('tLab').addEventListener('click', () => { hideScreens(); onLab(); });
  element('tHome').addEventListener('click', () => { hideScreens(); onHome(); });
  // Home: stock counts on the material buttons, and the cost on Build ✓.
  const STOCK_OF = { 1: 1, 7: 7, 11: 11, 16: 16, 23: 23, 24: 'wood', 25: 'wood', 250: 'wood' };
  let shownStock = '';
  function setStock(stock, cost) {
    const key = JSON.stringify(stock) + JSON.stringify(cost ? [...cost] : null);
    if (key === shownStock) return;
    shownStock = key;
    for (const b of labMatButtons) {
      let ct = b.querySelector('.ct');
      if (!ct) { ct = document.createElement('span'); ct.className = 'ct'; b.append(ct); }
      const k = STOCK_OF[b.dataset.m];
      ct.textContent = k === undefined ? '' : String(stock[k] || 0);
    }
    const ok = element('labOk');
    if (cost && cost.size) {
      const names = { 1: 'dirt', 7: 'clay', 11: 'brick', 16: 'stone', 23: 'glass', wood: 'wood' };
      ok.textContent = 'Build ✓ · ' + [...cost].map(([k, n]) => n + ' ' + names[k]).join(', ');
    } else ok.textContent = 'Build ✓';
  }
  element('undo').addEventListener('click', () => onUndo());
  element('labOk').addEventListener('click', () => onConfirm());
  element('labNo').addEventListener('click', () => onCancel());
  const pendingBar = element('labPending');
  let shownPending = null;
  function updatePending() {
    const on = labOn && hasPending();
    if (on !== shownPending) { shownPending = on; pendingBar.hidden = !on; }
  }
  element('clear').addEventListener('click', () => onClear());
  let homeOn = false;
  function setLab(on, isHome = false) {
    labOn = on;
    homeOn = on && isHome;
    document.body.classList.toggle('lab', on);
    document.body.classList.toggle('home', homeOn);
    element('undo').hidden = !on;
    element('clear').hidden = !on || homeOn;
    element('disasters').textContent = on ? 'Test ▾' : 'Disasters ▾';
  }

  // New game: a second tap within 3 s confirms, so progress isn't wiped by accident.
  const newButton = element('tNew');
  let newArmed = 0;
  newButton.addEventListener('click', () => {
    if (newArmed && performance.now() - newArmed < 3000) {
      newArmed = 0;
      newButton.classList.remove('confirm');
      newButton.textContent = 'New game';
      onNewGame();
      return;
    }
    newArmed = performance.now();
    newButton.classList.add('confirm');
    newButton.textContent = 'Tap again to erase your progress';
    setTimeout(() => {
      if (performance.now() - newArmed >= 2900) { newButton.classList.remove('confirm'); newButton.textContent = 'New game'; }
    }, 3000);
  });
  element('lBack').addEventListener('click', () => { levelsScreen.classList.remove('on'); titleScreen.classList.add('on'); });
  element('menu').addEventListener('click', () => { winElement.style.display = 'none'; onMenu(); });
  function hideScreens() {
    document.body.classList.remove('menu');
    titleScreen.classList.remove('on');
    levelsScreen.classList.remove('on');
  }
  // eras: [{ name, levels: [{ index, name, stars, locked, next }] }]
  function showTitle(population, playLabel, eras) {
    element('tPop').textContent = population;
    element('tPlay').textContent = playLabel;
    const list = element('eraList');
    list.textContent = '';
    eras.forEach((era, n) => {
      const box = document.createElement('section');
      box.className = 'era';
      const h = document.createElement('h3');
      h.textContent = 'Era ' + (n + 1) + ' · ' + era.name;
      const grid = document.createElement('div');
      for (const lv of era.levels) {
        const b = document.createElement('button');
        b.className = 'lv' + (lv.locked ? ' locked' : '') + (lv.next ? ' next' : '');
        b.disabled = lv.locked;
        b.setAttribute('aria-label', lv.name + (lv.locked ? ', locked' : ', ' + lv.stars + ' stars'));
        const num = document.createElement('b');
        num.textContent = lv.index + 1;
        const nm = document.createElement('span');
        nm.textContent = lv.name;
        const st = document.createElement('i');
        st.textContent = lv.need ? '🏠 ' + lv.need : lv.locked ? '' : '★'.repeat(lv.stars) + '☆'.repeat(3 - lv.stars);
        if (lv.need) { b.disabled = false; b.setAttribute('aria-label', lv.name + ', needs ' + lv.need + ' villagers housed'); }
        b.append(num, nm, st);
        b.addEventListener('click', () => { hideScreens(); onPickLevel(lv.index); });
        grid.append(b);
      }
      box.append(h, grid);
      list.append(box);
    });
    levelsScreen.classList.remove('on');
    titleScreen.classList.add('on');
    document.body.classList.add('menu');
  }
  // Show only the tools and materials this level has unlocked.
  function setUnlocks(tools, carry, capacity) {
    for (const [name, button] of Object.entries(toolButtons)) button.hidden = !tools.includes(name);
    for (const slot of slots) slot.button.hidden = !carry.includes(slot.material);
    shownCapacity = capacity;
    for (const slot of slots) slot.shown = -1;
    if (!tools.includes(tool)) setTool('dig');
    if (!carry.includes(material)) { material = LOOSE; for (const slot of slots) slot.button.classList.toggle('on', slot.material === material); pourLabel.textContent = 'Pour ' + NAMES[material]; }
  }

  return {
    setLab,
    setStock,
    isLab: () => labOn,
    getLabShape: () => labShape,
    getLabMaterial: () => labMaterial,
    showTitle,
    hideScreens,
    setUnlocks,
    getTool: () => (labOn ? labShape : tool),
    // Sideways scroll speed in screen pixels per second: starts gentle,
    // speeds up the longer an arrow is held.
    getScroll(now) {
      if (!scrollDir) return 0;
      const held = (now - scrollSince) / 1000;
      return scrollDir * (held < 0.5 ? 420 : 900);
    },
    getMaterial: () => (labOn ? labMaterial : material),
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
        element('wtitle').textContent = 'Built to the flag';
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
      if (r.note) winText.textContent += ' ' + r.note;
      winElement.style.display = 'flex';
    },

  };
}
