// The earthquake: a few seconds of shaking. While it shakes, every bonded
// material reaches less far from its support (see QUAKE_SPAN in sim.js), so
// long overhangs, bridges and wide cave roofs break off and fall. No DOM here.
import { quakeScan } from './sim.js';

export const QUAKE_SECONDS = 6;

export function createQuake(seconds = QUAKE_SECONDS) {
  return { phase: 'idle', ticks: 0, seconds };
}

export function startQuake(world, quake) {
  quake.phase = 'shake';
  quake.ticks = 0;
  world.shaking = true;
  quakeScan(world);
}

// Strength over time: ramps up for a second, holds, eases off at the end.
function envelope(t) {
  if (t < 0.15) return t / 0.15;
  if (t > 0.8) return Math.max(0, (1 - t) / 0.2);
  return 1;
}

// Advance one tick (60 a second).
export function stepQuake(world, quake) {
  if (quake.phase !== 'shake') return;
  quake.ticks += 1;
  const t = quake.ticks / (quake.seconds * 60);
  if (t >= 1) {
    quake.phase = 'idle';
    world.quake = 0;
    world.shaking = false;
    return;
  }
  world.quake = envelope(t);
  if (quake.ticks % 15 === 0) quakeScan(world);
}
