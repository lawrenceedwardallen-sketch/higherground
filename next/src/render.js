import { toolRingRadius, touchAim } from './input.js';
import { EMPTY, CHUNK_SIZE, GRASS, LOOSE, PACKED, STONE, WATER, DAMP, CLAY, MUD, SEALED } from './sim.js';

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
};

export function createRenderer(canvas) {
  const context = canvas.getContext('2d', { alpha: false });
  const worldCanvas = document.createElement('canvas');
  const worldContext = worldCanvas.getContext('2d', { alpha: false });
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

function paintDirtyChunks(renderer, world) {
  if (renderer.worldCanvas.width !== world.width || renderer.worldCanvas.height !== world.height) {
    renderer.worldCanvas.width = world.width;
    renderer.worldCanvas.height = world.height;
    renderer.worldContext.imageSmoothingEnabled = false;
    for (const chunk of world.chunks) chunk.dirty = true;
  }

  for (let chunkIndex = 0; chunkIndex < world.chunks.length; chunkIndex += 1) {
    const chunk = world.chunks[chunkIndex];
    if (!chunk.dirty) continue;
    chunk.dirty = false;
    const chunkX = chunkIndex % world.chunkColumns;
    const chunkY = Math.floor(chunkIndex / world.chunkColumns);
    const startX = chunkX * CHUNK_SIZE;
    const startY = chunkY * CHUNK_SIZE;
    const width = Math.min(CHUNK_SIZE, world.width - startX);
    const height = Math.min(CHUNK_SIZE, world.height - startY);
    const image = renderer.worldContext.createImageData(width, height);
    const pixels = image.data;
    for (let y = 0; y < height; y += 1) {
      const worldY = startY + y;
      const sky = skyColor(worldY, world.surfaceY);
      const depth = 1.12 - 0.38 * (worldY / world.height);
      for (let x = 0; x < width; x += 1) {
        const worldX = startX + x;
        const cellIndex = worldY * world.width + worldX;
        const pixelIndex = (y * width + x) * 4;
        const material = world.cells[cellIndex];
        if (material === EMPTY) {
          pixels[pixelIndex] = sky[0];
          pixels[pixelIndex + 1] = sky[1];
          pixels[pixelIndex + 2] = sky[2];
        } else {
          const color = PALETTE[material] || PALETTE[PACKED];
          const variation = material === WATER ? 0 : (world.shade[cellIndex] / 255 - 0.5) * 2 * color[3];
          pixels[pixelIndex] = (color[0] + variation) * depth;
          pixels[pixelIndex + 1] = (color[1] + variation) * depth;
          pixels[pixelIndex + 2] = (color[2] + variation) * depth;
        }
        pixels[pixelIndex + 3] = 255;
      }
    }
    renderer.worldContext.putImageData(image, startX, startY);
  }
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

export function renderFrame(renderer, world, camera, pointer, tool) {
  paintDirtyChunks(renderer, world);
  const ctx = renderer.context;
  const width = renderer.width;
  const height = renderer.height;
  const left = camera.x - width / camera.scale / 2;
  const top = camera.y - height / camera.scale / 2;
  ctx.setTransform(renderer.dpr, 0, 0, renderer.dpr, 0, 0);
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#9dc0dc');
  sky.addColorStop(1, '#f5d7a0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    renderer.worldCanvas,
    left,
    top,
    width / camera.scale,
    height / camera.scale,
    0,
    0,
    width,
    height,
  );
  drawGoal(renderer, world, camera, left, top);

  if (!pointer) return;
  if (pointer.down || (pointer.over && !pointer.touch)) {
    // Ring at the aim point. On touch the ring sits above the finger and a
    // line runs from the ring's bottom edge to the fingertip.
    const touching = pointer.touch && pointer.down;
    const ring = toolRingRadius(tool, camera);
    const aim = touching ? touchAim(pointer.x, pointer.y, tool, camera) : pointer;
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

function ringColor(tool) {
  if (tool === 'dig') return 'rgba(255,246,228,.95)';
  if (tool === 'water') return 'rgba(140,200,240,1)';
  return 'rgba(217,160,94,1)';
}
