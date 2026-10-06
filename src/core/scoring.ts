import type { MoveScoreBreakdown } from './types';

export const SCORING_CONSTANTS = {
  LINE_BASE_POINTS: 10,
  MULTI_LINE_FACTOR: 5,
  COMBO_FACTOR: 10,
  ALL_CLEAR_BONUS: 300,
  /**
   * Number of placements allowed after a clear in which to clear again.
   * Two non-clearing moves retain the combo; the third non-clearing move resets it.
   */
  COMBO_RETENTION_WINDOW: 3,
} as const;

export interface ComboTransitionResult {
  readonly combo: number;
  readonly comboMissCount: number;
  readonly comboResetFrom: number | null;
}

/**
 * Pure combo retention update per PRD Section 6.2:
 * - Clearing >= 1 line increments combo by 1 and resets missCount to 0.
 * - A non-clearing placement when combo > 0 increments missCount; on reaching 3,
 *   combo resets to 0 and missCount resets to 0.
 * - When combo === 0, non-clearing placements leave combo and missCount at 0.
 */
export function resolveComboTransition(
  currentCombo: number,
  currentMissCount: number,
  clearedLines: number
): ComboTransitionResult {
  if (clearedLines > 0) {
    return {
      combo: currentCombo + 1,
      comboMissCount: 0,
      comboResetFrom: null,
    };
  }

  if (currentCombo <= 0) {
    return {
      combo: 0,
      comboMissCount: 0,
      comboResetFrom: null,
    };
  }

  const nextMiss = currentMissCount + 1;
  if (nextMiss >= SCORING_CONSTANTS.COMBO_RETENTION_WINDOW) {
    return {
      combo: 0,
      comboMissCount: 0,
      comboResetFrom: currentCombo,
    };
  }

  return {
    combo: currentCombo,
    comboMissCount: nextMiss,
    comboResetFrom: null,
  };
}

/**
 * Pure scoring calculation per PRD Section 6.1:
 *   placementPoints = placedCells
 *   linePoints      = 10 * L
 *   multiLineBonus  = 5 * L * (L - 1)
 *   comboBonus      = 10 * L * max(0, C - 1) if L > 0 else 0
 *   allClearBonus   = 300 if L > 0 and isAllClear else 0
 */
export function calculateMoveScore(params: {
  readonly placedCells: number;
  readonly clearedLines: number;
  readonly updatedCombo: number;
  readonly isAllClear: boolean;
}): MoveScoreBreakdown {
  const { placedCells, clearedLines: L, updatedCombo: C, isAllClear } = params;

  const placementPoints = placedCells;
  const linePoints = SCORING_CONSTANTS.LINE_BASE_POINTS * L;
  const multiLineBonus = SCORING_CONSTANTS.MULTI_LINE_FACTOR * L * Math.max(0, L - 1);
  const comboBonus =
    L > 0 ? SCORING_CONSTANTS.COMBO_FACTOR * L * Math.max(0, C - 1) : 0;
  const allClearBonus =
    L > 0 && isAllClear ? SCORING_CONSTANTS.ALL_CLEAR_BONUS : 0;

  const totalMovePoints =
    placementPoints + linePoints + multiLineBonus + comboBonus + allClearBonus;

  return {
    placedCells,
    clearedLines: L,
    placementPoints,
    linePoints,
    multiLineBonus,
    comboBonus,
    allClearBonus,
    totalMovePoints,
  };
}
