import { defineSkin, blockSet } from '../../src/ui/skin-api';

export default defineSkin({
  id: 'retro',
  name: 'Retro Arcade',
  description: 'Hard pixel edges and arcade primaries.',
  material: 'pixel',
  pixelated: true,
  appBg: '#1E1239',
  boardOuterFrame: '#120A24',
  boardFrameBorder: '#3E2A6E',
  boardInterior: '#180E30',
  emptyCell: '#22143F',
  gridLine: '#140B28',
  hudBest: '#FFD93D',
  sparkle: '#FFFFFF',
  hudText: '#F4F7FF',
  blocks: blockSet({
    blue: '#3FA7FF',
    green: '#4CE04C',
    red: '#FF4F6A',
    yellow: '#FFD93D',
    cyan: '#40E8E0',
    purple: '#B45BFF',
    orange: '#FF8F3F',
  }, 1, 0.4),
  drawBlock(ctx, block, helpers) {
    const { size, shades: s } = block;
    ctx.imageSmoothingEnabled = false;
    const px = Math.max(1, Math.round(size / 10));
    const g = helpers.beginTile(ctx, size, 0, false);
    ctx.fillStyle = s.faceTop;
    ctx.fillRect(g.x0, g.y0, g.w, g.h);
    ctx.fillStyle = s.bevelTop;
    ctx.fillRect(g.x0, g.y0, g.w, px * 1.5);
    ctx.fillRect(g.x0, g.y0, px * 1.5, g.h);
    ctx.fillStyle = s.bevelBottom;
    ctx.fillRect(g.x0, g.y0 + g.h - px * 1.5, g.w, px * 1.5);
    ctx.fillRect(g.x0 + g.w - px * 1.5, g.y0, px * 1.5, g.h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(g.x0 + px * 2, g.y0 + px * 2, px, px);
    ctx.restore();
  },
  drawEmptyCell(ctx, cell) {
    ctx.fillStyle = '#22143F';
    ctx.fillRect(cell.x + 2, cell.y + 2, cell.size - 4, cell.size - 4);
  },
});
