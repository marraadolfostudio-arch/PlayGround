/* ---------------------------------------------------------
   Audio — synth procedurale (nessun asset esterno):
   effetti, tuoni e colonna sonora heavy metal strumentale.
   Brano: 138 BPM, re minore, riff di chitarre doppiate,
   armonie in terze, doppia cassa e assoli melodici.
   --------------------------------------------------------- */
export const Sound = (() => {
  let ctx = null, master = null, noiseBuffer = null, drumNoise = null, thunderNoise = null, muted = false;

  // ---- Musica ----
  const BPM = 138;
  const BEAT = 60 / BPM;
  const STEP = BEAT / 4;
  const TOTAL_BARS = 32;
  const TOTAL_STEPS = TOTAL_BARS * 16;

  let musicBus = null, leadIn = null, rhythmL = null, rhythmR = null;
  let driveCurve = null, leadCurve = null, bassCurve = null;
  let musicOn = false, musicTimer = null, nextStep = 0, nextStepTime = 0;

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /* Accordi in re minore (root, bass, arpeggio pulito) */
  const CHORDS = {
    Dm: { root: 38, bass: 26, arp: [62, 69, 74, 77] },
    Bb: { root: 34, bass: 34, arp: [58, 65, 70, 74] },
    F:  { root: 41, bass: 29, arp: [65, 72, 77, 81] },
    C:  { root: 36, bass: 36, arp: [60, 67, 72, 76] },
    G:  { root: 43, bass: 31, arp: [55, 62, 67, 71] },
    A:  { root: 45, bass: 33, arp: [57, 64, 69, 73] },
    Am: { root: 45, bass: 33, arp: [57, 64, 69, 72] },
  };

  /* 32 battute divise in quattro sezioni da 8:
     A) riff principale   B) sezione melodica   C) riff aggressivo   D) assolo armonizzato */
  const PROGRESSION = [
    // A
    'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'G', 'A',
    // B
    'Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'G', 'A',
    // C
    'Dm', 'Dm', 'Bb', 'C', 'Dm', 'F', 'G', 'A',
    // D
    'Bb', 'C', 'Dm', 'Am', 'Bb', 'C', 'Dm', 'A',
  ];

  /* Melodia malinconica e aggressiva (midi, battito iniziale, durata in battiti).
     Le sezioni B e D vengono armonizzate in terze da una seconda chitarra. */
  const MELODY = [
    // A — risposte brevi al riff
    [], [], [], [],
    [{ m: 69, b: 0, d: 1.5 }, { m: 70, b: 1.5, d: 0.5 }, { m: 72, b: 2, d: 2 }],
    [{ m: 69, b: 0, d: 1 }, { m: 65, b: 1, d: 1 }, { m: 67, b: 2, d: 2 }],
    [{ m: 67, b: 0, d: 1.5 }, { m: 69, b: 1.5, d: 0.5 }, { m: 71, b: 2, d: 2 }],
    [{ m: 73, b: 0, d: 2.5 }, { m: 69, b: 2.5, d: 0.5 }, { m: 64, b: 3, d: 1 }],
    // B — tema malinconico, chitarre in armonia
    [{ m: 74, b: 0, d: 1.5 }, { m: 72, b: 1.5, d: 0.5 }, { m: 70, b: 2, d: 1 }, { m: 69, b: 3, d: 1 }],
    [{ m: 72, b: 0, d: 2 }, { m: 69, b: 2, d: 1 }, { m: 65, b: 3, d: 1 }],
    [{ m: 67, b: 0, d: 1.5 }, { m: 69, b: 1.5, d: 0.5 }, { m: 72, b: 2, d: 2 }],
    [{ m: 74, b: 0, d: 2.5 }, { m: 72, b: 2.5, d: 0.5 }, { m: 69, b: 3, d: 1 }],
    [{ m: 70, b: 0, d: 1 }, { m: 74, b: 1, d: 1 }, { m: 77, b: 2, d: 1.5 }, { m: 74, b: 3.5, d: 0.5 }],
    [{ m: 72, b: 0, d: 2 }, { m: 69, b: 2, d: 1 }, { m: 67, b: 3, d: 1 }],
    [{ m: 67, b: 0, d: 1.5 }, { m: 70, b: 1.5, d: 0.5 }, { m: 74, b: 2, d: 2 }],
    [{ m: 73, b: 0, d: 3 }, { m: 76, b: 3, d: 0.5 }, { m: 74, b: 3.5, d: 0.5 }],
    // C — accordi aperti e stabs
    [{ m: 62, b: 0, d: 0.75 }, { m: 62, b: 1, d: 0.5 }, { m: 65, b: 1.5, d: 0.5 }, { m: 69, b: 2, d: 2 }],
    [{ m: 69, b: 0, d: 1 }, { m: 72, b: 1, d: 0.5 }, { m: 74, b: 1.5, d: 0.5 }, { m: 72, b: 2, d: 2 }],
    [{ m: 70, b: 0, d: 1.5 }, { m: 69, b: 1.5, d: 0.5 }, { m: 65, b: 2, d: 1 }, { m: 67, b: 3, d: 1 }],
    [{ m: 64, b: 0, d: 2 }, { m: 67, b: 2, d: 1 }, { m: 72, b: 3, d: 1 }],
    [{ m: 74, b: 0, d: 1.5 }, { m: 77, b: 1.5, d: 0.5 }, { m: 76, b: 2, d: 1 }, { m: 74, b: 3, d: 1 }],
    [{ m: 72, b: 0, d: 1 }, { m: 69, b: 1, d: 1 }, { m: 65, b: 2, d: 2 }],
    [{ m: 67, b: 0, d: 1 }, { m: 71, b: 1, d: 1 }, { m: 74, b: 2, d: 1 }, { m: 77, b: 3, d: 1 }],
    [{ m: 76, b: 0, d: 2 }, { m: 73, b: 2, d: 1 }, { m: 69, b: 3, d: 1 }],
    // D — assolo malinconico in armonia, poi chiusura
    [{ m: 74, b: 0, d: 1 }, { m: 77, b: 1, d: 1 }, { m: 76, b: 2, d: 1 }, { m: 74, b: 3, d: 1 }],
    [{ m: 72, b: 0, d: 1.5 }, { m: 76, b: 1.5, d: 0.5 }, { m: 74, b: 2, d: 1 }, { m: 72, b: 3, d: 1 }],
    [{ m: 74, b: 0, d: 2 }, { m: 69, b: 2, d: 1 }, { m: 65, b: 3, d: 1 }],
    [{ m: 69, b: 0, d: 1 }, { m: 72, b: 1, d: 1 }, { m: 76, b: 2, d: 2 }],
    [{ m: 77, b: 0, d: 1.5 }, { m: 74, b: 1.5, d: 0.5 }, { m: 70, b: 2, d: 1 }, { m: 74, b: 3, d: 1 }],
    [{ m: 76, b: 0, d: 1 }, { m: 72, b: 1, d: 1 }, { m: 67, b: 2, d: 2 }],
    [{ m: 69, b: 0, d: 1 }, { m: 74, b: 1, d: 1 }, { m: 77, b: 2, d: 1 }, { m: 81, b: 3, d: 1 }],
    [{ m: 79, b: 0, d: 1.5 }, { m: 81, b: 1.5, d: 0.5 }, { m: 73, b: 2, d: 1.5 }, { m: 76, b: 3.5, d: 0.5 }],
  ];

  const ARP_ORDER = [0, 1, 2, 3, 2, 1, 2, 1];

  /* Pattern ritmici: 16 sedicesimi per battuta.
     2 = power chord aperto, 1 = palm mute, 0 = pausa */
  const RIFF_A = [2, 1, 1, 1, 1, 1, 2, 1, 2, 1, 1, 1, 1, 1, 1, 1];
  const RIFF_B = [2, 0, 1, 1, 0, 1, 0, 1, 2, 0, 1, 1, 0, 1, 2, 1];
  const RIFF_C = [2, 1, 2, 1, 1, 1, 2, 1, 2, 1, 2, 1, 1, 1, 1, 1];
  const RIFF_D = [2, 0, 0, 1, 0, 0, 1, 0, 2, 0, 0, 1, 0, 0, 1, 1];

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
      master.gain.value = 0.36;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 20;
      comp.ratio.value = 8;
      comp.attack.value = 0.003;
      comp.release.value = 0.22;
      master.connect(comp);
      comp.connect(ctx.destination);

      noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      drumNoise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2.4), ctx.sampleRate);
      const ddata = drumNoise.getChannelData(0);
      for (let i = 0; i < ddata.length; i++) ddata[i] = Math.random() * 2 - 1;

      thunderNoise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 5.4), ctx.sampleRate);
      const tdata = thunderNoise.getChannelData(0);
      let last = 0;
      for (let i = 0; i < tdata.length; i++) {
        // rumore "bruno" per un rombo pieno e profondo
        const white = Math.random() * 2 - 1;
        last = (last + 0.032 * white) / 1.032;
        tdata[i] = Math.max(-1, Math.min(1, last * 3.6));
      }

      driveCurve = makeDriveCurve(5.4);
      leadCurve = makeDriveCurve(4.2);
      bassCurve = makeDriveCurve(2.2);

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
    const g = ctx.createGain(); g.gain.value = 0.035;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 150; lp.Q.value = 0.7;
    // drone in re minore (D1 + A1) coerente con la colonna sonora
    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 36.71;
    const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 55.0;
    const g2 = ctx.createGain(); g2.gain.value = 0.16;
    o2.connect(g2); g2.connect(lp);
    o1.connect(lp); lp.connect(g); g.connect(master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain); lfoGain.connect(g.gain);
    o1.start(); o2.start(); lfo.start();
  }

  /* =========================================================
     Colonna sonora heavy metal strumentale
     ========================================================= */
  function initMusic() {
    if (!ctx || musicBus) return;
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.9;
    musicBus.connect(master);

    // chitarre ritmiche raddoppiate e panoramizzate
    const makeRhythmBus = (pan) => {
      const g = ctx.createGain();
      g.gain.value = 0.82;
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      g.connect(panner); panner.connect(musicBus);
      return g;
    };
    rhythmL = makeRhythmBus(-0.62);
    rhythmR = makeRhythmBus(0.62);

    // catena solista con delay
    leadIn = ctx.createGain();
    leadIn.gain.value = 1;
    const dry = ctx.createGain();
    dry.gain.value = 0.86;
    leadIn.connect(dry); dry.connect(musicBus);

    const delay = ctx.createDelay(1.2);
    delay.delayTime.value = BEAT * 0.75;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass'; damp.frequency.value = 2600;
    leadIn.connect(delay); delay.connect(damp); damp.connect(feedback); feedback.connect(delay);
    damp.connect(wet); wet.connect(musicBus);
  }

  function scheduleKick(t, vol) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator(); osc.type = 'sine';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.1);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g); g.connect(musicBus);
    osc.start(t); osc.stop(t + 0.28);
    // click di battuta per la doppia cassa
    const click = ctx.createBufferSource(); click.buffer = drumNoise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(vol * 0.22, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    click.connect(hp); hp.connect(cg); cg.connect(musicBus);
    click.start(t); click.stop(t + 0.05);
  }

  function scheduleSnare(t, vol) {
    if (!ctx || muted) return;
    const src = ctx.createBufferSource(); src.buffer = drumNoise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 950;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(musicBus);
    src.start(t); src.stop(t + 0.22);
    // corpo del rullante
    const osc = ctx.createOscillator(); osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, t);
    osc.frequency.exponentialRampToValueAtTime(150, t + 0.09);
    const og = ctx.createGain();
    og.gain.setValueAtTime(vol * 0.9, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(og); og.connect(musicBus);
    osc.start(t); osc.stop(t + 0.14);
  }

  function scheduleHat(t, vol, open = false) {
    if (!ctx || muted) return;
    const src = ctx.createBufferSource(); src.buffer = drumNoise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7600;
    const g = ctx.createGain();
    const dur = open ? 0.24 : 0.045;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(hp); hp.connect(g); g.connect(musicBus);
    src.start(t); src.stop(t + dur + 0.03);
  }

  function scheduleCrash(t, vol) {
    if (!ctx || muted) return;
    const src = ctx.createBufferSource(); src.buffer = drumNoise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.1);
    src.connect(hp); hp.connect(g); g.connect(musicBus);
    src.start(t); src.stop(t + 2.2);
  }

  function scheduleTom(t, freq, vol) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator(); osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.4, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.17);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(g); g.connect(musicBus);
    osc.start(t); osc.stop(t + 0.34);
  }

  /* Chitarra ritmica distorta: power chord (root, quinta, ottava, doppia ottava)
     con saturazione, simulazione di cono e leggero chorus di detune. */
  function scheduleGuitarChord(rootMidi, t, dur, vol, palmMute, pan = 0.6) {
    if (!ctx || muted) return;
    const out = pan < 0 ? rhythmL : rhythmR;
    if (!out) return;
    const pre = ctx.createGain();
    pre.gain.value = palmMute ? 0.17 : 0.26;
    const shaper = ctx.createWaveShaper();
    shaper.curve = driveCurve;
    shaper.oversample = '2x';

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 88;
    const peak = ctx.createBiquadFilter();
    peak.type = 'peaking'; peak.frequency.value = 2400; peak.Q.value = 1.1; peak.gain.value = 5.5;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = palmMute ? 1450 : 3600;
    lp.Q.value = 0.85;

    const env = ctx.createGain();
    const peakVol = Math.max(0.0002, vol);
    const attack = 0.008;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(peakVol, t + attack);
    const sustainEnd = Math.max(t + attack + 0.005, t + dur - (palmMute ? 0.022 : 0.075));
    env.gain.setValueAtTime(peakVol, sustainEnd);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    pre.connect(shaper); shaper.connect(hp); hp.connect(peak); peak.connect(lp); lp.connect(env); env.connect(out);

    const offsets = palmMute ? [0, 7, 12] : [0, 7, 12, 19];
    const detunes = palmMute ? [-5, 4, -2] : [-7, 6, -3, 5];
    for (let i = 0; i < offsets.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(mtof(rootMidi + offsets[i]), t);
      osc.detune.value = detunes[i] + (pan < 0 ? -2 : 2);
      const g = ctx.createGain();
      g.gain.value = i === 0 ? 0.9 : i === 1 ? 0.78 : i === 2 ? 0.56 : 0.34;
      osc.connect(g); g.connect(pre);
      osc.start(t); osc.stop(t + dur + 0.05);
    }
  }

  /* Chitarra solista distorta con vibrato e bending leggero */
  function scheduleLeadNote(midi, t, dur, vol, pan = 0) {
    if (!ctx || muted) return;
    const f = mtof(midi);
    const pre = ctx.createGain(); pre.gain.value = 0.32;
    const shaper = ctx.createWaveShaper();
    shaper.curve = leadCurve;
    shaper.oversample = '2x';
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 190;
    const peak = ctx.createBiquadFilter();
    peak.type = 'peaking'; peak.frequency.value = 2100; peak.Q.value = 1.4; peak.gain.value = 4;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3600, t);
    lp.frequency.linearRampToValueAtTime(2300, t + Math.max(0.15, Math.min(dur, 1.4)));
    lp.Q.value = 1.2;
    const env = ctx.createGain();
    const attack = 0.022;
    const rel = Math.min(0.14, dur * 0.32);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(vol, t + attack);
    env.gain.setValueAtTime(vol, t + Math.max(attack + 0.01, dur - rel));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);

    let tail = env;
    if (pan !== 0) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      env.connect(panner); tail = panner;
    }
    pre.connect(shaper); shaper.connect(hp); hp.connect(peak); peak.connect(lp); lp.connect(env); tail.connect(leadIn);

    const osc1 = ctx.createOscillator(); osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(f, t); osc1.detune.value = -6;
    const osc2 = ctx.createOscillator(); osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(f, t); osc2.detune.value = 7;
    const osc3 = ctx.createOscillator(); osc3.type = 'square';
    osc3.frequency.setValueAtTime(f * 0.5, t);
    const g1 = ctx.createGain(); g1.gain.value = 0.58;
    const g2 = ctx.createGain(); g2.gain.value = 0.5;
    const g3 = ctx.createGain(); g3.gain.value = 0.12;
    osc1.connect(g1); g1.connect(pre);
    osc2.connect(g2); g2.connect(pre);
    osc3.connect(g3); g3.connect(pre);

    if (dur > 0.3) {
      const lfo = ctx.createOscillator(); lfo.frequency.value = 5.6;
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0, t);
      lfoGain.gain.linearRampToValueAtTime(11, t + Math.min(dur * 0.55, 0.55));
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.detune); lfoGain.connect(osc2.detune);
      lfo.start(t); lfo.stop(t + dur + 0.15);
    }
    // leggero "scoop" di intonazione all'attacco
    if (dur > 0.22) {
      for (const o of [osc1, osc2]) {
        o.detune.setValueAtTime(-70, t);
        o.detune.linearRampToValueAtTime(o === osc1 ? -6 : 7, t + 0.055);
      }
    }
    osc1.start(t); osc1.stop(t + dur + 0.12);
    osc2.start(t); osc2.stop(t + dur + 0.12);
    osc3.start(t); osc3.stop(t + dur + 0.12);
  }

  function scheduleBass(midi, t, dur, vol, gritty = false) {
    if (!ctx || muted) return;
    const f = mtof(midi);
    const osc = ctx.createOscillator(); osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f, t);
    const sub = ctx.createOscillator(); sub.type = 'triangle';
    sub.frequency.setValueAtTime(f, t);
    const subG = ctx.createGain(); subG.gain.value = 0.85;
    const shaper = ctx.createWaveShaper(); shaper.curve = bassCurve; shaper.oversample = '2x';
    const pre = ctx.createGain(); pre.gain.value = gritty ? 1.5 : 1.0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(gritty ? 760 : 520, t); lp.Q.value = 1.5;
    lp.frequency.exponentialRampToValueAtTime(220, t + Math.max(0.08, dur));
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(pre); sub.connect(subG); subG.connect(pre);
    pre.connect(shaper); shaper.connect(lp); lp.connect(env); env.connect(musicBus);
    osc.start(t); osc.stop(t + dur + 0.05);
    sub.start(t); sub.stop(t + dur + 0.05);
  }

  /* Arpeggio pulito in sottofondo (chitarra acustica/clean) */
  function scheduleCleanNote(midi, t, dur, vol) {
    if (!ctx || muted) return;
    const f = mtof(midi);
    const osc = ctx.createOscillator(); osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, t);
    const osc2 = ctx.createOscillator(); osc.type = 'sine';
    osc2.frequency.setValueAtTime(f * 2, t);
    const g2 = ctx.createGain(); g2.gain.value = 0.14;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(lp); osc2.connect(g2); g2.connect(lp); lp.connect(env); env.connect(leadIn);
    osc.start(t); osc.stop(t + dur + 0.05);
    osc2.start(t); osc2.stop(t + dur + 0.05);
  }

  function rhythmPatternForBar(bar) {
    if (bar < 8) return RIFF_A;
    if (bar < 16) return RIFF_B;
    if (bar < 24) return RIFF_C;
    return RIFF_D;
  }

  function scheduleMusicStep(step, t) {
    if (!ctx || muted) return;
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const section = Math.floor(bar / 8); // 0 A, 1 B, 2 C, 3 D
    const chord = CHORDS[PROGRESSION[bar]] || CHORDS.Dm;

    /* --- Chitarre ritmiche doppiate (L/R) --- */
    const pattern = rhythmPatternForBar(bar);
    const hit = pattern[s];
    if (hit === 2) {
      const dur = s === 0 || s === 8 ? 0.34 * BEAT : 0.28 * BEAT;
      scheduleGuitarChord(chord.root, t, Math.max(0.11, dur), 0.115, false, -0.62);
      scheduleGuitarChord(chord.root, t + 0.006, Math.max(0.11, dur), 0.11, false, 0.62);
    } else if (hit === 1) {
      const dur = 0.13 * BEAT + 0.055;
      scheduleGuitarChord(chord.root, t, dur, 0.058, true, -0.62);
      scheduleGuitarChord(chord.root, t + 0.004, dur, 0.055, true, 0.62);
    }

    /* --- Basso --- */
    if (s === 0 || (hit === 2) || (s % 4 === 2 && section % 2 === 1)) {
      const strong = s === 0 || s === 8;
      scheduleBass(chord.bass, t, strong ? 0.5 * BEAT : 0.24 * BEAT, strong ? 0.19 : 0.145, true);
    }

    /* --- Batteria --- */
    // doppia cassa: sedicesimi nelle sezioni aggressive, ottavi nelle melodiche
    if (section === 0 || section === 2 || section === 3) {
      if (s % 2 === 0 || s === 3 || s === 7 || s === 11 || s === 15) scheduleKick(t, s % 4 === 0 ? 0.48 : 0.34);
    } else if (s % 2 === 0) {
      scheduleKick(t, s % 4 === 0 ? 0.44 : 0.3);
    }
    if (s === 4 || s === 12) scheduleSnare(t, 0.24);
    if (s === 15 && (bar % 8 === 3 || bar % 8 === 7)) scheduleSnare(t, 0.16);
    if (s % 2 === 0) scheduleHat(t, s % 4 === 0 ? 0.07 : 0.045);
    else if (section === 2 && bar % 2 === 0) scheduleHat(t, 0.03);
    if (s === 0 && (bar % 8 === 0)) scheduleCrash(t, 0.27);
    if (s === 8 && bar % 8 === 0) scheduleCrash(t, 0.15);
    if ((bar % 8 === 7) && s >= 12) {
      // fill di tom sull'ultimo battito
      const idx = s - 12;
      if (idx === 0) { scheduleTom(t, 132, 0.22); scheduleTom(t + STEP, 108, 0.22); }
      if (idx === 2) { scheduleTom(t, 90, 0.24); scheduleTom(t + STEP, 74, 0.24); }
    }
    if (bar % 8 === 3 && s >= 14) {
      scheduleTom(t, 120 - (s - 14) * 26, 0.2);
    }

    /* --- Arpeggio pulito (solo nelle sezioni melodiche) --- */
    if ((section === 1) && s % 2 === 0) {
      const idx = (s / 2) % 8;
      scheduleCleanNote(chord.arp[ARP_ORDER[idx]] + 12, t, 0.7 * BEAT, 0.028);
    }

    /* --- Chitarra solista / armonie --- */
    if (s === 0) {
      const notes = MELODY[bar] || [];
      const harmonized = section === 1 || section === 3;
      const leadVol = section === 2 ? 0.082 : 0.1;
      for (const n of notes) {
        const noteT = t + n.b * BEAT;
        const noteDur = n.d * BEAT;
        scheduleLeadNote(n.m, noteT, noteDur, leadVol, harmonized ? -0.28 : 0);
        if (harmonized) {
          // armonia in terze minori/maggiori coerente con la scala di re minore
          const lower = n.m - 3;
          scheduleLeadNote(lower, noteT + 0.004, noteDur, leadVol * 0.72, 0.42);
        }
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

  /* Tuono: schiocco secco, boato sub-basso, rombo lungo e rimbombi */
  function thunder(delay = 0.5) {
    if (!ctx || muted || !thunderNoise) return;
    const t0 = ctx.currentTime + delay;

    // schiocco iniziale
    const crack = ctx.createBufferSource();
    crack.buffer = drumNoise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, t0);
    bp.frequency.exponentialRampToValueAtTime(95, t0 + 0.55);
    bp.Q.value = 0.55;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, t0);
    cg.gain.exponentialRampToValueAtTime(0.78, t0 + 0.025);
    cg.gain.exponentialRampToValueAtTime(0.14, t0 + 0.35);
    cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.85);
    crack.connect(bp); bp.connect(cg); cg.connect(master);
    crack.start(t0); crack.stop(t0 + 0.95);

    // secondo schiocco più lontano
    const crack2 = ctx.createBufferSource();
    crack2.buffer = drumNoise;
    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'lowpass'; bp2.frequency.setValueAtTime(900, t0 + 0.2);
    bp2.frequency.exponentialRampToValueAtTime(160, t0 + 1.3);
    const cg2 = ctx.createGain();
    cg2.gain.setValueAtTime(0.0001, t0 + 0.16);
    cg2.gain.exponentialRampToValueAtTime(0.36, t0 + 0.24);
    cg2.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.5);
    crack2.connect(bp2); bp2.connect(cg2); cg2.connect(master);
    crack2.start(t0 + 0.16); crack2.stop(t0 + 1.6);

    // rombo principale (rumore bruno filtrato)
    const rumble = ctx.createBufferSource();
    rumble.buffer = thunderNoise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(330, t0 + 0.04);
    lp.frequency.exponentialRampToValueAtTime(42, t0 + 4.3);
    lp.Q.value = 1.0;
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.0001, t0 + 0.03);
    rg.gain.exponentialRampToValueAtTime(0.98, t0 + 0.32);
    rg.gain.exponentialRampToValueAtTime(0.46, t0 + 1.5);
    rg.gain.exponentialRampToValueAtTime(0.2, t0 + 3.2);
    rg.gain.exponentialRampToValueAtTime(0.0001, t0 + 5.2);
    rumble.connect(lp); lp.connect(rg); rg.connect(master);
    rumble.start(t0 + 0.02); rumble.stop(t0 + 5.35);

    // rimbombo secondario più cupo
    const rumble2 = ctx.createBufferSource();
    rumble2.buffer = thunderNoise;
    rumble2.playbackRate.value = 0.72;
    const lp2 = ctx.createBiquadFilter();
    lp2.type = 'lowpass'; lp2.frequency.value = 130; lp2.Q.value = 0.8;
    const rg2 = ctx.createGain();
    rg2.gain.setValueAtTime(0.0001, t0 + 0.25);
    rg2.gain.exponentialRampToValueAtTime(0.55, t0 + 0.9);
    rg2.gain.exponentialRampToValueAtTime(0.0001, t0 + 5.0);
    rumble2.connect(lp2); lp2.connect(rg2); rg2.connect(master);
    rumble2.start(t0 + 0.25); rumble2.stop(t0 + 5.1);

    // sub-basso: colpo iniziale + coda lunga
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(74, t0 + 0.04);
    sub.frequency.exponentialRampToValueAtTime(26, t0 + 2.6);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t0 + 0.03);
    sg.gain.exponentialRampToValueAtTime(0.62, t0 + 0.18);
    sg.gain.exponentialRampToValueAtTime(0.3, t0 + 0.9);
    sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 3.1);
    sub.connect(sg); sg.connect(master);
    sub.start(t0 + 0.03); sub.stop(t0 + 3.2);

    const boom = ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(58, t0);
    boom.frequency.exponentialRampToValueAtTime(24, t0 + 0.9);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, t0);
    bg.gain.exponentialRampToValueAtTime(0.72, t0 + 0.06);
    bg.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.15);
    boom.connect(bg); bg.connect(master);
    boom.start(t0); boom.stop(t0 + 1.25);
  }

  return {
    init,
    toggleMute() {
      muted = !muted;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.36, ctx.currentTime, 0.04);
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
    armor() { tone(196, 0.18, 'triangle', 0.16); tone(392, 0.22, 'triangle', 0.13, null, 0.06); tone(784, 0.3, 'sine', 0.1, null, 0.12); noise(0.2, 0.14, 2400, 1.2, 0.05); },
    armorHit() { tone(520, 0.13, 'square', 0.12, 300); tone(240, 0.2, 'triangle', 0.11, 140, 0.01); noise(0.16, 0.3, 2200, 1.5, 0, 1100); },
    armorBreak() { noise(0.42, 0.42, 1500, 0.7, 0, 220); tone(140, 0.4, 'sawtooth', 0.2, 42); tone(74, 0.55, 'sine', 0.24, 38, 0.04); },
    rubble() { noise(0.7, 0.5, 180, 0.55, 0, 46); tone(48, 0.65, 'sine', 0.34, 26); noise(0.35, 0.22, 900, 0.8, 0.05, 180); },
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
        key: 'D minor',
        style: 'heavy-metal',
      };
    },
  };
})();
