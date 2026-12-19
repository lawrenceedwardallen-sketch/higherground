// A bot for levels with a route (data levels like the demo). Beam search:
// from each kept state it tries every kind of input a thumb could give
// (shoot at the tops and corners of hookable things, hold for a while with
// or without pumping or climbing the rope, then let go; walk and jump;
// wait for the water; swim; climb), and keeps the states that got furthest
// along the level's route. It logs every input at the physics step it was
// made, like tests/bot.mjs, so runs can be replayed, filmed and measured.
import * as S from '../next/swing/swing.js';

export const DT = 1 / 120;
function act(g, name, ...args) {
  g.log.push({ i: Math.round(g.t / DT), a: name, args });
  return S[name](g, ...args);
}
const run = (g, sec, stop) => { for (let i = 0; i < sec / DT; i += 1) { S.step(g, DT); if (stop && stop(g)) return true; } return false; };

// How far along the route: the furthest waypoint she has come within 90
// px of, plus how close she is to the next one.
function progress(g, route) {
  const h = g.hero;
  let k = g.botK || 0;
  while (k + 1 < route.length && Math.hypot(h.x - route[k + 1][0], h.y - route[k + 1][1]) < 90) k += 1;
  g.botK = k;
  if (g.rescued) return route.length + 1;
  if (k + 1 >= route.length) return k;
  const [ax, ay] = route[k], [bx, by] = route[k + 1];
  const seg = Math.hypot(bx - ax, by - ay) || 1;
  return k + Math.max(0, 1 - Math.hypot(h.x - bx, h.y - by) / seg) * 0.99;
}

// Spots worth aiming at: the tops, top corners and ends of hookable things
// in reach, above her hand.
function aims(g) {
  const h = g.hero, hx = h.x, hy = h.y - S.P.handUp, out = [];
  for (const r of g.solids) {
    if (r.broken || r.surf === 'nohook' || r.y0 > g.waterY - 4) continue;
    for (const [x, y] of [[r.x0, r.y0], [(r.x0 + r.x1) / 2, r.y0], [r.x1, r.y0]]) {
      const d = Math.hypot(x - hx, y - hy);
      if (y < hy - 20 && d < S.P.maxRope && d > 50) out.push([x, y]);
    }
  }
  return out;
}

export function solveRoute(level, opts = {}) {
  const route = level.route;
  const start = S.createGame(level);
  start.log = []; start.botK = 0;
  if (!opts.drones) start.drones = [];
  const width = opts.width ?? 8, rounds = opts.rounds ?? 90;
  let beam = [start], best = start, bestP = 0;
  const towards = (g) => {
    const k = Math.min(route.length - 1, (g.botK || 0) + 1);
    return Math.sign(route[k][0] - g.hero.x) || 1;
  };
  const settle = (t, x0) => run(t, 3, (q) => {
    const st = q.hero.state;
    if (q.rescued || st === 'ground' || st === 'swim' || st === 'climb' || st === 'perch' || st === 'caught') return true;
    return q.hero.vy > 0 && aims(q).length > 0 && Math.abs(q.hero.x - x0) > 30;
  });
  for (let r = 0; r < rounds; r += 1) {
    const next = [];
    const keep = (t) => {
      const st = t.hero.state;
      if (st === 'caught' || t.hero.under) return;
      if (st === 'air' || st === 'swing' || st === 'mantle') { if (!aims(t).length) return; }
      t.prog = progress(t, route);
      next.push(t);
    };
    for (const g of beam) {
      const dir = towards(g), st = g.hero.state;
      // Shots: the best few targets toward the route, held for a while.
      const k = Math.min(route.length - 1, (g.botK || 0) + 1);
      const tx = route[k][0], ty = route[k][1];
      const list = aims(g).map(([x, y]) => ({ x, y, sc: -Math.hypot(x - tx, y - ty) })).sort((a, b) => b.sc - a.sc).slice(0, 7);
      for (const a of list) for (const mode of [0, 1, 2]) for (let hold = 4; hold <= 76; hold += 4) {
        const t = structuredClone(g);
        if (!act(t, 'shootAt', a.x, a.y)) break;
        if (mode === 1) act(t, 'setPad', dir, 0);
        if (mode === 2) act(t, 'setPad', 0, -1);   // climb the rope
        if (run(t, hold * 0.025, (q) => q.rescued)) { keep(t); break; }
        act(t, 'setPad', 0, 0); act(t, 'hookUp');
        settle(t, g.hero.x);
        keep(t);
        if (mode === 2 && t.hero.state === 'ground') break;
      }
      if (st === 'ground') {
        for (const way of [dir, -dir]) for (let w = 0; w <= 36; w += 4) for (const hop of [true, false]) {
          const t = structuredClone(g);
          act(t, 'setPad', way, 0);
          run(t, w * 0.025);
          if (hop) act(t, 'jump');
          run(t, 0.3);
          act(t, 'setPad', 0, 0);
          settle(t, g.hero.x);
          keep(t);
        }
      }
      if (st === 'ground' || st === 'swim' || st === 'perch' || st === 'climb') {
        // Wait for the water.
        for (const sec of [1.5, 4, 9]) { const t = structuredClone(g); act(t, 'setPad', 0, 0); run(t, sec); keep(t); }
      }
      if (st === 'swim') {
        for (const way of [dir, -dir]) for (const sec of [0.5, 1.2, 2.5]) {
          const t = structuredClone(g);
          act(t, 'setPad', way, -1);   // swim that way, grabbing any wall she reaches
          run(t, sec, (q) => q.hero.state === 'climb' || q.hero.state === 'ground');
          act(t, 'setPad', 0, 0);
          keep(t);
        }
        const t = structuredClone(g); act(t, 'jump'); settle(t, g.hero.x); keep(t);
      }
      if (S.canGrab(g) || st === 'climb') {
        for (const sec of [1, 3, 8]) {
          const t = structuredClone(g);
          act(t, 'setPad', 0, -1);
          run(t, sec, (q) => q.hero.state === 'ground' || q.hero.state === 'perch');
          if (t.hero.state === 'mantle') run(t, 1, (q) => q.hero.state !== 'mantle');
          act(t, 'setPad', 0, 0);
          keep(t);
        }
      }
      if (st === 'air' && !g.hero.rope) {
        // Glide: open the parasol and steer toward the route, floating,
        // plain or diving, until she lands (or for a while).
        for (const vd of [-1, 0, 1]) for (const sec of [0.6, 1.5, 3, 6]) {
          const t = structuredClone(g);
          act(t, 'jump'); act(t, 'setPad', dir, vd);
          run(t, sec, (q) => q.hero.state !== 'air');
          act(t, 'setPad', 0, 0); act(t, 'jumpUp');
          settle(t, g.hero.x);
          keep(t);
        }
      }
      if (st === 'climb' || st === 'perch') for (const way of [dir, -dir]) {
        const t = structuredClone(g);
        act(t, 'setPad', way, 0); run(t, 0.05); act(t, 'setPad', 0, 0);
        settle(t, g.hero.x); keep(t);
      }
    }
    // Done: the survivor's rescued, or (a level that ends somewhere else, like
    // Level 4 at the boat: opts.toEnd) she has reached the route's last point.
    const done = next.find((t) => t.rescued || (opts.toEnd && (t.botK || 0) >= route.length - 1));
    if (done) return { rescued: true, t: done.t, plan: done.log, game: done, rounds: r + 1 };
    if (!next.length) break;
    // Best progress first; keep them spread out so the beam doesn't collapse.
    next.sort((a, b) => b.prog - a.prog || a.t - b.t);
    beam = [];
    for (const t of next) {
      if (beam.length >= width) break;
      if (beam.every((b) => Math.hypot(b.hero.x - t.hero.x, b.hero.y - t.hero.y) > 40 || b.hero.state !== t.hero.state)) beam.push(t);
    }
    if (beam[0].prog > bestP) { bestP = beam[0].prog; best = beam[0]; }
    if (opts.verbose) console.log(r, beam.slice(0, 4).map((b) => `${b.hero.state[0]}${b.hero.x | 0},${b.hero.y | 0} p${b.prog.toFixed(2)} w${b.waterY | 0} t${b.t.toFixed(0)}`).join(' | '));
  }
  return { rescued: false, t: best.t, plan: best.log, game: best, x: best.hero.x, y: best.hero.y, prog: bestP };
}

// Replay a logged run on a level (drones removed unless asked for).
export function replayRoute(level, plan, opts = {}) {
  const g = S.createGame(level);
  if (!opts.drones) g.drones = [];
  g.shots = [];
  let k = 0;
  const last = opts.steps ?? (plan.length ? plan[plan.length - 1].i + 8 / DT : 0);
  for (let n = 0; n <= last && !g.rescued; n += 1) {
    while (k < plan.length && plan[k].i <= n) {
      const p = plan[k++];
      const ok = S[p.a](g, ...p.args);
      if (p.a === 'shootAt') g.shots.push({ ok: !!ok, t: g.t });
    }
    if (opts.each) opts.each(g, n);
    S.step(g, DT);
  }
  return g;
}

// For every let-go, how much earlier or later (seconds) a thumb could let
// go and still have the next shot bite (or, after the last, still finish).
export function routeWindows(level, plan) {
  const out = [];
  plan.forEach((p, j) => {
    if (p.a !== 'hookUp') return;
    const nextShot = plan.findIndex((q, m) => m > j && q.a === 'shootAt');
    const works = (d) => {
      const moved = plan.map((q, m) => (m === j ? { ...q, i: q.i + d } : q)).sort((a, b) => a.i - b.i);
      if (nextShot < 0) return replayRoute(level, moved).rescued;
      const g = replayRoute(level, moved, { steps: plan[nextShot].i + 1 });
      const sh = g.shots[g.shots.length - 1];
      return g.shots.length >= plan.slice(0, nextShot + 1).filter((q) => q.a === 'shootAt').length && sh && sh.ok;
    };
    let lo = 0, hi = 0;
    while (lo > -60 && works(lo - 2)) lo -= 2;
    while (hi < 60 && works(hi + 2)) hi += 2;
    out.push({ at: p.i * DT, early: -lo * DT, late: hi * DT });
  });
  return out;
}
