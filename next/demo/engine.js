// The boat's outboard, close up: getting it started by hand. Three stages, each its own picture on one canvas:
//   plug:  a fouled spark plug; the grime comes off exactly where she rubs, flecks falling away.
//   prime: the clear primer dome on the carburetor. Each press squashes it and shoves what's in it down the
//          return line; letting go, it springs back and draws fuel up from the tank, so it fills a little more
//          each time, the air bubbles shrinking, until it's full and clear (about five presses).
//   pull:  the recoil starter. Grab the T-handle and pull: the cord pays out of the housing and the flywheel
//          turns behind the vents. A long fast pull turns the engine over (it coughs); a weak one just turns it.
//          Let go and the cord winds back in. The third good pull, it catches.
// No art yet: everything is drawn with gradients and shapes. runEngine(el, stages, { buzz, hint, onDone }).

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;

export function runEngine(el, stages, { buzz = () => {}, hint = {}, onDone = () => {} } = {}) {
  el.innerHTML = '';
  el.style.display = 'grid';
  const card = document.createElement('div');
  card.className = 'engine';
  const cv = document.createElement('canvas');
  const say = document.createElement('div'); say.className = 'say';
  card.append(cv, say); el.append(card);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const size = () => {
    const r = cv.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  };
  size();

  let stage = null, si = 0, raf = 0, last = performance.now(), closing = 0;
  const finishAll = () => { closing = performance.now(); setTimeout(() => { cancelAnimationFrame(raf); el.style.display = 'none'; el.innerHTML = ''; onDone(); }, 900); };
  const next = () => {
    si += 1;
    if (si >= stages.length) { finishAll(); return; }
    setTimeout(() => start(stages[si]), 450);
  };
  const start = (name) => { stage = STAGES[name](W, H, { buzz, done: next }); say.textContent = hint[name] || ''; };

  const pt = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); stage && stage.down && stage.down(...pt(e)); });
  cv.addEventListener('pointermove', (e) => { stage && stage.move && stage.move(...pt(e)); });
  const up = (e) => { stage && stage.up && stage.up(...pt(e)); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  const frame = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (cv.getBoundingClientRect().width !== W) { size(); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (stage) { stage.step && stage.step(dt, t / 1000); stage.draw(ctx, t / 1000); }
    // Stage pips.
    for (let i = 0; i < stages.length; i++) {
      ctx.fillStyle = i < si || (i === si && stage && stage.complete) ? 'rgba(255,214,140,.95)' : 'rgba(255,255,255,.22)';
      ctx.beginPath(); ctx.arc(W - 18 - (stages.length - 1 - i) * 14, 16, 4, 0, TAU); ctx.fill();
    }
    if (closing) { ctx.fillStyle = `rgba(12,16,22,${clamp((t - closing) / 900, 0, 1)})`; ctx.fillRect(0, 0, W, H); }
    raf = requestAnimationFrame(frame);
  };
  start(stages[0]);
  raf = requestAnimationFrame(frame);
}

// A workbench / engine-bay backdrop: dark, warm light from above.
function backdrop(ctx, W, H, tint = '#2a2520') {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#3a3530'); g.addColorStop(1, tint);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const v = ctx.createRadialGradient(W / 2, H * 0.35, 10, W / 2, H * 0.5, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(255,230,190,.10)'); v.addColorStop(1, 'rgba(0,0,0,.45)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
function metal(ctx, x0, y0, x1, y1, a = '#d9dde2', b = '#6d747c') {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, b); g.addColorStop(0.3, a); g.addColorStop(0.55, '#f4f6f8'); g.addColorStop(0.8, a); g.addColorStop(1, b);
  return g;
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

const STAGES = {
  // ---------------------------------------------------------------- the spark plug
  plug(W, H, { buzz, done }) {
    const L = Math.min(W * 0.78, 520), cx = W / 2, cy = H * 0.5, x0 = cx - L / 2, s = L / 520;
    // The plug's parts, left to right (x in plug units 0..520, y half-heights).
    const parts = [
      { x: 0, w: 40, h: 13, kind: 'terminal' },
      { x: 40, w: 175, h: 30, kind: 'ceramic' },
      { x: 215, w: 30, h: 34, kind: 'collar' },
      { x: 245, w: 95, h: 46, kind: 'hex' },
      { x: 340, w: 18, h: 32, kind: 'washer' },
      { x: 358, w: 130, h: 28, kind: 'thread' },
      { x: 488, w: 32, h: 12, kind: 'tip' },
    ];
    const P = (u) => x0 + u * s;
    const outline = (c) => { c.beginPath(); for (const p of parts) c.rect(P(p.x), cy - p.h * s, p.w * s, p.h * 2 * s); c.rect(P(500), cy - 26 * s, 8 * s, 26 * s); };
    // Grime: its own canvas, painted only inside the plug's shape. Rubbing erases it under her finger.
    const gm = document.createElement('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1);
    gm.width = Math.round(W * dpr); gm.height = Math.round(H * dpr);
    const gc = gm.getContext('2d'); gc.scale(dpr, dpr);
    outline(gc); gc.save(); gc.clip();
    for (let i = 0; i < 900; i++) {
      const u = Math.random() * 520, x = P(u), y = cy + (Math.random() * 2 - 1) * 46 * s, r = (3 + Math.random() * 14) * s * (u > 330 ? 1.4 : 1);
      const a = 0.35 + Math.random() * 0.5;
      gc.fillStyle = Math.random() < 0.5 ? `rgba(28,22,16,${a})` : `rgba(58,44,30,${a})`;
      gc.beginPath(); gc.arc(x, y, r, 0, TAU); gc.fill();
    }
    gc.fillStyle = 'rgba(20,16,12,.55)'; gc.fillRect(P(340), cy - 46 * s, 180 * s, 92 * s);   // the business end is the worst
    gc.restore();
    // A coarse grid of the grime that's left, for the progress (cheap to keep).
    const cells = [], CW = 12;
    for (const p of parts) for (let u = p.x; u < p.x + p.w; u += CW) for (let v = -p.h; v < p.h; v += CW) cells.push({ x: P(u + CW / 2), y: cy + (v + CW / 2) * s, d: 1 });
    const total = cells.length;
    const flecks = [];
    let lastP = null, complete = false, rubbing = 0;
    const scrub = (x, y) => {
      const r = 20;
      gc.save(); gc.globalCompositeOperation = 'destination-out';
      const from = lastP || [x, y], n = Math.max(1, Math.ceil(Math.hypot(x - from[0], y - from[1]) / 5));
      for (let i = 1; i <= n; i++) {
        const px = lerp(from[0], x, i / n), py = lerp(from[1], y, i / n);
        const gr = gc.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        gc.fillStyle = gr; gc.beginPath(); gc.arc(px, py, r, 0, TAU); gc.fill();
        for (const c of cells) if (c.d > 0 && Math.abs(c.x - px) < r * 0.8 && Math.abs(c.y - py) < r * 0.8) {
          c.d -= 0.22;
          if (Math.random() < 0.35) flecks.push({ x: c.x + (Math.random() - 0.5) * 8, y: c.y, vx: (px - from[0]) * 3 + (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 40, r: 1 + Math.random() * 2.2, t: 0 });
        }
      }
      gc.restore();
      lastP = [x, y];
      const left = cells.filter((c) => c.d > 0).length / total;
      if (!complete && left < 0.08) {
        complete = true; buzz(25);
        gc.clearRect(0, 0, W, H);   // the last smudges go too
        setTimeout(done, 650);
      }
    };
    const st = {
      get complete() { return complete; },
      down(x, y) { lastP = null; scrub(x, y); rubbing = 1; },
      move(x, y) { if (lastP) { scrub(x, y); rubbing = 1; if (Math.random() < 0.08) buzz(6); } },
      up() { lastP = null; },
      step(dt) {
        rubbing = Math.max(0, rubbing - dt * 4);
        for (const f of flecks) { f.t += dt; f.vy += 600 * dt; f.x += f.vx * dt; f.y += f.vy * dt; }
        while (flecks.length && flecks[0].t > 1.2) flecks.shift();
      },
      draw(c, now) {
        backdrop(c, W, H);
        // A rag-worn bench under it, and its shadow.
        c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(cx + 10 * s, cy + 64 * s, L * 0.48, 12 * s, 0, 0, TAU); c.fill();
        for (const p of parts) {
          const x = P(p.x), w = p.w * s, h = p.h * s;
          if (p.kind === 'ceramic') {
            const g = c.createLinearGradient(0, cy - h, 0, cy + h);
            g.addColorStop(0, '#bfb9ad'); g.addColorStop(0.25, '#fbf8f1'); g.addColorStop(0.6, '#e9e3d6'); g.addColorStop(1, '#a59e90');
            c.fillStyle = g; rr(c, x, cy - h, w, h * 2, 10 * s); c.fill();
            c.strokeStyle = 'rgba(120,110,95,.45)'; c.lineWidth = 2 * s;
            for (let i = 1; i < 6; i++) { const rx = x + i * w / 6; c.beginPath(); c.moveTo(rx, cy - h + 2); c.quadraticCurveTo(rx + 5 * s, cy, rx, cy + h - 2); c.stroke(); }   // the ribs
          } else if (p.kind === 'hex') {
            c.fillStyle = metal(c, 0, cy - h, 0, cy + h, '#c7ccd2', '#5d646c'); c.fillRect(x, cy - h, w, h * 2);
            c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x, cy - h, w, h * 0.42); c.fillRect(x, cy + h * 0.58, w, h * 0.42);   // the flats
            c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.5 * s; c.beginPath(); c.moveTo(x, cy - h * 0.58); c.lineTo(x + w, cy - h * 0.58); c.moveTo(x, cy + h * 0.58); c.lineTo(x + w, cy + h * 0.58); c.stroke();
          } else if (p.kind === 'thread') {
            c.fillStyle = metal(c, 0, cy - h, 0, cy + h, '#b9bec4', '#4e555c'); c.fillRect(x, cy - h, w, h * 2);
            c.strokeStyle = 'rgba(40,44,48,.55)'; c.lineWidth = 2.2 * s;
            for (let u = 0; u < w + h; u += 9 * s) { c.beginPath(); c.moveTo(x + u, cy - h); c.lineTo(x + u - h * 0.5, cy + h); c.stroke(); }
          } else if (p.kind === 'tip') {
            c.fillStyle = metal(c, 0, cy - h, 0, cy + h, '#aab0b6', '#50565c'); c.fillRect(x, cy - h, w, h * 2);
          } else {
            c.fillStyle = metal(c, 0, cy - h, 0, cy + h, '#cfd3d8', '#646b73'); rr(c, x, cy - h, w, h * 2, 3 * s); c.fill();
          }
        }
        // The ground electrode: hooked over the centre one.
        c.strokeStyle = metal(c, 0, cy - 30 * s, 0, cy, '#c2c7cc', '#585e65'); c.lineWidth = 7 * s; c.lineCap = 'round';
        c.beginPath(); c.moveTo(P(488), cy + 22 * s); c.lineTo(P(512), cy + 22 * s); c.lineTo(P(512), cy - 4 * s); c.stroke();
        c.fillStyle = '#d7dadd'; c.fillRect(P(496), cy - 3 * s, 10 * s, 6 * s);
        // Grime over it.
        c.drawImage(gm, 0, 0, W, H);
        for (const f of flecks) { c.fillStyle = `rgba(30,24,18,${clamp(1 - f.t, 0, 1)})`; c.beginPath(); c.arc(f.x, f.y, f.r, 0, TAU); c.fill(); }
        if (complete) {   // a glint down its length
          const k = clamp((now % 10) / 0.6, 0, 1), gx = lerp(x0, x0 + L, k);
          const gl = c.createLinearGradient(gx - 40, 0, gx + 40, 0); gl.addColorStop(0, 'rgba(255,255,255,0)'); gl.addColorStop(0.5, 'rgba(255,255,255,.35)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
          c.save(); outline(c); c.clip(); c.fillStyle = gl; c.fillRect(gx - 40, 0, 80, H); c.restore();
        }
      },
    };
    return st;
  },

  // ---------------------------------------------------------------- the primer dome
  prime(W, H, { buzz, done }) {
    const k = Math.min(W / 560, H / 300), cx = W * 0.52, base = H * 0.62, R = 54 * k;
    let fill = 0.04, press = 0, held = false, complete = false, presses = 0, slug = [];
    const bubbles = Array.from({ length: 9 }, (_, i) => ({ a: Math.random() * TAU, r: (5 + Math.random() * 9) * k, d: Math.random() * 0.7, ph: Math.random() * 6 }));
    let inflow = 0;   // fuel being drawn up the feed line, 0..1 (an animation)
    const st = {
      get complete() { return complete; },
      down(x, y) {
        if (complete) return;
        if (Math.hypot(x - cx, y - (base - R * 0.55)) > R * 1.5) return;
        held = true; presses += 1; buzz(18);
        if (fill > 0.08) slug.push({ t: 0, amt: fill * 0.5 });   // what was in it goes down the return line
      },
      up() {
        if (!held) return; held = false;
        inflow = 1;   // springs back: draws fuel up from the tank
      },
      step(dt) {
        press = clamp(press + (held ? dt * 14 : -dt * 7), 0, 1);
        if (held) fill = Math.max(0.02, fill - dt * 0.9);
        if (inflow > 0) {
          const before = inflow; inflow = Math.max(0, inflow - dt * 1.6);
          const target = Math.min(1, 0.22 * presses + 0.06);
          fill += (target - fill) * (before - inflow) * 2.2;
        }
        for (const b of bubbles) { b.ph += dt * 3; b.d = Math.max(0, b.d - dt * 0.02); }
        for (const q of slug) q.t += dt * 1.4;
        slug = slug.filter((q) => q.t < 1.2);
        if (!complete && presses >= 5 && fill > 0.94 && inflow === 0 && !held) { complete = true; buzz(30); setTimeout(done, 700); }
      },
      draw(c, now) {
        backdrop(c, W, H, '#211e1b');
        // The tank (left, red plastic) and the carburetor body (die-cast, under the dome).
        c.fillStyle = 'rgba(0,0,0,.3)'; rr(c, W * 0.04 + 6, H * 0.2 + 8, W * 0.2, H * 0.62, 14 * k); c.fill();
        const tg = c.createLinearGradient(W * 0.04, 0, W * 0.24, 0); tg.addColorStop(0, '#7a1d16'); tg.addColorStop(0.35, '#c8362a'); tg.addColorStop(1, '#6d1812');
        c.fillStyle = tg; rr(c, W * 0.04, H * 0.2, W * 0.2, H * 0.62, 14 * k); c.fill();
        c.fillStyle = 'rgba(255,255,255,.12)'; rr(c, W * 0.06, H * 0.24, W * 0.03, H * 0.5, 6 * k); c.fill();
        const bw = 200 * k, bx = cx - bw / 2, by = base, bh = H - base + 10;
        c.fillStyle = metal(c, bx, 0, bx + bw, 0, '#a7acb0', '#4c5257'); rr(c, bx, by, bw, bh, 10 * k); c.fill();
        c.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 4; i++) c.fillRect(bx + 18 * k + i * 46 * k, by + 30 * k, 26 * k, 6 * k);
        // The fuel lines: feed from the tank's bottom into the dome, return out the right side.
        const feedY = base + 22 * k, retY = base + 12 * k;
        const tube = (pts, full, flow) => {
          c.lineCap = 'round'; c.lineJoin = 'round';
          c.strokeStyle = 'rgba(210,225,230,.35)'; c.lineWidth = 12 * k; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.stroke();
          if (full > 0) { c.strokeStyle = 'rgba(214,150,40,.85)'; c.lineWidth = 6 * k; c.setLineDash(flow); c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.stroke(); c.setLineDash([]); }
          c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2 * k; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1] - 3 * k) : c.moveTo(p[0], p[1] - 3 * k))); c.stroke();
        };
        const feed = [[W * 0.2, H * 0.78], [W * 0.3, H * 0.78], [W * 0.36, feedY], [cx - R * 0.7, feedY]];
        const ret = [[cx + R * 0.7, retY], [W * 0.78, retY], [W * 0.84, H * 0.5], [W * 0.84, H * 0.3], [W * 0.95, H * 0.3]];
        c.lineDashOffset = -now * 180;   // fuel running up the feed line while the dome refills
        tube(feed, fill > 0.05 || inflow > 0 ? 1 : 0, inflow > 0 ? [14 * k, 8 * k] : []);
        c.lineDashOffset = 0;
        tube(ret, 0, []);
        for (const q of slug) {   // a slug of fuel shoved down the return line
          const u = clamp(q.t, 0, 1), seg = ret.length - 1, f = u * seg, i = Math.min(seg - 1, Math.floor(f)), t = f - i;
          const x = lerp(ret[i][0], ret[i + 1][0], t), y = lerp(ret[i][1], ret[i + 1][1], t);
          c.fillStyle = 'rgba(214,150,40,.9)'; c.beginPath(); c.arc(x, y, 4 * k, 0, TAU); c.fill();
          c.strokeStyle = 'rgba(214,150,40,.7)'; c.lineWidth = 6 * k; c.beginPath(); c.moveTo(x, y);
          const u2 = clamp(q.t - 0.12 * q.amt * 3, 0, 1), f2 = u2 * seg, i2 = Math.min(seg - 1, Math.floor(f2)), t2 = f2 - i2;
          c.lineTo(lerp(ret[i2][0], ret[i2 + 1][0], t2), lerp(ret[i2][1], ret[i2 + 1][1], t2)); c.stroke();
        }
        // The dome: clear, on a black rubber flange; squashed while pressed.
        const sq = press, rx = R * (1 + 0.12 * sq), ry = R * (1 - 0.45 * sq);
        c.fillStyle = '#1b1c1e'; rr(c, cx - R * 1.3, base - 10 * k, R * 2.6, 16 * k, 8 * k); c.fill();
        c.save();
        c.beginPath(); c.ellipse(cx, base - 6 * k, rx, ry + 6 * k, 0, Math.PI, TAU); c.closePath(); c.clip();
        c.fillStyle = 'rgba(190,210,220,.10)'; c.fillRect(cx - rx, base - ry - 10 * k, rx * 2, ry + 10 * k);
        // Fuel inside, its surface sloshing.
        const level = base - 6 * k - (ry + 6 * k) * clamp(fill, 0, 1);
        c.fillStyle = 'rgba(214,150,40,.78)'; c.beginPath(); c.moveTo(cx - rx - 2, base);
        for (let x = -rx; x <= rx; x += 4) c.lineTo(cx + x, level + Math.sin(now * 7 + x * 0.12) * 2.2 * k * (1 - fill * 0.6));
        c.lineTo(cx + rx + 2, base); c.closePath(); c.fill();
        // Air bubbles, fewer and smaller as it fills.
        for (const b of bubbles) {
          const show = 1 - fill * 1.05 + b.d; if (show <= 0.05) continue;
          const bx2 = cx + Math.cos(b.a) * rx * 0.55, by2 = Math.max(level + 6 * k, base - 12 * k - ((b.ph * 6) % (ry * 0.9)));
          if (by2 < level) continue;
          c.strokeStyle = `rgba(255,240,210,${0.55 * show})`; c.lineWidth = 1.5; c.beginPath(); c.arc(bx2, by2, b.r * show, 0, TAU); c.stroke();
        }
        c.restore();
        // The dome's skin: a rim line and a hard highlight.
        c.strokeStyle = 'rgba(225,238,245,.55)'; c.lineWidth = 2.5 * k; c.beginPath(); c.ellipse(cx, base - 6 * k, rx, ry + 6 * k, 0, Math.PI, TAU); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 4 * k; c.lineCap = 'round'; c.beginPath(); c.ellipse(cx, base - 6 * k, rx * 0.72, (ry + 6 * k) * 0.78, 0, Math.PI * 1.18, Math.PI * 1.42); c.stroke();
        c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(cx + rx * 0.38, base - ry * 0.7, 3 * k, 0, TAU); c.fill();
        // A finger's press, while held.
        if (held) { c.fillStyle = 'rgba(225,190,160,.35)'; c.beginPath(); c.ellipse(cx, base - ry - 14 * k, 26 * k, 16 * k, 0, 0, TAU); c.fill(); }
        // Press count, small, by the dome.
        c.fillStyle = 'rgba(255,248,236,.55)'; c.font = `${12 * k}px system-ui`; c.textAlign = 'center';
        if (!complete) c.fillText('●'.repeat(Math.min(5, presses)) + '○'.repeat(Math.max(0, 5 - presses)), cx, base + 52 * k);
      },
    };
    return st;
  },

  // ---------------------------------------------------------------- the pull cord
  pull(W, H, { buzz, done }) {
    const k = Math.min(W / 560, H / 300);
    const hub = [W * 0.22, H * 0.42], HR = 74 * k, exit = [hub[0] + HR * 0.95, hub[1] + HR * 0.3];
    const rest = [exit[0] + 18 * k, exit[1] + 8 * k], MAX = Math.min(W * 0.66, 360 * k);
    let hand = [...rest], grab = null, held = false, pulled = 0, maxThis = 0, t0 = 0, spin = 0, spinV = 0, tries = 0, complete = false, cough = 0, running = 0, shake = 0;
    const smoke = [];
    const ex = [W * 0.86, H * 0.2];   // the exhaust
    const puff = (n, dark) => { for (let i = 0; i < n; i++) smoke.push({ x: ex[0], y: ex[1], vx: 20 + Math.random() * 50, vy: -30 - Math.random() * 40, r: 6 + Math.random() * 10, t: 0, dark }); };
    const lenOf = () => Math.hypot(hand[0] - exit[0], hand[1] - exit[1]);
    const st = {
      get complete() { return complete; },
      down(x, y) {
        if (complete) return;
        if (Math.hypot(x - hand[0], y - hand[1]) > 60 * k) return;
        held = true; grab = [x - hand[0], y - hand[1]]; t0 = performance.now(); maxThis = 0;
      },
      move(x, y) {
        if (!held) return;
        let hx = x - grab[0], hy = y - grab[1];
        const dx = hx - exit[0], dy = hy - exit[1], d = Math.hypot(dx, dy);
        if (d > MAX) { hx = exit[0] + dx / d * MAX; hy = exit[1] + dy / d * MAX; }
        const before = lenOf();
        hand = [hx, hy];
        const paid = lenOf() - before;
        if (paid > 0) { spinV = Math.max(spinV, paid * 60); pulled += paid; }
        maxThis = Math.max(maxThis, lenOf());
      },
      up() {
        if (!held) return; held = false;
        const secs = (performance.now() - t0) / 1000, long = maxThis > MAX * 0.8, fast = maxThis / Math.max(0.05, secs) > MAX * 1.6;
        if (long && fast) {
          tries += 1; shake = 0.4;
          if (tries < 3) { cough = 1; puff(4 + tries * 2, true); buzz(tries === 1 ? [30, 40, 20] : [30, 30, 30, 30, 40]); }
          else { complete = true; running = 1; puff(12, true); buzz([60, 40, 60, 40, 200]); setTimeout(done, 1400); }
        } else if (maxThis > MAX * 0.3) buzz(8);
      },
      step(dt, now) {
        if (!held) {   // the recoil winds it back in
          hand[0] += (rest[0] - hand[0]) * Math.min(1, dt * 14); hand[1] += (rest[1] - hand[1]) * Math.min(1, dt * 14);
          spinV = Math.max(spinV * Math.exp(-dt * 3), running ? 900 : 0);
        } else spinV *= Math.exp(-dt * 6);
        spin += spinV * dt * 0.02;
        cough = Math.max(0, cough - dt * 1.5); shake = Math.max(0, shake - dt);
        if (running && Math.random() < dt * 12) puff(1, false);
        for (const p of smoke) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 18; }
        while (smoke.length && smoke[0].t > 1.6) smoke.shift();
      },
      draw(c, now) {
        const jx = (running ? Math.sin(now * 90) * 1.6 : 0) + (shake ? Math.sin(now * 70) * 4 * shake : 0), jy = running ? Math.cos(now * 77) * 1.2 : 0;
        backdrop(c, W, H, '#1f1c19');
        c.save(); c.translate(jx, jy);
        // The engine's cowling behind the starter, and the exhaust stack.
        const cg = c.createLinearGradient(0, H * 0.05, 0, H * 0.85); cg.addColorStop(0, '#3a3f45'); cg.addColorStop(0.5, '#23272b'); cg.addColorStop(1, '#141618');
        c.fillStyle = cg; rr(c, W * 0.06, H * 0.08, W * 0.86, H * 0.7, 40 * k); c.fill();
        c.fillStyle = 'rgba(255,255,255,.06)'; rr(c, W * 0.1, H * 0.11, W * 0.6, H * 0.06, 20 * k); c.fill();
        c.fillStyle = metal(c, ex[0] - 12 * k, 0, ex[0] + 12 * k, 0, '#8d9297', '#3e4246'); rr(c, ex[0] - 12 * k, ex[1], 24 * k, H * 0.2, 6 * k); c.fill();
        // The recoil housing: a round cover with vents, the flywheel turning behind them.
        c.fillStyle = '#0f1113'; c.beginPath(); c.arc(hub[0], hub[1], HR + 6 * k, 0, TAU); c.fill();
        c.save(); c.beginPath(); c.arc(hub[0], hub[1], HR, 0, TAU); c.clip();
        c.fillStyle = '#5b6168'; c.fillRect(hub[0] - HR, hub[1] - HR, HR * 2, HR * 2);
        c.translate(hub[0], hub[1]); c.rotate(spin);
        for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); c.fillStyle = i % 2 ? '#7c838a' : '#40454a'; c.fillRect(-4 * k, HR * 0.3, 8 * k, HR * 0.7); }
        c.restore();
        // The cover over it: vent slots let the flywheel show through.
        c.save(); c.beginPath(); c.arc(hub[0], hub[1], HR, 0, TAU);
        for (let i = 0; i < 10; i++) { const a = i * TAU / 10; c.moveTo(hub[0] + Math.cos(a) * HR * 0.42, hub[1] + Math.sin(a) * HR * 0.42); c.arc(hub[0], hub[1], HR * 0.42, a, a + 0.32); c.arc(hub[0], hub[1], HR * 0.82, a + 0.32, a, true); c.closePath(); }
        const hg = c.createRadialGradient(hub[0] - HR * 0.3, hub[1] - HR * 0.4, 4, hub[0], hub[1], HR);
        hg.addColorStop(0, '#4a5057'); hg.addColorStop(1, '#1c1f22');
        c.fillStyle = hg; c.fill('evenodd'); c.restore();
        c.fillStyle = '#2b2f33'; c.beginPath(); c.arc(hub[0], hub[1], HR * 0.2, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.arc(hub[0] - HR * 0.06, hub[1] - HR * 0.06, HR * 0.07, 0, TAU); c.fill();
        // The cord's guide on the housing.
        c.fillStyle = '#2a2d30'; c.beginPath(); c.arc(exit[0], exit[1], 9 * k, 0, TAU); c.fill();
        c.restore();
        // The cord: braided, from the guide to the handle; slack, it sags.
        const L = lenOf(), slack = held ? clamp(1 - L / MAX, 0, 1) * 0.2 : 0.35;
        const mx = (exit[0] + jx + hand[0]) / 2, my = (exit[1] + jy + hand[1]) / 2 + 30 * k * slack;
        c.lineCap = 'round';
        c.strokeStyle = '#d8c9a3'; c.lineWidth = 6 * k; c.beginPath(); c.moveTo(exit[0] + jx, exit[1] + jy); c.quadraticCurveTo(mx, my, hand[0], hand[1]); c.stroke();
        c.strokeStyle = 'rgba(120,95,60,.75)'; c.lineWidth = 6 * k; c.setLineDash([3 * k, 5 * k]); c.lineDashOffset = -L * 0.6;
        c.beginPath(); c.moveTo(exit[0] + jx, exit[1] + jy); c.quadraticCurveTo(mx, my, hand[0], hand[1]); c.stroke(); c.setLineDash([]);
        // The T-handle: black rubber, grip ribs, turned along the cord.
        const ang = Math.atan2(hand[1] - my, hand[0] - mx);
        c.save(); c.translate(hand[0], hand[1]); c.rotate(ang + Math.PI / 2);
        c.fillStyle = '#121416'; rr(c, -38 * k, 4 * k, 76 * k, 22 * k, 11 * k); c.fill();
        c.fillStyle = '#2a2e32'; rr(c, -38 * k, 4 * k, 76 * k, 8 * k, 6 * k); c.fill();
        c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 2 * k; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 9 * k, 8 * k); c.lineTo(i * 9 * k, 24 * k); c.stroke(); }
        c.fillStyle = '#121416'; c.fillRect(-5 * k, -4 * k, 10 * k, 10 * k);
        c.restore();
        if (held) { c.fillStyle = 'rgba(225,190,160,.28)'; c.beginPath(); c.arc(hand[0], hand[1] + 12 * k, 26 * k, 0, TAU); c.fill(); }
        // Smoke from the stack: grey coughs, then a steady thin blue-grey once it runs.
        for (const p of smoke) { c.fillStyle = p.dark ? `rgba(70,70,72,${0.5 * (1 - p.t / 1.6)})` : `rgba(160,170,180,${0.3 * (1 - p.t / 1.6)})`; c.beginPath(); c.arc(p.x + jx, p.y + jy, p.r * k, 0, TAU); c.fill(); }
        // Where to pull: a faint arrow, until the first good pull.
        if (!tries && !held) {
          const a0 = [rest[0] + 30 * k, rest[1] + 10 * k], a1 = [rest[0] + MAX * 0.7, rest[1] + 40 * k], u = (now * 0.8) % 1;
          c.strokeStyle = `rgba(255,248,236,${0.35 * (1 - u)})`; c.lineWidth = 3 * k; c.setLineDash([8 * k, 8 * k]);
          c.beginPath(); c.moveTo(...a0); c.lineTo(lerp(a0[0], a1[0], u), lerp(a0[1], a1[1], u)); c.stroke(); c.setLineDash([]);
        }
      },
    };
    return st;
  },
};
