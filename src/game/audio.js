// Small procedural sound engine. No audio files are loaded.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambientStarted = false;
    this.noiseBuffer = null;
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
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this.makeNoise(2);
      this.startAmbient();
    } catch {
      this.ctx = null;
    }
  }

  makeNoise(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.03);
  }

  tone({ freq = 220, endFreq = freq, type = 'sine', dur = 0.2, gain = 0.2, delay = 0, attack = 0.005 }) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  noise({ dur = 0.2, gain = 0.2, freq = 800, q = 1, type = 'bandpass', delay = 0 }) {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  startAmbient() {
    if (!this.ctx || this.ambientStarted) return;
    this.ambientStarted = true;
    const t = this.ctx.currentTime;
    const bus = this.ctx.createGain();
    bus.gain.value = 0.0;
    bus.gain.linearRampToValueAtTime(0.16, t + 3);
    bus.connect(this.master);

    // Low drone
    const freqs = [36.7, 55, 73.4, 110.2];
    freqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = i % 2 ? 'sawtooth' : 'sine';
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.value = i === 0 ? 0.5 : 0.12;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 220;
      osc.connect(lp);
      lp.connect(g);
      g.connect(bus);
      osc.start(t);
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.05 + i * 0.017;
      const lg = this.ctx.createGain();
      lg.gain.value = 0.06;
      lfo.connect(lg);
      lg.connect(g.gain);
      lfo.start(t);
    });

    // Wind
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 320;
    bp.Q.value = 0.7;
    const wg = this.ctx.createGain();
    wg.gain.value = 0.12;
    src.connect(bp);
    bp.connect(wg);
    wg.connect(bus);
    src.start(t);
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lg = this.ctx.createGain();
    lg.gain.value = 140;
    lfo.connect(lg);
    lg.connect(bp.frequency);
    lfo.start(t);
  }

  shoot() {
    this.tone({ freq: 880, endFreq: 180, type: 'sawtooth', dur: 0.11, gain: 0.12 });
    this.tone({ freq: 1600, endFreq: 420, type: 'triangle', dur: 0.08, gain: 0.08 });
    this.noise({ dur: 0.07, gain: 0.07, freq: 2400, q: 0.8 });
  }

  hit(crit = false) {
    this.tone({ freq: crit ? 1320 : 980, endFreq: crit ? 660 : 520, type: 'triangle', dur: 0.12, gain: crit ? 0.16 : 0.1 });
    this.noise({ dur: 0.05, gain: 0.06, freq: 3200, q: 1.4 });
  }

  doomHit() {
    this.tone({ freq: 150, endFreq: 70, type: 'square', dur: 0.14, gain: 0.08 });
    this.noise({ dur: 0.1, gain: 0.08, freq: 500, q: 0.8 });
  }

  cast() {
    this.tone({ freq: 110, endFreq: 330, type: 'sawtooth', dur: 0.55, gain: 0.12 });
    this.tone({ freq: 220, endFreq: 660, type: 'sine', dur: 0.5, gain: 0.08, delay: 0.05 });
    this.noise({ dur: 0.5, gain: 0.06, freq: 700, q: 0.6 });
  }

  orb() {
    this.tone({ freq: 420, endFreq: 180, type: 'sawtooth', dur: 0.22, gain: 0.08 });
    this.noise({ dur: 0.18, gain: 0.05, freq: 1100, q: 0.7 });
  }

  teleport() {
    this.tone({ freq: 660, endFreq: 90, type: 'sine', dur: 0.45, gain: 0.14 });
    this.noise({ dur: 0.45, gain: 0.1, freq: 900, q: 0.5, type: 'lowpass' });
  }

  slam() {
    this.tone({ freq: 95, endFreq: 28, type: 'sine', dur: 0.7, gain: 0.35 });
    this.noise({ dur: 0.55, gain: 0.22, freq: 180, q: 0.6, type: 'lowpass' });
  }

  lightning() {
    this.noise({ dur: 0.35, gain: 0.22, freq: 1800, q: 0.4, type: 'highpass' });
    this.tone({ freq: 70, endFreq: 30, type: 'sawtooth', dur: 0.5, gain: 0.2 });
  }

  hurt() {
    this.tone({ freq: 180, endFreq: 60, type: 'sawtooth', dur: 0.28, gain: 0.18 });
    this.noise({ dur: 0.2, gain: 0.14, freq: 420, q: 0.7 });
  }

  dash() {
    this.noise({ dur: 0.22, gain: 0.12, freq: 1500, q: 0.6, type: 'bandpass' });
    this.tone({ freq: 300, endFreq: 900, type: 'sine', dur: 0.18, gain: 0.06 });
  }

  victory() {
    [220, 277.2, 329.6, 440, 554.4].forEach((f, i) => {
      this.tone({ freq: f, endFreq: f, type: 'triangle', dur: 1.6, gain: 0.12, delay: i * 0.12, attack: 0.04 });
    });
  }

  defeat() {
    [196, 164.8, 130.8, 98].forEach((f, i) => {
      this.tone({ freq: f, endFreq: f * 0.94, type: 'sawtooth', dur: 1.4, gain: 0.1, delay: i * 0.2, attack: 0.04 });
    });
  }
}
