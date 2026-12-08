export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastWetSwishAt = 0;
  public muted = false;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  public resume(): void {
    if (this.ctx && !this.muted && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(): AudioBuffer {
    const sampleRate = this.ctx!.sampleRate;
    const buffer = this.ctx!.createBuffer(1, sampleRate * 1.2, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public playSlide(powerNorm = 0.6): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650 + powerNorm * 700, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.24 + powerNorm * 0.2);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11 + powerNorm * 0.08, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28 + powerNorm * 0.22);

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.55);

    const click = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(520, now);
    click.frequency.exponentialRampToValueAtTime(160, now + 0.045);
    clickGain.gain.setValueAtTime(0.14, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    click.connect(clickGain).connect(this.ctx.destination);
    click.start(now);
    click.stop(now + 0.06);
  }

  public playPageFlip(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1200, now);
    filter.frequency.exponentialRampToValueAtTime(2800, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(750, now + 0.36);
    filter.Q.value = 1.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.06);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.39);

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.42);
  }

  public playHit(isDirect: boolean): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const pop = this.ctx.createOscillator();
    const popGain = this.ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(190, now);
    pop.frequency.exponentialRampToValueAtTime(70, now + 0.07);
    popGain.gain.setValueAtTime(0.18, now);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    pop.connect(popGain).connect(this.ctx.destination);
    pop.start(now);
    pop.stop(now + 0.09);

    const notes = isDirect ? [587.33, 739.99, 880.0] : [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(g).connect(this.ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playMiss(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.14);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /**
   * Soft rubbery boing when bouncing off a two-tone eraser backboard.
   */
  public playEraserBounce(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.045);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.13);
    g.gain.setValueAtTime(0.17, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /**
   * Dull wooden clack when blocked by a wooden scale / ruler.
   */
  public playRulerClack(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const wood = this.ctx.createOscillator();
    const woodGain = this.ctx.createGain();
    wood.type = 'triangle';
    wood.frequency.setValueAtTime(380, now);
    wood.frequency.exponentialRampToValueAtTime(115, now + 0.048);
    woodGain.gain.setValueAtTime(0.19, now);
    woodGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    wood.connect(woodGain).connect(this.ctx.destination);
    wood.start(now);
    wood.stop(now + 0.06);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(920, now);
      filter.Q.value = 2.5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      src.connect(filter).connect(g).connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.045);
    }
  }

  /**
   * Subtle wet swish when gliding across a water stain (throttled so it never spams).
   */
  public playWetSwish(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const nowMs = performance.now();
    if (nowMs - this.lastWetSwishAt < 180) return;
    this.lastWetSwishAt = nowMs;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450, now);
    filter.frequency.exponentialRampToValueAtTime(580, now + 0.14);
    filter.Q.value = 2.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.16);
  }

  public playBounce(): void {
    this.playEraserBounce();
  }

  public playPencilDoodle(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    [0, 0.075].forEach((offset, idx) => {
      const src = this.ctx!.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx!.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(idx === 0 ? 1900 : 2400, now + offset);
      filter.Q.value = 2.4;

      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.09, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.065);

      src.connect(filter).connect(gain).connect(this.ctx!.destination);
      src.start(now + offset);
      src.stop(now + offset + 0.075);
    });
  }

  public playSchoolBell(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const partials = [740, 1495, 2210, 2980];
    [0, 0.24, 0.48].forEach((offset, strikeIdx) => {
      partials.forEach((freq, pIdx) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'sine';
        const t = now + offset;
        osc.frequency.setValueAtTime(freq, t);
        const amp = (0.11 / (pIdx + 1)) * (strikeIdx === 2 ? 1.15 : 0.9);
        const decay = strikeIdx === 2 ? 1.15 : 0.42;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(amp, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
        osc.connect(g).connect(this.ctx!.destination);
        osc.start(t);
        osc.stop(t + decay + 0.05);
      });
    });
  }
}
