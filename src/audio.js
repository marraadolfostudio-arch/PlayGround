/* Tiny procedural WebAudio engine: no sample files, all effects synthesised. */

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.55;
    this.muted = false;
    this.noise = null;
    this.birdTimer = 4;
    this.cricketTimer = 2;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume * 0.5;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 1.5);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      this._startAmbient();
    } catch { this.ctx = null; }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.5, this.ctx.currentTime, 0.04);
  }
  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.5, this.ctx.currentTime, 0.04);
  }

  _startAmbient() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 360; lp.Q.value = 0.4;
    const g = ctx.createGain(); g.gain.value = 0.035;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.018;
    lfo.connect(lfoG); lfoG.connect(g.gain);
    src.connect(lp); lp.connect(g); g.connect(this.master);
    src.start(); lfo.start();
    this.ambientGain = g;
  }

  tone(freq, dur, type = 'sine', vol = 0.1, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.03);
  }

  burst(dur, vol, type = 'lowpass', freq = 800, q = 0.7, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    src.playbackRate.value = 0.7 + Math.random() * 0.6;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random(), dur + 0.05);
  }

  click(soft = false) {
    this.init();
    this.tone(soft ? 520 : 720, 0.055, 'triangle', 0.06, soft ? 600 : 860);
    this.burst(0.035, 0.025, 'highpass', 2200, 0.6);
  }
  select() { this.tone(420, 0.05, 'triangle', 0.055, 560); }
  openInv() { this.tone(360, 0.07, 'triangle', 0.06, 520); this.tone(540, 0.07, 'sine', 0.04, 760, 0.05); }
  closeInv() { this.tone(520, 0.07, 'triangle', 0.05, 360); }

  step(surface) {
    const map = {
      grass: [350, 0.075, 'lowpass', 0.11], dirt: [260, 0.085, 'lowpass', 0.13], stone: [900, 0.05, 'bandpass', 0.1],
      wood: [480, 0.06, 'bandpass', 0.11], sand: [1200, 0.09, 'highpass', 0.07], snow: [700, 0.08, 'lowpass', 0.08],
      gravel: [650, 0.075, 'bandpass', 0.11], glass: [1600, 0.04, 'bandpass', 0.07], leaves: [600, 0.07, 'highpass', 0.07],
    };
    const [freq, dur, type, vol] = map[surface] || map.stone;
    this.burst(dur, vol, type, freq * (0.9 + Math.random() * 0.2), 0.9);
    if (surface === 'stone' || surface === 'dirt' || surface === 'grass') this.tone(90 + Math.random() * 20, dur, 'sine', vol * 0.55, 60);
  }

  jump() { this.tone(250, 0.12, 'sine', 0.07, 390); }
  land() { this.burst(0.09, 0.14, 'lowpass', 260, 0.7); this.tone(95, 0.09, 'sine', 0.11, 55); }
  splash() { this.burst(0.3, 0.2, 'bandpass', 650, 0.8); this.burst(0.22, 0.1, 'highpass', 1800, 0.5, 0.04); }

  breakBlock(surface) {
    if (surface === 'glass') {
      this.burst(0.12, 0.14, 'highpass', 2600, 0.8);
      this.tone(2100, 0.07, 'triangle', 0.05, 1500);
      this.tone(2800, 0.09, 'sine', 0.035, 1900, 0.03);
      return;
    }
    const freq = surface === 'stone' ? 850 : surface === 'wood' ? 520 : surface === 'sand' ? 1500 : surface === 'leaves' ? 1200 : 500;
    this.burst(0.14, 0.2, surface === 'stone' ? 'bandpass' : 'lowpass', freq, 0.9);
    this.tone(surface === 'stone' ? 140 : surface === 'wood' ? 190 : 110, 0.1, 'triangle', 0.12, 65);
  }

  place(surface) {
    const freq = surface === 'stone' ? 900 : surface === 'wood' ? 520 : surface === 'glass' ? 1900 : 600;
    this.tone(surface === 'glass' ? 740 : 170, 0.07, 'triangle', 0.11, surface === 'glass' ? 980 : 100);
    this.burst(0.055, 0.1, surface === 'glass' ? 'highpass' : 'bandpass', freq, 0.9);
  }

  ambientTick(dt, isDay, active) {
    if (!this.ctx || !active) return;
    this.birdTimer -= dt;
    this.cricketTimer -= dt;
    if (isDay && this.birdTimer <= 0) {
      this.birdTimer = 3.5 + Math.random() * 7;
      const base = 1700 + Math.random() * 900;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        this.tone(base + Math.random() * 300, 0.09, 'sine', 0.018, base + 500, i * 0.13);
      }
    }
    if (!isDay && this.cricketTimer <= 0) {
      this.cricketTimer = 1.5 + Math.random() * 3;
      for (let i = 0; i < 4; i++) this.tone(3200 + Math.random() * 250, 0.025, 'triangle', 0.012, 3000, i * 0.065);
    }
  }
}
