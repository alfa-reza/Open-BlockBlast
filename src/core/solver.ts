import type { PieceLike } from './board';
import { cellsSignature } from './shapes';
import { BOARD_SIZE, type Board } from './types';

export type SolvabilityStatus = 'solvable' | 'unsolvable' | 'unknown';

export interface SolvabilityEvaluation {
  readonly status: SolvabilityStatus;
  readonly nodesVisited: number;
}

export interface SolvablePieceInput extends PieceLike {
  readonly shapeId?: string;
}

export const DEFAULT_SOLVER_NODE_BUDGET = 8_000;

const FULL_ROW = 0xff;

interface SolverPiece {
  readonly key: string;
  readonly rows: number;
  readonly cols: number;
  /** One 8-bit column mask per piece row. */
  readonly masks: readonly number[];
}

function toSolverPiece(piece: SolvablePieceInput): SolverPiece {
  const masks = new Array<number>(piece.rows).fill(0);
  for (let i = 0; i < piece.cells.length; i++) {
    const c = piece.cells[i];
    masks[c.row] |= 1 << c.col;
  }
  return {
    key: piece.shapeId ?? cellsSignature(piece.cells),
    rows: piece.rows,
    cols: piece.cols,
    masks,
  };
}

/** Encodes occupancy as 8 row bytes (bit c of byte r = cell (r, c) occupied). */
export function boardToRowMasks(board: Board): Uint8Array {
  const rows = new Uint8Array(BOARD_SIZE);
  for (let r = 0; r < BOARD_SIZE; r++) {
    let mask = 0;
    const base = r * BOARD_SIZE;
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[base + c] !== null) mask |= 1 << c;
    }
    rows[r] = mask;
  }
  return rows;
}

/**
 * Pure bounded search over every distinct piece order and every legal anchor,
 * applying simultaneous row/column clears after each simulated placement.
 *
 * Implementation notes (performance):
 * - Occupancy is 8 row bytes, so fit tests and line detection are a few bit operations.
 * - One scratch board per search depth is preallocated: zero allocation per node.
 * - Clearing placements are explored before quiet ones (they open space soonest).
 * - Dead (occupancy, remaining pieces) states are memoised.
 *
 * If `maxNodes` is exceeded the result is 'unknown': never reported as solvable or unsolvable.
 */
export function evaluateTraySolvability(
  board: Board,
  remainingPieces: readonly SolvablePieceInput[],
  maxNodes: number = DEFAULT_SOLVER_NODE_BUDGET
): SolvabilityEvaluation {
  const n = remainingPieces.length;
  if (n === 0) return { status: 'solvable', nodesVisited: 0 };
  if (maxNodes <= 0) return { status: 'unknown', nodesVisited: 0 };

  const pieces = remainingPieces.map(toSolverPiece);
  const scratch: Uint8Array[] = [];
  for (let d = 0; d <= n; d++) scratch.push(new Uint8Array(BOARD_SIZE));
  scratch[0].set(boardToRowMasks(board));

  // Signature of the multiset of remaining pieces for each subset mask.
  const subsetSignature: string[] = new Array(1 << n);
  for (let mask = 0; mask < 1 << n; mask++) {
    const keys: string[] = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) keys.push(pieces[i].key);
    subsetSignature[mask] = keys.sort().join(',');
  }

  const deadStates = new Set<string>();
  let nodesVisited = 0;

  function fits(rows: Uint8Array, p: SolverPiece, r: number, c: number): boolean {
    for (let i = 0; i < p.rows; i++) {
      if ((rows[r + i] & (p.masks[i] << c)) !== 0) return false;
    }
    return true;
  }

  function search(depth: number, remainingMask: number): SolvabilityStatus {
    if (remainingMask === 0) return 'solvable';
    const cur = scratch[depth];
    const isLastPiece = (remainingMask & (remainingMask - 1)) === 0;

    let memoKey = '';
    if (!isLastPiece) {
      const lo = cur[0] | (cur[1] << 8) | (cur[2] << 16) | (cur[3] << 24);
      const hi = cur[4] | (cur[5] << 8) | (cur[6] << 16) | (cur[7] << 24);
      memoKey = `${lo}:${hi}|${subsetSignature[remainingMask]}`;
      if (deadStates.has(memoKey)) return 'unsolvable';
    }

    const next = scratch[depth + 1];

    for (let i = 0; i < n; i++) {
      if ((remainingMask & (1 << i)) === 0) continue;
      const p = pieces[i];

      // Identical remaining shapes are interchangeable: explore only the first.
      let duplicate = false;
      for (let j = 0; j < i; j++) {
        if (remainingMask & (1 << j) && pieces[j].key === p.key) {
          duplicate = true;
          break;
        }
      }
      if (duplicate) continue;

      const maxR = BOARD_SIZE - p.rows;
      const maxC = BOARD_SIZE - p.cols;

      if (isLastPiece) {
        for (let r = 0; r <= maxR; r++) {
          for (let c = 0; c <= maxC; c++) {
            if (fits(cur, p, r, c)) {
              nodesVisited++;
              return nodesVisited > maxNodes ? 'unknown' : 'solvable';
            }
          }
        }
        return 'unsolvable';
      }

      const restMask = remainingMask & ~(1 << i);

      // Pass 0: placements that clear at least one line. Pass 1: quiet placements.
      for (let pass = 0; pass < 2; pass++) {
        for (let r = 0; r <= maxR; r++) {
          for (let c = 0; c <= maxC; c++) {
            if (!fits(cur, p, r, c)) continue;

            next.set(cur);
            for (let k = 0; k < p.rows; k++) next[r + k] |= p.masks[k] << c;

            let fullCols = FULL_ROW;
            let anyFullRow = false;
            for (let k = 0; k < BOARD_SIZE; k++) {
              fullCols &= next[k];
              if (next[k] === FULL_ROW) anyFullRow = true;
            }
            const clears = anyFullRow || fullCols !== 0;
            if ((pass === 0) !== clears) continue;

            nodesVisited++;
            if (nodesVisited > maxNodes) return 'unknown';

            if (clears) {
              // Rows and columns are resolved from the same post-placement snapshot.
              const keepCols = ~fullCols & FULL_ROW;
              for (let k = 0; k < BOARD_SIZE; k++) {
                next[k] = next[k] === FULL_ROW ? 0 : next[k] & keepCols;
              }
            }

            const result = search(depth + 1, restMask);
            if (result !== 'unsolvable') return result;
          }
        }
      }
    }

    deadStates.add(memoKey);
    return 'unsolvable';
  }

  const status = search(0, (1 << n) - 1);
  return { status, nodesVisited };
}

/**
 * True only when the tray is PROVEN to have a complete placement sequence within budget.
 */
export function canCompleteTray(
  board: Board,
  remainingPieces: readonly SolvablePieceInput[],
  maxNodes: number = DEFAULT_SOLVER_NODE_BUDGET
): boolean {
  return evaluateTraySolvability(board, remainingPieces, maxNodes).status === 'solvable';
}
