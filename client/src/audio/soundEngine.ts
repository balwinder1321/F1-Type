class SoundEngine {
  private ctx: AudioContext | null = null;
  private engineBuffer: AudioBuffer | null = null;
  private engineLoading = false;
  private engineSource: AudioBufferSourceNode | null = null;
  private engineGain: GainNode | null = null;
  private chimeAudio: HTMLAudioElement | null = null;
  private openingChimePlayed = false;

  public enabled = true;
  public volume = 0.55;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private async ensureEngineBuffer(): Promise<AudioBuffer | null> {
    if (this.engineBuffer) return this.engineBuffer;
    const ctx = this.ensureContext();
    if (!ctx || this.engineLoading) return null;

    this.engineLoading = true;
    try {
      const res = await fetch('/audio/engine-rev.mp3');
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      this.engineBuffer = await ctx.decodeAudioData(arr);
      return this.engineBuffer;
    } catch {
      return null;
    } finally {
      this.engineLoading = false;
    }
  }

  /**
   * Plays the uploaded startup chime on game open (first interaction) and race start.
   */
  playChime(): void {
    if (!this.enabled || typeof window === 'undefined') return;
    try {
      if (!this.chimeAudio) {
        this.chimeAudio = new Audio('/audio/race-start-chime.mp3');
      }
      this.chimeAudio.volume = Math.min(1, Math.max(0.05, this.volume));
      this.chimeAudio.currentTime = 0;
      void this.chimeAudio.play().catch(() => {
        // Browser autoplay blocked before user gesture; ignore silently
      });
    } catch {
      // ignore
    }
  }

  playGameOpenOnce(): void {
    if (this.openingChimePlayed) return;
    this.openingChimePlayed = true;
    this.playChime();
    void this.ensureEngineBuffer();
  }

  async startEngineLoop(): Promise<void> {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const buffer = await this.ensureEngineBuffer();
    if (!buffer || !this.enabled) return;

    this.stopEngineLoop();

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    // Loop the active high-rev section cleanly (0.6s .. buffer.duration - 0.3s)
    if (buffer.duration > 2.0) {
      source.loopStart = 0.65;
      source.loopEnd = buffer.duration - 0.35;
    }
    source.playbackRate.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.14 * this.volume, ctx.currentTime + 0.25);

    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0);

    this.engineSource = source;
    this.engineGain = gain;
  }

  /**
   * Modulates engine pitch (RPM) and volume dynamically based on current car speed & boost.
   */
  updateEngineSpeed(speed: number, boostActive: boolean): void {
    if (!this.enabled) {
      this.stopEngineLoop();
      return;
    }
    if (!this.ctx || !this.engineSource || !this.engineGain) return;

    const now = this.ctx.currentTime;
    const normalized = Math.max(0, Math.min(1, speed / 52));
    const targetRate = 0.68 + normalized * 1.15 + (boostActive ? 0.32 : 0);
    const targetGain = (0.1 + normalized * 0.45 + (boostActive ? 0.14 : 0)) * this.volume;

    this.engineSource.playbackRate.setTargetAtTime(targetRate, now, 0.08);
    this.engineGain.gain.setTargetAtTime(Math.min(0.85, targetGain), now, 0.08);
  }

  stopEngineLoop(): void {
    if (this.engineSource) {
      try {
        this.engineSource.stop();
        this.engineSource.disconnect();
      } catch {
        // ignore if already stopped
      }
      this.engineSource = null;
    }
    if (this.engineGain) {
      try {
        this.engineGain.disconnect();
      } catch {
        // ignore
      }
      this.engineGain = null;
    }
  }

  playKeyHit(combo = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 460 + Math.min(combo, 30) * 9;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.035);

    gain.gain.setValueAtTime(0.06 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playKeyError(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.linearRampToValueAtTime(95, now + 0.11);

    gain.gain.setValueAtTime(0.14 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playCountdownBeep(go = false): void {
    if (go) {
      this.playChime();
      void this.startEngineLoop();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);

    gain.gain.setValueAtTime(0.15 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playBoost(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.32);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.65);

    gain.gain.setValueAtTime(0.16 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.7);
  }

  playFinish(won: boolean): void {
    this.stopEngineLoop();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [392, 493.88, 587.33];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.16 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    });
  }
}

export const soundEngine = new SoundEngine();
