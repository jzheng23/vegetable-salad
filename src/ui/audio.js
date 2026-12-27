/**
 * Tiny original Web Audio soundboard. No files, music, voice, or network
 * requests are involved. Sounds only start after a user gesture.
 */
export class SoundBoard {
  constructor(muted = false) {
    this.muted = muted;
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.015);
    }
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AudioContext) return;
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.85;
        this.master.connect(this.ctx.destination);
        const length = Math.floor(this.ctx.sampleRate * 0.25);
        this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    } catch {
      this.ctx = null;
    }
  }

  _tone(freq, start, duration, { type = "sine", gain = 0.03, endFreq = null } = {}) {
    const oscillator = this.ctx.createOscillator();
    const envelope = this.ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freq, start);
    if (endFreq) oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), start + duration);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.015, duration * 0.3));
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  _crunch(start, gain = 0.018, duration = 0.07, center = 1500) {
    if (!this.noiseBuffer) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = center;
    filter.Q.value = 1.1;
    const envelope = this.ctx.createGain();
    envelope.gain.setValueAtTime(gain, start);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.master);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  play(name, detail = {}) {
    if (!this.ctx || !this.master || this.muted) return;
    try {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      const now = this.ctx.currentTime + 0.008;
      const depth = Math.min(5, Math.max(1, detail.depth ?? 1));
      if (name === "swap") {
        this._tone(470, now, 0.07, { gain: 0.022, endFreq: 560 });
      } else if (name === "shuffle") {
        this._tone(300, now, 0.12, { gain: 0.018, endFreq: 430 });
      } else if (name === "reject") {
        this._tone(190, now, 0.11, { type: "triangle", gain: 0.026, endFreq: 135 });
      } else if (name === "match") {
        const pitch = 2 ** ((depth - 1) * 2 / 12);
        this._tone(440 * pitch, now, 0.09, { type: "triangle", gain: 0.032, endFreq: 520 * pitch });
        this._tone(660 * pitch, now + 0.055, 0.1, { gain: 0.02 });
        this._crunch(now, 0.016 + depth * 0.002, 0.06, 1700);
      } else if (name === "special") {
        [523, 659, 784].forEach((freq, index) => {
          this._tone(freq, now + index * 0.045, 0.16, { type: "triangle", gain: 0.025 });
        });
        this._crunch(now + 0.01, 0.012, 0.09, 2100);
      } else if (name === "fall") {
        this._tone(170, now, 0.08, { gain: 0.012, endFreq: 120 });
      } else if (name === "collect") {
        this._tone(659, now, 0.12, { type: "triangle", gain: 0.03 });
        this._tone(988, now + 0.08, 0.18, { gain: 0.028 });
      } else if (name === "win") {
        [523, 659, 784, 1047].forEach((freq, index) => {
          this._tone(freq, now + index * 0.105, 0.24, { type: "triangle", gain: 0.034 });
        });
      } else if (name === "lose") {
        [392, 330, 262].forEach((freq, index) => {
          this._tone(freq, now + index * 0.13, 0.28, { gain: 0.028 });
        });
      }
    } catch {
      // Audio is optional feedback; gameplay must never depend on it.
    }
  }
}
