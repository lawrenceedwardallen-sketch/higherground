// Film the course bot playing the swing prototype on an emulated Pixel 7
// (915x412 landscape) and write an mp4 for Law.
//
//   node scripts/record.mjs [out.mp4] [--seconds N] [--fps 30] [--level demo | --room <name>]
//
// Needs Playwright (any install: set PLAYWRIGHT=/path/to/node_modules/playwright)
// and a Chrome or Chromium (CHROME=/path, default /usr/bin/google-chrome), and ffmpeg.
// The page runs in ?rec mode: no clock of its own; each video frame steps
// the physics exactly, doing the bot's logged inputs at the steps it made them.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { solve } from '../tests/bot.mjs';
import { solveRoute } from '../tests/routebot.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, d) => { const i = args.indexOf(name); return i >= 0 ? Number(args[i + 1]) : d; };
const out = resolve(args.find((a) => a.endsWith('.mp4')) || 'build.mp4');
const FPS = opt('--fps', 30);
const maxSec = opt('--seconds', 120);
const li = args.indexOf('--level'), levelName = li >= 0 ? args[li + 1] : null;
const ri = args.indexOf('--room'), roomName = ri >= 0 ? args[ri + 1] : null;

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');

console.log('bot: solving the course…');
let best, page_ = '/next/swing/?rec';
if (roomName) {
  const { ROOMS } = await import('../next/demo/rooms.js');
  best = solveRoute(ROOMS[roomName]());
  page_ = `/next/demo/?room=${roomName}&rec`;
} else if (levelName) {
  const { demoLevel } = await import('../next/demo/level.js');
  best = solveRoute({ demo: demoLevel }[levelName]());
  page_ = `/next/${levelName}/?rec`;
} else best = solve();
console.log(`bot: ${best.rescued ? 'finished' : 'did not finish'} in ${best.t.toFixed(1)} s, ${best.plan.length} inputs`);

const port = 8000 + Math.floor(Math.random() * 900);
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
const frames = mkdtempSync(join(tmpdir(), 'hg-rec-'));
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  for (let i = 0; i < 50; i += 1) { try { await page.goto(`http://127.0.0.1:${port}${page_}`); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  await page.waitForFunction(() => window.__rec);
  // Draw until the art and the rig are in and the world is baked.
  for (let i = 0; i < 400; i += 1) {
    if (await page.evaluate(() => { window.__rec.frame(); return window.__rec.ready(); })) break;
    await new Promise((r) => setTimeout(r, 25));
  }
  await page.evaluate((plan) => window.__rec.load(plan, { noDrones: true }), best.plan);
  let n = 0, tail = Infinity;
  for (; n < maxSec * FPS && tail > 0; n += 1) {
    const st = await page.evaluate((f) => window.__rec.frame(f), FPS);
    if (st.rescued && tail === Infinity) tail = 2.5 * FPS;
    tail -= 1;
    await page.screenshot({ path: join(frames, `${String(n).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 80 });
  }
  console.log(`filmed ${n} frames (${(n / FPS).toFixed(1)} s)`);
} finally {
  await browser.close();
  server.kill();
}
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(frames, '%05d.jpg'),
  '-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]);
rmSync(frames, { recursive: true, force: true });
writeFileSync(out.replace(/\.mp4$/, '.plan.json'), JSON.stringify(best.plan));
console.log(`wrote ${out}`);
