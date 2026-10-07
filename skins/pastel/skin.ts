import { defineSkin, blockSet } from '../../src/ui/skin-api';

export default defineSkin({
  id: 'pastel',
  name: 'Pastel',
  description: 'Soft cushions in chalky sorbet tones.',
  material: 'soft',
  appBg: '#E6DCEF',
  boardOuterFrame: '#CFC2DD',
  boardFrameBorder: '#BBA9CC',
  boardInterior: '#D8CDE5',
  emptyCell: '#E2D8EC',
  gridLine: '#CDC0DA',
  hudText: '#3A3352',
  hudBest: '#A86A00',
  sparkle: '#FFFFFF',
  blocks: blockSet({
    blue: '#AEBFDF',
    green: '#BCD9C3',
    red: '#E5A9B3',
    yellow: '#F4DEB0',
    cyan: '#B9DDE0',
    purple: '#C9B3DD',
    orange: '#EDC6AC',
  }, 0.5, 0.5),
  drawBlock(ctx, block, helpers) {
    const { size, shades: s } = block;
    const g = helpers.beginTile(ctx, size, 0.22);
    helpers.paintFace(ctx, g, s);
    const glow = ctx.createRadialGradient(g.x0 + g.w * 0.35, g.y0 + g.h * 0.3, 0, g.x0 + g.w * 0.5, g.y0 + g.h * 0.5, g.w * 0.75);
    glow.addColorStop(0, 'rgba(255,255,255,0.45)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(g.x0, g.y0, g.w, g.h);
    helpers.paintInnerShadowRim(ctx, g, s, Math.max(1.5, size * 0.05));
    ctx.restore();
  },
});
