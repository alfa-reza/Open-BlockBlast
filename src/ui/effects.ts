import {
  BOARD_SIZE,
  type BlockColorId,
  type CellCoord,
  type GameEvent,
  type TrayPiece,
} from '../core/types';
import { MOTION } from './motion';

export const MAX_ACTIVE_PARTICLES = 120;

/** A freshly placed cell: settles from where the piece was released into its grid cell. */
export interface PlacedCellPop {
  readonly row: number;
  readonly col: number;
  /** Offset (CSS px) of the released piece relative to the snapped cell at t = 0. */
  readonly fromDx: number;
  readonly fromDy: number;
  elapsedMs: number;
  readonly durationMs: number;
}

export interface OutgoingClearedCell {
  readonly row: number;
  readonly col: number;
  readonly color: BlockColorId;
  elapsedMs: number;
  readonly delayMs: number;
  readonly durationMs: number;
}

export interface LineSweepEffect {
  readonly axis: 'row' | 'col';
  readonly index: number;
  readonly color: BlockColorId;
  elapsedMs: number;
  readonly durationMs: number;
}

/** Pooled particle: objects are allocated once and recycled, never created during play. */
export interface ShardParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  color: BlockColorId;
  elapsedMs: number;
  durationMs: number;
}

export interface FloatingCallout {
  readonly text: string;
  readonly subText?: string;
  readonly normX: number;
  readonly normY: number;
  readonly tone: 'points' | 'combo' | 'all_clear' | 'record';
  elapsedMs: number;
  readonly durationMs: number;
}

export interface ReturnToTrayTween {
  readonly slotIndex: 0 | 1 | 2;
  readonly piece: TrayPiece;
  readonly fromLeft: number;
  readonly fromTop: number;
  readonly fromCellSize: number;
  elapsedMs: number;
  readonly durationMs: number;
}

export interface BoardGeometrySnapshot {
  readonly boardLeft: number;
  readonly boardTop: number;
  readonly cellSize: number;
}

const CONFETTI_COLORS: readonly BlockColorId[] = [
  'yellow',
  'cyan',
  'red',
  'green',
  'purple',
  'orange',
  'blue',
];

/** Advances a list of timed items and removes finished ones in place (no reallocation). */
function advance<T extends { elapsedMs: number }>(
  items: T[],
  dtMs: number,
  endOf: (item: T) => number
): void {
  let write = 0;
  for (let read = 0; read < items.length; read++) {
    const item = items[read];
    item.elapsedMs += dtMs;
    if (item.elapsedMs < endOf(item)) {
      items[write++] = item;
    }
  }
  items.length = write;
}

export class EffectsManager {
  public placedPops: PlacedCellPop[] = [];
  public clearingCells: OutgoingClearedCell[] = [];
  public lineSweeps: LineSweepEffect[] = [];
  public callouts: FloatingCallout[] = [];
  public returnTween: ReturnToTrayTween | null = null;

  /** Fixed-size pool. Iterate all entries and skip `active === false`. */
  public readonly particles: ShardParticle[] = [];
  public activeParticleCount = 0;
  private particleCursor = 0;

  /** 1 = full decorative load, 0.5 = adaptive low quality. */
  public particleScale = 1;
  public shakeAllowed = true;

  public trayRefillElapsedMs: number = MOTION.trayRefill;
  public allClearElapsedMs: number = MOTION.allClear;
  public shakeElapsedMs: number = MOTION.shake;
  public shakeIntensityPx = 0;

  constructor() {
    for (let i = 0; i < MAX_ACTIVE_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 0,
        rotation: 0,
        vRot: 0,
        color: 'blue',
        elapsedMs: 0,
        durationMs: 0,
      });
    }
  }

  public reset(): void {
    this.placedPops.length = 0;
    this.clearingCells.length = 0;
    this.lineSweeps.length = 0;
    this.callouts.length = 0;
    this.returnTween = null;
    for (const p of this.particles) p.active = false;
    this.activeParticleCount = 0;
    this.trayRefillElapsedMs = 0;
    this.allClearElapsedMs = MOTION.allClear;
    this.shakeElapsedMs = MOTION.shake;
    this.shakeIntensityPx = 0;
  }

  public hasActiveEffects(): boolean {
    return (
      this.placedPops.length > 0 ||
      this.clearingCells.length > 0 ||
      this.lineSweeps.length > 0 ||
      this.callouts.length > 0 ||
      this.activeParticleCount > 0 ||
      this.returnTween !== null ||
      this.trayRefillElapsedMs < MOTION.trayRefill ||
      this.allClearElapsedMs < MOTION.allClear ||
      this.shakeElapsedMs < MOTION.shake
    );
  }

  public startReturnTween(
    params: Omit<ReturnToTrayTween, 'elapsedMs' | 'durationMs'>,
    reducedMotion: boolean
  ): void {
    this.returnTween = reducedMotion
      ? null
      : { ...params, elapsedMs: 0, durationMs: MOTION.invalidReturn };
  }

  /**
   * Converts committed game events into transient visuals. The logical board is already
   * updated by the time this runs: effects only decorate, they never gate input.
   *
   * `settleFrom` is where the dragged piece was when released (offset from its snapped
   * position), so the piece visibly travels the last few pixels instead of teleporting.
   */
  public ingestMoveEvents(
    events: readonly GameEvent[],
    geometry: BoardGeometrySnapshot,
    reducedMotion: boolean,
    settleFrom?: { readonly dx: number; readonly dy: number }
  ): void {
    let centroid = { col: 4, row: 4 };
    const hasClear = events.some((e) => e.type === 'lines_cleared');

    for (const event of events) {
      if (event.type === 'piece_placed') {
        centroid = this.computeCentroid(event.placedCoords);

        // A new piece may land on a cell whose old clear animation is still running:
        // drop that stale snapshot so it can never draw over (or "erase") the new block.
        const placedKeys = new Set(event.placedCoords.map((c) => c.row * BOARD_SIZE + c.col));
        this.clearingCells = this.clearingCells.filter(
          (item) => !placedKeys.has(item.row * BOARD_SIZE + item.col)
        );
        this.placedPops = this.placedPops.filter(
          (item) => !placedKeys.has(item.row * BOARD_SIZE + item.col)
        );

        const dx = reducedMotion || !settleFrom ? 0 : settleFrom.dx;
        const dy = reducedMotion || !settleFrom ? 0 : settleFrom.dy;
        for (const coord of event.placedCoords) {
          this.placedPops.push({
            row: coord.row,
            col: coord.col,
            fromDx: dx,
            fromDy: dy,
            elapsedMs: 0,
            durationMs: MOTION.placementSnap,
          });
        }

        if (hasClear || event.pointsAdded >= 6) {
          this.callouts.push({
            text: `+${event.pointsAdded}`,
            normX: centroid.col,
            normY: Math.max(0.9, centroid.row - 0.15),
            tone: 'points',
            elapsedMs: 0,
            durationMs: MOTION.pointsCallout,
          });
        }
      } else if (event.type === 'lines_cleared') {
        const isMulti = event.totalLines >= 2;
        const total = isMulti ? MOTION.multiClear : MOTION.singleClear;

        for (const r of event.rows) {
          this.lineSweeps.push({ axis: 'row', index: r, color: event.accentColor, elapsedMs: 0, durationMs: total });
        }
        for (const c of event.cols) {
          this.lineSweeps.push({ axis: 'col', index: c, color: event.accentColor, elapsedMs: 0, durationMs: total });
        }

        const shardsPerCell = isMulti ? 3 : 2;
        for (const cell of event.clearedCells) {
          // Ripple outward from where the piece landed; every cell still ends at `total`.
          const dist = Math.hypot(cell.col + 0.5 - centroid.col, cell.row + 0.5 - centroid.row);
          const delay = reducedMotion ? 0 : Math.min(MOTION.clearStaggerMax, dist * 10);
          this.clearingCells.push({
            row: cell.row,
            col: cell.col,
            color: cell.color,
            elapsedMs: 0,
            delayMs: delay,
            durationMs: total - delay,
          });

          if (!reducedMotion) {
            this.spawnCellParticles(cell, shardsPerCell, geometry, isMulti ? 1.25 : 1, total);
          }
        }

        if (!reducedMotion && isMulti && this.shakeAllowed) {
          this.shakeIntensityPx = Math.min(4, 1.6 + event.totalLines * 0.7);
          this.shakeElapsedMs = 0;
        }
      } else if (event.type === 'combo_updated' && event.combo >= 2) {
        this.callouts.push({
          text: `COMBO ×${event.combo}`,
          subText: event.combo >= 5 ? 'UNSTOPPABLE!' : undefined,
          normX: 4,
          normY: Math.min(6.4, Math.max(1.8, centroid.row - 0.8)),
          tone: 'combo',
          elapsedMs: 0,
          durationMs: MOTION.combo,
        });
      } else if (event.type === 'all_clear') {
        this.allClearElapsedMs = 0;
        this.callouts.push({
          text: 'ALL CLEAR!',
          subText: `+${event.bonusPoints} BONUS`,
          normX: 4,
          normY: 3.8,
          tone: 'all_clear',
          elapsedMs: 0,
          durationMs: MOTION.allClear,
        });
        if (!reducedMotion) this.spawnConfettiBurst(geometry);
      } else if (event.type === 'new_record') {
        this.callouts.push({
          text: 'NEW BEST!',
          normX: 4,
          normY: 1.2,
          tone: 'record',
          elapsedMs: 0,
          durationMs: MOTION.record,
        });
      } else if (event.type === 'tray_refilled') {
        this.trayRefillElapsedMs = 0;
      }
    }
  }

  private computeCentroid(coords: readonly CellCoord[]): { col: number; row: number } {
    if (coords.length === 0) return { col: 4, row: 4 };
    let sumR = 0;
    let sumC = 0;
    for (const c of coords) {
      sumR += c.row + 0.5;
      sumC += c.col + 0.5;
    }
    return { row: sumR / coords.length, col: sumC / coords.length };
  }

  /** Takes a free pooled particle, or recycles the oldest slot when the pool is full. */
  private acquireParticle(): ShardParticle {
    for (let i = 0; i < MAX_ACTIVE_PARTICLES; i++) {
      const idx = (this.particleCursor + i) % MAX_ACTIVE_PARTICLES;
      if (!this.particles[idx].active) {
        this.particleCursor = (idx + 1) % MAX_ACTIVE_PARTICLES;
        this.activeParticleCount++;
        this.particles[idx].active = true;
        return this.particles[idx];
      }
    }
    const recycled = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_ACTIVE_PARTICLES;
    return recycled;
  }

  private spawnCellParticles(
    cell: { readonly row: number; readonly col: number; readonly color: BlockColorId },
    count: number,
    geometry: BoardGeometrySnapshot,
    speedScale: number,
    lifetimeMs: number
  ): void {
    const scaled = Math.max(1, Math.round(count * this.particleScale));
    const cx = geometry.boardLeft + (cell.col + 0.5) * geometry.cellSize;
    const cy = geometry.boardTop + (cell.row + 0.5) * geometry.cellSize;

    for (let i = 0; i < scaled; i++) {
      const p = this.acquireParticle();
      const angle = Math.random() * Math.PI * 2;
      const speed = (65 + Math.random() * 115) * speedScale;
      p.x = cx + (Math.random() - 0.5) * geometry.cellSize * 0.4;
      p.y = cy + (Math.random() - 0.5) * geometry.cellSize * 0.4;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 35;
      p.size = Math.max(4, geometry.cellSize * (0.16 + Math.random() * 0.12));
      p.rotation = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * 9;
      p.color = cell.color;
      p.elapsedMs = 0;
      p.durationMs = lifetimeMs * (0.85 + Math.random() * 0.3);
    }
  }

  private spawnConfettiBurst(geometry: BoardGeometrySnapshot): void {
    const span = geometry.cellSize * BOARD_SIZE;
    const centerX = geometry.boardLeft + span * 0.5;
    const centerY = geometry.boardTop + span * 0.5;
    const burst = Math.round(28 * this.particleScale);

    for (let i = 0; i < burst; i++) {
      const p = this.acquireParticle();
      const angle = (i / burst) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const speed = 110 + Math.random() * 160;
      p.x = centerX;
      p.y = centerY;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 60;
      p.size = Math.max(5, geometry.cellSize * 0.22);
      p.rotation = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * 11;
      p.color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      p.elapsedMs = 0;
      p.durationMs = MOTION.allClear * (0.6 + Math.random() * 0.3);
    }
  }

  /** Delta-time update: identical animation speed at 60, 90 and 120 Hz. */
  public update(dtMs: number): void {
    const dt = Math.min(50, Math.max(0, dtMs));
    const dtSec = dt / 1000;

    if (this.trayRefillElapsedMs < MOTION.trayRefill) this.trayRefillElapsedMs += dt;
    if (this.allClearElapsedMs < MOTION.allClear) this.allClearElapsedMs += dt;
    if (this.shakeElapsedMs < MOTION.shake) this.shakeElapsedMs += dt;

    if (this.returnTween) {
      this.returnTween.elapsedMs += dt;
      if (this.returnTween.elapsedMs >= this.returnTween.durationMs) this.returnTween = null;
    }

    advance(this.placedPops, dt, (p) => p.durationMs);
    advance(this.clearingCells, dt, (c) => c.delayMs + c.durationMs);
    advance(this.lineSweeps, dt, (s) => s.durationMs);
    advance(this.callouts, dt, (c) => c.durationMs);

    if (this.activeParticleCount > 0) {
      for (let i = 0; i < MAX_ACTIVE_PARTICLES; i++) {
        const p = this.particles[i];
        if (!p.active) continue;
        p.elapsedMs += dt;
        if (p.elapsedMs >= p.durationMs) {
          p.active = false;
          this.activeParticleCount--;
          continue;
        }
        p.x += p.vx * dtSec;
        p.y += p.vy * dtSec;
        p.vy += 380 * dtSec;
        p.rotation += p.vRot * dtSec;
      }
    }
  }

  public getShakeOffset(reducedMotion: boolean): { dx: number; dy: number } {
    if (reducedMotion || this.shakeElapsedMs >= MOTION.shake) return { dx: 0, dy: 0 };
    const damp = 1 - this.shakeElapsedMs / MOTION.shake;
    const mag = this.shakeIntensityPx * damp;
    const phase = this.shakeElapsedMs * 0.085;
    return { dx: Math.sin(phase * 1.7) * mag, dy: Math.cos(phase * 2.3) * mag };
  }
}
