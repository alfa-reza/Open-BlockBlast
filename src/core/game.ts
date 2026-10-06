import {
  canPlace,
  createEmptyBoard,
  hasAnyMove,
  isBoardEmpty,
  placeAndClear,
} from './board';
import { generateTray, type GeneratorOptions } from './generator';
import { createRngFromSeed } from './rng';
import { calculateMoveScore, resolveComboTransition } from './scoring';
import type {
  GameEvent,
  GameState,
  MoveTransitionResult,
  RngState,
  TrayTuple,
} from './types';

export interface CreateGameOptions {
  readonly seed?: number;
  readonly rng?: RngState;
  readonly bestScore?: number;
  readonly generatorOptions?: GeneratorOptions;
}

/**
 * Starts a fresh run with an empty 8×8 board, score 0, combo 0, and 3 fair pieces.
 * Preserves any existing `bestScore` and tracks whether a positive record existed at start.
 */
export function createNewGame(options: CreateGameOptions = {}): GameState {
  const bestScore = Math.max(0, Math.floor(options.bestScore ?? 0));
  const initialRng =
    options.rng ?? createRngFromSeed(options.seed ?? 0x51f15e2d);
  const emptyBoard = createEmptyBoard();

  const initialDeal = generateTray(emptyBoard, initialRng, {
    ...options.generatorOptions,
    idNamespace: 'm0',
  });

  const isGameOver = !hasAnyMove(emptyBoard, initialDeal.tray);

  return {
    board: emptyBoard,
    tray: initialDeal.tray,
    score: 0,
    bestScore,
    combo: 0,
    comboMissCount: 0,
    isGameOver,
    moveCount: 0,
    linesClearedTotal: 0,
    maxComboThisRun: 0,
    rng: initialDeal.rng,
    hadPositiveBestAtStart: bestScore > 0,
    recordCelebrated: false,
  };
}

/**
 * Pure atomic move transition.
 * If the placement is illegal, slot is empty, or game is already over,
 * returns `accepted: false` with the exact untouched `state` and no events.
 */
export function applyPlacementMove(
  state: GameState,
  slotIndex: 0 | 1 | 2,
  anchorRow: number,
  anchorCol: number,
  generatorOptions?: GeneratorOptions
): MoveTransitionResult {
  if (state.isGameOver) {
    return { accepted: false, state, events: [] };
  }
  if (slotIndex !== 0 && slotIndex !== 1 && slotIndex !== 2) {
    return { accepted: false, state, events: [] };
  }

  const piece = state.tray[slotIndex];
  if (piece === null) {
    return { accepted: false, state, events: [] };
  }

  if (!canPlace(state.board, piece, anchorRow, anchorCol)) {
    return { accepted: false, state, events: [] };
  }

  const placement = placeAndClear(state.board, piece, anchorRow, anchorCol);
  const clearedLines =
    placement.clearedRows.length + placement.clearedCols.length;
  const isAllClear = clearedLines > 0 && isBoardEmpty(placement.board);

  const comboRes = resolveComboTransition(
    state.combo,
    state.comboMissCount,
    clearedLines
  );

  const scoreBreakdown = calculateMoveScore({
    placedCells: piece.cells.length,
    clearedLines,
    updatedCombo: comboRes.combo,
    isAllClear,
  });

  const nextScore = state.score + scoreBreakdown.totalMovePoints;
  const previousBest = state.bestScore;
  const nextBestScore = Math.max(previousBest, nextScore);

  const shouldCelebrateRecord =
    state.hadPositiveBestAtStart &&
    !state.recordCelebrated &&
    nextScore > previousBest;
  const nextRecordCelebrated = state.recordCelebrated || shouldCelebrateRecord;

  const nextMoveCount = state.moveCount + 1;
  const events: GameEvent[] = [];

  events.push({
    type: 'piece_placed',
    slotIndex,
    piece,
    anchor: { row: anchorRow, col: anchorCol },
    placedCoords: placement.placedCoords,
    pointsAdded: scoreBreakdown.totalMovePoints,
    scoreBreakdown,
  });

  if (clearedLines > 0) {
    events.push({
      type: 'lines_cleared',
      rows: placement.clearedRows,
      cols: placement.clearedCols,
      totalLines: clearedLines,
      clearedCells: placement.clearedCells,
      accentColor: piece.color,
    });
  }

  if (comboRes.comboResetFrom !== null) {
    events.push({
      type: 'combo_reset',
      previousCombo: comboRes.comboResetFrom,
    });
  } else if (comboRes.combo > 0) {
    events.push({
      type: 'combo_updated',
      combo: comboRes.combo,
      missCount: comboRes.comboMissCount,
    });
  }

  if (isAllClear) {
    events.push({
      type: 'all_clear',
      bonusPoints: scoreBreakdown.allClearBonus,
    });
  }

  if (shouldCelebrateRecord) {
    events.push({
      type: 'new_record',
      newBestScore: nextBestScore,
      previousBestScore: previousBest,
    });
  }

  let nextTray: TrayTuple = [
    slotIndex === 0 ? null : state.tray[0],
    slotIndex === 1 ? null : state.tray[1],
    slotIndex === 2 ? null : state.tray[2],
  ];
  let nextRng = state.rng;

  if (nextTray[0] === null && nextTray[1] === null && nextTray[2] === null) {
    const deal = generateTray(placement.board, nextRng, {
      ...generatorOptions,
      idNamespace: `m${nextMoveCount}`,
    });
    nextTray = deal.tray;
    nextRng = deal.rng;
    events.push({
      type: 'tray_refilled',
      tray: nextTray,
      usedFallback: deal.usedFallback,
    });
  }

  const nextIsGameOver = !hasAnyMove(placement.board, nextTray);
  if (nextIsGameOver) {
    events.push({
      type: 'game_over',
      finalScore: nextScore,
      bestScore: nextBestScore,
      isNewRecord: state.hadPositiveBestAtStart && nextRecordCelebrated,
    });
  }

  const nextState: GameState = {
    board: placement.board,
    tray: nextTray,
    score: nextScore,
    bestScore: nextBestScore,
    combo: comboRes.combo,
    comboMissCount: comboRes.comboMissCount,
    isGameOver: nextIsGameOver,
    moveCount: nextMoveCount,
    linesClearedTotal: state.linesClearedTotal + clearedLines,
    maxComboThisRun: Math.max(state.maxComboThisRun, comboRes.combo),
    rng: nextRng,
    hadPositiveBestAtStart: state.hadPositiveBestAtStart,
    recordCelebrated: nextRecordCelebrated,
  };

  return {
    accepted: true,
    state: nextState,
    events,
  };
}
