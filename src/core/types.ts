/**
 * Pure domain types for Open Block Blast.
 * Independent of DOM, Canvas, React, Web Audio, localStorage, and platform bridges.
 */

export const BOARD_SIZE = 8 as const;
export const BOARD_CELL_COUNT = 64 as const;
export const TRAY_SIZE = 3 as const;

export const BLOCK_COLORS = [
  'blue',
  'green',
  'red',
  'yellow',
  'cyan',
  'purple',
  'orange',
] as const;

export type BlockColorId = (typeof BLOCK_COLORS)[number];

export type ShapeFamilyId =
  | 'monomino'
  | 'domino'
  | 'line_3_5'
  | 'square_2'
  | 'square_3'
  | 'rect_2x3'
  | 'corner_small'
  | 'tetromino_lj'
  | 'tetromino_t'
  | 'tetromino_sz'
  | 'corner_large';

export interface CellCoord {
  readonly row: number;
  readonly col: number;
}

export interface ShapeDefinition {
  readonly id: string;
  readonly name: string;
  readonly family: ShapeFamilyId;
  readonly cells: readonly CellCoord[];
  readonly rows: number;
  readonly cols: number;
  readonly defaultColor: BlockColorId;
}

export interface TrayPiece {
  readonly instanceId: string;
  readonly shapeId: string;
  readonly color: BlockColorId;
  readonly cells: readonly CellCoord[];
  readonly rows: number;
  readonly cols: number;
}

export type TraySlot = TrayPiece | null;
export type TrayTuple = readonly [TraySlot, TraySlot, TraySlot];

export type BoardCell = BlockColorId | null;
export type Board = readonly BoardCell[];

/**
 * 128-bit SFC32 PRNG state (four unsigned 32-bit integers).
 * Serializable, fast, deterministic across platforms.
 */
export interface RngState {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
}

export interface ClearedCellSnapshot {
  readonly row: number;
  readonly col: number;
  readonly color: BlockColorId;
}

export interface MoveScoreBreakdown {
  readonly placedCells: number;
  readonly clearedLines: number;
  readonly placementPoints: number;
  readonly linePoints: number;
  readonly multiLineBonus: number;
  readonly comboBonus: number;
  readonly allClearBonus: number;
  readonly totalMovePoints: number;
}

export type GameEvent =
  | {
      readonly type: 'piece_placed';
      readonly slotIndex: 0 | 1 | 2;
      readonly piece: TrayPiece;
      readonly anchor: CellCoord;
      readonly placedCoords: readonly CellCoord[];
      readonly pointsAdded: number;
      readonly scoreBreakdown: MoveScoreBreakdown;
    }
  | {
      readonly type: 'lines_cleared';
      readonly rows: readonly number[];
      readonly cols: readonly number[];
      readonly totalLines: number;
      readonly clearedCells: readonly ClearedCellSnapshot[];
      readonly accentColor: BlockColorId;
    }
  | {
      readonly type: 'combo_updated';
      readonly combo: number;
      readonly missCount: number;
    }
  | {
      readonly type: 'combo_reset';
      readonly previousCombo: number;
    }
  | {
      readonly type: 'all_clear';
      readonly bonusPoints: number;
    }
  | {
      readonly type: 'tray_refilled';
      readonly tray: TrayTuple;
      readonly usedFallback: boolean;
    }
  | {
      readonly type: 'new_record';
      readonly newBestScore: number;
      readonly previousBestScore: number;
    }
  | {
      readonly type: 'game_over';
      readonly finalScore: number;
      readonly bestScore: number;
      readonly isNewRecord: boolean;
    };

export interface GameState {
  readonly board: Board;
  readonly tray: TrayTuple;
  readonly score: number;
  readonly bestScore: number;
  readonly combo: number;
  readonly comboMissCount: number;
  readonly isGameOver: boolean;
  readonly moveCount: number;
  readonly linesClearedTotal: number;
  readonly maxComboThisRun: number;
  readonly rng: RngState;
  readonly hadPositiveBestAtStart: boolean;
  readonly recordCelebrated: boolean;
}

export interface MoveTransitionResult {
  readonly accepted: boolean;
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}
