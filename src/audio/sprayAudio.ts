/**
 * 100% Procedural Web Audio API synthesizer for the AeroFresh Automatic Dispenser:
 * - Miniature DC motor whirr + gear engagement click
 * - Pressurized aerosol mist spray hiss ("Pssshhh!")
 * - Return spring mechanical snap
 * - Door latch click & tactile button click
 */
export class DispenserAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;
  private volume = 0.75;

  public setConfig(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const len = Math.floor(this.ctx.sampleRate * 1.6);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      // Pink-ish white noise blend for silky realistic aerosol hiss
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        ch[i] = (b0 + b1 + b2 + white * 0.55) * 0.65;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  /**
   * Plays full mechanical + pressurized aerosol spray sequence.
   */
  public playSpraySequence(bursts: number = 1, intensity: number = 2): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const baseTime = ctx.currentTime + 0.01;
    const safeBursts = Math.max(1, Math.min(3, bursts));
    const gainScale = this.volume * (0.65 + intensity * 0.14);

    for (let b = 0; b < safeBursts; b++) {
      const t0 = baseTime + b * 0.72;
      this.scheduleSingleBurst(ctx, t0, gainScale);
    }
  }

  private scheduleSingleBurst(ctx: AudioContext, t0: number, gainScale: number): void {
    // 1. Miniature DC motor whirr + nylon gear ramp (0.00s - 0.19s)
    const motorOsc = ctx.createOscillator();
    const motorHarm = ctx.createOscillator();
    const motorFilter = ctx.createBiquadFilter();
    const motorGain = ctx.createGain();

    motorOsc.type = 'sawtooth';
    motorOsc.frequency.setValueAtTime(165, t0);
    motorOsc.frequency.exponentialRampToValueAtTime(245, t0 + 0.09);
    motorOsc.frequency.exponentialRampToValueAtTime(190, t0 + 0.2);

    motorHarm.type = 'triangle';
    motorHarm.frequency.setValueAtTime(490, t0);
    motorHarm.frequency.exponentialRampToValueAtTime(710, t0 + 0.12);

    motorFilter.type = 'bandpass';
    motorFilter.frequency.setValueAtTime(620, t0);
    motorFilter.Q.setValueAtTime(2.2, t0);

    motorGain.gain.setValueAtTime(0.0001, t0);
    motorGain.gain.linearRampToValueAtTime(0.11 * gainScale, t0 + 0.03);
    motorGain.gain.setValueAtTime(0.09 * gainScale, t0 + 0.14);
    motorGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);

    motorOsc.connect(motorFilter);
    motorHarm.connect(motorFilter);
    motorFilter.connect(motorGain);
    motorGain.connect(ctx.destination);

    motorOsc.start(t0);
    motorHarm.start(t0);
    motorOsc.stop(t0 + 0.24);
    motorHarm.stop(t0 + 0.24);

    // 2. Pressurized aerosol spray burst ("Pssshhh!") (0.11s - 0.64s)
    const tSpray = t0 + 0.11;
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.noiseBuffer;

    // High-pressure nozzle jet shimmer (4.8kHz bandpass)
    const jetFilter = ctx.createBiquadFilter();
    jetFilter.type = 'bandpass';
    jetFilter.frequency.setValueAtTime(5400, tSpray);
    jetFilter.frequency.exponentialRampToValueAtTime(3400, tSpray + 0.45);
    jetFilter.Q.setValueAtTime(0.85, tSpray);

    // Crisp airy high-shelf mist tail
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'highpass';
    airFilter.frequency.setValueAtTime(1950, tSpray);

    const sprayGain = ctx.createGain();
    sprayGain.gain.setValueAtTime(0.0001, tSpray);
    sprayGain.gain.linearRampToValueAtTime(0.46 * gainScale, tSpray + 0.022);
    sprayGain.gain.setValueAtTime(0.4 * gainScale, tSpray + 0.24);
    sprayGain.gain.exponentialRampToValueAtTime(0.09 * gainScale, tSpray + 0.39);
    sprayGain.gain.exponentialRampToValueAtTime(0.0001, tSpray + 0.56);

    noiseSrc.connect(jetFilter);
    jetFilter.connect(airFilter);
    airFilter.connect(sprayGain);
    sprayGain.connect(ctx.destination);

    noiseSrc.start(tSpray, Math.random() * 0.35, 0.58);

    // Secondary soft low-air pressure whoosh layer
    const bodyNoise = ctx.createBufferSource();
    bodyNoise.buffer = this.noiseBuffer;
    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'bandpass';
    bodyFilter.frequency.setValueAtTime(1450, tSpray);
    bodyFilter.Q.setValueAtTime(1.1, tSpray);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, tSpray);
    bodyGain.gain.linearRampToValueAtTime(0.18 * gainScale, tSpray + 0.03);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, tSpray + 0.44);

    bodyNoise.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    bodyNoise.start(tSpray, 0.1, 0.48);

    // 3. Rocker arm return spring click (0.50s)
    const tClick = t0 + 0.50;
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(1180, tClick);
    clickOsc.frequency.exponentialRampToValueAtTime(280, tClick + 0.032);
    clickGain.gain.setValueAtTime(0.0001, tClick);
    clickGain.gain.linearRampToValueAtTime(0.1 * gainScale, tClick + 0.004);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, tClick + 0.038);

    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickOsc.start(tClick);
    clickOsc.stop(tClick + 0.042);
  }

  /**
   * Plays subtle tactile ABS click for buttons & door latch.
   */
  public playMechanicalClick(isDoorLatch = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime + 0.005;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isDoorLatch ? 680 : 1280, t);
    osc.frequency.exponentialRampToValueAtTime(isDoorLatch ? 210 : 480, t + (isDoorLatch ? 0.045 : 0.025));

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime((isDoorLatch ? 0.16 : 0.09) * this.volume, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (isDoorLatch ? 0.05 : 0.028));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.noiseBuffer = null;
  }
}
