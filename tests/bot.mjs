// The course bot: a beam search that plays like a thumb (aims at the tops
// and corners of things ahead) and must finish the course. It logs every
// input it makes, at the physics step it made it, so a run can be replayed
// in the browser and filmed (scripts/record.mjs) or summed up
// (scripts/playtest.mjs).
import * as S from '../next/swing/swing.js';

export const DT = 1 / 120;
// Do an input and write it in the trial's log at this physics step.
function act(g, name, ...args) {
  g.log.push({ i: Math.round(g.t / DT), a: name, args });
  return S[name](g, ...args);
}

function canShoot(g) {
  // Is there something up and ahead to shoot at?
  const h = g.hero;
  for (const deg of [-75, -60, -45, -30]) {
    const a = deg * Math.PI / 180;
    if (S.raycast(g, h.x, h.y - S.P.handUp, Math.cos(a), Math.sin(a), S.P.maxRope)) return true;
  }
  return false;
}

export function solve(opts = {}) {
  // Beam search: each round, every kept state tries every way of acting
  // (hold the hook for k steps with or without pumping, or walk and jump),
  // and the best few distinct results carry on. Only states she can carry
  // on from count: on a roof, or in the air with something to hook.
  const start = S.createGame();
  start.log = [];
  start.drones = [];  // the bot ignores the drone; a person hides or yanks it
  let beam = [start];
  const flyOut = (trial, x0) => {
    for (let i = 0; i < 3 / DT; i += 1) {
      S.step(trial, DT);
      if (trial.hero.state === 'ground' || trial.hero.state === 'swim' || trial.rescued) break;
      if (trial.hero.vy > 0 && trial.hero.x > x0 + 60 && canShoot(trial)) break;
    }
  };
  let farthest = start, rounds = 0;
  for (; rounds < 40; rounds += 1) {
    const next = [];
    const keep = (trial, from) => {
      if (trial.hero.state === 'swim') return;
      // In the air only counts if she's high, moving, and has something to shoot.
      if (!trial.rescued && trial.hero.state !== 'ground' && (trial.hero.y > -110 || !canShoot(trial))) return;
      if (trial.hero.x <= from.hero.x + 5 && !trial.rescued) return;
      next.push(trial);
    };
    for (const g of beam) {
      // Aim like a thumb would: at the tops and corners of things up ahead.
      const hx = g.hero.x, hy = g.hero.y - S.P.handUp;
      const aims = [];
      for (const r of g.solids) for (const [x, y] of [[r.x0, r.y0], [(r.x0 + r.x1) / 2, r.y0], [r.x1, r.y0]]) {
        const d = Math.hypot(x - hx, y - hy);
        if (x > hx - 40 && y < hy - 20 && d < S.P.maxRope && d > 60) aims.push([x, y]);
      }
      for (const [ax, ay] of aims) for (const pump of [0, 1]) for (let k = 2; k <= 72; k += 2) {
        const trial = structuredClone(g);
        if (!act(trial, 'shootAt', ax, ay)) break;
        act(trial, 'setDir', pump);
        for (let i = 0; i < k * 0.025 / DT; i += 1) S.step(trial, DT);
        act(trial, 'setDir', 0); act(trial, 'hookUp');
        flyOut(trial, g.hero.x);
        keep(trial, g);
      }
      if (g.hero.state === 'ground') for (let k = 0; k <= 30; k += 3) {
        const trial = structuredClone(g);
        act(trial, 'setDir', 1);
        for (let i = 0; i < k * 0.025 / DT; i += 1) S.step(trial, DT);
        act(trial, 'jump');
        for (let i = 0; i < 0.3 / DT; i += 1) S.step(trial, DT);
        act(trial, 'setDir', 0);
        flyOut(trial, g.hero.x);
        keep(trial, g);
      }
    }
    const done = next.find((t) => t.rescued);
    if (done) return { rescued: true, x: done.hero.x, swings: rounds + 1, t: done.t, plan: done.log, game: done };
    if (!next.length) break;
    next.sort((a, b) => b.hero.x - a.hero.x);
    // Keep up to 8, at least 60 px apart, so the beam doesn't collapse to one spot.
    beam = [];
    for (const t of next) if (beam.length < 8 && beam.every((b) => Math.abs(b.hero.x - t.hero.x) > 60 || b.hero.state !== t.hero.state)) beam.push(t);
    if (beam[0].hero.x > farthest.hero.x) farthest = beam[0];
    if (process.env.BOT) console.log(rounds, beam.map((b) => `${b.hero.state[0]}${b.hero.x | 0},${b.hero.y | 0}`).join(' '));
  }
  return { rescued: false, x: farthest.hero.x, swings: rounds, t: farthest.t, plan: farthest.log, game: farthest };
}


// Replay a logged run in Node. `edit(plan)` may change it first (move an
// input to another step). Returns the game, and for each shot whether it
// bit and where she was. The bot ignores drones, so they're removed.
export function replay(plan, steps) {
  const g = S.createGame();
  g.drones = [];
  const shots = [];
  let k = 0;
  const last = steps ?? (plan.length ? plan[plan.length - 1].i + 6 / DT : 0);
  for (let n = 0; n <= last && !g.rescued; n += 1) {
    while (k < plan.length && plan[k].i <= n) {
      const p = plan[k++];
      const ok = S[p.a](g, ...p.args);
      if (p.a === 'shootAt') shots.push({ ok: !!ok && g.hero.state !== 'swim', x: g.hero.x, y: g.hero.y, t: g.t });
    }
    S.step(g, DT);
  }
  return { g, shots };
}

// How forgiving each release is: for every let-go in the run, the range of
// timings (earlier or later, in steps) that still let the next shot bite
// with her out of the water. Wider is easier for a thumb.
export function releaseWindows(plan) {
  const ups = plan.map((p, j) => (p.a === 'hookUp' ? j : -1)).filter((j) => j >= 0);
  const out = [];
  for (const j of ups) {
    const nextShot = plan.findIndex((p, q) => q > j && p.a === 'shootAt');
    const works = (d) => {
      const moved = plan.map((p, q) => (q === j ? { ...p, i: p.i + d } : p));
      if (nextShot < 0) return replay(moved).g.rescued;
      const r = replay(moved.slice(0, nextShot + 1), plan[nextShot].i + 1);
      const s = r.shots[r.shots.length - 1];
      return !!s && s.ok;
    };
    let lo = 0, hi = 0;
    while (lo > -60 && works(lo - 2)) lo -= 2;
    while (hi < 60 && works(hi + 2)) hi += 2;
    out.push({ at: plan[j].i * DT, early: -lo * DT, late: hi * DT });
  }
  return out;
}
