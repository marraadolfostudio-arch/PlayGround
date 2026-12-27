/* ---------------------------------------------------------
   Audio — synth procedurale (nessun asset esterno):
   effetti, tuoni e colonna sonora heavy metal malinconica strumentale.
   --------------------------------------------------------- */
export const Sound = (() => {
  let ctx = null, master = null, noiseBuffer = null, drumNoise = null, thunderNoise = null, muted = false;

  // ---- Musica ----
  const BPM = 84;
  const BEAT = 60 / BPM;
  const STEP = BEAT / 4;
  const TOTAL_BARS = 16;
  const TOTAL_STEPS = TOTAL_BARS * 16;

  let musicBus = null, leadIn = null;
  let driveCurve = null, leadCurve = null;
  let musicOn = false, musicTimer = null, nextStep = 0, nextStepTime = 0;

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /* Accordi (E minore) — root e basso in MIDI, arpeggio pulito in MIDI */
  const CHORDS = {
    Em: { root: 40, bass: 28, arp: [52, 59, 64, 67] },
    C:  { root: 36, bass: 36, arp: [48, 55, 60, 64] },
    G:  { root: 43, bass: 31, arp: [55, 62, 67, 71] },
    D:  { root: 38, bass: 38, arp: [50, 57, 62, 66] },
    Am: { root: 45, bass: 33, arp: [57, 64, 69, 72] },
    B:  { root: 47, bass: 35, arp: [59, 66, 71, 75] },
  };

  /* Progressione di 16 battute: i-VI-III-VII | i-VI-iv-V | VI-III-VII-i | VI-III-V-V */
  const PROGRESSION = [
    'Em', 'C', 'G', 'D',
    'Em', 'C', 'Am', 'B',
    'C', 'G', 'D', 'Em',
    'C', 'G', 'B', 'B',
  ];

  /* Melodia malinconica di chitarra solista (midi, battito iniziale, durata in battiti) */
  const MELODY = [
    [{ m: 71, b: 0, d: 1.4 }, { m: 69, b: 1.5, d: 0.5 }, { m: 67, b: 2, d: 1 }, { m: 64, b: 3, d: 1 }],
    [{ m: 67, b: 0, d: 1.4 }, { m: 64, b: 1.5, d: 0.5 }, { m: 66, b: 2, d: 1 }, { m: 67, b: 3, d: 1 }],
    [{ m: 71, b: 0, d: 1.9 }, { m: 74, b: 2, d: 1 }, { m: 71, b: 3, d: 1 }],
    [{ m: 69, b: 0, d: 2.4 }, { m: 66, b: 2.5, d: 0.5 }, { m: 69, b: 3, d: 1 }],
    [{ m: 64, b: 0, d: 1 }, { m: 67, b: 1, d: 1 }, { m: 71, b: 2, d: 1.4 }, { m: 69, b: 3.5, d: 0.5 }],
    [{ m: 67, b: 0, d: 1.4 }, { m: 66, b: 1.5, d: 0.5 }, { m: 64, b: 2, d: 2 }],
    [{ m: 72, b: 0, d: 1.4 }, { m: 71, b: 1.5, d: 0.5 }, { m: 69, b: 2, d: 1 }, { m: 72, b: 3, d: 1 }],
    [{ m: 66, b: 0, d: 1 }, { m: 71, b: 1, d: 2.8 }],
    [{ m: 76, b: 0, d: 1.9 }, { m: 74, b: 2, d: 1 }, { m: 72, b: 3, d: 1 }],
    [{ m: 71, b: 0, d: 1.4 }, { m: 69, b: 1.5, d: 0.5 }, { m: 67, b: 2, d: 2 }],
    [{ m: 69, b: 0, d: 1 }, { m: 66, b: 1, d: 1 }, { m: 69, b: 2, d: 1 }, { m: 74, b: 3, d: 1 }],
    [{ m: 76, b: 0, d: 2.4 }, { m: 74, b: 2.5, d: 0.5 }, { m: 71, b: 3, d: 1 }],
    [{ m: 72, b: 0, d: 1 }, { m: 76, b: 1, d: 1 }, { m: 74, b: 2, d: 1.4 }, { m: 72, b: 3.5, d: 0.5 }],
    [{ m: 71, b: 0, d: 1.4 }, { m: 74, b: 1.5, d: 0.5 }, { m: 71, b: 2, d: 2 }],
    [{ m: 66, b: 0, d: 1 }, { m: 71, b: 1, d: 1 }, { m: 69, b: 2, d: 1 }, { m: 66, b: 3, d: 1 }],
    [{ m: 71, b: 0, d: 3.6 }],
  ];

  const ARP_ORDER = [0, 1, 2, 3, 2, 1, 2, 1];

  function makeDriveCurve(amount) {
    const n = 1024;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * amount);
    }
    return curve;
  }

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.38;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 22;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.24;
      master.connect(comp);
      comp.connect(ctx.destination);

      noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      drumNoise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2.4), ctx.sampleRate);
      const ddata = drumNoise.getChannelData(0);
      for (let i = 0; i < ddata.length; i++) ddata[i] = Math.random() * 2 - 1;

      thunderNoise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 4.4), ctx.sampleRate);
      const tdata = thunderNoise.getChannelData(0);
      let last = 0;
      for (let i = 0; i < tdata.length; i++) {
        // rumore "bruno" per un rombo più pieno
        const white = Math.random() * 2 - 1;
        last = (last + 0.035 * white) / 1.035;
        tdata[i] = last * 3.2;
      }

      driveCurve = makeDriveCurve(4.4);
      leadCurve = makeDriveCurve(3.4);

      startDrone();
      initMusic();
      startMusic();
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
    const g = ctx.createGain(); g.gain.value = 0.04;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170; lp.Q.value = 0.7;
    // drone in mi minore (E1 + B1) per restare in armonia con la colonna sonora
    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 41.2;
    const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 61.74;
    const g2 = ctx.createGain(); g2.gain.value = 0.18;
    o2.connect(g2); g2.connect(lp);
    o1.connect(lp); lp.connect(g); g.connect(master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.015;
    lfo.connect(lfoGain); lfoGain.connect(g.gain);
    o1.start(); o2.start(); lfo.start();
  }

  /* =========================================================
     Musica heavy metal malinconica (solo strumentale)
     ========================================================= */
  function initMusic() {
    if (!ctx || musicBus) return;
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.92;
    musicBus.connect(master);

    leadIn = ctx.createGain();
    leadIn.gain.value = 1;
    const dry = ctx.createGain();
    dry.gain.value = 0.9;
    leadIn.connect(dry); dry.connect(musicBus);

    const delay = ctx.createDelay(1.2);
    delay.delayTime.value = BEAT * 0.75; // ottavo puntato
    const feedback = ctx.createGain();
    feedback.gain.value = 0.3;
    const wet = ctx.createGain();
    wet.gain.value = 0.2;
    leadIn.connect(delay); delay.connect(feedback); feedback.connect(delay);
    delay.connect(wet); wet.connect(musicBus);
  }

  function scheduleKick(t, vol) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator(); osc.type = 'sine';
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(g); g.connect(musicBus);
    osc.start(t); osc.stop(t + 0.3);
  }

  function scheduleSnare(t, vol) {
    if (!ctx || muted) return;
    const src = ctx.createBufferSource(); src.buffer = drumNoise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1100;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(musicBus);
    src.start(t); src.stop(t + 0.2);
    const osc = ctx.createOscillator(); osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, t);
    const og = ctx.createGain();
    og.gain.setValueAtTime(vol * 0.8, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(og); og.connect(musicBus);
    osc.start(t); osc.stop(t + 0.12);
  }

  function scheduleHat(t, vol, open = false) {
    if (!ctx || muted) return;
    const src = ctx.createBufferSource(); src.buffer = drumNoise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7200;
    const g = ctx.createGain();
    const dur = open ? 0.2 : 0.045;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(hp); hp.connect(g); g.connect(musicBus);
    src.start(t); src.stop(t + dur + 0.03);
  }

  function scheduleCrash(t, vol) {
    if (!ctx || muted) return;
    const src = ctx.createBufferSource(); src.buffer = drumNoise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4300;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
    src.connect(hp); hp.connect(g); g.connect(musicBus);
    src.start(t); src.stop(t + 1.7);
  }

  function scheduleTom(t, freq, vol) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator(); osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.35, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g); g.connect(musicBus);
    osc.start(t); osc.stop(t + 0.32);
  }

  function scheduleGuitarChord(rootMidi, t, dur, vol, palmMute) {
    if (!ctx || muted) return;
    const pre = ctx.createGain();
    pre.gain.value = palmMute ? 0.22 : 0.3;
    const shaper = ctx.createWaveShaper();
    shaper.curve = driveCurve;
    shaper.oversample = '2x';
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = palmMute ? 1150 : 2300;
    lp.Q.value = 0.9;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 82;
    const env = ctx.createGain();
    const peak = Math.max(0.0002, vol);
    const attack = 0.012;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(peak, t + attack);
    const sustainEnd = Math.max(t + attack + 0.005, t + dur - (palmMute ? 0.03 : 0.09));
    env.gain.setValueAtTime(peak, sustainEnd);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    pre.connect(shaper); shaper.connect(lp); lp.connect(hp); hp.connect(env); env.connect(musicBus);

    const offsets = [0, 7, 12];
    for (const off of offsets) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(mtof(rootMidi + off), t);
      osc.detune.value = off === 0 ? -4 : off === 7 ? 3 : 0;
      const g = ctx.createGain();
      g.gain.value = off === 12 ? 0.55 : 0.8;
      osc.connect(g); g.connect(pre);
      osc.start(t); osc.stop(t + dur + 0.06);
    }
  }

  function scheduleLeadNote(midi, t, dur, vol) {
    if (!ctx || muted) return;
    const f = mtof(midi);
    const pre = ctx.createGain(); pre.gain.value = 0.34;
    const shaper = ctx.createWaveShaper();
    shaper.curve = leadCurve;
    shaper.oversample = '2x';
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2450, t);
    lp.frequency.linearRampToValueAtTime(1750, t + Math.max(0.15, Math.min(dur, 1.3)));
    lp.Q.value = 1.1;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 170;
    const env = ctx.createGain();
    const attack = 0.035;
    const rel = Math.min(0.16, dur * 0.35);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(vol, t + attack);
    env.gain.setValueAtTime(vol, t + Math.max(attack + 0.01, dur - rel));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
    pre.connect(shaper); shaper.connect(lp); lp.connect(hp); hp.connect(env); env.connect(leadIn);

    const osc1 = ctx.createOscillator(); osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(f, t); osc1.detune.value = -5;
    const osc2 = ctx.createOscillator(); osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(f, t); osc2.detune.value = 6;
    const g1 = ctx.createGain(); g1.gain.value = 0.6;
    const g2 = ctx.createGain(); g2.gain.value = 0.5;
    osc1.connect(g1); g1.connect(pre);
    osc2.connect(g2); g2.connect(pre);

    if (dur > 0.35) {
      const lfo = ctx.createOscillator(); lfo.frequency.value = 5.3;
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0, t);
      lfoGain.gain.linearRampToValueAtTime(9, t + Math.min(dur * 0.6, 0.5));
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.detune); lfoGain.connect(osc2.detune);
      lfo.start(t); lfo.stop(t + dur + 0.15);
    }
    osc1.start(t); osc1.stop(t + dur + 0.12);
    osc2.start(t); osc2.stop(t + dur + 0.12);
  }

  function scheduleBass(midi, t, dur, vol) {
    if (!ctx || muted) return;
    const f = mtof(midi);
    const osc = ctx.createOscillator(); osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f, t);
    const sub = ctx.createOscillator(); sub.type = 'triangle';
    sub.frequency.setValueAtTime(f, t);
    const subG = ctx.createGain(); subG.gain.value = 0.75;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(430, t); lp.Q.value = 1.3;
    lp.frequency.exponentialRampToValueAtTime(210, t + Math.max(0.08, dur));
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(lp); sub.connect(subG); subG.connect(lp); lp.connect(env); env.connect(musicBus);
    osc.start(t); osc.stop(t + dur + 0.05);
    sub.start(t); sub.stop(t + dur + 0.05);
  }

  function scheduleCleanNote(midi, t, dur, vol) {
    if (!ctx || muted) return;
    const f = mtof(midi);
    const osc = ctx.createOscillator(); osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, t);
    const osc2 = ctx.createOscillator(); osc.type = 'sine';
    osc2.frequency.setValueAtTime(f * 2, t);
    const g2 = ctx.createGain(); g2.gain.value = 0.16;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2300;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(lp); osc2.connect(g2); g2.connect(lp); lp.connect(env); env.connect(leadIn);
    osc.start(t); osc.stop(t + dur + 0.05);
    osc2.start(t); osc2.stop(t + dur + 0.05);
  }

  function scheduleMusicStep(step, t) {
    if (!ctx || muted) return;
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const chord = CHORDS[PROGRESSION[bar]] || CHORDS.Em;

    // Chitarra ritmica: accordi di potenza aperti e palm-mute
    if (s === 0) scheduleGuitarChord(chord.root, t, 0.85 * BEAT, 0.14, false);
    else if (s === 4 || s === 8 || s === 12) scheduleGuitarChord(chord.root, t, 0.48 * BEAT, 0.125, false);
    else if (s === 2 || s === 6 || s === 10 || s === 14) scheduleGuitarChord(chord.root, t, 0.26 * BEAT, 0.075, true);
    else if (s === 11 || s === 15) scheduleGuitarChord(chord.root, t, 0.2 * BEAT, 0.065, true);

    // Basso
    if (s % 2 === 0) {
      const strong = s % 4 === 0;
      scheduleBass(chord.bass, t, strong ? 0.6 * BEAT : 0.36 * BEAT, strong ? 0.16 : 0.115);
    }

    // Batteria
    if (s === 0 || s === 6 || s === 8 || s === 10 || s === 14) {
      scheduleKick(t, s === 0 || s === 8 ? 0.45 : 0.33);
    }
    if (s === 4 || s === 12) scheduleSnare(t, 0.18);
    if (s % 2 === 0) scheduleHat(t, s % 4 === 0 ? 0.055 : 0.038);
    if (s === 0 && (bar === 0 || bar === 8)) scheduleCrash(t, 0.2);
    if ((bar === 7 || bar === 15) && s === 12) {
      // fill di cassa/tom sull'ultimo battito
      scheduleTom(t + STEP, 112, 0.21);
      scheduleTom(t + STEP * 2, 88, 0.2);
      scheduleSnare(t + STEP * 3, 0.19);
    }

    // Arpeggio pulito malinconico
    if (s % 2 === 0) {
      const idx = (s / 2) % 8;
      scheduleCleanNote(chord.arp[ARP_ORDER[idx]], t, 0.72 * BEAT, 0.04);
    }

    // Melodia solista
    if (s === 0) {
      const notes = MELODY[bar] || [];
      for (const n of notes) {
        scheduleLeadNote(n.m, t + n.b * BEAT, n.d * BEAT, 0.105);
      }
    }
  }

  function pumpMusic() {
    if (!ctx || !musicOn) return;
    if (ctx.state !== 'running') return;
    if (nextStepTime < ctx.currentTime - 0.3) nextStepTime = ctx.currentTime + 0.08;
    const horizon = ctx.currentTime + 0.7;
    let guard = 0;
    while (nextStepTime < horizon && guard < 32) {
      scheduleMusicStep(nextStep, nextStepTime);
      nextStepTime += STEP;
      nextStep = (nextStep + 1) % TOTAL_STEPS;
      guard++;
    }
  }

  function startMusic() {
    if (!ctx || !musicBus || musicOn) return;
    musicOn = true;
    nextStep = 0;
    nextStepTime = ctx.currentTime + 0.15;
    pumpMusic();
    musicTimer = setInterval(pumpMusic, 110);
  }

  /* Tuono: schiocco iniziale, rombo lungo e sub-basso */
  function thunder(delay = 0.5) {
    if (!ctx || muted || !thunderNoise) return;
    const t0 = ctx.currentTime + delay;

    const crack = ctx.createBufferSource();
    crack.buffer = drumNoise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, t0);
    bp.frequency.exponentialRampToValueAtTime(110, t0 + 0.5);
    bp.Q.value = 0.6;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, t0);
    cg.gain.exponentialRampToValueAtTime(0.34, t0 + 0.03);
    cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
    crack.connect(bp); bp.connect(cg); cg.connect(master);
    crack.start(t0); crack.stop(t0 + 0.85);

    const rumble = ctx.createBufferSource();
    rumble.buffer = thunderNoise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(260, t0 + 0.06);
    lp.frequency.exponentialRampToValueAtTime(55, t0 + 3.2);
    lp.Q.value = 0.8;
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.0001, t0 + 0.05);
    rg.gain.exponentialRampToValueAtTime(0.6, t0 + 0.35);
    rg.gain.exponentialRampToValueAtTime(0.24, t0 + 1.25);
    rg.gain.exponentialRampToValueAtTime(0.0001, t0 + 4.2);
    rumble.connect(lp); lp.connect(rg); rg.connect(master);
    rumble.start(t0 + 0.04); rumble.stop(t0 + 4.35);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(58, t0 + 0.1);
    sub.frequency.exponentialRampToValueAtTime(30, t0 + 2.2);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t0 + 0.08);
    sg.gain.exponentialRampToValueAtTime(0.3, t0 + 0.5);
    sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.6);
    sub.connect(sg); sg.connect(master);
    sub.start(t0 + 0.07); sub.stop(t0 + 2.7);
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
    thunder,
    get music() {
      return {
        enabled: musicOn,
        running: !!ctx && ctx.state === 'running',
        step: nextStep,
        bpm: BPM,
        bars: TOTAL_BARS,
      };
    },
  };
})();
