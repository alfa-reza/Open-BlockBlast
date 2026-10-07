import { blockSet, defineSkin, type SkinBlock, type SkinDrawingHelpers } from '../../src/ui/skin-api';

function ceramicHeart(ctx: CanvasRenderingContext2D, block: SkinBlock, h: SkinDrawingHelpers): void {
  const { size, shades } = block;
  const tile = h.beginTile(ctx, size, 0.22);
  h.paintBevelFrame(ctx, tile, shades, 0.12);
  const sheen = ctx.createLinearGradient(0, tile.y0, 0, tile.y0 + size * 0.8);
  sheen.addColorStop(0, 'rgba(255,255,255,0.54)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(tile.x0, tile.y0, tile.w, tile.h * 0.75);
  // Two offset hearts create a restrained embossed relief, legible at tray size.
  h.drawHeart(ctx, size * 0.5, size * 0.53 + Math.max(1, size * 0.035), size * 0.37, h.hexWithAlpha(shades.bevelBottom, 0.52));
  h.drawHeart(ctx, size * 0.5, size * 0.49, size * 0.37, h.mixHex(shades.faceTop, '#FFF7F5', 0.66));
  ctx.restore();
}

export default defineSkin({
  id: 'lovely-hearts',
  name: 'Lovely Hearts',
  description: 'Embossed hearts on blush and cream ceramic.',
  material: 'embossed ceramic',
  appBg: '#995C73',
  background: { kind: 'linear', angle: 152, stops: ['#B47589', '#945B75', '#78465F'] },
  boardOuterFrame: '#59394A',
  boardFrameBorder: '#E7BBC4',
  boardInterior: '#4E3444',
  emptyCell: '#674756',
  gridLine: '#4E3444',
  hudText: '#FFF7F2',
  hudBest: '#FFE3AC',
  sparkle: '#FFE7EA',
  blocks: blockSet({
    blue: '#EEE0C7', green: '#F2AFC0', red: '#A75671', yellow: '#F5DDAA',
    cyan: '#DB9FB3', purple: '#BB97BC', orange: '#D29386',
  }, 0.7, 0.47),
  drawBlock(ctx, block, helpers) {
    ceramicHeart(ctx, block, helpers);
  },
  drawFragment(ctx, block, helpers) {
    ceramicHeart(ctx, block, helpers);
  },
  drawBackground(ctx, rect, helpers) {
    ctx.globalAlpha = 0.085;
    for (let i = 0; i < 12; i++) {
      const x = rect.x + rect.width * ((i * 7 % 13) + 0.5) / 13;
      const y = rect.y + rect.height * ((i * 5 % 17) + 0.5) / 17;
      helpers.drawHeart(ctx, x, y, 14 + (i % 4) * 9, '#FFF0F0');
    }
  },
});