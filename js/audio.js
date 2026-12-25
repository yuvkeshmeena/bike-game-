/**
 * REAL BIKE SIMULATOR — Procedural Web Audio Engine Synthesizer
 * Synthesizes inline-4 superbike harmonics, wind rush, tire brake hiss,
 * gear-shift pops, near-miss whoosh, and impact effects with zero audio files.
 */

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
    this.brakeGain = null;
    this.hornGain = null;
    this.hornOsc1 = null;
    this.hornOsc2 = null;
    this.osc1 = null;
    this.osc2 = null;
    this.osc3 = null;
    this.engineFilter = null;
    this.initialized = false;
    this.volume = 0.65;
    this.muted = false;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window['webkitAudioContext'];
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      // Engine harmonic stack (sawtooth + triangle + sub)
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 420;
      this.engineFilter.Q.value = 3.2;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc1.frequency.value = 82;

      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = 164;

      this.osc3 = this.ctx.createOscillator();
      this.osc3.type = 'sawtooth';
      this.osc3.frequency.value = 41;

      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.4;
      const harmGain = this.ctx.createGain();
      harmGain.gain.value = 0.35;

      this.osc1.connect(this.engineFilter);
      this.osc2.connect(harmGain);
      harmGain.connect(this.engineFilter);
      this.osc3.connect(subGain);
      subGain.connect(this.engineFilter);

      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.osc1.start();
      this.osc2.start();
      this.osc3.start();

      // Shared white noise buffer for wind rush & tire scrub
      const bufSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;

      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 500;
      this.windFilter.Q.value = 0.6;

      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;

      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSrc.start();

      const brakeSrc = this.ctx.createBufferSource();
      brakeSrc.buffer = noiseBuf;
      brakeSrc.loop = true;

      const brakeFilter = this.ctx.createBiquadFilter();
      brakeFilter.type = 'highpass';
      brakeFilter.frequency.value = 2600;

      this.brakeGain = this.ctx.createGain();
      this.brakeGain.gain.value = 0;

      brakeSrc.connect(brakeFilter);
      brakeFilter.connect(this.brakeGain);
      this.brakeGain.connect(this.masterGain);
      brakeSrc.start();

      // Dual-tone sportbike horn (390 Hz + 492 Hz slightly dissonant brassy bite)
      const hornFilter = this.ctx.createBiquadFilter();
      hornFilter.type = 'bandpass';
      hornFilter.frequency.value = 1100;
      hornFilter.Q.value = 0.8;

      this.hornGain = this.ctx.createGain();
      this.hornGain.gain.value = 0;

      this.hornOsc1 = this.ctx.createOscillator();
      this.hornOsc1.type = 'sawtooth';
      this.hornOsc1.frequency.value = 392;

      this.hornOsc2 = this.ctx.createOscillator();
      this.hornOsc2.type = 'sawtooth';
      this.hornOsc2.frequency.value = 494;

      this.hornOsc1.connect(hornFilter);
      this.hornOsc2.connect(hornFilter);
      hornFilter.connect(this.hornGain);
      this.hornGain.connect(this.masterGain);
      this.hornOsc1.start();
      this.hornOsc2.start();

      this.noiseBuf = noiseBuf;
      this.initialized = true;
    } catch {
      // Ignore audio errors on restricted environments
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    try {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
      }
    } catch {
      // Ignore audio scheduling errors
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    try {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
      }
    } catch {
      // Ignore audio scheduling errors
    }
  }

  update({ active, speedRatio, rpmRatio, throttle, braking, idleMode, enginePitchMul = 1.0 }) {
    if (!this.initialized || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;

      if (!active) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.12);
        this.windGain.gain.setTargetAtTime(0, now, 0.12);
        this.brakeGain.gain.setTargetAtTime(0, now, 0.08);
        if (this.hornGain) this.hornGain.gain.setTargetAtTime(0, now, 0.03);
        return;
      }

      if (idleMode) {
        // Subtle purring superbike idle on Title/Garage
        const wobble = (1 + Math.sin(now * 24) * 0.015) * enginePitchMul;
        this.osc1.frequency.setTargetAtTime(64 * wobble, now, 0.06);
        this.osc2.frequency.setTargetAtTime(128 * wobble, now, 0.06);
        this.osc3.frequency.setTargetAtTime(32 * wobble, now, 0.06);
        this.engineFilter.frequency.setTargetAtTime(280, now, 0.08);
        this.engineGain.gain.setTargetAtTime(0.05, now, 0.12);
        this.windGain.gain.setTargetAtTime(0, now, 0.1);
        this.brakeGain.gain.setTargetAtTime(0, now, 0.08);
        if (this.hornGain) this.hornGain.gain.setTargetAtTime(0, now, 0.03);
        return;
      }

      const baseFreq = (58 + rpmRatio * 235) * enginePitchMul;
      this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.035);
      this.osc2.frequency.setTargetAtTime(baseFreq * 2.0, now, 0.035);
      this.osc3.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.035);

      const filterFreq = 300 + rpmRatio * 1850 + (throttle > 0.1 ? 450 : 0);
      this.engineFilter.frequency.setTargetAtTime(filterFreq, now, 0.05);

      const targetEngGain = 0.09 + rpmRatio * 0.08 + (throttle > 0.1 ? 0.05 : 0);
      this.engineGain.gain.setTargetAtTime(targetEngGain, now, 0.05);

      const windVol = Math.min(0.24, speedRatio * speedRatio * 0.24);
      this.windGain.gain.setTargetAtTime(windVol, now, 0.08);
      this.windFilter.frequency.setTargetAtTime(360 + speedRatio * 1450, now, 0.08);

      const brakeVol = braking && speedRatio > 0.15 ? 0.08 * speedRatio : 0;
      this.brakeGain.gain.setTargetAtTime(brakeVol, now, 0.04);
    } catch {
      // Ignore audio scheduling errors
    }
  }

  setHorn(active) {
    if (!this.initialized || !this.ctx || !this.hornGain) return;
    try {
      const now = this.ctx.currentTime;
      const target = active && !this.muted ? 0.24 : 0.0;
      this.hornGain.gain.setTargetAtTime(target, now, active ? 0.015 : 0.03);
    } catch {
      // Ignore audio scheduling errors
    }
  }

  playShiftPop() {
    if (!this.initialized || !this.ctx || !this.noiseBuf || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 320;
      filter.Q.value = 1.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.1);
    } catch {
      // Ignore audio scheduling errors
    }
  }

  playNearMiss(intensity = 1) {
    if (!this.initialized || !this.ctx || !this.noiseBuf || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.0;
      filter.frequency.setValueAtTime(1100, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.28);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24 * intensity, now + 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.32);
    } catch {
      // Ignore audio scheduling errors
    }
  }

  playCrash() {
    if (!this.initialized || !this.ctx || !this.noiseBuf || this.muted) return;
    try {
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.35);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(0.55, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(og);
      og.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.45);

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.frequency.exponentialRampToValueAtTime(360, now + 0.55);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.6);
    } catch {
      // Ignore audio scheduling errors
    }
  }

  playScrape(intensity = 0.8) {
    if (!this.initialized || !this.ctx || !this.noiseBuf || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1850;
      filter.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22 * intensity, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.18);
    } catch {
      // Ignore audio scheduling errors
    }
  }

  playUiTick() {
    if (!this.initialized || !this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.04);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.05);
    } catch {
      // Ignore audio scheduling errors
    }
  }

  playCoinChime() {
    if (!this.initialized || !this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const freqs = [880, 1318.5];
      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        const t = now + idx * 0.065;
        osc.frequency.setValueAtTime(f, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    } catch {
      // Ignore audio scheduling errors
    }
  }

  playUnlock() {
    if (!this.initialized || !this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        const t = now + idx * 0.07;
        osc.frequency.setValueAtTime(f, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.13, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    } catch {
      // Ignore audio scheduling errors
    }
  }

  playMissionComplete() {
    if (!this.initialized || !this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const notes = [587.33, 739.99, 880, 1174.66];
      notes.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1800;
        const t = now + idx * 0.09;
        osc.frequency.setValueAtTime(f, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.09, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(filter);
        filter.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.58);
      });
    } catch {
      // Ignore audio scheduling errors
    }
  }
}
