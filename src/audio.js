export function createAudio() {
  let context;
  let digGain;
  let pourGain;
  let digFilter;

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
    } catch {
      context = undefined;
    }
  }

  function play(tool, count) {
    if (!context || !digGain || !pourGain) return;
    const now = context.currentTime;
    digGain.gain.setTargetAtTime(tool === 'dig' && count ? 0.9 : 0, now, 0.04);
    const pourLevel = tool === 'pour' ? 0.45 : tool === 'water' ? 0.3 : 0;
    pourGain.gain.setTargetAtTime(count ? pourLevel : 0, now, 0.06);
    if (count && tool === 'dig') {
      digFilter.frequency.setTargetAtTime(300 + Math.random() * 500, now, 0.02);
    }
  }

  return { unlock, play };
}
