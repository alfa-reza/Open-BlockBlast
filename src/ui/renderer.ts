import { MOTION, bump, easeExit, easeStandard, progress } from './motion';
import {
  canPlace,
  cellIndex,
  hasLegalPlacement,
  predictClearedLines,
} from '../core/board';
import {
  BLOCK_COLORS,
  BOARD_SIZE,
  type BlockColorId,
  type GameState,
  type TrayPiece,
} from '../core/types';
import type { ColorPaletteId, TouchLiftPreset } from '../storage';
import type { EffectsManager } from './effects';
import {
  computeFloatingPieceTopLeft,
  getTrayPiecePreviewRect,
  type ActiveDragState,
  type KeyboardOrTapSelection,
  type StageLayout,
} from './input';

export interface BlockBevelShades {
  readonly faceTop: string;
  readonly faceBottom: string;
  readonly bevelTop: string;
  readonly bevelLeft: string;
  readonly bevelRight: string;
  readonly bevelBottom: string;
  readonly innerHighlight: string;
  readonly glow: string;
}

export interface ThemeColors {
  readonly appBg: string;
  readonly boardOuterFrame: string;
  readonly boardFrameBorder: string;
  readonly boardInterior: string;
  readonly emptyCell: string;
  readonly gridLine: string;
  readonly blocks: Record<BlockColorId, BlockBevelShades>;
}

export const THEME_PALETTES: Record<ColorPaletteId, ThemeColors> = {
  classic: {
    appBg: '#374D85',
    boardOuterFrame: '#192244',
    boardFrameBorder: '#4A63A3',
    boardInterior: '#1E284D',
    emptyCell: '#253159',
    gridLine: '#1A2344',
    blocks: {
      blue: {
        faceTop: '#4F7CFF',
        faceBottom: '#3962E6',
        bevelTop: '#82A6FF',
        bevelLeft: '#6A92FF',
        bevelRight: '#294BC2',
        bevelBottom: '#1E3AA3',
        innerHighlight: 'rgba(255, 255, 255, 0.35)',
        glow: '#7AA2FF',
      },
      cyan: {
        faceTop: '#42C6F5',
        faceBottom: '#26A9DF',
        bevelTop: '#84E1FF',
        bevelLeft: '#64D4FA',
        bevelRight: '#1986B8',
        bevelBottom: '#126B96',
        innerHighlight: 'rgba(255, 255, 255, 0.38)',
        glow: '#7CE0FF',
      },
      green: {
        faceTop: '#44C759',
        faceBottom: '#2EA843',
        bevelTop: '#7EE58E',
        bevelLeft: '#62D875',
        bevelRight: '#218733',
        bevelBottom: '#186B27',
        innerHighlight: 'rgba(255, 255, 255, 0.34)',
        glow: '#75E887',
      },
      yellow: {
        faceTop: '#F5C43D',
        faceBottom: '#E0A81E',
        bevelTop: '#FFE07D',
        bevelLeft: '#FAD35C',
        bevelRight: '#BA8511',
        bevelBottom: '#96680A',
        innerHighlight: 'rgba(255, 255, 255, 0.42)',
        glow: '#FFE17D',
      },
      orange: {
        faceTop: '#F48B29',
        faceBottom: '#DC6E14',
        bevelTop: '#FFB469',
        bevelLeft: '#FA9F46',
        bevelRight: '#B5530A',
        bevelBottom: '#8F3E05',
        innerHighlight: 'rgba(255, 255, 255, 0.36)',
        glow: '#FFB266',
      },
      red: {
        faceTop: '#EB4D4B',
        faceBottom: '#CF3333',
        bevelTop: '#FF8583',
        bevelLeft: '#F56A68',
        bevelRight: '#A62122',
        bevelBottom: '#821718',
        innerHighlight: 'rgba(255, 255, 255, 0.34)',
        glow: '#FF807E',
      },
      purple: {
        faceTop: '#9B65E8',
        faceBottom: '#7E46CF',
        bevelTop: '#C49BFF',
        bevelLeft: '#B080F5',
        bevelRight: '#5E2EA8',
        bevelBottom: '#471F87',
        innerHighlight: 'rgba(255, 255, 255, 0.35)',
        glow: '#C499FF',
      },
    },
  },
  vivid: {
    appBg: '#26355D',
    boardOuterFrame: '#131B36',
    boardFrameBorder: '#5271BA',
    boardInterior: '#182242',
    emptyCell: '#202D54',
    gridLine: '#141D3B',
    blocks: {
      blue: {
        faceTop: '#3B82F6',
        faceBottom: '#2563EB',
        bevelTop: '#93C5FD',
        bevelLeft: '#60A5FA',
        bevelRight: '#1D4ED8',
        bevelBottom: '#1E3A8A',
        innerHighlight: 'rgba(255, 255, 255, 0.42)',
        glow: '#93C5FD',
      },
      cyan: {
        faceTop: '#06B6D4',
        faceBottom: '#0891B2',
        bevelTop: '#67E8F9',
        bevelLeft: '#22D3EE',
        bevelRight: '#0E7490',
        bevelBottom: '#155E75',
        innerHighlight: 'rgba(255, 255, 255, 0.44)',
        glow: '#67E8F9',
      },
      green: {
        faceTop: '#10B981',
        faceBottom: '#059669',
        bevelTop: '#6EE7B7',
        bevelLeft: '#34D399',
        bevelRight: '#047857',
        bevelBottom: '#065F46',
        innerHighlight: 'rgba(255, 255, 255, 0.4)',
        glow: '#6EE7B7',
      },
      yellow: {
        faceTop: '#FACC15',
        faceBottom: '#EAB308',
        bevelTop: '#FEF08A',
        bevelLeft: '#FDE047',
        bevelRight: '#CA8A04',
        bevelBottom: '#854D0E',
        innerHighlight: 'rgba(255, 255, 255, 0.48)',
        glow: '#FEF08A',
      },
      orange: {
        faceTop: '#FB923C',
        faceBottom: '#EA580C',
        bevelTop: '#FDBA74',
        bevelLeft: '#FB923C',
        bevelRight: '#C2410C',
        bevelBottom: '#9A3412',
        innerHighlight: 'rgba(255, 255, 255, 0.42)',
        glow: '#FDBA74',
      },
      red: {
        faceTop: '#F43F5E',
        faceBottom: '#E11D48',
        bevelTop: '#FDA4AF',
        bevelLeft: '#FB7185',
        bevelRight: '#BE123C',
        bevelBottom: '#881337',
        innerHighlight: 'rgba(255, 255, 255, 0.4)',
        glow: '#FDA4AF',
      },
      purple: {
        faceTop: '#A855F7',
        faceBottom: '#7E22CE',
        bevelTop: '#D8B4FE',
        bevelLeft: '#C084FC',
        bevelRight: '#6B21A8',
        bevelBottom: '#4C1D95',
        innerHighlight: 'rgba(255, 255, 255, 0.4)',
        glow: '#D8B4FE',
      },
    },
  },
};

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Renders a crisp 3D beveled jewel/cushion block into an offscreen tile canvas
 * at exact physical pixel size for fast, razor-sharp `drawImage` blitting.
 */
function buildBeveledBlockSprite(
  pixelSize: number,
  shades: BlockBevelShades
): HTMLCanvasElement {
  const size = Math.max(8, Math.round(pixelSize));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const gap = Math.max(1, Math.round(size * 0.028));
  const x0 = gap;
  const y0 = gap;
  const x1 = size - gap;
  const y1 = size - gap;
  const w = x1 - x0;
  const h = y1 - y0;
  const bevel = Math.max(2, Math.round(w * 0.165));

  const ix0 = x0 + bevel;
  const iy0 = y0 + bevel;
  const ix1 = x1 - bevel;
  const iy1 = y1 - bevel;

  // Dark crisp outer backing
  ctx.fillStyle = 'rgba(10, 15, 34, 0.55)';
  drawRoundedRectPath(ctx, x0 - gap * 0.5, y0 - gap * 0.5, w + gap, h + gap, size * 0.09);
  ctx.fill();

  // Clip to rounded block silhouette
  ctx.save();
  drawRoundedRectPath(ctx, x0, y0, w, h, Math.max(2, size * 0.08));
  ctx.clip();

  // Top bevel trapezoid
  ctx.fillStyle = shades.bevelTop;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y0);
  ctx.lineTo(ix1, iy0);
  ctx.lineTo(ix0, iy0);
  ctx.closePath();
  ctx.fill();

  // Left bevel trapezoid
  ctx.fillStyle = shades.bevelLeft;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(ix0, iy0);
  ctx.lineTo(ix0, iy1);
  ctx.lineTo(x0, y1);
  ctx.closePath();
  ctx.fill();

  // Right bevel trapezoid
  ctx.fillStyle = shades.bevelRight;
  ctx.beginPath();
  ctx.moveTo(x1, y0);
  ctx.lineTo(x1, y1);
  ctx.lineTo(ix1, iy1);
  ctx.lineTo(ix1, iy0);
  ctx.closePath();
  ctx.fill();

  // Bottom bevel trapezoid
  ctx.fillStyle = shades.bevelBottom;
  ctx.beginPath();
  ctx.moveTo(x0, y1);
  ctx.lineTo(ix0, iy1);
  ctx.lineTo(ix1, iy1);
  ctx.lineTo(x1, y1);
  ctx.closePath();
  ctx.fill();

  // Raised center face gradient
  const grad = ctx.createLinearGradient(ix0, iy0, ix0, iy1);
  grad.addColorStop(0, shades.faceTop);
  grad.addColorStop(1, shades.faceBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(ix0, iy0, ix1 - ix0, iy1 - iy0);

  // Crisp inner highlight along top & left edge of center face
  ctx.strokeStyle = shades.innerHighlight;
  ctx.lineWidth = Math.max(1, size * 0.025);
  ctx.beginPath();
  ctx.moveTo(ix0 + 0.5, iy1 - 0.5);
  ctx.lineTo(ix0 + 0.5, iy0 + 0.5);
  ctx.lineTo(ix1 - 0.5, iy0 + 0.5);
  ctx.stroke();

  ctx.restore();
  return canvas;
}

export interface RenderFrameParams {
  readonly state: GameState;
  readonly layout: StageLayout;
  readonly drag: ActiveDragState | null;
  readonly selection: KeyboardOrTapSelection | null;
  readonly effects: EffectsManager;
  readonly paletteId: ColorPaletteId;
  readonly touchLift: TouchLiftPreset;
  readonly reducedMotion: boolean;
  readonly nowMs: number;
  /** Upper bound for the backing-store pixel ratio (adaptive quality may lower it). */
  readonly maxDpr: number;
}

export interface RenderFrameResult {
  /** True when this frame contains a time-based pulse and must keep animating. */
  readonly needsNextFrame: boolean;
}

const LAYER_MARGIN = 10;
const FONT_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const CELL_COUNT = BOARD_SIZE * BOARD_SIZE;

/**
 * Single-canvas renderer organised as logical layers (bottom to top):
 *   1. Cached board layer   - frame + 64 empty cells, pre-rendered offscreen, 1 blit per frame
 *   2. Block sprites        - cached bevel tiles blitted for settled cells
 *   3. Interactive layer    - predicted clears, ghost preview, tray, dragged piece
 *   4. Dynamic effects      - settling/clearing cells, sweeps, particles, callouts
 * It is called only from the app's single requestAnimationFrame scheduler.
 */
export class GameCanvasRenderer {
  private spriteKey = '';
  private readonly boardSprites = new Map<BlockColorId, HTMLCanvasElement>();
  private readonly traySprites = new Map<BlockColorId, HTMLCanvasElement>();

  private boardLayer: HTMLCanvasElement | null = null;
  private boardLayerKey = '';

  private readonly popLookup = new Int16Array(CELL_COUNT);

  private fitState: GameState | null = null;
  private fitFlags: [boolean, boolean, boolean] = [true, true, true];

  private predBoard: GameState['board'] | null = null;
  private predKey = '';
  private predLines: { rows: number[]; cols: number[] } = { rows: [], cols: [] };

  private ensureSprites(layout: StageLayout, dpr: number, paletteId: ColorPaletteId): void {
    const key = `${layout.cellSize}|${layout.trayCellSize}|${dpr}|${paletteId}`;
    if (this.spriteKey === key) return;
    this.spriteKey = key;
    const theme = THEME_PALETTES[paletteId];
    for (const color of BLOCK_COLORS) {
      const shades = theme.blocks[color];
      this.boardSprites.set(color, buildBeveledBlockSprite(layout.cellSize * dpr, shades));
      this.traySprites.set(color, buildBeveledBlockSprite(layout.trayCellSize * dpr, shades));
    }
  }

  private ensureBoardLayer(
    layout: StageLayout,
    theme: ThemeColors,
    dpr: number,
    paletteId: ColorPaletteId
  ): HTMLCanvasElement {
    const f = layout.boardFrame;
    const pad = layout.boardLeft - f.left;
    const key = `${f.width}|${layout.cellSize}|${pad}|${dpr}|${paletteId}`;
    if (this.boardLayer && this.boardLayerKey === key) return this.boardLayer;

    const canvas = this.boardLayer ?? document.createElement('canvas');
    canvas.width = Math.round((f.width + LAYER_MARGIN * 2) * dpr);
    canvas.height = Math.round((f.height + LAYER_MARGIN * 2) * dpr);
    this.boardLayer = canvas;
    this.boardLayerKey = key;

    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, f.width + LAYER_MARGIN * 2, f.height + LAYER_MARGIN * 2);

    const ox = LAYER_MARGIN;
    const oy = LAYER_MARGIN;

    ctx.fillStyle = 'rgba(10, 15, 35, 0.38)';
    drawRoundedRectPath(ctx, ox, oy + 4, f.width, f.height, 12);
    ctx.fill();

    ctx.fillStyle = theme.boardOuterFrame;
    drawRoundedRectPath(ctx, ox, oy, f.width, f.height, 12);
    ctx.fill();

    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = theme.boardFrameBorder;
    ctx.lineWidth = 1.5;
    drawRoundedRectPath(ctx, ox + 0.75, oy + 0.75, f.width - 1.5, f.height - 1.5, 11.5);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.fillStyle = theme.boardInterior;
    drawRoundedRectPath(ctx, ox + pad - 2, oy + pad - 2, layout.boardSize + 4, layout.boardSize + 4, 7);
    ctx.fill();

    ctx.fillStyle = theme.emptyCell;
    const cs = layout.cellSize;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        drawRoundedRectPath(ctx, ox + pad + c * cs + 1.5, oy + pad + r * cs + 1.5, cs - 3, cs - 3, 4);
        ctx.fill();
      }
    }
    return canvas;
  }

  private getFitFlags(state: GameState): [boolean, boolean, boolean] {
    if (this.fitState !== state) {
      this.fitState = state;
      this.fitFlags = [0, 1, 2].map((i) => {
        const piece = state.tray[i];
        return piece === null || hasLegalPlacement(state.board, piece);
      }) as [boolean, boolean, boolean];
    }
    return this.fitFlags;
  }

  private getPredictedLines(
    state: GameState,
    piece: TrayPiece,
    row: number,
    col: number
  ): { rows: number[]; cols: number[] } {
    const key = `${piece.instanceId}|${row}|${col}`;
    if (this.predBoard !== state.board || this.predKey !== key) {
      this.predBoard = state.board;
      this.predKey = key;
      this.predLines = predictClearedLines(state.board, piece, row, col);
    }
    return this.predLines;
  }

  public render(canvas: HTMLCanvasElement, params: RenderFrameParams): RenderFrameResult {
    const { state, layout, drag, selection, effects, paletteId, reducedMotion } = params;

    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, params.maxDpr));
    const targetW = Math.round(layout.stageWidth * dpr);
    const targetH = Math.round(layout.stageHeight * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return { needsNextFrame: false };

    this.ensureSprites(layout, dpr, paletteId);
    const theme = THEME_PALETTES[paletteId];
    const layer = this.ensureBoardLayer(layout, theme, dpr, paletteId);
    const cs = layout.cellSize;
    const f = layout.boardFrame;
    let needsNextFrame = false;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, layout.stageWidth, layout.stageHeight);

    // Resolve the placement preview (drag snap target, or tap/keyboard cursor).
    let previewPiece: TrayPiece | null = null;
    let previewRow = 0;
    let previewCol = 0;
    let hasPreview = false;
    let previewLegal = false;
    if (drag !== null) {
      previewPiece = drag.piece;
      if (drag.snappedAnchor !== null) {
        hasPreview = true;
        previewLegal = true;
        previewRow = drag.snappedAnchor.row;
        previewCol = drag.snappedAnchor.col;
      }
    } else if (selection !== null) {
      previewPiece = state.tray[selection.slotIndex];
      if (previewPiece !== null) {
        hasPreview = true;
        previewRow = selection.cursorAnchor.row;
        previewCol = selection.cursorAnchor.col;
        previewLegal = canPlace(state.board, previewPiece, previewRow, previewCol);
      }
    }

    const shake = effects.getShakeOffset(reducedMotion);
    ctx.save();
    ctx.translate(shake.dx, shake.dy);

    // ---- Layer 1: cached board ------------------------------------------------------
    ctx.drawImage(
      layer,
      f.left - LAYER_MARGIN,
      f.top - LAYER_MARGIN,
      f.width + LAYER_MARGIN * 2,
      f.height + LAYER_MARGIN * 2
    );

    // ---- Layer 2: settled block sprites ---------------------------------------------
    const pops = effects.placedPops;
    const hasPops = pops.length > 0;
    if (hasPops) {
      this.popLookup.fill(-1);
      for (let i = 0; i < pops.length; i++) {
        this.popLookup[pops[i].row * BOARD_SIZE + pops[i].col] = i;
      }
    }
    for (let idx = 0; idx < CELL_COUNT; idx++) {
      const color = state.board[idx];
      if (color === null) continue;
      if (hasPops && this.popLookup[idx] >= 0) continue;
      const sprite = this.boardSprites.get(color);
      if (sprite) {
        ctx.drawImage(
          sprite,
          layout.boardLeft + (idx % BOARD_SIZE) * cs,
          layout.boardTop + ((idx / BOARD_SIZE) | 0) * cs,
          cs,
          cs
        );
      }
    }

    // ---- Layer 4a: outgoing cleared cells (never drawn over a newly occupied cell) ---
    for (const out of effects.clearingCells) {
      if (state.board[cellIndex(out.row, out.col)] !== null) continue;
      const sprite = this.boardSprites.get(out.color);
      if (!sprite) continue;
      const x = layout.boardLeft + out.col * cs;
      const y = layout.boardTop + out.row * cs;
      const t = progress(out.elapsedMs - out.delayMs, out.durationMs);
      const exit = easeExit(t);
      const size = reducedMotion ? cs : cs * (1 - exit * 0.8);
      const inset = (cs - size) * 0.5;
      ctx.globalAlpha = 1 - exit;
      ctx.drawImage(sprite, x + inset, y + inset, size, size);
      if (t < 0.45) {
        ctx.globalAlpha = (1 - t / 0.45) * 0.6;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(x + inset + 2, y + inset + 2, Math.max(1, size - 4), Math.max(1, size - 4));
      }
    }
    ctx.globalAlpha = 1;

    // ---- Layer 4b: line sweep beams ---------------------------------------------------
    for (const sweep of effects.lineSweeps) {
      const t = progress(sweep.elapsedMs, sweep.durationMs);
      const inset = reducedMotion ? 0 : easeStandard(t) * cs * 0.25;
      ctx.globalAlpha = (1 - t) * 0.55;
      ctx.fillStyle = theme.blocks[sweep.color].glow;
      if (sweep.axis === 'row') {
        ctx.fillRect(layout.boardLeft, layout.boardTop + sweep.index * cs + inset, layout.boardSize, cs - inset * 2);
      } else {
        ctx.fillRect(layout.boardLeft + sweep.index * cs + inset, layout.boardTop, cs - inset * 2, layout.boardSize);
      }
    }
    ctx.globalAlpha = 1;

    // ---- Layer 4c: freshly placed cells settling from the release point into the grid --
    for (const pop of pops) {
      const color = state.board[cellIndex(pop.row, pop.col)];
      if (color === null) continue;
      const sprite = this.boardSprites.get(color);
      if (!sprite) continue;
      const t = progress(pop.elapsedMs, pop.durationMs);
      const remaining = reducedMotion ? 0 : 1 - easeStandard(t);
      const size = reducedMotion ? cs : cs * (1 + bump(t) * 0.07);
      const inset = (cs - size) * 0.5;
      ctx.drawImage(
        sprite,
        layout.boardLeft + pop.col * cs + pop.fromDx * remaining + inset,
        layout.boardTop + pop.row * cs + pop.fromDy * remaining + inset,
        size,
        size
      );
    }

    // ---- Layer 3a: predicted clears + ghost preview ----------------------------------
    if (previewPiece !== null && hasPreview) {
      if (previewLegal) {
        const lines = this.getPredictedLines(state, previewPiece, previewRow, previewCol);
        if (lines.rows.length > 0 || lines.cols.length > 0) {
          // The highlight only pulses while a pointer is actively dragging. A parked
          // tap/keyboard selection gets a static highlight, so an idle game draws nothing.
          const animatePulse = !reducedMotion && drag !== null;
          const pulse = animatePulse ? 0.5 + 0.5 * Math.sin(params.nowMs * 0.008) : 0.7;
          needsNextFrame = animatePulse;
          ctx.fillStyle = theme.blocks[previewPiece.color].glow;
          ctx.strokeStyle = theme.blocks[previewPiece.color].glow;
          ctx.lineWidth = 2.2;
          for (const r of lines.rows) {
            const y = layout.boardTop + r * cs;
            ctx.globalAlpha = 0.22 + 0.2 * pulse;
            ctx.fillRect(layout.boardLeft, y + 1, layout.boardSize, cs - 2);
            ctx.globalAlpha = 0.65 + 0.3 * pulse;
            ctx.strokeRect(layout.boardLeft + 1, y + 1, layout.boardSize - 2, cs - 2);
          }
          for (const c of lines.cols) {
            const x = layout.boardLeft + c * cs;
            ctx.globalAlpha = 0.22 + 0.2 * pulse;
            ctx.fillRect(x + 1, layout.boardTop, cs - 2, layout.boardSize);
            ctx.globalAlpha = 0.65 + 0.3 * pulse;
            ctx.strokeRect(x + 1, layout.boardTop + 1, cs - 2, layout.boardSize - 2);
          }
          ctx.globalAlpha = 1;
        }
      }
      this.drawGhost(ctx, layout, previewPiece, previewRow, previewCol, previewLegal);
    }

    // ---- Layer 4d: All Clear rim + game-over dim ---------------------------------------
    if (effects.allClearElapsedMs < MOTION.allClear) {
      const t = progress(effects.allClearElapsedMs, MOTION.allClear);
      const grad = ctx.createLinearGradient(f.left, f.top, f.left + f.width, f.top + f.height);
      grad.addColorStop(0, '#FFE07D');
      grad.addColorStop(0.35, '#67E8F9');
      grad.addColorStop(0.7, '#C49BFF');
      grad.addColorStop(1, '#7EE58E');
      ctx.globalAlpha = (1 - easeExit(t)) * (reducedMotion ? 0.5 : 0.85);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 4;
      drawRoundedRectPath(ctx, f.left - 1, f.top - 1, f.width + 2, f.height + 2, 13);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (state.isGameOver) {
      ctx.fillStyle = 'rgba(12, 17, 38, 0.36)';
      ctx.fillRect(layout.boardLeft, layout.boardTop, layout.boardSize, layout.boardSize);
    }
    ctx.restore();

    // ---- Layer 3b: tray, returning piece, dragged piece --------------------------------
    this.drawTray(ctx, params, theme);

    const rt = effects.returnTween;
    if (rt !== null) {
      const e = easeStandard(progress(rt.elapsedMs, rt.durationMs));
      const target = getTrayPiecePreviewRect(layout, rt.slotIndex, rt.piece);
      this.drawFloatingPiece(
        ctx,
        rt.piece,
        rt.fromLeft + (target.left - rt.fromLeft) * e,
        rt.fromTop + (target.top - rt.fromTop) * e,
        rt.fromCellSize + (layout.trayCellSize - rt.fromCellSize) * e,
        1,
        false
      );
    }

    if (drag !== null) {
      const pose = computeFloatingPieceTopLeft(drag, layout, params.touchLift);
      const invalid = drag.isNearBoard && drag.snappedAnchor === null;
      this.drawFloatingPiece(ctx, drag.piece, pose.left, pose.top, pose.currentCellSize, invalid ? 0.74 : 0.96, invalid);
    }

    // ---- Layer 4e: pooled particles + callouts -----------------------------------------
    if (effects.activeParticleCount > 0) {
      for (const p of effects.particles) {
        if (!p.active) continue;
        const t = p.elapsedMs / p.durationMs;
        const cos = Math.cos(p.rotation) * dpr;
        const sin = Math.sin(p.rotation) * dpr;
        ctx.setTransform(cos, sin, -sin, cos, p.x * dpr, p.y * dpr);
        ctx.globalAlpha = 1 - t * t;
        ctx.fillStyle = theme.blocks[p.color].bevelTop;
        ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
    }

    this.drawCallouts(ctx, layout, effects, reducedMotion);
    ctx.globalAlpha = 1;
    return { needsNextFrame };
  }

  private drawGhost(
    ctx: CanvasRenderingContext2D,
    layout: StageLayout,
    piece: TrayPiece,
    anchorRow: number,
    anchorCol: number,
    legal: boolean
  ): void {
    const cs = layout.cellSize;
    const sprite = this.boardSprites.get(piece.color);
    ctx.lineWidth = 2;
    for (const offset of piece.cells) {
      const r = anchorRow + offset.row;
      const c = anchorCol + offset.col;
      if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) continue;
      const x = layout.boardLeft + c * cs;
      const y = layout.boardTop + r * cs;
      if (legal) {
        // Translucent block + solid white outline: validity never relies on colour alone.
        ctx.globalAlpha = 0.44;
        if (sprite) ctx.drawImage(sprite, x, y, cs, cs);
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = '#FFFFFF';
        ctx.strokeRect(x + 3, y + 3, cs - 6, cs - 6);
      } else {
        // Dashed outline + X mark for an illegal tap/keyboard cursor position.
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = '#FFA0A0';
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(x + 3, y + 3, cs - 6, cs - 6);
        ctx.setLineDash([]);
        const arm = cs * 0.16;
        ctx.beginPath();
        ctx.moveTo(x + cs * 0.5 - arm, y + cs * 0.5 - arm);
        ctx.lineTo(x + cs * 0.5 + arm, y + cs * 0.5 + arm);
        ctx.moveTo(x + cs * 0.5 + arm, y + cs * 0.5 - arm);
        ctx.lineTo(x + cs * 0.5 - arm, y + cs * 0.5 + arm);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawTray(ctx: CanvasRenderingContext2D, params: RenderFrameParams, theme: ThemeColors): void {
    const { state, layout, drag, selection, effects, reducedMotion } = params;
    const fits = this.getFitFlags(state);
    const refillScale = reducedMotion
      ? 1
      : 0.72 + 0.28 * easeStandard(progress(effects.trayRefillElapsedMs, MOTION.trayRefill));

    for (let i = 0; i < 3; i++) {
      const slotIdx = i as 0 | 1 | 2;
      const piece = state.tray[slotIdx];
      if (piece === null) continue;
      const slot = layout.slotRects[slotIdx];
      const selected = selection !== null && selection.slotIndex === slotIdx;

      if (selected) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.strokeStyle = 'rgba(255, 208, 90, 0.85)';
        ctx.lineWidth = 2;
        drawRoundedRectPath(ctx, slot.left + 4, slot.top + 4, slot.width - 8, slot.height - 8, 12);
        ctx.fill();
        ctx.stroke();
      }

      if (drag !== null && drag.slotIndex === slotIdx) continue;
      if (effects.returnTween !== null && effects.returnTween.slotIndex === slotIdx) continue;
      const sprite = this.traySprites.get(piece.color);
      if (!sprite) continue;

      const size = layout.trayCellSize * (selected ? 1.08 : refillScale);
      const startX = slot.left + (slot.width - piece.cols * size) * 0.5;
      const startY = slot.top + (slot.height - piece.rows * size) * 0.5;
      const canFit = fits[slotIdx];

      ctx.globalAlpha = canFit ? 0.34 : 0.15;
      ctx.fillStyle = '#0B1024';
      for (const cell of piece.cells) {
        ctx.fillRect(startX + cell.col * size + 1, startY + cell.row * size + 3.5, size - 1, size - 1);
      }
      ctx.globalAlpha = canFit ? 1 : 0.42;
      for (const cell of piece.cells) {
        ctx.drawImage(sprite, startX + cell.col * size, startY + cell.row * size, size, size);
      }

      // Non-colour cue for a piece that currently has no legal position.
      if (!canFit && !state.isGameOver) {
        const bx = slot.left + slot.width * 0.5;
        const by = startY + piece.rows * size + 11;
        if (by + 8 < slot.top + slot.height) {
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = theme.boardOuterFrame;
          ctx.beginPath();
          ctx.arc(bx, by, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(244, 247, 255, 0.7)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(bx - 3, by - 3);
          ctx.lineTo(bx + 3, by + 3);
          ctx.moveTo(bx + 3, by - 3);
          ctx.lineTo(bx - 3, by + 3);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawFloatingPiece(
    ctx: CanvasRenderingContext2D,
    piece: TrayPiece,
    left: number,
    top: number,
    cellSize: number,
    alpha: number,
    invalidOutline: boolean
  ): void {
    const sprite = this.boardSprites.get(piece.color);
    if (!sprite) return;

    ctx.globalAlpha = alpha * 0.36;
    ctx.fillStyle = '#080C1C';
    for (const cell of piece.cells) {
      ctx.fillRect(left + cell.col * cellSize + 2, top + cell.row * cellSize + 8, cellSize - 2, cellSize - 2);
    }
    ctx.globalAlpha = alpha;
    for (const cell of piece.cells) {
      ctx.drawImage(sprite, left + cell.col * cellSize, top + cell.row * cellSize, cellSize, cellSize);
    }
    if (invalidOutline) {
      ctx.strokeStyle = 'rgba(255, 210, 210, 0.9)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      for (const cell of piece.cells) {
        ctx.strokeRect(left + cell.col * cellSize + 2, top + cell.row * cellSize + 2, cellSize - 4, cellSize - 4);
      }
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;
  }

  private drawCallouts(
    ctx: CanvasRenderingContext2D,
    layout: StageLayout,
    effects: EffectsManager,
    reducedMotion: boolean
  ): void {
    if (effects.callouts.length === 0) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    for (const co of effects.callouts) {
      const t = progress(co.elapsedMs, co.durationMs);
      const fade = t > 0.7 ? 1 - easeExit((t - 0.7) / 0.3) : 1;
      const rise = reducedMotion ? 0 : easeStandard(t) * 26;
      const scale = reducedMotion ? 1 : 0.8 + 0.2 * easeStandard(Math.min(1, t / 0.2));
      const x = layout.boardLeft + co.normX * layout.cellSize;
      const y = layout.boardTop + co.normY * layout.cellSize - rise;

      const base =
        co.tone === 'all_clear'
          ? Math.max(20, layout.cellSize * 0.58)
          : co.tone === 'points'
          ? Math.max(15, layout.cellSize * 0.4)
          : Math.max(17, layout.cellSize * 0.48);
      const fontSize = Math.round(base * scale);

      ctx.globalAlpha = Math.max(0, fade);
      ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(15, 21, 46, 0.88)';
      ctx.strokeText(co.text, x, y);
      ctx.fillStyle =
        co.tone === 'all_clear' || co.tone === 'record'
          ? '#FFD05A'
          : co.tone === 'combo'
          ? '#84E1FF'
          : '#F4F7FF';
      ctx.fillText(co.text, x, y);

      if (co.subText) {
        const subSize = Math.max(11, Math.round(fontSize * 0.52));
        ctx.font = `700 ${subSize}px ${FONT_STACK}`;
        ctx.lineWidth = 4;
        ctx.strokeText(co.subText, x, y + fontSize * 0.85);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(co.subText, x, y + fontSize * 0.85);
      }
    }
    ctx.globalAlpha = 1;
  }
}
