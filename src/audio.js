/* ---------------------------------------------------------
   Audio — piccolo synth procedurale (nessun asset esterno)
   --------------------------------------------------------- */
export const Sound = (() => {
  let ctx = null, master = null, noiseBuffer = null, muted = false;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.38;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp);
      comp.connect(ctx.destination);
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      startDrone();
      if (ctx.state === 'suspended') ctx.resume();
    } catch (err) { ctx = null; }
  }

  function tone(freq, dur, type = 'sine', vol = 0.15, slide = null, delay = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + dur + 0.04);
  }

  function noise(dur, vol, freq = 800, q = 1, delay = 0, sweepTo = null) {
    if (!ctx || muted || !noiseBuffer) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.value = q;
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(Math.max(30, sweepTo), t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(t); src.stop(t + dur + 0.05);
  }

  function startDrone() {
    const g = ctx.createGain(); g.gain.value = 0.055;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170; lp.Q.value = 0.7;
    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 49;
    const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 73.6;
    const g2 = ctx.createGain(); g2.gain.value = 0.18;
    o2.connect(g2); g2.connect(lp);
    o1.connect(lp); lp.connect(g); g.connect(master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain); lfoGain.connect(g.gain);
    o1.start(); o2.start(); lfo.start();
  }

  return {
    init,
    toggleMute() {
      muted = !muted;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.38, ctx.currentTime, 0.04);
      return muted;
    },
    isMuted() { return muted; },
    start() { tone(55, 0.9, 'sine', 0.28, 110); tone(82, 0.7, 'triangle', 0.08, 164, 0.05); noise(0.7, 0.14, 240, 0.8, 0, 70); },
    swing() { noise(0.2, 0.34, 1100, 1.3, 0, 240); tone(320, 0.14, 'sawtooth', 0.05, 110); },
    hit(crit) {
      tone(crit ? 170 : 120, 0.16, 'square', crit ? 0.2 : 0.15, 45);
      noise(crit ? 0.2 : 0.13, 0.42, crit ? 900 : 620, 1);
      if (crit) tone(880, 0.09, 'triangle', 0.1, 1320, 0.02);
    },
    hurt() { tone(180, 0.3, 'sawtooth', 0.22, 62); noise(0.16, 0.3, 320, 0.9); },
    growl() { tone(88, 0.32, 'sawtooth', 0.09, 140); noise(0.22, 0.12, 180, 1.2); },
    roar() { tone(62, 0.9, 'sawtooth', 0.26, 34); tone(96, 0.7, 'square', 0.1, 48, 0.05); noise(0.8, 0.3, 140, 0.8, 0, 50); },
    slam() { tone(58, 0.5, 'sine', 0.32, 28); noise(0.45, 0.4, 120, 0.7, 0, 40); },
    dash() { noise(0.24, 0.26, 1900, 0.8, 0, 430); tone(520, 0.16, 'sine', 0.06, 180); },
    death() { tone(230, 0.5, 'sawtooth', 0.17, 38); noise(0.42, 0.3, 300, 0.8, 0, 90); tone(90, 0.6, 'sine', 0.16, 42, 0.08); },
    pickup() { tone(660, 0.1, 'sine', 0.13); tone(880, 0.12, 'sine', 0.12, null, 0.07); tone(1320, 0.2, 'sine', 0.1, null, 0.14); },
    ui() { tone(440, 0.07, 'triangle', 0.1); },
    win() { [220, 277, 330, 440, 554, 660, 880].forEach((f, i) => tone(f, 0.7, 'sine', 0.13, null, i * 0.12)); noise(1.1, 0.08, 1600, 0.6, 0.2, 300); },
    sectorClear() { [196, 247, 294, 392, 494].forEach((f, i) => tone(f, 0.5, 'triangle', 0.12, null, i * 0.11)); noise(0.6, 0.06, 1200, 0.7, 0.1, 400); },
    lose() { [220, 164, 123, 82, 55].forEach((f, i) => tone(f, 0.9, 'sawtooth', 0.12, f * 0.82, i * 0.16)); },
  };
})();
