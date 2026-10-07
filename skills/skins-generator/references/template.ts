/**
 * Copy this file to skins/sample-ceramic/skin.ts, then change its ID, name, palette
 * and motif. Imports resolve at that destination; this reference is not built.
 */
import { blockSet, defineSkin, type SkinBlock, type SkinDrawingHelpers } from '../../src/ui/skin-api';

function drawLocalMotif(ctx: CanvasRenderingContext2D, block: SkinBlock, h: SkinDrawingHelpers): void {
  const { size } = block;
  // Local geometry is welcome; no shared renderer change is necessary.
  ctx.strokeStyle = h.hexWithAlpha('#FFFFFF', 0.65);
  ctx.lineWidth = Math.max(1, size * 0.035);
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.48, size * 0.18, 0, Math.PI * 2);
  ctx.stroke();
}

export default defineSkin({
  id: 'sample-ceramic',
  name: 'Sample Ceramic',
  description: 'A template ceramic skin with a circular inlay.',
  material: 'hand-glazed ceramic',
  appBg: '#516578',
  background: { kind: 'linear', angle: 155, stops: ['#60768B', '#43566B'] },
  boardOuterFrame: '#26384D',
  boardFrameBorder: '#8499AB',
  boardInterior: '#31465C',
  emptyCell: '#3C536B',
  gridLine: '#293D51',
  hudText: '#F6F5F0',
  hudBest: '#FFE4A2',
  sparkle: '#D8EAEE',
  blocks: blockSet({
    blue: '#E7DCD0', green: '#9FC7C0', red: '#B57878', yellow: '#E6C998',
    cyan: '#B5D9E0', purple: '#ABA1C4', orange: '#D5A78C',
  }, 0.7, 0.45),
  drawBlock(ctx, block, helpers) {
    helpers.drawBeveledBlock(ctx, block.size, block.shades, 0.12);
    drawLocalMotif(ctx, block, helpers);
  },
  // All other hooks are optional. Keep only those useful for this skin.
  drawBoardTexture(ctx, board, helpers) {
    ctx.strokeStyle = helpers.hexWithAlpha('#D9E3E6', 0.08);
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(board.x, board.y + board.height * i / 4);
      ctx.lineTo(board.x + board.width, board.y + board.height * i / 4);
      ctx.stroke();
    }
  },
  drawFragment(ctx, block, helpers) {
    helpers.drawBeveledBlock(ctx, block.size, block.shades, 0.12);
    drawLocalMotif(ctx, block, helpers);
  },
});