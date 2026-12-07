/**
 * Tiny WebAudio synth: every sound is generated, so there are no audio files.
 */
export class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.last = {};
    this.loops = new Set();
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.55 : 0;
  }

  ok(name, gap = 0.04) {
    // Nothing queues up while the browser still has audio blocked (it would all burst out on the first click).
    if (!this.ctx || !this.enabled || this.ctx.state !== 'running') return false;
    const now = this.ctx.currentTime;
    if (this.last[name] && now - this.last[name] < gap) return false;
    this.last[name] = now;
    return true;
  }

  env(g, t, attack, dur, peak) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
  }

  noise({ dur = 0.2, freq = 1000, to = null, q = 1, type = 'lowpass', gain = 0.5, attack = 0.003, rate = 1 }) {
    const c = this.ctx;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = rate;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    f.Q.value = q;
    const g = c.createGain();
    this.env(g, t, attack, dur, gain);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + attack + dur + 0.05);
  }

  tone({ freq = 440, to = null, dur = 0.2, type = 'sine', gain = 0.3, attack = 0.005 }) {
    const c = this.ctx;
    const t = c.currentTime;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + dur);
    const g = c.createGain();
    this.env(g, t, attack, dur, gain);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
  }

  thud(i = 0.5) {
    if (!this.ok('thud', 0.06)) return;
    this.tone({ freq: 140 + Math.random() * 40, to: 50, dur: 0.18, gain: 0.25 + i * 0.5 });
    this.noise({ dur: 0.08, freq: 900, gain: 0.15 + i * 0.3 });
  }
  knock() {
    if (!this.ok('knock', 0.05)) return;
    this.tone({ freq: 380 + Math.random() * 120, to: 200, dur: 0.07, type: 'triangle', gain: 0.35 });
    this.noise({ dur: 0.05, freq: 2500, type: 'bandpass', q: 2, gain: 0.25 });
  }
  /** pitch > 1 climbs with the combo, so a chain of snaps rises like a scale. */
  crack(pitch = 1) {
    if (!this.ok('crack', 0.03)) return;
    this.noise({ dur: 0.12, freq: 3000 * pitch, to: 600 * pitch, type: 'bandpass', q: 1.5, gain: 0.7, rate: pitch });
    this.tone({ freq: (700 + Math.random() * 300) * pitch, to: 150 * pitch, dur: 0.08, type: 'square', gain: 0.12 });
  }
  /** Sub-bass thump layered under big hits: felt more than heard. */
  impact(i = 0.6) {
    if (!this.ok('impact', 0.07)) return;
    this.tone({ freq: 95 + i * 30, to: 32, dur: 0.22 + i * 0.12, gain: 0.35 + i * 0.4 });
    this.noise({ dur: 0.06, freq: 1800, to: 300, gain: 0.25 * i });
  }
  /** Rising blip when the combo multiplier goes up (higher for each tier). */
  comboUp(mult = 2) {
    if (!this.ok('comboUp', 0.1)) return;
    const base = 440 * Math.pow(2, (mult - 2) * 4 / 12);
    this.tone({ freq: base, to: base * 2, dur: 0.12, type: 'square', gain: 0.1 });
    this.tone({ freq: base * 1.5, to: base * 3, dur: 0.16, type: 'triangle', gain: 0.12, attack: 0.03 });
  }
  /** Low "womp" when a big combo is banked. */
  comboEnd(size = 1) {
    if (!this.ok('comboEnd', 0.3)) return;
    this.tone({ freq: 660, to: 990, dur: 0.18, type: 'triangle', gain: 0.18 });
    this.tone({ freq: 990, to: 1320, dur: 0.25 + size * 0.1, type: 'triangle', gain: 0.14, attack: 0.08 });
  }
  slice() {
    if (!this.ok('slice', 0.05)) return;
    this.noise({ dur: 0.18, freq: 6000, to: 1500, type: 'highpass', gain: 0.4 });
  }
  whoosh() {
    if (!this.ok('whoosh', 0.08)) return;
    this.noise({ dur: 0.22, freq: 400, to: 2500, type: 'bandpass', q: 0.8, gain: 0.35, attack: 0.05 });
  }
  boom(size = 1) {
    if (!this.ok('boom', 0.05)) return;
    this.noise({ dur: 0.5 + size * 0.6, freq: 1200, to: 60, gain: 0.9, rate: 0.6 });
    this.tone({ freq: 90, to: 30, dur: 0.5 + size * 0.3, gain: 0.7 });
  }
  pop() {
    if (!this.ok('pop', 0.02)) return;
    this.noise({ dur: 0.07, freq: 2500, to: 400, gain: 0.55 });
  }
  clank() {
    if (!this.ok('clank', 0.06)) return;
    this.tone({ freq: 880, to: 600, dur: 0.25, type: 'triangle', gain: 0.25 });
    this.tone({ freq: 1320, to: 1000, dur: 0.15, type: 'sine', gain: 0.15 });
  }
  twang() {
    if (!this.ok('twang', 0.05)) return;
    this.tone({ freq: 220, to: 120, dur: 0.25, type: 'sawtooth', gain: 0.2 });
  }
  boing() {
    if (!this.ok('boing', 0.12)) return;
    this.tone({ freq: 160, to: 520, dur: 0.3, type: 'sine', gain: 0.35 });
  }
  click() {
    if (!this.ok('click', 0.03)) return;
    this.tone({ freq: 1200, dur: 0.03, type: 'square', gain: 0.08 });
  }
  whistle() {
    if (!this.ok('whistle', 0.2)) return;
    this.tone({ freq: 1800, to: 500, dur: 0.9, type: 'sine', gain: 0.1, attack: 0.05 });
  }
  hiss() {
    if (!this.ok('hiss', 0.1)) return;
    this.noise({ dur: 0.4, freq: 5000, type: 'highpass', gain: 0.18, attack: 0.02 });
  }

  /** Frying-pan BONG. */
  clang() {
    if (!this.ok('clang', 0.08)) return;
    for (const [f, g, d] of [[620, 0.3, 0.9], [930, 0.18, 0.7], [1490, 0.12, 0.5], [2330, 0.06, 0.35]]) {
      this.tone({ freq: f, to: f * 0.985, dur: d, type: 'triangle', gain: g });
    }
    this.noise({ dur: 0.05, freq: 4000, type: 'bandpass', q: 2, gain: 0.3 });
  }
  thunder() {
    if (!this.ok('thunder', 0.15)) return;
    this.noise({ dur: 0.08, freq: 6000, type: 'highpass', gain: 0.7 });
    this.noise({ dur: 1.6, freq: 900, to: 50, gain: 0.8, rate: 0.5, attack: 0.02 });
    this.tone({ freq: 70, to: 30, dur: 1.2, gain: 0.5 });
  }
  zap() {
    if (!this.ok('zap', 0.05)) return;
    this.tone({ freq: 1400, to: 180, dur: 0.18, type: 'sawtooth', gain: 0.18 });
    this.noise({ dur: 0.15, freq: 3000, type: 'bandpass', q: 3, gain: 0.3 });
  }
  shotgun() {
    if (!this.ok('shotgun', 0.1)) return;
    this.noise({ dur: 0.35, freq: 2500, to: 200, gain: 0.9 });
    this.tone({ freq: 120, to: 40, dur: 0.25, gain: 0.6 });
  }
  squeak() {
    if (!this.ok('squeak', 0.1)) return;
    this.tone({ freq: 700, to: 1700, dur: 0.12, type: 'sine', gain: 0.3 });
    this.tone({ freq: 1600, to: 600, dur: 0.18, type: 'sine', gain: 0.2 });
  }
  freeze() {
    if (!this.ok('freeze', 0.2)) return;
    this.noise({ dur: 0.5, freq: 7000, to: 2500, type: 'highpass', gain: 0.25, attack: 0.05 });
    this.tone({ freq: 2400, to: 3200, dur: 0.4, type: 'sine', gain: 0.06 });
  }
  shatter() {
    if (!this.ok('shatter', 0.06)) return;
    this.noise({ dur: 0.3, freq: 5000, to: 1500, type: 'bandpass', q: 1, gain: 0.6 });
    for (let i = 0; i < 3; i++) this.tone({ freq: 2000 + Math.random() * 2000, dur: 0.15, type: 'triangle', gain: 0.05 });
  }

  /** Short fanfares: 'badge' (chime) or 'level' (rising arpeggio). */
  jingle(kind) {
    if (!this.ok('jingle_' + kind, 0.3)) return;
    const c = this.ctx;
    const notes = kind === 'level' ? [523, 659, 784, 1047, 1319] : [784, 1175, 1568];
    notes.forEach((f, i) => {
      const t = c.currentTime + i * (kind === 'level' ? 0.08 : 0.09);
      const o = c.createOscillator();
      o.type = kind === 'level' ? 'square' : 'triangle';
      o.frequency.setValueAtTime(f, t);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(kind === 'level' ? 0.12 : 0.22, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 0.4);
    });
  }

  /** Continuous sound: kind = buzz | grind | rocket | wind. Returns { stop() }. */
  loop(kind) {
    if (!this.ctx || !this.enabled) return { stop() {} };
    const c = this.ctx;
    const t = c.currentTime;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(kind === 'wind' ? 0.35 : 0.22, t + 0.08);
    g.connect(this.master);
    const nodes = [];
    if (kind === 'buzz' || kind === 'grind' || kind === 'chainsaw') {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = { buzz: 95, grind: 60, chainsaw: 135 }[kind];
      const lfo = c.createOscillator();
      lfo.frequency.value = { buzz: 22, grind: 9, chainsaw: 38 }[kind];
      const lg = c.createGain();
      lg.gain.value = kind === 'chainsaw' ? 34 : 18;
      lfo.connect(lg).connect(o.frequency);
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1400;
      o.connect(f).connect(g);
      o.start();
      lfo.start();
      nodes.push(o, lfo);
    }
    if (kind !== 'buzz') {
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = kind === 'wind' ? 'bandpass' : 'lowpass';
      f.frequency.value = kind === 'rocket' ? 900 : kind === 'wind' ? 500 : 2000;
      f.Q.value = kind === 'wind' ? 0.7 : 1;
      src.connect(f).connect(g);
      src.start();
      nodes.push(src);
    }
    const handle = {
      stop: () => {
        if (handle.stopped) return;
        handle.stopped = true;
        const n = c.currentTime;
        g.gain.cancelScheduledValues(n);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), n);
        g.gain.exponentialRampToValueAtTime(0.0001, n + 0.15);
        for (const x of nodes) x.stop(n + 0.2);
        this.loops.delete(handle);
      },
    };
    this.loops.add(handle);
    return handle;
  }

  stopAll() {
    for (const l of [...this.loops]) l.stop();
  }
}
