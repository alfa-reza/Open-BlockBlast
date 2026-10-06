import { canPlace } from '../core/board';
import {
  BOARD_SIZE,
  type Board,
  type CellCoord,
  type TrayPiece,
  type TrayTuple,
} from '../core/types';
import type { TouchLiftPreset } from '../storage';
import { MOTION, easeStandard, progress } from './motion';

export const SNAP_RADIUS_CELLS = 0.35;
const HYSTERESIS_MARGIN_CELLS = 0.06;

export interface StageRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface StageLayout {
  readonly orientation: 'portrait' | 'landscape';
  readonly stageWidth: number;
  readonly stageHeight: number;
  readonly boardFrame: StageRect;
  readonly boardLeft: number;
  readonly boardTop: number;
  readonly boardSize: number;
  readonly cellSize: number;
  readonly trayCellSize: number;
  readonly slotRects: readonly [StageRect, StageRect, StageRect];
}

export interface ActiveDragState {
  readonly pointerId: number;
  readonly pointerType: string;
  readonly slotIndex: 0 | 1 | 2;
  readonly piece: TrayPiece;
  readonly grabNormX: number; // [0..1] within piece width
  readonly grabNormY: number; // [0..1] within piece height
  readonly startStageX: number;
  readonly startStageY: number;
  stageX: number;
  stageY: number;
  hasMovedBeyondTapSlop: boolean;
  pickupElapsedMs: number;
  snappedAnchor: CellCoord | null;
  isNearBoard: boolean;
}

export interface KeyboardOrTapSelection {
  readonly slotIndex: 0 | 1 | 2;
  cursorAnchor: CellCoord;
  readonly viaKeyboard: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function pointInRect(x: number, y: number, rect: StageRect): boolean {
  return (
    x >= rect.left &&
    x <= rect.left + rect.width &&
    y >= rect.top &&
    y <= rect.top + rect.height
  );
}

/**
 * Computes responsive geometry for both the 8×8 board and the 3-slot piece tray
 * using both available width and height so everything fits comfortably without scrolling.
 */
export function computeStageLayout(
  rawWidth: number,
  rawHeight: number
): StageLayout {
  const stageWidth = Math.max(260, Math.floor(rawWidth));
  const stageHeight = Math.max(280, Math.floor(rawHeight));

  const useLandscape =
    stageWidth > stageHeight * 1.24 && stageHeight < 560 && stageWidth >= 420;

  const framePad = stageWidth < 360 ? 6 : 8;

  if (useLandscape) {
    const horizontalPad = 12;
    const gap = Math.max(14, Math.min(28, Math.floor(stageWidth * 0.03)));
    const trayColWidth = Math.max(
      110,
      Math.min(180, Math.floor(stageWidth * 0.27))
    );
    const maxBoardOuter = Math.min(
      stageHeight - 12,
      stageWidth - horizontalPad * 2 - trayColWidth - gap,
      460
    );
    const cellSize = Math.max(
      22,
      Math.floor((maxBoardOuter - framePad * 2) / BOARD_SIZE)
    );
    const boardSize = cellSize * BOARD_SIZE;
    const boardOuter = boardSize + framePad * 2;

    const totalContentWidth = boardOuter + gap + trayColWidth;
    const startX = Math.floor((stageWidth - totalContentWidth) * 0.5);
    const frameTop = Math.floor((stageHeight - boardOuter) * 0.5);

    const boardFrame: StageRect = {
      left: startX,
      top: frameTop,
      width: boardOuter,
      height: boardOuter,
    };

    const slotHeight = Math.floor(boardOuter / 3);
    const trayLeft = startX + boardOuter + gap;
    const slotRects: [StageRect, StageRect, StageRect] = [0, 1, 2].map((i) => ({
      left: trayLeft,
      top: frameTop + i * slotHeight,
      width: trayColWidth,
      height: slotHeight,
    })) as [StageRect, StageRect, StageRect];

    const trayCellSize = Math.max(
      10,
      Math.floor(
        Math.min(
          cellSize * 0.54,
          (trayColWidth * 0.82) / 5,
          (slotHeight * 0.8) / 5
        )
      )
    );

    return {
      orientation: 'landscape',
      stageWidth,
      stageHeight,
      boardFrame,
      boardLeft: boardFrame.left + framePad,
      boardTop: boardFrame.top + framePad,
      boardSize,
      cellSize,
      trayCellSize,
      slotRects,
    };
  }

  // Portrait / Desktop vertical stack
  const minTrayHeight = stageHeight < 460 ? 78 : 96;
  const targetTrayHeight = clamp(
    Math.floor(stageHeight * 0.22),
    minTrayHeight,
    146
  );
  const verticalGap = clamp(Math.floor(stageHeight * 0.032), 10, 26);

  const maxBoardOuterByWidth = Math.min(Math.floor(stageWidth * 0.92), 456);
  const maxBoardOuterByHeight =
    stageHeight - targetTrayHeight - verticalGap - 10;
  const maxBoardOuter = Math.min(maxBoardOuterByWidth, maxBoardOuterByHeight);

  const cellSize = Math.max(
    22,
    Math.floor((maxBoardOuter - framePad * 2) / BOARD_SIZE)
  );
  const boardSize = cellSize * BOARD_SIZE;
  const boardOuter = boardSize + framePad * 2;

  const actualTrayHeight = clamp(
    stageHeight - boardOuter - verticalGap - 8,
    minTrayHeight,
    152
  );
  const totalStackHeight = boardOuter + verticalGap + actualTrayHeight;
  const frameTop = Math.max(
    4,
    Math.floor((stageHeight - totalStackHeight) * 0.42)
  );
  const frameLeft = Math.floor((stageWidth - boardOuter) * 0.5);

  const boardFrame: StageRect = {
    left: frameLeft,
    top: frameTop,
    width: boardOuter,
    height: boardOuter,
  };

  const trayTop = frameTop + boardOuter + verticalGap;
  const trayWidth = Math.min(stageWidth - 12, Math.max(boardOuter, 280));
  const trayLeft = Math.floor((stageWidth - trayWidth) * 0.5);
  const slotWidth = Math.floor(trayWidth / 3);

  const slotRects: [StageRect, StageRect, StageRect] = [0, 1, 2].map((i) => ({
    left: trayLeft + i * slotWidth,
    top: trayTop,
    width: slotWidth,
    height: actualTrayHeight,
  })) as [StageRect, StageRect, StageRect];

  const trayCellSize = Math.max(
    10,
    Math.floor(
      Math.min(
        cellSize * 0.55,
        (slotWidth * 0.84) / 5,
        (actualTrayHeight * 0.82) / 5
      )
    )
  );

  return {
    orientation: 'portrait',
    stageWidth,
    stageHeight,
    boardFrame,
    boardLeft: boardFrame.left + framePad,
    boardTop: boardFrame.top + framePad,
    boardSize,
    cellSize,
    trayCellSize,
    slotRects,
  };
}

export function getTrayPiecePreviewRect(
  layout: StageLayout,
  slotIndex: 0 | 1 | 2,
  piece: TrayPiece
): StageRect {
  const slot = layout.slotRects[slotIndex];
  const width = piece.cols * layout.trayCellSize;
  const height = piece.rows * layout.trayCellSize;
  return {
    left: slot.left + (slot.width - width) * 0.5,
    top: slot.top + (slot.height - height) * 0.5,
    width,
    height,
  };
}

export function computeTouchLiftPx(
  pointerType: string,
  pieceRows: number,
  cellSize: number,
  preset: TouchLiftPreset
): number {
  if (pointerType === 'mouse') {
    return 0;
  }
  const baseCells =
    preset === 'compact' ? 0.95 : preset === 'high' ? 1.7 : 1.32;
  const tallExtra = Math.max(0, pieceRows - 1) * 0.22;
  return (baseCells + tallExtra) * cellSize;
}

export function computeFloatingPieceTopLeft(
  drag: ActiveDragState,
  layout: StageLayout,
  touchLiftPreset: TouchLiftPreset
): { left: number; top: number; currentCellSize: number } {
  // Only SIZE and LIFT are eased during pickup. The grabbed point stays locked to the
  // pointer on every frame, so the piece never lags behind the finger.
  const eased = easeStandard(progress(drag.pickupElapsedMs, MOTION.pickup));

  const currentCellSize =
    layout.trayCellSize + (layout.cellSize - layout.trayCellSize) * eased;
  const width = drag.piece.cols * currentCellSize;
  const height = drag.piece.rows * currentCellSize;
  const liftPx =
    computeTouchLiftPx(
      drag.pointerType,
      drag.piece.rows,
      layout.cellSize,
      touchLiftPreset
    ) * eased;

  return {
    left: drag.stageX - drag.grabNormX * width,
    top: drag.stageY - drag.grabNormY * height - liftPx,
    currentCellSize,
  };
}

/**
 * Pure magnetic snap resolver:
 * - Maps floating piece top-left to continuous board coordinates `(floatRow, floatCol)`.
 * - Selects a legal anchor only if the floating piece lies inside or within `snapRadius` (0.35 cell)
 *   of that anchor's 1×1 grid cell territory.
 * - Never teleports across the board to distant legal cells.
 * - Uses boundary hysteresis around `previousAnchor` so trembling on an edge does not jitter.
 */
export function resolveSnapAnchor(params: {
  readonly board: Board;
  readonly piece: TrayPiece;
  readonly floatRow: number;
  readonly floatCol: number;
  readonly previousAnchor: CellCoord | null;
  readonly snapRadius?: number;
}): { snappedAnchor: CellCoord | null; isNearBoard: boolean } {
  const {
    board,
    piece,
    floatRow,
    floatCol,
    previousAnchor,
    snapRadius = SNAP_RADIUS_CELLS,
  } = params;

  const maxAnchorRow = BOARD_SIZE - piece.rows;
  const maxAnchorCol = BOARD_SIZE - piece.cols;

  // Check if piece is anywhere near the board
  const isNearBoard =
    floatRow >= -0.85 &&
    floatCol >= -0.85 &&
    floatRow <= maxAnchorRow + 0.85 &&
    floatCol <= maxAnchorCol + 0.85;

  if (!isNearBoard) {
    return { snappedAnchor: null, isNearBoard: false };
  }

  // Boundary hysteresis: retain previous legal anchor while still inside its cell + small margin
  if (
    previousAnchor !== null &&
    canPlace(board, piece, previousAnchor.row, previousAnchor.col)
  ) {
    const dRow = Math.abs(floatRow - previousAnchor.row);
    const dCol = Math.abs(floatCol - previousAnchor.col);
    const edgeDx = Math.max(0, dCol - 0.5);
    const edgeDy = Math.max(0, dRow - 0.5);
    const prevEdgeDist = Math.hypot(edgeDx, edgeDy);

    if (dRow <= 0.5 + HYSTERESIS_MARGIN_CELLS && dCol <= 0.5 + HYSTERESIS_MARGIN_CELLS) {
      return { snappedAnchor: previousAnchor, isNearBoard: true };
    }

    // Also if direct nearest cell is illegal, keep previous if still within snapRadius + hysteresis
    const nearestR = Math.round(floatRow);
    const nearestC = Math.round(floatCol);
    if (
      !canPlace(board, piece, nearestR, nearestC) &&
      prevEdgeDist <= snapRadius + HYSTERESIS_MARGIN_CELLS
    ) {
      return { snappedAnchor: previousAnchor, isNearBoard: true };
    }
  }

  // Check direct cell territory first
  const nearestR = Math.round(floatRow);
  const nearestC = Math.round(floatCol);
  if (
    Math.abs(floatRow - nearestR) <= 0.5 &&
    Math.abs(floatCol - nearestC) <= 0.5 &&
    canPlace(board, piece, nearestR, nearestC)
  ) {
    return {
      snappedAnchor: { row: nearestR, col: nearestC },
      isNearBoard: true,
    };
  }

  // Magnetic search in immediate 3x3 neighborhood within explicit snapRadius from cell edge
  const minR = Math.max(0, Math.floor(floatRow) - 1);
  const maxR = Math.min(maxAnchorRow, Math.ceil(floatRow) + 1);
  const minC = Math.max(0, Math.floor(floatCol) - 1);
  const maxC = Math.min(maxAnchorCol, Math.ceil(floatCol) + 1);

  let bestAnchor: CellCoord | null = null;
  let bestScore = Infinity;

  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      if (!canPlace(board, piece, r, c)) continue;

      const edgeDx = Math.max(0, Math.abs(floatCol - c) - 0.5);
      const edgeDy = Math.max(0, Math.abs(floatRow - r) - 0.5);
      const edgeDist = Math.hypot(edgeDx, edgeDy);

      if (edgeDist <= snapRadius) {
        const centerDist = Math.hypot(floatRow - r, floatCol - c);
        const hysteresisBonus =
          previousAnchor && previousAnchor.row === r && previousAnchor.col === c
            ? -0.05
            : 0;
        const score = centerDist + hysteresisBonus;
        if (score < bestScore) {
          bestScore = score;
          bestAnchor = { row: r, col: c };
        }
      }
    }
  }

  return {
    snappedAnchor: bestAnchor,
    isNearBoard: true,
  };
}

export function findDefaultCursorAnchor(
  board: Board,
  piece: TrayPiece
): CellCoord {
  const centerR = Math.max(0, Math.floor((BOARD_SIZE - piece.rows) / 2));
  const centerC = Math.max(0, Math.floor((BOARD_SIZE - piece.cols) / 2));
  if (canPlace(board, piece, centerR, centerC)) {
    return { row: centerR, col: centerC };
  }
  const maxR = BOARD_SIZE - piece.rows;
  const maxC = BOARD_SIZE - piece.cols;
  for (let r = 0; r <= maxR; r++) {
    for (let c = 0; c <= maxC; c++) {
      if (canPlace(board, piece, r, c)) {
        return { row: r, col: c };
      }
    }
  }
  return { row: centerR, col: centerC };
}

export function hitTestTraySlot(
  layout: StageLayout,
  tray: TrayTuple,
  stageX: number,
  stageY: number
): (0 | 1 | 2) | null {
  for (let i = 0; i < 3; i++) {
    const idx = i as 0 | 1 | 2;
    if (tray[idx] !== null && pointInRect(stageX, stageY, layout.slotRects[idx])) {
      return idx;
    }
  }
  return null;
}

/**
 * Continuous board coordinates of the dragged piece's top-left corner in its settled pose
 * (full board-cell size, full lift). Snapping, the ghost preview and the committed anchor
 * all derive from this one transform.
 */
export function computeDragFloatCoords(
  drag: ActiveDragState,
  layout: StageLayout,
  touchLiftPreset: TouchLiftPreset
): { floatRow: number; floatCol: number } {
  const liftPx = computeTouchLiftPx(
    drag.pointerType,
    drag.piece.rows,
    layout.cellSize,
    touchLiftPreset
  );
  const left = drag.stageX - drag.grabNormX * drag.piece.cols * layout.cellSize;
  const top = drag.stageY - drag.grabNormY * drag.piece.rows * layout.cellSize - liftPx;
  return {
    floatCol: (left - layout.boardLeft) / layout.cellSize,
    floatRow: (top - layout.boardTop) / layout.cellSize,
  };
}
