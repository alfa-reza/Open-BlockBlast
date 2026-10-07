import { blockSet, defineSkin } from '../../src/ui/skin-api';

export default defineSkin({
  id: 'starlight',
  name: 'Starlight',
  description: 'Celestial stars set in midnight and brushed silver.',
  material: 'celestial inlay',
  appBg: '#13213E',
  background: { kind: 'linear', angle: 160, stops: ['#263258', '#142142', '#10172D'] },
  boardOuterFrame: '#0B1730',
  boardFrameBorder: '#7184AE',
  boardInterior: '#132244',
  emptyCell: '#1F3156',
  gridLine: '#142344',
  hudText: '#F2F1FF',
  hudBest: '#F1D794',
  sparkle: '#E8EAFF',
  blocks: blockSet({
    blue: '#A8BBE8', green: '#6F86B6', red: '#AD97C9', yellow: '#DCC789',
    cyan: '#9CC2D5', purple: '#7F75B4', orange: '#C1B8C9',
  }, 0.9, 0.56),
  drawBlock(ctx, block, helpers) {
    const { size, shades } = block;
    helpers.drawBeveledBlock(ctx, size, shades, 0.13);
    const cx = size * 0.5;
    const cy = size * 0.48;
    helpers.drawStar(ctx, cx, cy + Math.max(1, size * 0.035), size * 0.24, helpers.hexWithAlpha(shades.bevelBottom, 0.7));
    helpers.drawStar(ctx, cx, cy, size * 0.24, helpers.mixHex(shades.faceTop, '#FFF5D7', 0.74));
    ctx.fillStyle = helpers.hexWithAlpha('#FFFFFF', 0.7);
    const dot = Math.max(1, size * 0.025);
    ctx.fillRect(size * 0.24, size * 0.29, dot, dot);
    ctx.fillRect(size * 0.76, size * 0.72, dot, dot);
  },
  drawParticle(ctx, block, helpers) {
    helpers.drawStar(ctx, block.size / 2, block.size / 2, block.size * 0.31, block.shades.bevelTop);
    helpers.drawStar(ctx, block.size / 2, block.size / 2, block.size * 0.13, '#FFFFFF');
  },
  drawBackground(ctx, rect, helpers) {
    for (let i = 0; i < 22; i++) {
      const x = rect.x + rect.width * ((i * 11 % 29) + 0.5) / 29;
      const y = rect.y + rect.height * ((i * 13 % 31) + 0.5) / 31;
      ctx.globalAlpha = i % 5 === 0 ? 0.25 : 0.1;
      helpers.drawStar(ctx, x, y, 1.8 + (i % 3) * 0.9, '#F2EACE');
    }
  },
});