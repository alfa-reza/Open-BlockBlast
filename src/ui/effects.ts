import {
  BOARD_SIZE,
  type BlockColorId,
  type CellCoord,
  type GameEvent,
  type TrayPiece,
} from '../core/types';
import { MOTION } from './motion';

export const MAX_ACTIVE_PARTICLES = 120;
/** Points callouts beyond this are culled oldest-first. */
export const MAX_POINTS_CALLOUTS = 3;

/** A freshly placed cell: settles from where the piece was released into its grid cell. */
export interface PlacedCellPop {
  readonly row: number;
  readonly col: number;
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

/** 1 = single line, 2 = double / cross, 3 = triple or more. */
export type ClearTier = 1 | 2 | 3;

export interface LineSweepEffect {
  readonly axis: 'row' | 'col';
  readonly index: number;
  readonly color: BlockColorId;
  /** Position along the line (0..8, board units) the light sweeps out from. */
  readonly origin: number;
  readonly tier: ClearTier;
  readonly rainbow: boolean;
  elapsedMs: number;
  readonly durationMs: number;
}

/** Intersection / impact flare drawn with a cached glow sprite. */
export interface FlareEffect {
  readonly normX: number;
  readonly normY: number;
  readonly color: BlockColorId | 'rainbow' | 'gold';
  readonly size: number; // in cells
  elapsedMs: number;
  readonly durationMs: number;
}

export type ParticleKind = 'shard' | 'spark';

/** Pooled particle: allocated once, recycled forever. `elapsedMs < 0` means "waiting". */
export interface ShardParticle {
  active: boolean;
  kind: ParticleKind;
  /** 2 = core fragment of a cleared cell, 1 = decorative (glint, confetti). */
  priority: 1 | 2;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  /** Fake 3D tumble frequency; 0 = flat spin. */
  tumble: number;
  color: BlockColorId;
  elapsedMs: number;
  durationMs: number;
}

export type CalloutTone = 'points' | 'clear' | 'combo' | 'praise' | 'all_clear' | 'record';

export interface FloatingCallout {
  readonly kind: 'points' | 'headline';
  readonly text: string;
  readonly subText?: string;
  readonly normX: number;
  readonly normY: number;
  readonly tone: CalloutTone;
  /** Combo value for counter typography (scale pop + "+1" trail). 0 when not a counter. */
  readonly counter: number;
  /** Combo level driving the text gradient for 10+. */
  readonly comboLevel: number;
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

export interface HeadlineInput {
  readonly allClear: boolean;
  readonly bonusPoints: number;
  readonly newRecord: boolean;
  readonly combo: number;
  readonly rows: number;
  readonly cols: number;
  readonly points: number;
}

export interface HeadlineSpec {
  readonly text: string;
  readonly subText: string;
  readonly tone: CalloutTone;
  readonly counter: number;
  /** True when the sub line already shows the move points (so no separate "+N" float). */
  readonly showsPoints: boolean;
}

const CONFETTI_COLORS: readonly BlockColorId[] = ['yellow', 'cyan', 'red', 'green', 'purple', 'orange', 'blue'];

/** Deterministic praise by combo value: varied without any random source. */
export function praiseForCombo(combo: number): string {
  if (combo >= 20) return 'GODLIKE!';
  if (combo >= 15) return 'LEGENDARY!';
  if (combo >= 10) return 'UNSTOPPABLE!';
  switch (combo) {
    case 5:
      return 'UNBELIEVABLE!';
    case 6:
      return 'AMAZING!';
    case 7:
      return 'FANTASTIC!';
    case 8:
      return 'INCREDIBLE!';
    default:
      return 'SPECTACULAR!';
  }
}

export function multiLineLabel(rows: number, cols: number): string {
  const total = rows + cols;
  if (total >= 5) return 'MEGA!';
  if (total === 4) return 'QUAD!';
  if (total === 3) return 'TRIPLE!';
  return rows > 0 && cols > 0 ? 'CROSS!' : 'DOUBLE!';
}

/**
 * One primary headline + one secondary numeric line per move, by priority:
 * All Clear > new record > combo 5+ > multi-line > combo 2-4 > none.
 * Numbers come straight from the committed events; the All Clear bonus is shown once,
 * explicitly labelled, inside the total that was actually added.
 */
export function composeHeadline(input: HeadlineInput): HeadlineSpec | null {
  const lines = input.rows + input.cols;
  const comboLine = input.combo >= 2 ? `COMBO ${input.combo}  +1` : '';

  if (input.allClear) {
    return {
      text: 'ALL CLEAR!',
      subText: `+${input.points}  ·  ${input.bonusPoints} BONUS`,
      tone: 'all_clear',
      counter: 0,
      showsPoints: true,
    };
  }
  if (input.newRecord) {
    return {
      text: 'NEW BEST!',
      subText: comboLine || `+${input.points}`,
      tone: 'record',
      counter: 0,
      showsPoints: !comboLine,
    };
  }
  if (input.combo >= 5 && lines > 0) {
    return { text: praiseForCombo(input.combo), subText: comboLine, tone: 'praise', counter: input.combo, showsPoints: false };
  }
  if (lines >= 2) {
    return {
      text: multiLineLabel(input.rows, input.cols),
      subText: comboLine || `+${input.points}`,
      tone: 'clear',
      counter: 0,
      showsPoints: !comboLine,
    };
  }
  if (input.combo >= 2 && lines > 0) {
    return { text: `COMBO ×${input.combo}`, subText: '', tone: 'combo', counter: input.combo, showsPoints: false };
  }
  return null;
}

/** Advances a list of timed items and removes finished ones in place (no reallocation). */
function advance<T extends { elapsedMs: number }>(items: T[], dtMs: number, endOf: (item: T) => number): void {
  let write = 0;
  for (let read = 0; read < items.length; read++) {
    const item = items[read];
    item.elapsedMs += dtMs;
    if (item.elapsedMs < endOf(item)) items[write++] = item;
  }
  items.length = write;
}

export class EffectsManager {
  public placedPops: PlacedCellPop[] = [];
  public clearingCells: OutgoingClearedCell[] = [];
  public lineSweeps: LineSweepEffect[] = [];
  public flares: FlareEffect[] = [];
  public callouts: FloatingCallout[] = [];
  public returnTween: ReturnToTrayTween | null = null;

  /** Fixed-size pool. Iterate all entries and skip `active === false`. */
  public readonly particles: ShardParticle[] = [];
  public activeParticleCount = 0;
  private particleCursor = 0;

  /** 1 = full decorative load, 0.5 = adaptive low quality. */
  public particleScale = 1;
  public shakeAllowed = true;
  /** Adaptive quality: drop glints and the shock ring when the device struggles. */
  public lowQuality = false;

  public trayRefillElapsedMs: number = MOTION.trayRefill;
  public allClearElapsedMs: number = MOTION.allClear;
  public shockRingElapsedMs: number = MOTION.shockRing;
  /** Rainbow rim for combo 10+ (shorter than the All Clear rim, never stacks). */
  public comboRimElapsedMs: number = MOTION.comboTail;
  public shakeElapsedMs: number = MOTION.shake;
  public shakeIntensityPx = 0;
  /** Accent colour of the most recent clear, used by rims and sparkles. */
  public lastAccent: BlockColorId = 'blue';

  constructor() {
    for (let i = 0; i < MAX_ACTIVE_PARTICLES; i++) {
      this.particles.push({
        active: false,
        kind: 'shard',
        priority: 1,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 0,
        rotation: 0,
        vRot: 0,
        tumble: 0,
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
    this.flares.length = 0;
    this.callouts.length = 0;
    this.returnTween = null;
    for (const p of this.particles) p.active = false;
    this.activeParticleCount = 0;
    this.trayRefillElapsedMs = 0;
    this.allClearElapsedMs = MOTION.allClear;
    this.shockRingElapsedMs = MOTION.shockRing;
    this.comboRimElapsedMs = MOTION.comboTail;
    this.shakeElapsedMs = MOTION.shake;
    this.shakeIntensityPx = 0;
  }

  public hasActiveEffects(): boolean {
    return (
      this.placedPops.length > 0 ||
      this.clearingCells.length > 0 ||
      this.lineSweeps.length > 0 ||
      this.flares.length > 0 ||
      this.callouts.length > 0 ||
      this.activeParticleCount > 0 ||
      this.returnTween !== null ||
      this.trayRefillElapsedMs < MOTION.trayRefill ||
      this.allClearElapsedMs < MOTION.allClear ||
      this.shockRingElapsedMs < MOTION.shockRing ||
      this.comboRimElapsedMs < MOTION.comboTail ||
      this.shakeElapsedMs < MOTION.shake
    );
  }

  public get headline(): FloatingCallout | null {
    for (const c of this.callouts) if (c.kind === 'headline') return c;
    return null;
  }

  public startReturnTween(params: Omit<ReturnToTrayTween, 'elapsedMs' | 'durationMs'>, reducedMotion: boolean): void {
    this.returnTween = reducedMotion ? null : { ...params, elapsedMs: 0, durationMs: MOTION.invalidReturn };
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
    let points = 0;
    let combo = 0;
    let rows = 0;
    let cols = 0;
    let bonus = 0;
    const allClear = events.some((e) => e.type === 'all_clear');
    const newRecord = events.some((e) => e.type === 'new_record');
    for (const e of events) {
      if (e.type === 'combo_updated') combo = e.combo;
      if (e.type === 'all_clear') bonus = e.bonusPoints;
      if (e.type === 'lines_cleared') {
        rows = e.rows.length;
        cols = e.cols.length;
      }
    }
    const totalLines = rows + cols;
    const tier: ClearTier = totalLines >= 3 ? 3 : totalLines === 2 ? 2 : 1;
    const rainbow = combo >= 5 && totalLines > 0;

    for (const event of events) {
      if (event.type === 'piece_placed') {
        centroid = this.computeCentroid(event.placedCoords);
        points = event.pointsAdded;

        // A new piece may land on a cell whose old clear animation is still running:
        // drop that stale snapshot so it can never draw over (or "erase") the new block.
        const placedKeys = new Set(event.placedCoords.map((c) => c.row * BOARD_SIZE + c.col));
        this.clearingCells = this.clearingCells.filter((item) => !placedKeys.has(item.row * BOARD_SIZE + item.col));
        this.placedPops = this.placedPops.filter((item) => !placedKeys.has(item.row * BOARD_SIZE + item.col));

        const dx = reducedMotion || !settleFrom ? 0 : settleFrom.dx;
        const dy = reducedMotion || !settleFrom ? 0 : settleFrom.dy;
        for (const coord of event.placedCoords) {
          this.placedPops.push({ row: coord.row, col: coord.col, fromDx: dx, fromDy: dy, elapsedMs: 0, durationMs: MOTION.placementSnap });
        }
      } else if (event.type === 'lines_cleared') {
        this.lastAccent = event.accentColor;
        const total = tier === 1 ? MOTION.singleClear : MOTION.multiClear;

        for (const r of event.rows) {
          this.lineSweeps.push({ axis: 'row', index: r, color: event.accentColor, origin: centroid.col, tier, rainbow, elapsedMs: 0, durationMs: total });
        }
        for (const c of event.cols) {
          this.lineSweeps.push({ axis: 'col', index: c, color: event.accentColor, origin: centroid.row, tier, rainbow, elapsedMs: 0, durationMs: total });
        }

        // One flare per row/column intersection (a cross has exactly one).
        for (const r of event.rows) {
          for (const c of event.cols) {
            this.flares.push({ normX: c + 0.5, normY: r + 0.5, color: rainbow ? 'rainbow' : event.accentColor, size: tier === 3 ? 3.2 : 2.6, elapsedMs: 0, durationMs: MOTION.multiClear });
          }
        }

        const shardsPerCell = tier === 1 ? 2 : 3;
        for (const cell of event.clearedCells) {
          // Ripple outward from where the piece landed; every cell still ends at `total`.
          const dist = Math.hypot(cell.col + 0.5 - centroid.col, cell.row + 0.5 - centroid.row);
          const delay = reducedMotion ? 0 : Math.min(MOTION.clearStaggerMax, dist * 10);
          this.clearingCells.push({ row: cell.row, col: cell.col, color: cell.color, elapsedMs: 0, delayMs: delay, durationMs: total - delay });

          if (!reducedMotion) {
            // Fragments leave when the sweep reaches the cell, not all at once.
            const emitDelay = delay + MOTION.clearCharge;
            this.spawnShards(cell, shardsPerCell, geometry, tier === 1 ? 1 : 1.25, emitDelay, MOTION.shardTail - emitDelay, 2, 0.16, 0.3);
          }
        }

        if (!reducedMotion && (tier === 3 || rainbow)) {
          // A few rare, larger tumbling shards with a longer tail.
          const big = tier === 3 && rainbow ? 4 : tier === 3 ? 3 : 2;
          for (let i = 0; i < big; i++) {
            const cell = event.clearedCells[Math.floor((i + 0.5) * (event.clearedCells.length / big))];
            this.spawnShards(cell, 1, geometry, 1.1, MOTION.clearCharge, MOTION.multiTail, 1, 0.38, 0.55, true);
          }
        }

        if (!reducedMotion && rainbow && !this.lowQuality) {
          this.spawnGlints(centroid, geometry, Math.round(10 * this.particleScale));
        }

        if (!reducedMotion && tier >= 2 && this.shakeAllowed) {
          this.shakeIntensityPx = Math.min(4, 1.6 + totalLines * 0.7);
          this.shakeElapsedMs = 0;
        }
        if (combo >= 10) this.comboRimElapsedMs = 0;
      } else if (event.type === 'all_clear') {
        this.allClearElapsedMs = 0;
        if (!reducedMotion) {
          if (!this.lowQuality) this.shockRingElapsedMs = 0;
          this.spawnConfettiShards(geometry);
        }
      } else if (event.type === 'new_record' && !reducedMotion && !this.lowQuality) {
        // Small star fanfare near the top of the board, under the score.
        this.spawnGlints({ col: 4, row: 0.6 }, geometry, 6, 'yellow');
      } else if (event.type === 'tray_refilled') {
        this.trayRefillElapsedMs = 0;
      }
    }

    // ---- Typography: one headline slot (latest replaces older) + bounded points floats --
    const headline = composeHeadline({ allClear, bonusPoints: bonus, newRecord, combo, rows, cols, points });
    if (headline) {
      this.callouts = this.callouts.filter((c) => c.kind !== 'headline');
      const duration =
        headline.tone === 'all_clear' ? MOTION.allClear : headline.tone === 'record' ? MOTION.record : MOTION.combo;
      this.callouts.push({
        kind: 'headline',
        text: headline.text,
        subText: headline.subText || undefined,
        normX: 4,
        normY: headline.tone === 'all_clear' ? 3.6 : Math.min(5.6, Math.max(2.2, centroid.row - 0.6)),
        tone: headline.tone,
        counter: headline.counter,
        comboLevel: combo,
        elapsedMs: 0,
        durationMs: duration,
      });
    }
    const showPointsFloat = points > 0 && (totalLines > 0 || points >= 6) && !(headline && headline.showsPoints);
    if (showPointsFloat) {
      const pointsFloats = this.callouts.filter((c) => c.kind === 'points');
      while (pointsFloats.length >= MAX_POINTS_CALLOUTS) {
        const oldest = pointsFloats.shift();
        if (oldest) this.callouts.splice(this.callouts.indexOf(oldest), 1);
      }
      this.callouts.push({
        kind: 'points',
        text: `+${points}`,
        normX: centroid.col,
        // Below the placement when a headline occupies the space above it.
        normY: headline ? Math.min(7.4, centroid.row + 1.1) : Math.max(0.9, centroid.row - 0.15),
        tone: 'points',
        counter: 0,
        comboLevel: combo,
        elapsedMs: 0,
        durationMs: MOTION.pointsCallout,
      });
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

  /**
   * Takes a free pooled particle. Under pressure it recycles the decorative particle
   * closest to its end first, so core shards of the latest clear are kept.
   */
  private acquireParticle(priority: 1 | 2): ShardParticle {
    for (let i = 0; i < MAX_ACTIVE_PARTICLES; i++) {
      const idx = (this.particleCursor + i) % MAX_ACTIVE_PARTICLES;
      if (!this.particles[idx].active) {
        this.particleCursor = (idx + 1) % MAX_ACTIVE_PARTICLES;
        this.activeParticleCount++;
        this.particles[idx].active = true;
        return this.particles[idx];
      }
    }
    let victim = this.particles[0];
    let victimScore = -Infinity;
    for (const p of this.particles) {
      const score = (p.priority < priority ? 10 : p.priority === priority ? 5 : 0) + p.elapsedMs / Math.max(1, p.durationMs);
      if (score > victimScore) {
        victimScore = score;
        victim = p;
      }
    }
    return victim;
  }

  private spawnShards(
    cell: { readonly row: number; readonly col: number; readonly color: BlockColorId },
    count: number,
    geometry: BoardGeometrySnapshot,
    speedScale: number,
    delayMs: number,
    lifetimeMs: number,
    priority: 1 | 2,
    minSize: number,
    maxSize: number,
    tumbling = false
  ): void {
    const scaled = Math.max(1, Math.round(count * this.particleScale));
    const cx = geometry.boardLeft + (cell.col + 0.5) * geometry.cellSize;
    const cy = geometry.boardTop + (cell.row + 0.5) * geometry.cellSize;

    for (let i = 0; i < scaled; i++) {
      const p = this.acquireParticle(priority);
      const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.4;
      const speed = (70 + Math.random() * 120) * speedScale;
      p.kind = 'shard';
      p.priority = priority;
      p.x = cx + (Math.random() - 0.5) * geometry.cellSize * 0.5;
      p.y = cy + (Math.random() - 0.5) * geometry.cellSize * 0.5;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 40;
      p.size = Math.max(4, geometry.cellSize * (minSize + Math.random() * (maxSize - minSize)));
      p.rotation = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * (tumbling ? 6 : 10);
      p.tumble = tumbling ? 4 + Math.random() * 4 : 0;
      p.color = cell.color;
      p.elapsedMs = -delayMs;
      p.durationMs = Math.max(120, lifetimeMs * (0.85 + Math.random() * 0.3));
    }
  }

  private spawnGlints(origin: { col: number; row: number }, geometry: BoardGeometrySnapshot, count: number, color?: BlockColorId): void {
    const cx = geometry.boardLeft + origin.col * geometry.cellSize;
    const cy = geometry.boardTop + origin.row * geometry.cellSize;
    for (let i = 0; i < count; i++) {
      const p = this.acquireParticle(1);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 60 + Math.random() * 110;
      p.kind = 'spark';
      p.priority = 1;
      p.x = cx;
      p.y = cy;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 30;
      p.size = Math.max(6, geometry.cellSize * (0.22 + Math.random() * 0.18));
      p.rotation = 0;
      p.vRot = 0;
      p.tumble = 0;
      p.color = color ?? CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      p.elapsedMs = -Math.random() * 80;
      p.durationMs = MOTION.comboTail * (0.6 + Math.random() * 0.4);
    }
  }

  private spawnConfettiShards(geometry: BoardGeometrySnapshot): void {
    const span = geometry.cellSize * BOARD_SIZE;
    const centerX = geometry.boardLeft + span * 0.5;
    const centerY = geometry.boardTop + span * 0.5;
    const burst = Math.round(28 * this.particleScale);
    for (let i = 0; i < burst; i++) {
      const p = this.acquireParticle(1);
      const angle = (i / burst) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const speed = 120 + Math.random() * 170;
      p.kind = 'shard';
      p.priority = 1;
      p.x = centerX;
      p.y = centerY;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 70;
      p.size = Math.max(5, geometry.cellSize * (0.2 + Math.random() * 0.2));
      p.rotation = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * 11;
      p.tumble = 3 + Math.random() * 3;
      p.color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      p.elapsedMs = -(i % 4) * 20;
      p.durationMs = MOTION.allClear * (0.6 + Math.random() * 0.3);
    }
  }

  /** Delta-time update: identical animation speed at 60, 90 and 120 Hz. */
  public update(dtMs: number): void {
    const dt = Math.min(50, Math.max(0, dtMs));
    const dtSec = dt / 1000;

    if (this.trayRefillElapsedMs < MOTION.trayRefill) this.trayRefillElapsedMs += dt;
    if (this.allClearElapsedMs < MOTION.allClear) this.allClearElapsedMs += dt;
    if (this.shockRingElapsedMs < MOTION.shockRing) this.shockRingElapsedMs += dt;
    if (this.comboRimElapsedMs < MOTION.comboTail) this.comboRimElapsedMs += dt;
    if (this.shakeElapsedMs < MOTION.shake) this.shakeElapsedMs += dt;

    if (this.returnTween) {
      this.returnTween.elapsedMs += dt;
      if (this.returnTween.elapsedMs >= this.returnTween.durationMs) this.returnTween = null;
    }

    advance(this.placedPops, dt, (p) => p.durationMs);
    advance(this.clearingCells, dt, (c) => c.delayMs + c.durationMs);
    advance(this.lineSweeps, dt, (s) => s.durationMs);
    advance(this.flares, dt, (f) => f.durationMs);
    advance(this.callouts, dt, (c) => c.durationMs);

    if (this.activeParticleCount > 0) {
      for (let i = 0; i < MAX_ACTIVE_PARTICLES; i++) {
        const p = this.particles[i];
        if (!p.active) continue;
        const wasWaiting = p.elapsedMs < 0;
        p.elapsedMs += dt;
        if (p.elapsedMs >= p.durationMs) {
          p.active = false;
          this.activeParticleCount--;
          continue;
        }
        if (wasWaiting) continue;
        p.x += p.vx * dtSec;
        p.y += p.vy * dtSec;
        p.vy += (p.kind === 'spark' ? 220 : 420) * dtSec;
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
