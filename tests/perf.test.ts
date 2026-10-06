import { describe, expect, it } from 'vitest';
import { cellIndex, createEmptyBoard, listLegalAnchors } from '../src/core/board';
import { applyPlacementMove, createNewGame } from '../src/core/game';
import { canCompleteTray, generateTray } from '../src/core/generator';
import { createRngFromSeed, nextFloat } from '../src/core/rng';
import type { BoardCell, TrayPiece } from '../src/core/types';

function pct(values: number[], p: number): number {
  const s = values.slice().sort((a, b) => a - b);
  return s[Math.max(0, Math.min(s.length - 1, Math.ceil(p * s.length) - 1))];
}

describe('Block generation budget (target: p95 <= 50 ms, no long task)', () => {
  it('measures generateTray over 1500 synthetic boards from 0% to ~80% density', () => {
    let rng = createRngFromSeed(0xc0ffee);
    const times: number[] = [];
    let fallbacks = 0;

    for (let trial = 0; trial < 1500; trial++) {
      const density = (trial % 9) * 0.1;
      const board: BoardCell[] = createEmptyBoard().slice();
      for (let r = 0; r < 8; r++) {
        // one guaranteed hole per row and column keeps the fixture a resolved board
        const hole = (r * 3 + trial) % 8;
        for (let c = 0; c < 8; c++) {
          if (c === hole) continue;
          const roll = nextFloat(rng);
          rng = roll.rng;
          if (roll.value < density) board[cellIndex(r, c)] = 'blue';
        }
      }

      const t0 = performance.now();
      const deal = generateTray(board, rng, { idNamespace: `b${trial}` });
      times.push(performance.now() - t0);
      rng = deal.rng;
      if (deal.usedFallback) fallbacks++;

      const pieces = deal.tray.filter((p): p is TrayPiece => p !== null);
      expect(canCompleteTray(board, pieces, 200_000)).toBe(true);
    }

    const p95 = pct(times, 0.95);
    console.log(
      `[perf] generateTray synthetic n=${times.length} p50=${pct(times, 0.5).toFixed(3)}ms ` +
        `p95=${p95.toFixed(3)}ms max=${Math.max(...times).toFixed(3)}ms fallbacks=${fallbacks}`
    );
    const slow = times.map((t, i) => ({ t, i })).filter((x) => x.t > 2);
    console.log(`[perf] samples > 2ms: ${slow.length} at trials [${slow.map((x) => `${x.i}:${x.t.toFixed(1)}`).join(', ')}]`);
    expect(p95).toBeLessThanOrEqual(50);
  }, 15_000);

  it('measures the full move transition (place + clear + score + refill) across simulated runs', () => {
    const times: number[] = [];
    for (let run = 0; run < 40; run++) {
      let state = createNewGame({ seed: 7000 + run * 13 });
      let rng = createRngFromSeed(run + 1);
      for (let step = 0; step < 300 && !state.isGameOver; step++) {
        const options: Array<{ slot: 0 | 1 | 2; row: number; col: number }> = [];
        for (const slot of [0, 1, 2] as const) {
          const piece = state.tray[slot];
          if (!piece) continue;
          for (const a of listLegalAnchors(state.board, piece)) {
            options.push({ slot, row: a.row, col: a.col });
          }
        }
        const pick = nextFloat(rng);
        rng = pick.rng;
        const choice = options[Math.floor(pick.value * options.length)];
        const t0 = performance.now();
        const res = applyPlacementMove(state, choice.slot, choice.row, choice.col);
        times.push(performance.now() - t0);
        expect(res.accepted).toBe(true);
        state = res.state;
      }
    }
    const p95 = pct(times, 0.95);
    console.log(
      `[perf] move transition n=${times.length} p50=${pct(times, 0.5).toFixed(3)}ms ` +
        `p95=${p95.toFixed(3)}ms max=${Math.max(...times).toFixed(3)}ms`
    );
    expect(p95).toBeLessThanOrEqual(50);
  });
});
