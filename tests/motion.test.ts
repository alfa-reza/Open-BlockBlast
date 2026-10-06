import { describe, expect, it } from 'vitest';
import { cellIndex, createEmptyBoard } from '../src/core/board';
import { applyPlacementMove, createNewGame } from '../src/core/game';
import { SHAPES_BY_ID, createTrayPiece } from '../src/core/shapes';
import type { BoardCell, GameEvent, GameState } from '../src/core/types';
import { EffectsManager, MAX_ACTIVE_PARTICLES } from '../src/ui/effects';
import { MOTION, easeExit, easeStandard } from '../src/ui/motion';

const GEOMETRY = { boardLeft: 10, boardTop: 10, cellSize: 40 };

function mono(id: string) {
  return createTrayPiece(SHAPES_BY_ID.get('mono_1')!, 'blue', id);
}

/** Real events from the pure core: a single-line clear or a row+column cross clear. */
function clearEvents(kind: 'single' | 'cross'): readonly GameEvent[] {
  const board: BoardCell[] = createEmptyBoard().slice();
  for (let c = 0; c < 8; c++) if (c !== 5) board[cellIndex(3, c)] = 'green';
  if (kind === 'cross') {
    for (let r = 0; r < 8; r++) if (r !== 3) board[cellIndex(r, 5)] = 'purple';
  } else {
    board[cellIndex(0, 0)] = 'red'; // bystander keeps the board from becoming All Clear
  }
  const state: GameState = {
    ...createNewGame({ seed: 3 }),
    board,
    tray: [mono('a'), mono('b'), null],
  };
  const res = applyPlacementMove(state, 0, 3, 5);
  expect(res.accepted).toBe(true);
  return res.events;
}

function run(fx: EffectsManager, totalMs: number, stepMs: number): void {
  for (let t = 0; t < totalMs - 1e-6; t += stepMs) fx.update(stepMs);
}

describe('Motion design system', () => {
  it('uses the specified duration tokens', () => {
    expect(MOTION.buttonPress).toBe(80);
    expect(MOTION.pickup).toBe(100);
    expect(MOTION.placementSnap).toBe(100);
    expect(MOTION.invalidReturn).toBe(160);
    expect(MOTION.modal).toBe(200);
    expect(MOTION.singleClear).toBe(240);
    expect(MOTION.multiClear).toBe(300);
    expect(MOTION.combo).toBe(600);
    expect(MOTION.allClear).toBe(900);
  });

  it('easing curves are monotonic and clamp to [0, 1]', () => {
    for (const ease of [easeStandard, easeExit]) {
      expect(ease(-1)).toBe(0);
      expect(ease(0)).toBe(0);
      expect(ease(1)).toBe(1);
      expect(ease(2)).toBe(1);
      let prev = 0;
      for (let i = 1; i <= 20; i++) {
        const v = ease(i / 20);
        expect(v).toBeGreaterThanOrEqual(prev);
        prev = v;
      }
    }
  });

  it('single and multi-line clears end exactly on their token duration', () => {
    const single = new EffectsManager();
    single.ingestMoveEvents(clearEvents('single'), GEOMETRY, false, { dx: 6, dy: -9 });
    expect(single.clearingCells.length).toBe(8);
    for (const c of single.clearingCells) {
      expect(c.delayMs).toBeLessThanOrEqual(MOTION.clearStaggerMax);
      expect(c.delayMs + c.durationMs).toBe(MOTION.singleClear);
    }
    for (const s of single.lineSweeps) expect(s.durationMs).toBe(MOTION.singleClear);
    for (const p of single.placedPops) {
      expect(p.durationMs).toBe(MOTION.placementSnap);
      expect(p.fromDx).toBe(6);
      expect(p.fromDy).toBe(-9);
    }

    const cross = new EffectsManager();
    cross.ingestMoveEvents(clearEvents('cross'), GEOMETRY, false);
    expect(cross.clearingCells.length).toBe(15);
    for (const c of cross.clearingCells) expect(c.delayMs + c.durationMs).toBe(MOTION.multiClear);
    const allClear = cross.callouts.find((c) => c.tone === 'all_clear');
    expect(allClear?.durationMs).toBe(MOTION.allClear);
  });

  it('delta-time: animations take the same wall time at 60, 90 and 120 Hz', () => {
    for (const hz of [60, 90, 120]) {
      const fx = new EffectsManager();
      fx.ingestMoveEvents(clearEvents('single'), GEOMETRY, false);
      run(fx, MOTION.placementSnap - 20, 1000 / hz);
      expect(fx.placedPops.length).toBeGreaterThan(0);
      run(fx, 40, 1000 / hz);
      expect(fx.placedPops.length).toBe(0);
      expect(fx.clearingCells.length).toBeGreaterThan(0);
      run(fx, MOTION.singleClear, 1000 / hz);
      expect(fx.clearingCells.length).toBe(0);
      expect(fx.lineSweeps.length).toBe(0);
    }
  });

  it('invalid-drop return uses its token and is skipped for reduced motion', () => {
    const fx = new EffectsManager();
    const params = { slotIndex: 0 as const, piece: mono('r'), fromLeft: 0, fromTop: 0, fromCellSize: 40 };
    fx.startReturnTween(params, false);
    expect(fx.returnTween?.durationMs).toBe(MOTION.invalidReturn);
    run(fx, MOTION.invalidReturn + 1, 16.67);
    expect(fx.returnTween).toBeNull();
    fx.startReturnTween(params, true);
    expect(fx.returnTween).toBeNull();
  });
});

describe('Non-blocking, interruptible effects', () => {
  it('particle pool is fixed at 120 objects and never allocates during play', () => {
    const fx = new EffectsManager();
    const pooled = fx.particles.slice();
    expect(pooled.length).toBe(MAX_ACTIVE_PARTICLES);
    for (let i = 0; i < 40; i++) {
      fx.ingestMoveEvents(clearEvents('cross'), GEOMETRY, false);
      fx.update(16);
      expect(fx.activeParticleCount).toBeLessThanOrEqual(MAX_ACTIVE_PARTICLES);
    }
    expect(fx.particles.length).toBe(MAX_ACTIVE_PARTICLES);
    fx.particles.forEach((p, i) => expect(p).toBe(pooled[i]));
    run(fx, 2000, 16);
    expect(fx.activeParticleCount).toBe(0);
    expect(fx.hasActiveEffects()).toBe(false);
  });

  it('a new piece dropped on a still-animating cleared cell removes the stale snapshot (U03)', () => {
    const fx = new EffectsManager();
    fx.ingestMoveEvents(clearEvents('single'), GEOMETRY, false);
    expect(fx.clearingCells.some((c) => c.row === 3 && c.col === 2)).toBe(true);

    // Immediately place a new block on (3, 2) while the clear animation is mid-flight.
    const state: GameState = { ...createNewGame({ seed: 4 }), tray: [mono('n'), mono('m'), null] };
    const next = applyPlacementMove(state, 0, 3, 2);
    fx.update(30);
    fx.ingestMoveEvents(next.events, GEOMETRY, false);
    expect(fx.clearingCells.some((c) => c.row === 3 && c.col === 2)).toBe(false);
    expect(fx.placedPops.some((p) => p.row === 3 && p.col === 2)).toBe(true);
  });

  it('reduced motion keeps clear feedback but drops particles, shake and travel', () => {
    const fx = new EffectsManager();
    fx.ingestMoveEvents(clearEvents('cross'), GEOMETRY, true, { dx: 12, dy: 12 });
    expect(fx.activeParticleCount).toBe(0);
    expect(fx.getShakeOffset(true)).toEqual({ dx: 0, dy: 0 });
    expect(fx.clearingCells.length).toBe(15);
    expect(fx.lineSweeps.length).toBe(2);
    for (const c of fx.clearingCells) expect(c.delayMs).toBe(0);
    for (const p of fx.placedPops) expect(p.fromDx === 0 && p.fromDy === 0).toBe(true);
  });

  it('adaptive low quality halves decorative particles', () => {
    const high = new EffectsManager();
    high.ingestMoveEvents(clearEvents('single'), GEOMETRY, false);
    const low = new EffectsManager();
    low.particleScale = 0.5;
    low.ingestMoveEvents(clearEvents('single'), GEOMETRY, false);
    expect(high.activeParticleCount).toBe(16);
    expect(low.activeParticleCount).toBe(8);
  });
});
