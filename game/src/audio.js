// Sound: every effect is synthesised with WebAudio — no audio files, no network.
// A thud is a low sine drop plus filtered noise; pops, chimes and whooshes are short
// oscillator/noise envelopes. AudioContext starts on the first user gesture.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch (e) {
      this.ctx = null;
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }

  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, vol, filterFreq, type = 'lowpass') {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
  }

  /** Impact thud, scaled by strength 0..1. */
  thud(strength) {
    if (strength < 0.12) return;
    const s = Math.min(1, strength);
    this.tone(120 + 60 * s, 0.12, 'sine', 0.25 * s, 55);
    this.noise(0.09, 0.12 * s, 500 + 900 * s);
  }

  /** Wooden clack for light hits. */
  clack(strength) {
    if (strength < 0.2) return;
    this.tone(620, 0.05, 'triangle', 0.1 * strength, 320);
  }

  pop() {
    this.tone(520, 0.09, 'sine', 0.16, 880);
  }

  click() {
    this.tone(880, 0.04, 'square', 0.06, 660);
  }

  explosion() {
    this.noise(0.5, 0.5, 900);
    this.tone(90, 0.4, 'sine', 0.4, 30);
  }

  whoosh() {
    this.noise(0.7, 0.22, 1400, 'bandpass');
  }

  launch() {
    this.noise(0.25, 0.2, 2200, 'bandpass');
    this.tone(300, 0.2, 'sawtooth', 0.07, 700);
  }

  /** Little success arpeggio. */
  fanfare() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.22, 'triangle', 0.18), i * 90);
    });
  }

  fail() {
    this.tone(220, 0.3, 'sawtooth', 0.1, 110);
  }
}
