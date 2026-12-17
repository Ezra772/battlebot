/**
 * Procedural Web Audio API sound engine with DynamicsCompressor limiter.
 * Synthesizes a smooth low-fatigue flywheel hum, modal steel-on-steel clangs,
 * and secondary metallic clinks when armor/parts detach.
 */
export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.noiseBuffer = null;

    this.spinnerOscMain = null;
    this.spinnerOscSub = null;
    this.spinnerFilter = null;
    this.spinnerGain = null;

    this.driveOsc = null;
    this.driveGain = null;

    this.muted = false;
    this.initialized = false;
  }

  init() {
    if (this.initialized || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 8;
    this.compressor.attack.value = 0.002;
    this.compressor.release.value = 0.14;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.48;

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Pre-generate 1s white noise buffer for metallic transients
    const bufferSize = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Smooth brushless flywheel motor hum (audible, warm, non-fatiguing)
    this.spinnerOscMain = this.ctx.createOscillator();
    this.spinnerOscMain.type = 'triangle';
    this.spinnerOscMain.frequency.value = 78;

    this.spinnerOscSub = this.ctx.createOscillator();
    this.spinnerOscSub.type = 'sine';
    this.spinnerOscSub.frequency.value = 156;

    this.spinnerFilter = this.ctx.createBiquadFilter();
    this.spinnerFilter.type = 'lowpass';
    this.spinnerFilter.frequency.value = 240;

    this.spinnerGain = this.ctx.createGain();
    this.spinnerGain.gain.value = 0;

    this.spinnerOscMain.connect(this.spinnerFilter);
    this.spinnerOscSub.connect(this.spinnerFilter);
    this.spinnerFilter.connect(this.spinnerGain);
    this.spinnerGain.connect(this.compressor);

    this.spinnerOscMain.start();
    this.spinnerOscSub.start();

    // Soft electric drive motor purr
    this.driveOsc = this.ctx.createOscillator();
    this.driveOsc.type = 'sine';
    this.driveOsc.frequency.value = 85;
    this.driveGain = this.ctx.createGain();
    this.driveGain.gain.value = 0;
    this.driveOsc.connect(this.driveGain);
    this.driveGain.connect(this.compressor);
    this.driveOsc.start();

    this.initialized = true;
  }

  resume() {
    if (!this.initialized) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.48, this.ctx.currentTime, 0.03);
    }
  }

  silenceMotors() {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.spinnerGain.gain.setTargetAtTime(0, now, 0.05);
    this.driveGain.gain.setTargetAtTime(0, now, 0.05);
  }

  updateMotors(playerMachine, secondMachine = null) {
    if (!this.initialized || !this.ctx || this.muted || (!playerMachine?.alive && !secondMachine?.alive)) {
      this.silenceMotors();
      return;
    }

    const now = this.ctx.currentTime;
    const r1 = playerMachine?.alive ? playerMachine.weapon.getRPMRatio() : 0;
    const r2 = secondMachine?.alive ? secondMachine.weapon.getRPMRatio() : 0;
    const rpmRatio = Math.max(r1, r2);

    if (rpmRatio > 0.03) {
      const freq = 72 + rpmRatio * 158;
      this.spinnerOscMain.frequency.setTargetAtTime(freq, now, 0.05);
      this.spinnerOscSub.frequency.setTargetAtTime(freq * 1.98, now, 0.05);
      this.spinnerFilter.frequency.setTargetAtTime(210 + rpmRatio * 620, now, 0.05);
      this.spinnerGain.gain.setTargetAtTime(0.015 + rpmRatio * 0.044, now, 0.05);
    } else {
      this.spinnerGain.gain.setTargetAtTime(0, now, 0.06);
    }

    const speedRatio = Math.min(1, playerMachine.getSpeed() / Math.max(1, playerMachine.specs.effectiveTopSpeed));
    const activeDrive = Math.abs(playerMachine.input.throttle) > 0.08 || speedRatio > 0.10;
    if (activeDrive) {
      this.driveOsc.frequency.setTargetAtTime(82 + speedRatio * 112, now, 0.05);
      this.driveGain.gain.setTargetAtTime(0.008 + speedRatio * 0.020, now, 0.05);
    } else {
      this.driveGain.gain.setTargetAtTime(0, now, 0.06);
    }
  }

  /**
   * Modal metallic steel-on-steel clang synthesis:
   * - Crisp high-bandpass impact transient
   * - 4 inharmonic steel plate resonance partials (constant pitch, staggered decay)
   * - Low sub-thump on heavy kinetic blows
   */
  playMetalImpact(impulse = 80) {
    if (!this.initialized || !this.ctx || this.muted || impulse < 20) return;

    const now = this.ctx.currentTime;
    const intensity = Math.min(1.0, Math.max(0.18, impulse / 380));

    // Layer 1: High steel-on-steel clack transient
    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600 + Math.random() * 1500;
    bp.Q.value = 2.8;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.36 * intensity, now + 0.002);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045 + intensity * 0.05);

    noiseSrc.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(this.compressor);
    noiseSrc.start(now);
    noiseSrc.stop(now + 0.12);

    // Layer 2: 4 inharmonic metallic resonance modes (steel plate clang)
    const root = 380 + Math.random() * 170;
    const modes = [
      { ratio: 1.0, gain: 0.20, decay: 0.22 + intensity * 0.16, type: 'triangle' },
      { ratio: 1.56, gain: 0.16, decay: 0.17 + intensity * 0.12, type: 'sine' },
      { ratio: 2.41, gain: 0.13, decay: 0.12 + intensity * 0.08, type: 'sine' },
      { ratio: 3.34, gain: 0.09, decay: 0.08 + intensity * 0.05, type: 'sine' },
    ];

    for (const m of modes) {
      const osc = this.ctx.createOscillator();
      osc.type = m.type;
      const jitter = 0.985 + Math.random() * 0.03;
      osc.frequency.setValueAtTime(root * m.ratio * jitter, now);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(m.gain * intensity, now + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0008, now + m.decay);

      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + m.decay + 0.03);
    }

    // Layer 3: Heavy structural kinetic punch
    if (impulse > 110) {
      const thump = this.ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(125, now);
      thump.frequency.exponentialRampToValueAtTime(46, now + 0.085);

      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.28 * intensity, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

      thump.connect(tg);
      tg.connect(this.compressor);
      thump.start(now);
      thump.stop(now + 0.11);
    }
  }

  /**
   * Plays a sharp metallic snap + delayed floor bounce clink when armor or parts detach.
   */
  playPartDetach() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    const ring = (startTime, f1, f2, dur, vol) => {
      [f1, f2].forEach((freq) => {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, startTime);
        g.gain.linearRampToValueAtTime(vol, startTime + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);
        osc.connect(g);
        g.connect(this.compressor);
        osc.start(startTime);
        osc.stop(startTime + dur + 0.02);
      });
    };

    // Initial bolt shear snap + secondary floor bounce clinks
    ring(now, 920, 1680, 0.16, 0.18);
    ring(now + 0.11, 1340, 2290, 0.10, 0.09);
    ring(now + 0.21, 1520, 2540, 0.07, 0.05);
  }
}
