// Playtest report: the course bot plays, then the run is measured.
//
//   node scripts/playtest.mjs
//
// Prints whether it finished, the time, how many shots, and for every
// let-go how much earlier or later a thumb could release and still make
// the next shot (the tightest few are the hardest moments of the level).
import { solve, replay, releaseWindows, DT } from '../tests/bot.mjs';

const best = solve();
const { g, shots } = replay(best.plan);
console.log(`finished: ${g.rescued ? 'yes' : `no (stuck at x=${Math.round(best.x)})`}`);
console.log(`time: ${g.t.toFixed(1)} s of game time, ${shots.length} shots, ${best.plan.length} inputs`);
const wins = releaseWindows(best.plan);
const ms = (s) => `${Math.round(s * 1000)}`;
console.log('let-go windows (ms before / after the bot\'s timing that still works):');
for (const w of wins) {
  const total = w.early + w.late;
  const tag = total < 0.1 ? '  <- tight' : total < 0.2 ? '  <- snug' : '';
  console.log(`  ${w.at.toFixed(1).padStart(5)} s   -${ms(w.early).padStart(3)} / +${ms(w.late).padStart(3)}${tag}`);
}
const tight = wins.filter((w) => w.early + w.late < 0.1).length;
console.log(`tight moments: ${tight} of ${wins.length}`);
