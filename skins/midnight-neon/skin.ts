import { defineSkin, blockSet } from '../../src/ui/skin-api';

export default defineSkin({
  id: 'neon',
  name: 'Midnight Neon',
  description: 'Glowing outlines on a near-black grid.',
  material: 'neon',
  appBg: '#0B0F24',
  background: { kind: 'linear', angle: 145, stops: ['#14143A', '#090F26', '#090A19'] },
  boardOuterFrame: '#070A18',
  boardFrameBorder: '#263066',
  boardInterior: '#0E1330',
  emptyCell: '#141A3C',
  gridLine: '#0A0E26',
  hudText: '#E8F6FF',
  hudBest: '#F6FF3D',
  sparkle: '#DFFBFF',
  blocks: blockSet({
    blue: '#3D7BFF',
    green: '#39FF88',
    red: '#FF3D6E',
    yellow: '#F6FF3D',
    cyan: '#26F3FF',
    purple: '#C04DFF',
    orange: '#FF8A2B',
  }, 1, 0.6),
  drawBlock(ctx, block, helpers) {
    const { size, shades: s } = block;
    const g = helpers.beginTile(ctx, size, 0.12, false);
    ctx.fillStyle = helpers.mixHex(s.faceBottom, '#05071A', 0.72);
    ctx.fillRect(g.x0, g.y0, g.w, g.h);
    const inner = ctx.createRadialGradient(g.x0 + g.w / 2, g.y0 + g.h / 2, 0, g.x0 + g.w / 2, g.y0 + g.h / 2, g.w * 0.7);
    inner.addColorStop(0, helpers.hexWithAlpha(s.faceTop, 0.35));
    inner.addColorStop(1, helpers.hexWithAlpha(s.faceTop, 0));
    ctx.fillStyle = inner;
    ctx.fillRect(g.x0, g.y0, g.w, g.h);
    const lw = Math.max(1.5, size * 0.07);
    ctx.lineWidth = lw * 2.2;
    ctx.strokeStyle = helpers.hexWithAlpha(s.bevelTop, 0.35);
    helpers.roundedRect(ctx, g.x0 + lw, g.y0 + lw, g.w - lw * 2, g.h - lw * 2, g.radius * 0.8);
    ctx.stroke();
    ctx.lineWidth = lw;
    ctx.strokeStyle = s.bevelTop;
    ctx.stroke();
    ctx.lineWidth = Math.max(1, lw * 0.4);
    ctx.strokeStyle = '#FFFFFF';
    ctx.globalAlpha = 0.8;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  },
});
