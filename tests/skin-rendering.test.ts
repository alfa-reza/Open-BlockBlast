import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmptyBoard } from '../src/core/board';
import { createNewGame } from '../src/core/game';
import { computeStageLayout } from '../src/ui/input';
import { GameCanvasRenderer } from '../src/ui/renderer';
import {
  createSkinSprite, drawSkinBackground, drawSkinBoardFrame, drawSkinBoardTexture,
  drawSkinEmptyCell,
} from '../src/ui/skin-drawing';
import { SKINS_BY_ID } from '../src/ui/skins';

afterEach(() => vi.unstubAllGlobals());

function fakeCanvas() {
  const alpha: number[] = [];
  const ctx = {
    globalAlpha: 1,
    save: vi.fn(() => { alpha.push(ctx.globalAlpha); }),
    restore: vi.fn(() => { ctx.globalAlpha = alpha.pop() ?? 1; }),
    beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), arcTo: vi.fn(), closePath: vi.fn(),
    fill: vi.fn(), stroke: vi.fn(), fillRect: vi.fn(), strokeRect: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  };
  const created: Array<{ width: number; height: number; getContext: () => typeof ctx }> = [];
  vi.stubGlobal('document', {
    createElement: () => {
      const canvas = { width: 0, height: 0, getContext: () => ctx };
      created.push(canvas);
      return canvas;
    },
  });
  return { ctx, created, alpha };
}

describe('Skin drawing pipeline and active sprite cache', () => {
  it('calls a skin custom block/fragment/particle hook with resolved colour and isolates drawing state', () => {
    const { ctx, alpha } = fakeCanvas();
    const blocks = vi.fn((context: CanvasRenderingContext2D) => { context.globalAlpha = 0.2; });
    const fragments = vi.fn((context: CanvasRenderingContext2D) => { context.globalAlpha = 0.4; });
    const particles = vi.fn((context: CanvasRenderingContext2D) => { context.globalAlpha = 0.7; });
    const skin = { ...SKINS_BY_ID.classic, drawBlock: blocks, drawFragment: fragments, drawParticle: particles };
    const sprite = createSkinSprite(skin, 'red', 44, 2);
    expect(sprite.width).toBe(44);
    expect(blocks).toHaveBeenCalledOnce();
    expect(blocks.mock.calls[0][1]).toMatchObject({ colorId: 'red', size: 44, scale: 2, color: skin.blocks.red.faceTop });
    expect(ctx.globalAlpha).toBe(1);
    createSkinSprite(skin, 'green', 44, 2, 'fragment');
    createSkinSprite(skin, 'yellow', 64, 2, 'particle');
    expect(fragments).toHaveBeenCalledOnce();
    expect(particles).toHaveBeenCalledOnce();
    expect(blocks).toHaveBeenCalledOnce();
    expect(alpha).toHaveLength(0);
    expect(ctx.globalAlpha).toBe(1);
  });

  it('uses default fragment drawing and optional-hook fallbacks without changing the game board', () => {
    const { ctx, alpha } = fakeCanvas();
    const blocks = vi.fn();
    const skin = { ...SKINS_BY_ID.classic, drawBlock: blocks };
    const state = createNewGame({ seed: 999 });
    const board = state.board.slice();
    createSkinSprite(skin, 'blue', 32, 1, 'fragment');
    expect(blocks).toHaveBeenCalledOnce();
    drawSkinEmptyCell(ctx as unknown as CanvasRenderingContext2D, skin, { x: 0, y: 0, width: 32, height: 32, size: 32 });
    drawSkinBoardFrame(ctx as unknown as CanvasRenderingContext2D, skin, { x: 0, y: 0, width: 288, height: 288, cellSize: 32, cellCount: 8 });
    drawSkinBoardTexture(ctx as unknown as CanvasRenderingContext2D, skin, { x: 0, y: 0, width: 256, height: 256, cellSize: 32, cellCount: 8 });
    drawSkinBackground(ctx as unknown as CanvasRenderingContext2D, skin, { x: 0, y: 0, width: 300, height: 500 });
    expect(ctx.fill).toHaveBeenCalled();
    expect(ctx.globalAlpha).toBe(1);
    expect(alpha).toHaveLength(0);
    expect(state.board).toEqual(board);
    expect(createEmptyBoard()).toHaveLength(64);
  });

  it('runs optional frame/cell/texture/background hooks and resets state between callbacks', () => {
    const { ctx, alpha } = fakeCanvas();
    const frame = vi.fn((context: CanvasRenderingContext2D) => { context.globalAlpha = 0.11; });
    const cell = vi.fn((context: CanvasRenderingContext2D) => { context.globalAlpha = 0.22; });
    const texture = vi.fn((context: CanvasRenderingContext2D) => { context.globalAlpha = 0.33; });
    const background = vi.fn((context: CanvasRenderingContext2D) => { context.globalAlpha = 0.44; });
    const skin = { ...SKINS_BY_ID.classic, drawBoardFrame: frame, drawEmptyCell: cell, drawBoardTexture: texture, drawBackground: background };
    const board = { x: 0, y: 0, width: 100, height: 100, cellSize: 20, cellCount: 5 };
    drawSkinBoardFrame(ctx as unknown as CanvasRenderingContext2D, skin, board);
    drawSkinEmptyCell(ctx as unknown as CanvasRenderingContext2D, skin, { x: 0, y: 0, width: 20, height: 20, size: 20 });
    drawSkinBoardTexture(ctx as unknown as CanvasRenderingContext2D, skin, board);
    drawSkinBackground(ctx as unknown as CanvasRenderingContext2D, skin, board);
    for (const hook of [frame, cell, texture, background]) expect(hook).toHaveBeenCalledOnce();
    expect(alpha).toHaveLength(0);
    expect(ctx.globalAlpha).toBe(1);
  });

  it('reuses sprites for the active skin, invalidating only on skin, DPR or size changes', () => {
    const { created } = fakeCanvas();
    const renderer = new GameCanvasRenderer();
    const skinA = { ...SKINS_BY_ID.classic, drawBlock: vi.fn(), drawFragment: vi.fn(), drawParticle: vi.fn() };
    const skinB = { ...skinA, id: 'different-skin' };
    const layout = computeStageLayout(390, 680);
    const cache = renderer as unknown as { ensureSprites: (layout: typeof layout, dpr: number, skin: typeof skinA) => void; boardSprites: Map<string, HTMLCanvasElement> };
    cache.ensureSprites(layout, 2, skinA);
    const initialCount = created.length;
    const blueSprite = cache.boardSprites.get('blue');
    expect(initialCount).toBe(28); // 7 each: board, tray, fragment, particle
    cache.ensureSprites(layout, 2, skinA);
    expect(created.length).toBe(initialCount);
    expect(cache.boardSprites.get('blue')).toBe(blueSprite);
    cache.ensureSprites(layout, 2, skinB);
    expect(created.length).toBe(initialCount * 2);
    expect(cache.boardSprites.get('blue')).not.toBe(blueSprite);
    cache.ensureSprites(layout, 1, skinB);
    expect(created.length).toBe(initialCount * 3);
  });
});