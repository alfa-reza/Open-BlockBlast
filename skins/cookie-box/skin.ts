import { defineSkin, blockSet } from '../../src/ui/skin-api';

export default defineSkin({
  id: 'cookie',
  name: 'Cookie Box',
  description: 'Perforated biscuits in a chocolate tray.',
  material: 'cookie',
  appBg: '#C98C5A',
  boardOuterFrame: '#4E311C',
  boardFrameBorder: '#7D5436',
  boardInterior: '#5B3A21',
  emptyCell: '#6A4628',
  gridLine: '#51331C',
  hudText: '#FFF8EE',
  hudBest: '#FFE08A',
  sparkle: '#FFF1D6',
  blocks: blockSet({
    blue: '#E3BB80',
    green: '#C28C50',
    red: '#9D5D38',
    yellow: '#F7DBA0',
    cyan: '#D4A06A',
    purple: '#A56944',
    orange: '#F0C284',
  }, 0.55, 0.3),
  drawBlock(ctx, block, helpers) {
    const { size, shades: s } = block;
    const g = helpers.beginTile(ctx, size, 0.2);
    helpers.paintFace(ctx, g, s);
    ctx.lineWidth = Math.max(1.5, size * 0.07);
    ctx.strokeStyle = s.bevelTop;
    ctx.globalAlpha = 0.9;
    helpers.roundedRect(ctx, g.x0 + ctx.lineWidth * 0.5, g.y0 + ctx.lineWidth * 0.5, g.w - ctx.lineWidth, g.h - ctx.lineWidth, g.radius);
    ctx.stroke();
    ctx.globalAlpha = 1;
    helpers.paintInnerShadowRim(ctx, g, s, Math.max(1, size * 0.03));
    const n = size >= 28 ? 4 : 3;
    const r = Math.max(0.8, size * 0.035);
    ctx.fillStyle = s.bevelBottom;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const cx = g.x0 + g.w * ((i + 1) / (n + 1));
        const cy = g.y0 + g.h * ((j + 1) / (n + 1));
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  },
  drawFragment(ctx, block, helpers) {
    const g = helpers.beginTile(ctx, block.size, 0.18);
    helpers.paintFace(ctx, g, block.shades);
    ctx.fillStyle = block.shades.bevelBottom;
    ctx.beginPath();
    ctx.arc(block.size * 0.4, block.size * 0.42, Math.max(1, block.size * 0.09), 0, Math.PI * 2);
    ctx.arc(block.size * 0.68, block.size * 0.64, Math.max(1, block.size * 0.08), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
});
