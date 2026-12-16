// Swing prototype: rendering, camera and one-thumb input.
import * as S from './swing.js';

const canvas = document.getElementById('view');
const mainCtx = canvas.getContext('2d');
let ctx = mainCtx;  // helpers draw into whichever context is current (the screen or a baked layer)
const $ = (id) => document.getElementById(id);
const gameEl = $('game');
const debug = new URLSearchParams(location.search).has('debug');

// ---------- art ----------
const ART = '../art/';
const SPR = './sprites/';
const images = {};
function img(key, src) { const i = new Image(); i.src = src; images[key] = i; return i; }
for (const n of ['hero-climb', 'crates', 'barrel', 'hero-idle', 'hero-walk', 'hero-jump', 'hero-hang', 'hero-tuck', 'hero-fly', 'hero-land', 'hero-swim', 'hero-stand', 'kid', 'hook', 'drone',
  'pole', 'light', 'sign', 'tree', 'billboard', 'car', 'shelter', 'boat', 'raft', 'roofedge', 'window', 'wall', 'tower']) img(n, `${SPR}${n}.png`);
img('sky', `${ART}backdrops/act1-sky.jpg`);
img('far', `${ART}backdrops/act1-far.png`);
img('mid', `${ART}backdrops/act1-mid.png`);
img('brick', `${ART}walls/red-brick.jpg`);
img('plaster', `${ART}walls/worn-plaster.jpg`);
img('concrete', `${ART}walls/concrete.jpg`);
let manifest = {};
fetch(`${SPR}manifest.json`).then((r) => r.json()).then((m) => { manifest = m; }).catch(() => {});
const ready = (i) => i && i.complete && i.naturalWidth > 0;

// ---------- game ----------
let g = S.createGame();
const HERO_H = 60;               // her standing height, world px

// ---------- canvas and camera ----------
let W = 0, H = 0, DPR = 1, s = 1;
const cam = { x: 0, y: -200 };
let camLead = 0;
// Always landscape: on a phone held upright the whole game is turned 90
// degrees clockwise, so it reads right when the phone is turned sideways
// (rotation lock on or off).
let turned = false;
function layout() {
  const vw = window.innerWidth, vh = window.innerHeight;
  turned = vh > vw;
  const w = turned ? vh : vw, h = turned ? vw : vh;
  Object.assign(gameEl.style, { width: `${w}px`, height: `${h}px`,
    left: turned ? `${vw}px` : '0px', transform: turned ? 'rotate(90deg)' : 'none' });
}
function resize() {
  layout();
  // Size from the game box's own layout size (not getBoundingClientRect,
  // which reports the turned box).
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = gameEl.clientWidth; H = gameEl.clientHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  // Landscape: see about 760 world px across. Portrait: get closer (520),
  // so she isn't tiny, and lean the camera ahead of her instead.
  s = Math.min(W / 760, H / 560);
  baked = null;
}
window.addEventListener('resize', resize);
const sx = (x) => (x - cam.x) * s + W / 2;
const sy = (y) => (y - cam.y) * s + H / 2;
function camTargetY() {
  // Keep the water low on screen; follow her up when she climbs.
  const lowest = -(0.2 * H) / s;
  return Math.min(g.hero.y + 20, lowest);
}
function moveCamera(dt, snap) {
  const h = g.hero;
  const want = Math.max(-170, Math.min(170, h.vx * 0.4)) + h.face * 50;
  camLead += (want - camLead) * (snap ? 1 : Math.min(1, dt * 1.6));
  const lead = camLead;
  const tx = Math.max(-200 + (W / 2) / s, Math.min(g.c.length - (W / 2) / s + 100, h.x + lead));
  const k = snap ? 1 : Math.min(1, dt * 3.5);
  cam.x += (tx - cam.x) * k;
  cam.y += (camTargetY() - cam.y) * (snap ? 1 : Math.min(1, dt * 2.5));
}

// ---------- drawing helpers ----------
function pattern(key, scale) {
  if (!ready(images[key])) return null;
  const p = ctx.createPattern(images[key], 'repeat');
  p.setTransform(new DOMMatrix().scale(scale * s));
  return p;
}

// ---------- baked layers ----------
// The course never moves, so it is drawn once (and once mirrored for the
// reflection) at the current zoom; each frame just copies the visible part.
// The backdrop tiles are pre-scaled the same way.
const WORLD = { x0: -320, x1: 4450, y0: -620, y1: 70 };
let baked = null;
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
// Cut a baked layer into tiles and keep only the ones with something in
// them, so mostly-empty sky costs nothing to copy.
const TILE = 256;
function chunk(c) {
  const out = { width: c.width, height: c.height, tiles: [] };
  const cx = c.getContext('2d', { willReadFrequently: true });
  for (let y = 0; y < c.height; y += TILE) for (let x = 0; x < c.width; x += TILE) {
    const w = Math.min(TILE, c.width - x), h = Math.min(TILE, c.height - y);
    const d = cx.getImageData(x, y, w, h).data;
    let any = false;
    for (let i = 3; i < d.length; i += 64) if (d[i] > 8) { any = true; break; }
    if (!any) continue;
    const t = makeCanvas(w, h); t.getContext('2d').drawImage(c, x, y, w, h, 0, 0, w, h);
    out.tiles.push({ x, y, w, h, c: t });
  }
  return out;
}
function allLoaded() { return Object.values(images).every(ready); }
// The hook mask: the foreground art drawn once at a quarter scale; every
// 4x4 world-pixel cell with paint in it can be hooked.
let mask = null;
function bakeMask() {
  const cell = 4, k = 1 / cell;
  const w = Math.ceil((WORLD.x1 - WORLD.x0) * k), h = Math.ceil((0 - WORLD.y0) * k);
  const c = makeCanvas(w, h);
  const save = { s, W, H, DPR, x: cam.x, y: cam.y, ctx };
  s = k; W = 0; H = 0; DPR = 1; cam.x = WORLD.x0; cam.y = WORLD.y0;
  ctx = c.getContext('2d', { willReadFrequently: true });
  drawProps(g.c); drawBuildings(g.c); drawScenery(g.c);
  const px = ctx.getImageData(0, 0, w, h).data;
  ({ s, W, H, DPR } = save); cam.x = save.x; cam.y = save.y; ctx = save.ctx;
  const data = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) data[i] = px[i * 4 + 3] > 60 ? 1 : 0;
  mask = { x0: WORLD.x0, y0: WORLD.y0, cell, w, h, data };
}
function bake() {
  if (!mask) bakeMask();
  S.setMask(g, mask);
  const k = s * DPR;
  const ww = (WORLD.x1 - WORLD.x0) * k, wh = (WORLD.y1 - WORLD.y0) * k;
  const world = makeCanvas(ww, wh), refl = makeCanvas(ww, (0 - WORLD.y0) * k);
  const saveCam = { x: cam.x, y: cam.y }, saveCtx = ctx;
  // Point the camera so world (x0, y0) lands on the layer's top-left.
  cam.x = WORLD.x0 + (W / 2) / s; cam.y = WORLD.y0 + (H / 2) / s;
  ctx = world.getContext('2d'); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawProps(g.c); drawBuildings(g.c); drawScenery(g.c);
  // Mirror: the reflection layer starts at the waterline and runs down.
  ctx = refl.getContext('2d');
  ctx.setTransform(1, 0, 0, -1, 0, (0 - WORLD.y0) * k);
  ctx.globalAlpha = 0.24;
  ctx.drawImage(world, 0, 0);
  ctx.globalAlpha = 1;
  ctx = saveCtx; cam.x = saveCam.x; cam.y = saveCam.y;
  // Backdrop tiles at display size.
  const tile = (key, hh) => {
    const i = images[key];
    const c = makeCanvas(hh * i.naturalWidth / i.naturalHeight * DPR, hh * DPR);
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    return c;
  };
  baked = { world: chunk(world), refl: chunk(refl), far: tile('far', Math.max(110, 260 * s)), mid: tile('mid', Math.max(120, 300 * s)) };
  // The sky is a CSS background on #sky behind the canvas: the compositor draws it for free.
}
function sprite(key, x, base, h, flip = false, alpha = 1) {
  // Draw a sprite with its bottom centre at (x, base), h world px tall.
  const i = images[key];
  if (!ready(i)) return;
  const w = h * i.naturalWidth / i.naturalHeight;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(sx(x), sy(base));
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(i, -w * s / 2, -h * s, w * s, h * s);
  ctx.restore();
}

// ---------- the scene ----------
function drawBackdrop(now) {
  const horizon = sy(0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // Far hills and the drowned town: pre-scaled tiles, parallax. (The sky is #sky, behind the canvas.)
  ctx.clearRect(0, 0, W * DPR, H * DPR);
  // Water first, starting a little above the horizon, so no sky shows
  // through the gap under the painted layers.
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const wg = ctx.createLinearGradient(0, horizon - 14, 0, H);
  wg.addColorStop(0, '#7f8e9d'); wg.addColorStop(0.25, '#5f7282'); wg.addColorStop(1, '#25333e');
  ctx.fillStyle = wg; ctx.fillRect(0, horizon - 14, W, H - horizon + 14);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  tiles(baked.far, horizon * DPR - baked.far.height + 3 * DPR, 0.12);
  tiles(baked.mid, horizon * DPR - baked.mid.height + 3 * DPR, 0.3);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
function tiles(c, y, k) {
  const ww = c.width;
  let x0 = -((cam.x * s * DPR * k) % ww); if (x0 > 0) x0 -= ww;
  for (let x = x0; x < W * DPR; x += ww - 1) ctx.drawImage(c, Math.round(x), Math.round(y));
}
function blit(L, wx0, wy0, wobble) {
  // Copy the visible tiles of a baked world layer.
  const dx = sx(wx0) * DPR, dy = sy(wy0) * DPR, Wd = W * DPR, Hd = H * DPR;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const t of L.tiles) {
    const x = dx + t.x + (wobble ? wobble(t.y) : 0), y = dy + t.y;
    if (x > Wd || y > Hd || x + t.w < 0 || y + t.h < 0) continue;
    ctx.drawImage(t.c, Math.round(x), Math.round(y));
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}

function drawProps(c) {
  for (const p of c.props) {
    const spec = S.PROPS[p.type];
    sprite(p.type, p.x, spec.sink, p.h);
  }
}
const KIND_TEX = { brick: ['brick', 0.22], plaster: ['plaster', 0.3], concrete: ['concrete', 0.3] };
function drawBuildings(c) {
  for (const p of c.platforms) {
    if (!KIND_TEX[p.kind]) continue;
    const x = sx(p.x), y = sy(p.top), w = p.w * s, h = sy(60) - y;
    const [tex, sc] = KIND_TEX[p.kind];
    ctx.fillStyle = pattern(tex, sc) || '#8d8a84';
    ctx.fillRect(x, y, w, h);
    // Weather it toward the palette and darken toward the water.
    const g2 = ctx.createLinearGradient(0, y, 0, y + h);
    g2.addColorStop(0, 'rgba(40,48,60,.18)'); g2.addColorStop(1, 'rgba(30,40,52,.6)');
    ctx.fillStyle = g2; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x, y, 2 * s, h); ctx.fillRect(x + w - 2 * s, y, 2 * s, h);
    // Windows in a row below the roof.
    if (ready(images.window)) {
      const n = Math.floor((p.w - 20) / 70);
      for (let i = 0; i < n; i += 1) {
        const wx = p.x + (p.w - (n - 1) * 70) / 2 + i * 70;
        sprite('window', wx, p.top + 62, 34);
      }
    }
    // Roof edge.
    if (ready(images.roofedge)) ctx.drawImage(images.roofedge, x - 8 * s, y - 6 * s, w + 16 * s, 16 * s);
  }
}
function drawScenery(c) {
  for (const p of c.scenery) sprite(p.type, p.x, p.base, p.h);
  // The water tower, where the survivor waits.
  const t = c.props.find((p) => p.type === 'tower');
  if (t) sprite('tower', t.x, S.PROPS.tower.sink, t.h);
}

function drawKid(now) {
  const sv = g.c.survivor;
  const bob = g.rescued ? 0 : Math.abs(Math.sin(now * 2)) * 3;
  sprite('kid', sv.x + 18, sv.y - bob, 38, true);
}

function heroFrame(h) {
  if (h.state === 'swing' || (h.rope && h.state !== 'ground')) return 'hero-hang';
  if (h.state === 'swim') return 'hero-swim';
  if (h.state === 'climb') return 'hero-climb';
  if (h.state === 'ground' || h.state === 'caught') {
    if (h.landT > 0) return 'hero-land';
    if (Math.abs(h.vx) > 25) return Math.floor(g.t / 0.16) % 2 ? 'hero-walk' : 'hero-idle';
    return 'hero-stand';
  }
  if (h.vy < -120) return h.rope === null && Math.abs(h.vx) < 200 ? 'hero-jump' : 'hero-tuck';
  return Math.abs(h.vx) > 180 ? 'hero-fly' : 'hero-tuck';
}
// World scale for each frame: the pose sheet and the standing art were
// drawn at different sizes.
const FRAME_H = { 'hero-climb': HERO_H, 'hero-idle': HERO_H, 'hero-walk': HERO_H, 'hero-jump': HERO_H * 0.9, 'hero-hang': HERO_H * 1.28, 'hero-tuck': HERO_H * 0.86, 'hero-fly': HERO_H * 0.96, 'hero-land': HERO_H * 0.66, 'hero-swim': HERO_H * 0.42, 'hero-stand': HERO_H };

function drawHero(now) {
  const h = g.hero;
  const key = heroFrame(h);
  const i = images[key];
  if (!ready(i)) return;
  const fh = FRAME_H[key], fw = fh * i.naturalWidth / i.naturalHeight;
  const flip = h.face < 0;
  ctx.save();
  if (h.state === 'caught') ctx.globalAlpha = 0.4 + 0.4 * Math.abs(Math.sin(now * 12));
  if (key === 'hero-hang' && h.rope) {
    // Hang from the rope by her raised fist, swung along it.
    const hx = h.x, hy = h.y - S.P.handUp;
    const ang = Math.atan2(hx - h.rope.x, hy - h.rope.y);   // 0 = hanging straight down
    const grip = manifest[key]?.grip || [i.naturalWidth * 0.9, 4];
    const k = fh / i.naturalHeight;
    ctx.translate(sx(hx), sy(hy));
    ctx.rotate(-ang);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(i, -grip[0] * k * s, -grip[1] * k * s, fw * s, fh * s);
  } else {
    let base = h.y + S.P.halfH;
    if (key === 'hero-swim') base = 9 + Math.sin(now * 2.4) * 1.5;  // head and shoulders above the surface, bobbing
    if (key === 'hero-tuck' || key === 'hero-fly' || key === 'hero-jump') base = h.y + fh / 2;
    if (key === 'hero-climb') base += g.dir === h.face ? Math.sin(now * 14) * 1.5 : 0;  // a little effort while climbing
    ctx.translate(sx(h.x), sy(base));
    if (key === 'hero-fly') ctx.rotate(Math.atan2(h.vy, Math.abs(h.vx)) * 0.4 * (flip ? -1 : 1));
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(i, -fw * s / 2, -fh * s, fw * s, fh * s);
  }
  ctx.restore();
  // The light's hold on her.
  if (h.spotted > 0.02) {
    ctx.strokeStyle = `rgba(255,90,70,${0.5 + h.spotted * 0.5})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(sx(h.x), sy(h.y - 34), 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * h.spotted); ctx.stroke();
  }
}

function drawRope(now) {
  const h = g.hero;
  const hand = { x: h.x, y: h.y - S.P.handUp };
  let end = null, slack = 0;
  if (h.rope) {
    end = h.rope;
    const d = Math.hypot(hand.x - end.x, hand.y - end.y);
    slack = Math.max(0, h.rope.len - d);
  } else if (h.hook) {
    const f = Math.min(1, h.hook.t / h.hook.dur);
    end = { x: hand.x + (h.hook.x - hand.x) * f, y: hand.y + (h.hook.y - hand.y) * f };
  }
  if (!end) return;
  ctx.strokeStyle = '#c8b28a'; ctx.lineWidth = Math.max(1.5, 2.2 * s); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx(hand.x), sy(hand.y));
  const mx = (hand.x + end.x) / 2, my = (hand.y + end.y) / 2 + slack * 0.7;
  ctx.quadraticCurveTo(sx(mx), sy(my), sx(end.x), sy(end.y)); ctx.stroke();
  // The hook, pointing along the rope.
  const hk = images.hook;
  if (ready(hk)) {
    const ang = Math.atan2(end.y - hand.y, end.x - hand.x);
    const hw = 22, hh = hw * hk.naturalHeight / hk.naturalWidth;
    ctx.save(); ctx.translate(sx(end.x), sy(end.y)); ctx.rotate(ang);
    ctx.drawImage(hk, -hw * s * 0.85, -hh * s / 2, hw * s, hh * s); ctx.restore();
  }
}

function drawTarget(now) {
  // A small ring where the thumb pointed, fading out.
  while (shots.length && now - shots[0].t > 0.5) shots.shift();
  for (const sh of shots) {
    const a = 1 - (now - sh.t) / 0.5;
    ctx.strokeStyle = `rgba(255,230,170,${0.8 * a})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx(sh.x), sy(sh.y), (6 + (1 - a) * 10) * Math.max(1, s), 0, 7); ctx.stroke();
  }
}

function drawDrones(now) {
  for (const d of g.drones) {
    const dw = 90, dh = dw * 78 / 210;
    if (d.down > 0) {
      // Sinking after a yank.
      const a = Math.max(0, Math.min(1, d.down / S.DRONE.respawn));
      const y = Math.min(d.fallY, 30);
      ctx.save(); ctx.globalAlpha = 0.3 + 0.7 * a; ctx.translate(sx(d.x), sy(y)); ctx.rotate(0.5);
      if (ready(images.drone)) ctx.drawImage(images.drone, -dw * s / 2, -dh * s / 2, dw * s, dh * s);
      ctx.restore();
      continue;
    }
    // The beam: additive, pale, red-tinged when it has her.
    const ox = sx(d.x), oy = sy(d.y + 20);
    const a = S.beamAngle(d), L = S.DRONE.coneLen * s, hw = S.DRONE.coneHalf;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(ox, oy, 4, ox, oy, L);
    const tint = d.lock > 0 ? '255,170,150' : '230,240,255';
    gr.addColorStop(0, `rgba(${tint},.42)`); gr.addColorStop(1, `rgba(${tint},0)`);
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(ox, oy);
    ctx.lineTo(ox + Math.sin(a - hw) * L, oy + Math.cos(a - hw) * L);
    ctx.lineTo(ox + Math.sin(a + hw) * L, oy + Math.cos(a + hw) * L);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    const bob = Math.sin(now * 3 + d.x0) * 3;
    ctx.save(); ctx.translate(sx(d.x), sy(d.y + bob));
    if (d.dir < 0) ctx.scale(-1, 1);
    if (ready(images.drone)) ctx.drawImage(images.drone, -dw * s / 2, -dh * s / 2, dw * s, dh * s);
    ctx.restore();
    ctx.fillStyle = d.lock > 0 ? 'rgba(255,200,180,.95)' : 'rgba(240,248,255,.95)';
    ctx.beginPath(); ctx.arc(sx(d.x), sy(d.y + 20 + bob), 3.5 * s + 1, 0, 7); ctx.fill();
  }
}

function drawDebris(now) {
  // Floating stepping stones, bobbing (drawn live, not baked).
  for (const p of g.c.platforms) {
    if (p.kind !== 'crates' && p.kind !== 'barrel') continue;
    const bob = Math.sin(now * 1.7 + p.x) * 1.8;
    const i = images[p.kind];
    if (!ready(i)) continue;
    const h = p.w * i.naturalHeight / i.naturalWidth;
    sprite(p.kind, p.x + p.w / 2, p.top + h * (p.kind === 'barrel' ? 0.82 : 0.72) + bob, h);
  }
}
function drawWorld(now) {
  blit(baked.world, WORLD.x0, WORLD.y0);
  drawDebris(now);
  drawKid(now);
  drawRope(now);
  drawHero(now);
}

function drawWaterFront(now) {
  // Everything below the surface sits behind murky water; a bright line
  // and slow ripples mark the surface.
  const y0 = sy(0);
  if (y0 >= H) return;
  const gr = ctx.createLinearGradient(0, y0, 0, Math.min(H, y0 + 160 * s));
  gr.addColorStop(0, 'rgba(78,96,112,.72)'); gr.addColorStop(1, 'rgba(40,54,66,.92)');
  ctx.fillStyle = gr; ctx.fillRect(0, y0, W, H - y0);
  ctx.fillStyle = 'rgba(225,232,238,.5)'; ctx.fillRect(0, y0, W, Math.max(1, s));
  ctx.fillStyle = 'rgba(220,228,235,.12)';
  for (let i = 0; i < 50; i += 1) {
    const yy = y0 + 3 + ((i * 37) % 100) / 100 * (H - y0);
    const depth = (yy - y0) / Math.max(1, H - y0);
    const xx = (((i * 173) % (W + 80)) - (cam.x * s) * (0.6 + depth * 0.4) + now * (8 + depth * 12)) % (W + 80);
    ctx.fillRect(xx < -40 ? xx + W + 80 : xx - 40, yy, 14 + depth * 40, 1 + depth * 1.5);
  }
}

function drawReflection(now) {
  // The course mirrored into the water, baked; each tile row is nudged
  // sideways so it shimmers. Clipped to the water.
  const y0 = sy(0);
  if (y0 >= H) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, y0, W, H - y0); ctx.clip();
  blit(baked.refl, WORLD.x0, 0, (ty) => Math.sin(ty * 0.03 + now * 1.4) * (1 + ty * 0.01) * DPR);
  ctx.restore();
}

function draw(now) {
  if (!baked) { if (!allLoaded()) { mainCtx.fillStyle = '#2c3c48'; mainCtx.fillRect(0, 0, canvas.width, canvas.height); return; } bake(); }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const off = skip;
  if (!off.back) drawBackdrop(now);
  if (!off.refl) drawReflection(now);
  if (!off.world) drawWorld(now);
  if (!off.water) drawWaterFront(now);
  if (!off.drones) drawDrones(now);
  drawTarget(now);
  if (debug) {
    ctx.fillStyle = '#fff'; ctx.font = '12px monospace';
    ctx.fillText(`${fps.toFixed(0)} fps · ${g.hero.state} · x ${g.hero.x | 0}`, 8, H - 10);
  }
}

// ---------- input: buttons ----------
// Left thumb: a two-way pad (slide between ◀ and ▶). Right thumb: jump,
// and the hook (hold to swing, let go to fly). Each takes its own finger.
let padDir = 0, keyDir = 0;
const pushDir = () => S.setDir(g, padDir || keyDir);
function holdButton(el, down, up, move) {
  let id = null;
  el.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    id = e.pointerId; el.setPointerCapture(id); el.classList.add('on');
    down(e); hideHint();
  });
  if (move) el.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; el.classList.remove('on'); up(e); };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
}
function padFrom(e) {
  // Which half of the pad is the thumb over? Works turned or not.
  const r = $('pad').getBoundingClientRect();
  const along = turned ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
  const d = along < 0.5 ? -1 : 1;
  if (d !== padDir) { padDir = d; pushDir(); }
  $('padL').classList.toggle('on', d < 0); $('padR').classList.toggle('on', d > 0);
}
holdButton($('pad'), padFrom, () => { padDir = 0; pushDir(); $('padL').classList.remove('on'); $('padR').classList.remove('on'); }, padFrom);
// Point and shoot: touch the world (anywhere that isn't a button) to throw
// the hook there; hold to swing; lift to let go. A second finger re-throws.
let hookPointer = null;
function toGame(e) {
  // Screen point to game-box point (the box may be turned 90 degrees).
  return turned ? { x: e.clientY, y: window.innerWidth - e.clientX } : { x: e.clientX, y: e.clientY };
}
canvas.addEventListener('pointerdown', (e) => {
  const p = toGame(e);
  const wx = (p.x - W / 2) / s + cam.x, wy = (p.y - H / 2) / s + cam.y;
  hookPointer = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  S.shootAt(g, wx, wy);
  shots.push({ x: wx, y: wy, t: performance.now() / 1000 });
  hideHint();
});
const liftHook = (e) => { if (e.pointerId !== hookPointer) return; hookPointer = null; S.hookUp(g); };
canvas.addEventListener('pointerup', liftHook);
canvas.addEventListener('pointercancel', liftHook);
const shots = [];
holdButton($('jump'), () => S.jump(g), () => {});

const keys = { left: false, right: false };
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a') keys.left = true;
  else if (k === 'ArrowRight' || k === 'd') keys.right = true;
  else if (k === ' ' || k === 'z' || k === 'Shift') S.hookDown(g);
  else if (k === 'ArrowUp' || k === 'w' || k === 'x') S.jump(g);
  else return;
  e.preventDefault(); keyDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); pushDir(); hideHint();
});
window.addEventListener('keyup', (e) => {
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a') keys.left = false;
  else if (k === 'ArrowRight' || k === 'd') keys.right = false;
  else if (k === ' ' || k === 'z' || k === 'Shift') S.hookUp(g);
  keyDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); pushDir();
});

$('full').onclick = async () => {
  // Android: full screen and lock to landscape. iPhone ignores this; the
  // game still draws sideways.
  try { await document.documentElement.requestFullscreen?.(); await screen.orientation?.lock?.('landscape'); } catch (e) { /* not supported */ }
};

let hintTimer = setTimeout(() => {}, 0);
function hideHint() { clearTimeout(hintTimer); hintTimer = setTimeout(() => { $('hint').style.opacity = '0'; }, 2500); }

$('back').onclick = () => { location.href = '../'; };
$('restart').onclick = () => restart();
$('again').onclick = () => restart();
function restart() { g = S.createGame(); if (mask) S.setMask(g, mask); padDir = 0; keyDir = 0; $('card').style.display = 'none'; moveCamera(0, true); }

// ---------- tuning panel ----------
// Sliders for the feel numbers in S.P. Changes apply at once, are saved on
// this phone, and "Copy numbers" gives Law a block to paste back to Claude.
const TUNE_KEY = 'higherground.swing.tune2';  // tune1 belonged to the dropped Rico-style grapple
const TUNE = [
  ['swingAssist', 'Swing assist', 0, 900, 20, 'Extra push along the swing in the way she is moving'],
  ['launch', 'Lift-off pull', 0, 900, 20, 'Shot from a roof: the yank into the swing'],
  ['releaseBoost', 'Release boost', 1, 1.5, 0.01, 'Speed multiplier when you let go'],
  ['releaseLift', 'Release lift', 0, 300, 10, 'Upward pop when you let go'],
  ['releaseForward', 'Release push', 0, 600, 10, 'Forward push when you let go'],
  ['pump', 'Swing pump', 0, 1400, 20, '◀ ▶ push along the rope'],
  ['maxRope', 'Reach', 200, 700, 10, 'How far the hook can go'],
  ['gravity', 'Gravity', 700, 2600, 50, 'How heavy she is'],
  ['maxSpeed', 'Top speed', 500, 1800, 25, 'Nothing goes faster than this'],
  ['airControl', 'Air steering', 0, 900, 20, '◀ ▶ push while in the air'],
  ['hopUp', 'Jump', 200, 800, 10, 'Jump off a roof'],
  ['waterLeap', 'Water leap', 200, 900, 10, 'Jump while swimming'],
  ['waterPull', 'Water haul', 200, 1200, 20, 'How fast a hook pulls her out of the water'],
  ['swimSpeed', 'Swim speed', 60, 300, 10, '◀ ▶ in the water'],
  ['climbSpeed', 'Climb speed', 30, 250, 5, 'Up walls and poles'],
  ['wallJumpX', 'Wall jump out', 100, 700, 10, 'Sideways kick off a wall'],
  ['wallJumpY', 'Wall jump up', 200, 800, 10, 'Upward kick off a wall'],
  ['walk', 'Walk speed', 60, 300, 10, 'Walking on roofs'],
];
const DEFAULTS = Object.fromEntries(TUNE.map(([k]) => [k, S.P[k]]));
try { Object.assign(S.P, JSON.parse(localStorage.getItem(TUNE_KEY) || '{}')); } catch (e) { /* none saved */ }
let paused = false;
const fmt = (v, step) => (step < 1 ? v.toFixed(2) : String(Math.round(v)));
function buildTune() {
  $('tuneRows').innerHTML = TUNE.map(([k, label, lo, hi, step, help]) => `<div class="trow" data-k="${k}"><div class="top"><b>${label}</b><button data-d="-1">−</button><output>${fmt(S.P[k], step)}</output><button data-d="1">+</button></div><input type="range" min="${lo}" max="${hi}" step="${step}" value="${S.P[k]}"><small>${help}${S.P[k] !== DEFAULTS[k] ? ` · default ${fmt(DEFAULTS[k], step)}` : ''}</small></div>`).join('');
}
function setTune(k, v) {
  const row = TUNE.find((r) => r[0] === k);
  const [, , lo, hi, step] = row;
  v = Math.max(lo, Math.min(hi, Math.round(v / step) * step));
  S.P[k] = +v.toFixed(4);
  const changed = Object.fromEntries(TUNE.filter(([kk]) => S.P[kk] !== DEFAULTS[kk]).map(([kk]) => [kk, S.P[kk]]));
  try { localStorage.setItem(TUNE_KEY, JSON.stringify(changed)); } catch (e) { /* storage off */ }
  const el = $('tuneRows').querySelector(`[data-k="${k}"]`);
  el.querySelector('output').textContent = fmt(S.P[k], step);
  el.querySelector('input').value = S.P[k];
}
$('tuneRows').addEventListener('input', (e) => { const r = e.target.closest('.trow'); if (r && e.target.type === 'range') setTune(r.dataset.k, +e.target.value); });
$('tuneRows').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-d]'); if (!b) return;
  const r = b.closest('.trow'), row = TUNE.find((x) => x[0] === r.dataset.k);
  setTune(row[0], S.P[row[0]] + +b.dataset.d * row[4]);
});
$('tuneBtn').onclick = () => { buildTune(); $('tune').classList.add('open'); paused = true; };
$('tuneClose').onclick = () => { $('tune').classList.remove('open'); $('tuneOut').style.display = 'none'; paused = false; };
$('tuneReset').onclick = () => { Object.assign(S.P, DEFAULTS); try { localStorage.removeItem(TUNE_KEY); } catch (e) { /* */ } buildTune(); };
$('tuneCopy').onclick = async () => {
  const text = `Higher Ground swing tune: ${JSON.stringify(Object.fromEntries(TUNE.map(([k]) => [k, S.P[k]])))}`;
  const out = $('tuneOut'); out.value = text; out.style.display = 'block'; out.select();
  try { await navigator.clipboard.writeText(text); $('tuneCopy').textContent = 'Copied ✓'; setTimeout(() => { $('tuneCopy').textContent = 'Copy numbers'; }, 1500); } catch (e) { /* select-all fallback above */ }
};
// Keep the panel's touches from reaching the game.
for (const ev of ['pointerdown', 'pointerup']) $('tune').addEventListener(ev, (e) => e.stopPropagation());

// ---------- events → feel ----------
function buzz(ms) { try { navigator.vibrate?.(ms); } catch (e) { /* no haptics */ } }
function handleEvents() {
  for (const ev of g.events) {
    if (ev === 'attach') buzz(8);
    if (ev === 'springoff' || ev === 'mantle') buzz(6);
    if (ev === 'land') buzz(12);
    if (ev === 'yank') buzz([20, 30, 20]);
    if (ev === 'caught') { buzz(80); $('flash').style.opacity = '1'; setTimeout(() => { $('flash').style.opacity = '0'; }, 500); }
    if (ev === 'rescued') setTimeout(() => { $('card').style.display = 'flex'; }, 700);
  }
  g.events.length = 0;
}

// ---------- loop ----------
let last = performance.now(), acc = 0, fps = 60;
const skip = {};  // debug: switch off parts of the frame to measure them
function frame(t) {
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  acc += dt;
  const STEP = 1 / 120;
  if (paused) acc = 0;
  while (acc >= STEP) { S.step(g, STEP); acc -= STEP; }
  handleEvents();
  moveCamera(dt);
  draw(t / 1000);
  requestAnimationFrame(frame);
}
resize();
moveCamera(0, true);
requestAnimationFrame(frame);

if (debug) window.__sw = { get g() { return g; }, S, cam, sx, sy, skip, get fps() { return fps; } };
