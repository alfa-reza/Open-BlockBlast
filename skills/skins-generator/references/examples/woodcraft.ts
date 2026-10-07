import { defineSkin, blockSet } from '../../src/ui/skin-api';

export default defineSkin({
  id: 'woodcraft',
  name: 'Woodcraft',
  description: 'Stained hardwood tiles on a walnut board.',
  material: 'wood',
  appBg: '#C58F62',
  boardOuterFrame: '#5A3620',
  boardFrameBorder: '#8A5A38',
  boardInterior: '#6B4327',
  emptyCell: '#77502F',
  gridLine: '#5E3B22',
  hudText: '#FFF4E6',
  hudBest: '#FFE08A',
  sparkle: '#FFE9C7',
  blocks: blockSet({
    blue: '#E2CC9A',
    green: '#B89261',
    red: '#8F4B36',
    yellow: '#DDB26F',
    cyan: '#C9A67B',
    purple: '#744639',
    orange: '#A56746',
  }, 0.8, 0.22),
  drawBlock(ctx, block, helpers) {
    const { size, shades: s } = block;
    const g = helpers.beginTile(ctx, size, 0.1);
    helpers.paintBevelFrame(ctx, g, s, 0.1);
    const rnd = helpers.noiseFrom(s.faceTop);
    ctx.lineWidth = Math.max(1, size * 0.02);
    ctx.strokeStyle = helpers.hexWithAlpha(s.bevelBottom, 0.45);
    for (let i = 0; i < 6; i++) {
      const y = g.y0 + g.h * (0.12 + i * 0.15) + rnd() * size * 0.04;
      const amp = size * (0.015 + rnd() * 0.03);
      ctx.beginPath();
      for (let x = g.x0; x <= g.x0 + g.w; x += 2) {
        const yy = y + Math.sin((x / size) * 6 + i) * amp;
        if (x === g.x0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.restore();
  },
  drawBoardTexture(ctx, board, helpers) {
    const rand = helpers.noiseFrom('woodcraft-board-grain');
    ctx.strokeStyle = helpers.hexWithAlpha('#E6BD80', 0.12);
    ctx.lineWidth = Math.max(1, board.cellSize * 0.018);
    for (let line = 0; line < 22; line++) {
      const y = board.y + (line + 0.5) * board.height / 22;
      ctx.beginPath();
      for (let x = board.x; x <= board.x + board.width; x += 5) {
        const yy = y + Math.sin(x * 0.027 + line * 1.7) * (1.5 + rand() * 0.4);
        if (x === board.x) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // One restrained knot carved into the board surface.
    ctx.strokeStyle = helpers.hexWithAlpha('#2A190F', 0.18);
    ctx.beginPath();
    ctx.ellipse(board.x + board.width * 0.78, board.y + board.height * 0.2, board.cellSize * 0.5, board.cellSize * 0.2, 0.3, 0, Math.PI * 2);
    ctx.stroke();
  },
  drawFragment(ctx, block, helpers) {
    helpers.drawBeveledBlock(ctx, block.size, block.shades, 0.1);
    ctx.strokeStyle = helpers.hexWithAlpha(block.shades.bevelBottom, 0.5);
    ctx.lineWidth = Math.max(1, block.size * 0.05);
    ctx.beginPath();
    ctx.moveTo(block.size * 0.15, block.size * 0.38);
    ctx.quadraticCurveTo(block.size * 0.55, block.size * 0.24, block.size * 0.85, block.size * 0.43);
    ctx.stroke();
  },
});
