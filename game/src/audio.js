// Synthesized sound: no audio files, just oscillators shaped into stone
// steps, gem chimes and a small victory arpeggio. Starts on first input,
// as browsers require, and M silences it.

export class LanternAudio {
  constructor() {
    this.context = null;
    this.muted = false;
  }

  wake() {
    if (!this.context) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioCtor) this.context = new AudioCtor();
    }
    if (this.context && this.context.state === "suspended") this.context.resume();
  }

  tone(freq, seconds, type, volume, delay = 0, slideTo = null) {
    if (!this.context || this.muted) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  step() { this.tone(140 + Math.random() * 40, 0.07, "triangle", 0.05); }
  bump() { this.tone(82, 0.12, "sine", 0.16, 0, 55); }
  gem() { this.tone(1180, 0.16, "sine", 0.12); this.tone(1760, 0.22, "sine", 0.09, 0.06); }
  key() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.18, "triangle", 0.12, i * 0.07)); }
  unlock() { this.tone(220, 0.3, "square", 0.05, 0, 440); this.tone(880, 0.35, "sine", 0.12, 0.12); }
  chalk() { this.tone(2400, 0.05, "sawtooth", 0.025, 0, 1500); }
  hint() { this.tone(990, 0.25, "sine", 0.1, 0, 1480); }
  caught() { this.tone(392, 0.35, "sawtooth", 0.11, 0, 147); }
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.34, "triangle", 0.13, i * 0.1)); }
  lose() { [440, 349, 262].forEach((f, i) => this.tone(f, 0.3, "triangle", 0.11, i * 0.13)); }
}
