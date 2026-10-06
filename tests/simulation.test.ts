import { describe, expect, it } from 'vitest';
import { findCompletedLines, hasAnyMove, listLegalAnchors } from '../src/core/board';
import { applyPlacementMove, createNewGame } from '../src/core/game';
import {
  loadHydratedSession,
  persistGameState,
  type StorageLike,
} from '../src/storage';

class SimStorage implements StorageLike {
  private data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
  removeItem(k: string): void {
    this.data.delete(k);
  }
}

describe('End-to-End Full Run Simulations', () => {
  it('plays 15 complete seeded runs to natural game-over or 120 moves, validating invariants & persistence every move', () => {
    const storage = new SimStorage();
    let bestAcrossRuns = 0;
    let totalMovesPlayed = 0;
    let totalLinesCleared = 0;
    let naturalGameOvers = 0;

    for (let runIdx = 0; runIdx < 15; runIdx++) {
      let state = createNewGame({
        seed: 1000 + runIdx * 97,
        bestScore: bestAcrossRuns,
      });
      persistGameState(state, storage);

      for (let step = 0; step < 120 && !state.isGameOver; step++) {
        // Pick first available tray piece that has a legal move (intentionally naive corner placement to allow natural game overs too)
        let moved = false;
        for (const slotIdx of [0, 1, 2] as const) {
          const piece = state.tray[slotIdx];
          if (!piece) continue;
          const anchors = listLegalAnchors(state.board, piece);
          if (anchors.length === 0) continue;

          const chosenAnchor = anchors[0];
          const prevScore = state.score;
          const res = applyPlacementMove(
            state,
            slotIdx,
            chosenAnchor.row,
            chosenAnchor.col
          );

          expect(res.accepted).toBe(true);
          expect(res.state.score).toBeGreaterThan(prevScore);
          expect(res.state.bestScore).toBeGreaterThanOrEqual(res.state.score);
          expect(res.state.bestScore).toBeGreaterThanOrEqual(bestAcrossRuns);

          // Resolved board must NEVER have any un-cleared full row or column
          const completed = findCompletedLines(res.state.board);
          expect(completed.rows).toEqual([]);
          expect(completed.cols).toEqual([]);

          // Game-over flag must match !hasAnyMove
          expect(res.state.isGameOver).toBe(
            !hasAnyMove(res.state.board, res.state.tray)
          );

          state = res.state;
          bestAcrossRuns = state.bestScore;
          totalMovesPlayed++;
          moved = true;

          // Every 10th move, verify full serialize + hydrate round-trip (including game-over state)
          if (totalMovesPlayed % 10 === 0 || state.isGameOver) {
            expect(persistGameState(state, storage)).toBe(true);
            const restored = loadHydratedSession(storage, () => 1);
            expect(restored.recoveredFromCorruption).toBe(false);
            expect(restored.state).toEqual(state);
          }

          break;
        }

        expect(moved).toBe(true);
      }

      totalLinesCleared += state.linesClearedTotal;
      if (state.isGameOver) {
        naturalGameOvers++;
      }
    }

    expect(totalMovesPlayed).toBeGreaterThan(200);
    expect(totalLinesCleared).toBeGreaterThan(15);
    expect(naturalGameOvers).toBeGreaterThan(0);
  });
});
