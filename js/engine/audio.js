// Fully synthesized audio: weapons, creatures, UI and an adaptive music sequencer.
import { rand, pick } from './math.js';

export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxVol = 0.8;
    this.musicVol = 0.5;
    this.mode = 'none';
    this.root = 45; // MIDI note
    this.step = 0;
    this.nextTime = 0;
  }

  // Must be called from a user gesture.
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 1;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(this.ctx.destination);
    this.sfx = this.ctx.createGain(); this.sfx.gain.value = this.sfxVol; this.sfx.connect(this.master);
    this.mus = this.ctx.createGain(); this.mus.gain.value = this.musicVol; this.mus.connect(this.master);
    // Shared reverb for space.
    this.verb = this.ctx.createConvolver();
    this.verb.buffer = this.impulse(2.4);
    const vg = this.ctx.createGain(); vg.gain.value = 0.28;
    this.verb.connect(vg).connect(this.master);
    this.noiseBuf = this.makeNoise(2);
    this.nextTime = this.ctx.currentTime + 0.1;
  }

  setVolumes(sfx, music) {
    this.sfxVol = sfx; this.musicVol = music;
    if (this.sfx) this.sfx.gain.value = sfx;
    if (this.mus) this.mus.gain.value = music;
  }

  makeNoise(sec) {
    const b = this.ctx.createBuffer(1, this.ctx.sampleRate * sec, this.ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  impulse(sec) {
    const len = this.ctx.sampleRate * sec;
    const b = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return b;
  }

  env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  noise(t, dur, filterType, freq, q, peak, dest, freqEnd) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = rand(0.9, 1.1);
    const f = this.ctx.createBiquadFilter();
    f.type = filterType; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = this.ctx.createGain();
    this.env(g, t, 0.003, peak, dur);
    src.connect(f).connect(g).connect(dest || this.sfx);
    src.start(t, rand(0, 1)); src.stop(t + dur + 0.05);
    return g;
  }

  tone(t, type, f0, f1, dur, peak, dest, attack = 0.005) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ctx.createGain();
    this.env(g, t, attack, peak, dur);
    o.connect(g).connect(dest || this.sfx);
    o.start(t); o.stop(t + attack + dur + 0.05);
    return { o, g };
  }

  play(name, opt = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.002;
    const v = opt.vol ?? 1;
    switch (name) {
      case 'pistol':
        this.noise(t, 0.16, 'lowpass', 4200, 0.7, 0.9 * v, null, 600);
        this.tone(t, 'square', 180, 50, 0.09, 0.5 * v);
        this.noise(t, 0.4, 'bandpass', 900, 0.6, 0.25 * v, this.verb);
        break;
      case 'shotgun':
        this.noise(t, 0.32, 'lowpass', 3000, 0.5, 1.2 * v, null, 300);
        this.tone(t, 'sine', 120, 35, 0.22, 0.9 * v);
        this.noise(t, 0.7, 'bandpass', 600, 0.5, 0.4 * v, this.verb);
        this.click(t + 0.32, 1400); this.click(t + 0.42, 900);
        break;
      case 'smg':
        this.noise(t, 0.07, 'highpass', 1200, 0.6, 0.6 * v);
        this.tone(t, 'square', 230, 80, 0.05, 0.3 * v);
        break;
      case 'launcher':
        this.tone(t, 'sine', 160, 50, 0.25, 0.9 * v);
        this.noise(t, 0.2, 'lowpass', 800, 0.8, 0.6 * v);
        break;
      case 'explode':
        this.noise(t, 1.1, 'lowpass', 1800, 0.5, 1.4 * v, null, 90);
        this.tone(t, 'sine', 90, 28, 0.8, 1.0 * v);
        this.noise(t, 1.6, 'lowpass', 600, 0.4, 0.6 * v, this.verb);
        break;
      case 'empty': this.click(t, 2600); break;
      case 'reload':
        this.click(t, 1200); this.click(t + 0.09, 2000); this.noise(t + 0.05, 0.08, 'bandpass', 3000, 2, 0.25);
        break;
      case 'cover': this.noise(t, 0.18, 'bandpass', 500, 1, 0.25 * v, null, 200); break;
      case 'hit': this.noise(t, 0.09, 'bandpass', 700, 1.5, 0.55 * v, null, 300); break;
      case 'headshot':
        this.noise(t, 0.16, 'bandpass', 1100, 1.2, 0.8 * v, null, 250);
        this.tone(t, 'triangle', 1800, 900, 0.08, 0.15 * v);
        break;
      case 'armor': this.tone(t, 'square', 2400, 1800, 0.06, 0.15 * v); this.noise(t, 0.05, 'highpass', 4000, 1, 0.3 * v); break;
      case 'splat': this.noise(t, 0.35, 'lowpass', 900, 1, 0.7 * v, null, 120); break;
      case 'groan': this.voice(t, rand(70, 110), 0.9 * (opt.len || 1), 0.35 * v, 'sawtooth', 500); break;
      case 'screech': this.voice(t, rand(380, 520), 0.5, 0.25 * v, 'sawtooth', 1800); break;
      case 'roar':
        this.voice(t, 55, 1.6, 0.7 * v, 'sawtooth', 380);
        this.noise(t, 1.4, 'lowpass', 500, 1, 0.5 * v, this.verb, 150);
        break;
      case 'choir': {
        const base = opt.f || 220;
        for (const r of [1, 1.2, 1.5]) this.tone(t, 'triangle', base * r, base * r * 0.97, 1.6, 0.07 * v, this.verb, 0.4);
        break;
      }
      case 'spit': this.noise(t, 0.22, 'bandpass', 1500, 2, 0.4 * v, null, 500); break;
      case 'whoosh': this.noise(t, 0.4, 'bandpass', 400, 1, 0.3 * v, null, 1600); break;
      case 'warn': this.tone(t, 'square', 1046, null, 0.06, 0.12 * v); this.tone(t + 0.09, 'square', 1046, null, 0.06, 0.12 * v); break;
      case 'hurt':
        this.tone(t, 'sine', 160, 40, 0.35, 0.9 * v);
        this.noise(t, 0.3, 'lowpass', 1200, 1, 0.7 * v, null, 200);
        this.tone(t, 'sine', 3200, 3100, 0.9, 0.05 * v, null, 0.01);
        break;
      case 'thunder':
        this.noise(t, 2.8, 'lowpass', 900, 0.5, 0.9 * v, null, 60);
        this.noise(t + 0.1, 3.2, 'lowpass', 300, 0.3, 0.6 * v, this.verb);
        break;
      case 'pickup': this.tone(t, 'triangle', 660, null, 0.08, 0.25); this.tone(t + 0.08, 'triangle', 990, null, 0.14, 0.25); break;
      case 'heal': for (let i = 0; i < 3; i++) this.tone(t + i * 0.07, 'sine', 523 * Math.pow(1.26, i), null, 0.15, 0.2); break;
      case 'ui': this.tone(t, 'triangle', 880, null, 0.04, 0.12); break;
      case 'select': this.tone(t, 'triangle', 660, 1320, 0.12, 0.2); break;
      case 'deny': this.tone(t, 'square', 180, 140, 0.15, 0.15); break;
      case 'buy': this.tone(t, 'triangle', 784, null, 0.07, 0.2); this.tone(t + 0.07, 'triangle', 1175, null, 0.18, 0.2); break;
      case 'engage': this.tone(t, 'sawtooth', 110, 220, 0.3, 0.25); this.noise(t, 0.4, 'bandpass', 2000, 1, 0.2, null, 400); break;
      case 'clear': for (let i = 0; i < 4; i++) this.tone(t + i * 0.09, 'triangle', 392 * Math.pow(1.19, i), null, 0.2, 0.18); break;
      case 'tick': this.click(t, 3000); break;
      case 'door': this.noise(t, 0.9, 'lowpass', 300, 4, 0.35, null, 120); this.tone(t, 'sawtooth', 70, 60, 0.8, 0.05); break;
      case 'crate': this.noise(t, 0.3, 'lowpass', 1500, 1, 0.7, null, 200); this.click(t + 0.05, 600); break;
      case 'shield': this.tone(t, 'sine', 1500, 2400, 0.12, 0.12); break;
      case 'glass': for (let i = 0; i < 5; i++) this.tone(t + i * 0.03, 'triangle', rand(2500, 5000), null, 0.2, 0.06); break;
      default: break;
    }
  }

  click(t, f) { this.noise(t, 0.03, 'bandpass', f, 4, 0.5); }

  // Formant-filtered growl used for creatures.
  voice(t, f0, dur, peak, type, formant) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.linearRampToValueAtTime(f0 * rand(0.7, 1.3), t + dur * 0.5);
    o.frequency.linearRampToValueAtTime(f0 * rand(0.6, 0.9), t + dur);
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = rand(6, 14);
    const lg = this.ctx.createGain(); lg.gain.value = f0 * 0.15;
    lfo.connect(lg).connect(o.frequency);
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = formant; f.Q.value = 3;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.sfx);
    g.connect(this.verb);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
  }

  // ---- Music -------------------------------------------------------------
  setMusic(mode, root) {
    if (root !== undefined) this.root = root;
    if (mode === this.mode) return;
    this.mode = mode;
    this.step = 0;
  }

  midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  update() {
    if (!this.ctx || this.mode === 'none') return;
    const tempo = { menu: 70, ambient: 60, combat: 132, boss: 150, victory: 90 }[this.mode] || 90;
    const stepDur = 60 / tempo / 4;
    while (this.nextTime < this.ctx.currentTime + 0.15) {
      this.schedule(this.step, this.nextTime, stepDur);
      this.step++;
      this.nextTime += stepDur;
    }
    if (this.nextTime < this.ctx.currentTime - 1) this.nextTime = this.ctx.currentTime + 0.05;
  }

  schedule(s, t, sd) {
    const r = this.root, m = this.mus;
    const minor = [0, 2, 3, 5, 7, 8, 10];
    const bar = Math.floor(s / 16) % 4;
    const prog = [0, 5, 3, 4][bar];
    const chordRoot = r + minor[prog % 7] - (prog > 3 ? 12 : 0);
    if (this.mode === 'menu' || this.mode === 'ambient') {
      if (s % 32 === 0) {
        for (const iv of [0, 7, 15]) this.tone(t, 'sawtooth', this.midi(chordRoot - 12 + iv), null, sd * 30, 0.03, this.lowpassBus(), 1.5);
      }
      if (s % 8 === 4 && Math.random() < 0.4) {
        const n = chordRoot + 24 + pick(minor);
        this.tone(t, 'sine', this.midi(n), null, 1.8, 0.05, this.verb, 0.01);
      }
      if (s % 64 === 0) this.tone(t, 'sine', this.midi(r - 24), null, sd * 60, 0.12, m, 2);
      return;
    }
    // combat / boss / victory: driving pulse
    const heavy = this.mode === 'boss';
    if (s % 4 === 0 || (heavy && s % 16 === 10)) {
      this.tone(t, 'sine', 110, 40, 0.18, 0.55, m);
      this.noiseTo(t, 0.05, 'lowpass', 900, 0.25, m);
    }
    if (s % 8 === 4) this.noiseTo(t, 0.16, 'bandpass', 1800, 0.22, m);
    if (s % 2 === 1) this.noiseTo(t, 0.03, 'highpass', 7000, 0.08, m);
    const bassPat = heavy ? [0, 0, 12, 0, 0, 1, 0, 12] : [0, null, 0, 12, null, 0, 7, null];
    const b = bassPat[s % 8];
    if (b !== null) this.tone(t, 'sawtooth', this.midi(chordRoot - 24 + b), null, sd * 0.9, 0.12, this.lowpassBus());
    if (s % 16 === 0) {
      for (const iv of [0, 3, 7]) this.tone(t, 'square', this.midi(chordRoot + iv), null, sd * 14, 0.018, this.lowpassBus(), 0.05);
    }
    if (heavy && s % 16 === 8) {
      const n = chordRoot + 12 + pick([0, 3, 7, 10]);
      this.tone(t, 'sawtooth', this.midi(n), this.midi(n - 1), sd * 6, 0.04, this.verb);
    }
  }

  noiseTo(t, dur, type, f, peak, dest) { this.noise(t, dur, type, f, 1, peak, dest); }

  lowpassBus() {
    if (!this._lp) {
      this._lp = this.ctx.createBiquadFilter();
      this._lp.type = 'lowpass'; this._lp.frequency.value = 1400; this._lp.Q.value = 2;
      this._lp.connect(this.mus);
    }
    return this._lp;
  }
}

export const audio = new Audio();
