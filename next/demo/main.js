// Demo level, blockout renderer: plain shapes coloured by what they do, the
// rising water, the hero rig, controls. The physics is the swing
// prototype's (../swing/swing.js) running the level in level.js.
//
// Colours are the rule the art will have to keep: grey hooks and climbs,
// dark blue-black is slick (the hook clinks off, no grip), brown is rotten
// (holds one swing, then snaps).
import { runEngine } from './engine.js';
import * as H3 from './hero3d.js';
import * as DR from './drone.js';
import * as D3 from './drone3d.js';
import * as KIT from './kit.js';
import { SHAPES } from './kitshape.js';
import * as S from '../swing/swing.js';
import * as R from '../swing/rigmotion.js';
import * as Snd from '../swing/sound.js';
import { demoLevel } from './level.js';
import { ROOMS, ROOM_ORDER } from './rooms.js';
import { setupTune } from '../swing/tune.js';

const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const gameEl = $('game');
const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const rec = params.has('rec');


// ---------- the hero rig ----------
const rigImages = {};
let rigLoaded = 0;
for (const n of R.PIECES) {
  const i = new Image();
  i.onload = () => {
    const k = 0.3, c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height);
    rigImages[n] = c; rigLoaded += 1;
  };
  i.src = `../swing/rig/${n}.png`;
}
const rigReady = () => rigLoaded === R.PIECES.length;
let anim = R.createAnimator();
// The 3D-rendered hero (test): ?hero=3d anywhere, or a room that asks for it.
const BUILD = 'd101';
DR.load(`../art/drone/drone.webp?v=${BUILD}`);   // (the flat drone: drawn until the 3D one's frames arrive)
D3.load('../art/drone3d', BUILD);
let h3 = H3.createState(), h3loading = false;
const sci = { st: H3.createState(), x: null, sp: 0 };
const SCI_H = 64;   // the scientist stands a little taller than her
const hero3dOn = () => params.get('hero') !== 'rig' && (params.get('hero') === '3d' || (g && g.c && g.c.hero3d));   // ?hero=rig: the old figure

// ---------- game ----------
// ?room=<name> plays a test room (rooms.js); otherwise the demo level.
let room = ROOMS[params.get('room')] ? params.get('room') : null;
const makeLevel = () => (room ? ROOMS[room]() : demoLevel());
// A level can soften the swing (c.tune: the first hook is short and slow);
// every other level gets the normal settings (with Law's saved ⚙ values).
let baseP = null;
let g = S.createGame(makeLevel());

// ---------- layout and camera ----------
let W = 0, H = 0, DPR = 1, s = 1, sBase = 1;
const cam = { x: 0, y: -200 };
let camLead = 0, snapY = null;
let turned = false;
function layout() {
  const vw = window.innerWidth, vh = window.innerHeight;
  turned = vh > vw;
  const w = turned ? vh : vw, h = turned ? vw : vh;
  Object.assign(gameEl.style, { width: `${w}px`, height: `${h}px`, left: turned ? `${vw}px` : '0px', transform: turned ? 'rotate(90deg)' : 'none' });
}
function resize() {
  layout();
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = gameEl.clientWidth; H = gameEl.clientHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  // About 540 world px top to bottom: enough to see anchors 400+ above
  // the water while she's down at roof height.
  sBase = Math.min(W / 860, H / 540);
  if (!s || s === 1) s = sBase;
}
window.addEventListener('resize', resize);
const sx = (x) => (x - cam.x) * s + W / 2;
const sy = (y) => (y - cam.y) * s + H / 2;
const zoneAt = (h) => (g.c.zones || []).find((z) => h.x >= z.x0 - (z.lead || 0) && h.x <= z.x1 && h.y >= z.y0 && h.y <= z.y1 && (z.onY == null || h.y <= z.onY));   // (onY: only once she's that high)   // (lead: starts pulling back that far before)
let zoneOutT = 0;   // after a zone's big view: ease back in slowly
// Out in the open the camera follows her, leading the way she's going, with
// the water low on screen. In a climb or a stairwell it pulls back to fit
// the space and only moves up or down when she's standing, climbing,
// perched or floating (platform snapping), never with every swing.
function moveCamera(dt, snap) {
  if (debug && window.__demoView) { const v = window.__demoView; cam.x = v.x; cam.y = v.y; s = v.s; return; }   // (debug: a fixed view, for map shots)
  const h = g.hero, z = zoneAt(h);
  const k = (r) => (snap ? 1 : Math.min(1, dt * r));
  const supported = ['ground', 'climb', 'perch', 'swim', 'mantle'].includes(h.state);
  const fr = g.friend, rd = g.c.ropeDown;
  if (fr && rd && fr.state === 'climbing' && rd.ladder) {
    // She's lowering the ladder: look down over the ledge at it and him coming up.
    zoneOutT = 2.5;
    const span = rd.bottom - rd.top + 320, want = Math.min(sBase, H / span);   // her at the ledge to him at the bottom, with room under the buttons
    s += (want - s) * k(1.6);
    cam.x += (rd.x - 20 - cam.x) * k(2.2);
    cam.y += ((rd.top - 140 + rd.bottom + 40) / 2 - cam.y) * k(2.2);
    return;
  }
  if (talk && talk.def.zoom && g.friend) {
    // A conversation: right in close on the two of them, both in frame.
    zoneOutT = 3;
    const f = g.friend, want = sBase * talk.def.zoom;
    s += (want - s) * k(1.4);
    cam.x += ((h.x + f.x) / 2 - cam.x) * k(2.4);
    cam.y += (Math.min(h.y, f.y - 30) - 40 - cam.y) * k(2.4);
    return;
  }
  if (z && z.zoom) {
    // A close-in zone: the camera follows as usual but pushes in, slowly (and eases back out slowly after).
    zoneOutT = 2.5;
    const want = sBase * z.zoom;
    s += (want - s) * k(0.35);
    const lead = h.face * 60;
    camLead += (lead - camLead) * k(1.2);
    cam.x += (h.x + camLead - cam.x) * k(3);
    const viewH = H / s;
    cam.y += (Math.min(h.y - 0.08 * viewH, g.waterY - 0.3 * viewH) - cam.y) * k(2.2);
    return;
  }
  if (z) {
    const zs = z.scale ? sBase * z.scale : Math.max(sBase * 0.55, Math.min(sBase, H / (z.y1 - z.y0)));
    s += (zs - s) * k(z.scale ? 0.5 : 1.2);   // (a view: drifts out slowly)
    const viewH = H / s;
    if (supported || snapY === null) snapY = h.y - viewH * 0.12;
    const lo = z.y0 + viewH / 2, hi = z.y1 - viewH / 2;
    const ty = lo > hi || z.scale ? (z.y0 + z.y1) / 2 : Math.max(lo, Math.min(hi, snapY));
    cam.x += ((z.x0 + z.x1) / 2 - cam.x) * k(2.5);
    cam.y += (ty - cam.y) * k(2.2);
    zoneOutT = 3.5;
    return;
  }
  snapY = null;
  if (zoneOutT > 0) zoneOutT -= dt;
  // Fast or gliding: pull back to see further ahead (up to a third more).
  const speed = Math.hypot(h.vx, h.vy), airborne = ['air', 'swing'].includes(h.state);
  const pull = airborne ? Math.max(h.parasol ? 0.8 : 0, Math.min(1, (speed - 250) / 550)) : 0;
  // A drone nearby: keep it in the picture (pull back a little if need be)
  // so you can see where its light comes from.
  const dr = g.drones.filter((d) => !(d.down > 0) && Math.abs(d.x - h.x) < 650 && d.y < h.y)
    .sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];
  let sWant = sBase * (1 - 0.25 * pull);
  if (dr) sWant = Math.min(sWant, Math.max(sBase * 0.7, (H - 150) / ((h.y + 40) - (dr.y - 40))));
  s += (sWant - s) * k(zoneOutT > 0 ? 0.45 : 1.6);   // slow after a big view
  const want = Math.max(-320, Math.min(320, h.vx * 0.6)) + h.face * 90;
  camLead += (want - camLead) * k(1.6);
  const tx = Math.max(-260 + (W / 2) / s, Math.min(g.c.length - (W / 2) / s + 160, h.x + camLead));
  cam.x += (tx - cam.x) * k(3.5);
  // Look up: she sits a bit below the middle, so what she'll hook next is
  // on screen; the water never rises above the bottom seventh.
  const viewH = H / s, lowest = g.waterY - 0.36 * viewH;
  let ty = Math.min(h.y - 0.12 * viewH, lowest);
  if (dr) {
    // The drone's body at least 70 px below the top (under the room bar), as long as her feet stay 70 px above the bottom.
    ty = Math.min(ty, dr.y - 40 - 70 / s + viewH / 2);
    ty = Math.max(ty, h.y + 40 + 70 / s - viewH / 2);
  }
  cam.y += (ty - cam.y) * k(2.5);
}

// ---------- drawing ----------
const COL = {
  sky0: '#55657a', sky1: '#8e9bab',
  block: '#a39d92', blockTop: '#cbc5b9', blockEdge: '#6b665e',
  nohook: '#1c2632', nohookTop: '#33404e', nohookSheen: 'rgba(150,180,210,.16)',
  rotten: '#7a5536', rottenTop: '#9a7350',
  float: '#8a8170', back: '#3e4650', water: 'rgba(52,78,96,.72)', waterTop: 'rgba(196,220,232,.75)',
};
function rect(x, y, w, h, fill) { ctx.fillStyle = fill; ctx.fillRect(sx(x), sy(y), w * s, h * s); }
// A painted backdrop behind a stretch of a level (Law's art): sky and skyline in one picture, far away,
// so it ignores the zoom. It scrolls slowly (par: screen px per world px the camera moves), repeats
// mirrored side to side (so the joins match), and fades out over fade px before until (world x).
const backdrops = {};
function backdropImg(src) {
  if (!(src in backdrops)) { backdrops[src] = null; const im = new Image(); im.onload = () => { backdrops[src] = im; }; im.src = `${src}?v=${BUILD}`; }
  return backdrops[src];
}
function backdropAlpha() {
  const bd = g.c.backdrop; if (!bd) return 0;
  return Math.max(0, Math.min(1, (bd.until - cam.x) / bd.fade));
}
function backdrop2Alpha() {   // a second painting that takes over (from: world x where it starts fading in)
  const bd = g.c.backdrop2; if (!bd || !backdropImg(bd.src)) return 0;
  return Math.max(0, Math.min(1, (cam.x - bd.from) / bd.fade));
}
function drawBackdrop(bd, a) {
  const im = backdropImg(bd.src); if (!im || a <= 0) return false;
  const hd = H * 1.04, wd = im.width * hd / im.height;
  const y0 = Math.max(-H * 0.12, Math.min(H * 0.04, -H * 0.04 - (cam.y - (bd.camY ?? -150)) * 0.06));
  const off = ((cam.x * bd.par) % (2 * wd) + 2 * wd) % (2 * wd);
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = bd.fog; ctx.fillRect(0, y0 + hd - 2, W, H);   // below the picture: the haze at street level
  for (let i = -1; -off + i * wd < W; i += 1) {
    const x = -off + i * wd;
    if (x + wd < 0) continue;
    if (((i % 2) + 2) % 2) { ctx.save(); ctx.translate(x + wd, y0); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0, wd, hd); ctx.restore(); }
    else ctx.drawImage(im, x, y0, wd, hd);
  }
  ctx.restore();
  return true;
}
function drawSky(now) {
  const gr = ctx.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, COL.sky0); gr.addColorStop(1, COL.sky1);
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  const ba = backdropAlpha(), bb = backdrop2Alpha();
  if (ba >= 1 && drawBackdrop(g.c.backdrop, 1)) return;
  if (bb >= 1 && drawBackdrop(g.c.backdrop2, 1)) return;
  // Far town: flat silhouettes at a slower scroll, for a sense of depth.
  ctx.fillStyle = 'rgba(88,104,126,.2)';
  const base = H / 2 + (0 - cam.y) * s * 0.3, k = s * 0.6;
  for (let i = -6; i < 60; i += 1) {
    const X = W / 2 + (i * 150 - cam.x * 0.4) * k, hgt = (50 + ((i * 7919) % 5) * 30) * k;
    if (X > W || X + 110 * k < 0) continue;
    ctx.fillRect(X, base - hgt, 110 * k, H);
  }
  if (ba > 0) drawBackdrop(g.c.backdrop, ba);
  if (bb > 0) drawBackdrop(g.c.backdrop2, bb);
}
function drawBacks() {
  // The campus clock tower, behind the lab hall.
  const ck = g.c.clock;
  if (ck && false) { rect(ck.x - 50, ck.top, 100, 420 + ck.top * -1 - 420, '#7d6152'); ctx.fillStyle = '#e8e0cc'; ctx.beginPath(); ctx.arc(sx(ck.x), sy(ck.top + 70), 26 * s, 0, 7); ctx.fill(); ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx(ck.x), sy(ck.top + 70)); ctx.lineTo(sx(ck.x), sy(ck.top + 52)); ctx.moveTo(sx(ck.x), sy(ck.top + 70)); ctx.lineTo(sx(ck.x + 12), sy(ck.top + 74)); ctx.stroke(); }
  // Trees: a trunk and a dark canopy (their branches are separate, hookable pieces).
  for (const t of (g.c.kit && drawTreesArt() ? [] : g.c.trees || [])) {
    rect(t.x - 9, t.top + 80, 18, -t.top - 80 - 90, '#4b3a2c');
    if (t.limb) { ctx.strokeStyle = '#5a4532'; ctx.lineWidth = Math.max(4, 9 * s); ctx.beginPath(); ctx.moveTo(sx(t.x), sy(t.top + 140)); ctx.quadraticCurveTo(sx((t.x + t.limb[0]) / 2), sy(t.limb[1] - 40), sx(t.limb[0]), sy(t.limb[1])); ctx.stroke(); }   // the limb out over the wall
    ctx.fillStyle = 'rgba(52,70,52,.72)';
    for (const [dx, dy, r] of [[0, 60, 90], [-70, 110, 70], [70, 110, 70], [0, 140, 80]]) { ctx.beginPath(); ctx.arc(sx(t.x + dx), sy(t.top + dy), r * s, 0, 7); ctx.fill(); }
  }
  // The stairwell's inside wall, so the rooms read as rooms.
  const ba = Math.max(backdropAlpha() && backdropImg(g.c.backdrop.src) ? backdropAlpha() : 0, backdrop2Alpha());   // (over a painted backdrop the blockout's street buildings fade right down)
  for (const b of g.c.backs || []) {
    if (b.art && g.c.kit && KIT.img(b.art)) { fitSprite(b.art, b.x, b.y, b.x + b.w, b.y + b.h, { stretch: true }); continue; }   // the tower, painted
    rect(b.x, b.y, b.w, b.h, b.street ? `rgba(58,68,80,${0.28 - 0.2 * ba})` : COL.back);   // street buildings: a haze behind
  }
}
function drawPennant(b, now) {
  // A red pennant on a pole: sling up here, then open the parasol.
  const x = (b.x0 + b.x1) / 2, y = b.y0;
  const X = sx(x), Y = sy(y), k = s;
  ctx.strokeStyle = '#3b2a22'; ctx.lineWidth = Math.max(1, 2 * k);
  ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Y - 34 * k); ctx.stroke();
  const f = Math.sin(now * 5 + x) * 4 * k;
  ctx.fillStyle = '#a8473a';
  ctx.beginPath(); ctx.moveTo(X, Y - 34 * k); ctx.quadraticCurveTo(X + 16 * k, Y - 30 * k + f * 0.5, X + 30 * k, Y - 26 * k + f); ctx.quadraticCurveTo(X + 16 * k, Y - 22 * k + f * 0.5, X, Y - 18 * k); ctx.closePath(); ctx.fill();
}
// ---- The level's painted kit (Law's art) over the blockout's boxes ----
const MATERIALS = new Set(['brick', 'plaster', 'concrete', 'glass']);
const STREET_Y = 14;   // the road under the water
// A piece fitted to a box: as wide as the box, its top on the box's top, its height by its own shape
// (at least down to the water, so nothing floats); stretch: fill the box exactly.
function fitSprite(n, x0, y0, x1, y1, o = {}) {
  const im = KIT.img(n); if (!im) return false;
  const w = x1 - x0;
  let h = o.stretch ? y1 - y0 : (w * im.height) / im.width;
  if (o.toWater) h = Math.max(h, g.waterY + 8 - y0);
  ctx.save();
  if (o.flip) { ctx.translate(sx(x0) + w * s, 0); ctx.scale(-1, 1); ctx.drawImage(im, 0, sy(y0), w * s, h * s); }
  else ctx.drawImage(im, sx(x0), sy(y0), w * s, h * s);
  ctx.restore();
  return true;
}
// Fill a world rect with a tile, pinned to the world so it doesn't slide; tw: world px one tile spans.
function fillTile(n, x, y, w, h, tw, ox = 0, oy = 0, rep = 'repeat') {
  const m = KIT.info(n), pat = m && KIT.pattern(ctx, n, rep); if (!pat) return false;
  const k = (tw / m.w) * s;
  pat.setTransform(new DOMMatrix([k, 0, 0, k, sx(ox), sy(oy)]));
  ctx.fillStyle = pat; ctx.fillRect(sx(x), sy(y), w * s, h * s);
  return true;
}
// A building's front, rendered once at the current zoom (walls, ground floor, roof edge) and reused
// every frame: filling big walls with tiles each frame cost the phone ~10 fps.
const facades = new Map();
let frameNo = 0;
function renderFacade(b, mat, q, x, w, top0, y, yb) {
  const r = KIT.info(`${mat}-roof`), names = [`${mat}-wall`, `${mat}-street`, `${mat}-roof`];
  if (!names.every((n) => KIT.img(n))) return null;
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(w * q)); cv.height = Math.max(1, Math.ceil((yb - top0) * q));
  const c = cv.getContext('2d');
  const fill = (n, X, Y, Wd, Hd, tw, rep) => {   // world rect, tile pinned at (X, Y)
    const m = KIT.info(n), pat = c.createPattern(KIT.img(n), rep), k = (tw / m.w) * q;
    pat.setTransform(new DOMMatrix([k, 0, 0, k, (X - x) * q, (Y - top0) * q]));
    c.fillStyle = pat; c.fillRect((X - x) * q, (Y - top0) * q, Wd * q, Hd * q);
  };
  const h = yb - y;
  fill(`${mat}-wall`, x, y, w, h, 100, 'repeat');
  const sq = b.x0 >= 21550 && b.x1 <= 22800 && KIT.img('square-arcade');   // the cold square: arcades over the water (she swims under them)
  if (sq) fill('square-arcade', x, g.waterY - 110, w, 120, 480, 'repeat-x');
  else if (b.y1 >= g.waterY - 10 && h > 150) fill(`${mat}-street`, x, STREET_Y - 100, w, Math.min(100, h), 400, 'repeat-x');
  const rh = (400 * r.h) / r.w; fill(`${mat}-roof`, x, y - rh * r.roofTop, w, rh, 400, 'repeat-x');
  c.fillStyle = 'rgba(10,16,20,.35)'; const e = Math.max(1, 1.5 * q); c.fillRect(0, (y - top0) * q, e, h * q); c.fillRect(cv.width - e, (y - top0) * q, e, h * q);   // its corners
  return { cv, q, yb };
}
function drawBuilding(b, mat) {
  const x = b.x0, w = b.x1 - b.x0, y = b.y0, yb = Math.min(b.y1, g.waterY + 60);
  const r = KIT.info(`${mat}-roof`); if (!r) return false;
  const top0 = y - ((400 * r.h) / r.w) * r.roofTop;
  const q = Math.min(4, Math.pow(2, Math.round(Math.log2(s * DPR) * 4) / 4));   // the zoom, in quarter-octave steps
  let f = facades.get(b);
  if (!f || f.q !== q || f.yb !== yb) { f = renderFacade(b, mat, q, x, w, top0, y, yb); if (!f) return false; facades.set(b, f); }
  f.used = frameNo;
  ctx.drawImage(f.cv, sx(x), sy(top0), w * s, (yb - top0) * s);
  return true;
}
function drawLadderArt(b) {
  const x0 = b.x0 - 5, x1 = b.x1 + 5, y0 = b.y0, y1 = Math.min(b.y1, g.waterY + 40);
  if (b.block && b.block.id === 'bhladder') return fitSprite('boathouse-ladder', b.x0 - 7, b.y0, b.x1 + 7, b.y1, { stretch: true });
  if (b.block && (b.block.raiseFrom || b.block.hideIf)) {
    // The fire truck's ladder: one long steel ladder, standing up the wall as far as it's raised.
    const im = KIT.img('firetruck-ladder'); if (!im) return false;
    const wd = 18, len = (im.width * wd) / im.height;
    ctx.save(); ctx.beginPath(); ctx.rect(sx(x0 - 10), sy(y0), (x1 - x0 + 20) * s, (y1 - y0) * s); ctx.clip();
    ctx.translate(sx((x0 + x1) / 2), sy(y0)); ctx.rotate(Math.PI / 2);
    ctx.drawImage(im, 0, -wd / 2 * s, len * s, wd * s); ctx.restore();
    return true;
  }
  return fillTile('ladder', x0, y0, x1 - x0, y1 - y0, x1 - x0, x0, y0, 'repeat-y');
}
// A piece placed by the level from its art (rooms.js artSteps): the picture at its rect; its other steps draw nothing.
function drawSpriteRect(q) {
  const im = KIT.img(q.n); if (!im) return false;
  ctx.save();
  if (q.flip) { ctx.translate(sx(q.x) + q.w * s, 0); ctx.scale(-1, 1); ctx.translate(-sx(q.x), 0); }
  if (q.ext != null && q.y + q.h < q.ext) drawTall(q.n, q.x, q.y, q.x + q.w, q.ext, q.cut ?? 0.9);
  else ctx.drawImage(im, sx(q.x), sy(q.y), q.w * s, q.h * s);
  ctx.restore();
  return true;
}
// The clock tower's flagpole: dark iron, tapering, two collars, a brass ball on top. Drawn, not a picture: it's thin
// enough that a painting would blur.
function drawFlagpole(b) {
  const cx = (b.x0 + b.x1) / 2, top = b.y0, bot = b.y1;
  const X = sx(cx), Y0 = sy(top + 6), Y1 = sy(bot), w0 = Math.max(1.2, 2.2 * s), w1 = Math.max(2, 4 * s);
  const gr = ctx.createLinearGradient(X - w1, 0, X + w1, 0);
  gr.addColorStop(0, '#1c2126'); gr.addColorStop(0.45, '#56606a'); gr.addColorStop(1, '#14181c');
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.moveTo(X - w0, Y0); ctx.lineTo(X + w0, Y0); ctx.lineTo(X + w1, Y1); ctx.lineTo(X - w1, Y1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2a3036';
  for (const f of [0.35, 0.7]) { const y = Y0 + (Y1 - Y0) * f, ww = w0 + (w1 - w0) * f + 1.2 * s; ctx.fillRect(X - ww, y, ww * 2, Math.max(1.5, 2.5 * s)); }
  const r = Math.max(2, 4 * s), bg = ctx.createRadialGradient(X - r * 0.4, sy(top + 4) - r * 0.4, 0, X, sy(top + 4), r);
  bg.addColorStop(0, '#d8b86a'); bg.addColorStop(1, '#6e5424');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(X, sy(top + 4), r, 0, Math.PI * 2); ctx.fill();
  return true;
}
function drawArt(b) {
  const k = b.kind, p = b.plat, bl = b.block;
  if (p && p.spritePart) return !!KIT.img('car-1');
  if (p && p.shuttle) return drawShuttle(b);
  if (p && p.sprite) return (sx(p.sprite.x + p.sprite.w) < -40 || sx(p.sprite.x) > W + 40) ? true : drawSpriteRect(p.sprite);
  if (sx(b.x1) < -40 || sx(b.x0) > W + 40) return false;
  if (p && p.art) return drawDeck(p.art, b.x0, b.y0, b.x1, STREET_Y);
  if (MATERIALS.has(k)) return drawBuilding(b, k);
  if (k === 'car') {
    const w = b.x1 - b.x0;
    const n = w >= 230 ? 'landing-busroof' : w >= 145 ? 'van-1' : ['car-1', 'car-2', 'car-3'][Math.floor(b.x0 / 10) % 3];
    return fitSprite(n, b.x0, b.y0, b.x1, b.y1, { toWater: true });
  }
  if (k === 'bus' && b.x1 - b.x0 >= 300) return fitSprite('bus', b.x0, b.y0, b.x1, b.y1, { toWater: true });
  if (k === 'firetruck') return fitSprite('firetruck', b.x0, b.y0, b.x1, b.y1, { toWater: true });
  if (k === 'shelter') return fitSprite('shelter', b.x0, b.y0, b.x1, b.y1, { toWater: true });
  if (k === 'truck') return fitSprite('boxtruck', b.x0, b.y0, b.x1, b.y1, { stretch: true });
  if (k === 'overpass') return fitSprite('overpass', b.x0, b.y0, b.x1, b.y1, { stretch: true });   // (redo coming: this slab leaves gaps in its block)
  if (k === 'rubble' && bl) return fitSprite('rubble', b.x0, b.y0, b.x1, b.y1, { stretch: true });
  if (k === 'awning' && b.x0 > 29000) return fitSprite('walkway', b.x0 - 4, b.y0, b.x1 + 4, -90, { stretch: true });   // the campus's covered walkway
  if (k === 'awning') return fitSprite('awning', b.x0, b.y0, b.x1, b.y1, { stretch: true });
  if (k === 'ladder') return drawLadderArt(b);
  if (k === 'pole' && b.x1 - b.x0 <= 12) { const c = (b.x0 + b.x1) / 2; return fitSprite('lamp', c - 16, b.y0 - 6, c + 16, STREET_Y, { stretch: true }); }
  // ---- the cold square, the campus, the lab, the boathouse (batch 2) ----
  if (k === 'campuswall') {   // the gatehouse: the locked gate between its brick pillars, the pillars' caps where she walks
    // At its own shape (not squashed): the pillar caps (7% down the picture) on the wall's top line, the
    // iron arch between them where she walks over the gate; its base stretched down into the water.
    const im = KIT.img('campus-gate'); if (!im) return false;
    const w = b.x1 - b.x0 + 8, h = (w * im.height) / im.width;
    return drawTall('campus-gate', b.x0 - 4, b.y0 - 0.072 * h + 2, b.x1 + 4, Math.min(b.y1, g.waterY + 30), 0.8);
  }
  if (k === 'branch' || k === 'canopy') return !!KIT.img('tree-1');   // (the trees' own branches show it: drawn with the trees)
  if (k === 'lawn') return drawLawn(b);
  if (k === 'plinth') {
    if (!KIT.img('plinth')) return false;
    const st = KIT.img('statue');
    if (st) { const hh = 150, ww = (hh * st.width) / st.height, cx = (b.x0 + b.x1) / 2; ctx.drawImage(st, sx(cx - ww / 2), sy(b.y0 - hh + 4), ww * s, hh * s); }
    return fitSprite('plinth', b.x0, b.y0, b.x1, b.y1, { stretch: true });
  }
  if (k === 'post') return fitSprite('plinth', b.x0, b.y0, b.x1, b.y1, { stretch: true });
  if (k === 'rubble' && !bl) {
    const n = { 34600: 'rubble-3', 34730: 'rubble-4', 34850: 'rubble-5', 35000: 'rubble-2', 35110: 'rubble-1' }[Math.round(b.x0)] || 'rubble-2';
    return fitSprite(n, b.x0 - 6, b.y0 - 4, b.x1 + 6, b.y1 + 4, { stretch: true });
  }
  if (k === 'hall') return drawDeck('lab-hall', b.x0, b.y0, b.x1, -90);
  if (k === 'clocktower') {   // at its own shape (squeezed into its box it looked squashed), rising out of the hall's roof: cut off there
    const im = KIT.img('clock-tower'), sh = SHAPES['clock-tower']; if (!im) return false;
    const w = b.x1 - b.x0, h = (w * im.height) / im.width, d = sh ? sh.deck : 0;
    ctx.save(); ctx.beginPath(); ctx.rect(sx(b.x0 - 20), 0, (w + 40) * s, sy(b.y1) + 1); ctx.clip();
    ctx.drawImage(im, sx(b.x0), sy(b.y0 - d * h), w * s, h * s); ctx.restore();
    return true;
  }
  if (k === 'flagpole') return drawFlagpole(b);
  if (k === 'boathouse') return fitSprite('boathouse', b.x0, b.y0, b.x1, g.waterY + 20, { stretch: true });
  if (k === 'shed') return drawTall(b.x0 < 36500 ? 'shed-2' : 'shed-1', b.x0 - 4, b.y0 - 4, b.x1 + 4, b.y1, 0.85);
  if (k === 'dock') { const m = KIT.info('dock'); if (!m) return false; const hh = (300 * m.h) / m.w; return fillTile('dock', b.x0, b.y0 - 4, b.x1 - b.x0, hh, 300, b.x0, b.y0 - 4, 'repeat-x'); }
  if (k === 'boat') return fitSprite('boat', b.x0 - 6, b.y0 - 18, b.x1 + 6, b.y1);
  return false;
}
// A piece that's taller than its picture: drawn at its own shape at the top, the slice below `cut`
// (0..1 down the picture: plain planks or trunk) stretched down to the bottom.
function drawTall(n, x0, y0, x1, y1, cut) {
  const im = KIT.img(n); if (!im) return false;
  const w = x1 - x0, h = (w * im.height) / im.width;
  if (y0 + h >= y1) { ctx.drawImage(im, sx(x0), sy(y0), w * s, (y1 - y0) * s); return true; }
  const cy = Math.floor(im.height * cut);
  ctx.drawImage(im, 0, 0, im.width, cy, sx(x0), sy(y0), w * s, h * cut * s);
  ctx.drawImage(im, 0, cy, im.width, im.height - cy, sx(x0), sy(y0 + h * cut) - 0.5, w * s, (y1 - y0 - h * cut) * s + 0.5);
  return true;
}
// The campus shuttle, crashed nose-up against the wall: one picture over its two boxes, tilted.
function drawShuttle(b) {
  const im = KIT.img('shuttle'); if (!im) return false;
  const ww = 320, hh = (ww * im.height) / im.width;
  ctx.save(); ctx.translate(sx(26782), sy(-114)); ctx.rotate(-0.366); ctx.scale(-1, 1);   // nose up to the right; its roof on the two boxes she stands on
  ctx.drawImage(im, (-ww / 2) * s, (-hh / 2) * s, ww * s, hh * s); ctx.restore();
  return true;
}
// A building-like piece whose main roof line (under its rooftop clutter: kitshape.js deck) sits on the box's
// top, stretched to the box's width and down to y1.
function drawDeck(n, x0, y0, x1, y1) {
  const im = KIT.img(n), sh = SHAPES[n]; if (!im) return false;
  const d = sh ? sh.deck : 0, hs = (y1 - y0) / (1 - d);
  ctx.drawImage(im, sx(x0), sy(y0 - d * hs), (x1 - x0) * s, hs * s);
  return true;
}
// Lawn: the grass edge along the top (its earth, down to the bottom of the screen, is drawn after the water: drawDryGround).
function drawLawn(b) {
  const m = KIT.info('lawn'); if (!m || !KIT.img('lawn')) return false;
  const hh = (400 * m.h) / m.w;
  return fillTile('lawn', b.x0, b.y0 - hh * 0.32, b.x1 - b.x0, hh, 400, b.x0, b.y0 - hh * 0.32, 'repeat-x');
}
// The campus trees: each kit picture at its own shape, standing on the grass (rooms.js tree(): its leaves are the hook box).
function drawTreesArt() {
  if (!KIT.img('tree-1')) return false;
  g._trees ||= g.boxes.filter((b) => b.block && b.block.tree).map((b) => b.block.tree);
  for (const t of g._trees) {
    const im = KIT.img(t.n); if (!im) continue;
    if (sx(t.x + t.w) < -20 || sx(t.x) > W + 20) continue;
    if (!t.flip) { ctx.drawImage(im, sx(t.x), sy(t.y), t.w * s, t.h * s); continue; }
    ctx.save(); ctx.translate(sx(t.x + t.w), sy(t.y)); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0, t.w * s, t.h * s); ctx.restore();
  }
  return true;
}
function drawBox(b) {
  if (b.broken) return;
  if (g.c.kit && drawArt(b)) return;
  if (b.kind === 'campuswall') {
    // The campus wall: brick, an iron fence on top, the locked gate, and the drain grate at the water.
    const x = b.x0, w = b.x1 - b.x0;
    rect(x, b.y0 + 40, w, b.y1 - b.y0 - 40, '#7a5f50');
    ctx.strokeStyle = '#2d3035'; ctx.lineWidth = Math.max(1.5, 2.5 * s);
    ctx.beginPath(); for (let bx = x + 5; bx < x + w; bx += 11) { ctx.moveTo(sx(bx), sy(b.y0 + 40)); ctx.lineTo(sx(bx), sy(b.y0)); } ctx.moveTo(sx(x), sy(b.y0 + 4)); ctx.lineTo(sx(x + w), sy(b.y0 + 4)); ctx.stroke();
    ctx.strokeStyle = 'rgba(30,32,36,.8)'; ctx.beginPath(); for (let bx = x + 6; bx < x + w; bx += 9) { ctx.moveTo(sx(bx), sy(b.y1 - 26)); ctx.lineTo(sx(bx), sy(b.y1 + 2)); } ctx.stroke();   // the grate
    return;
  }
  if (b.kind === 'canopy') return;   // (a tree's leaves: the tree's drawn with the trees)
  if (b.kind === 'branch') {
    ctx.strokeStyle = '#8a6a4c'; ctx.lineWidth = Math.max(3, 6 * s); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx(b.x0), sy(b.y0 + 5)); ctx.lineTo(sx(b.x1), sy(b.y0 + 3)); ctx.stroke(); ctx.lineCap = 'butt';
    return;
  }
  if (b.kind === 'ladder') {
    // A ladder: two rails and rungs, so it reads as something to climb (not hook).
    const x0 = sx(b.x0 - 4), x1 = sx(b.x1 + 4), y0 = sy(b.y0), y1 = sy(Math.min(b.y1, g.waterY + 40));
    ctx.strokeStyle = '#c9c2b0'; ctx.lineWidth = Math.max(1.5, 2.5 * s);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); ctx.moveTo(x1, y0); ctx.lineTo(x1, y1);
    for (let y = y0 + 6 * s; y < y1; y += 14 * s) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
    ctx.stroke();
    return;
  }
  const x = b.x0, y = b.y0, w = b.x1 - b.x0, h = Math.min(b.y1, Math.max(b.y0 + 4, g.waterY + 400)) - b.y0;
  if (sx(x + w) < -20 || sx(x) > W + 20 || sy(y + h) < -20 || sy(y) > H + 20) return;
  const surf = b.surf, floaty = b.plat && b.plat.float;
  const KC = { road: '#5f646b', car: '#7b8592', truck: '#868c93', shelter: '#9b968b', bus: '#8f8a6e', bench: '#8a8378', firetruck: '#8e4a40', lawn: '#6e7a5c', plinth: '#a29d93', hall: '#8d6b58', post: '#9a968c', rubble: '#8e877c', clocktower: '#7d6152', shed: '#6f6a5e', flagpole: '#8b8f94' };   // street things, told apart from buildings
  const body = KC[b.kind] || (surf === 'nohook' ? COL.nohook : surf === 'rotten' ? COL.rotten : floaty ? COL.float : COL.block);
  const top = surf === 'nohook' ? COL.nohookTop : surf === 'rotten' ? COL.rottenTop : COL.blockTop;
  rect(x, y, w, h, body);
  rect(x, y, w, Math.min(h, 4), top);
  if (surf === 'nohook') {
    // Glassy sheen: diagonal streaks, so slick reads before you shoot.
    ctx.save(); ctx.beginPath(); ctx.rect(sx(x), sy(y), w * s, h * s); ctx.clip();
    ctx.strokeStyle = COL.nohookSheen; ctx.lineWidth = Math.max(1, 3 * s);
    for (let k = -h; k < w; k += 46) { ctx.beginPath(); ctx.moveTo(sx(x + k), sy(y + h)); ctx.lineTo(sx(x + k + h * 0.6), sy(y)); ctx.stroke(); }
    ctx.restore();
  } else if (surf === 'rotten') {
    ctx.strokeStyle = 'rgba(40,24,12,.7)'; ctx.lineWidth = Math.max(1, 1.4 * s);
    for (let k = 14; k < w; k += 26) { ctx.beginPath(); ctx.moveTo(sx(x + k), sy(y)); ctx.lineTo(sx(x + k + 6), sy(y + h)); ctx.stroke(); }
  } else if (b.kind === 'clocktower') {
    const cx = x + w / 2, cy = y + 80;
    ctx.fillStyle = '#e8e0cc'; ctx.beginPath(); ctx.arc(sx(cx), sy(cy), 30 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = Math.max(1, 2 * s); ctx.beginPath(); ctx.moveTo(sx(cx), sy(cy)); ctx.lineTo(sx(cx), sy(cy - 20)); ctx.moveTo(sx(cx), sy(cy)); ctx.lineTo(sx(cx + 14), sy(cy + 4)); ctx.stroke();
  } else if (b.kind === 'hall' && w > 40) {
    // An old campus hall: tall arched windows.
    ctx.fillStyle = 'rgba(50,40,36,.45)';
    for (let wy = y + 40; wy < y + h - 60; wy += 90) for (let wx = x + 30; wx < x + w - 40; wx += 70) {
      ctx.beginPath(); ctx.moveTo(sx(wx), sy(wy + 50)); ctx.lineTo(sx(wx), sy(wy + 12)); ctx.arc(sx(wx + 11), sy(wy + 12), 11 * s, Math.PI, 0); ctx.lineTo(sx(wx + 22), sy(wy + 50)); ctx.closePath(); ctx.fill();
    }
  } else if (w > 40 && h > 40 && !KC[b.kind]) {
    // Edges and a few windows so big grey shapes read as buildings.
    ctx.strokeStyle = COL.blockEdge; ctx.lineWidth = 1; ctx.strokeRect(sx(x) + 0.5, sy(y) + 0.5, w * s - 1, h * s - 1);
    ctx.fillStyle = 'rgba(60,66,72,.35)';
    for (let wy = y + 24; wy < y + h - 30; wy += 60) for (let wx = x + 18; wx < x + w - 30; wx += 46) ctx.fillRect(sx(wx), sy(wy), 16 * s, 22 * s);
  }
}
function drawWater(now) {
  const top = sy(g.waterY);
  if (top > H) return;
  ctx.fillStyle = COL.water;
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let X = 0; X <= W + 8; X += 8) {
    const wx = cam.x + (X - W / 2) / s;
    ctx.lineTo(X, top + Math.sin(wx * 0.03 + now * 1.6) * 2 * s + Math.sin(wx * 0.011 - now) * 1.5 * s);
  }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = COL.waterTop; ctx.lineWidth = Math.max(1, 1.6 * s);
  ctx.beginPath();
  for (let X = 0; X <= W + 8; X += 8) {
    const wx = cam.x + (X - W / 2) / s;
    const y = top + Math.sin(wx * 0.03 + now * 1.6) * 2 * s + Math.sin(wx * 0.011 - now) * 1.5 * s;
    if (X === 0) ctx.moveTo(X, y); else ctx.lineTo(X, y);
  }
  ctx.stroke();
  if (g.surge.active) {
    // Rising: a churned band at the surface.
    ctx.fillStyle = `rgba(220,236,244,${0.18 + 0.1 * Math.sin(now * 6)})`;
    ctx.fillRect(0, top - 2, W, 5 * s + 2);
  }
}
// The campus is dry ground: under each lawn, earth (the lawn picture's own soil, stacked deeper and darker) down past
// the bottom of the screen, over the water (which stays on the street side and at the dock). It starts just under the
// grass's soil, where the picture's kerb was: she stands on the grass, so the earth is never in front of her.
let earthPat = null;
function earthPattern() {
  if (earthPat) return earthPat;
  const im = KIT.img('lawn'); if (!im) return null;
  const k = im.height / 130, y0 = Math.round(84 * k), bh = Math.round(22 * k), cv = document.createElement('canvas');
  cv.width = im.width; cv.height = bh * 4; const c = cv.getContext('2d');
  for (let i = 0; i < 4; i += 1) {   // four bands, alternately flipped and shifted, so the stack shows no seam
    const sh = (i * 347 * k) % im.width;
    c.save(); c.translate(0, i * bh + (i % 2 ? bh : 0)); if (i % 2) c.scale(1, -1);
    c.drawImage(im, 0, y0, im.width, bh, -sh, 0, im.width, bh); c.drawImage(im, 0, y0, im.width, bh, im.width - sh, 0, im.width, bh);
    c.restore();
  }
  earthPat = { cv, pat: ctx.createPattern(cv, 'repeat') };
  return earthPat;
}
function drawDryGround() {
  if (!g.c.kit) return;
  const m = KIT.info('lawn'), ep = m && earthPattern(); if (!ep) return;
  const hh = (400 * m.h) / m.w, k = 400 / m.w;   // world px per picture px (the lawn tile is 400 wide)
  for (const b of g.boxes) {
    if (b.kind !== 'lawn' || b.broken) continue;
    const X0 = Math.max(sx(b.x0), 0), X1 = Math.min(sx(b.x1), W); if (X1 <= X0) continue;
    const top = b.y0 - hh * 0.32 + hh * (106 / 130), Y0 = sy(top); if (Y0 >= H) continue;
    ctx.save();
    ep.pat.setTransform(new DOMMatrix([k * s, 0, 0, k * s, sx(b.x0), Y0]));
    ctx.fillStyle = ep.pat; ctx.fillRect(X0, Y0, X1 - X0, H - Y0);
    const gr = ctx.createLinearGradient(0, Y0, 0, Y0 + 220 * s);   // deeper: darker
    gr.addColorStop(0, 'rgba(18,14,10,0)'); gr.addColorStop(1, 'rgba(18,14,10,.88)');
    ctx.fillStyle = gr; ctx.fillRect(X0, Y0, X1 - X0, H - Y0);
    ctx.restore();
  }
}
let hdSeen = 0;
let hbuf = null, hctx = null, HB = 0;
function heroBuf() {
  const want = Math.ceil(160 * Math.max(1, s));
  if (!hbuf || HB !== want) { HB = want; hbuf = document.createElement('canvas'); hbuf.width = hbuf.height = Math.ceil(HB * DPR); hctx = hbuf.getContext('2d'); }
  return hctx;
}
function drawHero(dt) {
  const h = g.hero;
  if (!rigReady()) { rect(h.x - S.P.halfW, h.y - S.P.halfH, S.P.halfW * 2, S.P.halfH * 2, '#6b7a3c'); return; }
  const sol = R.animate(anim, h, { dir: g.dir || 0, handUp: S.P.handUp, halfH: S.P.halfH, halfW: S.P.halfW }, Math.min(dt, 0.05));
  // Hidden: she's drawn dark. (Drawn into a small canvas and tinted there;
  // ctx.filter is far too slow on phones.)
  let fr = null;
  if (hero3dOn()) {
    if (!h3loading) { h3loading = true; H3.hero.load(BUILD); H3.scientist.load(BUILD); }
    g.talking = !!talk;
    // A conversation is a close-up: the sharp sheets while it's on (and a few seconds after, in case another follows).
    if (talk) { hdSeen = performance.now(); if (!H3.hero.hdOn) { H3.hero.loadHD(BUILD); H3.scientist.loadHD(BUILD); } }
    else if (H3.hero.hdOn && performance.now() - hdSeen > 4000) { H3.hero.dropHD(); H3.scientist.dropHD(); }
    fr = H3.pick(h3, h, g, Math.min(dt, 0.05), R.RIG_H, S.P);
    if (fr && !H3.hero.loadedImg(fr.name)) fr = null;   // that clip's art still on its way
  }
  const tgt = h.hidden ? heroBuf() : ctx;
  const ox = h.hidden ? sx(h.x) - HB / 2 : 0, oy = h.hidden ? sy(h.y) - HB / 2 : 0;
  if (h.hidden) { tgt.setTransform(DPR, 0, 0, DPR, 0, 0); tgt.clearRect(0, 0, HB, HB); }
  tgt.save();
  if (h.state === 'caught') tgt.globalAlpha = 0.4 + 0.4 * Math.abs(Math.sin(performance.now() / 80));
  tgt.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (fr && fr.at) tgt.translate(sx(fr.at[0]) - ox, sy(fr.at[1]) - oy);   // pinned by a hand or the hips, not the feet
  else tgt.translate(sx(h.x) - ox, sy(h.y + S.P.halfH) - oy);
  if (fr && fr.rot) tgt.rotate(fr.rot);
  tgt.scale(s * anim.face, s);
  if (h.roll && !fr) { const c = -7; tgt.translate(0, c); tgt.rotate(Math.min(1, h.roll.t / S.P.rollTime) * Math.PI * 2); tgt.translate(0, -c); }   // the roll: once round her middle
  if (fr) H3.hero.draw(tgt, fr, R.RIG_H);
  else { tgt.translate(0, -S.P.halfH); R.draw(tgt, sol, rigImages); }
  tgt.restore();
  if (h.hidden) {
    tgt.save(); tgt.globalCompositeOperation = 'source-atop'; tgt.fillStyle = 'rgba(14,18,26,.68)'; tgt.fillRect(0, 0, HB, HB); tgt.restore();
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(hbuf, ox * DPR, oy * DPR); ctx.restore();
  }
  if (h.spotted > 0.02) {
    ctx.strokeStyle = `rgba(255,90,70,${0.5 + h.spotted * 0.5})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(sx(h.x), sy(h.y - 34), 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * h.spotted); ctx.stroke();
  }
}
function drawRope() {
  const h = g.hero, hx = sx(h.x), hy = sy(h.y - S.P.handUp);
  let ex = null, ey = null, miss = false;
  if (h.rope) { ex = h.rope.x; ey = h.rope.y; }
  else if (h.zip) { ex = h.zip.x; ey = h.zip.y; }
  else if (h.hook) { const k = Math.min(1, h.hook.t / Math.max(1e-3, h.hook.dur)); ex = h.x + (h.hook.x - h.x) * k; ey = h.y - S.P.handUp + (h.hook.y - h.y + S.P.handUp) * k; miss = h.hook.miss; }
  if (ex === null) return;
  ctx.strokeStyle = 'rgba(38,28,18,.6)'; ctx.lineWidth = Math.max(2.4, 3.6 * s);
  ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(sx(ex), sy(ey)); ctx.stroke();
  ctx.strokeStyle = miss ? 'rgba(196,165,118,.6)' : '#c4a576'; ctx.lineWidth = Math.max(1.4, 2 * s);
  ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(sx(ex), sy(ey)); ctx.stroke();
}
// The parasol: a dusty red canopy over her hand, opening quickly, tilting
// with her speed.
let parasolK = 0;
function drawParasol(dt) {
  const h = g.hero;
  parasolK = Math.max(0, Math.min(1, parasolK + (h.parasol ? 1 : -1) * dt / 0.14));
  if (parasolK <= 0) return;
  const k = parasolK, e = k * k * (3 - 2 * k);
  const hx = h.x + (anim.face || 1) * 3, hy = h.y - S.P.handUp - 6;
  const tilt = Math.max(-0.5, Math.min(0.5, h.vx / 900)) ;
  ctx.save();
  ctx.translate(sx(hx), sy(hy)); ctx.rotate(tilt); ctx.scale(s, s);
  ctx.globalAlpha = Math.min(1, k * 1.5);
  ctx.strokeStyle = '#3b2a22'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(0, -30); ctx.stroke();            // shaft and handle
  ctx.beginPath(); ctx.arc(-3, 10, 3, 0, Math.PI); ctx.stroke();
  const w = 30 * e, top = -30 - 14 * e;
  ctx.fillStyle = '#a8473a';
  ctx.beginPath(); ctx.moveTo(-w, -30);
  ctx.quadraticCurveTo(-w * 0.9, top, 0, top); ctx.quadraticCurveTo(w * 0.9, top, w, -30);
  for (let i = 3; i >= -3; i -= 1) ctx.quadraticCurveTo(i * w / 3 + w / 6, -27, i * w / 3, -30);   // scalloped edge
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,20,14,.55)'; ctx.lineWidth = 1;
  for (const f of [-0.55, 0, 0.55]) { ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(f * w, -29); ctx.stroke(); }   // ribs
  ctx.fillStyle = 'rgba(255,230,200,.18)';
  ctx.beginPath(); ctx.moveTo(-w * 0.7, -32); ctx.quadraticCurveTo(-w * 0.5, top + 3, 0, top + 1); ctx.lineTo(0, -31); ctx.closePath(); ctx.fill();   // light on one side
  ctx.restore();
}
// How each drone looks right now (which way it faces, how far through a turn, its lean).
const droneLook = new WeakMap();
function lookOf(d, now) {
  let v = droneLook.get(d);
  if (!v) { v = { x: d.x, vx: 0, face: d.face || d.dir || 1, flip: -(d.face || d.dir || 1), rot: 0, t: Math.random() * 6, last: now, seed: Math.random() * 6 }; droneLook.set(d, v); }
  const dt = Math.min(0.05, Math.max(0, now - v.last)); v.last = now;
  if (dt > 0) { v.vx += ((d.x - v.x) / dt - v.vx) * Math.min(1, dt * 6); v.x = d.x; }
  return [v, dt];
}
// Its art faces left; flip = 1 left, -1 right. It turns about its lamp (where the beam starts) over half a second.
function steerLook(v, d, dt, live) {
  if (live) {
    if (d.face) v.face = d.face;   // the physics decides (the hook catches the body where it's drawn)
  }
  v.flip += Math.max(-4 * dt, Math.min(4 * dt, -v.face - v.flip));
  const lean = live ? 0.1 * Math.max(-1.5, Math.min(1.5, v.vx / 60)) : 0;
  v.rot += (lean - v.rot) * Math.min(1, dt * 4);
}
const MOOD_LAMP = { alert: '255,120,90', suspect: '255,214,110' };
function drawDrones(now) {
  for (const d of g.drones) {
    const [v, dt] = lookOf(d, now);
    // The 3D drone once its frames are in (else the flat one): which clip and frame, and which way it's drawn.
    let fr = null;
    if (D3.allReady()) { v.st ||= D3.newState(d); fr = D3.step(v.st, d, dt); }
    const fs = fr ? (fr.mirror ? -1 : 1) : v.flip;   // 1: drawn facing left
    if (d.down > 0) {
      // Yanked: sinking into the water, tilted, fading, lights out.
      const y = Math.min(d.fallY, g.waterY + 20), a = Math.max(0.25, Math.min(1, d.down / S.DRONE.respawn));
      steerLook(v, d, dt, false); v.t += dt * 2;
      if (!(fr && D3.draw(ctx, fr, sx(d.x), sy(y + 20), s, { rot: 0.5 * fs, alpha: a, filter: 'brightness(0.45)' })) && !DR.draw(ctx, sx(d.x), sy(y + 20), s, { flip: v.flip, rot: 0.6 * Math.sign(v.flip || 1), t: v.t, legAmp: 0.05, dark: true, alpha: a })) {
        ctx.save(); ctx.globalAlpha = a; ctx.translate(sx(d.x), sy(y)); ctx.rotate(0.6);
        ctx.fillStyle = '#2a3036'; ctx.fillRect(-26 * s, -8 * s, 52 * s, 16 * s); ctx.restore();
      }
      continue;
    }
    const ox = sx(d.x), oy = sy(d.y + 20);
    if (d.asleep) {
      // Parked, lights out, legs still: a dark shell and a slow z.
      steerLook(v, d, dt, false); v.t += dt * 0.6;
      if (!(fr && D3.draw(ctx, fr, ox, oy + (3 + 1.2 * Math.sin(now * 0.9 + v.seed)) * s, s, { eye: fr.f >= D3.info().anims.Sleep.n - 1 ? 0.15 + 0.1 * Math.sin(now * 1.5) : 0 })) && !DR.draw(ctx, ox, oy + 3 * s, s, { flip: v.flip, rot: 0, t: v.t, legAmp: 0.03, dark: true, eye: 0.12 + 0.08 * Math.sin(now * 1.5) })) {
        ctx.fillStyle = '#23292f'; ctx.fillRect(ox - 26 * s, oy - 26 * s, 52 * s, 16 * s);
      }
      ctx.fillStyle = `rgba(220,230,240,${0.35 + 0.3 * Math.sin(now * 1.5)})`; ctx.font = `600 ${Math.round(14 * Math.max(0.8, s))}px system-ui, sans-serif`;
      ctx.fillText('z', ox + 80 * s * fs, oy - 34 * s - 4 * Math.sin(now * 1.5));
      continue;
    }
    if (d.stun > 0) {
      // Hooked: lamp out, wobbling, legs thrashing, the eye flickering, a spark now and then.
      steerLook(v, d, dt, false); v.t += dt * 22;
      const w = Math.sin(now * 18) * 0.25 * Math.min(1, d.stun);
      if (!(fr && D3.draw(ctx, fr, ox, oy, s, { rot: w * 0.4, eye: Math.sin(now * 31) > 0.2 ? 0.8 : 0 })) && !DR.draw(ctx, ox, oy, s, { flip: v.flip, rot: w, t: v.t, legAmp: 0.4, eye: Math.sin(now * 31) > 0.2 ? 0.8 : 0 })) {
        ctx.save(); ctx.translate(ox, oy - 18 * s); ctx.rotate(w);
        ctx.fillStyle = '#2a3036'; ctx.fillRect(-26 * s, -8 * s, 52 * s, 16 * s); ctx.restore();
      }
      if (Math.sin(now * 23) > 0.7) { ctx.fillStyle = '#fff3a0'; ctx.fillRect(ox + 6 * s, oy - 6 * s, 3 * s, 3 * s); }
      continue;
    }
    const a = S.beamAngle(d), hw = d.width ?? S.DRONE.coneHalf, len = d.cone ?? S.DRONE.coneLen;
    ctx.fillStyle = d.mood === 'alert' ? 'rgba(255,110,90,.26)' : d.mood === 'suspect' ? 'rgba(255,214,90,.22)' : 'rgba(255,244,214,.16)';
    // The light stops at cover (what the drone can't see through): a fan
    // of rays, each cut short at the first thing in its way.
    const wx = d.x, wy = d.y + 20, blockers = (g.c.cover || []).map((c) => [c.x, c.y, c.x + c.w, c.y + c.h])
      .concat(g.boxes.filter((q) => q.opaque && !q.broken).map((q) => [q.x0, q.y0, q.x1, q.y1]));
    ctx.beginPath(); ctx.moveTo(ox, oy);
    for (let i = 0; i <= 40; i += 1) {
      const t = a - hw + (2 * hw * i) / 40, dx = Math.sin(t), dy = Math.cos(t);
      let len = d.cone ?? S.DRONE.coneLen;
      for (const [x0, y0, x1, y1] of blockers) {
        // Ray against box (slab test).
        let t0 = 0, t1 = len, ok = true;
        for (const [o, dd, lo, hi] of [[wx, dx, x0, x1], [wy, dy, y0, y1]]) {
          if (Math.abs(dd) < 1e-9) { if (o < lo || o > hi) { ok = false; break; } continue; }
          let u = (lo - o) / dd, v = (hi - o) / dd; if (u > v) [u, v] = [v, u];
          t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) { ok = false; break; }
        }
        if (ok && t0 < len) len = t0;
      }
      ctx.lineTo(ox + dx * len * s, oy + dy * len * s);
    }
    ctx.closePath(); ctx.fill();
    steerLook(v, d, dt, true);
    v.t += dt * (d.mood === 'alert' ? 10 : d.mood === 'suspect' ? 7 : 4);
    const bob = Math.sin(now * 2.1 + v.seed) * 1.6 * s;
    const ant = 0.035 * Math.sin(now * 2.7 + v.seed) - 0.06 * Math.min(1, Math.abs(v.vx) / 80);
    const eye = d.mood === 'alert' ? 1 : 0.55 + 0.2 * Math.sin(now * 3 + v.seed);
    if (!(fr && D3.draw(ctx, fr, ox, oy + bob, s, { rot: v.rot, eye, lamp: 1, lampCol: MOOD_LAMP[d.mood] })) && !DR.draw(ctx, ox, oy + bob, s, { flip: v.flip, rot: v.rot, t: v.t, legAmp: d.mood === 'alert' ? 0.26 : 0.18, ant,
      eye: d.mood === 'alert' ? 1 : 0.55 + 0.2 * Math.sin(now * 3 + v.seed), lamp: 1, lampCol: MOOD_LAMP[d.mood] })) {
      ctx.fillStyle = '#2a3036'; ctx.fillRect(ox - 26 * s, oy - 26 * s, 52 * s, 16 * s);
    }
    if (oy - 30 * s < 50 && ox > -60 && ox < W + 60) {
      // Above the screen: a marker at the top edge (its light's colour) so you know it's there.
      const mx = Math.max(24, Math.min(W - 24, ox)), my = 74;
      ctx.fillStyle = 'rgba(24,30,38,.6)'; ctx.beginPath(); ctx.arc(mx, my, 13, 0, 7); ctx.fill();
      if (!DR.drawIcon(ctx, mx, my - 1, 22)) { ctx.fillStyle = '#2a3036'; ctx.fillRect(mx - 9, my - 4, 18, 6); }
      ctx.fillStyle = d.mood === 'alert' ? '#ff6a50' : d.mood === 'suspect' ? '#ffd35a' : '#ffe8b0';
      ctx.beginPath(); ctx.arc(mx, my + 4, 3, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(mx - 5, my - 9); ctx.lineTo(mx, my - 15); ctx.lineTo(mx + 5, my - 9); ctx.fill();
    }
    if (d.mood === 'suspect' || d.mood === 'alert') {
      // ? searching, ! locked on.
      ctx.fillStyle = d.mood === 'alert' ? '#ff6a50' : '#ffd35a';
      ctx.font = `bold ${Math.round(22 * Math.max(0.8, s))}px system-ui, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(d.mood === 'alert' ? '!' : '?', ox + 44 * s * fs, oy - 52 * s); ctx.textAlign = 'left';
    }
  }
}
function drawSurvivor(now) {
  const v = g.c.survivor;
  if (g.rescued) return;
  const x = sx(v.x), y = sy(v.y), k = s;
  ctx.fillStyle = '#d9a63a'; ctx.fillRect(x - 6 * k, y - 34 * k, 12 * k, 22 * k);
  ctx.fillStyle = '#e8c9a6'; ctx.beginPath(); ctx.arc(x, y - 40 * k, 6 * k, 0, 7); ctx.fill();
  ctx.fillStyle = '#3a4048'; ctx.fillRect(x - 5 * k, y - 12 * k, 4 * k, 12 * k); ctx.fillRect(x + 1 * k, y - 12 * k, 4 * k, 12 * k);
  // A wave.
  ctx.strokeStyle = '#d9a63a'; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.moveTo(x + 5 * k, y - 32 * k);
  ctx.lineTo(x + 12 * k, y - 46 * k + Math.sin(now * 6) * 3 * k); ctx.stroke();
}
// Where the thumb pointed: a ring while the hook flies; a ✕ when it clinks
// off something slick; splinters when rotten wood gives way.
const marks = [];
function drawMarks(now) {
  for (let i = marks.length - 1; i >= 0; i -= 1) {
    const m = marks[i], a = 1 - (now - m.t) / m.life;
    if (a <= 0) { marks.splice(i, 1); continue; }
    const x = sx(m.x), y = sy(m.y);
    ctx.lineWidth = 2;
    if (m.type === 'x') {
      ctx.strokeStyle = `rgba(255,120,100,${a})`; const r = 7;
      ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.stroke();
      ctx.fillStyle = `rgba(255,240,200,${a})`; for (let k = 0; k < 5; k += 1) { const an = k * 1.3 + m.t; ctx.fillRect(x + Math.cos(an) * (1 - a) * 18, y + Math.sin(an) * (1 - a) * 18, 2, 2); }
    } else if (m.type === 'found') {
      // Found something: a warm word that rises and fades.
      ctx.fillStyle = `rgba(255,232,170,${a})`; ctx.font = `600 ${Math.round(14 * Math.max(1, s))}px system-ui, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(m.text || `found ${g.finds.filter((q) => q.got).length}/${g.finds.length}`, x, y - (1 - a) * 30); ctx.textAlign = 'left';
    } else if (m.type === 'snap') {
      ctx.fillStyle = `rgba(150,110,70,${a})`;
      for (let k = 0; k < 8; k += 1) { const an = k * 0.8; ctx.fillRect(x + Math.cos(an) * (1 - a) * 30, y + (1 - a) * (1 - a) * 60 + Math.sin(an) * (1 - a) * 12, 4, 2); }
    } else {
      ctx.setLineDash([3, 3]); ctx.strokeStyle = `rgba(255,232,190,${0.7 * a})`;
      ctx.beginPath(); ctx.arc(x, y, 5 + (1 - a) * 7, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    }
  }
}
function drawLabels() {
  ctx.font = `600 ${Math.max(11, Math.round(15 * s))}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const l of g.c.labels || []) {
    const x = sx(l.x), y = sy(l.y);
    if (x < -200 || x > W + 200 || y < -40 || y > H + 40) continue;
    const w = ctx.measureText(l.text).width + 14;
    ctx.fillStyle = 'rgba(24,30,38,.55)'; ctx.fillRect(x - w / 2, y - 11, w, 22);
    ctx.fillStyle = 'rgba(255,248,236,.95)'; ctx.fillText(l.text, x, y + 1);
  }
  ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
}
// What's next, when it's off screen: an arrow at the edge pointing to the
// next roof along the level's route (only roofs: places to land).
function drawAhead(now) {
  const h = g.hero, route = g.c.route;
  if (!route) return;
  const roofs = route.filter(([x, y]) => g.boxes.some((b) => b.plat && Math.abs(b.y0 - (y + S.P.halfH)) < 3 && x >= b.x0 && x <= b.x1));
  const next = roofs.find(([x]) => x > h.x + 60);
  if (!next) return;
  const X = sx(next[0]), Y = sy(next[1]);
  const m = 34;
  if (X > m && X < W - m && Y > m && Y < H - m) return;
  const cx = Math.max(m, Math.min(W - m, X)), cy = Math.max(m + 30, Math.min(H - m - 20, Y));
  const a = Math.atan2(Y - cy, X - cx) || (X > W / 2 ? 0 : Math.PI);
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
  ctx.globalAlpha = 0.65 + 0.25 * Math.sin(now * 4);
  ctx.fillStyle = 'rgba(255,248,236,.9)'; ctx.strokeStyle = 'rgba(24,30,38,.5)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}
// Someone in the street (a scene): a plain figure; shot, they fall into the water.
function drawScenes(now) {
  for (const q of g.scenes || []) {
    const n = q.npc, k = s;
    const fall = q.down ? Math.min(1, q.downT / 0.8) : 0;
    ctx.save(); ctx.translate(sx(n.x), sy(n.y + fall * 20)); ctx.rotate(fall * 1.4); ctx.globalAlpha = 1 - Math.max(0, q.downT - 1) * 0.8;
    ctx.fillStyle = '#4a4f57'; ctx.fillRect(-6 * k, -40 * k, 12 * k, 26 * k);
    ctx.beginPath(); ctx.arc(0, -46 * k, 6 * k, 0, 7); ctx.fill();
    ctx.fillRect(-5 * k, -14 * k, 4 * k, 14 * k); ctx.fillRect(1 * k, -14 * k, 4 * k, 14 * k);
    ctx.restore();
  }
}
// Collectibles (placeholder keepsake): a small glinting thing with a soft glow; taken, it rises and fades.
function drawFinds(now) {
  for (const q of g.finds || []) {
    if (q.got && q.gotT > 0.8) continue;
    if (q.swim && !q.got && g.hero.state !== 'swim') continue;   // (out past the boat: only a swimmer sees it)
    const up = q.got ? q.gotT * 60 : Math.sin(now * 2 + q.x) * 2, a = q.got ? 1 - q.gotT / 0.8 : 1;
    const X = sx(q.x), Y = sy(q.y - up), k = Math.max(0.8, s);
    ctx.save(); ctx.globalAlpha = a;
    const gl = ctx.createRadialGradient(X, Y, 0, X, Y, 22 * k);
    gl.addColorStop(0, 'rgba(255,226,150,.55)'); gl.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(X, Y, 22 * k, 0, 7); ctx.fill();
    ctx.fillStyle = '#e9d6a8'; ctx.strokeStyle = '#6b5a3a'; ctx.lineWidth = 1.5;
    ctx.fillRect(X - 7 * k, Y - 5 * k, 14 * k, 10 * k); ctx.strokeRect(X - 7 * k, Y - 5 * k, 14 * k, 10 * k);
    if (Math.sin(now * 3 + q.x) > 0.8) { ctx.fillStyle = '#fff'; ctx.fillRect(X + 3 * k, Y - 9 * k, 2 * k, 6 * k); ctx.fillRect(X + 1 * k, Y - 7 * k, 6 * k, 2 * k); }   // a glint now and then
    ctx.restore();
  }
}
// The friend: a plain figure (placeholder) in a warm coat, waving until found, then walking behind her.
// A red jerry can: on the dock until he picks it up, then in his hand; tipped while he pours.
function drawCan(X, Y, k, tilt = 0) {
  ctx.save(); ctx.translate(X, Y); ctx.rotate(tilt);
  const im = g.c.kit && KIT.img('gascan');
  if (im) { const hh = 26 * k, ww = (hh * im.width) / im.height; ctx.drawImage(im, -ww / 2, -hh, ww, hh); ctx.restore(); return; }
  ctx.fillStyle = '#b3241b'; ctx.beginPath(); ctx.roundRect(-9 * k, -22 * k, 18 * k, 22 * k, 2.5 * k); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(-7 * k, -19 * k, 3 * k, 16 * k);
  ctx.strokeStyle = '#7a160f'; ctx.lineWidth = 1.2 * k; ctx.beginPath(); ctx.moveTo(-9 * k, -11 * k); ctx.lineTo(9 * k, -11 * k); ctx.stroke();
  ctx.fillStyle = '#8a8f94'; ctx.fillRect(4 * k, -28 * k, 5 * k, 7 * k);                  // the spout
  ctx.strokeStyle = '#7a160f'; ctx.lineWidth = 2.4 * k; ctx.beginPath(); ctx.moveTo(-6 * k, -22 * k); ctx.lineTo(-6 * k, -27 * k); ctx.lineTo(1 * k, -27 * k); ctx.lineTo(1 * k, -22 * k); ctx.stroke();   // the handle
  ctx.restore();
}
// The scientist from her rendered frames. Returns false where there's no
// clip for what she's doing (the block figure draws it).
function drawScientist(f, now, dt) {
  const d = Math.min(dt, 0.05), set = H3.scientist;
  if (!set.ready()) return false;
  if (sci.x !== null && d > 0) sci.sp += (Math.abs(f.x - sci.x) / d - sci.sp) * Math.min(1, d * 10);
  sci.x = f.x;
  const hh = g.hero, boostU = hh.mantle && hh.mantle.boost ? hh.mantle.t / Math.max(1e-3, hh.mantle.dur) : 0;
  let fr = H3.pickFriend(set, sci.st, f, d, { edgeY: f.edgeY, boostU, height: SCI_H, side: (g.c.boost && g.c.boost.dir) || 1 });
  if (!fr && (f.state === 'following' || f.state === 'waiting' || f.state === 'fetch')) {
    const idle = talk ? 'Idle_Talking_Loop' : f.state === 'waiting' ? 'Wave_Loop' : 'Idle_Loop';
    fr = H3.pickWalker(set, sci.st, sci.sp, d, SCI_H, idle, !!f.can);
  }
  if (!fr || !set.loadedImg(fr.name)) return false;
  const face = fr.face || f.face || 1, k = SCI_H / set.meta.standH;
  const ox = fr.at ? fr.at[0] : f.x, oy = fr.at ? fr.at[1] : f.y;
  ctx.save(); ctx.translate(sx(ox), sy(oy)); ctx.scale(s * face, s);
  set.draw(ctx, fr, SCI_H); ctx.restore();
  if (f.can) {   // the gas can, in her hands
    const hp = set.pt(fr.name, fr.f, 'hands'), ax = fr.ax ?? set.meta.ax;
    if (hp) {
      const wx = ox + (hp[0] - ax) * k * face, wy = oy + (hp[1] - fr.anchorY) * k;
      const pour = f.pose === 'pour' ? Math.min(1, f.poseK / 0.4) : 0;
      drawCan(sx(wx), sy(wy) + 14 * s, s, face * pour * 1.6);
    }
  }
  return true;
}
function drawFriend(now, dt = 0) {
  const f = g.friend;
  const can = g.c.gasCan;
  if (can && !g.canTaken) drawCan(sx(can.x), sy(can.y), s);
  if (!f) return;
  if (hero3dOn() && drawScientist(f, now, dt)) return;
  if (f.can || f.pose === 'stoop') {
    // Fetching the gas: stooping for the can, carrying it, pouring it into the boat's tank.
    const X = sx(f.x), Y = sy(f.y), k = s, fc = f.face || 1, st = f.pose === 'stoop' ? Math.sin(Math.min(1, f.poseK / 0.7) * Math.PI) : 0;
    const walk = f.state === 'fetch' && !f.pose ? Math.sin(now * 9) * 3 : 0;
    ctx.fillStyle = '#3a4048'; ctx.fillRect(X - 5 * k, Y - 14 * k, 4 * k, 14 * k + walk * k * 0.3); ctx.fillRect(X + 1 * k, Y - 14 * k, 4 * k, 14 * k - walk * k * 0.3);
    ctx.save(); ctx.translate(X, Y - 14 * k); ctx.rotate(fc * st * 0.6);
    ctx.fillStyle = '#b5873f'; ctx.fillRect(-7 * k, -26 * k, 14 * k, 26 * k);
    ctx.fillStyle = '#e1c4a2'; ctx.beginPath(); ctx.arc(fc * 2 * k, -32 * k, 6 * k, 0, 7); ctx.fill();
    ctx.restore();
    if (f.can) {
      const pour = f.pose === 'pour' ? Math.min(1, f.poseK / 0.4) : 0;
      const hx = X + fc * (8 + 10 * pour) * k, hy = Y - (20 + 16 * pour) * k;
      ctx.strokeStyle = '#b5873f'; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.moveTo(X + fc * 3 * k, Y - 36 * k); ctx.lineTo(hx, hy - 6 * k); ctx.stroke();
      drawCan(hx, hy + 18 * k, k, fc * pour * 1.6);
      if (pour > 0.9) { ctx.strokeStyle = 'rgba(214,150,40,.8)'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.moveTo(hx + fc * 22 * k, hy + 2 * k); ctx.quadraticCurveTo(hx + fc * 30 * k, hy + 14 * k, hx + fc * 30 * k, Y + 4 * k); ctx.stroke(); }
    }
    return;
  }
  if (f.state === 'lowering') {
    // Sitting on the edge, hanging by his hands, dropping the last bit.
    const X = sx(f.x), Y = sy(f.y), k = s, E = sy(f.edgeY), fc = f.face || 1;
    if (f.pose === 'sit') {
      ctx.fillStyle = '#b5873f'; ctx.fillRect(X - 7 * k, Y - 40 * k + 12 * k, 14 * k, 24 * k);
      ctx.fillStyle = '#e1c4a2'; ctx.beginPath(); ctx.arc(X, Y - 34 * k, 6 * k, 0, 7); ctx.fill();
      ctx.fillStyle = '#3a4048'; ctx.fillRect(X - fc * 2 * k - 2 * k, Y - 4 * k, 4 * k, 16 * k); ctx.fillRect(X - fc * 2 * k + 3 * k, Y - 4 * k, 4 * k, 16 * k);   // legs over the edge
      return;
    }
    // Hanging (or dropping): body under his hands, arms up to the edge.
    const handY = f.pose === 'hang' ? E : Y - 56 * k;   // letting go: hands up over his head, not still on the edge
    ctx.fillStyle = '#b5873f'; ctx.fillRect(X - 7 * k, Y - 40 * k, 14 * k, 26 * k);
    ctx.fillStyle = '#e1c4a2'; ctx.beginPath(); ctx.arc(X + fc * 2 * k, Y - 46 * k, 6 * k, 0, 7); ctx.fill();
    ctx.strokeStyle = '#b5873f'; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.moveTo(X - 4 * k, Y - 38 * k); ctx.lineTo(X + fc * 6 * k - 3 * k, handY); ctx.moveTo(X + 4 * k, Y - 38 * k); ctx.lineTo(X + fc * 6 * k + 3 * k, handY); ctx.stroke();
    ctx.fillStyle = '#3a4048'; ctx.fillRect(X - 5 * k, Y - 14 * k, 4 * k, 14 * k); ctx.fillRect(X + 1 * k, Y - 14 * k, 4 * k, 14 * k);
    return;
  }
  const X = sx(f.x), Y = sy(f.y), k = s, walk = f.state === 'following' ? Math.sin(now * 9) * 3 : 0;
  ctx.fillStyle = '#b5873f'; ctx.fillRect(X - 7 * k, Y - 40 * k, 14 * k, 26 * k);
  ctx.fillStyle = '#e1c4a2'; ctx.beginPath(); ctx.arc(X, Y - 46 * k, 6 * k, 0, 7); ctx.fill();
  ctx.fillStyle = '#3a4048'; ctx.fillRect(X - 5 * k + walk * k, Y - 14 * k, 4 * k, 14 * k); ctx.fillRect(X + 1 * k - walk * k, Y - 14 * k, 4 * k, 14 * k);
  if (f.state === 'boosting') {
    // Hands cupped low, then heaving up.
    // His hands stay under her boots until she's out of reach.
    const hh = g.hero, fc = f.face || 1, feetX = sx(hh.x), feetY = sy(hh.y + S.P.halfH);
    const sh = [X + fc * 3 * k, Y - 38 * k], reach = 42 * k, dx = feetX - sh[0], dy = feetY - sh[1], d = Math.hypot(dx, dy);
    const end = d > reach ? [sh[0] + dx / d * reach, sh[1] + dy / d * reach] : [feetX, feetY];
    ctx.strokeStyle = '#b5873f'; ctx.lineWidth = 3.5 * k; ctx.beginPath();
    ctx.moveTo(sh[0] - 3 * k, sh[1]); ctx.lineTo(end[0] - 2 * k, end[1]); ctx.moveTo(sh[0] + 3 * k, sh[1]); ctx.lineTo(end[0] + 2 * k, end[1]); ctx.stroke();
  }
  if (f.state === 'waiting') { ctx.strokeStyle = '#b5873f'; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.moveTo(X + 5 * k, Y - 36 * k); ctx.lineTo(X + 13 * k, Y - 50 * k + Math.sin(now * 6) * 3 * k); ctx.stroke(); }
  const r = g.c.ropeDown;
  if (r && !r.ladder && (f.state === 'climbing' || (f.y <= r.top + 1 && g.events))) { ctx.strokeStyle = '#c4a576'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.moveTo(sx(r.x), sy(r.top)); ctx.lineTo(sx(r.x), sy(r.bottom)); ctx.stroke(); }   // the rope she dropped
}
// The engine: three steps, each one tactile. Wipe the spark plug clean (swipe), prime the fuel bulb
// (four squeezes), pull the starter cord (a fast pull down; it coughs twice, then catches).
// Things she needs (the truck's key): a small cool-coloured glint; taken, it rises and fades.
function drawItems(now) {
  for (const q of g.items || []) {
    if (q.got && q.gotT > 0.8) continue;
    const X = sx(q.x), Y = sy(q.y - (q.got ? q.gotT * 60 : Math.sin(now * 2 + q.x) * 2)), k = Math.max(0.8, s);
    ctx.save(); ctx.globalAlpha = q.got ? 1 - q.gotT / 0.8 : 1;
    const gl = ctx.createRadialGradient(X, Y, 0, X, Y, 18 * k); gl.addColorStop(0, 'rgba(170,220,255,.5)'); gl.addColorStop(1, 'rgba(170,220,255,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(X, Y, 18 * k, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d8dde3'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.arc(X - 4 * k, Y, 3.5 * k, 0, 7); ctx.moveTo(X - 0.5 * k, Y); ctx.lineTo(X + 8 * k, Y); ctx.moveTo(X + 6 * k, Y); ctx.lineTo(X + 6 * k, Y + 3 * k); ctx.stroke();   // a key
    ctx.restore();
  }
}
// Levers: a post with a handle; pulled, the handle flips down and its light goes green.
// Alarm cars blink a small red light; set off, they flash. Broken glass glints on the road.
function drawStreet(now) {
  for (const b of g.boxes) {
    const p = b.plat;
    if (!p || !p.alarm || p.alarmOf) continue;
    const on = p.alarmT > 0, blink = on ? Math.sin(now * 14) > 0 : Math.sin(now * 3) > 0.85;
    if (p.alarmT === -1) continue;   // dead
    ctx.fillStyle = blink ? (on ? '#ff5a3c' : '#ff7a5c') : 'rgba(120,40,30,.6)';
    ctx.beginPath(); ctx.arc(sx(b.x0 + 18), sy(b.y0 + 6), Math.max(2.5, 3.5 * s), 0, 7); ctx.fill();
  }
  // Sprinklers: a head in the grass; running, arcs of spray either side.
  for (const q of g.c.sprinklers || []) {
    const sp = g.c.kit && KIT.img('sprinkler');
    if (sp) ctx.drawImage(sp, sx(q.x - 10), sy(q.y - 12), 20 * s, (20 * sp.height / sp.width) * s);
    else { ctx.fillStyle = '#3a3f44'; ctx.fillRect(sx(q.x - 4), sy(q.y - 8), 8 * s, 8 * s); }
    if (!S.sprayOn(g, q)) continue;
    ctx.fillStyle = 'rgba(225,240,250,.85)';
    for (let i = 0; i < 44; i++) {
      const side = i % 2 ? 1 : -1, u = ((now * 1.6 + i * 0.137) % 1);
      const px = q.x + side * u * q.r, py = q.y - 8 - Math.sin(u * Math.PI) * q.h * 0.85;
      ctx.fillRect(sx(px), sy(py), 3.5 * s, 3.5 * s);
    }
  }
  // A downed power line: the fallen pole, the cable on the grass, sparks.
  for (const w of g.c.wires || []) {
    const pole = g.c.kit && KIT.img('powerline-pole');
    if (pole) { const hh = 300, ww = (hh * pole.width) / pole.height; ctx.drawImage(pole, sx(w.x0 - 70), sy(w.y - hh + 6), ww * s, hh * s); }
    else { ctx.strokeStyle = '#4a4f55'; ctx.lineWidth = 7 * s; ctx.beginPath(); ctx.moveTo(sx(w.x0 - 150), sy(w.y - 4)); ctx.lineTo(sx(w.x0 + 20), sy(w.y - 30)); ctx.stroke(); }
    ctx.strokeStyle = '#151a1f'; ctx.lineWidth = 2.5 * s; ctx.beginPath(); ctx.moveTo(sx(w.x0 + 20), sy(w.y - 30));
    for (let x = w.x0 + 40; x <= w.x1; x += 30) ctx.lineTo(sx(x), sy(w.y - 2 - 3 * Math.sin(x * 0.05)));
    ctx.stroke();
    const nSp = Math.max(4, Math.round((w.x1 - w.x0) / 160));
    for (let i = 0; i < nSp; i++) {
      if (Math.sin(now * 17 + i * 7.1) < -0.3) continue;
      const seg = (w.x1 - w.x0 - 60) / nSp, x = w.x0 + 50 + seg * i + ((Math.sin(now * 2.1 + i * 2.7) + 1) / 2) * seg;
      const glow = ctx.createRadialGradient(sx(x), sy(w.y - 4), 0, sx(x), sy(w.y - 4), 22 * s);
      glow.addColorStop(0, 'rgba(200,235,255,.55)'); glow.addColorStop(1, 'rgba(200,235,255,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx(x), sy(w.y - 4), 22 * s, 0, 7); ctx.fill();
      ctx.strokeStyle = i % 2 ? '#fff6c8' : '#bfe6ff'; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.moveTo(sx(x), sy(w.y - 2));
      for (let j = 1; j < 5; j++) ctx.lineTo(sx(x + (Math.random() - 0.5) * 22), sy(w.y - 2 - j * 7));
      ctx.stroke();
    }
  }
  if (g.c.kit) for (const q of g.c.glass || []) fillTile('glass', q.x0, 2, q.x1 - q.x0, 6, 140, q.x0, 2, 'repeat-x');
  ctx.fillStyle = 'rgba(220,235,245,.75)';
  for (const q of g.c.glass || []) for (let x = q.x0 + 6; x < q.x1; x += 17) { const tw = Math.sin(now * 2 + x) > 0.6; ctx.fillRect(sx(x), sy(6 + (x % 3)), (tw ? 4 : 2) * s, (tw ? 2 : 1.5) * s); }
}
function drawLevers() {
  for (const q of g.levers || []) {
    const X = sx(q.x), Y = sy(q.y + 22), k = Math.max(0.8, s);
    if (q.kind === 'door' && g.c.kit && KIT.img('lab-doors')) { const im = KIT.img('lab-doors'), hh = 88, ww = (hh * im.width) / im.height; ctx.drawImage(im, X - (ww / 2) * s, Y - hh * s, ww * s, hh * s); continue; }
    if (q.kind === 'door') {
      const k = s;   // (true size: it's part of the building)
      // Double doors, chained shut, a padlock on the chain.
      ctx.fillStyle = '#4b3b31'; ctx.fillRect(X - 34 * k, Y - 56 * k, 68 * k, 56 * k);
      ctx.strokeStyle = '#2c231d'; ctx.lineWidth = 2 * k; ctx.strokeRect(X - 34 * k, Y - 56 * k, 68 * k, 56 * k); ctx.beginPath(); ctx.moveTo(X, Y - 56 * k); ctx.lineTo(X, Y); ctx.stroke();
      ctx.strokeStyle = '#9aa0a6'; ctx.lineWidth = 2.5 * k; ctx.beginPath(); ctx.moveTo(X - 26 * k, Y - 36 * k); ctx.lineTo(X + 26 * k, Y - 24 * k); ctx.moveTo(X - 26 * k, Y - 24 * k); ctx.lineTo(X + 26 * k, Y - 36 * k); ctx.stroke();
      ctx.fillStyle = '#c9a54a'; ctx.fillRect(X - 5 * k, Y - 32 * k, 10 * k, 9 * k);
      continue;
    }
    ctx.fillStyle = '#4a4f57'; ctx.fillRect(X - 3 * k, Y - 30 * k, 6 * k, 30 * k);
    ctx.save(); ctx.translate(X, Y - 26 * k); ctx.rotate(q.on ? 0.9 : -0.9);
    ctx.fillStyle = '#c9b48a'; ctx.fillRect(-2 * k, -18 * k, 4 * k, 18 * k); ctx.restore();
    ctx.fillStyle = q.on ? '#7fd28a' : '#d9785e'; ctx.beginPath(); ctx.arc(X, Y - 32 * k, 3 * k, 0, 7); ctx.fill();
  }
}
// Shots: short bright bolts.
function drawShots() {
  ctx.lineCap = 'round';
  for (const q of g.shots) {
    ctx.strokeStyle = 'rgba(255,120,80,.35)'; ctx.lineWidth = Math.max(3, 7 * s);
    ctx.beginPath(); ctx.moveTo(sx(q.x - q.vx * 0.05), sy(q.y - q.vy * 0.05)); ctx.lineTo(sx(q.x), sy(q.y)); ctx.stroke();
    ctx.strokeStyle = '#ffe2c0'; ctx.lineWidth = Math.max(1.5, 3 * s);
    ctx.beginPath(); ctx.moveTo(sx(q.x - q.vx * 0.025), sy(q.y - q.vy * 0.025)); ctx.lineTo(sx(q.x), sy(q.y)); ctx.stroke();
  }
  ctx.lineCap = 'butt';
}
// Noise: a ring that spreads to how far the sound carries (drones inside it come to look).
function drawNoises() {
  for (const n of g.noises) {
    const age = g.t - n.t;
    if (age > 0.7 || age < 0) continue;
    const k = age / 0.7;
    ctx.strokeStyle = `rgba(255,248,236,${0.55 * (1 - k)})`; ctx.lineWidth = Math.max(1.5, 3 * s * (1 - k));
    ctx.beginPath(); ctx.arc(sx(n.x), sy(n.y), n.r * s * (0.25 + 0.75 * Math.sqrt(k)), 0, 7); ctx.stroke();
  }
}
// Heat: her health. Swimming drains it; roofs warm her back up.
function drawHeat(now) {
  if (!g.c.water) return;
  const h = g.hero, k = Math.max(0, Math.min(1, h.heat ?? 1));
  const x = 16, y = 62, w = 110, hh = 9;
  ctx.fillStyle = 'rgba(24,30,38,.55)'; ctx.fillRect(x - 2, y - 2, w + 4, hh + 4);
  const low = k < 0.35 && h.state === 'swim';
  ctx.fillStyle = k > 0.5 ? '#e8a04a' : k > 0.25 ? '#d77b47' : (low && Math.sin(now * 10) > 0 ? '#9fc4dc' : '#c95a44');
  ctx.fillRect(x, y, w * k, hh);
  // Health: a thinner bar under it. Empty heat eats it (it flashes); full heat and calm, it creeps back (a soft pulse).
  const hp = Math.max(0, Math.min(1, h.health ?? 1)), hy = y + hh + 4, hph = 5;
  ctx.fillStyle = 'rgba(24,30,38,.55)'; ctx.fillRect(x - 2, hy - 1, w + 4, hph + 2);
  ctx.fillStyle = h.freezing && Math.sin(now * 12) > 0 ? '#f0e6e6' : h.healing ? `rgba(226,92,98,${0.8 + 0.2 * Math.sin(now * 3)})` : '#c9474f';
  ctx.fillRect(x, hy, w * hp, hph);
  ctx.fillStyle = 'rgba(255,248,236,.85)'; ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText((h.state === 'swim' ? 'heat · cold water' : h.soaked ? 'heat · soaked' : 'heat') + (h.freezing ? ' · freezing' : h.healing ? ' · health mending' : ''), x, hy + hph + 12);
  if ((g.finds || []).length) { ctx.fillStyle = 'rgba(255,236,190,.95)'; ctx.fillText(`found ${g.finds.filter((q) => q.got).length}/${g.finds.length}`, x + w + 10, y + hh - 1); }
}
// ?boxes: what she actually stands on, climbs and hooks, outlined over the art. Red: a platform (its top
// edge bright: where she stands); cyan: a block; yellow: something hookable; green: a ladder.
function drawBoxOutlines() {
  ctx.save(); ctx.lineWidth = 1.5;
  for (const b of g.boxes) {
    if (b.broken || sx(b.x1) < 0 || sx(b.x0) > W) continue;
    const y1 = Math.min(b.y1, g.waterY + 40);
    ctx.strokeStyle = b.kind === 'ladder' ? '#3f6' : b.kind === 'branch' || b.kind === 'canopy' || b.kind === 'pole' || b.kind === 'flagpole' ? '#ff0' : b.plat ? 'rgba(255,70,70,.9)' : 'rgba(80,220,255,.9)';
    ctx.strokeRect(sx(b.x0), sy(b.y0), (b.x1 - b.x0) * s, (y1 - b.y0) * s);
    if (b.plat) { ctx.strokeStyle = '#ff3'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx(b.x0), sy(b.y0)); ctx.lineTo(sx(b.x1), sy(b.y0)); ctx.stroke(); ctx.lineWidth = 1.5; }
  }
  ctx.restore();
}
function draw(now, dt) {
  if (g.c.kit) KIT.load(g.c.kit, BUILD);   // the level's painted pieces (each box keeps its blockout look until its piece arrives)
  frameNo += 1;
  if (frameNo % 90 === 0) for (const [k, f] of facades) if (frameNo - f.used > 180) facades.delete(k);   // forget fronts long off screen
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawSky(now);
  drawBacks();
  for (const b of g.boxes) if (!(b.plat && b.plat.float)) drawBox(b);
  for (const b of g.boxes) if (b.block && b.block.glide) drawPennant(b, now);
  for (const d of g.c.blocks || []) if (d.deco) rect(d.x, d.y, d.w, d.h, COL.blockEdge);   // scenery (tank legs)
  drawSurvivor(now);
  drawScenes(now);
  drawFinds(now);
  drawFriend(now, dt);
  drawItems(now);
  drawLevers();
  drawStreet(now);
  drawTalk(now);
  drawRope();
  drawHero(dt);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawParasol(dt);
  for (const b of g.boxes) if (b.plat && b.plat.float) drawBox(b);
  drawWater(now);
  drawDryGround();
  drawLabels();
  drawDrones(now);
  drawShots();
  drawNoises();
  drawMarks(now);
  drawAhead(now);
  if (params.has('boxes')) drawBoxOutlines();   // ?boxes: every surface's real outline over the art (for checking the art against it)
  // HUD
  drawHeat(now);
  $('surge').classList.toggle('on', !!g.surge.active);
  const air = $('air'), h = g.hero;
  if (h.under || h.air < S.P.breath - 0.4) {
    const n = Math.ceil(S.P.breath), left = Math.ceil(Math.max(0, h.air));
    if (air.childElementCount !== n) air.innerHTML = '<i></i>'.repeat(n);
    [...air.children].forEach((c, i) => c.classList.toggle('gone', i >= left));
    air.style.display = 'flex';
  } else air.style.display = 'none';
  // A small readout (always on while we're testing rooms): what the game
  // thinks she's doing and what the d-pad is sending, so recordings show it.
  ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '11px monospace';
  const w = h.wall;
  const sec = (g.c.sections || []).filter(([x]) => h.x >= x).pop();
  const clock = `${Math.floor(g.t / 60)}:${String(Math.floor(g.t % 60)).padStart(2, '0')}`;
  ctx.fillText(`${sec ? `${clock} · ${sec[1]} · ` : ''}${h.state}${h.crouch ? ' low' : ''}${w ? (w.facade ? ' front' : w.post ? ' pole' : ' edge') : ''} · pad ${g.dir || 0},${g.vdir || 0} · x ${h.x | 0} y ${h.y | 0}${debug ? ` · ${fps.toFixed(0)} fps · water ${g.waterY | 0}` : ''}`, 8, H - 8);
}

function handleEvents(now) {
  const h = g.hero;
  for (const ev of g.events) {
    happened.add(ev);
    if (ev === 'clink' && g.clinkAt) marks.push({ type: 'x', x: g.clinkAt.x, y: g.clinkAt.y, t: now, life: 0.7 });
    if (ev === 'snap') marks.push({ type: 'snap', x: h.x, y: h.y - 60, t: now, life: 0.9 });
    if (ev === 'splash' || ev === 'leap') Snd.splash(0.6);
    if (ev === 'yank') { Snd.splash(0.9); buzz([20, 30, 20]); }
    if (ev === 'surge' || ev === 'drown' || ev === 'caught') buzz(ev === 'surge' ? [30, 60, 30] : 80);
    if (ev === 'slide') Snd.splash(0.25);
    if (ev === 'friend') { buzz([20, 40, 20]); const t = (g.c.talks || []).find((q) => q.on === 'friend'); if (t) startTalk(t); else marks.push({ type: 'found', text: 'she follows you', x: h.x, y: h.y - 70, t: now, life: 1.8 }); }
    if (ev === 'boost') { buzz(30); talkHint = null; if (talk && talk.def.hintUntil === 'boost') talk.def = { ...talk.def, hint: null }; }
    if (ev === 'ladderdown') marks.push({ type: 'found', text: 'you lower the ladder', x: h.x, y: h.y - 70, t: now, life: 1.6 });
    if (ev === 'rope') marks.push({ type: 'found', text: 'you drop a rope', x: h.x, y: h.y - 70, t: now, life: 1.6 });
    if (ev === 'engine') { const t = (g.c.talks || []).find((q) => q.id === 'engine'); if (t && !talked.has('engine')) startTalk(t); else afterTalk('engine1'); }
    if (ev === 'cantaken') buzz(10);
    if (ev === 'alarm') { buzz([60, 60, 60]); marks.push({ type: 'found', text: 'car alarm!', x: h.x, y: h.y - 70, t: now, life: 1.6 }); }
    if (ev === 'item') { buzz([15, 30]); marks.push({ type: 'found', text: 'the truck key', x: h.x, y: h.y - 60, t: now, life: 1.6 }); }
    if (ev === 'locked') marks.push({ type: 'found', text: g.lockedMsg || 'locked', x: h.x, y: h.y - 60, t: now, life: 1.6 });
    if (ev === 'lever') { buzz([30, 40, 30]); marks.push({ type: 'found', text: 'the ladder went up', x: h.x, y: h.y - 60, t: now, life: 2 }); }
    if (ev === 'found') { buzz([15, 40, 25]); marks.push({ type: 'found', x: h.x, y: h.y - 60, t: now, life: 1.2 }); }
    if (ev === 'spent') marks.push({ type: 'x', x: h.x, y: h.y - 50, t: now, life: 0.5 });   // one hook: not ready until she touches something
    if (ev === 'stun') { Snd.splash(0.4); buzz([15, 20, 15]); }
    if (ev === 'numb' || ev === 'down') buzz(80);
    if (ev === 'shock') { buzz([20, 20, 60]); marks.push({ type: 'found', text: 'live wire', x: h.x, y: h.y - 60, t: now, life: 1.4 }); }
    if (ev === 'hit') { buzz(40); $('flash').style.opacity = '.45'; setTimeout(() => { $('flash').style.opacity = '0'; }, 140); }
    if (ev === 'caught' || ev === 'drown' || ev === 'numb' || ev === 'down' || ev === 'shock') { $('flash').style.opacity = '1'; setTimeout(() => { $('flash').style.opacity = '0'; }, 500); }
    if (ev === 'rescued') setTimeout(() => {
      const f = g.finds || [];
      $('card').querySelector('span').textContent = (g.c.endText || 'Room done.') + (f.length ? ` Found ${f.filter((q) => q.got).length} of ${f.length}.` : '') + (g.drones.length && !g.seen ? ' ★ Undetected: no drone ever had you.' : '');
      $('card').style.display = 'flex';
    }, 700);
  }
  g.events.length = 0;
}
const buzz = (p) => { try { navigator.vibrate?.(p); } catch (e) { /* none */ } };

// ---------- talk ----------
// Spoken lines, projected onto the walls behind the speakers (Law writes every line; an empty slot shows
// a placeholder). A locking talk holds her still and closes the camera in; a tap shows the rest of a
// line, or the next one. A talk's control hint stays up until the move it teaches is done.
let talk = null, talkHint = null;
const talked = new Set(), happened = new Set();   // (events seen: a hint for a move already done never shows)
function startTalk(t) {
  if (!t || talked.has(t.id)) return;
  talked.add(t.id); talk = { def: t, i: 0, lineT: 0 };
  if (t.lock) { padX = 0; padY = 0; keyX = 0; keyY = 0; S.setPad(g, 0, 0); g.hold = true; if (g.friend) g.hero.face = Math.sign(g.friend.x - g.hero.x) || 1; }
}
const lineText = (t, i) => t.lines[i].text ?? `( ${t.id}: ${t.lines[i].who === 'hero' ? 'her' : 'his'} line ${i + 1} )`;
const lineShown = (txt) => txt.length / 28;
function nextLine() {
  if (!talk) return;
  const txt = lineText(talk.def, talk.i);
  if (talk.lineT < lineShown(txt)) { talk.lineT = lineShown(txt); return; }
  talk.i += 1; talk.lineT = 0;
  if (talk.i >= talk.def.lines.length) { if (talk.def.hint && !happened.has(talk.def.hintUntil)) talkHint = talk.def.hint; const then = talk.def.then; talk = null; if (then) afterTalk(then); }
}
function stepTalk(dt) {
  for (const q of g.c.hints || []) if (q.delay && g.hero.x > q.x0 && g.hero.x < q.x1) q.waitT = (q.waitT || 0) + dt;   // time spent near a waiting hint
  if (!talk) {
    g.hold = false;
    const f = g.friend;
    for (const t of g.c.talks || []) if (t.near != null && !talked.has(t.id) && f && f.state === 'following' && Math.abs(g.hero.x - t.near) < 260 && Math.abs(f.x - t.near) < 300) startTalk(t);
    return;
  }
  talk.lineT += dt;
  const txt = lineText(talk.def, talk.i);
  if (talk.lineT > lineShown(txt) + 1.8 + txt.length * 0.03) nextLine();
  if (talk && talk.def.lock) S.setPad(g, 0, 0);
  g.hold = talkLocked();
}
const talkLocked = () => !!(talk && talk.def.lock);
// The boat's engine, close up (engine.js): after his first lines the plug and the primer; after his next, the cord.
const ENGINE_HINTS = { plug: 'rub the grime off', prime: 'press the bulb until it fills', pull: 'grab the handle: one long, hard pull' };
function startEngine(stages, after) {
  g.mini = { stages };
  runEngine($('mini'), stages, { buzz, hint: ENGINE_HINTS, onDone: () => { g.mini = null; after(); } });
}
function afterTalk(then) {
  const talkOr = (id, fallback) => { const t = (g.c.talks || []).find((q) => q.id === id); if (t && !talked.has(id)) startTalk(t); else fallback(); };
  if (then === 'engine1') startEngine(['plug', 'prime'], () => talkOr('pull', () => afterTalk('engine2')));
  else if (then === 'engine2') startEngine(['pull'], () => {
    if (g.c.boatTest) { g.miniCool = true; g.engineOn = false; talked.delete('engine'); talked.delete('pull'); return; }   // (test room: go again)
    g.rescued = true; g.events.push('rescued'); handleEvents(performance.now() / 1000);   // (handled now: the world was held while the engine ran)
  });
}
function drawTalk(now) {
  const words = [];
  if (talk) {
    const t = talk.def, l = t.lines[talk.i], txt = lineText(t, talk.i);
    const who = l.who === 'hero' ? g.hero : g.friend;
    const n = Math.min(txt.length, Math.floor(talk.lineT * 28));
    const fade = Math.min(1, talk.lineT * 4);
    words.push({ txt: txt.slice(0, n), x: who.x, y: (l.who === 'hero' ? who.y - S.P.halfH : who.y - 52) - 46, col: l.who === 'hero' ? '246,231,201' : '205,228,234', a: fade, size: 13 });
  }
  for (const q of g.c.hints || []) {
    if (q.until && happened.has(q.until)) continue;
    if (q.delay && !((q.waitT || 0) >= q.delay)) continue;   // (a hint that waits: only after she's spent that long here)
    const hx = g.hero.x, a = Math.min(1, (hx - q.x0) / 200, (q.x1 - hx) / 60) * (q.delay ? Math.min(1, (q.waitT - q.delay) / 1.5) : 1);
    if (a <= 0) continue;
    words.push({ txt: q.lines.join('\n'), x: q.at[0], y: q.at[1], col: '255,248,236', a, size: 12 });
  }
  if (talkHint) words.push({ txt: talkHint, x: g.hero.x, y: g.hero.y - 80, col: '255,248,236', a: 0.75, size: 9 });
  for (const w of words) {
    const px = Math.max(16, w.size * s);
    ctx.save();
    ctx.font = `italic 500 ${px}px Georgia, 'Times New Roman', serif`;
    // Wrap to a short column, as if thrown on the wall by a projector: slightly slanted, a soft glow, a faint flicker.
    const maxW = Math.max(240 * s, 380), lines = [];
    for (const para of w.txt.split('\n')) {
      let cur = '';
      for (const word of para.split(' ')) { const tryL = cur ? cur + ' ' + word : word; if (ctx.measureText(tryL).width > maxW && cur) { lines.push(cur); cur = word; } else cur = tryL; }
      if (cur) lines.push(cur);
    }
    const X = sx(w.x), Y = sy(w.y) - (lines.length - 1) * px * 1.25;
    ctx.translate(X, Y); ctx.transform(1, 0, -0.1, 1, 0, 0);
    ctx.textAlign = 'center';
    const flick = 0.9 + 0.06 * Math.sin(now * 31) + 0.04 * Math.sin(now * 7.3);
    ctx.shadowColor = `rgba(${w.col},.55)`; ctx.shadowBlur = px * 0.6;
    ctx.fillStyle = `rgba(${w.col},${(0.85 * w.a * flick).toFixed(3)})`;
    lines.forEach((ln, i) => ctx.fillText(ln, 0, i * px * 1.25));
    ctx.restore();
  }
}

// ---------- input ----------
let padX = 0, padY = 0, keyX = 0, keyY = 0, padWalk = false, keyWalk = false;   // (walk: the pad's inner arrows, or hold C)
const pushPad = () => S.setPad(g, padX || keyX, padY || keyY);
function toGame(e) { return turned ? { x: e.clientY, y: window.innerWidth - e.clientX } : { x: e.clientX, y: e.clientY }; }
function holdButton(el, down, up, move) {
  let id = null;
  el.addEventListener('pointerdown', (e) => { if (id !== null) return; id = e.pointerId; el.setPointerCapture(id); el.classList.add('on'); down(e); hideHint(); });
  if (move) el.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; el.classList.remove('on'); up(e); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
}
function padFrom(e) {
  if (talkLocked()) { if (e.type === 'pointerdown') nextLine(); return; }
  const r = $('pad').getBoundingClientRect();
  const c = toGame({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }), p = toGame(e);
  const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
  let x = 0, y = 0;
  if (d > 14) { if (Math.abs(dx) / d > 0.38) x = Math.sign(dx); if (Math.abs(dy) / d > 0.38) y = Math.sign(dy); }
  // Inside the ring (the single chevrons) she walks; out past it (the double chevrons) she runs.
  const R = Math.abs(toGame({ clientX: r.left + r.width, clientY: r.top + r.height / 2 }).x - c.x) || r.width / 2;
  const walk = !!x && Math.abs(dx) < R * 0.5;
  if (x && padWalk && !walk) buzz(8);   // crossing out into a run: a tick under the thumb
  padWalk = walk; S.setWalk(g, padWalk || keyWalk);
  if (x !== padX || y !== padY) { padX = x; padY = y; pushPad(); }
  for (const [id, on] of [['padL', x < 0 && !walk], ['padR', x > 0 && !walk], ['padLw', x < 0 && walk], ['padRw', x > 0 && walk], ['padU', y < 0], ['padD', y > 0]]) $(id).classList.toggle('on', on);
}
holdButton($('pad'), padFrom, () => { padX = 0; padY = 0; padWalk = false; S.setWalk(g, keyWalk); pushPad(); for (const id of ['padL', 'padR', 'padLw', 'padRw', 'padU', 'padD']) $(id).classList.remove('on'); }, padFrom);
let hookPointer = null;
canvas.addEventListener('pointerdown', (e) => {
  if (talkLocked()) { nextLine(); return; }
  const p = toGame(e);
  const wx = (p.x - W / 2) / s + cam.x, wy = (p.y - H / 2) / s + cam.y;
  hookPointer = e.pointerId; canvas.setPointerCapture(e.pointerId);
  S.shootAt(g, wx, wy);
  if (!g.events.includes('clink')) marks.push({ type: 'ring', x: wx, y: wy, t: performance.now() / 1000, life: 0.45 });
  hideHint();
});
const liftHook = (e) => { if (e.pointerId !== hookPointer) return; hookPointer = null; S.hookUp(g); };
canvas.addEventListener('pointerup', liftHook); canvas.addEventListener('pointercancel', liftHook);
holdButton($('jump'), () => (talkLocked() ? nextLine() : S.jump(g)), () => S.jumpUp(g));
const keys = { left: false, right: false, up: false, down: false };
const keyMap = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down' };
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (talkLocked()) { nextLine(); e.preventDefault(); return; }
  const k = e.key;
  if (keyMap[k]) keys[keyMap[k]] = true;
  else if (k === 'z' || k === 'Shift') S.hookDown(g);
  else if (k === 'c') { keyWalk = true; S.setWalk(g, true); }
  else if (k === ' ' || k === 'x') S.jump(g);
  else return;
  e.preventDefault(); keyX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); keyY = (keys.down ? 1 : 0) - (keys.up ? 1 : 0); pushPad(); hideHint();
});
window.addEventListener('keyup', (e) => {
  const k = e.key;
  if (keyMap[k]) keys[keyMap[k]] = false;
  else if (k === 'z' || k === 'Shift') S.hookUp(g);
  else if (k === 'c') { keyWalk = false; S.setWalk(g, padWalk); }
  else if (k === ' ' || k === 'x') S.jumpUp(g);
  keyX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); keyY = (keys.down ? 1 : 0) - (keys.up ? 1 : 0); pushPad();
});
$('full').onclick = async () => { try { await document.documentElement.requestFullscreen?.(); await screen.orientation?.lock?.('landscape'); } catch (e) { /* not supported */ } };
let hintTimer = setTimeout(() => {}, 0);
function hideHint() { clearTimeout(hintTimer); hintTimer = setTimeout(() => { $('hint').style.opacity = '0'; }, 4000); }
$('back').onclick = () => { location.href = '../'; };
// Pause: stops the game until tapped again (the room bar and buttons still work).
let userPaused = false;
$('pause').onclick = () => { userPaused = !userPaused; $('pause').textContent = userPaused ? '▶' : '❚❚'; $('paused').style.display = userPaused ? 'grid' : 'none'; };
// ⚙: the same tuning panel as the swing course (shared, saved on the phone).
let paused = false;
setupTune($, S, (p) => {
  paused = p;
  // Closing ⚙ keeps what was set, except the numbers this level softens (those stay the level's).
  if (!p && baseP) for (const k of Object.keys(S.P)) if (!(k in (g.c.tune || {}))) baseP[k] = S.P[k];
});
restart();   // (applies the level's own settings over the saved ones)
// Test rooms: a bar to jump between them; the end card goes to the next one.
// The bar at the top (for development): a level with sections shows them as checkpoints (tap one to jump
// there; it becomes her checkpoint); a small menu at the end switches rooms.
function roomBar() {
  const bar = $('rooms');
  if (!room) { bar.style.display = 'none'; return; }
  const secs = (g.c.sections || []).filter((q) => q[4]);
  const roomsMenu = `<select class="pick">${ROOM_ORDER.map((k) => `<option value="${k}" ${k === room ? 'selected' : ''}>${ROOMS[k]().name}</option>`).join('')}</select>`;
  bar.innerHTML = roomsMenu + secs.map((q, i) => `<button data-s="${i}" title="${q[1]}">${q[4]}</button>`).join('');
  bar.querySelectorAll('button[data-k]').forEach((b) => { b.onclick = () => go(b.dataset.k); });
  bar.querySelectorAll('button[data-s]').forEach((b) => { b.onclick = () => jumpTo(secs[+b.dataset.s]); });
  bar.querySelector('.pick').onchange = (e) => go(e.target.value);
  $('hint').textContent = g.c.hint || '';
  $('card').querySelector('span').textContent = g.c.endText || 'Room done.';
  $('again').textContent = 'Again';
}
function jumpTo(q) {
  const h = g.hero;
  Object.assign(h, { x: q[2], y: q[3] - S.P.halfH, vx: 0, vy: 0, state: 'ground', rope: null, hook: null, zip: null, wall: null, mantle: null, perch: null, crouch: false, slide: null, roll: null, parasol: false, heat: 1, spent: false, peakY: q[3] - S.P.halfH });
  h.checkpoint = { x: h.x, y: h.y, water: h.checkpoint.water };
  snapY = null; moveCamera(0, true);
  for (const b of $('rooms').querySelectorAll('button[data-s]')) b.classList.toggle('on', b.title === q[1]);
}
function go(k) { room = k; history.replaceState(null, '', `?room=${k}${debug ? '&debug' : ''}`); restart(); roomBar(); $('hint').style.opacity = '1'; hideHint(); }
$('restart').onclick = () => restart();
$('again').onclick = () => restart();
function restart() { talk = null; talkHint = null; talked.clear(); happened.clear(); parasolK = 0; const lvl = makeLevel(); baseP = baseP || { ...S.P }; Object.assign(S.P, baseP, lvl.tune || {}); g = S.createGame(lvl); anim = R.createAnimator(); h3 = H3.createState(); marks.length = 0; padX = 0; padY = 0; keyX = 0; keyY = 0; $('card').style.display = 'none'; snapY = null; s = sBase; moveCamera(0, true); }
// (No ▲ glow here: in front of a building she can almost always grab, so it said nothing.)

// ---------- loop ----------
const STEP = 1 / 120;
let last = performance.now(), acc = 0, fps = 60;
const recState = { plan: [], k: 0, n: 0 };
function physics() {
  while (acc >= STEP - 1e-9) {
    if (rec) while (recState.k < recState.plan.length && recState.plan[recState.k].i <= recState.n) { const p = recState.plan[recState.k++]; S[p.a](g, ...p.args); }
    S.step(g, STEP); recState.n += 1; acc -= STEP;
  }
}
function frame(t) {
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
  acc += dt;
  if (paused || userPaused || g.mini) acc = 0;   // (the engine mini-game holds the world still)
  physics();
  handleEvents(t / 1000);
  stepTalk(paused || userPaused || g.mini ? 0 : dt);
  moveCamera(dt);
  draw(t / 1000, dt);
  if (!rec) requestAnimationFrame(frame);
}
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => Snd.start(), { capture: true });
resize();
moveCamera(0, true);
// The build label always shows (top left), so Law can tell which version he's playing.
if (rec) $('hint').style.display = 'none';
roomBar();
if (!rec) requestAnimationFrame(frame);
else {
  let clock = 0;
  window.__rec = {
    load(plan, opts = {}) { restart(); if (opts.noDrones) g.drones = []; recState.plan = plan; recState.k = 0; recState.n = 0; acc = 0; last = clock; moveCamera(0, true); },
    frame(fpsOut = 30) { clock += 1000 / fpsOut; frame(clock); return { t: g.t, rescued: !!g.rescued, x: g.hero.x, y: g.hero.y }; },
    ready() { return rigReady(); },
  };
}
if (debug) window.__demo = { get g() { return g; }, S, cam, get fps() { return fps; } };
