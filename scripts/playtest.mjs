// Playtest report: the bot plays a level, then the run is measured.
//
//   node scripts/playtest.mjs            the painted course (next/swing)
//   node scripts/playtest.mjs demo       the demo level (next/demo)
//
// Prints whether it finished, the time, how many shots, and for every
// let-go how much earlier or later a thumb could release and still make
// the next shot (the tightest few are the hardest moments of the level).
// For levels with rising water it also gives the time per section and how
// close the water came.
import { solve, replay, releaseWindows } from '../tests/bot.mjs';
import { solveRoute, replayRoute, routeWindows } from '../tests/routebot.mjs';
import * as S from '../next/swing/swing.js';

const which = process.argv[2] || 'swing';
const ms = (s) => `${Math.round(s * 1000)}`;
function windowsReport(wins) {
  console.log("let-go windows (ms before / after the bot's timing that still works):");
  for (const w of wins) {
    const total = w.early + w.late;
    const tag = total < 0.1 ? '  <- tight' : total < 0.2 ? '  <- snug' : '';
    console.log(`  ${w.at.toFixed(1).padStart(5)} s   -${ms(w.early).padStart(3)} / +${ms(w.late).padStart(3)}${tag}`);
  }
  console.log(`tight moments: ${wins.filter((w) => w.early + w.late < 0.1).length} of ${wins.length}`);
}

if (which === 'swing') {
  const best = solve();
  const { g, shots } = replay(best.plan);
  console.log(`finished: ${g.rescued ? 'yes' : `no (stuck at x=${Math.round(best.x)})`}`);
  console.log(`time: ${g.t.toFixed(1)} s of game time, ${shots.length} shots, ${best.plan.length} inputs`);
  windowsReport(releaseWindows(best.plan));
} else {
  const { demoLevel } = await import('../next/demo/level.js');
  const make = { demo: demoLevel }[which];
  const best = solveRoute(make());
  const secs = make().sections || [];
  const seen = {}, close = {};
  let sec = secs[0]?.name;
  const g = replayRoute(make(), best.plan, { each: (q) => {
    for (const z of secs) if (q.hero.x >= z.x) sec = z.name;
    if (!(sec in seen)) seen[sec] = q.t;
    const gap = q.waterY - (q.hero.y + S.P.halfH);   // > 0: her feet are above the water by this much
    if (q.surge.active) close[sec] = Math.min(close[sec] ?? Infinity, gap);
  } });
  console.log(`finished: ${g.rescued ? 'yes' : `no (got to x=${Math.round(best.x)}, y=${Math.round(best.y)})`}`);
  console.log(`time: ${g.t.toFixed(1)} s of game time (a bot playing perfectly), ${g.shots.length} shots, ${best.plan.length} inputs`);
  console.log('sections (s in, closest the rising water came to her feet):');
  const names = Object.keys(seen);
  names.forEach((n, i) => {
    const dur = (i + 1 < names.length ? seen[names[i + 1]] : g.t) - seen[n];
    const c = close[n];
    console.log(`  ${n.padEnd(12)} ${dur.toFixed(1).padStart(5)} s   ${c === undefined ? 'water calm' : c < 0 ? 'in the water' : `${Math.round(c)} px`}`);
  });
  windowsReport(routeWindows(make(), best.plan));
}
