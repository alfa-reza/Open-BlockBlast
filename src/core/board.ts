import {
  BOARD_CELL_COUNT,
  BOARD_SIZE,
  type BlockColorId,
  type Board,
  type BoardCell,
  type CellCoord,
  type ClearedCellSnapshot,
  type TrayTuple,
} from './types';

export interface PieceLike {
  readonly cells: readonly CellCoord[];
  readonly rows: number;
  readonly cols: number;
}

export interface PlaceAndClearResult {
  readonly board: Board;
  readonly placedCoords: readonly CellCoord[];
  readonly clearedRows: readonly number[];
  readonly clearedCols: readonly number[];
  readonly clearedCells: readonly ClearedCellSnapshot[];
}

export function createEmptyBoard(): Board {
  return new Array<BoardCell>(BOARD_CELL_COUNT).fill(null);
}

export function cellIndex(row: number, col: number): number {
  return row * BOARD_SIZE + col;
}

export function isInsideBoard(row: number, col: number): boolean {
  return (
    Number.isInteger(row) &&
    Number.isInteger(col) &&
    row >= 0 &&
    row < BOARD_SIZE &&
    col >= 0 &&
    col < BOARD_SIZE
  );
}

export function isBoardEmpty(board: Board): boolean {
  for (let i = 0; i < BOARD_CELL_COUNT; i++) {
    if (board[i] !== null) return false;
  }
  return true;
}

export function countOccupiedCells(board: Board): number {
  let count = 0;
  for (let i = 0; i < BOARD_CELL_COUNT; i++) {
    if (board[i] !== null) count++;
  }
  return count;
}

/**
 * Checks whether all occupied offsets of a piece lie inside the 8×8 board
 * and target currently empty cells. Empty bounding-box holes are ignored.
 */
export function canPlace(
  board: Board,
  piece: PieceLike,
  anchorRow: number,
  anchorCol: number
): boolean {
  if (!Number.isInteger(anchorRow) || !Number.isInteger(anchorCol)) {
    return false;
  }
  if (
    anchorRow < 0 ||
    anchorCol < 0 ||
    anchorRow + piece.rows > BOARD_SIZE ||
    anchorCol + piece.cols > BOARD_SIZE
  ) {
    return false;
  }
  for (let i = 0; i < piece.cells.length; i++) {
    const offset = piece.cells[i];
    const r = anchorRow + offset.row;
    const c = anchorCol + offset.col;
    if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) {
      return false;
    }
    if (board[r * BOARD_SIZE + c] !== null) {
      return false;
    }
  }
  return true;
}

export function hasLegalPlacement(board: Board, piece: PieceLike): boolean {
  const maxRow = BOARD_SIZE - piece.rows;
  const maxCol = BOARD_SIZE - piece.cols;
  for (let r = 0; r <= maxRow; r++) {
    for (let c = 0; c <= maxCol; c++) {
      if (canPlace(board, piece, r, c)) {
        return true;
      }
    }
  }
  return false;
}

export function listLegalAnchors(
  board: Board,
  piece: PieceLike
): CellCoord[] {
  const anchors: CellCoord[] = [];
  const maxRow = BOARD_SIZE - piece.rows;
  const maxCol = BOARD_SIZE - piece.cols;
  for (let r = 0; r <= maxRow; r++) {
    for (let c = 0; c <= maxCol; c++) {
      if (canPlace(board, piece, r, c)) {
        anchors.push({ row: r, col: c });
      }
    }
  }
  return anchors;
}

export function hasAnyMove(board: Board, tray: TrayTuple): boolean {
  for (let i = 0; i < tray.length; i++) {
    const slot = tray[i];
    if (slot !== null && hasLegalPlacement(board, slot)) {
      return true;
    }
  }
  return false;
}

export function findCompletedLines(board: Board): {
  rows: number[];
  cols: number[];
} {
  const rows: number[] = [];
  const cols: number[] = [];

  for (let r = 0; r < BOARD_SIZE; r++) {
    let full = true;
    const rowOffset = r * BOARD_SIZE;
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[rowOffset + c] === null) {
        full = false;
        break;
      }
    }
    if (full) rows.push(r);
  }

  for (let c = 0; c < BOARD_SIZE; c++) {
    let full = true;
    for (let r = 0; r < BOARD_SIZE; r++) {
      if (board[r * BOARD_SIZE + c] === null) {
        full = false;
        break;
      }
    }
    if (full) cols.push(c);
  }

  return { rows, cols };
}

/**
 * Pure prediction of which rows and columns would complete if `piece` were placed
 * at `(anchorRow, anchorCol)`. Uses the exact same simultaneous snapshot rule as `placeAndClear`.
 */
export function predictClearedLines(
  board: Board,
  piece: PieceLike,
  anchorRow: number,
  anchorCol: number
): { rows: number[]; cols: number[] } {
  if (!canPlace(board, piece, anchorRow, anchorCol)) {
    return { rows: [], cols: [] };
  }
  const sim = board.slice();
  for (let i = 0; i < piece.cells.length; i++) {
    const offset = piece.cells[i];
    sim[(anchorRow + offset.row) * BOARD_SIZE + (anchorCol + offset.col)] = 'blue';
  }
  return findCompletedLines(sim);
}

/**
 * Atomically places a piece onto a copy of `board` and clears all completed
 * horizontal rows and vertical columns simultaneously from the post-placement snapshot.
 * Throws if the placement is illegal (callers should validate via `canPlace`).
 */
export function placeAndClear(
  board: Board,
  piece: PieceLike & { readonly color: BlockColorId },
  anchorRow: number,
  anchorCol: number
): PlaceAndClearResult {
  if (!canPlace(board, piece, anchorRow, anchorCol)) {
    throw new Error(`Illegal placement at (${anchorRow}, ${anchorCol})`);
  }

  const next = board.slice();
  const placedCoords: CellCoord[] = [];

  for (let i = 0; i < piece.cells.length; i++) {
    const offset = piece.cells[i];
    const r = anchorRow + offset.row;
    const c = anchorCol + offset.col;
    next[r * BOARD_SIZE + c] = piece.color;
    placedCoords.push({ row: r, col: c });
  }

  const { rows: clearedRows, cols: clearedCols } = findCompletedLines(next);
  const clearedCells: ClearedCellSnapshot[] = [];

  if (clearedRows.length > 0 || clearedCols.length > 0) {
    const rowSet = new Set(clearedRows);
    const colSet = new Set(clearedCols);

    for (let r = 0; r < BOARD_SIZE; r++) {
      const clearWholeRow = rowSet.has(r);
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (clearWholeRow || colSet.has(c)) {
          const idx = r * BOARD_SIZE + c;
          const color = next[idx];
          if (color !== null) {
            clearedCells.push({ row: r, col: c, color });
            next[idx] = null;
          }
        }
      }
    }
  }

  return {
    board: next,
    placedCoords,
    clearedRows,
    clearedCols,
    clearedCells,
  };
}
