// Sound made on the fly (no audio files yet): the hiss of rain, and
// splashes. Starts on the first touch, as browsers require.
let ac = null, rainGain = null, master = null, noise = null;

function noiseBuffer() {
  const len = ac.sampleRate * 2, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
  // Pinkish noise: softer than white, closer to rain.
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i += 1) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527;
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
  }
  return b;
}

export function start() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain(); master.gain.value = 0.8; master.connect(ac.destination);
  noise = noiseBuffer();
  // Rain: looping noise, high-passed so it hisses rather than rumbles.
  const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
  rainGain = ac.createGain(); rainGain.gain.value = 0;
  src.connect(hp); hp.connect(lp); lp.connect(rainGain); rainGain.connect(master);
  src.start();
}

export function setRain(k) {
  if (!ac) return;
  rainGain.gain.setTargetAtTime(0.05 + 0.13 * k, ac.currentTime, 0.4);
}

// A splash: a burst of noise falling in pitch. size 0–1.
export function splash(size = 1) {
  if (!ac || ac.state !== 'running') return;
  const t = ac.currentTime;
  const src = ac.createBufferSource(); src.buffer = noise; src.playbackRate.value = 0.8 + Math.random() * 0.3;
  const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8;
  bp.frequency.setValueAtTime(1800 + 900 * size, t); bp.frequency.exponentialRampToValueAtTime(350, t + 0.35 + 0.3 * size);
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35 * size + 0.05, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.4 + 0.4 * size);
  src.connect(bp); bp.connect(g); g.connect(master);
  src.start(t, Math.random()); src.stop(t + 1);
}
// A soft paddle sound for swim strokes.
export function stroke() {
  if (!ac || ac.state !== 'running') return;
  const t = ac.currentTime;
  const src = ac.createBufferSource(); src.buffer = noise;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(250, t + 0.25);
  const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.04); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  src.connect(lp); lp.connect(g); g.connect(master);
  src.start(t, Math.random()); src.stop(t + 0.4);
}
