/* =========================================================
   墨影江湖 · 程序化音效与氛围配乐
   全部由 Web Audio 实时合成，不依赖外部音频文件。
   ========================================================= */

const NOTES = {
  D3: 146.83,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  C4: 261.63,
  D4: 293.66,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  C5: 523.25,
  D5: 587.33,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
};

const PHRASE = [
  'D4', null, 'A4', 'G4', 'F4', null, 'D4', 'C4',
  'D4', null, 'F4', 'G4', 'A4', null, 'G4', 'F4',
  'D4', null, 'C4', 'D4', 'F4', null, 'G4', 'A4',
  'C5', null, 'A4', 'G4', 'F4', null, 'D4', null,
];

const PENTATONIC = ['D4', 'F4', 'G4', 'A4', 'C5', 'D5', 'F5', 'G5', 'A5'];

function midiLikeFreq(name) {
  return NOTES[name] || 293.66;
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.delay = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.initialized = false;
    this.intensity = 0; // 0 标题，1 战斗，2 首领
    this.step = 0;
    this.musicTimer = null;
    this.masterLevel = 0.72;
  }

  init() {
    if (this.initialized) {
      this.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch (e) {
      return;
    }
    const ctx = this.ctx;
    this.initialized = true;

    // 主总线
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 20;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    comp.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.masterLevel;
    this.master.connect(comp);

    // 音效总线
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.9;
    this.sfxBus.connect(this.master);

    // 音乐总线 + 回声
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.62;
    this.musicBus.connect(this.master);

    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.36;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.3;
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2400;
    this.musicBus.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(feedback);
    feedback.connect(delay);
    delayFilter.connect(wet);
    wet.connect(this.master);
    this.delay = delay;

    // 白噪声缓冲
    const len = Math.floor(ctx.sampleRate * 1.2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    this._startDrone();
    this.musicTimer = setInterval(() => this._musicStep(), 346);
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.masterLevel, t, 0.06);
  }

  setIntensity(level) {
    this.intensity = level;
  }

  /* ---------- 基础合成 ---------- */

  _startDrone() {
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = 0.5;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 240;
    lp.Q.value = 0.6;
    bus.connect(lp);
    lp.connect(this.musicBus);

    const add = (freq, type, gain) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = gain;
      o.connect(g);
      g.connect(bus);
      o.start();
      return { o, g };
    };
    add(55, 'sine', 0.05);
    add(82.5, 'sine', 0.022);
    add(110, 'triangle', 0.016);
    add(164.81, 'sine', 0.008);

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain);
    lfoGain.connect(bus.gain);
    lfo.start();
  }

  _env(gainNode, t, attack, peak, decay, sustain = 0.0001) {
    const g = gainNode.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.exponentialRampToValueAtTime(Math.max(0.0001, sustain), t + attack + decay);
  }

  _noise({ duration = 0.2, type = 'bandpass', freq = 1200, endFreq = null, q = 1, gain = 0.15, attack = 0.006, delay = 0, bus = null }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    if (endFreq) filter.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(bus || this.sfxBus);
    src.start(t, Math.random() * 0.4, duration + 0.05);
    src.stop(t + duration + 0.08);
  }

  _tone({ type = 'sine', f0 = 440, f1 = null, duration = 0.25, gain = 0.15, attack = 0.006, delay = 0, bus = null, filterFreq = null }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== null) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    let out = g;
    if (filterFreq) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterFreq;
      g.connect(f);
      out = f;
    }
    o.connect(g);
    out.connect(bus || this.sfxBus);
    o.start(t);
    o.stop(t + duration + 0.05);
  }

  _pluck(freq, delay = 0, gain = 0.085, dur = 1.8, bright = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const bus = this.musicBus;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(gain * 0.42, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(3200 * bright, t);
    f.frequency.exponentialRampToValueAtTime(900, t + dur * 0.8);
    f.Q.value = 0.8;
    g.connect(f);
    f.connect(bus);

    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = freq * 2.003;
    const g2 = ctx.createGain();
    g2.gain.value = 0.24;
    const o3 = ctx.createOscillator();
    o3.type = 'sine';
    o3.frequency.value = freq * 3.01;
    const g3 = ctx.createGain();
    g3.gain.value = 0.08;

    // 轻微吟音
    const vib = ctx.createOscillator();
    vib.frequency.value = 4.6;
    const vibGain = ctx.createGain();
    vibGain.gain.value = 1.6;
    vib.connect(vibGain);
    vibGain.connect(o1.frequency);

    o1.connect(g);
    o2.connect(g2);
    g2.connect(g);
    o3.connect(g3);
    g3.connect(g);

    o1.start(t);
    o2.start(t);
    o3.start(t);
    vib.start(t);
    o1.stop(t + dur + 0.06);
    o2.stop(t + dur + 0.06);
    o3.stop(t + dur + 0.06);
    vib.stop(t + dur + 0.06);
  }

  _drum(delay = 0, gain = 0.3, low = 55) {
    if (!this.ctx) return;
    this._tone({ type: 'sine', f0: 96, f1: low, duration: 0.38, gain, attack: 0.004, delay, bus: this.musicBus });
    this._noise({ duration: 0.14, type: 'lowpass', freq: 280, endFreq: 90, gain: gain * 0.55, delay, bus: this.musicBus });
  }

  /* ---------- 配乐 ---------- */

  _musicStep() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const s = this.step++;
    const now = this.ctx.currentTime;

    if (this.intensity === 0) {
      // 标题：极简，只在某些步播放
      if (s % 4 === 0) {
        const name = PHRASE[(Math.floor(s / 4) * 3) % PHRASE.length];
        if (name) this._pluck(midiLikeFreq(name), 0.02, 0.055, 2.6, 0.8);
      }
      return;
    }

    const name = PHRASE[s % PHRASE.length];
    if (name) {
      const f = midiLikeFreq(name);
      this._pluck(f, 0.01, this.intensity >= 2 ? 0.075 : 0.066, 1.7, this.intensity >= 2 ? 1.15 : 1);
      if (s % 8 === 2) this._pluck(f * 0.5, 0.05, 0.036, 2.4, 0.75);
    }
    if (s % 8 === 0) {
      const bass = s % 16 === 0 ? 'D3' : 'A3';
      this._pluck(midiLikeFreq(bass), 0.02, 0.06, 3.0, 0.65);
    }
    if (this.intensity >= 2) {
      if (s % 2 === 0) this._drum(0.01, s % 4 === 0 ? 0.22 : 0.11, 52);
      if (s % 16 === 14) this._pluck(midiLikeFreq(PENTATONIC[(s / 2) % PENTATONIC.length | 0]) * 2, 0.16, 0.03, 1.1, 1.3);
    } else if (s % 16 === 12) {
      this._drum(0.01, 0.06, 58);
    }
  }

  /* ---------- 音效 ---------- */

  swing(combo = 0) {
    this.resume();
    if (!this.ctx) return;
    const heavy = combo >= 2;
    this._noise({
      duration: heavy ? 0.26 : 0.17,
      type: 'bandpass',
      freq: heavy ? 1500 : 2500,
      endFreq: heavy ? 280 : 520,
      q: 1.2,
      gain: heavy ? 0.2 : 0.15,
      attack: 0.02,
    });
    this._tone({ type: 'sine', f0: heavy ? 310 : 520, f1: heavy ? 120 : 260, duration: heavy ? 0.16 : 0.09, gain: heavy ? 0.045 : 0.025, attack: 0.02 });
  }

  hit(heavy = false) {
    this.resume();
    if (!this.ctx) return;
    this._noise({ duration: heavy ? 0.16 : 0.1, type: 'lowpass', freq: 1500, endFreq: 240, gain: heavy ? 0.26 : 0.18, attack: 0.002 });
    this._tone({ type: 'sine', f0: heavy ? 150 : 190, f1: heavy ? 42 : 70, duration: heavy ? 0.24 : 0.13, gain: heavy ? 0.28 : 0.16, attack: 0.003 });
    if (heavy) this._tone({ type: 'triangle', f0: 720, f1: 240, duration: 0.16, gain: 0.07, attack: 0.002 });
  }

  heavyCast() {
    this.resume();
    if (!this.ctx) return;
    this._tone({ type: 'triangle', f0: 280, f1: 1180, duration: 0.2, gain: 0.1, attack: 0.04 });
    this._noise({ duration: 0.4, type: 'bandpass', freq: 700, endFreq: 3200, q: 2.4, gain: 0.17, attack: 0.08 });
    this._tone({ type: 'sine', f0: 880, f1: 1760, duration: 0.36, gain: 0.045, attack: 0.04 });
  }

  heavyImpact() {
    this.resume();
    if (!this.ctx) return;
    this._noise({ duration: 0.24, type: 'bandpass', freq: 2200, endFreq: 320, q: 1.2, gain: 0.24, attack: 0.003 });
    this._tone({ type: 'sine', f0: 180, f1: 46, duration: 0.3, gain: 0.26, attack: 0.004 });
    this._tone({ type: 'sine', f0: 1320, f1: 660, duration: 0.3, gain: 0.07, attack: 0.004 });
  }

  noQi() {
    this.resume();
    if (!this.ctx) return;
    this._tone({ type: 'triangle', f0: 240, f1: 150, duration: 0.16, gain: 0.07, attack: 0.01 });
  }

  dodge() {
    this.resume();
    if (!this.ctx) return;
    this._noise({ duration: 0.22, type: 'bandpass', freq: 700, endFreq: 3000, q: 1.5, gain: 0.12, attack: 0.03 });
    this._tone({ type: 'sine', f0: 260, f1: 90, duration: 0.16, gain: 0.055, attack: 0.02 });
  }

  hurt() {
    this.resume();
    if (!this.ctx) return;
    this._tone({ type: 'sawtooth', f0: 190, f1: 62, duration: 0.26, gain: 0.14, attack: 0.005, filterFreq: 700 });
    this._noise({ duration: 0.2, type: 'lowpass', freq: 900, endFreq: 160, gain: 0.25, attack: 0.003 });
    this._tone({ type: 'sine', f0: 96, f1: 42, duration: 0.3, gain: 0.2, attack: 0.004 });
  }

  perfect() {
    this.resume();
    if (!this.ctx) return;
    const t = [0, 0.07, 0.14];
    [880, 1318.5, 1760, 2637].forEach((f, i) => {
      this._tone({ type: 'sine', f0: f, duration: 1.1 - i * 0.15, gain: 0.075 - i * 0.012, attack: 0.004, delay: t[Math.min(i, 2)] });
    });
    this._noise({ duration: 0.45, type: 'highpass', freq: 4200, q: 0.8, gain: 0.06, attack: 0.04 });
  }

  enemyWindup(big = false) {
    this.resume();
    if (!this.ctx) return;
    this._tone({ type: 'triangle', f0: big ? 150 : 220, f1: big ? 95 : 170, duration: 0.2, gain: big ? 0.08 : 0.045, attack: 0.02 });
  }

  enemyDie() {
    this.resume();
    if (!this.ctx) return;
    this._noise({ duration: 0.3, type: 'lowpass', freq: 900, endFreq: 110, gain: 0.2, attack: 0.004 });
    this._tone({ type: 'sine', f0: 170, f1: 48, duration: 0.34, gain: 0.16, attack: 0.004 });
  }

  bossRoar() {
    this.resume();
    if (!this.ctx) return;
    this._tone({ type: 'sawtooth', f0: 82, f1: 38, duration: 1.1, gain: 0.22, attack: 0.08, filterFreq: 420 });
    this._tone({ type: 'sawtooth', f0: 123, f1: 52, duration: 0.9, gain: 0.1, attack: 0.1, filterFreq: 600 });
    this._noise({ duration: 0.9, type: 'bandpass', freq: 520, endFreq: 160, q: 0.9, gain: 0.22, attack: 0.08 });
    this._drum(0.02, 0.34, 44);
  }

  bossShock() {
    this.resume();
    if (!this.ctx) return;
    this._tone({ type: 'sine', f0: 86, f1: 30, duration: 0.7, gain: 0.36, attack: 0.004 });
    this._noise({ duration: 0.65, type: 'lowpass', freq: 900, endFreq: 80, gain: 0.3, attack: 0.004 });
    this._noise({ duration: 0.35, type: 'bandpass', freq: 1800, endFreq: 300, q: 1, gain: 0.14, attack: 0.01, delay: 0.03 });
  }

  bossDash() {
    this.resume();
    if (!this.ctx) return;
    this._noise({ duration: 0.34, type: 'bandpass', freq: 500, endFreq: 2600, q: 1.2, gain: 0.22, attack: 0.04 });
    this._tone({ type: 'sawtooth', f0: 95, f1: 150, duration: 0.32, gain: 0.08, attack: 0.04, filterFreq: 600 });
  }

  execute() {
    this.resume();
    if (!this.ctx) return;
    this._noise({ duration: 0.5, type: 'bandpass', freq: 2600, endFreq: 200, q: 0.9, gain: 0.3, attack: 0.004 });
    this._tone({ type: 'sine', f0: 140, f1: 36, duration: 0.6, gain: 0.34, attack: 0.004 });
    this._tone({ type: 'triangle', f0: 990, f1: 330, duration: 0.5, gain: 0.09, attack: 0.004 });
    this._noise({ duration: 0.9, type: 'highpass', freq: 3000, q: 0.7, gain: 0.08, attack: 0.03, delay: 0.05 });
    this._pluck(midiLikeFreq('D5'), 0.04, 0.09, 2.2, 1.4);
    this._pluck(midiLikeFreq('A5'), 0.1, 0.08, 2.4, 1.4);
  }

  whiff() {
    this.resume();
    if (!this.ctx) return;
    this._noise({ duration: 0.14, type: 'bandpass', freq: 1400, endFreq: 600, q: 1.4, gain: 0.06, attack: 0.02 });
  }

  uiClick() {
    this.resume();
    if (!this.ctx) return;
    this._pluck(660, 0, 0.08, 0.5, 1.2);
  }

  victory() {
    this.resume();
    if (!this.ctx) return;
    const seq = ['D4', 'F4', 'G4', 'A4', 'C5', 'D5', 'F5', 'A5', 'D5'];
    seq.forEach((n, i) => {
      this._pluck(midiLikeFreq(n), 0.12 + i * 0.16, 0.085, 2.6, 1.2);
    });
    this._tone({ type: 'sine', f0: 146.83, duration: 3.2, gain: 0.08, attack: 0.3, bus: this.musicBus });
    this._tone({ type: 'sine', f0: 220, duration: 3.0, gain: 0.06, attack: 0.4, bus: this.musicBus });
    this._tone({ type: 'sine', f0: 293.66, duration: 2.8, gain: 0.05, attack: 0.5, bus: this.musicBus });
  }

  defeat() {
    this.resume();
    if (!this.ctx) return;
    const seq = ['A4', 'G4', 'F4', 'D4', 'C4', 'D3'];
    seq.forEach((n, i) => {
      this._pluck(midiLikeFreq(n) * (i > 3 ? 1 : 1), 0.1 + i * 0.24, 0.08, 2.8, 0.7);
    });
    this._tone({ type: 'sine', f0: 73.42, duration: 3.4, gain: 0.08, attack: 0.3, bus: this.musicBus });
  }
}
