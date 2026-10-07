import { blockSet, defineSkin, type SkinBlock, type SkinDrawingHelpers } from '../../src/ui/skin-api';

function polishedMarble(ctx: CanvasRenderingContext2D, block: SkinBlock, h: SkinDrawingHelpers): void {
  const { size, shades } = block;
  const tile = h.beginTile(ctx, size, 0.08);
  h.paintBevelFrame(ctx, tile, shades, 0.1);
  const noise = h.noiseFrom(`${block.colorId}:marble`);
  for (let i = 0; i < 4; i++) {
    const x0 = size * (noise() * 0.52 - 0.06);
    const y0 = size * (noise() * 0.43 + 0.04);
    ctx.strokeStyle = h.hexWithAlpha(i % 2 === 0 ? shades.bevelBottom : '#FFFFFF', 0.13 + noise() * 0.2);
    ctx.lineWidth = Math.max(0.7, size * (0.012 + noise() * 0.018));
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.bezierCurveTo(x0 + size * 0.4, y0 - size * 0.16, x0 + size * 0.08, y0 + size * 0.52, x0 + size * 0.78, y0 + size * 0.75);
    ctx.stroke();
  }
  ctx.fillStyle = h.hexWithAlpha('#FFFFFF', 0.18);
  ctx.beginPath();
  ctx.ellipse(size * 0.31, size * 0.25, size * 0.2, size * 0.045, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export default defineSkin({
  id: 'marble',
  name: 'Marble',
  description: 'Ivory stone with fine grey veins and a muted brass edge.',
  material: 'polished marble',
  appBg: '#DED6C9',
  background: { kind: 'linear', angle: 142, stops: ['#ECE5D9', '#D7CFC2', '#C7BDB0'] },
  boardOuterFrame: '#504B48',
  boardFrameBorder: '#BDA874',
  boardInterior: '#88817D',
  emptyCell: '#A49B96',
  gridLine: '#817975',
  hudText: '#272A30',
  hudBest: '#5D4622',
  sparkle: '#FFFAE8',
  blocks: blockSet({
    blue: '#F6F1E7', green: '#C5C1BB', red: '#806D67', yellow: '#EBD8B3',
    cyan: '#D6DFDA', purple: '#6C6477', orange: '#B8A392',
  }, 0.72, 0.4),
  drawBlock(ctx, block, helpers) {
    polishedMarble(ctx, block, helpers);
  },
  drawFragment(ctx, block, helpers) {
    polishedMarble(ctx, block, helpers);
  },
  drawBoardTexture(ctx, board, helpers) {
    const rand = helpers.noiseFrom('marble-board-veins');
    for (let i = 0; i < 7; i++) {
      const y = board.y + rand() * board.height;
      ctx.strokeStyle = helpers.hexWithAlpha('#EFE9DD', 0.09);
      ctx.lineWidth = Math.max(1, board.cellSize * 0.015);
      ctx.beginPath();
      ctx.moveTo(board.x, y);
      ctx.bezierCurveTo(board.x + board.width * 0.3, y - board.cellSize * 0.3, board.x + board.width * 0.55, y + board.cellSize * 0.4, board.x + board.width, y - board.cellSize * 0.1);
      ctx.stroke();
    }
  },
});