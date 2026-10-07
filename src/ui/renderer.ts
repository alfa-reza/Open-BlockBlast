import { canPlace, cellIndex, hasLegalPlacement, predictClearedLines } from '../core/board';
import { BLOCK_COLORS, BOARD_SIZE, type BlockColorId, type GameState, type TrayPiece } from '../core/types';
import type { TouchLiftPreset } from '../storage';
import type { EffectsManager, FloatingCallout, LineSweepEffect } from './effects';
import {
  computeFloatingPieceTopLeft,
  getTrayPiecePreviewRect,
  type ActiveDragState,
  type KeyboardOrTapSelection,
  type StageLayout,
} from './input';
import { MOTION, bump, clamp01, easeExit, easeStandard, progress } from './motion';
import {
  RAINBOW_STOPS,
  THEME_PALETTES,
  createSkinSprite,
  buildGlowSprite,
  buildSweepSprite,
  drawSkinBoardFrame,
  drawSkinBoardTexture,
  drawSkinEmptyCell,
  drawRoundedRectPath,
  getSkin,
  type BlockBevelShades,
  type ColorPaletteId,
  type SkinDefinition,
} from './skins';

export { THEME_PALETTES };
export type { BlockBevelShades };
export type ThemeColors = SkinDefinition;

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
const GLOW_PX = 64;
const GOLD = '#FFD05A';

/**
 * Single-canvas renderer organised as logical layers (bottom to top):
 *   1. Cached board layer   - frame + 64 empty cells, pre-rendered offscreen, 1 blit per frame
 *   2. Block sprites        - cached material tiles blitted for settled cells
 *   3. Board effects        - outgoing cells, light sweeps, settling cells, flares, rims
 *   4. Particles + text     - pooled shards/glints and callouts
 *   5. Interactive layer    - predicted lines, ghost, tray, dragged piece (always on top)
 * It is called only from the app's single requestAnimationFrame scheduler.
 */
export class GameCanvasRenderer {
  private spriteKey = '';
  private readonly boardSprites = new Map<BlockColorId, HTMLCanvasElement>();
  private readonly traySprites = new Map<BlockColorId, HTMLCanvasElement>();
  private readonly fragmentSprites = new Map<BlockColorId, HTMLCanvasElement>();
  private readonly sparkSprites = new Map<BlockColorId, HTMLCanvasElement>();
  private readonly glowSprites = new Map<string, HTMLCanvasElement>();
  private readonly sweepSprites = new Map<string, HTMLCanvasElement>();

  private boardLayer: HTMLCanvasElement | null = null;
  private boardLayerKey = '';

  private readonly popLookup = new Int16Array(CELL_COUNT);

  private fitState: GameState | null = null;
  private fitFlags: [boolean, boolean, boolean] = [true, true, true];

  private predBoard: GameState['board'] | null = null;
  private predKey = '';
  private predLines: { rows: number[]; cols: number[] } = { rows: [], cols: [] };

  /** Only sprites whose inputs changed are rebuilt (skin, cell size or DPR). */
  private ensureSprites(layout: StageLayout, dpr: number, skin: SkinDefinition): void {
    const key = `${layout.cellSize}|${layout.trayCellSize}|${dpr}|${skin.id}`;
    if (this.spriteKey === key) return;
    this.spriteKey = key;
    this.boardSprites.clear();
    this.traySprites.clear();
    this.fragmentSprites.clear();
    this.sparkSprites.clear();
    this.glowSprites.clear();
    this.sweepSprites.clear();
    for (const color of BLOCK_COLORS) {
      const boardSprite = createSkinSprite(skin, color, layout.cellSize * dpr, dpr);
      this.boardSprites.set(color, boardSprite);
      this.traySprites.set(color, createSkinSprite(skin, color, layout.trayCellSize * dpr, dpr));
      this.fragmentSprites.set(color, skin.drawFragment ? createSkinSprite(skin, color, layout.cellSize * dpr, dpr, 'fragment') : boardSprite);
      if (skin.drawParticle) this.sparkSprites.set(color, createSkinSprite(skin, color, 64, dpr, 'particle'));
    }
  }

  private glow(color: string): HTMLCanvasElement {
    let sprite = this.glowSprites.get(color);
    if (!sprite) {
      sprite = buildGlowSprite(GLOW_PX, color);
      this.glowSprites.set(color, sprite);
    }
    return sprite;
  }

  private sweep(color: string, dpr: number): HTMLCanvasElement {
    let sprite = this.sweepSprites.get(color);
    if (!sprite) {
      sprite = buildSweepSprite(256 * dpr, 16 * dpr, color === 'rainbow' ? 'rainbow' : color);
      this.sweepSprites.set(color, sprite);
    }
    return sprite;
  }

  private ensureBoardLayer(layout: StageLayout, skin: SkinDefinition, dpr: number): HTMLCanvasElement {
    const f = layout.boardFrame;
    const pad = layout.boardLeft - f.left;
    const key = `${f.width}|${layout.cellSize}|${pad}|${dpr}|${skin.id}`;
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

    drawSkinBoardFrame(ctx, skin, { x: ox, y: oy, width: f.width, height: f.height, cellCount: BOARD_SIZE, cellSize: layout.cellSize });
    drawSkinBoardTexture(ctx, skin, { x: ox + pad - 2, y: oy + pad - 2, width: layout.boardSize + 4, height: layout.boardSize + 4, cellCount: BOARD_SIZE, cellSize: layout.cellSize });

    const cs = layout.cellSize;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        drawSkinEmptyCell(ctx, skin, { x: ox + pad + c * cs, y: oy + pad + r * cs, width: cs, height: cs, size: cs });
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

  private getPredictedLines(state: GameState, piece: TrayPiece, row: number, col: number): { rows: number[]; cols: number[] } {
    const key = `${piece.instanceId}|${row}|${col}`;
    if (this.predBoard !== state.board || this.predKey !== key) {
      this.predBoard = state.board;
      this.predKey = key;
      this.predLines = predictClearedLines(state.board, piece, row, col);
    }
    return this.predLines;
  }

  public render(canvas: HTMLCanvasElement, params: RenderFrameParams): RenderFrameResult {
    const { state, layout, drag, selection, effects, reducedMotion } = params;
    const skin = getSkin(params.paletteId);

    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, params.maxDpr));
    const targetW = Math.round(layout.stageWidth * dpr);
    const targetH = Math.round(layout.stageHeight * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return { needsNextFrame: false };

    this.ensureSprites(layout, dpr, skin);
    const layer = this.ensureBoardLayer(layout, skin, dpr);
    const cs = layout.cellSize;
    const f = layout.boardFrame;
    let needsNextFrame = false;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = !skin.pixelated;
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
    ctx.drawImage(layer, f.left - LAYER_MARGIN, f.top - LAYER_MARGIN, f.width + LAYER_MARGIN * 2, f.height + LAYER_MARGIN * 2);

    // ---- Layer 2: settled block sprites ---------------------------------------------
    const pops = effects.placedPops;
    const hasPops = pops.length > 0;
    if (hasPops) {
      this.popLookup.fill(-1);
      for (let i = 0; i < pops.length; i++) this.popLookup[pops[i].row * BOARD_SIZE + pops[i].col] = i;
    }
    for (let idx = 0; idx < CELL_COUNT; idx++) {
      const color = state.board[idx];
      if (color === null) continue;
      if (hasPops && this.popLookup[idx] >= 0) continue;
      const sprite = this.boardSprites.get(color);
      if (sprite) ctx.drawImage(sprite, layout.boardLeft + (idx % BOARD_SIZE) * cs, layout.boardTop + ((idx / BOARD_SIZE) | 0) * cs, cs, cs);
    }

    // ---- Layer 3a: outgoing cleared cells: charge flash -> shrink/fade (never over a new block)
    for (const out of effects.clearingCells) {
      if (state.board[cellIndex(out.row, out.col)] !== null) continue;
      const sprite = this.boardSprites.get(out.color);
      if (!sprite) continue;
      const x = layout.boardLeft + out.col * cs;
      const y = layout.boardTop + out.row * cs;
      const local = out.elapsedMs - out.delayMs;
      if (local <= 0) {
        ctx.drawImage(sprite, x, y, cs, cs);
        continue;
      }
      const charge = Math.min(MOTION.clearCharge, out.durationMs * 0.3);
      if (local < charge) {
        // Impact: accent pre-flash while the cell is still whole.
        ctx.drawImage(sprite, x, y, cs, cs);
        ctx.globalAlpha = 0.25 + 0.55 * (local / charge);
        ctx.fillStyle = skin.blocks[out.color].glow;
        ctx.fillRect(x + 1.5, y + 1.5, cs - 3, cs - 3);
        ctx.globalAlpha = 1;
        continue;
      }
      const t = progress(local - charge, out.durationMs - charge);
      const exit = easeExit(t);
      const size = reducedMotion ? cs : cs * (1 - exit * 0.85);
      const inset = (cs - size) * 0.5;
      ctx.globalAlpha = 1 - exit;
      ctx.drawImage(sprite, x + inset, y + inset, size, size);
      if (t < 0.35) {
        ctx.globalAlpha = (1 - t / 0.35) * 0.7;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(x + inset + 2, y + inset + 2, Math.max(1, size - 4), Math.max(1, size - 4));
      }
    }
    ctx.globalAlpha = 1;

    // ---- Layer 3b: directional light sweeps -----------------------------------------
    for (const sw of effects.lineSweeps) this.drawSweep(ctx, layout, sw, skin, dpr, reducedMotion);

    // ---- Layer 3c: freshly placed cells settling from the release point ----------------
    for (const pop of pops) {
      const color = state.board[cellIndex(pop.row, pop.col)];
      if (color === null) continue;
      const sprite = this.boardSprites.get(color);
      if (!sprite) continue;
      const t = progress(pop.elapsedMs, pop.durationMs);
      const remaining = reducedMotion ? 0 : 1 - easeStandard(t);
      const size = reducedMotion ? cs : cs * (1 + bump(t) * 0.07);
      const inset = (cs - size) * 0.5;
      const x = layout.boardLeft + pop.col * cs + pop.fromDx * remaining + inset;
      const y = layout.boardTop + pop.row * cs + pop.fromDy * remaining + inset;
      if (remaining > 0.02) {
        // Contact shadow under the piece while it is still travelling.
        ctx.globalAlpha = 0.3 * remaining;
        ctx.fillStyle = '#05081A';
        ctx.fillRect(layout.boardLeft + pop.col * cs + 2, layout.boardTop + pop.row * cs + 3, cs - 4, cs - 4);
        ctx.globalAlpha = 1;
      }
      ctx.drawImage(sprite, x, y, size, size);
      if (!reducedMotion && t < 0.6) {
        // Crisp accent pulse on contact.
        ctx.globalAlpha = (1 - t / 0.6) * 0.55;
        ctx.strokeStyle = skin.blocks[color].glow;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);
        ctx.globalAlpha = 1;
      }
    }

    // ---- Layer 3d: flares, shock ring, rims, game-over dim ---------------------------
    for (const fl of effects.flares) {
      const t = progress(fl.elapsedMs, fl.durationMs);
      const scale = 0.4 + easeStandard(Math.min(1, t / 0.4)) * 1.0;
      const size = fl.size * cs * scale;
      const x = layout.boardLeft + fl.normX * cs - size / 2;
      const y = layout.boardTop + fl.normY * cs - size / 2;
      const color = fl.color === 'rainbow' ? RAINBOW_STOPS[2] : fl.color === 'gold' ? GOLD : skin.blocks[fl.color].glow;
      ctx.globalAlpha = (1 - easeExit(t)) * 0.9;
      ctx.drawImage(this.glow(color), x, y, size, size);
    }
    ctx.globalAlpha = 1;

    if (effects.shockRingElapsedMs < MOTION.shockRing) {
      // The ring stays inside the board well: clip to the interior.
      ctx.save();
      drawRoundedRectPath(ctx, layout.boardLeft - 2, layout.boardTop - 2, layout.boardSize + 4, layout.boardSize + 4, 7);
      ctx.clip();
      const t = progress(effects.shockRingElapsedMs, MOTION.shockRing);
      const radius = layout.boardSize * (0.05 + easeStandard(t) * 0.72);
      ctx.globalAlpha = (1 - t) * 0.75;
      ctx.lineWidth = Math.max(2, cs * 0.18 * (1 - t) + 1.5);
      ctx.strokeStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(layout.boardLeft + layout.boardSize / 2, layout.boardTop + layout.boardSize / 2, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = Math.max(1, cs * 0.06);
      ctx.strokeStyle = GOLD;
      ctx.globalAlpha = (1 - t) * 0.55;
      ctx.beginPath();
      ctx.arc(layout.boardLeft + layout.boardSize / 2, layout.boardTop + layout.boardSize / 2, radius * 0.86, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    const rimAllClear = effects.allClearElapsedMs < MOTION.allClear;
    const rimCombo = !rimAllClear && effects.comboRimElapsedMs < MOTION.comboTail;
    if (rimAllClear || rimCombo) {
      const t = rimAllClear ? progress(effects.allClearElapsedMs, MOTION.allClear) : progress(effects.comboRimElapsedMs, MOTION.comboTail);
      const grad = ctx.createLinearGradient(f.left, f.top, f.left + f.width, f.top + f.height);
      RAINBOW_STOPS.forEach((c, i) => grad.addColorStop(i / (RAINBOW_STOPS.length - 1), c));
      ctx.globalAlpha = (1 - easeExit(t)) * (reducedMotion ? 0.5 : rimAllClear ? 0.9 : 0.75);
      ctx.strokeStyle = grad;
      ctx.lineWidth = rimAllClear ? 4 : 3;
      drawRoundedRectPath(ctx, f.left - 1, f.top - 1, f.width + 2, f.height + 2, 13);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (state.isGameOver) {
      ctx.fillStyle = 'rgba(12, 17, 38, 0.36)';
      ctx.fillRect(layout.boardLeft, layout.boardTop, layout.boardSize, layout.boardSize);
    }
    ctx.restore();

    // ---- Layer 4: pooled particles + callouts (below the live interaction layer) -------
    this.drawParticles(ctx, effects, skin, dpr);
    this.drawCallouts(ctx, layout, effects, skin, reducedMotion);

    // ---- Layer 5a: predicted clears + ghost preview (always readable above effects) -----
    if (previewPiece !== null && hasPreview) {
      ctx.save();
      ctx.translate(shake.dx, shake.dy);
      if (previewLegal) {
        const lines = this.getPredictedLines(state, previewPiece, previewRow, previewCol);
        if (lines.rows.length > 0 || lines.cols.length > 0) {
          const animatePulse = !reducedMotion && drag !== null;
          const pulse = animatePulse ? 0.5 + 0.5 * Math.sin(params.nowMs * 0.008) : 0.7;
          needsNextFrame = animatePulse;
          const glowHex = skin.blocks[previewPiece.color].glow;
          ctx.fillStyle = glowHex;
          ctx.strokeStyle = glowHex;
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
      ctx.restore();
    }

    // ---- Layer 5b: tray, returning piece, dragged piece --------------------------------
    this.drawTray(ctx, params, skin);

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

    ctx.globalAlpha = 1;
    return { needsNextFrame };
  }

  /**
   * Directional light: a bright narrow core leaves the placement point in both directions
   * and reaches the board edge at `clearSweepEnd`; the coloured glow behind it fades until
   * the logical clear ends. Rainbow sweeps are used only for combo 5+.
   */
  private drawSweep(
    ctx: CanvasRenderingContext2D,
    layout: StageLayout,
    sw: LineSweepEffect,
    skin: SkinDefinition,
    dpr: number,
    reducedMotion: boolean
  ): void {
    const cs = layout.cellSize;
    const t = progress(sw.elapsedMs, sw.durationMs);
    const glowAlpha = (1 - easeExit(t)) * (sw.tier === 3 ? 0.6 : 0.5);
    const glowHex = sw.rainbow ? RAINBOW_STOPS[(sw.index * 2) % RAINBOW_STOPS.length] : skin.blocks[sw.color].glow;
    const thickness = reducedMotion ? cs * 0.5 : cs * (sw.tier === 3 ? 0.95 : 0.7) * (1 - t * 0.4);
    const inset = (cs - thickness) * 0.5;

    ctx.globalAlpha = glowAlpha;
    ctx.fillStyle = glowHex;
    if (sw.axis === 'row') {
      ctx.fillRect(layout.boardLeft, layout.boardTop + sw.index * cs + inset, layout.boardSize, thickness);
    } else {
      ctx.fillRect(layout.boardLeft + sw.index * cs + inset, layout.boardTop, thickness, layout.boardSize);
    }

    if (reducedMotion) {
      ctx.globalAlpha = 1;
      return;
    }

    // Travelling core: from the origin outwards, spanning the board by clearSweepEnd.
    const travel = clamp01(sw.elapsedMs / MOTION.clearSweepEnd);
    const sprite = this.sweep(sw.rainbow ? 'rainbow' : skin.blocks[sw.color].glow, dpr);
    const coreThickness = cs * (sw.tier === 3 ? 0.9 : 0.6);
    const reach = Math.max(sw.origin, BOARD_SIZE - sw.origin) * travel; // cells travelled
    const head = (dir: 1 | -1) => sw.origin + dir * reach;
    const sparkle = this.glow(skin.sparkle);
    const coreAlpha = travel < 1 ? 1 : 1 - easeExit(clamp01((sw.elapsedMs - MOTION.clearSweepEnd) / (sw.durationMs - MOTION.clearSweepEnd)));
    ctx.globalAlpha = coreAlpha;

    for (const dir of [1, -1] as const) {
      const h = Math.max(0, Math.min(BOARD_SIZE, head(dir)));
      const start = Math.max(0, Math.min(BOARD_SIZE, sw.origin));
      const length = Math.abs(h - start) * cs;
      if (length < 1) continue;
      ctx.save();
      if (sw.axis === 'row') {
        const y = layout.boardTop + sw.index * cs + cs * 0.5;
        ctx.translate(layout.boardLeft + start * cs, y);
        if (dir === -1) ctx.scale(-1, 1);
        ctx.drawImage(sprite, 0, -coreThickness / 2, length, coreThickness);
        if (travel < 1) ctx.drawImage(sparkle, length - cs * 0.45, -cs * 0.45, cs * 0.9, cs * 0.9);
      } else {
        const x = layout.boardLeft + sw.index * cs + cs * 0.5;
        ctx.translate(x, layout.boardTop + start * cs);
        ctx.rotate(dir === 1 ? Math.PI / 2 : -Math.PI / 2);
        ctx.drawImage(sprite, 0, -coreThickness / 2, length, coreThickness);
        if (travel < 1) ctx.drawImage(sparkle, length - cs * 0.45, -cs * 0.45, cs * 0.9, cs * 0.9);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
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
        ctx.globalAlpha = 0.44;
        if (sprite) ctx.drawImage(sprite, x, y, cs, cs);
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = '#FFFFFF';
        ctx.strokeRect(x + 3, y + 3, cs - 6, cs - 6);
      } else {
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

  private drawTray(ctx: CanvasRenderingContext2D, params: RenderFrameParams, skin: SkinDefinition): void {
    const { state, layout, drag, selection, effects, reducedMotion } = params;
    const fits = this.getFitFlags(state);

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

      // Staggered refill: each slot pops in 30 ms after the previous, all within trayRefill.
      const stagger = i * 30;
      const refillT = reducedMotion ? 1 : progress(effects.trayRefillElapsedMs - stagger, MOTION.trayRefill - 60);
      const refillScale = 0.72 + 0.28 * easeStandard(refillT);
      const size = layout.trayCellSize * (selected ? 1.08 : refillScale);
      const startX = slot.left + (slot.width - piece.cols * size) * 0.5;
      const startY = slot.top + (slot.height - piece.rows * size) * 0.5;
      const canFit = fits[slotIdx];

      ctx.globalAlpha = (canFit ? 0.34 : 0.15) * refillT;
      ctx.fillStyle = '#0B1024';
      for (const cell of piece.cells) ctx.fillRect(startX + cell.col * size + 1, startY + cell.row * size + 3.5, size - 1, size - 1);
      ctx.globalAlpha = (canFit ? 1 : 0.42) * Math.max(0.15, refillT);
      for (const cell of piece.cells) ctx.drawImage(sprite, startX + cell.col * size, startY + cell.row * size, size, size);

      // Non-colour cue for a piece that currently has no legal position.
      if (!canFit && !state.isGameOver) {
        const bx = slot.left + slot.width * 0.5;
        const by = startY + piece.rows * size + 11;
        if (by + 8 < slot.top + slot.height) {
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = skin.boardOuterFrame;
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
    for (const cell of piece.cells) ctx.fillRect(left + cell.col * cellSize + 2, top + cell.row * cellSize + 8, cellSize - 2, cellSize - 2);
    ctx.globalAlpha = alpha;
    for (const cell of piece.cells) ctx.drawImage(sprite, left + cell.col * cellSize, top + cell.row * cellSize, cellSize, cellSize);
    if (invalidOutline) {
      ctx.strokeStyle = 'rgba(255, 210, 210, 0.9)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      for (const cell of piece.cells) ctx.strokeRect(left + cell.col * cellSize + 2, top + cell.row * cellSize + 2, cellSize - 4, cellSize - 4);
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;
  }

  /** Shards are rotated, tumbling fragments of the cached block sprite; sparks are glow sprites. */
  private drawParticles(ctx: CanvasRenderingContext2D, effects: EffectsManager, skin: SkinDefinition, dpr: number): void {
    if (effects.activeParticleCount === 0) return;
    for (const p of effects.particles) {
      if (!p.active || p.elapsedMs < 0) continue;
      const t = p.elapsedMs / p.durationMs;
      const alpha = t < 0.6 ? 1 : 1 - easeExit((t - 0.6) / 0.4);
      const half = p.size * 0.5;
      if (p.kind === 'spark') {
        const sprite = this.sparkSprites.get(p.color) ?? this.glow(skin.blocks[p.color].glow);
        ctx.globalAlpha = alpha * 0.95;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const s = p.size * (1 + 0.3 * Math.sin(p.elapsedMs * 0.03));
        ctx.drawImage(sprite, p.x - s / 2, p.y - s / 2, s, s);
        continue;
      }
      const sprite = this.fragmentSprites.get(p.color);
      if (!sprite) continue;
      const cos = Math.cos(p.rotation);
      const sin = Math.sin(p.rotation);
      // Fake 3D tumble: squash one axis with a cosine so bevel highlights appear to catch light.
      const squash = p.tumble > 0 ? 0.35 + 0.65 * Math.abs(Math.cos(p.elapsedMs * 0.001 * p.tumble)) : 1;
      ctx.setTransform(cos * dpr, sin * dpr, -sin * squash * dpr, cos * squash * dpr, p.x * dpr, p.y * dpr);
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, -half, -half, p.size, p.size);
      if (p.tumble > 0 && squash > 0.9) {
        ctx.globalAlpha = alpha * 0.5;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-half, -half, p.size, p.size * 0.18);
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
  }

  private calloutFill(ctx: CanvasRenderingContext2D, co: FloatingCallout, x: number, y: number, fontSize: number): string | CanvasGradient {
    if (co.tone === 'all_clear' || co.tone === 'record') return GOLD;
    if (co.tone === 'praise' && co.comboLevel >= 10) {
      // Distinct text gradient for combo 10+ (one gradient per headline per frame).
      const g = ctx.createLinearGradient(x - fontSize * 2.5, y, x + fontSize * 2.5, y);
      RAINBOW_STOPS.forEach((c, i) => g.addColorStop(i / (RAINBOW_STOPS.length - 1), c));
      return g;
    }
    if (co.tone === 'praise') return '#FFE27A';
    if (co.tone === 'combo') return '#84E1FF';
    if (co.tone === 'clear') return '#F4F7FF';
    return '#F4F7FF';
  }

  private drawCallouts(ctx: CanvasRenderingContext2D, layout: StageLayout, effects: EffectsManager, skin: SkinDefinition, reducedMotion: boolean): void {
    if (effects.callouts.length === 0) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const outline = 'rgba(15, 21, 46, 0.88)';

    for (const co of effects.callouts) {
      const t = progress(co.elapsedMs, co.durationMs);
      const fade = t > 0.7 ? 1 - easeExit((t - 0.7) / 0.3) : 1;
      const rise = reducedMotion ? 0 : easeStandard(t) * (co.kind === 'points' ? 26 : 14);
      const x = layout.boardLeft + co.normX * layout.cellSize;
      const y = layout.boardTop + co.normY * layout.cellSize - rise;

      // Counter pop 0.75 -> 1.10 -> 1 over comboCounter; other headlines ease in 0.8 -> 1.
      let scale = 1;
      if (!reducedMotion) {
        const k = clamp01(co.elapsedMs / MOTION.comboCounter);
        if (co.counter > 0) scale = k < 0.6 ? 0.75 + (1.1 - 0.75) * easeStandard(k / 0.6) : 1.1 - 0.1 * easeStandard((k - 0.6) / 0.4);
        else scale = 0.8 + 0.2 * easeStandard(k);
      }

      const base =
        co.tone === 'all_clear'
          ? Math.max(22, layout.cellSize * 0.62)
          : co.tone === 'praise'
          ? Math.max(20, layout.cellSize * 0.56)
          : co.kind === 'points'
          ? Math.max(15, layout.cellSize * 0.4)
          : Math.max(17, layout.cellSize * 0.5);
      const fontSize = Math.round(base * scale);

      ctx.globalAlpha = Math.max(0, fade);
      if (co.kind === 'headline' && co.tone !== 'combo') {
        // Soft glow pad behind strong headlines keeps them legible on any skin.
        const glowColor = co.tone === 'all_clear' || co.tone === 'record' ? GOLD : skin.blocks[effects.lastAccent].glow;
        ctx.globalAlpha = Math.max(0, fade) * 0.55;
        ctx.drawImage(this.glow(glowColor), x - fontSize * 3.2, y - fontSize * 1.1, fontSize * 6.4, fontSize * 2.2);
        ctx.globalAlpha = Math.max(0, fade);
      }

      ctx.font = `900 ${fontSize}px ${FONT_STACK}`;
      ctx.lineWidth = Math.max(4, fontSize * 0.18);
      ctx.strokeStyle = outline;
      ctx.strokeText(co.text, x, y);
      ctx.fillStyle = this.calloutFill(ctx, co, x, y, fontSize);
      ctx.fillText(co.text, x, y);

      if (co.subText) {
        const subSize = Math.max(12, Math.round(fontSize * 0.5));
        ctx.font = `800 ${subSize}px ${FONT_STACK}`;
        ctx.lineWidth = Math.max(3, subSize * 0.2);
        ctx.strokeText(co.subText, x, y + fontSize * 0.82);
        ctx.fillStyle = co.tone === 'all_clear' ? '#FFFFFF' : '#FFE27A';
        ctx.fillText(co.subText, x, y + fontSize * 0.82);
      }

      // "+1" trail for actual combo increments: rises and fades from the counter.
      if (co.counter > 0 && co.tone === 'combo' && !reducedMotion) {
        const k = clamp01((co.elapsedMs - 60) / 340);
        if (k > 0 && k < 1) {
          const trailSize = Math.max(12, Math.round(fontSize * 0.55));
          ctx.globalAlpha = Math.max(0, fade) * (1 - k);
          ctx.font = `900 ${trailSize}px ${FONT_STACK}`;
          ctx.lineWidth = 3;
          const tx = x + fontSize * 2.1;
          const ty = y - trailSize * 0.4 - k * 22;
          ctx.strokeText('+1', tx, ty);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('+1', tx, ty);
        }
      }
    }
    ctx.globalAlpha = 1;
  }
}

