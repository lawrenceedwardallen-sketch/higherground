// Tower prototype: rendering and touch UI.
import * as T from './tower.js';

const SW = 60;      // slot width, world px
const FH = 72;      // floor height, world px
const WALL = 5;     // shell thickness
const SLAB = 7;     // floor slab under each room
const MARGIN = 14;  // ground shown either side of the tower
const KEY = 'higherground.tower';

const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);

let t = load() || T.createTower((Date.now() & 0xffff) + 1);
let W = 0, H = 0, DPR = 1, fit = 1;
const cam = { x: -MARGIN, y: 0, s: 1 };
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
  const nf = W / (T.COLS * SW + MARGIN * 2);
  if (!fit || Math.abs(cam.s - fit) < 1e-6) cam.s = nf;
  fit = nf;
  clampCam();
}
const groundY = () => H - 150;
const sx = (wx) => (wx - cam.x) * cam.s;
const sy = (wy) => groundY() - (wy - cam.y) * cam.s;
const wx = (x) => x / cam.s + cam.x;
const wy = (y) => (groundY() - y) / cam.s + cam.y;
function clampCam() {
  const top = (T.topFloor(t) + 2) * FH;
  cam.y = Math.max(-20, Math.min(top, cam.y));
  const viewW = W / cam.s;
  const minX = -MARGIN - 40, maxX = T.COLS * SW + MARGIN + 40 - viewW;
  cam.x = maxX < minX ? (minX + maxX) / 2 : Math.max(minX, Math.min(maxX, cam.x));
}
window.addEventListener('resize', resize);

// ---------- colours and patterns ----------
const KEYS = [
  [0.00, [240, 160, 120], [250, 214, 170], 0.55],
  [0.07, [120, 196, 240], [206, 234, 247], 1],
  [0.55, [120, 196, 240], [206, 234, 247], 1],
  [0.66, [236, 128, 86], [249, 200, 139], 0.6],
  [0.76, [16, 28, 62], [38, 56, 98], 0.22],
  [0.96, [16, 28, 62], [38, 56, 98], 0.22],
  [1.00, [240, 160, 120], [250, 214, 170], 0.55],
];
function skyAt(p) {
  for (let i = 0; i < KEYS.length - 1; i += 1) {
    const a = KEYS[i], b = KEYS[i + 1];
    if (p >= a[0] && p <= b[0]) {
      const f = (p - a[0]) / (b[0] - a[0] || 1);
      const mix = (u, v) => u.map((c, j) => Math.round(c + (v[j] - c) * f));
      return { top: mix(a[1], b[1]), bottom: mix(a[2], b[2]), light: a[3] + (b[3] - a[3]) * f };
    }
  }
  return { top: KEYS[1][1], bottom: KEYS[1][2], light: 1 };
}
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

const WALL_LOOK = {
  plain: '#e9dcc4', stripes: '#d6e5cc', floral: '#f4d8dd', brickwall: '#a6543d', planks: '#b98a5a', tile: '#dcecef', gold: '#5c2434',
};
const FLOOR_LOOK = { boards: '#8a5a34', carpet: '#8e3b46', checker: '#ddd', stone: '#8d8a84', rug: '#8a5a34' };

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
const STARS = Array.from({ length: 70 }, (_, i) => [(i * 9301 + 49297) % 233280 / 233280, (i * 4447 + 1013) % 10007 / 10007]);

function draw() {
  const p = T.phase(t);
  const sky = skyAt(p);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, rgb(sky.top)); g.addColorStop(1, rgb(sky.bottom));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (sky.light < 0.6) {
    ctx.fillStyle = `rgba(255,255,240,${(0.6 - sky.light) * 1.6})`;
    for (const [a, b] of STARS) ctx.fillRect(a * W, b * H * 0.7, 1.5, 1.5);
  }
  // Sun and moon on an arc.
  const arc = (q) => [W * (0.1 + 0.8 * q), H * 0.42 - Math.sin(q * Math.PI) * H * 0.3];
  if (p < 0.68) { const [x, y] = arc(p / 0.68); ctx.fillStyle = '#ffe28a'; ctx.beginPath(); ctx.arc(x, y, 16, 0, 7); ctx.fill(); }
  else { const [x, y] = arc((p - 0.68) / 0.32); ctx.fillStyle = '#f2f0e6'; ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill(); }
  // Hills, with a little parallax.
  const hill = (base, amp, len, col, k) => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) {
      const u = (x / cam.s + cam.x * k) / len;
      ctx.lineTo(x, sy(base + cam.y * (1 - k)) - amp * cam.s * (0.5 + 0.5 * Math.sin(u) * Math.cos(u * 0.37)));
    }
    ctx.lineTo(W, H); ctx.fill();
  };
  const dim = (c) => c.map((v) => Math.round(v * (0.35 + 0.65 * sky.light)));
  hill(0, 90, 60, rgb(dim([142, 176, 128])), 0.3);
  hill(0, 45, 35, rgb(dim([112, 154, 92])), 0.6);
  // Ground.
  const gy = sy(0);
  ctx.fillStyle = rgb(dim([96, 142, 66])); ctx.fillRect(0, gy, W, 6 * cam.s);
  ctx.fillStyle = rgb(dim([110, 75, 45])); ctx.fillRect(0, gy + 6 * cam.s, W, H);
  ctx.fillStyle = rgb(dim([90, 60, 36])); for (let i = 0; i < W; i += 23) ctx.fillRect(i, gy + 18 * cam.s + (i % 3) * 9, 6, 3);

  const lit = sky.light < 0.7;
  for (const room of t.rooms) drawRoom(room, sky, lit);
  if (mode === 'place') for (const gp of ghosts) drawGhost(gp);
  for (const v of t.villagers) if (v !== drag?.v) drawVillager(v);
  for (const room of t.rooms) drawBubble(room);
  if (drag?.v) drawDrag();
}

function drawRoom(room, sky, lit) {
  const spec = T.ROOMS[room.type];
  const x0 = room.col * SW, y0 = room.floor * FH, w = spec.w * SW;
  // Shell: brick, with a stone slab for the floor.
  box(x0, y0, w, FH, '#8c3f2c');
  ctx.strokeStyle = 'rgba(230,200,170,.25)'; ctx.lineWidth = 1;
  const ix = x0 + WALL, iy = y0 + SLAB, iw = w - WALL * 2, ih = FH - SLAB - WALL;
  box(x0, y0, w, SLAB, '#8d8a84');
  if (room.type === 'stairs') {
    box(ix, iy, iw, ih, '#4c3a2c');
    const steps = 8;
    for (let i = 0; i < steps; i += 1) box(ix + 2 + i * (iw - 4) / steps, iy + i * (ih + SLAB) / steps, (iw - 4) / steps + 1, 3, '#a8784a');
    ctx.strokeStyle = '#6b4226'; ctx.lineWidth = Math.max(1, cam.s);
    ctx.beginPath(); ctx.moveTo(sx(ix + 2), sy(iy + 12)); ctx.lineTo(sx(ix + iw - 2), sy(iy + ih)); ctx.stroke();
  } else {
    const X = sx(ix), Y = sy(iy + ih), PW = iw * cam.s, PH = ih * cam.s;
    wallpaper(room.wall, X, Y, PW, PH);
    floorStrip(room.floorStyle, X, sy(iy) - 3 * cam.s, PW, 3 * cam.s);
    const working = T.workers(t, room).some((v) => T.inRoom(v, room)) && T.dayPart(t) === 'day';
    equipment(room, ix, iy, iw, working);
    const n = T.furnitureSlots(room);
    // Furniture shares the room width; work rooms keep their tools in the
    // left half, so furniture lines up on the right.
    const start = spec.makes || room.type === 'garden' ? ix + iw * 0.55 : ix;
    const span = spec.makes || room.type === 'garden' ? iw * 0.45 : iw;
    room.furniture.forEach((it, i) => furniture(it, start + span * (i + 0.5) / Math.max(n, room.furniture.length), iy, lit, i));
  }
  // Roof where nothing sits above.
  for (let i = 0; i < spec.w; i += 1) if (!T.roomAt(t, room.floor + 1, room.col + i)) {
    box(x0 + i * SW - (i === 0 ? 3 : 0), y0 + FH - 1, SW + (i === 0 ? 3 : 0) + (i === spec.w - 1 ? 3 : 0), 5, '#5d4a3c');
  }
  // Night: dark when empty, warm when someone is in.
  const occupied = t.villagers.some((v) => T.inRoom(v, room));
  if (sky.light < 0.95) {
    const d = (1 - sky.light);
    ctx.fillStyle = occupied || room.furniture.includes('lamp') || room.furniture.includes('hearth')
      ? `rgba(255,190,110,${0.12 * d})` : `rgba(10,16,40,${0.55 * d})`;
    ctx.fillRect(sx(ix), sy(iy + ih), iw * cam.s, (ih + 3) * cam.s);
  }
  // Label.
  if (cam.s > 0.6) {
    const tag = spec.beds ? `${T.residents(t, room).length}/${spec.beds}` : spec.jobs ? `${T.workers(t, room).length}/${spec.jobs}` : '';
    if (room.type !== 'stairs') {
      const fs = Math.round(9 * Math.min(1.4, cam.s));
      ctx.font = `600 ${fs}px system-ui`;
      const label = `${spec.name}${tag ? ' ' + tag : ''}`;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(43,33,24,.55)';
      ctx.fillRect(sx(ix) + 2, sy(iy + ih) + 2, tw + 8, fs + 5);
      ctx.fillStyle = '#fff8ec';
      ctx.fillText(label, sx(ix) + 6, sy(iy + ih) + fs + 3);
    }
  }
  if (drag?.v) {
    const ok = (spec.beds && T.freeBeds(t, room) > 0) || (spec.jobs && T.freeJobs(t, room) > 0);
    if (ok) { ctx.strokeStyle = '#7dff9b'; ctx.lineWidth = 3; ctx.strokeRect(sx(x0) + 2, sy(y0 + FH) + 2, w * cam.s - 4, FH * cam.s - 4); }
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
  const k = 1.25;  // villagers a touch bigger than the furniture scale
  const s = cam.s;
  const step = moving ? Math.sin(performance.now() / 90 + v.id) * 2.2 * k : 0;
  if (asleep) {
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = `700 ${Math.round(10 * s)}px system-ui`;
    ctx.fillText('z', sx(x + 6), sy(y + 30 + Math.sin(performance.now() / 500 + v.id) * 2));
  }
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = Math.max(1.4, 2.4 * s); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx(x - 2), sy(y + 8 * k)); ctx.lineTo(sx(x - 2 + step), sy(y));
  ctx.moveTo(sx(x + 2), sy(y + 8 * k)); ctx.lineTo(sx(x + 2 - step), sy(y)); ctx.stroke();
  box(x - 4.5 * k, y + 8 * k, 9 * k, 9 * k, v.shirt);
  circ(x, y + 21 * k, 4.4 * k, v.skin);
  ctx.fillStyle = '#3a2a1a';
  ctx.beginPath(); ctx.arc(sx(x), sy(y + 22 * k), 4.6 * k * s, Math.PI, 0); ctx.fill();
}
function drawVillager(v) {
  if (v.away > 0) return;
  const p = villagerPos(v);
  const home = t.rooms.find((r) => r.id === v.home);
  const asleep = T.dayPart(t) === 'night' && home && T.inRoom(v, home) && !v.path.length;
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
    h += `<div class="person"><span class="dot" style="background:${v.shirt}"></span><span class="grow"><b>${v.name}</b> <small>likes ${LIKE_NAME[v.likes]}</small></span>${out ? `<small>${v.away > 0 ? `back in ${Math.ceil(v.away)} s` : 'heading out'}</small>` : `<button class="pill" data-a="send" data-v="${v.id}">Send</button>`}</div>`;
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

let last = performance.now(), acc = 0, saveClock = 0, sheetClock = 0;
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
  if (sheetClock > 1 && sheetKind === 'scavenge') { sheetClock = 0; scavSheet(); }
  hud();
  draw();
  requestAnimationFrame(frame);
}
resize();
requestAnimationFrame(frame);

if (new URLSearchParams(location.search).has('debug')) {
  window.__tw = { get t() { return t; }, T, cam, sx, sy, wx, wy, SW, FH, villagerPos, bubbleAt };
}
