import { describe, expect, it } from 'vitest';
import { cellIndex, createEmptyBoard } from '../src/core/board';
import { applyPlacementMove, createNewGame } from '../src/core/game';
import { SHAPES_BY_ID, createTrayPiece } from '../src/core/shapes';
import type { BoardCell, GameEvent, GameState } from '../src/core/types';
import {
  EffectsManager,
  MAX_ACTIVE_PARTICLES,
  MAX_POINTS_CALLOUTS,
  composeHeadline,
  multiLineLabel,
  praiseForCombo,
} from '../src/ui/effects';
import { MOTION } from '../src/ui/motion';

const GEOMETRY = { boardLeft: 10, boardTop: 10, cellSize: 40 };

function mono(id: string, color: 'blue' | 'red' = 'blue') {
  return createTrayPiece(SHAPES_BY_ID.get('mono_1')!, color, id);
}

interface Fixture {
  readonly events: readonly GameEvent[];
  readonly state: GameState;
}

/**
 * Real transitions from the untouched core. `kind` picks the board; `combo` / `miss`
 * seed the combo counters so the committed events carry real combo values.
 */
function move(kind: 'single' | 'cross' | 'triple' | 'quiet', combo = 0, bestScore = 0): Fixture {
  const board: BoardCell[] = createEmptyBoard().slice();
  if (kind !== 'quiet') {
    for (let c = 0; c < 8; c++) if (c !== 5) board[cellIndex(3, c)] = 'green';
  }
  if (kind === 'cross' || kind === 'triple') {
    for (let r = 0; r < 8; r++) if (r !== 3) board[cellIndex(r, 5)] = 'purple';
  }
  if (kind === 'triple') {
    for (let r = 0; r < 8; r++) if (r !== 3) board[cellIndex(r, 6)] = 'orange';
    board[cellIndex(0, 0)] = 'red';
  }
  if (kind === 'single') board[cellIndex(0, 0)] = 'red';

  const base = createNewGame({ seed: 11, bestScore });
  const state: GameState = {
    ...base,
    board,
    tray: [mono('a'), mono('b'), null],
    combo,
    comboMissCount: 0,
    hadPositiveBestAtStart: bestScore > 0,
    recordCelebrated: false,
  };
  const target = kind === 'triple' ? { row: 3, col: 5 } : kind === 'quiet' ? { row: 6, col: 1 } : { row: 3, col: 5 };
  const res = applyPlacementMove(state, 0, target.row, target.col);
  expect(res.accepted).toBe(true);
  return { events: res.events, state: res.state };
}

function run(fx: EffectsManager, totalMs: number, stepMs = 16): void {
  for (let t = 0; t < totalMs - 1e-6; t += stepMs) fx.update(stepMs);
}

describe('Headline composition (priority, real numbers, no double counting)', () => {
  it('All Clear wins and shows the bonus once inside the total that was added', () => {
    const { events } = move('cross', 4); // board becomes empty: All Clear with combo 5
    const fx = new EffectsManager();
    fx.ingestMoveEvents(events, GEOMETRY, false);
    const placed = events.find((e) => e.type === 'piece_placed');
    const allClear = events.find((e) => e.type === 'all_clear');
    if (placed?.type !== 'piece_placed' || allClear?.type !== 'all_clear') throw new Error('fixture');

    // 1 placed + 20 line + 10 multi + 10*2*4 combo + 300 = 411
    expect(placed.pointsAdded).toBe(411);
    expect(allClear.bonusPoints).toBe(300);

    const head = fx.headline!;
    expect(head.text).toBe('ALL CLEAR!');
    expect(head.tone).toBe('all_clear');
    expect(head.subText).toBe('+411  ·  300 BONUS');
    expect(head.durationMs).toBe(MOTION.allClear);
    // The total is not repeated as a separate "+411" float.
    expect(fx.callouts.filter((c) => c.kind === 'points')).toHaveLength(0);
    expect(fx.shockRingElapsedMs).toBe(0);
    expect(fx.allClearElapsedMs).toBe(0);
  });

  it('new record outranks combo praise, and record is only emitted once per run', () => {
    const first = move('single', 5, 2);
    expect(first.events.some((e) => e.type === 'new_record')).toBe(true);
    const spec = composeHeadline({ allClear: false, bonusPoints: 0, newRecord: true, combo: 6, rows: 1, cols: 0, points: 13 });
    expect(spec?.text).toBe('NEW BEST!');
    expect(spec?.subText).toBe('COMBO 6  +1');

    const next = applyPlacementMove(first.state, 1, 7, 7);
    expect(next.events.some((e) => e.type === 'new_record')).toBe(false);
  });

  it('combo 5+ with a clear shows praise and the actual combo counter', () => {
    const { events } = move('single', 4);
    const combo = events.find((e) => e.type === 'combo_updated');
    expect(combo?.type === 'combo_updated' && combo.combo).toBe(5);
    const fx = new EffectsManager();
    fx.ingestMoveEvents(events, GEOMETRY, false);
    expect(fx.headline?.text).toBe('UNBELIEVABLE!');
    expect(fx.headline?.subText).toBe('COMBO 5  +1');
    expect(fx.headline?.counter).toBe(5);
    expect(fx.lineSweeps.every((s) => s.rainbow)).toBe(true);
    // Points still shown exactly once as a float.
    expect(fx.callouts.filter((c) => c.kind === 'points').map((c) => c.text)).toEqual(['+' + (events[0].type === 'piece_placed' ? events[0].pointsAdded : 0)]);
  });

  it('multi-line labels: cross vs double vs triple, and a cross uses 15 unique cells', () => {
    expect(multiLineLabel(1, 1)).toBe('CROSS!');
    expect(multiLineLabel(2, 0)).toBe('DOUBLE!');
    expect(multiLineLabel(2, 1)).toBe('TRIPLE!');
    expect(multiLineLabel(2, 2)).toBe('QUAD!');

    const { events } = move('triple', 0);
    const cleared = events.find((e) => e.type === 'lines_cleared');
    if (cleared?.type !== 'lines_cleared') throw new Error('fixture');
    expect(cleared.rows).toEqual([3]);
    expect(cleared.cols).toEqual([5, 6]);
    expect(cleared.clearedCells).toHaveLength(8 + 7 + 7);

    const fx = new EffectsManager();
    fx.ingestMoveEvents(events, GEOMETRY, false);
    expect(fx.headline?.text).toBe('TRIPLE!');
    expect(fx.flares).toHaveLength(2); // one per row/column intersection
    expect(fx.lineSweeps).toHaveLength(3);
    expect(fx.lineSweeps.every((s) => s.tier === 3 && !s.rainbow)).toBe(true);
    expect(fx.clearingCells).toHaveLength(22);
  });

  it('combo 2-4 uses the compact counter; combo 1 and quiet moves have no headline', () => {
    const fx = new EffectsManager();
    fx.ingestMoveEvents(move('single', 1).events, GEOMETRY, false);
    expect(fx.headline?.text).toBe('COMBO ×2');
    expect(fx.headline?.tone).toBe('combo');
    expect(fx.lineSweeps.every((s) => !s.rainbow)).toBe(true);

    const none = new EffectsManager();
    none.ingestMoveEvents(move('single', 0).events, GEOMETRY, false);
    expect(none.headline).toBeNull();
    none.ingestMoveEvents(move('quiet', 0).events, GEOMETRY, false);
    expect(none.headline).toBeNull();
  });

  it('praise escalates deterministically and combo 10+ lights the rim', () => {
    expect(praiseForCombo(5)).toBe('UNBELIEVABLE!');
    expect(praiseForCombo(10)).toBe('UNSTOPPABLE!');
    expect(praiseForCombo(15)).toBe('LEGENDARY!');
    expect(praiseForCombo(20)).toBe('GODLIKE!');
    const fx = new EffectsManager();
    fx.ingestMoveEvents(move('single', 9).events, GEOMETRY, false);
    expect(fx.headline?.text).toBe('UNSTOPPABLE!');
    expect(fx.headline?.comboLevel).toBe(10);
    expect(fx.comboRimElapsedMs).toBe(0);
    const low = new EffectsManager();
    low.ingestMoveEvents(move('single', 3).events, GEOMETRY, false);
    expect(low.comboRimElapsedMs).toBe(MOTION.comboTail);
  });

  it('combo reset produces no headline, no particles and no shake', () => {
    const base = move('quiet', 0).state;
    const withCombo: GameState = { ...base, combo: 3, comboMissCount: 2 };
    const res = applyPlacementMove(withCombo, 1, 7, 7);
    expect(res.events.some((e) => e.type === 'combo_reset')).toBe(true);
    const fx = new EffectsManager();
    fx.ingestMoveEvents(res.events, GEOMETRY, false);
    expect(fx.headline).toBeNull();
    expect(fx.activeParticleCount).toBe(0);
    expect(fx.shakeElapsedMs).toBe(MOTION.shake);
  });
});

describe('Bounded queues, timing tails and pool behaviour', () => {
  it('the latest combo headline replaces the previous one; points floats are capped', () => {
    const fx = new EffectsManager();
    for (let combo = 1; combo <= 8; combo++) {
      fx.ingestMoveEvents(move('single', combo).events, GEOMETRY, false);
      fx.update(16);
    }
    expect(fx.callouts.filter((c) => c.kind === 'headline')).toHaveLength(1);
    expect(fx.callouts.filter((c) => c.kind === 'points').length).toBeLessThanOrEqual(MAX_POINTS_CALLOUTS);
    expect(fx.headline?.subText).toBe('COMBO 9  +1');
  });

  it('shards are emitted on the ripple and all tails end within the token budget', () => {
    const fx = new EffectsManager();
    fx.ingestMoveEvents(move('single', 0).events, GEOMETRY, false);
    const waiting = fx.particles.filter((p) => p.active && p.elapsedMs < 0);
    expect(waiting.length).toBeGreaterThan(0);
    for (const p of fx.particles) {
      if (!p.active) continue;
      expect(-p.elapsedMs).toBeGreaterThanOrEqual(MOTION.clearCharge);
      expect(-p.elapsedMs).toBeLessThanOrEqual(MOTION.clearCharge + MOTION.clearStaggerMax);
      expect(p.durationMs - p.elapsedMs).toBeLessThanOrEqual(MOTION.shardTail * 1.15 + 1);
      expect(p.priority).toBe(2);
    }
    run(fx, MOTION.shardTail * 1.2);
    expect(fx.activeParticleCount).toBe(0);
    expect(fx.lineSweeps).toHaveLength(0);
  });

  it('pool stays at 120 identical objects under a 100-cycle celebration storm, core shards win', () => {
    const fx = new EffectsManager();
    const pooled = fx.particles.slice();
    for (let i = 0; i < 100; i++) {
      fx.ingestMoveEvents(move('cross', 6).events, GEOMETRY, false); // all clear + rainbow each time
      fx.update(8);
      expect(fx.activeParticleCount).toBeLessThanOrEqual(MAX_ACTIVE_PARTICLES);
      expect(fx.callouts.length).toBeLessThanOrEqual(1 + MAX_POINTS_CALLOUTS);
      expect(fx.flares.length).toBeLessThanOrEqual(100);
    }
    expect(fx.particles).toHaveLength(MAX_ACTIVE_PARTICLES);
    fx.particles.forEach((p, i) => expect(p).toBe(pooled[i]));
    const active = fx.particles.filter((p) => p.active);
    expect(active.filter((p) => p.priority === 2).length).toBeGreaterThan(0);
    run(fx, 2500);
    expect(fx.hasActiveEffects()).toBe(false);
  });

  it('a new piece on a still-clearing cell removes the stale snapshot and flare state never blocks', () => {
    const fx = new EffectsManager();
    const first = move('cross', 0);
    fx.ingestMoveEvents(first.events, GEOMETRY, false);
    expect(fx.clearingCells.some((c) => c.row === 3 && c.col === 2)).toBe(true);
    const follow = applyPlacementMove(first.state, 1, 3, 2);
    fx.update(20);
    fx.ingestMoveEvents(follow.events, GEOMETRY, false);
    expect(fx.clearingCells.some((c) => c.row === 3 && c.col === 2)).toBe(false);
    expect(fx.placedPops.some((p) => p.row === 3 && p.col === 2)).toBe(true);
  });

  it('reduced motion keeps text and line feedback but no shards, ring, shake or travel', () => {
    const fx = new EffectsManager();
    fx.ingestMoveEvents(move('cross', 6).events, GEOMETRY, true, { dx: 10, dy: 10 });
    expect(fx.activeParticleCount).toBe(0);
    expect(fx.shockRingElapsedMs).toBe(MOTION.shockRing);
    expect(fx.getShakeOffset(true)).toEqual({ dx: 0, dy: 0 });
    expect(fx.headline?.text).toBe('ALL CLEAR!');
    expect(fx.lineSweeps).toHaveLength(2);
    expect(fx.clearingCells).toHaveLength(15);
    for (const p of fx.placedPops) expect(p.fromDx === 0 && p.fromDy === 0).toBe(true);
  });

  it('adaptive low quality halves shards and drops glints and the shock ring', () => {
    const high = new EffectsManager();
    high.ingestMoveEvents(move('cross', 6).events, GEOMETRY, false);
    const low = new EffectsManager();
    low.particleScale = 0.5;
    low.lowQuality = true;
    low.ingestMoveEvents(move('cross', 6).events, GEOMETRY, false);
    expect(low.activeParticleCount).toBeLessThan(high.activeParticleCount);
    expect(low.particles.filter((p) => p.active && p.kind === 'spark')).toHaveLength(0);
    expect(low.shockRingElapsedMs).toBe(MOTION.shockRing);
    expect(low.headline?.text).toBe('ALL CLEAR!');
  });
});
