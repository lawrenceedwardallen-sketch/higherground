// The ⚙ tuning panel, shared by the swing course and the test rooms:
// sliders for the feel numbers in S.P. Changes apply at once, are saved on
// this phone, and "Copy numbers" gives Law a line to paste back to Claude,
// whose values then become the defaults.
export function setupTune($, S, setPaused) {
const TUNE_KEY = 'higherground.swing.tune5';  // older keys held numbers from earlier swings
const TUNE = [
  ['skimSpeed', 'Roof skim speed', 0, 800, 10, 'Swinging faster than this, her feet skim over roofs instead of landing'],
  ['glideSteer', 'Parasol steer', 0, 2500, 50, 'Parasol open: how hard ◀ ▶ push her'],
  ['glideSpeed', 'Parasol speed', 100, 700, 10, 'Parasol open: top sideways speed when steering'],
  ['glideDive', 'Parasol dive (▼)', 1, 5, 0.1, 'Holding ▼: sinks this many times faster'],
  ['glideFloat', 'Parasol float (▲)', 0.1, 1, 0.05, 'Holding ▲: sinks at this fraction'],
  ['glideFall', 'Parasol sink', 30, 400, 10, 'Parasol open: how fast she sinks (lower = floatier)'],
  ['glideDrag', 'Parasol drag', 0, 2, 0.05, 'Parasol open: sideways speed lost per second'],
  ['hookSpeed', 'Hook speed', 2000, 20000, 500, 'How fast the hook flies out: higher = less wait before it bites'],
  ['ropeGive', 'Rope give', 0, 0.9, 0.05, 'How softly the rope catches her: 0 snaps, higher is smoother'],
  ['pick', 'Aim help', 10, 120, 2, 'How close a touch must be to something to hook it'],
  ['zipSpeed', 'Zip down speed', 300, 2000, 50, 'Hook something below you: how fast she zips down to it'],
  ['airSlow', 'Air speed', 0.5, 1, 0.01, 'How fast she moves in the air (same arcs): lower = slower and floatier'],
  ['airBrake', 'Air brake', 0, 3, 0.05, 'Sideways speed lost per second after letting go: higher = shorter flights'],
  ['swingAssist', 'Swing assist', 0, 900, 20, 'Extra push along the swing in the way she is moving'],
  ['launch', 'Lift-off pull', 0, 900, 20, 'Shot from a roof: the yank into the swing'],
  ['releaseBoost', 'Release boost', 0.8, 1.5, 0.01, 'Speed multiplier when you let go'],
  ['releaseLift', 'Release lift', 0, 300, 10, 'Upward pop when you let go'],
  ['releaseForward', 'Release push', 0, 600, 10, 'Forward push when you let go'],
  ['pump', 'Swing pump', 0, 1400, 20, '◀ ▶ push along the rope'],
  ['maxRope', 'Reach', 200, 700, 10, 'How far the hook can go'],
  ['gravity', 'Gravity', 700, 2600, 50, 'How heavy she is'],
  ['maxSpeed', 'Top speed', 500, 1800, 25, 'Nothing goes faster than this'],
  ['airControl', 'Air steering', 0, 900, 20, '◀ ▶ push while in the air'],
  ['hopUp', 'Jump', 200, 800, 10, 'Jump off a roof'],
  ['waterLeap', 'Water leap', 200, 900, 10, 'Jump while swimming'],
  ['waterPull', 'Water haul', 200, 1200, 20, 'How fast a hook pulls her out of the water'],
  ['swimSpeed', 'Swim speed', 60, 300, 10, '◀ ▶ in the water'],
  ['climbSpeed', 'Climb speed', 30, 250, 5, 'Up walls and poles'],
  ['wallJumpX', 'Wall jump out', 100, 700, 10, 'Sideways kick off a wall'],
  ['wallJumpY', 'Wall jump up', 200, 800, 10, 'Upward kick off a wall'],
  ['walk', 'Walk speed', 60, 300, 10, 'Walking on roofs'],
  ['rain', 'Rain', 0, 1, 0.05, 'How hard it rains (levels can set this)'],
];
const DEFAULTS = Object.fromEntries(TUNE.map(([k]) => [k, S.P[k]]));
try { Object.assign(S.P, JSON.parse(localStorage.getItem(TUNE_KEY) || '{}')); } catch (e) { /* none saved */ }
const fmt = (v, step) => (step < 1 ? v.toFixed(2) : String(Math.round(v)));
function buildTune() {
  $('tuneRows').innerHTML = TUNE.map(([k, label, lo, hi, step, help]) => `<div class="trow" data-k="${k}"><div class="top"><b>${label}</b><button data-d="-1">−</button><output>${fmt(S.P[k], step)}</output><button data-d="1">+</button></div><input type="range" min="${lo}" max="${hi}" step="${step}" value="${S.P[k]}"><small>${help}${S.P[k] !== DEFAULTS[k] ? ` · default ${fmt(DEFAULTS[k], step)}` : ''}</small></div>`).join('');
}
function setTune(k, v) {
  const row = TUNE.find((r) => r[0] === k);
  const [, , lo, hi, step] = row;
  v = Math.max(lo, Math.min(hi, Math.round(v / step) * step));
  S.P[k] = +v.toFixed(4);
  const changed = Object.fromEntries(TUNE.filter(([kk]) => S.P[kk] !== DEFAULTS[kk]).map(([kk]) => [kk, S.P[kk]]));
  try { localStorage.setItem(TUNE_KEY, JSON.stringify(changed)); } catch (e) { /* storage off */ }
  const el = $('tuneRows').querySelector(`[data-k="${k}"]`);
  el.querySelector('output').textContent = fmt(S.P[k], step);
  el.querySelector('input').value = S.P[k];
}
$('tuneRows').addEventListener('input', (e) => { const r = e.target.closest('.trow'); if (r && e.target.type === 'range') setTune(r.dataset.k, +e.target.value); });
$('tuneRows').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-d]'); if (!b) return;
  const r = b.closest('.trow'), row = TUNE.find((x) => x[0] === r.dataset.k);
  setTune(row[0], S.P[row[0]] + +b.dataset.d * row[4]);
});
$('tuneBtn').onclick = () => { buildTune(); $('tune').classList.add('open'); setPaused(true); };
$('tuneClose').onclick = () => { $('tune').classList.remove('open'); $('tuneOut').style.display = 'none'; setPaused(false); };
$('tuneReset').onclick = () => { Object.assign(S.P, DEFAULTS); try { localStorage.removeItem(TUNE_KEY); } catch (e) { /* */ } buildTune(); };
$('tuneCopy').onclick = async () => {
  const text = `Higher Ground swing tune: ${JSON.stringify(Object.fromEntries(TUNE.map(([k]) => [k, S.P[k]])))}`;
  const out = $('tuneOut'); out.value = text; out.style.display = 'block'; out.select();
  try { await navigator.clipboard.writeText(text); $('tuneCopy').textContent = 'Copied ✓'; setTimeout(() => { $('tuneCopy').textContent = 'Copy numbers'; }, 1500); } catch (e) { /* select-all fallback above */ }
};
// Keep the panel's touches from reaching the game.
for (const ev of ['pointerdown', 'pointerup']) $('tune').addEventListener(ev, (e) => e.stopPropagation());

}
