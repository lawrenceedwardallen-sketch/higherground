// Tower prototype: rendering and touch UI.
import * as T from './tower.js';

const SW = 60;      // slot width, world px
const FH = 76;      // floor height, world px
const WALL = 5;     // timber frame thickness
const SLAB = 7;     // floor beam under each room
const MARGIN = 14;  // space shown either side of the tower
const DOCK = 80;    // dock out to the left
const BASE = 40;    // concrete base under the bottom floor
const WATER = -22;  // water surface (world y)
const KEY = 'higherground.tower';

const canvas = document.getElementById('view');
const mainCtx = canvas.getContext('2d');
let ctx = mainCtx;  // drawing helpers draw into whichever context is current
// Cached layers: the sky and backdrop, the tower, and its reflection only
// redraw when the camera or the tower changes, not every frame.
function makeLayer() { const c = document.createElement('canvas'); return { c, x: c.getContext('2d'), key: '' }; }
const layers = { bg: makeLayer(), tower: makeLayer(), refl: makeLayer() };
function paintLayer(L, key, fn) {
  if (L.c.width !== canvas.width || L.c.height !== canvas.height) { L.c.width = canvas.width; L.c.height = canvas.height; L.key = ''; }
  if (L.key === key) return false;
  L.key = key;
  const main = ctx;
  ctx = L.x;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, L.c.width, L.c.height);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  fn();
  ctx = main;
  return true;
}
const $ = (id) => document.getElementById(id);

let t = load() || T.createTower((Date.now() & 0xffff) + 1);
let W = 0, H = 0, DPR = 1, fit = 1;
const cam = { x: -MARGIN - DOCK, y: 0, s: 1 };
let mode = 'idle';       // idle | place
let placeType = null;
let ghosts = [];
let sheetRoom = null;    // room whose sheet is open
let sheetKind = null;    // room | build | scavenge | person
let drag = null;         // { v, x, y }
let logSeen = t.log.length;
let dirty = false;

// ---------- canvas and camera ----------
function resize() {
  const r = canvas.getBoundingClientRect();
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = r.width; H = r.height;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  const nf = W / (T.COLS * SW + MARGIN * 2 + DOCK);
  if (!fit || Math.abs(cam.s - fit) < 1e-6) cam.s = nf;
  fit = nf;
  clampCam();
}
const groundY = () => H - 200;
const sx = (wx) => (wx - cam.x) * cam.s;
const sy = (wy) => groundY() - (wy - cam.y) * cam.s;
const wx = (x) => x / cam.s + cam.x;
const wy = (y) => (groundY() - y) / cam.s + cam.y;
function clampCam() {
  const top = (T.topFloor(t) + 2) * FH;
  cam.y = Math.max(-60, Math.min(top, cam.y));
  const viewW = W / cam.s;
  const minX = -MARGIN - DOCK - 40, maxX = T.COLS * SW + MARGIN + 40 - viewW;
  cam.x = maxX < minX ? (minX + maxX) / 2 : Math.max(minX, Math.min(maxX, cam.x));
}
window.addEventListener('resize', resize);

// ---------- colours and patterns ----------
// Time of day after the concept art: an overcast blue-grey day, a pink
// dusk, a deep blue night. 'tint' multiplies the whole scene; 'lamp' is
// how strongly the lamps glow.
const KEYS = [
  [0.00, [235, 200, 200], 0.55],
  [0.07, [255, 255, 255], 0.2],
  [0.55, [255, 255, 255], 0.2],
  [0.64, [250, 200, 196], 0.6],
  [0.72, [150, 140, 175], 0.85],
  [0.78, [48, 60, 102], 1],
  [0.96, [48, 60, 102], 1],
  [1.00, [235, 200, 200], 0.55],
];
function skyAt(p) {
  for (let i = 0; i < KEYS.length - 1; i += 1) {
    const a = KEYS[i], b = KEYS[i + 1];
    if (p >= a[0] && p <= b[0]) {
      const f = (p - a[0]) / (b[0] - a[0] || 1);
      return { tint: a[1].map((c, j) => Math.round(c + (b[1][j] - c) * f)), lamp: a[2] + (b[2] - a[2]) * f,
        light: 1 - (a[2] + (b[2] - a[2]) * f) * 0.75 };
    }
  }
  return { tint: [255, 255, 255], lamp: 0.2, light: 1 };
}
const backdrop = new Image();
backdrop.src = './art/backdrop1.jpg';
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

const WALL_LOOK = {
  plain: '#cbb896', stripes: '#d6e5cc', floral: '#f4d8dd', brickwall: '#a6543d', planks: '#b98a5a', tile: '#dcecef', gold: '#5c2434',
};
const FLOOR_LOOK = { boards: '#6e4b2e', carpet: '#8e3b46', checker: '#ddd', stone: '#8d8a84', rug: '#8a5a34' };

function wallpaper(id, x, y, w, h) {
  ctx.fillStyle = WALL_LOOK[id] || WALL_LOOK.plain;
  ctx.fillRect(x, y, w, h);
  const s = cam.s;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (id === 'stripes') {
    ctx.fillStyle = '#b8cfae';
    for (let i = 0; i < w; i += 9 * s) ctx.fillRect(x + i, y, 4 * s, h);
  } else if (id === 'floral') {
    for (let j = 0, r = 0; j < h; j += 12 * s, r += 1) for (let i = (r % 2) * 6 * s; i < w; i += 12 * s) {
      ctx.fillStyle = '#d77892'; ctx.beginPath(); ctx.arc(x + i + 3 * s, y + j + 4 * s, 2 * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#7fae6c'; ctx.fillRect(x + i + 4 * s, y + j + 6 * s, 2 * s, 1.4 * s);
    }
  } else if (id === 'brickwall') {
    ctx.strokeStyle = 'rgba(240,220,200,.45)'; ctx.lineWidth = Math.max(1, 0.8 * s);
    for (let j = 0, r = 0; j < h; j += 6 * s, r += 1) {
      ctx.beginPath(); ctx.moveTo(x, y + j); ctx.lineTo(x + w, y + j); ctx.stroke();
      for (let i = (r % 2) * 6 * s; i < w; i += 12 * s) { ctx.beginPath(); ctx.moveTo(x + i, y + j); ctx.lineTo(x + i, y + j + 6 * s); ctx.stroke(); }
    }
  } else if (id === 'planks') {
    ctx.fillStyle = 'rgba(80,45,20,.35)';
    for (let i = 0; i < w; i += 10 * s) ctx.fillRect(x + i, y, Math.max(1, 0.8 * s), h);
  } else if (id === 'tile') {
    ctx.strokeStyle = '#b3d1d6'; ctx.lineWidth = Math.max(1, 0.7 * s);
    for (let i = 0; i < w; i += 8 * s) { ctx.beginPath(); ctx.moveTo(x + i, y); ctx.lineTo(x + i, y + h); ctx.stroke(); }
    for (let j = 0; j < h; j += 8 * s) { ctx.beginPath(); ctx.moveTo(x, y + j); ctx.lineTo(x + w, y + j); ctx.stroke(); }
  } else if (id === 'gold') {
    ctx.fillStyle = '#c9a43a';
    for (let j = 0, r = 0; j < h; j += 10 * s, r += 1) for (let i = (r % 2) * 5 * s; i < w; i += 10 * s) {
      ctx.beginPath(); ctx.moveTo(x + i, y + j - 2.5 * s); ctx.lineTo(x + i + 2.5 * s, y + j); ctx.lineTo(x + i, y + j + 2.5 * s); ctx.lineTo(x + i - 2.5 * s, y + j); ctx.fill();
    }
  } else {
    ctx.fillStyle = 'rgba(0,0,0,.03)';
    for (let i = 0; i < w; i += 14 * s) ctx.fillRect(x + i, y, 7 * s, h);
  }
  ctx.restore();
}
function floorStrip(id, x, y, w, h) {
  const s = cam.s;
  ctx.fillStyle = FLOOR_LOOK[id] || FLOOR_LOOK.boards;
  ctx.fillRect(x, y, w, h);
  if (id === 'checker') {
    ctx.fillStyle = '#333';
    for (let i = 0, k = 0; i < w; i += 4 * s, k += 1) for (let j = 0, m = 0; j < h; j += 3 * s, m += 1) if ((k + m) % 2) ctx.fillRect(x + i, y + j, 4 * s, 3 * s);
  } else if (id === 'stone') {
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    for (let i = 7 * s; i < w; i += 13 * s) ctx.fillRect(x + i, y, Math.max(1, s * 0.8), h);
  } else if (id === 'carpet') {
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x, y, w, 1.2 * s);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    for (let i = 11 * s; i < w; i += 17 * s) ctx.fillRect(x + i, y, Math.max(1, s * 0.8), h);
    if (id === 'rug') {
      ctx.fillStyle = '#b8483a'; ctx.fillRect(x + w * 0.2, y - 1 * s, w * 0.6, 2.2 * s);
      ctx.fillStyle = '#e8b04a'; ctx.fillRect(x + w * 0.2, y - 0.2 * s, w * 0.6, 0.7 * s);
    }
  }
}

// ---------- sprites (drawn in world units from a floor-left anchor) ----------
function box(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(sx(x), sy(y + h), w * cam.s, h * cam.s); }
function circ(x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(sx(x), sy(y), r * cam.s, 0, 7); ctx.fill(); }

function furniture(item, cx, fy, lit, i) {
  switch (item) {
    case 'bed':
      box(cx - 11, fy, 22, 5, '#6b4226'); box(cx - 11, fy, 2, 11, '#6b4226');
      box(cx - 9, fy + 5, 20, 3, '#f4efe6'); box(cx - 3, fy + 5, 14, 3.4, ['#5b8def', '#d9534f', '#5cb85c', '#f0ad4e'][i % 4]);
      box(cx - 9, fy + 8, 5, 2.4, '#fff'); break;
    case 'table':
      box(cx - 8, fy + 9, 16, 2, '#8b5a2b'); box(cx - 7, fy, 1.6, 9, '#6b4226'); box(cx + 5.4, fy, 1.6, 9, '#6b4226');
      box(cx - 2, fy + 11, 3, 3, '#e6e1d6'); break;
    case 'lamp':
      if (lit) { const g = ctx.createRadialGradient(sx(cx), sy(fy + 20), 1, sx(cx), sy(fy + 20), 26 * cam.s); g.addColorStop(0, 'rgba(255,214,130,.55)'); g.addColorStop(1, 'rgba(255,214,130,0)'); ctx.fillStyle = g; ctx.fillRect(sx(cx - 26), sy(fy + 46), 52 * cam.s, 52 * cam.s); }
      box(cx - 3, fy, 6, 1.5, '#444'); box(cx - 0.6, fy, 1.2, 18, '#444');
      ctx.fillStyle = lit ? '#ffe3a0' : '#e7c98c';
      ctx.beginPath(); ctx.moveTo(sx(cx - 3), sy(fy + 23)); ctx.lineTo(sx(cx + 3), sy(fy + 23)); ctx.lineTo(sx(cx + 5), sy(fy + 17)); ctx.lineTo(sx(cx - 5), sy(fy + 17)); ctx.fill(); break;
    case 'plant':
      box(cx - 3.5, fy, 7, 6, '#b5653a');
      circ(cx, fy + 10, 4.5, '#4f8f45'); circ(cx - 3, fy + 8, 3.2, '#5ea653'); circ(cx + 3, fy + 9, 3.2, '#3f7a38'); break;
    case 'shelf':
      box(cx - 7, fy, 14, 26, '#6b4226');
      for (let r = 0; r < 3; r += 1) {
        box(cx - 6, fy + 2 + r * 8, 12, 6, '#3a2616');
        ['#c0392b', '#2980b9', '#f1c40f', '#27ae60', '#8e44ad'].forEach((c, k) => { if ((k + r) % 4 !== 3) box(cx - 5.5 + k * 2.3, fy + 2 + r * 8, 1.8, 5 - ((k + r) % 2), c); });
      } break;
    case 'painting':
      box(cx - 8, fy + 28, 16, 12, '#c9a43a'); box(cx - 6.5, fy + 29.5, 13, 9, '#7fb4d8');
      box(cx - 6.5, fy + 29.5, 13, 3.5, '#6a9a4e'); circ(cx + 3, fy + 36, 1.6, '#f6d66b'); break;
    case 'hearth':
      box(cx - 11, fy, 22, 20, '#8d8a84'); box(cx - 12, fy + 20, 24, 3, '#6f6c66');
      box(cx - 6, fy, 12, 11, '#2a1a12');
      circ(cx, fy + 3, 4, lit ? '#ff9a2e' : '#e0761f'); circ(cx, fy + 5, 2.2, '#ffd35a'); break;
    case 'piano':
      box(cx - 11, fy, 22, 16, '#2b1d16'); box(cx - 10, fy + 9, 20, 2.5, '#f5f1e8');
      for (let k = 0; k < 7; k += 1) box(cx - 9 + k * 2.8, fy + 10, 1, 1.5, '#222'); break;
    default: break;
  }
}

function equipment(room, x0, fy, w, working) {
  const cx = x0 + w / 2;
  if (room.type === 'workshop') {
    box(x0 + 10, fy, 2, 11, '#5a3a22'); box(x0 + 40, fy, 2, 11, '#5a3a22'); box(x0 + 8, fy + 11, 36, 3, '#9a6a3c');
    box(x0 + 14, fy + 14, 9, 2, '#bbb'); box(x0 + 30, fy + 14, 2, 6, '#7a4f2a');
    for (let i = 0; i < 3; i += 1) circ(x0 + w - 18 + (i % 2) * 6, fy + 3 + i * 4.5, 3, '#a0703f');
  } else if (room.type === 'kiln') {
    ctx.fillStyle = '#9b4a34';
    ctx.beginPath(); ctx.moveTo(sx(cx - 16), sy(fy)); ctx.lineTo(sx(cx - 16), sy(fy + 16));
    ctx.arc(sx(cx), sy(fy + 16), 16 * cam.s, Math.PI, 0); ctx.lineTo(sx(cx + 16), sy(fy)); ctx.fill();
    box(cx - 7, fy, 14, 11, '#2a1410');
    circ(cx, fy + 4, working ? 5 : 3, working ? '#ffb347' : '#a0522d');
    box(cx + 6, fy + 30, 4, 12, '#7a3a2a');
    for (let i = 0; i < 3; i += 1) box(x0 + w - 18, fy + i * 4, 12, 3.5, '#a8402c');
  } else if (room.type === 'quarry') {
    circ(cx - 10, fy + 6, 9, '#8d8a84'); circ(cx + 6, fy + 5, 7, '#a19d96'); circ(cx - 2, fy + 13, 6, '#9a968f');
    box(cx + 14, fy, 1.5, 14, '#6b4226'); box(cx + 11, fy + 13, 8, 2, '#777');
  } else if (room.type === 'garden') {
    ctx.fillStyle = 'rgba(150,215,240,.35)'; ctx.fillRect(sx(x0), sy(fy + FH - SLAB - WALL), w * cam.s, (FH - SLAB - WALL) * cam.s);
    for (let i = 0; i < 3; i += 1) {
      const px = x0 + 8 + i * (w - 16) / 3;
      box(px, fy, (w - 16) / 3 - 3, 6, '#7a4f2a');
      for (let k = 0; k < 3; k += 1) {
        circ(px + 3 + k * 5, fy + 9 + (k % 2) * 2, 2.6, '#4f8f45');
        circ(px + 3 + k * 5, fy + 12 + (k % 2) * 2, 1.6, ['#e84393', '#f1c40f', '#ff7f50'][(i + k) % 3]);
      }
    }
  }
}

// ---------- drawing ----------
function horizon() {
  // The backdrop follows the camera at a third of the speed: parallax.
  const band = Math.min(H * 0.26, 240);
  return { y: groundY() + cam.y * cam.s * 0.3 - FH * 1.2 * cam.s, band };
}

function draw() {
  const p = T.phase(t);
  const sky = skyAt(p);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  const hz = horizon();
  const camKey = `${W},${H},${DPR},${cam.s.toFixed(4)},${cam.x.toFixed(2)},${cam.y.toFixed(2)}`;
  paintLayer(layers.bg, camKey + backdrop.complete, () => paintBackground(hz));
  ctx.drawImage(layers.bg.c, 0, 0, W, H);
  const wy0 = hz.y - 2;
  const now = performance.now() / 1000;
  ctx.fillStyle = 'rgba(220,228,235,.10)';
  for (let i = 0; i < 60; i += 1) {
    const yy = wy0 + ((i * 37) % 100) / 100 * (H - wy0);
    const depth = (yy - wy0) / (H - wy0);
    const xx = (((i * 173) % W) + now * (6 + depth * 14)) % (W + 80) - 40;
    ctx.fillRect(xx, yy, 14 + depth * 40, 1 + depth * 1.5);
  }

  // The tower, cached; then its reflection, broken up by ripples.
  const working = t.rooms.filter((r) => T.ROOMS[r.type].makes && T.dayPart(t) === 'day' && T.workers(t, r).some((v) => T.inRoom(v, r))).map((r) => r.id).join(',');
  const towerKey = camKey + JSON.stringify(t.rooms.map((r) => [r.type, r.floor, r.col, r.wall, r.floorStyle, r.furniture])) + working;
  if (paintLayer(layers.tower, towerKey, () => { drawBase(); for (const room of t.rooms) drawRoom(room); for (const room of t.rooms) drawFrame(room); drawRoof(); })) {
    layers.refl.key = '';
    paintLayer(layers.refl, towerKey, paintReflection);
  }
  drawReflection(now);
  ctx.drawImage(layers.tower.c, 0, 0, W, H);
  for (const v of t.villagers) if (v !== drag?.v) drawVillager(v);
  // Light: the whole scene takes the time of day, then the lamps glow back.
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = rgb(sky.tint); ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  for (const room of t.rooms) glow(room, sky.lamp, now);
  ctx.globalCompositeOperation = 'source-over';
  // Mist on the water.
  const mist = ctx.createLinearGradient(0, hz.y - hz.band * 0.35, 0, hz.y + 40);
  mist.addColorStop(0, 'rgba(200,208,218,0)'); mist.addColorStop(0.6, `rgba(200,208,218,${0.18 * sky.light + 0.04})`); mist.addColorStop(1, 'rgba(200,208,218,0)');
  ctx.fillStyle = mist; ctx.fillRect(0, hz.y - hz.band * 0.35, W, hz.band * 0.35 + 40);

  if (mode === 'place') for (const gp of ghosts) drawGhost(gp);
  for (const room of t.rooms) drawLabel(room);
  for (const room of t.rooms) drawBubble(room);
  if (drag?.v) drawDrag();
}

function paintBackground(hz) {
  // Sky, then the painted backdrop sitting on the horizon.
  const g = ctx.createLinearGradient(0, 0, 0, hz.y - hz.band);
  g.addColorStop(0, '#858fa0'); g.addColorStop(1, '#939dab');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, Math.max(0, hz.y - hz.band) + 2);
  if (backdrop.complete && backdrop.naturalWidth) {
    const bw = hz.band * backdrop.naturalWidth / backdrop.naturalHeight;
    // Frame the church and the water tower behind the tower.
    const bx = W / 2 - bw * 0.7 - (cam.x + DOCK) * cam.s * 0.25;
    ctx.drawImage(backdrop, bx, hz.y - hz.band, bw, hz.band);
    if (bx > 0) ctx.drawImage(backdrop, bx - bw, hz.y - hz.band, bw, hz.band);
    if (bx + bw < W) ctx.drawImage(backdrop, bx + bw, hz.y - hz.band, bw, hz.band);
    // Melt the painting's top edge into the sky.
    const fade = ctx.createLinearGradient(0, hz.y - hz.band, 0, hz.y - hz.band * 0.55);
    fade.addColorStop(0, '#939dab'); fade.addColorStop(1, 'rgba(147,157,171,0)');
    ctx.fillStyle = fade; ctx.fillRect(0, hz.y - hz.band - 1, W, hz.band * 0.45 + 1);
  }
  // Open water from the horizon down.
  const wy0 = hz.y - 2;
  const wg = ctx.createLinearGradient(0, wy0, 0, H);
  wg.addColorStop(0, '#7f8e9d'); wg.addColorStop(0.35, '#5f7282'); wg.addColorStop(1, '#2c3c48');
  ctx.fillStyle = wg; ctx.fillRect(0, wy0, W, H - wy0);
}

function extent(floor) {
  const rs = t.rooms.filter((r) => r.floor === floor);
  if (!rs.length) return null;
  return { x0: Math.min(...rs.map((r) => r.col)) * SW, x1: Math.max(...rs.map((r) => r.col + T.ROOMS[r.type].w)) * SW };
}

function drawBase() {
  const e = extent(0) || { x0: 0, x1: SW * 2 };
  // Concrete footing: the old bunker roof the tower stands on.
  const x0 = e.x0 - 6, x1 = e.x1 + 6;
  box(x0, -BASE, x1 - x0, BASE, '#85837c');
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  for (let x = x0 + 34; x < x1; x += 46) ctx.fillRect(sx(x), sy(0), Math.max(1, cam.s), BASE * cam.s);
  ctx.fillRect(sx(x0), sy(-BASE * 0.45), (x1 - x0) * cam.s, Math.max(1, cam.s));
  box(x0, WATER - 2, x1 - x0, 7, '#5d6b4c');           // moss at the waterline
  box(x0, -3, x1 - x0, 3, '#a19f97');                  // top edge
  // Dock and posts.
  box(-DOCK, -4, DOCK - 6, 4, '#7a5a3a');
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  for (let x = -DOCK + 9; x < -6; x += 9) ctx.fillRect(sx(x), sy(0), Math.max(1, cam.s * 0.7), 4 * cam.s);
  for (const x of [-DOCK + 4, -DOCK / 2, -14]) box(x, WATER - 18, 4, 18 - WATER - 4, '#5e4630');
  // A lantern on a post at the end of the dock.
  box(-DOCK + 2, -4, 2.5, 30, '#4a3826'); box(-DOCK + 2, 24, 9, 2, '#4a3826');
  box(-DOCK + 7, 15, 5, 8, '#3a3a36');
  // Water over the submerged part of the base and posts.
  ctx.fillStyle = 'rgba(70,90,105,.75)';
  ctx.fillRect(sx(-DOCK - 10), sy(WATER), (x1 + DOCK + 20) * cam.s, (WATER + BASE + 20) * cam.s);
  ctx.fillStyle = 'rgba(230,236,240,.35)';
  ctx.fillRect(sx(-DOCK - 10), sy(WATER), (x1 + DOCK + 20) * cam.s, Math.max(1, cam.s));
}

function drawRoom(room) {
  const spec = T.ROOMS[room.type];
  const x0 = room.col * SW, y0 = room.floor * FH, w = spec.w * SW;
  const ix = x0 + WALL, iy = y0 + SLAB, iw = w - WALL * 2, ih = FH - SLAB - WALL;
  if (room.type === 'stairs') {
    // Ladder shaft: bare concrete and a ladder running through.
    box(ix, iy - SLAB, iw, ih + SLAB + WALL, '#77756f');
    ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(sx(ix), sy(iy + ih), iw * cam.s, 3 * cam.s);
    const lx = x0 + SW / 2;
    box(lx - 11, y0, 3, FH, '#8a6a46'); box(lx + 8, y0, 3, FH, '#8a6a46');
    for (let y = y0 + 5; y < y0 + FH; y += 9) box(lx - 9, y, 18, 2.4, '#9c7a52');
    return;
  }
  const X = sx(ix), Y = sy(iy + ih), PW = iw * cam.s, PH = ih * cam.s;
  wallpaper(room.wall, X, Y, PW, PH);
  // Grime and a little shading at the corners keep it from looking new.
  const shade = ctx.createLinearGradient(X, 0, X + PW, 0);
  shade.addColorStop(0, 'rgba(40,25,15,.25)'); shade.addColorStop(0.15, 'rgba(40,25,15,0)'); shade.addColorStop(0.85, 'rgba(40,25,15,0)'); shade.addColorStop(1, 'rgba(40,25,15,.25)');
  ctx.fillStyle = shade; ctx.fillRect(X, Y, PW, PH);
  ctx.fillStyle = 'rgba(70,58,44,.22)'; ctx.fillRect(X, Y, PW, PH);  // age everything toward the palette
  floorStrip(room.floorStyle, X, sy(iy) - 3 * cam.s, PW, 3 * cam.s);
  const working = T.workers(t, room).some((v) => T.inRoom(v, room)) && T.dayPart(t) === 'day';
  equipment(room, ix, iy, iw, working);
  const n = T.furnitureSlots(room);
  const start = spec.makes || room.type === 'garden' ? ix + iw * 0.55 : ix;
  const span = spec.makes || room.type === 'garden' ? iw * 0.45 : iw;
  room.furniture.forEach((it, i) => furniture(it, start + span * (i + 0.5) / Math.max(n, room.furniture.length), iy, true, i));
  // Pendant lamp.
  const cx = x0 + w / 2;
  box(cx - 0.4, y0 + FH - WALL - 8, 0.8, 8, '#2a2a28');
  ctx.fillStyle = '#3f4a3c';
  ctx.beginPath(); ctx.moveTo(sx(cx - 2.5), sy(y0 + FH - WALL - 8)); ctx.lineTo(sx(cx + 2.5), sy(y0 + FH - WALL - 8));
  ctx.lineTo(sx(cx + 6), sy(y0 + FH - WALL - 13)); ctx.lineTo(sx(cx - 6), sy(y0 + FH - WALL - 13)); ctx.fill();
  box(cx - 2, y0 + FH - WALL - 14.5, 4, 1.6, '#ffe2a6');
}

function drawFrame(room) {
  // Timber frame: posts, a beam at each floor, bolt plates at the joints.
  const spec = T.ROOMS[room.type];
  const x0 = room.col * SW, y0 = room.floor * FH, w = spec.w * SW;
  const wood = '#8a6a46', dark = '#5e4630';
  box(x0, y0, w, SLAB, wood); box(x0, y0, w, 1.4, dark);
  box(x0, y0 + FH - WALL, w, WALL, wood);
  box(x0 - 1, y0, WALL + 1, FH, wood); box(x0 + w - WALL, y0, WALL + 1, FH, wood);
  box(x0 + WALL - 1, y0, 1.2, FH, dark); box(x0 + w - WALL, y0, 1.2, FH, dark);
  for (const [bx, by] of [[x0, y0], [x0 + w - WALL, y0], [x0, y0 + FH - WALL], [x0 + w - WALL, y0 + FH - WALL]]) {
    box(bx, by, WALL, WALL, '#6d6a62');
    circ(bx + WALL / 2, by + WALL / 2, 0.9, '#3a3936');
  }
}

function drawRoof() {
  // Wherever nothing sits above: a roof deck with a pergola, a sagging
  // tarp and planters, and a rain barrel on the left end.
  const top = new Map();
  for (const r of t.rooms) for (let i = 0; i < T.ROOMS[r.type].w; i += 1) {
    const c = r.col + i;
    if (!T.roomAt(t, r.floor + 1, c)) top.set(c, r.floor + 1);
  }
  const cols = [...top.keys()].sort((a, b) => a - b);
  for (const c of cols) {
    const y = top.get(c) * FH, x = c * SW;
    box(x, y, SW, 4, '#7a5a3a');
    if (T.roomAt(t, y / FH - 1, c)?.type === 'stairs') { box(x + SW / 2 - 11, y, 3, 16, '#8a6a46'); box(x + SW / 2 + 8, y, 3, 16, '#8a6a46'); continue; }
    box(x + 6, y + 4, SW - 12, 9, '#7a5634');
    box(x + 6, y + 4, SW - 12, 1.5, '#5e4630');
    for (let k = 0; k < 4; k += 1) {
      const px = x + 12 + k * 11;
      circ(px, y + 16, 4.5, k % 2 ? '#5f7f45' : '#6f904f');
      circ(px + 3, y + 19, 3.2, '#55733d');
      if ((c + k) % 3 === 0) circ(px + 1, y + 17, 1.4, '#b8483a');
    }
    box(x + 2, y + 4, 3, 38, '#7a5a3a'); box(x + SW - 5, y + 4, 3, 38, '#7a5a3a');
    box(x, y + 40, SW, 3, '#6d5034');
    ctx.fillStyle = '#5b6347';
    ctx.beginPath(); ctx.moveTo(sx(x), sy(y + 42)); ctx.quadraticCurveTo(sx(x + SW / 2), sy(y + 36), sx(x + SW), sy(y + 42));
    ctx.lineTo(sx(x + SW), sy(y + 44)); ctx.lineTo(sx(x), sy(y + 44)); ctx.fill();
  }
  if (cols.length) {
    const c = cols[0], y = top.get(c) * FH, x = c * SW;
    if (T.roomAt(t, y / FH - 1, c)?.type !== 'stairs') {
      box(x - 10, y + 4, 3, 14, '#5e4630'); box(x - 2, y + 4, 3, 14, '#5e4630');
      box(x - 14, y + 18, 18, 22, '#6f777c'); box(x - 14, y + 26, 18, 1.5, '#555c60'); box(x - 14, y + 34, 18, 1.5, '#555c60');
    }
  }
}

function paintReflection() {
  // The tower flipped about the waterline, squashed a little, fading with depth.
  const wl = sy(WATER) * DPR;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.save();
  ctx.translate(0, wl); ctx.scale(1, -1 / 1.15); ctx.translate(0, -wl);
  ctx.drawImage(layers.tower.c, 0, 0);
  ctx.restore();
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createLinearGradient(0, wl, 0, canvas.height);
  g.addColorStop(0, 'rgba(0,0,0,.26)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, canvas.width, wl);
}
function drawReflection(now) {
  // Draw the cached reflection in thin bands, each nudged sideways: ripples.
  const wl = sy(WATER);
  if (wl >= H) return;
  const band = 5;
  for (let y = Math.max(0, wl); y < H; y += band) {
    const wob = Math.sin(y * 0.22 + now * 1.6) * (0.6 + (y - wl) * 0.02);
    ctx.drawImage(layers.refl.c, 0, y * DPR, canvas.width, band * DPR, wob, y, W, band);
  }
}

function glow(room, lamp, now) {
  // Additive warm light from each room's lamp, plus its streak on the water.
  if (room.type === 'stairs') return;
  const spec = T.ROOMS[room.type];
  const x0 = room.col * SW, y0 = room.floor * FH, w = spec.w * SW;
  const occupied = t.villagers.some((v) => T.inRoom(v, room));
  const k = lamp * (occupied ? 1 : 0.6) * (0.96 + Math.sin(now * 3 + room.id) * 0.04);
  const cx = sx(x0 + w / 2), cy = sy(y0 + FH - 20);
  const r = w * 0.75 * cam.s;
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
  g.addColorStop(0, `rgba(255,170,80,${0.62 * k})`); g.addColorStop(0.5, `rgba(210,120,50,${0.26 * k})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(sx(x0 + WALL), sy(y0 + FH - WALL), (w - WALL * 2) * cam.s, (FH - WALL - SLAB) * cam.s);
  if (room.furniture.includes('lamp') || room.furniture.includes('hearth')) {
    ctx.fillStyle = `rgba(255,150,60,${0.12 * k})`;
    ctx.fillRect(sx(x0 + WALL), sy(y0 + FH - WALL), (w - WALL * 2) * cam.s, (FH - WALL - SLAB) * cam.s);
  }
  // Streak of reflected light on the water below.
  const wl = sy(WATER);
  if (wl < H) {
    ctx.fillStyle = `rgba(255,160,80,${0.10 * k})`;
    for (let i = 0; i < 8; i += 1) {
      const yy = wl + 4 + i * 7 + (room.floor * 9 % 7);
      const ww = (w * 0.35 - i * 2) * cam.s * (0.8 + Math.sin(now * 1.7 + i + room.id) * 0.2);
      ctx.fillRect(cx - ww / 2 + Math.sin(now + i) * 2, yy, ww, 2);
    }
  }
}

function drawLabel(room) {
  const spec = T.ROOMS[room.type];
  if (room.type === 'stairs' || cam.s < 0.6) return;
  const tag = spec.beds ? `${T.residents(t, room).length}/${spec.beds}` : spec.jobs ? `${T.workers(t, room).length}/${spec.jobs}` : '';
  const fs = Math.round(8.5 * Math.min(1.4, cam.s));
  ctx.font = `600 ${fs}px system-ui`;
  const label = `${spec.name}${tag ? ' ' + tag : ''}`;
  const tw = ctx.measureText(label).width;
  const X = sx(room.col * SW + WALL) + 3, Y = sy(room.floor * FH + FH - WALL) + 3;
  ctx.fillStyle = 'rgba(30,24,18,.5)'; ctx.fillRect(X, Y, tw + 8, fs + 5);
  ctx.fillStyle = 'rgba(255,244,226,.9)'; ctx.fillText(label, X + 4, Y + fs + 1);
  if (drag?.v) {
    const ok = (spec.beds && T.freeBeds(t, room) > 0) || (spec.jobs && T.freeJobs(t, room) > 0);
    if (ok) { ctx.strokeStyle = '#9dffb5'; ctx.lineWidth = 3; ctx.strokeRect(sx(room.col * SW) + 2, sy(room.floor * FH + FH) + 2, spec.w * SW * cam.s - 4, FH * cam.s - 4); }
  }
}

const ICON = { brick: '🧱', wood: '🪵', stone: '🪨', glass: '🔷' };
function bubbleAt(room) {
  const spec = T.ROOMS[room.type];
  return { x: (room.col + spec.w / 2) * SW, y: room.floor * FH + FH * 0.55 };
}
function drawBubble(room) {
  const spec = T.ROOMS[room.type];
  if (!spec.makes || room.stored < 1) return;
  const b = bubbleAt(room);
  const r = Math.max(14, 13 * cam.s);
  const bob = Math.sin(performance.now() / 300 + room.id) * 2;
  const full = room.stored >= T.STORE_CAP;
  ctx.fillStyle = full ? '#ffcf6b' : '#fff8ec';
  ctx.beginPath(); ctx.arc(sx(b.x), sy(b.y) + bob, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.font = `${Math.round(r * 0.9)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(ICON[spec.makes], sx(b.x), sy(b.y) + bob - r * 0.12);
  ctx.font = `700 ${Math.round(r * 0.55)}px system-ui`; ctx.fillStyle = '#3a2a1a';
  ctx.fillText(Math.floor(room.stored), sx(b.x), sy(b.y) + bob + r * 0.62);
  ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
}

function drawGhost(gp) {
  const spec = T.ROOMS[placeType];
  const x = sx(gp.col * SW), y = sy(gp.floor * FH + FH), w = spec.w * SW * cam.s, h = FH * cam.s;
  ctx.fillStyle = 'rgba(80,220,120,.22)'; ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  ctx.setLineDash([6, 4]); ctx.strokeStyle = '#3fd27a'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4); ctx.setLineDash([]);
  ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round(22 * Math.min(1.3, cam.s))}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('+', x + w / 2, y + h / 2); ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
}

function villagerPos(v) {
  // Spread people out a little so two in one slot don't stand on top of each other.
  const spread = v.fy || v.path.length ? 0 : ((v.id * 37) % 13) - 6;
  return { x: v.x * SW + spread * 1.6, y: (v.floor + v.fy) * FH + SLAB };
}
function person(v, x, y, moving, asleep) {
  const s = cam.s, k = 1.2;
  const step = moving ? Math.sin(performance.now() / 110 + v.id) * 2 * k : 0;
  const f = v.face || 1;
  if (asleep) {
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = `700 ${Math.round(10 * s)}px system-ui`;
    ctx.fillText('z', sx(x + 6), sy(y + 30 + Math.sin(performance.now() / 500 + v.id) * 2));
  }
  // Legs and boots.
  ctx.strokeStyle = '#33302c'; ctx.lineWidth = Math.max(1.4, 2.4 * s); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx(x - 1.8), sy(y + 8 * k)); ctx.lineTo(sx(x - 1.8 + step), sy(y + 2.5));
  ctx.moveTo(sx(x + 1.8), sy(y + 8 * k)); ctx.lineTo(sx(x + 1.8 - step), sy(y + 2.5)); ctx.stroke();
  box(x - 3.6 + step, y, 3.6, 3.6, v.boots || '#3b3b38'); box(x + 0.2 - step, y, 3.6, 3.6, v.boots || '#3b3b38');
  // Pack behind.
  if (v.pack) box(x - f * 6.5 - 2.5, y + 11 * k, 5, 7 * k, '#8a4a32');
  // Parka: flared to the knee.
  ctx.fillStyle = v.shirt;
  ctx.beginPath();
  ctx.moveTo(sx(x - 3.4 * k), sy(y + 19 * k)); ctx.lineTo(sx(x + 3.4 * k), sy(y + 19 * k));
  ctx.lineTo(sx(x + 5 * k), sy(y + 7 * k)); ctx.lineTo(sx(x - 5 * k), sy(y + 7 * k)); ctx.fill();
  // Hood around a face.
  circ(x, y + 22.5 * k, 4.8 * k, v.shirt);
  circ(x + f * 1.4, y + 22 * k, 3 * k, v.skin);
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  ctx.beginPath(); ctx.arc(sx(x), sy(y + 22.5 * k), 4.8 * k * s, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
}
function drawVillager(v) {
  if (v.away > 0) return;
  const p = villagerPos(v);
  const home = t.rooms.find((r) => r.id === v.home);
  const asleep = T.dayPart(t) === 'night' && home && T.inRoom(v, home) && !v.path.length;
  if (p.x < -DOCK) return;
  person(v, p.x, p.y, v.path.length > 0 || v.mission, asleep);
  if (v.mission) { ctx.font = `${Math.round(10 * cam.s)}px system-ui`; ctx.fillText('🎒', sx(p.x + 3), sy(p.y + 18)); }
}
function drawDrag() {
  const v = drag.v;
  const x = wx(drag.x), y = wy(drag.y) - 12;
  person(v, x, y, true, false);
  ctx.font = '600 14px system-ui'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
  ctx.fillText(v.name, drag.x, drag.y - 52); ctx.textAlign = 'start';
}

// ---------- HUD ----------
function hud() {
  $('stock').textContent = `🧱 ${t.stock.brick}  🪵 ${t.stock.wood}  🪨 ${t.stock.stone}  🔷 ${t.stock.glass}`;
  const part = T.dayPart(t);
  const mood = Math.round(T.villageHappiness(t) * 100);
  $('clock').textContent = `${part === 'night' ? '🌙' : part === 'evening' ? '🌇' : '☀️'} Day ${T.dayNumber(t)} · 👥 ${t.villagers.length} · 😊 ${mood}%`;
}

function toast(text, cls = '') {
  const el = document.createElement('div');
  el.className = `toast ${cls}`; el.textContent = text;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), cls ? 4200 : 2400);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
}

// ---------- sheets ----------
const sheet = $('sheet');
function closeSheet() { sheet.classList.remove('open'); sheetRoom = null; sheetKind = null; }
function openSheet(kind, html) { sheetKind = kind; sheet.innerHTML = html; sheet.classList.add('open'); }
function moodFace(h) { return h > 0.75 ? '😄' : h > 0.55 ? '🙂' : h > 0.4 ? '😐' : '☹️'; }
const LIKE_NAME = { workshop: 'the workshop', kiln: 'the kiln', quarry: 'the quarry', garden: 'gardening' };

function swatchStyle(kind, id) {
  if (kind === 'wall') {
    const c = WALL_LOOK[id];
    const pat = { stripes: `repeating-linear-gradient(90deg, ${c} 0 7px, #b8cfae 7px 11px)`,
      floral: `radial-gradient(circle at 6px 6px, #d77892 2.5px, transparent 3px) 0 0/12px 12px, ${c}`,
      brickwall: `repeating-linear-gradient(0deg, ${c} 0 7px, #d9b8a0 7px 8px)`,
      planks: `repeating-linear-gradient(90deg, ${c} 0 10px, #7a522c 10px 11px)`,
      tile: `repeating-linear-gradient(90deg, transparent 0 9px, #b3d1d6 9px 10px), repeating-linear-gradient(0deg, ${c} 0 9px, #b3d1d6 9px 10px)`,
      gold: `radial-gradient(circle, #c9a43a 2px, transparent 3px) 0 0/10px 10px, ${c}` }[id];
    return `background:${pat || c}`;
  }
  const c = FLOOR_LOOK[id];
  const pat = { checker: 'repeating-conic-gradient(#333 0 25%, #ddd 0 50%) 0 0/14px 14px', rug: `linear-gradient(#8a5a34 0 35%, #b8483a 35% 65%, #8a5a34 65%)`,
    stone: `repeating-linear-gradient(90deg, ${c} 0 15px, #6e6b66 15px 16px)` }[id];
  return `background:${pat || c}`;
}

function roomSheet(room) {
  sheetRoom = room;
  const spec = T.ROOMS[room.type];
  const people = [...T.residents(t, room), ...T.workers(t, room)];
  let h = `<h2>${spec.name}<button class="x" data-a="close">✕</button></h2>`;
  const what = spec.beds ? `Sleeps ${spec.beds}` : spec.makes ? `Makes ${ICON[spec.makes]} ${spec.makes} in the day · ${spec.jobs} jobs` : room.type === 'garden' ? `Gardeners cheer up the whole tower · ${spec.jobs} jobs` : 'Connects floors when stacked on stairs';
  h += `<div class="sub">${what}${T.reachable(t, room) ? '' : ' · <b>no way up yet: add stairs</b>'} · cozy ${Math.round(T.cozy(room) * 200)}%</div>`;
  if (spec.beds || spec.jobs) {
    h += `<h3>${spec.beds ? 'Residents' : 'Workers'} · drag villagers in</h3>`;
    if (!people.length) h += `<div class="sub">Nobody yet. Drag a villager onto this room.</div>`;
    for (const v of people) h += `<div class="person"><span class="dot" style="background:${v.shirt}"></span><span class="grow"><b>${v.name}</b> <small>likes ${LIKE_NAME[v.likes]}</small></span>${moodFace(T.happiness(t, v))}<button class="pill" data-a="kick" data-v="${v.id}">Out</button></div>`;
  }
  if (spec.makes) h += `<div class="row" style="margin-top:10px"><button class="big" data-a="collect">Collect ${Math.floor(room.stored)} ${ICON[spec.makes]}</button></div>`;
  if (room.type !== 'stairs') {
    h += `<h3>Wallpaper</h3><div class="row swrow">`;
    for (const id of Object.keys(T.WALLS)) {
      const have = t.owned.walls.includes(id);
      h += `<button class="sw ${room.wall === id ? 'sel' : ''} ${have ? '' : 'lock'}" style="${swatchStyle('wall', id)}" data-a="wall" data-id="${id}"><span>${T.WALLS[id].name}</span></button>`;
    }
    h += `</div><h3>Floor</h3><div class="row swrow">`;
    for (const id of Object.keys(T.FLOORS)) {
      const have = t.owned.floors.includes(id);
      h += `<button class="sw ${room.floorStyle === id ? 'sel' : ''} ${have ? '' : 'lock'}" style="${swatchStyle('floor', id)}" data-a="floor" data-id="${id}"><span>${T.FLOORS[id].name}</span></button>`;
    }
    const n = T.furnitureSlots(room);
    h += `</div><h3>In this room · ${room.furniture.length}/${n} · tap to take out</h3><div class="row">`;
    room.furniture.forEach((it, i) => { h += `<button class="pill in" data-a="take" data-i="${i}">${T.FURNITURE[it].name} ✕</button>`; });
    if (!room.furniture.length) h += `<div class="sub">Empty.</div>`;
    h += `</div><h3>Your stuff · tap to place</h3><div class="row">`;
    for (const id of Object.keys(T.FURNITURE)) {
      const c = t.owned.furniture[id] || 0;
      h += `<button class="pill ${c ? '' : 'dim'}" data-a="put" data-id="${id}">${c ? '' : '🔒 '}${T.FURNITURE[id].name}${c ? ' ×' + c : ''}</button>`;
    }
    h += `</div><div class="sub" style="margin-top:8px">Locked things turn up when villagers go scavenging.</div>`;
  }
  h += `<div class="row" style="margin-top:16px"><button class="pill" data-a="demolish">${T.canRemove(t, room) ? 'Demolish (half refund)' : 'Demolish: clear the floor above first'}</button></div>`;
  openSheet('room', h);
}

function buildSheet() {
  let h = `<h2>Build<button class="x" data-a="close">✕</button></h2><div class="sub">Pick a room, then tap a green spot. Rooms sit on the ground or on another room. Stack stairs on stairs to go up.</div><div class="row" style="margin-top:10px">`;
  for (const type of T.BUILD_ORDER) {
    const s = T.ROOMS[type];
    const cost = Object.entries(s.cost).map(([k, n]) => `${ICON[k]}${n}`).join(' ');
    const ok = T.canAfford(t, type) && T.placements(t, type).length;
    const note = s.beds ? `sleeps ${s.beds}` : s.makes ? `makes ${ICON[s.makes]}` : type === 'garden' ? 'happiness' : 'goes up';
    h += `<button class="card ${ok ? '' : 'no'}" data-a="pick" data-id="${type}"><b>${s.name}</b><small>${s.w} wide · ${note}${s.ground ? ' · ground only' : ''}</small><br><small>${cost}</small></button>`;
  }
  openSheet('build', h + '</div>');
}

function scavSheet() {
  let h = `<h2>Scavenge<button class="x" data-a="close">✕</button></h2><div class="sub">Send someone out. They're gone about ${T.SCAVENGE_TIME} s and come back with materials, usually something for the house, sometimes a survivor. (In the real game this is a level.)</div>`;
  for (const v of t.villagers) {
    const out = v.away > 0 || v.mission;
    h += `<div class="person"><span class="dot" style="background:${v.shirt}"></span><span class="grow"><b>${v.name}</b> <small>likes ${LIKE_NAME[v.likes]}</small></span>${out ? `<small data-timer="${v.id}">${v.away > 0 ? `back in ${Math.ceil(v.away)} s` : 'heading out'}</small>` : `<button class="pill" data-a="send" data-v="${v.id}">Send</button>`}</div>`;
  }
  openSheet('scavenge', h);
}

function personSheet(v) {
  const home = t.rooms.find((r) => r.id === v.home), job = t.rooms.find((r) => r.id === v.job);
  const h = `<h2><span class="dot" style="display:inline-block;width:18px;height:18px;border-radius:9px;margin-right:8px;background:${v.shirt}"></span>${v.name} ${moodFace(T.happiness(t, v))}<button class="x" data-a="close">✕</button></h2>
  <div class="sub">Likes ${LIKE_NAME[v.likes]} · ${Math.round(T.happiness(t, v) * 100)}% happy</div>
  <div class="sub">Home: ${home ? T.ROOMS[home.type].name + ' on floor ' + (home.floor + 1) : 'none, sleeps outside'} · Job: ${job ? T.ROOMS[job.type].name : 'none'}</div>
  <div class="sub" style="margin-top:8px">Drag ${v.name} onto a room to move them in or give them a job.</div>`;
  openSheet('person', h);
}

sheet.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const a = b.dataset.a;
  const room = sheetRoom;
  if (a === 'close') return closeSheet();
  if (a === 'pick') {
    const type = b.dataset.id;
    if (!T.canAfford(t, type)) { const c = T.ROOMS[type].cost; return toast(`Need ${Object.entries(c).map(([k, n]) => `${n} ${k}`).join(', ')}`); }
    closeSheet(); return startPlace(type);
  }
  if (a === 'send') {
    const v = t.villagers.find((q) => q.id === +b.dataset.v);
    if (T.sendScavenger(t, v)) { toast(`${v.name} heads out 🎒`); dirty = true; }
    return scavSheet();
  }
  if (!room) return;
  if (a === 'collect') { const n = T.collect(t, room); if (n) toast(`+${n} ${T.ROOMS[room.type].makes}`); }
  if (a === 'wall') { if (t.owned.walls.includes(b.dataset.id)) T.setWall(t, room, b.dataset.id); else toast('Not found yet. Send scavengers out.'); }
  if (a === 'floor') { if (t.owned.floors.includes(b.dataset.id)) T.setFloor(t, room, b.dataset.id); else toast('Not found yet. Send scavengers out.'); }
  if (a === 'put') { if (!T.placeFurniture(t, room, b.dataset.id)) toast((t.owned.furniture[b.dataset.id] || 0) ? 'Room is full' : 'Not found yet. Send scavengers out.'); }
  if (a === 'take') T.takeFurniture(t, room, +b.dataset.i);
  if (a === 'kick') { const v = t.villagers.find((q) => q.id === +b.dataset.v); if (v.home === room.id) v.home = null; if (v.job === room.id) v.job = null; }
  if (a === 'demolish') {
    if (T.removeRoom(t, room)) { toast(`${T.ROOMS[room.type].name} demolished`); T.autoHome(t); closeSheet(); dirty = true; return; }
    return toast('Clear the floor above first');
  }
  dirty = true;
  const scroll = sheet.scrollTop;
  roomSheet(room); sheet.scrollTop = scroll;
});

function startPlace(type) {
  mode = 'place'; placeType = type; ghosts = T.placements(t, type);
  $('banner').style.display = 'flex';
  $('bannerText').textContent = `${T.ROOMS[type].name}: tap a green spot`;
  $('bBuild').classList.add('on');
  if (!ghosts.length) { toast('Nowhere to put that'); stopPlace(); }
}
function stopPlace() { mode = 'idle'; placeType = null; ghosts = []; $('banner').style.display = 'none'; $('bBuild').classList.remove('on'); }

$('bannerCancel').onclick = stopPlace;
$('bBuild').onclick = () => { if (mode === 'place') return stopPlace(); if (sheetKind === 'build') return closeSheet(); buildSheet(); };
$('bScav').onclick = () => { if (sheetKind === 'scavenge') return closeSheet(); stopPlace(); scavSheet(); };
$('up').onclick = () => { cam.y += FH * 1.5; clampCam(); };
$('down').onclick = () => { cam.y -= FH * 1.5; clampCam(); };
$('back').onclick = () => { location.href = '../'; };
let resetArmed = 0;
$('reset').onclick = () => {
  if (Date.now() - resetArmed > 2500) { resetArmed = Date.now(); return toast('Tap ⟲ again to start a new tower'); }
  t = T.createTower((Date.now() & 0xffff) + 1); logSeen = 0; closeSheet(); stopPlace(); save(); toast('New tower');
};

// ---------- input ----------
// One finger acts (tap, drag a villager). Two fingers move the camera.
const pts = new Map();
let gesture = null;
let press = null;
function pickVillager(x, y) {
  let best = null, bd = 26;
  for (const v of t.villagers) {
    if (v.away > 0 || v.mission) continue;
    const p = villagerPos(v);
    const dx = sx(p.x) - x, dy = sy(p.y + 12) - y;
    const d = Math.hypot(dx, dy * 0.7);
    if (d < bd) { bd = d; best = v; }
  }
  return best;
}
function roomAtScreen(x, y) {
  const X = wx(x), Y = wy(y);
  if (Y < 0) return null;
  return T.roomAt(t, Math.floor(Y / FH), Math.floor(X / SW));
}
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pts.size === 2) {
    press = null; drag = null;
    const [a, b] = [...pts.values()];
    gesture = { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
  } else if (pts.size === 1) {
    press = { x: e.clientX, y: e.clientY, v: pickVillager(e.clientX, e.clientY), moved: 0 };
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (!pts.has(e.pointerId)) return;
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pts.size >= 2 && gesture) {
    const [a, b] = [...pts.values()];
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(a.x - b.x, a.y - b.y);
    const before = { x: wx(mx), y: wy(my) };
    cam.s = Math.max(fit * 0.7, Math.min(fit * 3.5, cam.s * (d / (gesture.d || d))));
    // Keep the point between the fingers fixed, then pan.
    cam.x += before.x - wx(mx); cam.y += before.y - wy(my);
    cam.x -= (mx - gesture.mx) / cam.s; cam.y += (my - gesture.my) / cam.s;
    gesture = { mx, my, d };
    clampCam();
    return;
  }
  if (!press) return;
  press.moved = Math.max(press.moved, Math.hypot(e.clientX - press.x, e.clientY - press.y));
  if (press.v && press.moved > 8 && mode === 'idle') { drag = { v: press.v, x: e.clientX, y: e.clientY }; }
});
function endPointer(e) {
  pts.delete(e.pointerId);
  if (pts.size < 2) gesture = null;
  if (drag) {
    const room = roomAtScreen(drag.x, drag.y);
    const v = drag.v;
    drag = null; press = null;
    if (!room) return;
    const res = T.assign(t, v, room);
    if (res === 'home') { toast(`${v.name} moves into the ${T.ROOMS[room.type].name.toLowerCase()}`); if (!v.fy) v.path = []; v.wait = 0; }
    else if (res === 'job') { toast(`${v.name} works at the ${T.ROOMS[room.type].name.toLowerCase()}${v.likes === room.type ? ' 💛' : ''}`); if (!v.fy) v.path = []; v.wait = 0; }
    else toast(T.ROOMS[room.type].beds || T.ROOMS[room.type].jobs ? 'That room is full' : 'Nobody lives or works on the stairs');
    dirty = true;
    if (sheetRoom) roomSheet(sheetRoom);
    return;
  }
  if (press && press.moved < 10 && pts.size === 0) tap(press.x, press.y, press.v);
  press = null;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); press = null; drag = null; gesture = null; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (e.ctrlKey) {
    const before = { x: wx(e.clientX), y: wy(e.clientY) };
    cam.s = Math.max(fit * 0.7, Math.min(fit * 3.5, cam.s * Math.exp(-e.deltaY * 0.01)));
    cam.x += before.x - wx(e.clientX); cam.y += before.y - wy(e.clientY);
  } else { cam.y -= e.deltaY / cam.s; cam.x += e.deltaX / cam.s; }
  clampCam();
}, { passive: false });

function tap(x, y, v) {
  if (mode === 'place') {
    const X = wx(x), Y = wy(y);
    const spec = T.ROOMS[placeType];
    const hit = ghosts.find((g) => X >= g.col * SW && X < (g.col + spec.w) * SW && Y >= g.floor * FH && Y < g.floor * FH + FH);
    if (!hit) return;
    const room = T.addRoom(t, placeType, hit.floor, hit.col);
    if (!room) { toast('Not enough materials'); return stopPlace(); }
    toast(`${spec.name} built`);
    T.autoHome(t); dirty = true;
    stopPlace();
    return;
  }
  // Collect bubbles first: they're the biggest, most frequent tap.
  for (const room of t.rooms) {
    if (!T.ROOMS[room.type].makes || room.stored < 1) continue;
    const b = bubbleAt(room);
    if (Math.hypot(sx(b.x) - x, sy(b.y) - y) < Math.max(22, 18 * cam.s)) {
      const n = T.collect(t, room);
      toast(`+${n} ${ICON[T.ROOMS[room.type].makes]}`); dirty = true;
      return;
    }
  }
  if (v) return personSheet(v);
  const room = roomAtScreen(x, y);
  if (room) return roomSheet(room);
  closeSheet();
}

// ---------- loop and save ----------
function save() { try { localStorage.setItem(KEY, T.serialize(t)); } catch (e) { /* storage off */ } dirty = false; }
function load() { try { const s = localStorage.getItem(KEY); return s ? T.restore(s) : null; } catch (e) { return null; } }
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

let last = performance.now(), acc = 0, saveClock = 0, sheetClock = 0, scavSig = '';
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  acc += dt;
  while (acc >= 1 / 60) { T.tick(t, 1 / 60); acc -= 1 / 60; }
  while (logSeen < t.log.length) {
    const e = t.log[logSeen++];
    const mats = Object.entries(e.loot.stock).map(([k, n]) => `+${n}${ICON[k]}`).join(' ');
    toast(`${e.who} is back: ${mats}`);
    if (e.loot.decor) toast(`✨ ${e.who} found ${T.decorName(e.loot.decor)}!`, 'find');
    if (e.newcomer) toast(`🙌 ${e.who} brought back a survivor: ${e.newcomer}`, 'find');
    dirty = true;
  }
  saveClock += dt; sheetClock += dt;
  if (saveClock > 5) { saveClock = 0; if (dirty || true) save(); }
  if (sheetClock > 0.5 && sheetKind === 'scavenge') {
    // Re-render only when someone leaves or returns (so buttons don't
    // move under a finger); otherwise just tick the timers.
    sheetClock = 0;
    const sig = t.villagers.map((v) => (v.away > 0 || v.mission ? 1 : 0)).join('') + t.villagers.length;
    if (sig !== scavSig) { scavSig = sig; const top = sheet.scrollTop; scavSheet(); sheet.scrollTop = top; }
    else for (const el of sheet.querySelectorAll('[data-timer]')) {
      const v = t.villagers.find((q) => q.id === +el.dataset.timer);
      if (v) el.textContent = v.away > 0 ? `back in ${Math.ceil(v.away)} s` : 'heading out';
    }
  }
  hud();
  draw();
  requestAnimationFrame(frame);
}
resize();
requestAnimationFrame(frame);

if (new URLSearchParams(location.search).has('debug')) {
  window.__tw = { get t() { return t; }, T, cam, sx, sy, wx, wy, SW, FH, villagerPos, bubbleAt };
}
