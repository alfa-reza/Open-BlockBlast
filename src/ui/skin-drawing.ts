import { BLOCK_COLORS, type BlockColorId } from '../core/types';
import type {
  BlockBevelShades,
  SkinBackground,
  SkinBlock,
  SkinBoard,
  SkinCell,
  SkinDefinition,
  SkinDrawingHelpers,
  SkinRect,
  TileGeometry,
} from './skin-api';

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

export function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

export function hexWithAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function shadesFromBase(base: string, depth = 1, highlight = 0.35): BlockBevelShades {
  return {
    faceTop: mixHex(base, '#FFFFFF', 0.05 * depth),
    faceBottom: mixHex(base, '#000000', 0.12 * depth),
    bevelTop: mixHex(base, '#FFFFFF', 0.36 * depth),
    bevelLeft: mixHex(base, '#FFFFFF', 0.2 * depth),
    bevelRight: mixHex(base, '#000000', 0.3 * depth),
    bevelBottom: mixHex(base, '#000000', 0.45 * depth),
    innerHighlight: `rgba(255, 255, 255, ${highlight})`,
    glow: mixHex(base, '#FFFFFF', 0.32),
  };
}

export function blockSet(bases: Record<BlockColorId, string>, depth = 1, highlight = 0.35): Record<BlockColorId, BlockBevelShades> {
  const out = {} as Record<BlockColorId, BlockBevelShades>;
  for (const color of BLOCK_COLORS) out[color] = shadesFromBase(bases[color], depth, highlight);
  return out;
}

export function drawRoundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function noiseFrom(seedText: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) h = Math.imul(h ^ seedText.charCodeAt(i), 16777619);
  let state = h >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function beginTile(ctx: CanvasRenderingContext2D, size: number, cornerRatio: number, backing = true): TileGeometry {
  const gap = Math.max(1, Math.round(size * 0.028));
  const g: TileGeometry = {
    size,
    x0: gap,
    y0: gap,
    w: size - gap * 2,
    h: size - gap * 2,
    radius: Math.max(cornerRatio === 0 ? 0 : 2, size * cornerRatio),
  };
  if (backing) {
    ctx.fillStyle = 'rgba(10, 15, 34, 0.55)';
    drawRoundedRectPath(ctx, g.x0 - gap * 0.5, g.y0 - gap * 0.5, g.w + gap, g.h + gap, size * 0.09);
    ctx.fill();
  }
  ctx.save();
  drawRoundedRectPath(ctx, g.x0, g.y0, g.w, g.h, g.radius);
  ctx.clip();
  return g;
}

export function paintBevelFrame(ctx: CanvasRenderingContext2D, g: TileGeometry, s: BlockBevelShades, bevelRatio: number): void {
  const { x0, y0 } = g;
  const x1 = x0 + g.w;
  const y1 = y0 + g.h;
  const bevel = Math.max(2, Math.round(g.w * bevelRatio));
  const ix0 = x0 + bevel;
  const iy0 = y0 + bevel;
  const ix1 = x1 - bevel;
  const iy1 = y1 - bevel;

  const trap = (color: string, pts: number[][]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fill();
  };
  trap(s.bevelTop, [[x0, y0], [x1, y0], [ix1, iy0], [ix0, iy0]]);
  trap(s.bevelLeft, [[x0, y0], [ix0, iy0], [ix0, iy1], [x0, y1]]);
  trap(s.bevelRight, [[x1, y0], [x1, y1], [ix1, iy1], [ix1, iy0]]);
  trap(s.bevelBottom, [[x0, y1], [ix0, iy1], [ix1, iy1], [x1, y1]]);

  const grad = ctx.createLinearGradient(ix0, iy0, ix0, iy1);
  grad.addColorStop(0, s.faceTop);
  grad.addColorStop(1, s.faceBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(ix0, iy0, ix1 - ix0, iy1 - iy0);

  ctx.strokeStyle = s.innerHighlight;
  ctx.lineWidth = Math.max(1, g.size * 0.025);
  ctx.beginPath();
  ctx.moveTo(ix0 + 0.5, iy1 - 0.5);
  ctx.lineTo(ix0 + 0.5, iy0 + 0.5);
  ctx.lineTo(ix1 - 0.5, iy0 + 0.5);
  ctx.stroke();
}

export function paintFace(ctx: CanvasRenderingContext2D, g: TileGeometry, s: BlockBevelShades): void {
  const grad = ctx.createLinearGradient(g.x0, g.y0, g.x0, g.y0 + g.h);
  grad.addColorStop(0, s.faceTop);
  grad.addColorStop(1, s.faceBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(g.x0, g.y0, g.w, g.h);
}

export function paintInnerShadowRim(ctx: CanvasRenderingContext2D, g: TileGeometry, s: BlockBevelShades, width: number): void {
  ctx.lineWidth = width;
  ctx.strokeStyle = s.bevelBottom;
  ctx.globalAlpha = 0.55;
  drawRoundedRectPath(ctx, g.x0 + width * 0.5, g.y0 + width * 0.5, g.w - width, g.h - width, g.radius);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function drawBeveledBlock(ctx: CanvasRenderingContext2D, size: number, shades: BlockBevelShades, ratio = 0.165): void {
  const g = beginTile(ctx, size, 0.08);
  paintBevelFrame(ctx, g, shades, ratio);
  ctx.restore();
}

export function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, fill: string): void {
  const s = size * 0.5;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.78);
  ctx.bezierCurveTo(x - s * 1.35, y - s * 0.1, x - s * 0.92, y - s * 0.88, x, y - s * 0.34);
  ctx.bezierCurveTo(x + s * 0.92, y - s * 0.88, x + s * 1.35, y - s * 0.1, x, y + s * 0.78);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string, points = 5): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 === 0 ? radius : radius * 0.46;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export const DRAW_HELPERS: SkinDrawingHelpers = Object.freeze({
  roundedRect: drawRoundedRectPath,
  beginTile,
  paintBevelFrame,
  paintFace,
  paintInnerShadowRim,
  drawBeveledBlock,
  drawHeart,
  drawStar,
  mixHex,
  hexWithAlpha,
  noiseFrom,
});

export function createSkinSprite(skin: SkinDefinition, colorId: BlockColorId, pixelSize: number, scale: number, role: 'block' | 'fragment' | 'particle' = 'block'): HTMLCanvasElement {
  const size = Math.max(8, Math.round(pixelSize));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const shades = skin.blocks[colorId];
  const info: SkinBlock = { size, colorId, color: shades.faceTop, shades, scale };
  ctx.save();
  try {
    if (role === 'fragment' && skin.drawFragment) skin.drawFragment(ctx, info, DRAW_HELPERS);
    else if (role === 'particle' && skin.drawParticle) skin.drawParticle(ctx, info, DRAW_HELPERS);
    else skin.drawBlock(ctx, info, DRAW_HELPERS);
  } finally {
    ctx.restore();
  }
  return canvas;
}

export function drawSkinEmptyCell(ctx: CanvasRenderingContext2D, skin: SkinDefinition, cell: SkinCell): void {
  ctx.save();
  try {
    if (skin.drawEmptyCell) skin.drawEmptyCell(ctx, cell, DRAW_HELPERS);
    else {
      ctx.fillStyle = skin.emptyCell;
      drawRoundedRectPath(ctx, cell.x + 1.5, cell.y + 1.5, cell.size - 3, cell.size - 3, 4);
      ctx.fill();
    }
  } finally { ctx.restore(); }
}

export function drawSkinBoardTexture(ctx: CanvasRenderingContext2D, skin: SkinDefinition, rect: SkinBoard): void {
  if (!skin.drawBoardTexture) return;
  ctx.save();
  try { skin.drawBoardTexture(ctx, rect, DRAW_HELPERS); }
  finally { ctx.restore(); }
}

export function drawSkinBoardFrame(ctx: CanvasRenderingContext2D, skin: SkinDefinition, rect: SkinBoard): void {
  ctx.save();
  try {
    if (skin.drawBoardFrame) skin.drawBoardFrame(ctx, rect, DRAW_HELPERS);
    else {
      const { x, y, width: w, height: h } = rect;
      const pad = (w - rect.cellCount * rect.cellSize) / 2;
      ctx.fillStyle = 'rgba(10, 15, 35, 0.38)';
      drawRoundedRectPath(ctx, x, y + 4, w, h, 12);
      ctx.fill();
      ctx.fillStyle = skin.boardOuterFrame;
      drawRoundedRectPath(ctx, x, y, w, h, 12);
      ctx.fill();
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = skin.boardFrameBorder;
      ctx.lineWidth = 1.5;
      drawRoundedRectPath(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, 11.5);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = skin.boardInterior;
      drawRoundedRectPath(ctx, x + pad - 2, y + pad - 2, rect.cellCount * rect.cellSize + 4, rect.cellCount * rect.cellSize + 4, 7);
      ctx.fill();
    }
  }
  finally { ctx.restore(); }
}

export function drawSkinBackground(ctx: CanvasRenderingContext2D, skin: SkinDefinition, rect: SkinRect): void {
  if (!skin.drawBackground) return;
  ctx.save();
  try { skin.drawBackground(ctx, rect, DRAW_HELPERS); }
  finally { ctx.restore(); }
}

export function skinBackgroundCss(skin: SkinDefinition): { backgroundColor: string; backgroundImage: string } {
  const background: SkinBackground = skin.background ?? { kind: 'solid', color: skin.appBg };
  if (background.kind === 'solid') return { backgroundColor: background.color, backgroundImage: 'none' };
  return {
    backgroundColor: skin.appBg,
    backgroundImage: `linear-gradient(${background.angle}deg, ${background.stops.join(', ')})`,
  };
}

export function drawSkinBackgroundBase(ctx: CanvasRenderingContext2D, skin: SkinDefinition, rect: SkinRect): void {
  const background: SkinBackground = skin.background ?? { kind: 'solid', color: skin.appBg };
  if (background.kind === 'solid') {
    ctx.fillStyle = background.color;
  } else {
    const angle = (background.angle * Math.PI) / 180;
    const midX = rect.x + rect.width / 2;
    const midY = rect.y + rect.height / 2;
    const spread = Math.hypot(rect.width, rect.height) / 2;
    const grad = ctx.createLinearGradient(
      midX - Math.sin(angle) * spread, midY + Math.cos(angle) * spread,
      midX + Math.sin(angle) * spread, midY - Math.cos(angle) * spread
    );
    background.stops.forEach((color, i) => grad.addColorStop(i / (background.stops.length - 1), color));
    ctx.fillStyle = grad;
  }
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
}

export const RAINBOW_STOPS = ['#FF5E7E', '#FFB347', '#FFE66D', '#6BF178', '#5CE1FF', '#8A7CFF', '#FF7AD9'] as const;

export function buildGlowSprite(pixelSize: number, color: string): HTMLCanvasElement {
  const size = Math.max(8, Math.round(pixelSize));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.25, hexWithAlpha(color, 0.85));
  grad.addColorStop(1, hexWithAlpha(color, 0));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

export function buildSweepSprite(length: number, thickness: number, color: string | 'rainbow'): HTMLCanvasElement {
  const w = Math.max(16, Math.round(length));
  const h = Math.max(4, Math.round(thickness));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const along = ctx.createLinearGradient(0, 0, w, 0);
  if (color === 'rainbow') {
    RAINBOW_STOPS.forEach((c, i) => along.addColorStop(i / (RAINBOW_STOPS.length - 1), hexWithAlpha(c, 0.75)));
  } else {
    along.addColorStop(0, hexWithAlpha(color, 0));
    along.addColorStop(0.7, hexWithAlpha(color, 0.55));
    along.addColorStop(0.9, hexWithAlpha(mixHex(color, '#FFFFFF', 0.5), 0.9));
    along.addColorStop(1, 'rgba(255,255,255,1)');
  }
  ctx.fillStyle = along;
  ctx.fillRect(0, 0, w, h);
  const across = ctx.createLinearGradient(0, 0, 0, h);
  across.addColorStop(0, 'rgba(255,255,255,0)');
  across.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  across.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, w, h);
  return canvas;
}