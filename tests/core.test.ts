import { describe, expect, it } from 'vitest';
import {
  canPlace,
  cellIndex,
  countOccupiedCells,
  createEmptyBoard,
  hasLegalPlacement,
  isBoardEmpty,
  placeAndClear,
} from '../src/core/board';
import { applyPlacementMove, createNewGame } from '../src/core/game';
import {
  canCompleteTray,
  evaluateTraySolvability,
  generateTray,
} from '../src/core/generator';
import { createRngFromSeed } from '../src/core/rng';
import { calculateMoveScore, resolveComboTransition } from '../src/core/scoring';
import {
  DEFAULT_FAMILY_WEIGHTS,
  SHAPES_BY_ID,
  SHAPE_CATALOG,
  createTrayPiece,
} from '../src/core/shapes';
import type { Board, BoardCell, GameState, TrayPiece } from '../src/core/types';
import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  loadHydratedSession,
  persistGameState,
  persistSettings,
  type StorageLike,
} from '../src/storage';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function makePiece(shapeId: string, instanceId = 'test-p'): TrayPiece {
  const def = SHAPES_BY_ID.get(shapeId);
  if (!def) throw new Error(`Unknown shape ${shapeId}`);
  return createTrayPiece(def, def.defaultColor, instanceId);
}

describe('Shape Catalog (Section 4.2)', () => {
  it('contains 37 unique normalized shapes across all 11 required families', () => {
    expect(SHAPE_CATALOG.length).toBe(37);

    const familySet = new Set(SHAPE_CATALOG.map((s) => s.family));
    for (const fw of DEFAULT_FAMILY_WEIGHTS) {
      expect(familySet.has(fw.family)).toBe(true);
    }

    for (const shape of SHAPE_CATALOG) {
      expect(shape.cells.length).toBeGreaterThanOrEqual(1);
      expect(shape.rows).toBeLessThanOrEqual(8);
      expect(shape.cols).toBeLessThanOrEqual(8);
      const minR = Math.min(...shape.cells.map((c) => c.row));
      const minC = Math.min(...shape.cells.map((c) => c.col));
      expect(minR).toBe(0);
      expect(minC).toBe(0);
    }
  });
});

describe('Board, Clearing & Core Rules (G01 - G10)', () => {
  it('G01: starts a fresh game with 64 empty cells, score 0, and 3 solvable pieces', () => {
    const state = createNewGame({ seed: 42 });
    expect(state.board.length).toBe(64);
    expect(isBoardEmpty(state.board)).toBe(true);
    expect(state.score).toBe(0);
    expect(state.combo).toBe(0);
    expect(state.isGameOver).toBe(false);
    expect(state.tray.every((p) => p !== null)).toBe(true);

    const pieces = state.tray.filter((p): p is TrayPiece => p !== null);
    expect(pieces.length).toBe(3);
    expect(canCompleteTray(state.board, pieces)).toBe(true);
  });

  it('G02 & G07: legal placement adds occupied cells once and consumes only that slot', () => {
    const state = createNewGame({ seed: 101 });
    const p0 = state.tray[0]!;
    const res = applyPlacementMove(state, 0, 2, 2);

    expect(res.accepted).toBe(true);
    expect(countOccupiedCells(res.state.board)).toBe(p0.cells.length);
    expect(res.state.tray[0]).toBeNull();
    expect(res.state.tray[1]).toBe(state.tray[1]);
    expect(res.state.tray[2]).toBe(state.tray[2]);

    for (const cell of p0.cells) {
      expect(res.state.board[cellIndex(2 + cell.row, 2 + cell.col)]).toBe(
        p0.color
      );
    }
  });

  it('G03: overlap, out-of-bounds, and empty-slot moves leave state and RNG strictly unchanged', () => {
    const base = createNewGame({ seed: 777 });
    const step1 = applyPlacementMove(base, 0, 0, 0);
    expect(step1.accepted).toBe(true);
    const active = step1.state;

    // Empty slot 0
    const emptySlotAttempt = applyPlacementMove(active, 0, 4, 4);
    expect(emptySlotAttempt.accepted).toBe(false);
    expect(emptySlotAttempt.state).toBe(active);

    // Overlap at (0, 0) using slot 1
    const overlapAttempt = applyPlacementMove(active, 1, 0, 0);
    expect(overlapAttempt.accepted).toBe(false);
    expect(overlapAttempt.state).toBe(active);

    // Out-of-bounds at (7, 8) or (-1, 0)
    const oobAttempt1 = applyPlacementMove(active, 1, -1, 0);
    const oobAttempt2 = applyPlacementMove(active, 1, 8, 8);
    expect(oobAttempt1.accepted).toBe(false);
    expect(oobAttempt1.state).toBe(active);
    expect(oobAttempt2.accepted).toBe(false);
    expect(oobAttempt2.state).toBe(active);
    expect(oobAttempt2.state.rng).toEqual(active.rng);
  });

  it('G04: completes a single row without moving other cells; 3x3 region does NOT clear', () => {
    const board = createEmptyBoard().slice();
    // Fill row 4 cols 0..6
    for (let c = 0; c < 7; c++) {
      board[cellIndex(4, c)] = 'blue';
    }
    // Add a bystander block at (1, 1)
    board[cellIndex(1, 1)] = 'red';

    const mono = makePiece('mono_1');
    const res = placeAndClear(board, mono, 4, 7);

    expect(res.clearedRows).toEqual([4]);
    expect(res.clearedCols).toEqual([]);
    for (let c = 0; c < 8; c++) {
      expect(res.board[cellIndex(4, c)]).toBeNull();
    }
    expect(res.board[cellIndex(1, 1)]).toBe('red');

    // Verify 3x3 square is NOT a clear condition
    const sq3 = makePiece('sq_3x3');
    const sqRes = placeAndClear(createEmptyBoard(), sq3, 0, 0);
    expect(sqRes.clearedRows).toEqual([]);
    expect(sqRes.clearedCols).toEqual([]);
    expect(countOccupiedCells(sqRes.board)).toBe(9);
  });

  it('G05: simultaneous row + column clear removes intersection once and scores 2 lines', () => {
    const board = createEmptyBoard().slice();
    // Row 3 missing only (3, 5); Col 5 missing only (3, 5)
    for (let c = 0; c < 8; c++) {
      if (c !== 5) board[cellIndex(3, c)] = 'green';
    }
    for (let r = 0; r < 8; r++) {
      if (r !== 3) board[cellIndex(r, 5)] = 'purple';
    }

    const mono = makePiece('mono_1');
    const customState: GameState = {
      ...createNewGame({ seed: 12 }),
      board,
      tray: [mono, makePiece('mono_1', 'p2'), null],
    };

    const res = applyPlacementMove(customState, 0, 3, 5);
    expect(res.accepted).toBe(true);

    const clearEvent = res.events.find((e) => e.type === 'lines_cleared');
    expect(clearEvent).toBeDefined();
    if (clearEvent && clearEvent.type === 'lines_cleared') {
      expect(clearEvent.rows).toEqual([3]);
      expect(clearEvent.cols).toEqual([5]);
      expect(clearEvent.totalLines).toBe(2);
      // 8 cells in row + 8 cells in col - 1 shared intersection = 15 unique cells
      expect(clearEvent.clearedCells.length).toBe(15);
    }

    // Board is now completely empty -> also triggers All Clear!
    // 1 placed + 20 line + 10 multiline + 0 comboBonus(C=1) + 300 allClear = 331
    expect(res.state.score).toBe(331);
    expect(isBoardEmpty(res.state.board)).toBe(true);
  });

  it('G06: piece with empty cells inside its bounding box only checks occupied offsets', () => {
    const board = createEmptyBoard().slice();
    // Put existing blocks at (1, 1), (1, 2), (2, 1), (2, 2)
    board[cellIndex(1, 1)] = 'cyan';
    board[cellIndex(1, 2)] = 'cyan';
    board[cellIndex(2, 1)] = 'cyan';
    board[cellIndex(2, 2)] = 'cyan';

    // corner_lg_0 occupies (0,0),(0,1),(0,2),(1,0),(2,0)
    const largeCorner = makePiece('corner_lg_0');
    expect(canPlace(board, largeCorner, 0, 0)).toBe(true);

    const res = placeAndClear(board, largeCorner, 0, 0);
    expect(countOccupiedCells(res.board)).toBe(9);
    expect(res.board[cellIndex(1, 1)]).toBe('cyan');
    expect(res.board[cellIndex(0, 0)]).toBe(largeCorner.color);
  });

  it('G08: consuming the 3rd piece deals a fresh solvable tray against the post-clear board', () => {
    let state = createNewGame({ seed: 99 });
    // Play all 3 pieces using solver-backed legal moves or empty board positions
    const stateCustom: GameState = {
      ...state,
      tray: [
        makePiece('mono_1', 'a'),
        makePiece('mono_1', 'b'),
        makePiece('mono_1', 'c'),
      ],
    };
    state = applyPlacementMove(stateCustom, 0, 0, 0).state;
    expect(state.tray[0]).toBeNull();
    state = applyPlacementMove(state, 1, 0, 1).state;
    expect(state.tray[1]).toBeNull();

    const thirdMove = applyPlacementMove(state, 2, 0, 2);
    expect(thirdMove.accepted).toBe(true);
    expect(thirdMove.events.some((e) => e.type === 'tray_refilled')).toBe(true);
    expect(thirdMove.state.tray.every((p) => p !== null)).toBe(true);
    const refilled = thirdMove.state.tray.filter(
      (p): p is TrayPiece => p !== null
    );
    expect(canCompleteTray(thirdMove.state.board, refilled)).toBe(true);
  });

  it('G09 & G10: stays active when 1 piece is blocked & another fits; enters game over when none fit', () => {
    // Checkerboard pattern: every (r + c) % 2 === 0 is occupied -> no 2x2 or 3x3 fits, only 1x1 fits
    const checker: BoardCell[] = createEmptyBoard().slice();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if ((r + c) % 2 === 0) {
          checker[cellIndex(r, c)] = 'blue';
        }
      }
    }

    const mono = makePiece('mono_1', 'm1');
    const sq3 = makePiece('sq_3x3', 's3');

    const state: GameState = {
      ...createNewGame({ seed: 5 }),
      board: checker,
      tray: [mono, sq3, null],
      isGameOver: false,
    };

    // Place mono at (0, 1) (empty cell). Now only sq3 remains, and sq3 cannot fit anywhere!
    // Wait: first verify before placing mono that game was active even though sq3 couldn't fit (G09):
    const stateWithTwoMonosAndSq3: GameState = {
      ...state,
      tray: [mono, makePiece('mono_1', 'm2'), sq3],
    };
    const afterFirstMono = applyPlacementMove(stateWithTwoMonosAndSq3, 0, 0, 1);
    expect(afterFirstMono.accepted).toBe(true);
    expect(hasLegalPlacement(afterFirstMono.state.board, sq3)).toBe(false);
    expect(afterFirstMono.state.isGameOver).toBe(false); // G09: m2 still fits!

    // Now consume m2 at (0, 3); only sq3 remains and has 0 placements -> Game Over (G10)!
    const afterSecondMono = applyPlacementMove(
      afterFirstMono.state,
      1,
      0,
      3
    );
    expect(afterSecondMono.accepted).toBe(true);
    expect(afterSecondMono.state.isGameOver).toBe(true);
    expect(afterSecondMono.events.some((e) => e.type === 'game_over')).toBe(
      true
    );
    // Ensure remaining unplaceable tray piece was NOT silently replaced
    expect(afterSecondMono.state.tray[2]?.shapeId).toBe('sq_3x3');
  });
});

describe('Fair Generator & Solvability Search (G11 - G13)', () => {
  it('G11: solver finds valid sequence when a big piece only fits AFTER another piece clears lines', () => {
    const board: BoardCell[] = createEmptyBoard().slice();
    // Fill rows 0, 1, 2 at cols 0..6 (leaving col 7 empty in rows 0..2)
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 7; c++) {
        board[cellIndex(r, c)] = 'orange';
      }
    }
    // Checkerboard rows 3..7 so no 3x3 square fits anywhere on the board right now
    for (let r = 3; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if ((r + c) % 2 === 0) {
          board[cellIndex(r, c)] = 'blue';
        }
      }
    }

    const sq3 = makePiece('sq_3x3', 'big');
    const vLine3 = SHAPES_BY_ID.get('line_3_1')!; // 3x1 vertical bar
    expect(vLine3.rows).toBe(3);
    expect(vLine3.cols).toBe(1);
    const barPiece = createTrayPiece(vLine3, 'red', 'clearer');

    // Initially sq_3x3 cannot fit anywhere!
    expect(hasLegalPlacement(board, sq3)).toBe(false);

    // Placing the 3x1 vertical bar at (0, 7) clears rows 0, 1, 2 simultaneously, opening 3 full rows for sq_3x3!
    expect(canCompleteTray(board, [sq3, barPiece])).toBe(true);
  });

  it('G12: distinguishes unsolvable vs budget-exhausted unknown, and fallback always yields solvable tray', () => {
    const checker: BoardCell[] = createEmptyBoard().slice();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if ((r + c) % 2 === 0) checker[cellIndex(r, c)] = 'red';
      }
    }

    const sq2 = makePiece('sq_2x2');
    const unsolvableEval = evaluateTraySolvability(checker, [sq2]);
    expect(unsolvableEval.status).toBe('unsolvable');
    expect(canCompleteTray(checker, [sq2])).toBe(false);

    // Exhaust budget intentionally (maxNodes = 1 on empty board with 3 pieces)
    const mono = makePiece('mono_1');
    const unknownEval = evaluateTraySolvability(
      createEmptyBoard(),
      [mono, mono, mono],
      1
    );
    expect(unknownEval.status).toBe('unknown');
    // Unknown must NEVER be claimed solvable
    expect(canCompleteTray(createEmptyBoard(), [mono, mono, mono], 1)).toBe(
      false
    );

    // Generator with tiny search budget triggers constructive fallback and still guarantees solvability
    const fallbackDeal = generateTray(checker, createRngFromSeed(1234), {
      sharedNodeBudget: 1,
    });
    expect(fallbackDeal.usedFallback).toBe(true);
    const dealtPieces = fallbackDeal.tray.filter(
      (p): p is TrayPiece => p !== null
    );
    expect(canCompleteTray(checker, dealtPieces)).toBe(true);
  });

  it('G13: seeded generation is 100% deterministic and never mutates input board', () => {
    const board: BoardCell[] = createEmptyBoard().slice();
    board[cellIndex(2, 3)] = 'purple';
    board[cellIndex(5, 6)] = 'yellow';
    const snapshot = board.slice();

    const rng = createRngFromSeed(202604);
    const dealA = generateTray(board, rng, { idNamespace: 'd1' });
    const dealB = generateTray(board, rng, { idNamespace: 'd1' });

    expect(board).toEqual(snapshot);
    expect(dealA).toEqual(dealB);
  });

  it('Stress verification: 300 seeded tray deals across sparse, medium, and tight boards are all solvable', () => {
    let rng = createRngFromSeed(0xdeadbeef);

    for (let trial = 0; trial < 300; trial++) {
      const board: BoardCell[] = createEmptyBoard().slice();
      const targetDensity = (trial % 6) * 0.14; // 0% up to 70%

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          // Leave at least 1 cell empty in every row & col so board has no un-cleared lines
          if (c === r) continue;
          const pseudo = ((trial * 31 + r * 17 + c * 13) % 100) / 100;
          if (pseudo < targetDensity) {
            board[cellIndex(r, c)] = 'blue';
          }
        }
      }

      const deal = generateTray(board as Board, rng, {
        idNamespace: `stress-${trial}`,
      });
      rng = deal.rng;

      const pieces = deal.tray.filter((p): p is TrayPiece => p !== null);
      expect(pieces.length).toBe(3);
      expect(canCompleteTray(board as Board, pieces)).toBe(true);
    }
  });
});

describe('Scoring, Combos, All Clear & Record Celebration (G14 - G17, Section 6)', () => {
  it('G14 & G15: combo retains across 2 misses and advances on 3rd clear, or resets on 3rd miss', () => {
    // Start at combo 0 -> clear -> combo 1
    let c = resolveComboTransition(0, 0, 1);
    expect(c.combo).toBe(1);
    expect(c.comboMissCount).toBe(0);

    // Miss 1
    c = resolveComboTransition(c.combo, c.comboMissCount, 0);
    expect(c.combo).toBe(1);
    expect(c.comboMissCount).toBe(1);

    // Miss 2
    c = resolveComboTransition(c.combo, c.comboMissCount, 0);
    expect(c.combo).toBe(1);
    expect(c.comboMissCount).toBe(2);

    // G14: Clear on next move -> advances to combo 2!
    const g14 = resolveComboTransition(c.combo, c.comboMissCount, 1);
    expect(g14.combo).toBe(2);
    expect(g14.comboMissCount).toBe(0);

    // G15: Miss on 3rd move instead -> resets to 0!
    const g15 = resolveComboTransition(c.combo, c.comboMissCount, 0);
    expect(g15.combo).toBe(0);
    expect(g15.comboMissCount).toBe(0);
    expect(g15.comboResetFrom).toBe(1);
  });

  it('G16 & G17: matches all numeric scoring examples in Section 6.1', () => {
    expect(
      calculateMoveScore({
        placedCells: 4,
        clearedLines: 0,
        updatedCombo: 0,
        isAllClear: false,
      }).totalMovePoints
    ).toBe(4);

    expect(
      calculateMoveScore({
        placedCells: 3,
        clearedLines: 1,
        updatedCombo: 1,
        isAllClear: false,
      }).totalMovePoints
    ).toBe(13);

    expect(
      calculateMoveScore({
        placedCells: 5,
        clearedLines: 2,
        updatedCombo: 1,
        isAllClear: false,
      }).totalMovePoints
    ).toBe(35);

    expect(
      calculateMoveScore({
        placedCells: 5,
        clearedLines: 2,
        updatedCombo: 3,
        isAllClear: false,
      }).totalMovePoints
    ).toBe(75);

    expect(
      calculateMoveScore({
        placedCells: 5,
        clearedLines: 2,
        updatedCombo: 3,
        isAllClear: true,
      }).totalMovePoints
    ).toBe(375);
  });

  it('Section 6.3: celebrates surpassing a positive personal best at most once per run', () => {
    // First-ever run (bestScore = 0): no new_record event
    const firstRun = createNewGame({ seed: 10, bestScore: 0 });
    const m1 = applyPlacementMove(firstRun, 0, 0, 0);
    expect(m1.state.bestScore).toBeGreaterThan(0);
    expect(m1.events.some((e) => e.type === 'new_record')).toBe(false);

    // Second run starting with positive bestScore = 2
    const secondRun: GameState = {
      ...createNewGame({ seed: 20, bestScore: 2 }),
      tray: [
        makePiece('sq_2x2', 'p1'), // 4 points -> beats 2!
        makePiece('sq_2x2', 'p2'), // +4 points -> 8, should NOT fire again
        makePiece('mono_1', 'p3'),
      ],
    };

    const stepA = applyPlacementMove(secondRun, 0, 0, 0);
    expect(stepA.state.score).toBe(4);
    expect(stepA.state.bestScore).toBe(4);
    expect(stepA.events.some((e) => e.type === 'new_record')).toBe(true);

    const stepB = applyPlacementMove(stepA.state, 1, 2, 2);
    expect(stepB.state.score).toBe(8);
    expect(stepB.state.bestScore).toBe(8);
    expect(stepB.events.some((e) => e.type === 'new_record')).toBe(false);
  });
});

describe('Persistence, Validation & Restart (G18 - G20)', () => {
  it('G18: persists and restores exact board, tray, score, combo, and RNG state across reload', () => {
    const storage = new MemoryStorage();
    const initial = createNewGame({ seed: 888, bestScore: 50 });
    const moved = applyPlacementMove(initial, 0, 1, 1).state;

    expect(persistGameState(moved, storage)).toBe(true);

    const hydrated = loadHydratedSession(storage, () => 1);
    expect(hydrated.recoveredFromCorruption).toBe(false);
    expect(hydrated.state).toEqual(moved);
  });

  it('G19: recovers safely from corrupt save or unavailable storage while preserving valid best & settings', () => {
    const storage = new MemoryStorage();
    const goodState = applyPlacementMove(
      createNewGame({ seed: 55, bestScore: 120 }),
      0,
      0,
      0
    ).state;
    persistGameState(goodState, storage);
    persistSettings(
      { ...DEFAULT_SETTINGS, soundEnabled: false, palette: 'vivid' },
      storage
    );

    // Corrupt only the run payload
    storage.setItem(STORAGE_KEYS.RUN, '{"schemaVersion":1,"board":"broken"}');

    const recovered = loadHydratedSession(storage, () => 999);
    expect(recovered.recoveredFromCorruption).toBe(true);
    expect(recovered.state.score).toBe(0);
    expect(recovered.state.bestScore).toBe(120);
    expect(recovered.settings.soundEnabled).toBe(false);
    expect(recovered.settings.palette).toBe('vivid');

    // Unavailable storage (null) does not throw
    const noStorageSession = loadHydratedSession(null, () => 444);
    expect(noStorageSession.storageAvailable).toBe(false);
    expect(isBoardEmpty(noStorageSession.state.board)).toBe(true);
  });

  it('G20: restart creates an empty board with score 0 while preserving best score and settings', () => {
    const storage = new MemoryStorage();
    let run = createNewGame({ seed: 77, bestScore: 0 });
    run = applyPlacementMove(run, 0, 0, 0).state;
    expect(run.bestScore).toBeGreaterThan(0);

    const restarted = createNewGame({
      seed: 78,
      bestScore: run.bestScore,
    });
    persistGameState(restarted, storage);

    expect(isBoardEmpty(restarted.board)).toBe(true);
    expect(restarted.score).toBe(0);
    expect(restarted.bestScore).toBe(run.bestScore);
    expect(restarted.hadPositiveBestAtStart).toBe(true);
  });
});
