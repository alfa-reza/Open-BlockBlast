import { defineSkin, blockSet } from '../../src/ui/skin-api';

export default defineSkin({
  id: 'oceanglass',
  name: 'Ocean Glass',
  description: 'Sea-worn translucent glass on deep teal.',
  material: 'glass',
  appBg: '#0F4C5C',
  background: { kind: 'linear', angle: 160, stops: ['#155B68', '#0E3D50', '#0B3445'] },
  boardOuterFrame: '#093440',
  boardFrameBorder: '#2C7384',
  boardInterior: '#0C3E4C',
  emptyCell: '#11505F',
  gridLine: '#0A3744',
  hudBest: '#F5DE8A',
  sparkle: '#E6FFFF',
  hudText: '#F4F7FF',
  blocks: blockSet({
    blue: '#4B79B5',
    green: '#66BDAE',
    red: '#447C95',
    yellow: '#AADBD2',
    cyan: '#76CED4',
    purple: '#5D779F',
    orange: '#82B9C1',
  }, 0.7, 0.55),
  drawBlock(ctx, block, helpers) {
    const { size, shades: s } = block;
    const g = helpers.beginTile(ctx, size, 0.16);
    helpers.paintFace(ctx, g, s);
    ctx.fillStyle = helpers.hexWithAlpha(s.bevelTop, 0.55);
    ctx.beginPath();
    ctx.moveTo(g.x0, g.y0);
    ctx.lineTo(g.x0 + g.w * 0.7, g.y0);
    ctx.lineTo(g.x0, g.y0 + g.h * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(g.x0 + g.w * 0.55, g.y0 + g.h * 0.1);
    ctx.lineTo(g.x0 + g.w * 0.9, g.y0 + g.h * 0.1);
    ctx.lineTo(g.x0 + g.w * 0.1, g.y0 + g.h * 0.9);
    ctx.lineTo(g.x0 + g.w * 0.1, g.y0 + g.h * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = Math.max(1, size * 0.04);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    helpers.roundedRect(ctx, g.x0 + ctx.lineWidth * 0.5, g.y0 + ctx.lineWidth * 0.5, g.w - ctx.lineWidth, g.h - ctx.lineWidth, g.radius);
    ctx.stroke();
    ctx.restore();
  },
});
