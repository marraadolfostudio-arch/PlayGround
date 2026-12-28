/* ---------------------------------------------------------
   Audio — synth procedurale (nessun asset esterno):
   effetti, tuoni e colonna sonora hard rock strumentale.
   Brano: "Autostrada di Cenere" — 126 BPM, mi minore,
   riff di chitarre overdrive raddoppiate, batteria dritta,
   basso trascinato e assolo blues-rock. Solo strumentale.
   --------------------------------------------------------- */
export const Sound = (() => {
  let ctx = null, master = null, noiseBuffer = null, drumNoise = null, thunderNoise = null, muted = false;

  // ---- Musica ----
  const BPM = 126;
  const BEAT = 60 / BPM;
  const STEP = BEAT / 4;
  const TOTAL_BARS = 32;
  const TOTAL_STEPS = TOTAL_BARS * 16;

  let musicBus = null, leadIn = null, rhythmL = null, rhythmR = null;
  let driveCurve = null, leadCurve = null, bassCurve = null;
  let musicOn = false, musicTimer = null, nextStep = 0, nextStepTime = 0;

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /* Accordi di forza in mi minore (fondamentale, quinta e ottava) */
  const CHORDS = {
    E5: { root: 40, bass: 28 },
    G5: { root: 43, bass: 31 },
    A5: { root: 45, bass: 33 },
    C5: { root: 48, bass: 36 },
    D5: { root: 50, bass: 38 },
    B5: { root: 47, bass: 35 },
  };

  /* 32 battute divise in quattro sezioni da 8:
     A) riff principale: cavalcata rock dritta
     B) strofa: groove sincopato e tema chitarra
     C) break: metà tempo pesante, poi ripartenza
     D) assolo blues-rock e chiusura */
  const PROGRESSION = [
    // A
    'E5', 'E5', 'G5', 'D5', 'A5', 'A5', 'C5', 'D5',
    // B
    'E5', 'G5', 'A5', 'E5', 'E5', 'G5', 'D5', 'B5',
    // C
    'C5', 'C5', 'D5', 'D5', 'E5', 'E5', 'B5', 'B5',
    // D
    'E5', 'G5', 'A5', 'C5', 'D5', 'B5', 'E5', 'E5',
  ];

  /* Fraseggi solisti blues-rock in mi minore (midi, battito, durata in battiti).
     Risposte cantabili sul riff, poi lick pentatonici e assolo. */
  const MELODY = [
    // A — riff protagonista, risposte blues in coda
    [], [], [], [],
    [{ m: 69, b: 0, d: 0.5 }, { m: 71, b: 0.5, d: 0.5 }, { m: 74, b: 1, d: 0.5 }, { m: 76, b: 1.5, d: 0.5 }, { m: 79, b: 2, d: 1 }, { m: 76, b: 3, d: 1 }],
    [{ m: 81, b: 0, d: 1.5 }, { m: 79, b: 1.5, d: 0.5 }, { m: 76, b: 2, d: 1 }, { m: 74, b: 3, d: 1 }],
    [{ m: 72, b: 0, d: 0.5 }, { m: 74, b: 0.5, d: 0.5 }, { m: 76, b: 1, d: 1 }, { m: 74, b: 2, d: 1 }, { m: 71, b: 3, d: 1 }],
    [{ m: 69, b: 0, d: 0.5 }, { m: 71, b: 0.5, d: 0.5 }, { m: 74, b: 1, d: 1 }, { m: 76, b: 2, d: 1.5 }],
    // B — tema cantabile, chitarre gemelle in terze
    [{ m: 76, b: 0, d: 2 }, { m: 79, b: 2, d: 0.5 }, { m: 76, b: 2.5, d: 0.5 }, { m: 74, b: 3, d: 1 }],
    [{ m: 71, b: 0, d: 1 }, { m: 74, b: 1, d: 1 }, { m: 76, b: 2, d: 2 }],
    [{ m: 69, b: 0, d: 1 }, { m: 71, b: 1, d: 0.5 }, { m: 74, b: 1.5, d: 0.5 }, { m: 76, b: 2, d: 1 }, { m: 74, b: 3, d: 1 }],
    [{ m: 71, b: 0, d: 2.5 }, { m: 69, b: 2.5, d: 0.5 }, { m: 67, b: 3, d: 1 }],
    [{ m: 76, b: 0, d: 2 }, { m: 79, b: 2, d: 0.5 }, { m: 81, b: 2.5, d: 0.5 }, { m: 79, b: 3, d: 1 }],
    [{ m: 74, b: 0, d: 1 }, { m: 71, b: 1, d: 1 }, { m: 74, b: 2, d: 1.5 }, { m: 76, b: 3.5, d: 0.5 }],
    [{ m: 74, b: 0, d: 1 }, { m: 76, b: 1, d: 0.5 }, { m: 74, b: 1.5, d: 0.5 }, { m: 71, b: 2, d: 1.5 }],
    [{ m: 71, b: 0, d: 1 }, { m: 74, b: 1, d: 0.5 }, { m: 76, b: 1.5, d: 0.5 }, { m: 79, b: 2, d: 1.5 }],
    // C — break a metà tempo, spazi blues, poi ripartenza
    [{ m: 72, b: 0, d: 2.5 }, { m: 76, b: 2.5, d: 0.5 }, { m: 79, b: 3, d: 1 }],
    [],
    [{ m: 74, b: 0, d: 2 }, { m: 71, b: 2, d: 1 }, { m: 74, b: 3, d: 1 }],
    [],
    [{ m: 69, b: 0, d: 0.5 }, { m: 71, b: 0.5, d: 0.5 }, { m: 74, b: 1, d: 0.5 }, { m: 76, b: 1.5, d: 0.5 }, { m: 79, b: 2, d: 1 }, { m: 76, b: 3, d: 0.5 }, { m: 74, b: 3.5, d: 0.5 }],
    [{ m: 76, b: 0, d: 0.5 }, { m: 79, b: 0.5, d: 0.5 }, { m: 81, b: 1, d: 0.5 }, { m: 79, b: 1.5, d: 0.5 }, { m: 76, b: 2, d: 1 }, { m: 74, b: 3, d: 1 }],
    [{ m: 74, b: 0, d: 0.5 }, { m: 76, b: 0.5, d: 0.5 }, { m: 79, b: 1, d: 0.5 }, { m: 81, b: 1.5, d: 0.5 }, { m: 83, b: 2, d: 1 }, { m: 81, b: 3, d: 1 }],
    [{ m: 79, b: 0, d: 0.5 }, { m: 76, b: 0.5, d: 0.5 }, { m: 74, b: 1, d: 0.5 }, { m: 71, b: 1.5, d: 0.5 }, { m: 76, b: 2, d: 1 }, { m: 79, b: 3, d: 1 }],
    // D — assolo blues-rock in mi minore
    [{ m: 81, b: 0, d: 1 }, { m: 79, b: 1, d: 0.5 }, { m: 76, b: 1.5, d: 0.5 }, { m: 79, b: 2, d: 1 }, { m: 76, b: 3, d: 1 }],
    [{ m: 74, b: 0, d: 0.5 }, { m: 76, b: 0.5, d: 0.5 }, { m: 79, b: 1, d: 1 }, { m: 81, b: 2, d: 1.5 }, { m: 79, b: 3.5, d: 0.5 }],
    [{ m: 81, b: 0, d: 0.5 }, { m: 79, b: 0.5, d: 0.5 }, { m: 76, b: 1, d: 0.5 }, { m: 74, b: 1.5, d: 0.5 }, { m: 76, b: 2, d: 1 }, { m: 71, b: 3, d: 1 }],
    [{ m: 72, b: 0, d: 1 }, { m: 74, b: 1, d: 0.5 }, { m: 76, b: 1.5, d: 0.5 }, { m: 79, b: 2, d: 2 }],
    [{ m: 81, b: 0, d: 1 }, { m: 79, b: 1, d: 0.5 }, { m: 76, b: 1.5, d: 0.5 }, { m: 74, b: 2, d: 1 }, { m: 71, b: 3, d: 1 }],
    [{ m: 71, b: 0, d: 0.5 }, { m: 74, b: 0.5, d: 0.5 }, { m: 76, b: 1, d: 0.5 }, { m: 79, b: 1.5, d: 0.5 }, { m: 81, b: 2, d: 1 }, { m: 79, b: 3, d: 1 }],
    [{ m: 76, b: 0, d: 2 }, { m: 79, b: 2, d: 1 }, { m: 81, b: 3, d: 1 }],
    [{ m: 83, b: 0, d: 0.5 }, { m: 81, b: 0.5, d: 0.5 }, { m: 79, b: 1, d: 0.5 }, { m: 76, b: 1.5, d: 0.5 }, { m: 74, b: 2, d: 0.5 }, { m: 71, b: 2.5, d: 0.5 }, { m: 69, b: 3, d: 1 }],
  ];

  /* Pattern ritmici: 16 sedicesimi per battuta.
     2 = power chord aperto e lasciato risuonare, 1 = chug palm mute, 0 = pausa */
  const RIFF_A = [2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 1];
  const RIFF_B = [2, 0, 1, 1, 0, 0, 2, 0, 2, 0, 1, 0, 0, 2, 1, 1];
  const RIFF_C = [2, 0, 0, 1, 0, 0, 2, 0, 2, 0, 0, 1, 0, 0, 2, 1];
  const RIFF_D = [2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 1, 2, 1, 1, 1];
  const RIFF_E = [2, 0, 1, 0, 2, 0, 1, 1, 2, 0, 1, 0, 2, 0, 2, 1];

  /* Squeal di feedback a fine frase (battuta -> sedicesimo, nota, durata in battiti) */
  const SQUEALS = {
    0:  [{ s: 0, m: 88, d: 1.4, v: 0.06, pan: 0.3 }],
    7:  [{ s: 8, m: 88, d: 1.2, v: 0.06, pan: -0.3 }],
    15: [{ s: 8, m: 91, d: 1.3, v: 0.065, pan: 0.3 }],
    23: [{ s: 8, m: 88, d: 1.5, v: 0.065, pan: -0.25 }],
    24: [{ s: 0, m: 88, d: 1.2, v: 0.06, pan: 0.25 }],
    31: [{ s: 8, m: 88, d: 1.6, v: 0.065, pan: -0.2 }],
  };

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

      // overdrive caldo da hard rock, meno "fuzz" rispetto al metal
      driveCurve = makeDriveCurve(4.3);
      leadCurve = makeDriveCurve(4.0);
      bassCurve = makeDriveCurve(2.4);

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
    // drone in mi minore (E1 + B1) coerente con la colonna sonora
    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 41.2;
    const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 61.74;
    const g2 = ctx.createGain(); g2.gain.value = 0.16;
    o2.connect(g2); g2.connect(lp);
    o1.connect(lp); lp.connect(g); g.connect(master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain); lfoGain.connect(g.gain);
    o1.start(); o2.start(); lfo.start();
  }

  /* =========================================================
     Colonna sonora hard rock strumentale
     ========================================================= */
  function initMusic() {
    if (!ctx || musicBus) return;
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.9;
    musicBus.connect(master);

    // chitarre ritmiche raddoppiate e panoramizzate (stile hard rock anni '80)
    const makeRhythmBus = (pan) => {
      const g = ctx.createGain();
      g.gain.value = 0.86;
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      g.connect(panner); panner.connect(musicBus);
      return g;
    };
    rhythmL = makeRhythmBus(-0.55);
    rhythmR = makeRhythmBus(0.55);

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
    // click di battuta della cassa
    const click = ctx.createBufferSource(); click.buffer = drumNoise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(vol * 0.17, t);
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

  /* Chitarra ritmica overdrive: power chord (root, quinta, ottava)
     con crunch valvolare, medi pieni e leggero detune tra le due tracce. */
  function scheduleGuitarChord(rootMidi, t, dur, vol, palmMute, pan = 0.6) {
    if (!ctx || muted) return;
    const out = pan < 0 ? rhythmL : rhythmR;
    if (!out) return;
    const pre = ctx.createGain();
    pre.gain.value = palmMute ? 0.22 : 0.29;
    const shaper = ctx.createWaveShaper();
    shaper.curve = driveCurve;
    shaper.oversample = '4x';

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 85;
    const growl = ctx.createBiquadFilter();
    growl.type = 'peaking'; growl.frequency.value = 520; growl.Q.value = 1.2; growl.gain.value = 4.2;
    const peak = ctx.createBiquadFilter();
    peak.type = 'peaking'; peak.frequency.value = 1750; peak.Q.value = 1.1; peak.gain.value = 5.2;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = palmMute ? 1450 : 3500;
    lp.Q.value = 0.9;

    const env = ctx.createGain();
    const peakVol = Math.max(0.0002, vol);
    const attack = 0.009;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(peakVol, t + attack);
    const sustainEnd = Math.max(t + attack + 0.005, t + dur - (palmMute ? 0.025 : 0.09));
    env.gain.setValueAtTime(peakVol * (palmMute ? 0.9 : 0.86), sustainEnd);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    pre.connect(shaper); shaper.connect(hp); hp.connect(growl); growl.connect(peak); peak.connect(lp); lp.connect(env); env.connect(out);

    const offsets = palmMute ? [0, 7] : [0, 7, 12];
    const detunes = palmMute ? [-5, 4] : [-7, 6, -3];
    const gains = [0.9, 0.74, 0.5];
    for (let i = 0; i < offsets.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(mtof(rootMidi + offsets[i]), t);
      osc.detune.value = detunes[i] + (pan < 0 ? -2 : 2);
      const g = ctx.createGain();
      g.gain.value = gains[i];
      osc.connect(g); g.connect(pre);
      osc.start(t); osc.stop(t + dur + 0.05);
    }
  }

  /* Chitarra solista overdrive con vibrato e bend blues;
     squeal = true per i feedback acuti a fine frase */
  function scheduleLeadNote(midi, t, dur, vol, pan = 0, squeal = false) {
    if (!ctx || muted) return;
    const f = mtof(midi);
    const pre = ctx.createGain(); pre.gain.value = squeal ? 0.34 : 0.31;
    const shaper = ctx.createWaveShaper();
    shaper.curve = leadCurve;
    shaper.oversample = '4x';
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = squeal ? 480 : 190;
    const peak = ctx.createBiquadFilter();
    peak.type = 'peaking'; peak.frequency.value = squeal ? 2900 : 1850; peak.Q.value = 1.5; peak.gain.value = squeal ? 7 : 4.8;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(squeal ? 4600 : 3400, t);
    lp.frequency.linearRampToValueAtTime(squeal ? 2800 : 2100, t + Math.max(0.15, Math.min(dur, 1.4)));
    lp.Q.value = 1.2;
    const env = ctx.createGain();
    const attack = squeal ? 0.008 : 0.018;
    const rel = Math.min(0.16, dur * 0.36);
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

    if (dur > 0.28) {
      const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2;
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0, t);
      lfoGain.gain.linearRampToValueAtTime(15, t + Math.min(dur * 0.5, 0.6));
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.detune); lfoGain.connect(osc2.detune);
      lfo.start(t); lfo.stop(t + dur + 0.15);
    }
    // "scoop" blues di intonazione all'attacco
    if (dur > 0.28) {
      for (const o of [osc1, osc2]) {
        o.detune.setValueAtTime(-95, t);
        o.detune.linearRampToValueAtTime(o === osc1 ? -6 : 7, t + 0.07);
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

  function rhythmPatternForBar(bar) {
    if (bar < 8) return RIFF_A;
    if (bar < 16) return RIFF_B;
    if (bar < 20) return RIFF_C;
    if (bar < 24) return RIFF_D;
    return RIFF_E;
  }

  /* Terza diatonica sotto, in scala minore naturale di mi */
  function diatonicThirdBelow(midi) {
    const pc = ((midi - 3) % 12 + 12) % 12;
    const inScale = [0, 2, 4, 6, 7, 9, 11].includes(pc);
    return midi - (inScale ? 3 : 4);
  }

  function scheduleMusicStep(step, t) {
    if (!ctx || muted) return;
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const section = Math.floor(bar / 8); // 0 A, 1 B, 2 C, 3 D
    const chord = CHORDS[PROGRESSION[bar]] || CHORDS.E5;
    const halfTime = section === 2 && bar < 20;

    /* --- Chitarre ritmiche doppiate (L/R) --- */
    const pattern = rhythmPatternForBar(bar);
    const hit = pattern[s];
    if (hit === 2) {
      // accordi aperti lasciati risuonare, più lunghi nel break
      const dur = (halfTime ? (s === 0 ? 1.5 : 1.15) : (s === 0 ? 0.82 : 0.5)) * BEAT;
      const vol = halfTime ? 0.13 : 0.115;
      scheduleGuitarChord(chord.root, t, Math.max(0.15, dur), vol, false, -0.55);
      scheduleGuitarChord(chord.root, t + 0.007, Math.max(0.15, dur), vol * 0.95, false, 0.55);
    } else if (hit === 1) {
      const dur = 0.15 * BEAT + 0.045;
      scheduleGuitarChord(chord.root, t, dur, 0.062, true, -0.55);
      scheduleGuitarChord(chord.root, t + 0.004, dur, 0.058, true, 0.55);
    }

    /* --- Basso trascinato: ottavi con quinta di passaggio --- */
    if (halfTime) {
      if (s === 0 || s === 4 || s === 8 || s === 12) {
        scheduleBass(chord.bass, t, 0.85 * BEAT, s === 0 || s === 8 ? 0.18 : 0.14, true);
      } else if (s === 14 && bar % 2 === 1) {
        scheduleBass(chord.bass + 7, t, 0.4 * BEAT, 0.12, true);
      }
    } else if (s % 2 === 0) {
      const strong = s === 0 || s === 8;
      const note = s === 14 && bar % 2 === 1 ? chord.bass + 7 : chord.bass;
      scheduleBass(note, t, strong ? 0.48 * BEAT : 0.38 * BEAT, strong ? 0.175 : 0.125, true);
    }

    /* --- Batteria hard rock --- */
    if (halfTime) {
      // break a metà tempo: cassa pesante, rullante sul terzo battere
      if (s === 0 || s === 6 || s === 10) scheduleKick(t, s === 0 ? 0.48 : 0.34);
      if (s === 8) scheduleSnare(t, 0.29);
      if (s % 2 === 0) scheduleHat(t, s % 4 === 0 ? 0.062 : 0.038);
      if (s === 14 && bar % 2 === 1) scheduleHat(t, 0.065, true);
    } else {
      if (s === 0 || s === 8) scheduleKick(t, 0.47);
      if (s === 6 || (s === 10 && bar % 2 === 1)) scheduleKick(t, 0.32);
      if (section === 3 && s === 14) scheduleKick(t, 0.3);
      if (s === 4 || s === 12) scheduleSnare(t, 0.26);
      if (s % 2 === 0) scheduleHat(t, s % 4 === 0 ? 0.068 : 0.044);
      if ((s === 14 && bar % 2 === 0) || (s === 6 && bar % 4 === 3)) scheduleHat(t, 0.065, true);
    }
    if (s === 0 && bar % 8 === 0) scheduleCrash(t, 0.28);
    if (s === 0 && bar % 8 === 4) scheduleCrash(t, 0.17);
    if (s === 8 && bar === 20) scheduleCrash(t, 0.2);
    if (s === 15 && bar % 8 === 3) scheduleSnare(t, 0.17);
    if (bar % 8 === 7 && s >= 12) {
      // fill di tom discendente sull'ultimo battito
      const idx = s - 12;
      const freqs = [132, 112, 92, 74];
      scheduleTom(t, freqs[idx], idx < 2 ? 0.22 : 0.24);
    }
    if (bar % 8 === 3 && s >= 14) {
      scheduleTom(t, 120 - (s - 14) * 26, 0.2);
    }

    /* --- Squeal di feedback a fine frase --- */
    const squeals = SQUEALS[bar];
    if (squeals) {
      for (const p of squeals) {
        if (p.s === s) scheduleLeadNote(p.m, t, p.d * BEAT, p.v, p.pan, true);
      }
    }

    /* --- Chitarra solista, chitarre gemelle in terze --- */
    if (s === 0) {
      const notes = MELODY[bar] || [];
      const harmonized = section === 1 || section === 3;
      const leadVol = halfTime ? 0.105 : 0.095;
      for (const n of notes) {
        const noteT = t + n.b * BEAT;
        const noteDur = n.d * BEAT;
        scheduleLeadNote(n.m, noteT, noteDur, leadVol, harmonized ? -0.26 : 0);
        if (harmonized) {
          const lower = diatonicThirdBelow(n.m);
          scheduleLeadNote(lower, noteT + 0.005, noteDur, leadVol * 0.62, 0.4);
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
        key: 'E minor',
        title: 'Autostrada di Cenere',
        style: 'hard-rock',
      };
    },
  };
})();
