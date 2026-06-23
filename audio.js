const AudioEngine = (() => {
  let ctx = null;

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  function playBeat(hue) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const baseFreq = 110 + (hue / 360) * 55;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, ctx.currentTime);

    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.08, ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.5);
  }

  function playHit(quality) {
    if (!ctx) return;

    const freqMap = { perfect: 523.25, good: 392, miss: 130.81 };
    const freq = freqMap[quality] || 220;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const reverb = createReverb();

    osc.connect(gain);
    gain.connect(reverb);
    reverb.connect(ctx.destination);

    osc.type = quality === 'miss' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);

    if (quality === 'perfect') {
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, ctx.currentTime);
      gain2.gain.setValueAtTime(0.04, ctx.currentTime);
      gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      osc2.start(ctx.currentTime);
      osc2.stop(ctx.currentTime + 0.6);
    }

    const volume = quality === 'miss' ? 0.04 : 0.12;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (quality === 'perfect' ? 1.2 : 0.6));

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 1.5);
  }

  function createReverb() {
    const convolver = ctx.createConvolver();
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let i = 0; i < 2; i++) {
      const data = buffer.getChannelData(i);
      for (let j = 0; j < length; j++) {
        data[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / length, 2);
      }
    }
    convolver.buffer = buffer;
    return convolver;
  }

  return { init, resume, playBeat, playHit };
})();
