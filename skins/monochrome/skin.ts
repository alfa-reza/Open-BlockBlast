import { defineSkin, blockSet } from '../../src/ui/skin-api';

export default defineSkin({
  id: 'monochrome',
  name: 'Monochrome',
  description: 'Ink and paper: seven grey values, no colour.',
  material: 'matte',
  appBg: '#1C1F26',
  boardOuterFrame: '#0F1116',
  boardFrameBorder: '#3A3F4B',
  boardInterior: '#15171D',
  emptyCell: '#22252D',
  gridLine: '#101217',
  hudBest: '#F0F2F6',
  sparkle: '#FFFFFF',
  hudText: '#F4F7FF',
  blocks: blockSet({
    blue: '#AEB4C2',
    green: '#858B98',
    red: '#CDD2DD',
    yellow: '#F0F2F6',
    cyan: '#666C7A',
    purple: '#4A4F58',
    orange: '#9CA2B0',
  }, 0.5, 0.3),
  drawBlock(ctx, block, helpers) {
    const { size, shades: s } = block;
    const g = helpers.beginTile(ctx, size, 0.12);
    helpers.paintFace(ctx, g, s);
    ctx.lineWidth = Math.max(1, size * 0.035);
    ctx.strokeStyle = s.bevelBottom;
    helpers.roundedRect(ctx, g.x0 + ctx.lineWidth * 0.5, g.y0 + ctx.lineWidth * 0.5, g.w - ctx.lineWidth, g.h - ctx.lineWidth, g.radius);
    ctx.stroke();
    ctx.strokeStyle = s.innerHighlight;
    ctx.beginPath();
    ctx.moveTo(g.x0 + ctx.lineWidth * 1.5, g.y0 + g.h * 0.7);
    ctx.lineTo(g.x0 + ctx.lineWidth * 1.5, g.y0 + ctx.lineWidth * 1.5);
    ctx.lineTo(g.x0 + g.w * 0.7, g.y0 + ctx.lineWidth * 1.5);
    ctx.stroke();
    ctx.restore();
  },
});
