/**
 * Lightweight runtime instrumentation used to VALIDATE the engineering targets
 * (frame interval, JS/render budget, input-to-render proxy, block generation, long tasks).
 * Nothing here is a claimed benchmark result: it reports what the current device does.
 */

class Ring {
  private readonly buf: Float32Array;
  private size = 0;
  private cursor = 0;

  constructor(capacity: number) {
    this.buf = new Float32Array(capacity);
  }

  public push(v: number): void {
    this.buf[this.cursor] = v;
    this.cursor = (this.cursor + 1) % this.buf.length;
    if (this.size < this.buf.length) this.size++;
  }

  public clear(): void {
    this.size = 0;
    this.cursor = 0;
  }

  public get count(): number {
    return this.size;
  }

  public percentile(p: number): number {
    if (this.size === 0) return 0;
    const sorted = Array.from(this.buf.subarray(0, this.size)).sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1);
    return sorted[Math.max(0, idx)];
  }

  public max(): number {
    let m = 0;
    for (let i = 0; i < this.size; i++) if (this.buf[i] > m) m = this.buf[i];
    return m;
  }
}

export interface PerfSnapshot {
  readonly framesRendered: number;
  readonly estimatedHz: number;
  readonly frameIntervalP50: number;
  readonly frameIntervalP95: number;
  readonly frameWorkP95: number;
  readonly frameWorkMax: number;
  readonly inputToRenderP95: number;
  readonly inputSamples: number;
  readonly generationP95: number;
  readonly generationMax: number;
  readonly generationSamples: number;
  readonly longTasks: number;
  readonly longTaskApiSupported: boolean;
  readonly longFrames: number;
}

export class PerfMonitor {
  public enabled = false;
  public framesRendered = 0;

  private readonly frameInterval = new Ring(360);
  private readonly frameWork = new Ring(360);
  private readonly inputLatency = new Ring(360);
  private readonly generation = new Ring(240);

  private pendingInputTs = 0;
  private longTasks = 0;
  private longFrames = 0;
  private longTaskApiSupported = false;
  private observer: PerformanceObserver | null = null;

  public setEnabled(on: boolean): void {
    if (this.enabled === on) return;
    this.enabled = on;
    this.reset();
    if (on) {
      try {
        if (typeof PerformanceObserver !== 'undefined') {
          const obs = new PerformanceObserver((list) => {
            this.longTasks += list.getEntries().length;
          });
          obs.observe({ type: 'longtask', buffered: false });
          this.observer = obs;
          this.longTaskApiSupported = true;
        }
      } catch {
        this.longTaskApiSupported = false;
      }
    } else if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
  }

  public reset(): void {
    this.frameInterval.clear();
    this.frameWork.clear();
    this.inputLatency.clear();
    this.generation.clear();
    this.pendingInputTs = 0;
    this.longTasks = 0;
    this.longFrames = 0;
  }

  /** Remembers the oldest input that has not been drawn yet. */
  public markInput(eventTimeStamp: number): void {
    if (this.enabled && this.pendingInputTs === 0 && eventTimeStamp > 0) {
      this.pendingInputTs = eventTimeStamp;
    }
  }

  public recordFrame(intervalMs: number, workMs: number, renderEndTs: number): void {
    this.framesRendered++;
    if (!this.enabled) return;
    if (intervalMs > 0 && intervalMs < 250) this.frameInterval.push(intervalMs);
    this.frameWork.push(workMs);
    if (workMs > 50) this.longFrames++;
    if (this.pendingInputTs > 0) {
      const latency = renderEndTs - this.pendingInputTs;
      if (latency >= 0 && latency < 1000) this.inputLatency.push(latency);
      this.pendingInputTs = 0;
    }
  }

  public recordGeneration(ms: number): void {
    if (this.enabled) this.generation.push(ms);
  }

  public snapshot(): PerfSnapshot {
    const p50 = this.frameInterval.percentile(0.5);
    return {
      framesRendered: this.framesRendered,
      estimatedHz: p50 > 0 ? Math.round(1000 / p50) : 0,
      frameIntervalP50: p50,
      frameIntervalP95: this.frameInterval.percentile(0.95),
      frameWorkP95: this.frameWork.percentile(0.95),
      frameWorkMax: this.frameWork.max(),
      inputToRenderP95: this.inputLatency.percentile(0.95),
      inputSamples: this.inputLatency.count,
      generationP95: this.generation.percentile(0.95),
      generationMax: this.generation.max(),
      generationSamples: this.generation.count,
      longTasks: this.longTasks,
      longTaskApiSupported: this.longTaskApiSupported,
      longFrames: this.longFrames,
    };
  }
}

/**
 * Adaptive effects quality: watches frame pacing while animations run and lowers
 * decorative load (particles, shake, backing-store DPR) on devices that cannot keep up.
 * Gameplay feedback (ghost, clear flash, score) is never removed.
 */
export class AdaptiveQuality {
  public level: 'high' | 'low' = 'high';
  private ema = 16.7;
  private slowStreak = 0;
  private fastStreak = 0;

  public sample(frameIntervalMs: number): boolean {
    if (frameIntervalMs <= 0 || frameIntervalMs > 250) return false;
    this.ema = this.ema * 0.9 + frameIntervalMs * 0.1;
    const before = this.level;
    if (this.ema > 24) {
      this.slowStreak++;
      this.fastStreak = 0;
      if (this.slowStreak >= 20) this.level = 'low';
    } else if (this.ema < 18) {
      this.fastStreak++;
      this.slowStreak = 0;
      if (this.fastStreak >= 300) this.level = 'high';
    } else {
      this.slowStreak = 0;
      this.fastStreak = 0;
    }
    return before !== this.level;
  }

  public get particleScale(): number {
    return this.level === 'high' ? 1 : 0.5;
  }

  public get maxDpr(): number {
    return this.level === 'high' ? 2 : 1.5;
  }
}
