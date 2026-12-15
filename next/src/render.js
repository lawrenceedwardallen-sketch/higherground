import { toolRingRadius, touchAim } from './input.js';
import { BLOCK_H, BLOCK_W, EMPTY, CHUNK_SIZE, GRASS, LOOSE, PACKED, STONE, WATER, DAMP, CLAY, MUD, SEALED, ADOBE, BRICK, CRACKED, FIRE, ASH, STEAM, BLOCK, RUBBLE, LIMESTONE, LIME, PASTE, MORTAR, SAND, GLASS, DOOR, PLATFORM } from './sim.js';

const PALETTE = {
  [LOOSE]: [156, 108, 64, 20],
  [PACKED]: [110, 75, 45, 14],
  [SEALED]: [110, 75, 45, 14],
  [GRASS]: [96, 142, 66, 16],
  [STONE]: [132, 129, 124, 18],
  [WATER]: [63, 151, 204, 8],
  // Wet states must read at a glance: damp is dark brown, clay is
  // terracotta, mud is a cool grey-brown.
  [DAMP]: [66, 42, 26, 10],
  [CLAY]: [196, 104, 60, 12],
  [MUD]: [78, 70, 68, 8],
  // Fire-era materials: sandy adobe, deep red brick, darker cracked brick.
  [ADOBE]: [206, 160, 104, 12],
  [BRICK]: [168, 64, 44, 10],
  [CRACKED]: [112, 58, 44, 22],
  [ASH]: [152, 148, 142, 14],
  // Stone era: pale dressed stone, grey broken rubble.
  [BLOCK]: [186, 178, 162, 7],
  [RUBBLE]: [128, 124, 118, 34],
  // Mortar and glass: cream limestone, white lime, grey paste, pale set
  // mortar, golden sand, and glass (blended with the sky behind it).
  [LIMESTONE]: [204, 196, 172, 16],
  [LIME]: [240, 238, 230, 8],
  [PASTE]: [152, 152, 148, 10],
  [MORTAR]: [212, 208, 196, 8],
  [SAND]: [226, 196, 136, 18],
  [GLASS]: [196, 232, 240, 4],
  [DOOR]: [132, 86, 48, 10],
  [PLATFORM]: [176, 128, 78, 10],
  [FIRE]: [255, 150, 40, 30],
  [STEAM]: [226, 232, 238, 6],
};

export function createRenderer(canvas) {
  const context = canvas.getContext('2d', { alpha: false });
  const worldCanvas = document.createElement('canvas');
  // Sky in the world image is transparent, so the sky and distant hills
  // drawn behind it show through.
  const worldContext = worldCanvas.getContext('2d');
  return {
    canvas,
    context,
    worldCanvas,
    worldContext,
    width: 0,
    height: 0,
    dpr: 1,
  };
}

export function resizeRenderer(renderer, width, height) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (renderer.width === width && renderer.height === height && renderer.dpr === dpr) return;
  renderer.width = width;
  renderer.height = height;
  renderer.dpr = dpr;
  renderer.canvas.width = Math.round(width * dpr);
  renderer.canvas.height = Math.round(height * dpr);
  renderer.worldContext.imageSmoothingEnabled = false;
}

function skyColor(worldY, surfaceY) {
  const t = Math.max(0, Math.min(1, worldY / Math.max(1, surfaceY)));
  return [157 + 88 * t, 192 + 33 * t, 220 - 36 * t];
}

// The world is painted at SUB pixels per cell. Each chunk's grid of
// materials is smoothed with two passes of EPX (a classic pixel-art
// upscaler that rounds corners and turns stair-steps into clean diagonals),
// then coloured with fine grain, water depth, a water surface line and a
// light rim on top edges. The simulation itself is unchanged.
export const SUB = 4;
const MARGIN = 2;
const WATER_SHALLOW = [70, 160, 210];
const WATER_DEEP = [26, 88, 142];
const WATER_SURFACE = [190, 230, 246];

// Scratch buffers reused between chunk paints (no garbage per paint).
const scratch = new Map();
function buffer(name, size) {
  let b = scratch.get(name);
  if (!b || b.length < size) { b = new Uint8Array(size); scratch.set(name, b); }
  return b;
}
const images = new Map();

function epx(src, w, h, name) {
  const w2 = w * 2;
  const out = buffer(name, w2 * h * 2);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const p = src[y * w + x];
      const a = y > 0 ? src[(y - 1) * w + x] : p;
      const b = x + 1 < w ? src[y * w + x + 1] : p;
      const c = x > 0 ? src[y * w + x - 1] : p;
      const d = y + 1 < h ? src[(y + 1) * w + x] : p;
      const o = (y * 2) * w2 + x * 2;
      out[o] = (c === a && c !== d && a !== b) ? a : p;
      out[o + 1] = (a === b && a !== c && b !== d) ? b : p;
      out[o + w2] = (d === c && d !== b && c !== a) ? c : p;
      out[o + w2 + 1] = (b === d && b !== a && d !== c) ? d : p;
    }
  }
  return out;
}

// Cheap, stable noise for fine grain texture.
function grain(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) & 255) / 127.5 - 1;
}

function waterDepth(world, x, y) {
  let depth = 0;
  for (let yy = y - 1; yy >= 0 && depth < 20 && world.cells[yy * world.width + x] === WATER; yy -= 1) depth += 1;
  return depth;
}

function paintChunk(renderer, world, chunkX, chunkY) {
  const startX = chunkX * CHUNK_SIZE;
  const startY = chunkY * CHUNK_SIZE;
  const cw = Math.min(CHUNK_SIZE, world.width - startX);
  const ch = Math.min(CHUNK_SIZE, world.height - startY);
  const gw = cw + MARGIN * 2;
  const gh = ch + MARGIN * 2;
  const grid = buffer('grid', gw * gh);
  for (let j = 0; j < gh; j += 1) {
    const y = Math.max(0, Math.min(world.height - 1, startY - MARGIN + j));
    for (let i = 0; i < gw; i += 1) {
      const x = Math.max(0, Math.min(world.width - 1, startX - MARGIN + i));
      grid[j * gw + i] = world.cells[y * world.width + x];
    }
  }
  const fine = epx(epx(grid, gw, gh, 'x2'), gw * 2, gh * 2, 'x4');
  const fw = gw * SUB;
  const off = MARGIN * SUB;

  // Water depth per cell column, for shading.
  const depth = buffer('depth', cw * ch);
  depth.fill(0, 0, cw * ch);
  for (let x = 0; x < cw; x += 1) {
    let d = waterDepth(world, startX + x, startY);
    for (let y = 0; y < ch; y += 1) {
      if (world.cells[(startY + y) * world.width + startX + x] === WATER) { depth[y * cw + x] = d; d += 1; }
      else d = 0;
    }
  }

  const pw = cw * SUB;
  const ph = ch * SUB;
  const key = pw + 'x' + ph;
  let image = images.get(key);
  if (!image) { image = renderer.worldContext.createImageData(pw, ph); images.set(key, image); }
  const px = image.data;
  for (let sy = 0; sy < ph; sy += 1) {
    const worldY = startY + sy / SUB;
    const cellY = startY + (sy >> 2);
    const sky = skyColor(worldY, world.surfaceY);
    const dark = 1.12 - 0.38 * (worldY / world.height);
    const row = (sy + off) * fw + off;
    for (let sx = 0; sx < pw; sx += 1) {
      const m = fine[row + sx];
      const o = (sy * pw + sx) * 4;
      let r; let g; let b;
      let alpha = 255;
      const backWall = m === EMPTY ? world.back[cellY * world.width + Math.min(world.width - 1, startX + (sx >> 2))] : 0;
      if (backWall) {
        // A back wall: the material's colour, darkened and flattened, with
        // its own pattern, so rooms read as indoors.
        const pal = PALETTE[backWall] || PALETTE[BRICK];
        const gx = startX * SUB + sx;
        const gy = startY * SUB + sy;
        const n = grain(gx >> 1, gy >> 1) * 6;
        r = pal[0] * 0.52 + n; g = pal[1] * 0.52 + n; b = pal[2] * 0.55 + n;
        if (backWall === PLATFORM || backWall === DOOR) {
          if (gx % 12 === 0) { r *= 0.75; g *= 0.75; b *= 0.75; }
        } else if (gy % 8 === 0 || (gx + (Math.floor(gy / 8) % 2) * 8) % 16 === 0) { r *= 0.8; g *= 0.8; b *= 0.8; }
      } else if (m === EMPTY) {
        const cellX = Math.min(world.width - 1, startX + (sx >> 2));
        const below = cellY - world.groundTop[cellX];
        if (below > 0) {
          // A hole in the ground: dark earth behind it, darker deeper down,
          // with a faint texture so caves read as caves.
          const k = Math.min(1, below / 60);
          const n = grain((startX * SUB + sx) >> 1, (startY * SUB + sy) >> 1) * 5;
          r = 74 - 34 * k + n; g = 52 - 24 * k + n; b = 34 - 14 * k + n;
          // Lighter just under the opening, like light spilling in.
          if (below < 4) { const lift = (4 - below) * 6; r += lift; g += lift; b += lift * 0.7; }
        } else {
          alpha = 0;
          [r, g, b] = sky;
        }
      } else if (m === WATER) {
        const cell = (sy >> 2) * cw + (sx >> 2);
        const t = Math.min(1, depth[cell] / 20);
        if (fine[row + sx - fw] === EMPTY || fine[row + sx - fw * 2] === EMPTY) {
          [r, g, b] = WATER_SURFACE;
        } else {
          const n = grain(startX * SUB + sx, startY * SUB + sy) * 3;
          r = WATER_SHALLOW[0] + (WATER_DEEP[0] - WATER_SHALLOW[0]) * t + n;
          g = WATER_SHALLOW[1] + (WATER_DEEP[1] - WATER_SHALLOW[1]) * t + n;
          b = WATER_SHALLOW[2] + (WATER_DEEP[2] - WATER_SHALLOW[2]) * t + n;
        }
      } else {
        const color = PALETTE[m] || PALETTE[PACKED];
        const cellX = startX + (sx >> 2);
        const coarse = (world.shade[cellY * world.width + Math.min(world.width - 1, cellX)] / 255 - 0.5) * 0.6;
        const v = (coarse + grain(startX * SUB + sx, startY * SUB + sy) * 0.9) * color[3];
        // A soft light on top edges: brighter where open air is just above.
        let lift = 1;
        if (fine[row + sx - fw] === EMPTY) lift = 1.22;
        else if (fine[row + sx - fw * 2] === EMPTY) lift = 1.1;
        r = (color[0] + v) * dark * lift;
        g = (color[1] + v) * dark * lift;
        b = (color[2] + v) * dark * lift;
        if (m === BRICK || m === CRACKED) {
          // Coursed brickwork: mortar lines every 2 cells, joints staggered.
          const gx = startX * SUB + sx;
          const gy = startY * SUB + sy;
          const course = Math.floor(gy / 8);
          if (gy % 8 === 0 || (gx + (course % 2) * 8) % 16 === 0) { r *= 0.7; g *= 0.7; b *= 0.72; }
          if (m === CRACKED && grain(gx * 3, gy * 7) > 0.82) { r *= 0.45; g *= 0.45; b *= 0.45; }
        }
        if (m === BLOCK) {
          // Dressed stone: a dark joint wherever this block meets another
          // (each block has its own shade), and a pale bevel just inside it.
          const cx = Math.min(world.width - 1, cellX);
          const own = world.shade[cellY * world.width + cx];
          const lx = sx & 3;
          const ly = sy & 3;
          const leftCell = cx > 0 ? cellY * world.width + cx - 1 : -1;
          const upCell = cellY > 0 ? (cellY - 1) * world.width + cx : -1;
          const jointLeft = lx === 0 && leftCell >= 0 && world.cells[leftCell] === BLOCK && world.shade[leftCell] !== own;
          const jointUp = ly === 0 && upCell >= 0 && world.cells[upCell] === BLOCK && world.shade[upCell] !== own;
          // Mortar-bound stone has pale mortar joints instead of dark gaps.
          const boundCell = world.bound[cellY * world.width + cx];
          if (jointLeft || jointUp) { if (boundCell) { r = 222; g = 218; b = 206; } else { r *= 0.62; g *= 0.62; b *= 0.64; } }
          else if ((lx === 1 && leftCell >= 0 && world.shade[leftCell] !== own) || (ly === 1 && upCell >= 0 && world.shade[upCell] !== own)) { r *= 1.08; g *= 1.08; b *= 1.08; }
        } else if (m === GLASS) {
          // See-through: mostly sky, with a cool tint and a glint line.
          r = sky[0] * 0.55 + r * 0.45; g = sky[1] * 0.55 + g * 0.45; b = sky[2] * 0.55 + b * 0.5;
          if (((startX * SUB + sx) + (startY * SUB + sy)) % 23 === 0) { r = 250; g = 254; b = 255; }
        } else if (m === BRICK && world.bound[cellY * world.width + Math.min(world.width - 1, cellX)]) {
          // Bound brick: lighten its mortar lines a little.
          const gx = startX * SUB + sx;
          const gy = startY * SUB + sy;
          if (gy % 8 === 0 || (gx + (Math.floor(gy / 8) % 2) * 8) % 16 === 0) { r = 214; g = 208; b = 194; }
        } else if (m === PLATFORM) {
          // Planks: a dark seam along the bottom of each course and a lighter
          // top edge, so it reads as boards you can walk on.
          const gy = (startY * SUB + sy) % 8;
          if (gy === 7) { r *= 0.55; g *= 0.55; b *= 0.55; }
          else if (gy === 0) { r *= 1.12; g *= 1.12; b *= 1.1; }
          if (((startX * SUB + sx + (Math.floor((startY * SUB + sy) / 8) * 13)) % 24) === 0) { r *= 0.7; g *= 0.7; b *= 0.7; }
        } else if (m === DOOR) {
          // Wooden planks: vertical boards with dark seams.
          if (((startX * SUB + sx) % 6) === 0) { r *= 0.6; g *= 0.6; b *= 0.6; }
        } else if (m === RUBBLE && grain(startX * SUB + sx >> 1, startY * SUB + sy >> 1) > 0.55) {
          r *= 0.72; g *= 0.72; b *= 0.72;
        }
        const hot = world.heat[cellY * world.width + Math.min(world.width - 1, cellX)];
        if (hot && m !== FIRE && m !== STEAM) {
          // Heated material glows: toward orange, then yellow-white.
          const k = Math.min(1, hot / 160);
          r = r + (255 - r) * k * 0.85;
          g = g + (150 + 80 * k - g) * k * 0.6;
          b = b * (1 - k * 0.7);
        }
      }
      px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = alpha;
    }
  }
  renderer.worldContext.putImageData(image, startX * SUB, startY * SUB);
}

// Repaint dirty chunks: only those on screen (others wait until scrolled
// to), spending at most PAINT_MS of each frame, so a storm that dirties
// dozens of chunks spreads the work over a few frames instead of stalling
// one, but a zoomed-out view still keeps up.
const PAINT_MS = 7;
let paintCursor = 0;
function paintDirtyChunks(renderer, world, view) {
  const w = world.width * SUB;
  const h = world.height * SUB;
  let all = false;
  if (renderer.worldCanvas.width !== w || renderer.worldCanvas.height !== h) {
    renderer.worldCanvas.width = w;
    renderer.worldCanvas.height = h;
    for (const chunk of world.chunks) chunk.dirty = true;
    all = true;
  }
  const cx0 = Math.max(0, Math.floor(view.x0 / CHUNK_SIZE) - 1);
  const cx1 = Math.min(world.chunkColumns - 1, Math.floor(view.x1 / CHUNK_SIZE) + 1);
  const cy0 = Math.max(0, Math.floor(view.y0 / CHUNK_SIZE) - 1);
  const cy1 = Math.min(world.chunkRows - 1, Math.floor(view.y1 / CHUNK_SIZE) + 1);
  const cols = cx1 - cx0 + 1;
  const total = cols * (cy1 - cy0 + 1);
  const started = performance.now();
  let over = false;
  for (let k = 0; k < total && (all || !over); k += 1) {
    const n = (paintCursor + k) % total;
    const chunkX = cx0 + (n % cols);
    const chunkY = cy0 + Math.floor(n / cols);
    const chunk = world.chunks[chunkY * world.chunkColumns + chunkX];
    if (!chunk.dirty) continue;
    chunk.dirty = false;
    paintChunk(renderer, world, chunkX, chunkY);
    if (!all && performance.now() - started > PAINT_MS) { over = true; paintCursor = (n + 1) % total; break; }
  }
  if (all) {
    for (let i = 0; i < world.chunks.length; i += 1) {
      if (!world.chunks[i].dirty) continue;
      world.chunks[i].dirty = false;
      paintChunk(renderer, world, i % world.chunkColumns, Math.floor(i / world.chunkColumns));
    }
  }
}

// Still water is simulated as still; life comes from the drawing. Along
// every water surface in view, soft highlights drift and the surface line
// rises and falls slightly, like a light breeze on a pond.
function drawWaterLife(renderer, world, camera, left, top, t) {
  const ctx = renderer.context;
  const s = camera.scale;
  const x0 = Math.max(0, Math.floor(left));
  const x1 = Math.min(world.width - 1, Math.ceil(left + renderer.width / s));
  const y0 = Math.max(1, Math.floor(top));
  const y1 = Math.min(world.height - 1, Math.ceil(top + renderer.height / s));
  for (let y = y0; y <= y1; y += 1) {
    const row = y * world.width;
    for (let x = x0; x <= x1; x += 1) {
      if (world.cells[row + x] !== WATER || world.cells[row - world.width + x] !== EMPTY) continue;
      const sx = (x - left) * s;
      const sy = (y - top) * s;
      const wave = Math.sin(t * 1.6 + x * 0.45) + 0.6 * Math.sin(t * 2.7 - x * 0.23);
      // The surface line bobs a little.
      ctx.fillStyle = 'rgba(205,236,248,' + (0.55 + 0.25 * wave / 1.6).toFixed(3) + ')';
      ctx.fillRect(sx, sy + wave * 0.45 * (s / 3), s + 0.5, Math.max(1, s * 0.35));
      // Drifting glints just under the surface.
      const glint = Math.sin(t * 0.9 - x * 0.7) * Math.sin(t * 1.3 + x * 0.17);
      if (glint > 0.55) {
        ctx.fillStyle = 'rgba(235,248,255,' + ((glint - 0.55) * 1.4).toFixed(3) + ')';
        ctx.fillRect(sx, sy + s * 0.9, s * 1.6, Math.max(1, s * 0.25));
      }
    }
  }
}

// Lost villagers: a puff of cloud, then a little angel (white robe, gold
// halo, flapping wings) that drifts up, swaying, and fades out.
const ANGEL_LIFE = 210;
function drawAngels(renderer, world, camera, left, top) {
  if (!world.angels || !world.angels.length) return;
  const ctx = renderer.context;
  const s = camera.scale;
  for (const a of world.angels) {
    const p = a.t / ANGEL_LIFE;
    const baseX = (a.x + 0.5 - left) * s;
    const baseY = (a.y + 1 - top) * s;
    // Puff.
    if (a.t < 24) {
      const k = a.t / 24;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.85 * (1 - k)).toFixed(3) + ')';
      for (let i = 0; i < 6; i += 1) {
        const ang = i * 1.05 + 0.3;
        const r = s * (1 + k * 2.2);
        ctx.beginPath();
        ctx.arc(baseX + Math.cos(ang) * r, baseY - s * 2 + Math.sin(ang) * r * 0.7, s * (0.9 + k * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (a.t < 10) continue;
    const rise = (a.t - 10) * 0.13 * s;
    const sway = Math.sin(a.t * 0.08) * s * 1.2;
    const x = baseX + sway;
    const y = baseY - rise;
    const alpha = Math.max(0, 1 - p * p);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    const flap = Math.sin(a.t * 0.35) * 0.35;
    // Wings.
    ctx.fillStyle = '#ffffff';
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * s * 0.45, -s * 2.3);
      ctx.rotate(side * (0.5 + flap));
      ctx.beginPath();
      ctx.ellipse(side * s * 0.6, 0, s * 0.75, s * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Robe.
    ctx.fillStyle = '#fbf7ee';
    ctx.beginPath();
    ctx.moveTo(-s * 0.7, -s * 0.4);
    ctx.lineTo(-s * 0.35, -s * 2.6);
    ctx.quadraticCurveTo(0, -s * 2.9, s * 0.35, -s * 2.6);
    ctx.lineTo(s * 0.7, -s * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(180,170,150,.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Head.
    const headY = -s * 3.3;
    ctx.fillStyle = SKINS[a.look % SKINS.length];
    ctx.beginPath();
    ctx.arc(0, headY, s * 0.72, 0, Math.PI * 2);
    ctx.fill();
    // Closed, happy eyes.
    ctx.strokeStyle = '#1b130d';
    ctx.lineWidth = Math.max(0.8, s * 0.12);
    ctx.beginPath();
    ctx.arc(s * 0.25 * a.dir, headY, s * 0.14, Math.PI * 0.1, Math.PI * 0.9);
    ctx.stroke();
    // Halo.
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = Math.max(1.2, s * 0.22);
    ctx.beginPath();
    ctx.ellipse(0, headY - s * 1.05, s * 0.6, s * 0.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

const TUNICS = ['#d9a441', '#3f8f86', '#b5533c', '#efe3c8', '#6c7fb8', '#8f5b9c'];
const SKINS = ['#f1c9a5', '#d6a07a', '#a8714d', '#7a4d32', '#e8b48c', '#c08a62'];
const HAIR = ['#2b1d14', '#5b3a22', '#c9a15a', '#1c1c1c', '#8a4a2a', '#e8e0d0'];

// Villagers: little round-headed figures about BODY cells tall.
function drawVillagers(renderer, world, camera, left, top, t) {
  if (!world.villagers) return;
  const ctx = renderer.context;
  const s = camera.scale;
  for (const v of world.villagers) {
    const fx = (v.fx + 0.5 - left) * s;
    const fy = (v.y + 1 - top) * s;
    if (fx < -20 || fx > renderer.width + 20 || fy < -40 || fy > renderer.height + 40) continue;
    const look = v.look;
    const walking = (v.state === 'walk' || (v.state === 'fall' && v.fallen <= 3)) && v.pause === 0;
    const swing = walking ? Math.sin(v.phase * 0.35) : 0;
    const bob = walking ? Math.abs(Math.sin(v.phase * 0.35)) * s * 0.12 : 0;
    const legH = s * 1.1;
    const bodyH = s * 1.5;
    const headR = s * 0.72;
    const hipY = fy - legH;
    ctx.save();
    ctx.translate(fx, -bob);
    ctx.scale(v.dir, 1);
    ctx.lineCap = 'round';
    if (v.state !== 'swim') {
      // Legs.
      ctx.strokeStyle = '#3a2a1e';
      ctx.lineWidth = Math.max(1.2, s * 0.32);
      ctx.beginPath();
      ctx.moveTo(-s * 0.2, hipY);
      ctx.lineTo(-s * 0.2 + swing * s * 0.45, fy);
      ctx.moveTo(s * 0.2, hipY);
      ctx.lineTo(s * 0.2 - swing * s * 0.45, fy);
      ctx.stroke();
    }
    // Tunic.
    const bodyTop = hipY - bodyH;
    ctx.fillStyle = TUNICS[look % TUNICS.length];
    ctx.beginPath();
    ctx.moveTo(-s * 0.55, hipY + s * 0.1);
    ctx.lineTo(-s * 0.4, bodyTop + s * 0.2);
    ctx.quadraticCurveTo(0, bodyTop - s * 0.1, s * 0.4, bodyTop + s * 0.2);
    ctx.lineTo(s * 0.55, hipY + s * 0.1);
    ctx.closePath();
    ctx.fill();
    // Arms: up when falling or swimming, swinging when walking.
    ctx.strokeStyle = SKINS[look % SKINS.length];
    ctx.lineWidth = Math.max(1, s * 0.26);
    ctx.beginPath();
    const shoulderY = bodyTop + s * 0.35;
    if ((v.state === 'fall' && v.fallen > 3) || v.state === 'swim' || v.state === 'dig') {
      const wave = Math.sin(t * 12 + v.phase) * s * 0.2;
      ctx.moveTo(-s * 0.35, shoulderY); ctx.lineTo(-s * 0.75, shoulderY - s * 0.8 + wave);
      ctx.moveTo(s * 0.35, shoulderY); ctx.lineTo(s * 0.75, shoulderY - s * 0.8 - wave);
    } else {
      ctx.moveTo(s * 0.3, shoulderY); ctx.lineTo(s * 0.45 - swing * s * 0.35, shoulderY + s * 0.9);
    }
    ctx.stroke();
    // Head and hair.
    const headY = bodyTop - headR * 0.85;
    ctx.fillStyle = SKINS[look % SKINS.length];
    ctx.beginPath();
    ctx.arc(0, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = HAIR[(look * 5 + 1) % HAIR.length];
    ctx.beginPath();
    ctx.arc(-s * 0.08, headY - headR * 0.2, headR * 0.95, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
    // Eye.
    ctx.fillStyle = '#1b130d';
    ctx.beginPath();
    ctx.arc(headR * 0.45, headY - headR * 0.05, Math.max(0.8, s * 0.12), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// Rain: a darker sky while it falls, and a slanted streak per drop.
function drawRain(renderer, world, camera, left, top, storm) {
  if (!storm || (storm.phase !== 'rain' && storm.drops.length === 0)) return;
  const ctx = renderer.context;
  const s = camera.scale;
  if (storm.phase === 'rain') {
    const k = Math.min(1, storm.ticks / 90);
    ctx.fillStyle = 'rgba(40,52,72,' + (0.28 * k).toFixed(3) + ')';
    ctx.fillRect(0, 0, renderer.width, renderer.height);
  }
  ctx.strokeStyle = 'rgba(200,225,245,.75)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (const d of storm.drops) {
    const x = (d.x - left) * s;
    const y = (d.y - top) * s;
    if (x < -10 || x > renderer.width + 10 || y < -20 || y > renderer.height + 10) continue;
    ctx.moveTo(x, y);
    ctx.lineTo(x - s * (0.6 + (world.wind || 0) * 1.6), y - s * 3.5);
  }
  ctx.stroke();
}

// Wolves: grey, low and quick, with a bushy tail; legs trot while moving.
// Lightning: a jagged bolt from the sky to the strike, with a fork, and a
// white flash over the whole scene for the first few frames.
function boltRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// The storm cell: a dark cloud bank along the top of the view over the part
// of the map where strikes can land, lit from inside by recent strikes. When
// it's off screen, a small cloud at the edge shows which way it is.
function drawCloud(renderer, world, camera, left, top, storm) {
  const cloud = storm && storm.cloud;
  if (!cloud || storm.phase !== 'rain') return;
  const ctx = renderer.context;
  const s = camera.scale;
  const x0 = (cloud.x - cloud.width / 2 - left) * s;
  const x1 = (cloud.x + cloud.width / 2 - left) * s;
  const lit = storm.flashes.some((f) => f.t < 6) ? 1 : 0;
  const now = performance.now() / 1000;
  if (x1 < 0 || x0 > renderer.width) {
    const right = x0 > renderer.width;
    const ex = right ? renderer.width - 34 : 34;
    ctx.fillStyle = 'rgba(46,50,64,.85)';
    for (const [ox, oy, r] of [[-10, 4, 11], [0, -3, 14], [11, 4, 10]]) { ctx.beginPath(); ctx.arc(ex + ox, 170 + oy, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#ffe680';
    ctx.beginPath();
    ctx.moveTo(ex + 1, 176); ctx.lineTo(ex - 5, 188); ctx.lineTo(ex, 188); ctx.lineTo(ex - 3, 198); ctx.lineTo(ex + 6, 184); ctx.lineTo(ex + 1, 184); ctx.closePath();
    ctx.fill();
    return;
  }
  const grad = ctx.createLinearGradient(0, 0, 0, 260);
  grad.addColorStop(0, 'rgba(34,38,52,.92)');
  grad.addColorStop(0.6, 'rgba(46,50,66,.75)');
  grad.addColorStop(1, 'rgba(46,50,66,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(x0, 0, x1 - x0, 260);
  // Lumpy underside.
  ctx.fillStyle = lit ? 'rgba(120,124,150,.85)' : 'rgba(46,50,66,.75)';
  const step = 26;
  for (let x = x0 - step; x < x1 + step; x += step) {
    const k = Math.sin(x * 0.07 + now * 0.6) * 6;
    ctx.beginPath();
    ctx.arc(x, 150 + k, 24 + Math.sin(x * 0.13) * 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLightning(renderer, world, camera, left, top, storm) {
  drawCloud(renderer, world, camera, left, top, storm);
  if (!storm || !storm.flashes || !storm.flashes.length) return;
  const ctx = renderer.context;
  const s = camera.scale;
  // The sky flash first, so the bolt stays bright on top of it.
  for (const f of storm.flashes) {
    if (f.t >= 8) continue;
    ctx.fillStyle = 'rgba(255,255,255,' + (0.35 * (1 - f.t / 8)).toFixed(3) + ')';
    ctx.fillRect(-12, -12, renderer.width + 24, renderer.height + 24);
  }
  for (const f of storm.flashes) {
    const rand = boltRandom(f.seed);
    const alpha = f.t < 8 ? 1 : Math.max(0, 1 - (f.t - 8) / 16);
    const startY = Math.min(f.y - 10, top - 4);
    const points = [];
    let x = f.x + (rand() - 0.5) * 30;
    for (let y = startY; y < f.y; y += 4 + rand() * 4) {
      points.push([x, y]);
      x += (rand() - 0.5) * 6;
      x += (f.x - x) * Math.min(1, 4 / Math.max(4, f.y - y));
    }
    points.push([f.x + 0.5, f.y]);
    const fork = Math.floor(points.length * (0.4 + rand() * 0.3));
    const path = (list) => {
      ctx.beginPath();
      list.forEach(([px, py], i) => { const sx = (px - left) * s; const sy = (py - top) * s; if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); });
      ctx.stroke();
    };
    const branch = [points[fork]];
    let bx = points[fork][0];
    let by = points[fork][1];
    for (let k = 0; k < 4; k += 1) { bx += (rand() < 0.5 ? -1 : 1) * (2 + rand() * 4); by += 3 + rand() * 4; branch.push([bx, by]); }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(190,200,255,' + (0.35 * alpha).toFixed(3) + ')';
    ctx.lineWidth = Math.max(5, s * 1.6);
    path(points);
    ctx.strokeStyle = 'rgba(255,255,255,' + alpha.toFixed(3) + ')';
    ctx.lineWidth = Math.max(2, s * 0.6);
    path(points);
    ctx.lineWidth = Math.max(1, s * 0.35);
    path(branch);
  }
}

// A badge over each finished house: a little roof and how many it holds
// (and how many live there, when known).
function drawHouses(renderer, world, camera, left, top) {
  if (!world.houses || !world.houses.length) return;
  const ctx = renderer.context;
  const s = camera.scale;
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const h of world.houses) {
    const x = ((h.x0 + h.x1 + 1) / 2 - left) * s;
    const y = (h.y0 - top) * s - 22 - (h.roofRise || 0) * s;
    if (x < -40 || x > renderer.width + 40 || y < -40 || y > renderer.height + 40) continue;
    const label = h.residents !== undefined ? h.residents + '/' + h.capacity : String(h.capacity);
    const wdt = 24 + label.length * 7;
    ctx.fillStyle = 'rgba(33,23,14,.78)';
    ctx.beginPath();
    ctx.roundRect(x - wdt / 2, y - 11, wdt, 22, 11);
    ctx.fill();
    // The roof icon goes from amber to green as the house gets happier.
    const happy = h.happiness === undefined ? 0.5 : h.happiness;
    ctx.fillStyle = 'hsl(' + Math.round(40 + 80 * happy) + ', 75%, 58%)';
    ctx.beginPath();
    ctx.moveTo(x - wdt / 2 + 7, y + 1); ctx.lineTo(x - wdt / 2 + 13, y - 5); ctx.lineTo(x - wdt / 2 + 19, y + 1);
    ctx.lineTo(x - wdt / 2 + 17, y + 1); ctx.lineTo(x - wdt / 2 + 17, y + 6); ctx.lineTo(x - wdt / 2 + 9, y + 6); ctx.lineTo(x - wdt / 2 + 9, y + 1);
    ctx.fill();
    ctx.fillStyle = '#fff6e4';
    ctx.fillText(label, x + 7, y + 1);
  }
}

// Furniture and plants (home): small drawn sprites, sized in cells.
const FLOWER_COLORS = ['#e85d75', '#f2c14e', '#ffffff', '#9b6ef3', '#f28a3c', '#5aa9e6'];
function drawProps(renderer, world, camera, left, top) {
  const props = world.props;
  if (!props || !props.length) return;
  const ctx = renderer.context;
  const s = camera.scale;
  const X = (x) => (x - left) * s;
  const Y = (y) => (y - top) * s;
  for (const p of props) {
    const x = X(p.x);
    const yb = Y(p.y + 1); // the ground line under the prop
    if (x < -20 * s || x > renderer.width + 20 * s || yb < -20 * s || yb > renderer.height + 20 * s) continue;
    switch (p.kind) {
      case 'bed':
        ctx.fillStyle = '#7a4e2c'; ctx.fillRect(x, yb - s * 1.4, s * 4, s * 1.4);
        ctx.fillStyle = '#c84f4f'; ctx.fillRect(x + s * 0.2, yb - s * 1.8, s * 3.6, s * 0.8);
        ctx.fillStyle = '#f4ead8'; ctx.fillRect(x + s * 0.2, yb - s * 1.9, s * 1, s * 0.7);
        ctx.fillStyle = '#5a3820'; ctx.fillRect(x, yb - s * 2.2, s * 0.35, s * 2.2);
        break;
      case 'table':
        ctx.fillStyle = '#8a5a32'; ctx.fillRect(x, yb - s * 1.6, s * 4, s * 0.45);
        ctx.fillRect(x + s * 0.3, yb - s * 1.6, s * 0.35, s * 1.6); ctx.fillRect(x + s * 3.35, yb - s * 1.6, s * 0.35, s * 1.6);
        ctx.fillStyle = '#e8d6b0'; ctx.fillRect(x + s * 1.5, yb - s * 2.1, s * 0.6, s * 0.5);
        break;
      case 'lamp': {
        const glow = ctx.createRadialGradient(x + s * 0.5, yb - s * 3.4, 0, x + s * 0.5, yb - s * 3.4, s * 4);
        glow.addColorStop(0, 'rgba(255,210,120,.45)'); glow.addColorStop(1, 'rgba(255,210,120,0)');
        ctx.fillStyle = glow; ctx.fillRect(x - s * 4, yb - s * 7.5, s * 9, s * 8);
        ctx.fillStyle = '#4a3a2a'; ctx.fillRect(x + s * 0.35, yb - s * 3, s * 0.3, s * 3);
        ctx.fillStyle = '#ffd98a'; ctx.fillRect(x, yb - s * 3.8, s, s * 0.9);
        break;
      }
      case 'shelf':
        ctx.fillStyle = '#6e4628'; ctx.fillRect(x, yb - s * 4, s * 2, s * 4);
        ctx.fillStyle = '#2e1e12'; ctx.fillRect(x + s * 0.2, yb - s * 3.7, s * 1.6, s * 1.5); ctx.fillRect(x + s * 0.2, yb - s * 1.9, s * 1.6, s * 1.5);
        ctx.fillStyle = '#c84f4f'; ctx.fillRect(x + s * 0.3, yb - s * 3.5, s * 0.35, s * 1.2);
        ctx.fillStyle = '#5aa9e6'; ctx.fillRect(x + s * 0.75, yb - s * 3.4, s * 0.35, s * 1.1);
        ctx.fillStyle = '#e8d6b0'; ctx.fillRect(x + s * 0.4, yb - s * 1.4, s * 1.1, s * 0.9);
        break;
      case 'flower':
        ctx.fillStyle = '#4f8a3a'; ctx.fillRect(x + s * 0.4, yb - s * 1.6, s * 0.2, s * 1.6);
        ctx.fillStyle = FLOWER_COLORS[(p.hue || 0) % FLOWER_COLORS.length];
        ctx.beginPath(); ctx.arc(x + s * 0.5, yb - s * 1.8, s * 0.5, 0, Math.PI * 2); ctx.fill();
        break;
      case 'bush':
        ctx.fillStyle = '#4f8a3a';
        ctx.beginPath(); ctx.arc(x + s * 1, yb - s * 0.9, s * 1, 0, Math.PI * 2); ctx.arc(x + s * 2.1, yb - s * 1.1, s * 1.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6aa84f'; ctx.beginPath(); ctx.arc(x + s * 1.6, yb - s * 1.5, s * 0.7, 0, Math.PI * 2); ctx.fill();
        break;
      case 'tree':
        ctx.fillStyle = '#6a4428'; ctx.fillRect(x + s * 1, yb - s * 7, s * 1, s * 7);
        ctx.fillStyle = '#3f7a34';
        ctx.beginPath(); ctx.arc(x + s * 1.5, yb - s * 9, s * 3, 0, Math.PI * 2); ctx.arc(x + s * 0.2, yb - s * 7.5, s * 2, 0, Math.PI * 2); ctx.arc(x + s * 2.8, yb - s * 7.6, s * 2.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#5a9a45'; ctx.beginPath(); ctx.arc(x + s * 1.1, yb - s * 9.8, s * 1.4, 0, Math.PI * 2); ctx.fill();
        break;
      default:
        break;
    }
  }
}

// Grey smoke rising where a wolf burned.
function drawPuffs(renderer, world, camera, left, top) {
  if (!world.puffs || !world.puffs.length) return;
  const ctx = renderer.context;
  const s = camera.scale;
  for (const p of world.puffs) {
    const k = p.t / 90;
    ctx.fillStyle = 'rgba(90,88,86,' + (0.55 * (1 - k)).toFixed(3) + ')';
    for (let i = 0; i < 3; i += 1) {
      const x = (p.x + 0.5 + (i - 1) * 1.2 - left) * s;
      const y = (p.y - 1.5 - k * 10 - i * 0.8 - top) * s;
      ctx.beginPath();
      ctx.arc(x, y, s * (1 + k * 2.2 + i * 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawWolves(renderer, world, camera, left, top) {
  if (!world.wolves || !world.wolves.length) return;
  const ctx = renderer.context;
  const s = camera.scale;
  for (const w of world.wolves) {
    const x = (w.fx + 0.5 - left) * s;
    const y = (w.y + 1 - top) * s;
    if (x < -30 || x > renderer.width + 30 || y < -30 || y > renderer.height + 30) continue;
    const trot = Math.sin(w.phase * 0.5);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w.dir, 1);
    ctx.strokeStyle = '#4b4f57';
    ctx.lineWidth = Math.max(1.2, s * 0.32);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [lx, sw] of [[-0.9, trot], [-0.5, -trot], [0.6, -trot], [1.0, trot]]) {
      ctx.moveTo(lx * s, -s * 1.1);
      ctx.lineTo(lx * s + sw * s * 0.3, 0);
    }
    ctx.stroke();
    ctx.fillStyle = w.state === 'hunt' ? '#7d828c' : '#9aa0a8';
    ctx.beginPath();
    ctx.ellipse(0, -s * 1.5, s * 1.45, s * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail.
    ctx.beginPath();
    ctx.ellipse(-s * 1.6, -s * 1.85, s * 0.7, s * 0.28, -0.6 + trot * 0.15, 0, Math.PI * 2);
    ctx.fill();
    // Head, snout and ears.
    ctx.beginPath();
    ctx.ellipse(s * 1.5, -s * 2.0, s * 0.62, s * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 1.9, -s * 2.15);
    ctx.lineTo(s * 2.55, -s * 1.85);
    ctx.lineTo(s * 1.95, -s * 1.65);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 1.2, -s * 2.35); ctx.lineTo(s * 1.35, -s * 3.0); ctx.lineTo(s * 1.6, -s * 2.45);
    ctx.fill();
    ctx.fillStyle = w.state === 'hunt' ? '#f2c14e' : '#1b130d';
    ctx.beginPath();
    ctx.arc(s * 1.75, -s * 2.1, Math.max(0.8, s * 0.12), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// Flames: tongues of fire licking up from burning cells, flickering each frame.
function drawFlames(renderer, world, camera, left, top, t) {
  const ctx = renderer.context;
  const s = camera.scale;
  const x0 = Math.max(0, Math.floor(left));
  const x1 = Math.min(world.width - 1, Math.ceil(left + renderer.width / s));
  const y0 = Math.max(1, Math.floor(top));
  const y1 = Math.min(world.height - 1, Math.ceil(top + renderer.height / s));
  let any = false;
  for (let y = y0; y <= y1; y += 1) {
    const row = y * world.width;
    for (let x = x0; x <= x1; x += 1) {
      if (world.cells[row + x] !== FIRE) continue;
      if (!any) { any = true; ctx.save(); ctx.globalCompositeOperation = 'lighter'; }
      const flick = 0.6 + 0.4 * Math.sin(t * 18 + x * 1.7 + y * 2.3);
      const h = s * (1.6 + 1.8 * flick);
      const sx = (x + 0.5 - left) * s;
      const sy = (y - top) * s + s;
      const grad = ctx.createLinearGradient(sx, sy, sx, sy - h);
      grad.addColorStop(0, 'rgba(255,120,30,.85)');
      grad.addColorStop(0.6, 'rgba(255,190,60,.55)');
      grad.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sx - s * 0.7, sy);
      ctx.quadraticCurveTo(sx - s * 0.5 + Math.sin(t * 9 + x) * s * 0.4, sy - h * 0.6, sx, sy - h);
      ctx.quadraticCurveTo(sx + s * 0.5, sy - h * 0.5, sx + s * 0.7, sy);
      ctx.fill();
    }
  }
  if (any) ctx.restore();
}

function drawGoal(renderer, world, camera, left, top) {
  const ctx = renderer.context;
  const y = (world.goalY - top) * camera.scale;
  if (y < -2 || y > renderer.height + 2) return;
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = 'rgba(255,250,240,.75)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(renderer.width, y);
  ctx.stroke();
  ctx.setLineDash([]);
  const x = (world.goalX - left) * camera.scale;
  ctx.strokeStyle = '#fbf3e4';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 34);
  ctx.stroke();
  ctx.fillStyle = world.won ? '#f2c14e' : '#d94f30';
  ctx.beginPath();
  ctx.moveTo(x, y - 34);
  ctx.lineTo(x + 22, y - 27);
  ctx.lineTo(x, y - 20);
  ctx.fill();
}

// Distant hills behind the world, in two hazy layers that drift slower than
// the camera (parallax), so the scene has depth.
const HILL_LAYERS = [
  { depth: 0.25, rise: 64, color: 'rgb(184,198,200)', waves: [[0.011, 16], [0.027, 7], [0.061, 2]] },
  { depth: 0.5, rise: 30, color: 'rgb(156,174,146)', waves: [[0.017, 11], [0.041, 5], [0.093, 1.5]] },
];
function drawHills(ctx, world, camera, width, height, top) {
  const s = camera.scale;
  for (const layer of HILL_LAYERS) {
    // The layer's horizon: the world's ground line, raised, and pulled
    // toward the middle of the screen the farther away the layer is.
    const groundScreen = (world.surfaceY - top) * s;
    const horizon = groundScreen - layer.rise;
    ctx.fillStyle = layer.color;
    // The hills stop a little below the ground line: the terrain covers
    // them there, and past the bottom of the world there's only sky.
    const floor = Math.min(height + 12, groundScreen + 80);
    ctx.beginPath();
    ctx.moveTo(-12, floor);
    for (let sx = -12; sx <= width + 12; sx += 6) {
      const wx = camera.x * layer.depth + (sx - width / 2) / s;
      let h = 0;
      for (const [f, a] of layer.waves) h += Math.sin(wx * f + f * 1000) * a;
      ctx.lineTo(sx, horizon - h * 2.4);
    }
    ctx.lineTo(width + 12, floor);
    ctx.closePath();
    ctx.fill();
  }
}

export function renderFrame(renderer, world, camera, pointer, tool, storm, material = 0, ghost = null) {
  const viewW = renderer.width / camera.scale;
  const viewH = renderer.height / camera.scale;
  paintDirtyChunks(renderer, world, {
    x0: camera.x - viewW / 2, x1: camera.x + viewW / 2, y0: camera.y - viewH / 2, y1: camera.y + viewH / 2,
  });
  const ctx = renderer.context;
  const width = renderer.width;
  const height = renderer.height;
  const left = camera.x - width / camera.scale / 2;
  const top = camera.y - height / camera.scale / 2;
  ctx.setTransform(renderer.dpr, 0, 0, renderer.dpr, 0, 0);
  // Earthquake: shake the whole picture (not the UI).
  if (world.quake > 0) {
    const k = world.quake * 5;
    const now = performance.now();
    ctx.setTransform(renderer.dpr, 0, 0, renderer.dpr,
      Math.sin(now * 0.091) * k * renderer.dpr, Math.sin(now * 0.067 + 1) * k * 0.6 * renderer.dpr);
  }
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#9dc0dc');
  sky.addColorStop(1, '#f5d7a0');
  ctx.fillStyle = sky;
  ctx.fillRect(-12, -12, width + 24, height + 24);
  drawHills(ctx, world, camera, width, height, top);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(
    renderer.worldCanvas,
    left * SUB,
    top * SUB,
    width / camera.scale * SUB,
    height / camera.scale * SUB,
    0,
    0,
    width,
    height,
  );
  drawWaterLife(renderer, world, camera, left, top, performance.now() / 1000);
  drawFlames(renderer, world, camera, left, top, performance.now() / 1000);
  drawRain(renderer, world, camera, left, top, storm);
  drawLightning(renderer, world, camera, left, top, storm);
  if (world.showGoal) drawGoal(renderer, world, camera, left, top);
  drawProps(renderer, world, camera, left, top);
  drawVillagers(renderer, world, camera, left, top, performance.now() / 1000);
  drawAngels(renderer, world, camera, left, top);
  drawWolves(renderer, world, camera, left, top);
  drawPuffs(renderer, world, camera, left, top);
  drawHouses(renderer, world, camera, left, top);

  if (ghost) drawGhost(ctx, ghost, camera, left, top);
  if (!pointer) return;
  if (pointer.down || (pointer.over && !pointer.touch)) {
    // Ring at the aim point. On touch the ring sits above the finger and a
    // line runs from the ring's bottom edge to the fingertip.
    const touching = pointer.touch && pointer.down;
    const ring = toolRingRadius(tool, camera);
    const aim = touching ? touchAim(pointer.x, pointer.y, tool, camera) : pointer;
    if (tool === 'pour' && material === STONE) {
      // Laying stone: a ghost of the block that would go down here.
      const wx = left + aim.x / camera.scale;
      const wy = top + aim.y / camera.scale;
      const course = Math.floor(wy / BLOCK_H);
      const bx = Math.floor(wx / BLOCK_W) * BLOCK_W;
      ctx.fillStyle = 'rgba(236,228,210,.35)';
      ctx.strokeStyle = 'rgba(255,250,240,.85)';
      ctx.lineWidth = 1.5;
      const rx = (bx - left) * camera.scale;
      const ry = (course * BLOCK_H - top) * camera.scale;
      ctx.fillRect(rx, ry, BLOCK_W * camera.scale, BLOCK_H * camera.scale);
      ctx.strokeRect(rx, ry, BLOCK_W * camera.scale, BLOCK_H * camera.scale);
    }
    ctx.lineWidth = 2;
    ctx.strokeStyle = ringColor(tool);
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, ring, 0, Math.PI * 2);
    ctx.stroke();
    if (touching) {
      ctx.strokeStyle = 'rgba(255,246,228,.6)';
      ctx.beginPath();
      ctx.moveTo(aim.x, aim.y + ring);
      ctx.lineTo(pointer.x, pointer.y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,246,228,.8)';
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Build Lab preview: the cells a drag will fill (or clear), drawn as a
// translucent tint of the material with a bright outline per cell group.
const GHOST_COLORS = { 250: '92,65,40', 1: '156,108,64', 7: '196,104,60', 11: '168,64,44', 16: '200,192,176', 23: '196,232,240', 24: '132,86,48', 25: '176,128,78' };
function drawGhost(ctx, ghost, camera, left, top) {
  const s = camera.scale;
  const rgb = ghost.erase ? '230,70,60' : (GHOST_COLORS[ghost.material] || '240,230,210');
  ctx.fillStyle = 'rgba(' + rgb + ',.55)';
  ctx.beginPath();
  const weak = ghost.weak;
  const isWeak = (x, y) => weak && weak.has(y * ghost.width + x);
  for (const [x, y, special] of ghost.cells) if (!special && !isWeak(x, y)) ctx.rect((x - left) * s, (y - top) * s, s + 0.5, s + 0.5);
  ctx.fill();
  // A house's back wall, faintly.
  ctx.fillStyle = 'rgba(92,65,40,.25)';
  ctx.beginPath();
  for (const [x, y, special] of ghost.cells) if (special === 'back') ctx.rect((x - left) * s, (y - top) * s, s + 0.5, s + 0.5);
  ctx.fill();
  // Cells that won't hold (past the material's reach): red, so you can add
  // a post or pick a stronger material before building.
  if (weak && weak.size) {
    ctx.fillStyle = 'rgba(230,50,40,.75)';
    ctx.beginPath();
    for (const [x, y] of ghost.cells) if (isWeak(x, y)) ctx.rect((x - left) * s, (y - top) * s, s + 0.5, s + 0.5);
    ctx.fill();
  }
  // Doors in a room preview show in wood.
  ctx.fillStyle = 'rgba(132,86,48,.7)';
  ctx.beginPath();
  for (const [x, y, special] of ghost.cells) if (special && special !== 'back') ctx.rect((x - left) * s, (y - top) * s, s + 0.5, s + 0.5);
  ctx.fill();
  ctx.strokeStyle = ghost.erase ? 'rgba(255,200,190,.9)' : 'rgba(255,250,240,.85)';
  ctx.lineWidth = 1;
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const [x, y] of ghost.cells) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  if (x0 !== Infinity) {
    ctx.setLineDash([4, 4]);
    ctx.strokeRect((x0 - left) * s, (y0 - top) * s, (x1 - x0 + 1) * s, (y1 - y0 + 1) * s);
    ctx.setLineDash([]);
  }
  // Handles at the two drag points: grab one to resize.
  for (const h of ghost.handles || []) {
    const hx = (h.x + 1 - left) * s;
    const hy = (h.y + 1 - top) * s;
    ctx.fillStyle = 'rgba(255,250,240,.95)';
    ctx.strokeStyle = 'rgba(60,40,24,.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function ringColor(tool) {
  if (tool === 'dig') return 'rgba(255,246,228,.95)';
  if (tool === 'water') return 'rgba(140,200,240,1)';
  return 'rgba(217,160,94,1)';
}
