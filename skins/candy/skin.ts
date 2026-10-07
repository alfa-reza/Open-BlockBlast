import { defineSkin, blockSet } from '../../src/ui/skin-api';

export default defineSkin({
  id: 'candy',
  name: 'Candy',
  description: 'Glossy sweets on a berry-coloured board.',
  material: 'candy',
  appBg: '#A85A96',
  background: { kind: 'linear', angle: 150, stops: ['#BB77A6', '#A65A93', '#864B81'] },
  boardOuterFrame: '#6E3462',
  boardFrameBorder: '#C57FB5',
  boardInterior: '#86467A',
  emptyCell: '#935385',
  gridLine: '#7A3E6E',
  hudBest: '#FFE066',
  sparkle: '#FFFFFF',
  hudText: '#F4F7FF',
  blocks: blockSet({
    blue: '#D4A8E1',
    green: '#A8E0C2',
    red: '#F18AA4',
    yellow: '#FFE4A2',
    cyan: '#B2DFE2',
    purple: '#B989D1',
    orange: '#F4B39B',
  }, 0.9, 0.55),
  drawBlock(ctx, block, helpers) {
    const { size, shades: s } = block;
    const g = helpers.beginTile(ctx, size, 0.26);
    helpers.paintBevelFrame(ctx, g, s, 0.1);
    const gloss = ctx.createLinearGradient(g.x0, g.y0, g.x0, g.y0 + g.h * 0.5);
    gloss.addColorStop(0, 'rgba(255,255,255,0.7)');
    gloss.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gloss;
    ctx.beginPath();
    ctx.ellipse(g.x0 + g.w / 2, g.y0 + g.h * 0.28, g.w * 0.36, g.h * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
});
