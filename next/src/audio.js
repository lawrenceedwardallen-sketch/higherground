export function createAudio() {
  let context;
  let digGain;
  let pourGain;
  let digFilter;
  let quakeGain;
  let lastClink = 0;
  let thunderBuffer;

  function unlock() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return;
    }
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      context = new AudioContextClass();
      const length = context.sampleRate * 2;
      const rumbleBuffer = context.createBuffer(1, length, context.sampleRate);
      const grainsBuffer = context.createBuffer(1, length, context.sampleRate);
      const rumble = rumbleBuffer.getChannelData(0);
      const grains = grainsBuffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        rumble[i] = last * 3.5;
        grains[i] = Math.random() < 0.025 ? white : white * 0.12;
      }
      const loop = (buffer) => {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.start();
        return source;
      };
      pourGain = context.createGain();
      pourGain.gain.value = 0;
      const lowPass = context.createBiquadFilter();
      lowPass.type = 'lowpass';
      lowPass.frequency.value = 1400;
      loop(rumbleBuffer).connect(lowPass);
      lowPass.connect(pourGain);
      pourGain.connect(context.destination);

      digGain = context.createGain();
      digGain.gain.value = 0;
      digFilter = context.createBiquadFilter();
      digFilter.type = 'bandpass';
      digFilter.frequency.value = 500;
      digFilter.Q.value = 0.8;
      loop(grainsBuffer).connect(digFilter);
      digFilter.connect(digGain);
      digGain.connect(context.destination);

      thunderBuffer = rumbleBuffer;
      // Earthquake: the same rumble, much lower and louder.
      quakeGain = context.createGain();
      quakeGain.gain.value = 0;
      const deep = context.createBiquadFilter();
      deep.type = 'lowpass';
      deep.frequency.value = 140;
      loop(rumbleBuffer).connect(deep);
      deep.connect(quakeGain);
      quakeGain.connect(context.destination);
    } catch {
      context = undefined;
    }
  }

  function play(tool, count) {
    if (!context || !digGain || !pourGain) return;
    const now = context.currentTime;
    digGain.gain.setTargetAtTime(tool === 'dig' && count ? 0.9 : 0, now, 0.04);
    const pourLevel = tool === 'pour' ? 0.45 : tool === 'water' ? 0.3 : tool === 'torch' ? 0.55 : 0;
    pourGain.gain.setTargetAtTime(count ? pourLevel : 0, now, 0.06);
    if (count && tool === 'dig') {
      digFilter.frequency.setTargetAtTime(300 + Math.random() * 500, now, 0.02);
    }
  }

  // The pickaxe: a short bright clink on stone, at most every 70 ms.
  function clink() {
    if (!context) return;
    const now = context.currentTime;
    if (now - lastClink < 0.07) return;
    lastClink = now;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 1500 + Math.random() * 700;
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  // Thunder: a sharp crack, then a long low roll.
  function thunder() {
    if (!context || !thunderBuffer) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = thunderBuffer;
    source.playbackRate.value = 0.6 + Math.random() * 0.3;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + 1.2);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1.6, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.5, now + 0.4);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    source.start(now, Math.random());
    source.stop(now + 2.5);
  }

  function rumble(level) {
    if (!context || !quakeGain) return;
    quakeGain.gain.setTargetAtTime(level * 1.6, context.currentTime, 0.15);
  }

  // A soft three-note harp chime when a villager becomes an angel.
  function chime() {
    if (!context) return;
    const now = context.currentTime;
    [1318.5, 1568, 2093].forEach((freq, i) => {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = now + i * 0.09;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(start);
      osc.stop(start + 1);
    });
  }

  return { unlock, play, chime, clink, rumble, thunder };
}
