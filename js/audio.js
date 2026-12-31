// Synthesized WebAudio Sound Engine (original, zero external assets)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = Boolean(m);
  }

  tone(freq, dur = 0.12, type = "sine", vol = 0.12, delay = 0, slideTo = null) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  swap() {
    this.tone(320, 0.07, "triangle", 0.08, 0, 440);
  }

  invalid() {
    this.tone(180, 0.12, "sawtooth", 0.06, 0, 120);
  }

  match(combo = 1) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
    const base = scale[Math.min(combo - 1, scale.length - 1)];
    this.tone(base, 0.16, "triangle", 0.11, 0);
    this.tone(base * 1.25, 0.18, "sine", 0.08, 0.04);
  }

  synergy() {
    this.tone(440, 0.22, "triangle", 0.12, 0, 880);
    this.tone(659.25, 0.25, "sine", 0.1, 0.06, 1318.5);
    this.tone(880, 0.3, "sine", 0.09, 0.12);
  }

  forge() {
    this.tone(140, 0.28, "sawtooth", 0.12, 0, 95);
    this.tone(880, 0.32, "triangle", 0.1, 0.03, 660);
    this.tone(1320, 0.35, "sine", 0.07, 0.06);
  }

  evolve() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.tone(f, 0.26, "triangle", 0.1, i * 0.07);
    });
  }

  victory() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, 0.3, "triangle", 0.11, i * 0.09);
    });
  }

  defeat() {
    [349.23, 311.13, 261.63].forEach((f, i) => {
      this.tone(f, 0.28, "sawtooth", 0.07, i * 0.12);
    });
  }

  click() {
    this.tone(620, 0.05, "sine", 0.06);
  }
}

export const sfx = new SoundEngine();
