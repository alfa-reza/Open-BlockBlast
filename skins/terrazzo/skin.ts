import { defineSkin, blockSet } from '../../src/ui/skin-api';

export default defineSkin({
  id: 'terrazzo',
  name: 'Terrazzo',
  description: 'Matte stone with tiny chips of colour.',
  material: 'terrazzo',
  appBg: '#E8DED1',
  boardOuterFrame: '#C8BAA7',
  boardFrameBorder: '#B2A28D',
  boardInterior: '#D6C9B9',
  emptyCell: '#E0D5C7',
  gridLine: '#CBBEAD',
  hudText: '#2E2A26',
  hudBest: '#8F6410',
  sparkle: '#FFFFFF',
  blocks: blockSet({
    blue: '#9FABB3',
    green: '#A8B1A3',
    red: '#C3A99C',
    yellow: '#D6C6A3',
    cyan: '#AABBBB',
    purple: '#B4A6B4',
    orange: '#C6B09B',
  }, 0.45, 0.25),
  drawBlock(ctx, block, helpers) {
    const { size, shades: s } = block;
    const g = helpers.beginTile(ctx, size, 0.1);
    helpers.paintFace(ctx, g, s);
    const rnd = helpers.noiseFrom(s.faceTop);
    const chips = ['#FFFFFF', s.bevelTop, s.bevelBottom, '#2E2A26'];
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = chips[i % chips.length];
      ctx.globalAlpha = 0.35 + rnd() * 0.3;
      const x = g.x0 + rnd() * g.w;
      const y = g.y0 + rnd() * g.h;
      const w = size * (0.04 + rnd() * 0.08);
      ctx.beginPath();
      ctx.ellipse(x, y, w, w * (0.5 + rnd() * 0.5), rnd() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    helpers.paintInnerShadowRim(ctx, g, s, Math.max(1, size * 0.04));
    ctx.restore();
  },
});
