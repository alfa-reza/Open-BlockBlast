import type { GameEvent } from './core/types';
import type { UserSettings } from './storage';

type AudioContextConstructor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & { webkitAudioContext?: AudioContextConstructor };
  return window.AudioContext ?? w.webkitAudioContext ?? null;
}

// Musical pentatonic frequencies (C5 major pentatonic ascending)
const PENTATONIC_HZ = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
  1567.98, // G6
  1760.0, // A6
] as const;

const AMBIENT_CHORDS: ReadonlyArray<readonly number[]> = [
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
  [220.0, 261.63, 329.63, 392.0],  // Am7
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 392.0],  // G6
];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private soundEnabled = true;
  private sfxVolume = 0.8;
  private musicEnabled = false;
  private musicVolume = 0.45;

  private activeVoices = 0;
  private readonly maxVoices = 14;

  private musicTimerId: number | null = null;
  private musicStep = 0;
  private nextMusicNoteTime = 0;
  private isDocumentHidden = false;
  private warmed = false;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  public destroy(): void {
    this.stopMusicLoop();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
    }
  }

  private handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.isDocumentHidden = document.hidden;
    if (document.hidden) {
      this.stopMusicLoop();
      if (this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    } else if (this.ctx && (this.soundEnabled || this.musicEnabled)) {
      void this.ctx.resume().then(() => {
        if (this.musicEnabled && !this.isDocumentHidden) {
          this.startMusicLoop();
        }
      }).catch(() => {});
    }
  };

  public applySettings(settings: UserSettings): void {
    this.soundEnabled = settings.soundEnabled;
    this.sfxVolume = settings.sfxVolume;
    this.musicEnabled = settings.musicEnabled;
    this.musicVolume = settings.musicVolume;

    if (this.ctx && this.sfxGain && this.musicGain) {
      const now = this.ctx.currentTime;
      const targetSfx = this.soundEnabled ? this.sfxVolume * 0.7 : 0;
      const targetMusic = this.musicEnabled ? this.musicVolume * 0.22 : 0;
      this.sfxGain.gain.setTargetAtTime(targetSfx, now, 0.02);
      this.musicGain.gain.setTargetAtTime(targetMusic, now, 0.05);
    }

    if (this.musicEnabled && !this.isDocumentHidden) {
      this.ensureContext();
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
  }

  public unlockOnUserGesture(): void {
    if (!this.soundEnabled && !this.musicEnabled) return;
    const ctx = this.ensureContext();
    if (ctx) this.prewarm(ctx);
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (this.musicEnabled && !this.isDocumentHidden) {
          this.startMusicLoop();
        }
      }).catch(() => {});
    }
  }

  /** Pushes one silent buffer through the graph so the first real sound starts without lag. */
  private prewarm(ctx: AudioContext): void {
    if (this.warmed || !this.sfxGain) return;
    this.warmed = true;
    try {
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      src.connect(this.sfxGain);
      src.start();
    } catch {
      // Audio is optional: gameplay continues silently.
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;

    try {
      let ctx: AudioContext;
      try {
        ctx = new Ctor({ latencyHint: 'interactive' });
      } catch {
        ctx = new Ctor();
      }
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 12;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.15;
      compressor.connect(ctx.destination);

      const sfxGain = ctx.createGain();
      sfxGain.gain.value = this.soundEnabled ? this.sfxVolume * 0.7 : 0;
      sfxGain.connect(compressor);

      const musicGain = ctx.createGain();
      musicGain.gain.value = this.musicEnabled ? this.musicVolume * 0.22 : 0;
      musicGain.connect(compressor);

      // Short white-noise buffer for crisp percussive transients & shatter shimmer
      const sampleRate = ctx.sampleRate;
      const length = Math.floor(sampleRate * 0.25);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.06));
      }

      this.ctx = ctx;
      this.sfxGain = sfxGain;
      this.musicGain = musicGain;
      this.noiseBuffer = buffer;
      return ctx;
    } catch {
      return null;
    }
  }

  private canPlaySfx(): boolean {
    if (!this.soundEnabled || this.sfxVolume <= 0.001 || this.isDocumentHidden) {
      return false;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return this.activeVoices < this.maxVoices;
  }

  private playTone(params: {
    type: OscillatorType;
    startFreq: number;
    endFreq?: number;
    startTime: number;
    duration: number;
    gain: number;
    destination: AudioNode;
  }): void {
    if (!this.ctx || this.activeVoices >= this.maxVoices) return;
    const {
      type,
      startFreq,
      endFreq,
      startTime,
      duration,
      gain,
      destination,
    } = params;

    try {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, startTime);
      if (endFreq !== undefined && endFreq !== startFreq) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, endFreq),
          startTime + duration
        );
      }

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(gain, startTime + Math.min(0.012, duration * 0.25));
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(env);
      env.connect(destination);

      this.activeVoices++;
      osc.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        osc.disconnect();
        env.disconnect();
      };

      osc.start(startTime);
      osc.stop(startTime + duration + 0.01);
    } catch {
      // Ignore Web Audio scheduling errors
    }
  }

  private playFilteredNoise(params: {
    startTime: number;
    duration: number;
    filterFreq: number;
    q: number;
    gain: number;
  }): void {
    if (
      !this.ctx ||
      !this.sfxGain ||
      !this.noiseBuffer ||
      this.activeVoices >= this.maxVoices
    ) {
      return;
    }

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(params.filterFreq, params.startTime);
      filter.Q.setValueAtTime(params.q, params.startTime);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(params.gain, params.startTime);
      env.gain.exponentialRampToValueAtTime(
        0.0001,
        params.startTime + params.duration
      );

      src.connect(filter);
      filter.connect(env);
      env.connect(this.sfxGain);

      this.activeVoices++;
      src.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        src.disconnect();
        filter.disconnect();
        env.disconnect();
      };

      src.start(params.startTime);
      src.stop(params.startTime + params.duration + 0.01);
    } catch {
      // Ignore scheduling errors
    }
  }

  public playPickup(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.playTone({
      type: 'sine',
      startFreq: 330,
      endFreq: 510,
      startTime: now,
      duration: 0.05,
      gain: 0.24,
      destination: this.sfxGain,
    });
  }

  public playInvalidRelease(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.playTone({
      type: 'triangle',
      startFreq: 165,
      endFreq: 112,
      startTime: now,
      duration: 0.06,
      gain: 0.16,
      destination: this.sfxGain,
    });
  }

  /**
   * Plays one prioritized audio sequence for all events produced by a committed move,
   * preventing overlapping cacophony while making bigger clears & combos feel special.
   */
  public playMoveEvents(events: readonly GameEvent[]): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const clearEvent = events.find((e) => e.type === 'lines_cleared');
    const comboEvent = events.find((e) => e.type === 'combo_updated');
    const isAllClear = events.some((e) => e.type === 'all_clear');
    const isNewRecord = events.some((e) => e.type === 'new_record');
    const isGameOver = events.some((e) => e.type === 'game_over');

    // Crisp tactile block clack transient on placement
    this.playTone({
      type: 'triangle',
      startFreq: 210,
      endFreq: 118,
      startTime: now,
      duration: 0.065,
      gain: 0.34,
      destination: this.sfxGain,
    });
    this.playFilteredNoise({
      startTime: now,
      duration: 0.04,
      filterFreq: 1450,
      q: 2.2,
      gain: 0.22,
    });

    if (isAllClear) {
      // Distinct celebratory 5-note major-9th chord fanfare
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
      notes.forEach((freq, idx) => {
        if (!this.sfxGain) return;
        this.playTone({
          type: 'triangle',
          startFreq: freq,
          startTime: now + 0.03 + idx * 0.055,
          duration: 0.42,
          gain: 0.26,
          destination: this.sfxGain,
        });
      });
      this.playFilteredNoise({
        startTime: now + 0.03,
        duration: 0.18,
        filterFreq: 3200,
        q: 1.4,
        gain: 0.18,
      });
    } else if (clearEvent && clearEvent.type === 'lines_cleared') {
      const comboLevel =
        comboEvent && comboEvent.type === 'combo_updated'
          ? comboEvent.combo
          : 1;
      const baseIdx = Math.min(
        PENTATONIC_HZ.length - 3,
        Math.max(0, comboLevel - 1)
      );
      const totalLines = clearEvent.totalLines;

      // Crisp crystalline shatter sparkle
      this.playFilteredNoise({
        startTime: now + 0.015,
        duration: totalLines > 1 ? 0.16 : 0.11,
        filterFreq: totalLines > 1 ? 2800 : 2200,
        q: 1.6,
        gain: totalLines > 1 ? 0.24 : 0.16,
      });

      const chordSteps =
        totalLines >= 3
          ? [0, 1, 2, 4]
          : totalLines === 2
          ? [0, 2, 3]
          : [0, 2];

      chordSteps.forEach((offset, idx) => {
        if (!this.sfxGain) return;
        const freq =
          PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, baseIdx + offset)];
        this.playTone({
          type: idx === chordSteps.length - 1 ? 'triangle' : 'sine',
          startFreq: freq,
          startTime: now + 0.02 + idx * 0.042,
          duration: totalLines > 1 ? 0.28 : 0.21,
          gain: 0.27,
          destination: this.sfxGain,
        });
      });
    }

    if (isNewRecord && !isGameOver) {
      const recordNotes = [783.99, 987.77, 1318.51];
      recordNotes.forEach((freq, idx) => {
        if (!this.sfxGain) return;
        this.playTone({
          type: 'sine',
          startFreq: freq,
          startTime: now + 0.18 + idx * 0.065,
          duration: 0.24,
          gain: 0.2,
          destination: this.sfxGain,
        });
      });
    }

    if (isGameOver) {
      const sadNotes = [329.63, 293.66, 220.0];
      sadNotes.forEach((freq, idx) => {
        if (!this.sfxGain) return;
        this.playTone({
          type: 'sine',
          startFreq: freq,
          endFreq: freq * 0.98,
          startTime: now + 0.16 + idx * 0.12,
          duration: 0.3,
          gain: 0.22,
          destination: this.sfxGain,
        });
      });
    }
  }

  private startMusicLoop(): void {
    if (this.musicTimerId !== null || typeof window === 'undefined') return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;

    this.nextMusicNoteTime = ctx.currentTime + 0.1;
    this.musicTimerId = window.setInterval(() => {
      if (
        !this.musicEnabled ||
        this.isDocumentHidden ||
        !this.ctx ||
        !this.musicGain ||
        this.ctx.state !== 'running'
      ) {
        return;
      }

      while (this.nextMusicNoteTime < this.ctx.currentTime + 0.35) {
        const chordIdx = Math.floor(this.musicStep / 4) % AMBIENT_CHORDS.length;
        const noteInChord = this.musicStep % 4;
        const chord = AMBIENT_CHORDS[chordIdx];
        const freq = chord[noteInChord];

        this.playTone({
          type: 'sine',
          startFreq: freq,
          startTime: this.nextMusicNoteTime,
          duration: 0.65,
          gain: noteInChord === 0 ? 0.35 : 0.22,
          destination: this.musicGain,
        });

        this.musicStep = (this.musicStep + 1) % 16;
        this.nextMusicNoteTime += 0.48;
      }
    }, 150);
  }

  private stopMusicLoop(): void {
    if (this.musicTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }
}
