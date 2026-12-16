// Swing prototype: rendering, camera and one-thumb input.
import * as S from './swing.js';
import * as R from './rigmotion.js';
import * as Wt from './water.js';
import * as Rn from './rain.js';
import * as Snd from './sound.js';
import * as Fx from './fx.js';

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
// The hero is a cutout rig: painted parts on a skeleton (rigmotion.js).
// ?sprites switches back to the old single-frame poses for comparison.
const useRig = !new URLSearchParams(location.search).has('sprites');
const rigImages = {};
// Each piece is shrunk once to about the size it's drawn at (with room for
// zoom), so the phone isn't scaling big paintings down every frame.
let rigLoaded = 0;
for (const n of R.PIECES) {
  const i = new Image();
  i.onload = () => {
    const k = 0.3, c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height);
    rigImages[n] = c; rigLoaded += 1;
  };
  i.src = `./rig/${n}.png`;
}
const rigReady = () => rigLoaded === R.PIECES.length;
const anim = R.createAnimator();

// Painted water and weather (next/art/water, next/art/weather). The rain
// layers are very faint as painted, so their opacity is boosted once on
// load; tiling ones become canvas patterns.
const fxArt = {}, waterArt = {}, rainArt = {};
// Rain is drawn at a third of the resolution into its own canvas over the
// game canvas, which the browser stretches on the GPU: full-screen layers
// are the costliest thing on a phone.
const rainCanvas = document.getElementById('rain'), rainCtx = rainCanvas.getContext('2d');
// The far rain sits behind the game canvas: it only shows against the sky
// and the distance, never over her or the rooftops.
const rainBack = document.getElementById('rainBack'), rainBackCtx = rainBack.getContext('2d');
function loadArt(src, done) { const i = new Image(); i.onload = () => done(i); i.src = src; }
function boosted(i, k) {
  const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
  const x = c.getContext('2d'); x.drawImage(i, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height);
  for (let p = 3; p < d.data.length; p += 4) d.data[p] = Math.min(255, d.data[p] * k);
  x.putImageData(d, 0, 0);
  return c;
}
for (const k of Object.keys(Fx.SHEETS)) loadArt(`${ART}${k === 'drip' || k === 'roof-splash' ? 'weather' : 'water'}/${k}.png`, (i) => { fxArt[k] = i; });
loadArt(`${ART}water/surface-strip.jpg`, (i) => {
  const faded = fadedStrip(i);
  let cache = null;
  // The strip at a given height in device pixels, made once per size.
  waterArt.stripAt = (hgt) => {
    if (!cache || cache.height !== hgt) {
      const c = document.createElement('canvas'); c.height = hgt; c.width = Math.round(faded.width * hgt / faded.height);
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(faded, 0, 0, c.width, c.height);
      cache = c;
    }
    return cache;
  };
});
loadArt(`${ART}water/light-rays.png`, (i) => { waterArt.rays = i; });
loadArt(`${ART}water/foam-edge.png`, (i) => { waterArt.foam = i; });
loadArt(`${ART}water/depth-tile.png`, (i) => {
  let cache = null;
  // Deep water for a screen of w x h device px: the tile repeated (one tile
  // wider than the screen, so it can slide), darkening downward. Opaque.
  waterArt.depthAt = (w, h, k) => {
    const tile = Math.round(512 * 0.6 * k);
    if (!cache || cache.w !== w || cache.h !== h || cache.tile !== tile || cache.rays !== !!waterArt.rays) {
      const c = document.createElement('canvas'); c.width = w + tile; c.height = h;
      const x = c.getContext('2d');
      for (let ty = 0; ty < h; ty += tile) for (let tx = 0; tx < c.width; tx += tile) x.drawImage(i, tx, ty, tile, tile);
      // Light coming down from the surface, painted in once.
      if (waterArt.rays) {
        x.globalAlpha = 0.35;
        const rw = Math.round(260 * k / 2), rh = rw * 768 / 512;
        for (let rx = -rw / 3; rx < c.width; rx += rw * 1.15) x.drawImage(waterArt.rays, rx, -4, rw, rh);
        x.globalAlpha = 1;
      }
      const gr = x.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(8,18,24,0)'); gr.addColorStop(0.15, 'rgba(8,18,24,.05)'); gr.addColorStop(0.7, 'rgba(8,18,24,.5)'); gr.addColorStop(1, 'rgba(8,18,24,.6)');
      x.fillStyle = gr; x.fillRect(0, 0, c.width, h);
      cache = { c, w, h, tile, rays: !!waterArt.rays };
    }
    return cache;
  };
});
for (const [k, boost] of [['far', 3], ['mid', 1.6], ['near', 1.2], ['sheet', 1.2]]) loadArt(`${ART}weather/rain-${k}.png`, (i) => { rainArt[k] = rainCtx.createPattern(boosted(i, boost), 'repeat'); });
// The surface strip fades out toward its bottom so it melts into the deep
// water instead of ending in a hard line.
function fadedStrip(i) {
  const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
  const x = c.getContext('2d'); x.drawImage(i, 0, 0);
  x.globalCompositeOperation = 'destination-in';
  const gr = x.createLinearGradient(0, 0, 0, c.height);
  gr.addColorStop(0, 'rgba(0,0,0,.92)'); gr.addColorStop(0.5, 'rgba(0,0,0,.72)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gr; x.fillRect(0, 0, c.width, c.height);
  return c;
}
const fx = Fx.createFx();

// ---------- game ----------
let g = S.createGame();
const WORLD_X = [-320, 4450];
let water = Wt.createWater(WORLD_X[0], WORLD_X[1], g.c.platforms);
const weather = Rn.createWeather(0.6);
const waterY = (x) => Wt.height(water, x);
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
  gameEl.style.setProperty('--tile', `${Math.round(H * 4)}px`);  // the sky image is 4:1, drawn full height
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  // Landscape: see about 760 world px across. Portrait: get closer (520),
  // so she isn't tiny, and lean the camera ahead of her instead.
  s = Math.min(W / 760, H / 480);   // closer than before so she reads at phone size; still ~1000 px ahead in landscape
  baked = null;
}
window.addEventListener('resize', resize);
const sx = (x) => (x - cam.x) * s + W / 2 + (feelShake.x || 0);
const sy = (y) => (y - cam.y) * s + H / 2 + (feelShake.y || 0);
const feelShake = { x: 0, y: 0 };
function camTargetY() {
  // Keep the water low on screen; follow her up when she climbs.
  const lowest = -(0.28 * H) / s;   // the surface sits about four-fifths of the way down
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
const WORLD = { x0: WORLD_X[0], x1: WORLD_X[1], y0: -620, y1: 70 };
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
  if (!rec) S.setMask(g, mask);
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
  // Distant layers get atmosphere: a little washed out and blue-grey, the
  // far hills more than the town, so the playable foreground stands clear.
  const tile = (key, hh, haze) => {
    const i = images[key];
    const c = makeCanvas(hh * i.naturalWidth / i.naturalHeight * DPR, hh * DPR);
    const x = c.getContext('2d');
    x.filter = `saturate(${1 - haze * 1.2}) contrast(${1 - haze * 0.8})`;
    x.drawImage(i, 0, 0, c.width, c.height);
    x.filter = 'none';
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = `rgba(146,160,178,${haze})`; x.fillRect(0, 0, c.width, c.height);
    return c;
  };
  baked = { world: chunk(world), refl: chunk(refl), far: tile('far', Math.max(110, 260 * s), 0.34), mid: tile('mid', Math.max(120, 300 * s), 0.16) };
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
  // The distant flood at the foot of the backdrop: tinted toward the
  // foreground water so it doesn't read as a flat grey strip.
  const band = 34 * s, dw = ctx.createLinearGradient(0, horizon - band, 0, horizon + 2);
  dw.addColorStop(0, 'rgba(64,92,98,0)'); dw.addColorStop(0.55, 'rgba(64,92,98,.45)'); dw.addColorStop(1, 'rgba(58,88,94,.8)');
  ctx.fillStyle = dw; ctx.fillRect(0, horizon - band, W, band + 2);
}
function tiles(c, y, k) {
  const ww = c.width;
  let x0 = -((cam.x * s * DPR * k) % ww); if (x0 > 0) x0 -= ww;
  for (let x = x0; x < W * DPR; x += ww - 1) ctx.drawImage(c, Math.round(x), Math.round(y));
}
function sliced(L, wx0, wy0, band, wobble, fade) {
  // Copy a baked layer in horizontal bands, each with its own sideways nudge.
  const dx = sx(wx0) * DPR, dy = sy(wy0) * DPR, Wd = W * DPR, Hd = H * DPR;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const t of L.tiles) {
    const x = dx + t.x, y = dy + t.y;
    if (x - 40 > Wd || y > Hd || x + t.w + 40 < 0 || y + t.h < 0) continue;
    for (let yy = 0; yy < t.h; yy += band) {
      const Y = y + yy;
      if (Y > Hd) break;
      if (Y + band < 0) continue;
      const hh = Math.min(band, t.h - yy);
      if (fade) { const a = fade(t.y + yy); if (a <= 0.01) continue; ctx.globalAlpha = a; }
      ctx.drawImage(t.c, 0, yy, t.w, hh, Math.round(x + wobble(t.y + yy)), Math.round(Y), t.w, hh);
    }
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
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
  if (h.state === 'mantle') return (h.mantleK || 0) < 0.6 ? 'hero-climb' : 'hero-land';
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

// ---------- feel: easing, squash and stretch ----------
const feel = { ang: 0, squash: 0, stretch: 0, shake: 0, shakeX: 0, shakeY: 0, frame: null };
function lerpAngle(a, b, k) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; }

function drawRigHero(now, dt) {
  const h = g.hero;
  const sol = R.animate(anim, h, { dir: g.dir || 0, handUp: S.P.handUp, halfH: S.P.halfH, halfW: S.P.halfW }, Math.min(dt, 0.05));
  feel.squash = Math.max(0, feel.squash - dt * 6); feel.stretch = Math.max(0, feel.stretch - dt * 7);
  const sqY = 1 - 0.16 * feel.squash + 0.1 * feel.stretch, sqX = 1 + 0.12 * feel.squash - 0.07 * feel.stretch;
  // She's drawn into a small canvas of her own first, so she can get a
  // soft dark edge that lifts her off busy scenery (no hard outline).
  const box = 120, px = Math.ceil(box * s * DPR);
  if (heroCan.width !== px) { heroCan.width = heroCan.height = px; heroSil.width = heroSil.height = px; }
  const hx = heroCan.getContext('2d');
  hx.setTransform(1, 0, 0, 1, 0, 0); hx.clearRect(0, 0, px, px);
  const bob = h.state === 'swim' ? waterY(h.x) : 0;   // she rides the waves
  // Squash and stretch about her feet; her centre sits in the middle of the box.
  hx.setTransform(DPR, 0, 0, DPR, px / 2, px / 2);
  hx.translate(0, (S.P.halfH + bob) * s);
  hx.scale(sqX * s * anim.face, sqY * s);
  hx.translate(0, -S.P.halfH);
  R.draw(hx, sol, rigImages);
  const sl = heroSil.getContext('2d');
  sl.globalCompositeOperation = 'copy'; sl.drawImage(heroCan, 0, 0);
  sl.globalCompositeOperation = 'source-in'; sl.fillStyle = 'rgb(22,26,30)'; sl.fillRect(0, 0, px, px);
  ctx.save();
  if (h.state === 'caught') ctx.globalAlpha = 0.4 + 0.4 * Math.abs(Math.sin(now * 12));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const X = Math.round(sx(h.x) * DPR - px / 2), Y = Math.round(sy(h.y) * DPR - px / 2), o = Math.max(1, Math.round(1.2 * DPR));
  const a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * 0.2;
  for (const [dx, dy] of [[-o, 0], [o, 0], [0, -o], [0, o], [-o, -o], [o, o], [-o, o], [o, -o]]) ctx.drawImage(heroSil, X + dx, Y + dy);
  ctx.globalAlpha = a0;
  ctx.drawImage(heroCan, X, Y);
  ctx.restore();
}
const heroCan = document.createElement('canvas'), heroSil = document.createElement('canvas');

function drawHero(now, dt) {
  const h = g.hero;
  if (useRig && rigReady()) { drawRigHero(now, dt); return drawSpotted(h); }
  const key = heroFrame(h);
  const i = images[key];
  if (!ready(i)) return;
  const fh = FRAME_H[key], fw = fh * i.naturalWidth / i.naturalHeight;
  const flip = h.face < 0;
  // Squash on landing, stretch on take-off, both springing back.
  feel.squash = Math.max(0, feel.squash - dt * 6); feel.stretch = Math.max(0, feel.stretch - dt * 7);
  const sqY = 1 - 0.22 * feel.squash + 0.14 * feel.stretch, sqX = 1 + 0.18 * feel.squash - 0.1 * feel.stretch;
  ctx.save();
  if (h.state === 'caught') ctx.globalAlpha = 0.4 + 0.4 * Math.abs(Math.sin(now * 12));
  if (key === 'hero-hang' && h.rope) {
    // Hang from the rope by her raised fist; the body eases toward the
    // rope's angle and leans a little with her speed.
    const hx = h.x, hy = h.y - S.P.handUp;
    const target = -Math.atan2(hx - h.rope.x, hy - h.rope.y) + Math.max(-0.35, Math.min(0.35, -h.vx * 0.00035));
    feel.ang = feel.frame === key ? lerpAngle(feel.ang, target, Math.min(1, dt * 16)) : target;
    const grip = manifest[key]?.grip || [i.naturalWidth * 0.9, 4];
    const k = fh / i.naturalHeight;
    ctx.translate(sx(hx), sy(hy));
    ctx.rotate(feel.ang);
    if (flip) ctx.scale(-1, 1);
    ctx.scale(sqX, sqY);
    ctx.drawImage(i, -grip[0] * k * s, -grip[1] * k * s, fw * s, fh * s);
  } else if (key === 'hero-climb' && h.state === 'climb') {
    // Climbing: arms and legs take turns, by height climbed.
    const phase = Math.sin(h.y * 0.22);
    const moving = g.dir === h.face;
    const split = 0.52, iw = i.naturalWidth, ih = i.naturalHeight;
    ctx.translate(sx(h.x), sy(h.y + S.P.halfH));
    if (flip) ctx.scale(-1, 1);
    const up = moving ? phase * 2.6 : 0;
    // Legs (bottom part), then body and arms (top part), offset in turn.
    ctx.drawImage(i, 0, ih * split, iw, ih * (1 - split), -fw * s / 2, (-fh * (1 - split) + up) * s, fw * s, fh * (1 - split) * s);
    ctx.drawImage(i, 0, 0, iw, ih * split + 1, -fw * s / 2, (-fh - up) * s, fw * s, (fh * split + 1) * s);
  } else if (h.state === 'mantle') {
    // Pull-up: the climbing pose tips over the edge, then she rises from a crouch.
    const k = h.mantleK || 0, side = h.mantle ? h.mantle.side : h.face;
    ctx.translate(sx(h.x), sy(h.y + S.P.halfH));
    if (key === 'hero-climb') ctx.rotate(side * Math.min(1, k / 0.6) * 0.75);
    if (flip) ctx.scale(-1, 1);
    const rise = key === 'hero-land' ? 0.85 + 0.15 * Math.min(1, (k - 0.6) / 0.4) : 1;
    ctx.scale(1, rise);
    ctx.drawImage(i, -fw * s / 2, -fh * s, fw * s, fh * s);
  } else {
    let base = h.y + S.P.halfH;
    if (key === 'hero-swim') base = 9 + Math.sin(now * 2.4) * 1.5;  // head and shoulders above the surface, bobbing
    const mid = key === 'hero-tuck' || key === 'hero-fly' || key === 'hero-jump';
    if (mid) base = h.y + fh / 2;
    ctx.translate(sx(h.x), sy(base));
    let target = 0;
    if (key === 'hero-fly') target = Math.atan2(h.vy, Math.abs(h.vx)) * 0.45 * (flip ? -1 : 1);
    if (key === 'hero-tuck') target = (g.t * 9) % (Math.PI * 2) * 0 + Math.max(-0.5, Math.min(0.5, h.vx * 0.0006));
    feel.ang = feel.frame === key ? lerpAngle(feel.ang, target, Math.min(1, dt * 12)) : target;
    if (mid) { ctx.translate(0, -fh * s / 2); ctx.rotate(feel.ang); ctx.translate(0, fh * s / 2); }
    if (flip) ctx.scale(-1, 1);
    ctx.scale(sqX, sqY);
    ctx.drawImage(i, -fw * s / 2, -fh * s, fw * s, fh * s);
  }
  feel.frame = key;
  ctx.restore();
  drawSpotted(h);
}
function drawSpotted(h) {
  // The light's hold on her.
  if (h.spotted > 0.02) {
    ctx.strokeStyle = `rgba(255,90,70,${0.5 + h.spotted * 0.5})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(sx(h.x), sy(h.y - 34), 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * h.spotted); ctx.stroke();
  }
}

// ---------- rope: a chain of points that sags, swings and whips ----------
const ROPE_N = 16;
const rope = { pts: null, loose: 0, end: null };
function ropePoint(x, y) { return { x, y, px: x, py: y }; }
function stepRope(dt) {
  const h = g.hero;
  const hand = { x: h.x, y: h.y - S.P.handUp };
  let end = null, len = 0, hookFlying = false;
  if (h.rope) { end = { x: h.rope.x, y: h.rope.y }; len = h.rope.len; }
  else if (h.hook) {
    const f = Math.min(1, h.hook.t / h.hook.dur);
    end = { x: hand.x + (h.hook.x - hand.x) * f, y: hand.y + (h.hook.y - hand.y) * f };
    len = Math.hypot(end.x - hand.x, end.y - hand.y) * 1.04; hookFlying = true;
  }
  if (end) {
    if (!rope.pts || rope.loose > 0) {
      rope.pts = Array.from({ length: ROPE_N }, (_, k) => ropePoint(hand.x + (end.x - hand.x) * k / (ROPE_N - 1), hand.y + (end.y - hand.y) * k / (ROPE_N - 1)));
    }
    rope.loose = 0; rope.end = end;
  } else if (rope.pts && rope.loose === 0) rope.loose = 0.35;   // let go: the rope falls away and fades
  if (!rope.pts) return;
  if (rope.loose > 0) { rope.loose -= dt; if (rope.loose <= 0) { rope.pts = null; return; } }
  const pts = rope.pts;
  const seg = (end ? Math.max(len, 1) : 220) / (ROPE_N - 1);
  const grav = 1100 * dt * dt;
  for (const p of pts) {
    const vx = (p.x - p.px) * 0.985, vy = (p.y - p.py) * 0.985;
    p.px = p.x; p.py = p.y;
    p.x += vx; p.y += vy + grav;
  }
  for (let it = 0; it < 10; it += 1) {
    if (end) { Object.assign(pts[0], { x: hand.x, y: hand.y }); Object.assign(pts[ROPE_N - 1], { x: end.x, y: end.y }); }
    else Object.assign(pts[ROPE_N - 1], { x: rope.end.x, y: rope.end.y });  // still hooked at the far end as it falls
    for (let k = 0; k < ROPE_N - 1; k += 1) {
      const a = pts[k], b = pts[k + 1];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6;
      if (d <= seg && !hookFlying) continue;   // a rope only pulls, never pushes
      const diff = (d - seg) / d / 2;
      const pinA = k === 0 && end, pinB = k + 1 === ROPE_N - 1;
      if (!pinA) { a.x += dx * diff * (pinB ? 2 : 1); a.y += dy * diff * (pinB ? 2 : 1); }
      if (!pinB) { b.x -= dx * diff * (pinA ? 2 : 1); b.y -= dy * diff * (pinA ? 2 : 1); }
    }
  }
}
function drawRope(now) {
  const pts = rope.pts;
  if (!pts) return;
  const a = rope.loose > 0 ? Math.max(0, rope.loose / 0.35) : 1;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const path = () => {
    ctx.beginPath(); ctx.moveTo(sx(pts[0].x), sy(pts[0].y));
    for (let k = 1; k < ROPE_N - 1; k += 1) {
      const mx = (pts[k].x + pts[k + 1].x) / 2, my = (pts[k].y + pts[k + 1].y) / 2;
      ctx.quadraticCurveTo(sx(pts[k].x), sy(pts[k].y), sx(mx), sy(my));
    }
    ctx.lineTo(sx(pts[ROPE_N - 1].x), sy(pts[ROPE_N - 1].y));
  };
  // Warm hemp: a dark edge so it reads against sky, a body, and a faint
  // light along the top so it reads against dark walls.
  ctx.strokeStyle = 'rgba(38,28,18,.62)'; ctx.lineWidth = Math.max(2.4, 3.8 * s); path(); ctx.stroke();
  ctx.strokeStyle = '#c4a576'; ctx.lineWidth = Math.max(1.4, 2.2 * s); path(); ctx.stroke();
  ctx.save(); ctx.translate(0, -0.5 * s); ctx.strokeStyle = 'rgba(250,236,206,.35)'; ctx.lineWidth = Math.max(0.6, 0.7 * s); path(); ctx.stroke(); ctx.restore();
  // The hook, along the last stretch of rope.
  const hk = images.hook, e = pts[ROPE_N - 1], p = pts[ROPE_N - 3];
  // Attached: a small mark where the hook has bitten in.
  if (g.hero.rope && rope.loose <= 0) {
    ctx.fillStyle = 'rgba(30,24,18,.45)'; ctx.beginPath(); ctx.arc(sx(e.x), sy(e.y), 3.2 * s, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,236,200,.75)'; ctx.beginPath(); ctx.arc(sx(e.x) - 0.6 * s, sy(e.y) - 0.6 * s, 1.1 * s, 0, 7); ctx.fill();
  }
  if (ready(hk)) {
    const ang = Math.atan2(e.y - p.y, e.x - p.x);
    const hw = 22, hh = hw * hk.naturalHeight / hk.naturalWidth;
    ctx.translate(sx(e.x), sy(e.y)); ctx.rotate(ang);
    ctx.drawImage(hk, -hw * s * 0.85, -hh * s / 2, hw * s, hh * s);
  }
  ctx.restore();
}

// ---------- weather and birds ----------
const birds = { t: 4, flock: [] };
function stepBirds(dt) {
  birds.t -= dt;
  if (birds.t <= 0 && !birds.flock.length) {
    // A few crows cross the sky now and then, right to left.
    const x0 = cam.x + (W / 2) / s + 60, y0 = -430 - Math.random() * 120;
    const n = 4 + Math.floor(Math.random() * 4);
    for (let k = 0; k < n; k += 1) birds.flock.push({ x: x0 + k * 26 + Math.random() * 20, y: y0 + Math.sin(k * 1.7) * 16, ph: Math.random() * 6, v: 95 + Math.random() * 25 });
    birds.t = 22 + Math.random() * 18;
  }
  for (const b of birds.flock) { b.x -= b.v * dt; b.ph += dt * 9; b.y += Math.sin(b.ph * 0.3) * 6 * dt; }
  if (birds.flock.length && birds.flock.every((b) => b.x < cam.x - (W / 2) / s - 80)) birds.flock.length = 0;
}
function drawBirds() {
  ctx.strokeStyle = 'rgba(40,44,52,.8)'; ctx.lineWidth = Math.max(1.2, 1.6 * s); ctx.lineCap = 'round';
  for (const b of birds.flock) {
    const w = 7 * s, flap = Math.sin(b.ph) * 4 * s;
    const x = sx(b.x), y = sy(b.y);
    ctx.beginPath(); ctx.moveTo(x - w, y - flap); ctx.quadraticCurveTo(x - w * 0.4, y - 2 * s, x, y); ctx.quadraticCurveTo(x + w * 0.4, y - 2 * s, x + w, y - flap); ctx.stroke();
  }
}

// ---------- particles ----------
const parts = [];
function puff(type, x, y, n, opts = {}) {
  for (let k = 0; k < n; k += 1) {
    const a = (opts.angle ?? -Math.PI / 2) + (Math.random() - 0.5) * (opts.spread ?? 2.4);
    const sp = (opts.speed ?? 160) * (0.5 + Math.random() * 0.7);
    parts.push({ type, x, y, vx: Math.cos(a) * sp + (opts.vx || 0), vy: Math.sin(a) * sp, life: 0, max: (opts.life ?? 0.6) * (0.7 + Math.random() * 0.5), size: (opts.size ?? 3) * (0.6 + Math.random() * 0.8) });
  }
}
function ring(x, big = 1) { Fx.play(fx, 'ripple-ring', x, 0, { w: 46 * big, fps: 10, onWater: true, alpha: 0.85, max: 40 }); }
function stepParts(dt) {
  for (const p of parts) {
    p.life += dt;
    p.vy += (p.type === 'dust' ? -20 : 900) * dt;
    p.vx *= p.type === 'dust' ? 0.95 : 0.99;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.type === 'drop' && p.y > waterY(p.x) && p.vy > 0) { p.life = p.max; Wt.splash(water, p.x, 0.4, 5); if (Math.random() < 0.3) ring(p.x, 0.3); }
  }
  for (let k = parts.length - 1; k >= 0; k -= 1) if (parts[k].life >= parts[k].max) parts.splice(k, 1);
}
function drawParts() {
  for (const p of parts) {
    const t = p.life / p.max, a = 1 - t;
    if (p.type === 'drop') {
      const dr = fxArt.drip;
      if (dr) {
        // A painted drop, stretched along its fall.
        ctx.save(); ctx.globalAlpha = 0.9 * a; ctx.translate(sx(p.x), sy(p.y)); ctx.rotate(Math.atan2(-p.vx, p.vy));
        const hh = Math.max(3, p.size * 3 * s);
        ctx.drawImage(dr, 16, 0, 16, 32, -hh / 4, -hh / 2, hh / 2, hh); ctx.restore();
      }
    } else if (p.type === 'dust') {
      ctx.fillStyle = `rgba(190,180,165,${0.45 * a})`;
      ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), (p.size + t * 8) * s, 0, 7); ctx.fill();
    } else if (p.type === 'chip') {
      ctx.fillStyle = `rgba(110,85,60,${a})`;
      ctx.fillRect(sx(p.x), sy(p.y), Math.max(1.5, p.size * s), Math.max(1.5, p.size * s));
    }
  }
}
let wakeT = 0, wake = null;
function ambient(dt) {
  const h = g.hero;
  stepBirds(dt);
  // Water and weather.
  Rn.stepWeather(weather, dt);
  Snd.setRain(Rn.intensity(weather));
  Wt.step(water, dt);
  Rn.spawnHits(weather, dt, viewNow(), roofs(), (x) => {
    Wt.splash(water, x, 0.18, 4);
    if (Math.random() < 0.35) Fx.play(fx, 'splash-small', x, 0, { w: 9 + Math.random() * 5, fps: 18, onWater: true, alpha: 0.8, max: 30 });
    else Fx.play(fx, 'ripple-ring', x, 0, { w: 12 + Math.random() * 8, fps: 12, onWater: true, alpha: 0.55, max: 60 });
  }, (x, y) => Fx.play(fx, 'roof-splash', x, y, { w: 11 + Math.random() * 5, fps: 20, alpha: 0.8, max: 25 }));
  Fx.step(fx, dt);
  // Swimming: a bow wave ahead and a wake behind, a stroke splash now and then.
  if (h.state === 'swim') {
    const v = Math.abs(h.vx);
    if (v > 30) {
      Wt.splash(water, h.x + Math.sign(h.vx) * 12, -0.9 * dt * 60 * v / 150, 7);
      Wt.splash(water, h.x - Math.sign(h.vx) * 10, 0.5 * dt * 60 * v / 150, 9);
      wakeT -= dt;
      if (wakeT <= 0) { Fx.play(fx, 'splash-small', h.x + Math.sign(h.vx) * 10, 0, { w: 16, fps: 16, onWater: true, alpha: 0.85 }); Snd.stroke(); wakeT = 0.42; }
    } else Wt.splash(water, h.x, Math.sin(water.t * 3) * 0.08, 10);   // treading water
  }
  // The painted wake trails behind her while she swims.
  const moving = h.state === 'swim' && Math.abs(h.vx) > 30;
  if (moving && !wake) wake = Fx.play(fx, 'wake', h.x, 0, { w: 70, fps: 10, onWater: true, loop: true, alpha: 0 });
  if (wake) {
    wake.x = h.x + Math.sign(h.vx || 1) * 4; wake.flip = h.vx < 0;
    wake.alpha += ((moving ? 0.85 : 0) - wake.alpha) * Math.min(1, dt * 5);
    if (!moving && wake.alpha < 0.03) { fx.list.splice(fx.list.indexOf(wake), 1); wake = null; }
  }
  // Shake decays.
  feel.shake = Math.max(0, feel.shake - dt * 4);
  const k = feel.shake * feel.shake * 7;
  feelShake.x = (Math.random() - 0.5) * k; feelShake.y = (Math.random() - 0.5) * k;
}

function drawTarget(now) {
  // Where the thumb pointed: a dashed ring while the hook is flying, gone
  // the moment it bites (the attachment mark takes over).
  while (shots.length && now - shots[0].t > 0.45) shots.shift();
  if (g.hero.rope) { shots.length = 0; return; }
  ctx.save(); ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5;
  for (const sh of shots) {
    const a = 1 - (now - sh.t) / 0.45;
    ctx.strokeStyle = `rgba(255,232,190,${0.7 * a})`;
    ctx.beginPath(); ctx.arc(sx(sh.x), sy(sh.y), (5 + (1 - a) * 7) * Math.max(1, s), 0, 7); ctx.stroke();
  }
  ctx.restore();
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
    // The beam: soft warm-white light from the lens, feathered at the edges
    // (nested cones, brightest in the middle) and fading with distance,
    // with a pool of light where it lands. Red-tinged when it has her.
    const bob = Math.sin(now * 3 + d.x0) * 3;
    const lx = d.x, ly = d.y + 20 + bob;
    const ox = sx(lx), oy = sy(ly);
    const a = S.beamAngle(d), L = S.DRONE.coneLen * s, hw = S.DRONE.coneHalf;
    const tint = d.lock > 0 ? '255,176,150' : '255,244,222';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(ox, oy, 3, ox, oy, L);
    gr.addColorStop(0, `rgba(${tint},.085)`); gr.addColorStop(0.5, `rgba(${tint},.045)`); gr.addColorStop(1, `rgba(${tint},0)`);
    ctx.fillStyle = gr;
    for (let k = 1; k > 0.05; k -= 0.1) {
      const w = hw * k;
      ctx.beginPath(); ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.sin(a - w) * L, oy + Math.cos(a - w) * L);
      ctx.lineTo(ox + Math.sin(a + w) * L, oy + Math.cos(a + w) * L);
      ctx.closePath(); ctx.fill();
    }
    // Where the centre of the beam lands: a roof, a wall, or the water.
    const dx = Math.sin(a), dy = Math.cos(a), Lw = S.DRONE.coneLen;
    let hit = S.raycast(g, lx, ly, dx, dy, Lw);
    if (!hit && dy > 0 && -ly / dy < Lw) hit = { t: -ly / dy, x: lx + dx * (-ly / dy), y: 0 };
    if (hit) {
      const r = Math.max(10, hit.t * Math.tan(hw)) * s, fade = 1 - hit.t / Lw;
      const px = sx(hit.x), py = sy(hit.y);
      const pg = ctx.createRadialGradient(px, py, 0, px, py, r);
      pg.addColorStop(0, `rgba(${tint},${(0.3 * fade).toFixed(3)})`); pg.addColorStop(1, `rgba(${tint},0)`);
      ctx.fillStyle = pg;
      ctx.save(); ctx.translate(px, py); ctx.scale(1, 0.35); ctx.translate(-px, -py);
      ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill(); ctx.restore();
    }
    ctx.restore();
    ctx.save(); ctx.translate(sx(d.x), sy(d.y + bob));
    if (d.dir < 0) ctx.scale(-1, 1);
    if (ready(images.drone)) ctx.drawImage(images.drone, -dw * s / 2, -dh * s / 2, dw * s, dh * s);
    // Rotor blur.
    ctx.fillStyle = `rgba(220,226,232,${0.28 + Math.random() * 0.12})`;
    for (const rx of [-0.36, 0.36]) { ctx.beginPath(); ctx.ellipse(rx * dw * s, -dh * s * 0.52, dw * 0.2 * s, 2.2 * s, 0, 0, 7); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = d.lock > 0 ? 'rgba(255,200,180,.95)' : 'rgba(240,248,255,.95)';
    ctx.beginPath(); ctx.arc(ox, oy, 3 * s + 1, 0, 7); ctx.fill();
  }
}

function drawDebris(now) {
  // Floating stepping stones, bobbing (drawn live, not baked).
  for (const p of g.c.platforms) {
    if (p.kind !== 'crates' && p.kind !== 'barrel') continue;
    const cx = p.x + p.w / 2, bob = waterY(cx) * 0.9;
    const i = images[p.kind];
    if (!ready(i)) continue;
    const h = p.w * i.naturalHeight / i.naturalWidth;
    // Ride the surface, tipping with its slope.
    const base = p.top + h * (p.kind === 'barrel' ? 0.82 : 0.72) + bob;
    ctx.save(); ctx.translate(sx(cx), sy(base - h / 2)); ctx.rotate(Math.max(-0.25, Math.min(0.25, Wt.slope(water, cx) * 0.8)));
    ctx.drawImage(i, -p.w * s / 2, -h * s / 2, p.w * s, h * s); ctx.restore();
  }
}
function drawWorld(now, dt) {
  blit(baked.world, WORLD.x0, WORLD.y0);
  drawDebris(now);
  drawKid(now);
  drawRope(now);
  drawHero(now, dt);
}

function viewNow(now = performance.now() / 1000) { return { ctx, sx, sy, s, W, H, cam, now, dpr: DPR }; }
let roofCache = null;
function roofs() {
  if (!roofCache) roofCache = g.c.platforms.map((p) => ({ x0: p.x, x1: p.x + p.w, y: p.top }));
  return roofCache;
}
function drawWaterFront(now) {
  Wt.drawFront(water, viewNow(now), waterArt, { wind: weather.wind, sun: 1 - 0.4 * Rn.intensity(weather), skip });
}

function drawReflection(now) {
  // The course mirrored into the water, baked; each tile row is nudged
  // sideways so it shimmers. Clipped to the water.
  const y0 = sy(0);
  if (y0 >= H) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, y0, W, Math.min(H - y0, 80 * s)); ctx.clip();
  // Cut into thin bands, each nudged sideways: the deeper, the more it
  // breaks up. Bands near the surface also shift with the waves.
  const band = 7 * DPR, k = 1 / (s * DPR);
  sliced(baked.refl, WORLD.x0, 0, band, (ty) => {
    const d = ty * k;   // world px below the surface
    const a = (0.5 + d * 0.035) * s * DPR;
    return Math.sin(d * 0.32 - now * 2.1) * a + Math.sin(d * 0.09 + now * 0.8) * a * 0.9;
  }, (ty) => Math.max(0, 1 - (ty * k) / 80) ** 1.3);   // fades out with depth, no edge
  ctx.globalAlpha = 1;
  ctx.restore();
}

const timing = {};   // debug: milliseconds spent per part of the frame, smoothed
function timed(name, f) {
  if (!debug) return f();
  const t0 = performance.now(); f();
  timing[name] = (timing[name] || 0) * 0.95 + (performance.now() - t0) * 0.05;
}
function draw(now, dt = 1 / 60) {
  if (!baked) { if (!allLoaded()) { mainCtx.fillStyle = '#2c3c48'; mainCtx.fillRect(0, 0, canvas.width, canvas.height); return; } bake(); }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const off = skip;
  if (!off.back) timed('back', () => drawBackdrop(now));
  drawBirds();
  if (!off.world) timed('world', () => drawWorld(now, dt));
  if (!off.water) timed('water', () => drawWaterFront(now));
  // Reflections lie on the water's surface, so they go over it.
  if (!off.refl) timed('refl', () => drawReflection(now));
  timed('fx', () => { Fx.draw(fx, viewNow(now), fxArt, waterY); drawParts(); });
  if (!off.drones) timed('drones', () => drawDrones(now));
  if (!off.rain) timed('rain', () => {
    weather.rain = S.P.rain;
    const rw = Math.ceil(W / 3), rh = Math.ceil(H / 3), surface = Math.max(0, Math.min(H, sy(0)));
    for (const [c, x, layers] of [[rainBack, rainBackCtx, ['far']], [rainCanvas, rainCtx, ['mid', 'near', 'sheet']]]) {
      if (c.width !== rw || c.height !== rh) { c.width = rw; c.height = rh; }
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, rw, rh);
      x.setTransform(1 / 3, 0, 0, 1 / 3, 0, 0);
      x.save(); x.beginPath(); x.rect(0, 0, W, surface); x.clip();   // rain ends at the water
      Rn.drawRain(x, viewNow(now), weather, rainArt, layers);
      x.restore();
    }
  });
  drawTarget(now);
  if (debug) {
    ctx.fillStyle = '#fff'; ctx.font = '12px monospace';
    ctx.fillText(`${fps.toFixed(0)} fps · ${g.hero.state} · x ${g.hero.x | 0}`, 8, H - 10);
  }
}

// ---------- input: buttons ----------
// Left thumb: a d-pad. Slide the thumb around it: left and right walk,
// swim, pump the swing, and on a wall or pole jump that way; up and down
// grab and climb, and climb or let out the rope. Diagonals count. Right
// thumb: jump, and the hook (hold to swing, let go to fly).
let padX = 0, padY = 0, keyX = 0, keyY = 0;
const pushPad = () => S.setPad(g, padX || keyX, padY || keyY);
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
  // Where is the thumb from the pad's centre, in the game's own frame
  // (the box may be turned)?
  const r = $('pad').getBoundingClientRect();
  const c = toGame({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }), p = toGame(e);
  const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
  let x = 0, y = 0;
  if (d > 14) {
    // 8 directions: each axis counts once the thumb is past 22.5° off it.
    if (Math.abs(dx) / d > 0.38) x = Math.sign(dx);
    if (Math.abs(dy) / d > 0.38) y = Math.sign(dy);
  }
  if (x !== padX || y !== padY) { padX = x; padY = y; pushPad(); }
  for (const [id, on] of [['padL', x < 0], ['padR', x > 0], ['padU', y < 0], ['padD', y > 0]]) $(id).classList.toggle('on', on);
}
holdButton($('pad'), padFrom, () => { padX = 0; padY = 0; pushPad(); for (const id of ['padL', 'padR', 'padU', 'padD']) $(id).classList.remove('on'); }, padFrom);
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

const keys = { left: false, right: false, up: false, down: false };
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a') keys.left = true;
  else if (k === 'ArrowRight' || k === 'd') keys.right = true;
  else if (k === 'ArrowUp' || k === 'w') keys.up = true;
  else if (k === 'ArrowDown' || k === 's') keys.down = true;
  else if (k === 'z' || k === 'Shift') S.hookDown(g);
  else if (k === ' ' || k === 'x') S.jump(g);
  else return;
  e.preventDefault(); keyX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); keyY = (keys.down ? 1 : 0) - (keys.up ? 1 : 0); pushPad(); hideHint();
});
window.addEventListener('keyup', (e) => {
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a') keys.left = false;
  else if (k === 'ArrowRight' || k === 'd') keys.right = false;
  else if (k === 'ArrowUp' || k === 'w') keys.up = false;
  else if (k === 'ArrowDown' || k === 's') keys.down = false;
  else if (k === 'z' || k === 'Shift') S.hookUp(g);
  keyX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); keyY = (keys.down ? 1 : 0) - (keys.up ? 1 : 0); pushPad();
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
function restart() { rope.pts = null; parts.length = 0; g = S.createGame(); water = Wt.createWater(WORLD_X[0], WORLD_X[1], g.c.platforms); roofCache = null; if (mask && !rec) S.setMask(g, mask); padX = 0; padY = 0; keyX = 0; keyY = 0; $('card').style.display = 'none'; moveCamera(0, true); }

// ---------- tuning panel ----------
// Sliders for the feel numbers in S.P. Changes apply at once, are saved on
// this phone, and "Copy numbers" gives Law a block to paste back to Claude.
const TUNE_KEY = 'higherground.swing.tune4';  // tune3 held the old, too-flingy release numbers  // tune1 belonged to the dropped Rico-style grapple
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
  ['rain', 'Rain', 0, 1, 0.05, 'How hard it rains (levels can set this)'],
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
  const h = g.hero;
  for (const ev of g.events) {
    if (ev === 'attach') { buzz(8); if (h.rope) puff('chip', h.rope.x, h.rope.y, 6, { speed: 120, spread: 6.2, life: 0.4, size: 2 }); }
    if (ev === 'springoff' || ev === 'walljump' || ev === 'hop' || ev === 'leap') { buzz(6); feel.stretch = 1; }
    if (ev === 'walljump') puff('dust', h.x + (h.vx < 0 ? 8 : -8), h.y, 5, { speed: 40, life: 0.5, size: 3 });
    if (ev === 'leap') { Fx.play(fx, 'splash-small', h.x, 0, { w: 40, fps: 16, onWater: true }); ring(h.x, 1); puff('drop', h.x, waterY(h.x) - 4, 6, { speed: 220, spread: 1.4, life: 0.6, size: 1.6 }); Wt.splash(water, h.x, -4, 14); Snd.splash(0.4); }
    if (ev === 'splash') {
      const hard = Math.min(1, Math.abs(h.vyBefore || h.vy || 400) / 900);
      Fx.play(fx, 'splash-big', h.x, 0, { w: 95 + 55 * hard, fps: 17, onWater: true });
      Fx.play(fx, 'bubbles', h.x - 4, 16, { w: 18, fps: 9, onWater: true, vy: -18, alpha: 0.7 });
      Fx.play(fx, 'bubbles', h.x + 6, 24, { w: 14, fps: 8, onWater: true, vy: -22, alpha: 0.6 });
      puff('drop', h.x, waterY(h.x) - 4, 6 + Math.round(hard * 8), { speed: 200 + hard * 180, spread: 1.4, life: 0.8, size: 1.8 });
      ring(h.x, 1.4); buzz(15);
      Wt.splash(water, h.x, 5 + hard * 9, 16);
      Snd.splash(0.5 + hard * 0.5);
    }
    if (ev === 'grab') { buzz(6); puff('dust', h.x + h.face * 9, h.y - 10, 4, { speed: 30, life: 0.5, size: 2.5 }); }
    if (ev === 'pullup' || ev === 'climbup') puff('dust', h.x, h.y + S.P.halfH, 4, { speed: 40, life: 0.5, size: 3 });
    if (ev === 'land') {
      const hard = Math.min(1, Math.max(0, ((h.impact || 0) - 250) / 650));
      buzz(12); feel.squash = 0.4 + 0.6 * hard;
      puff('dust', h.x, h.y + S.P.halfH, 3 + Math.round(hard * 8), { speed: 70 + hard * 90, spread: 2.8, life: 0.6, size: 3 });
      if (hard > 0.55) feel.shake = hard;
    }
    if (ev === 'yank') { buzz([20, 30, 20]); const d = g.drones.find((q) => q.down > 0); if (d) { Fx.play(fx, 'splash-huge', d.x, 0, { w: 160, fps: 16, onWater: true }); ring(d.x, 2); Wt.splash(water, d.x, 10, 20); Snd.splash(0.9); } }
    if (ev === 'caught') { buzz(80); $('flash').style.opacity = '1'; setTimeout(() => { $('flash').style.opacity = '0'; }, 500); }
    if (ev === 'rescued') setTimeout(() => { $('card').style.display = 'flex'; }, 700);
  }
  g.events.length = 0;
}

// ---------- loop ----------
let last = performance.now(), acc = 0, fps = 60;
const skip = {};  // debug: switch off parts of the frame to measure them
const STEP = 1 / 120;
// ?rec: filming mode (scripts/record.mjs). No clock of its own: the recorder
// loads a bot's input log and calls __rec.frame() once per video frame,
// which runs the physics a fixed number of steps, doing each logged input
// at the step it was made. Hooks use the same collision as the bot (no
// painted mask), so the run plays out exactly as the bot played it.
const rec = new URLSearchParams(location.search).has('rec');
const recState = { plan: [], k: 0, n: 0 };
function physics() {
  if (!rec) { while (acc >= STEP) { S.step(g, STEP); acc -= STEP; } return; }
  const { plan } = recState;
  while (acc >= STEP - 1e-9) {
    while (recState.k < plan.length && plan[recState.k].i <= recState.n) { const p = plan[recState.k++]; S[p.a](g, ...p.args); }
    S.step(g, STEP); recState.n += 1; acc -= STEP;
  }
}
function frame(t) {
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  acc += dt;
  if (paused) acc = 0;
  physics();
  handleEvents();
  if (!paused) { stepRope(dt); stepParts(dt); ambient(dt); }
  moveCamera(dt);
  draw(t / 1000, dt);
  if (!rec) requestAnimationFrame(frame);
}
// Sound can only start from a touch or key press.
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => Snd.start(), { capture: true });
resize();
moveCamera(0, true);
if (!rec) requestAnimationFrame(frame);
else {
  let clock = 0;
  window.__rec = {
    load(plan, opts = {}) { restart(); g.mask = null; if (opts.noDrones) g.drones = []; recState.plan = plan; recState.k = 0; recState.n = 0; acc = 0; last = clock; moveCamera(0, true); },
    frame(fpsOut = 30) { clock += 1000 / fpsOut; frame(clock); return { t: g.t, rescued: !!g.rescued, x: g.hero.x, y: g.hero.y }; },
    ready() { return rigReady() && !!mask; },
  };
}

// The build label always shows (top left), so Law can tell which version he's playing.
// ▲ glows when she's at something she can grab, so walls and poles
// announce themselves without markers in the world.
setInterval(() => { $('padU').classList.toggle('hintOn', S.canGrab(g) && g.hero.state !== 'climb'); }, 150);
if (debug) window.__sw = { get g() { return g; }, S, cam, sx, sy, skip, get fps() { return fps; }, get water() { return water; }, weather, Wt, timing };
