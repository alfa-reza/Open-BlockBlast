import { defineSkin, blockSet } from '../../src/ui/skin-api';

export default defineSkin({
  id: 'crystal',
  name: 'Crystal',
  description: 'Faceted gems that catch the light.',
  material: 'crystal',
  appBg: '#3B2A6B',
  background: { kind: 'linear', angle: 155, stops: ['#514080', '#302253', '#221B42'] },
  boardOuterFrame: '#241846',
  boardFrameBorder: '#5A4591',
  boardInterior: '#2C1F55',
  emptyCell: '#352864',
  gridLine: '#271B4C',
  sparkle: '#FFFFFF',
  hudText: '#F4F7FF',
  hudBest: '#FFD05A',
  blocks: blockSet({
    blue: '#A5B9F1',
    green: '#BCA6E7',
    red: '#DDBCD9',
    yellow: '#F3DFB9',
    cyan: '#AAE4E8',
    purple: '#9579C8',
    orange: '#D0BAD7',
  }, 1.1, 0.6),
  drawBlock(ctx, block, helpers) {
    const { size, shades: s } = block;
    const g = helpers.beginTile(ctx, size, 0.07);
    const cx = g.x0 + g.w / 2;
    const cy = g.y0 + g.h / 2;
    const facets: Array<[string, number[][]]> = [
      [s.bevelTop, [[g.x0, g.y0], [g.x0 + g.w, g.y0], [cx, cy]]],
      [s.bevelRight, [[g.x0 + g.w, g.y0], [g.x0 + g.w, g.y0 + g.h], [cx, cy]]],
      [s.bevelBottom, [[g.x0 + g.w, g.y0 + g.h], [g.x0, g.y0 + g.h], [cx, cy]]],
      [s.bevelLeft, [[g.x0, g.y0 + g.h], [g.x0, g.y0], [cx, cy]]],
    ];
    for (const [color, pts] of facets) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      ctx.lineTo(pts[1][0], pts[1][1]);
      ctx.lineTo(pts[2][0], pts[2][1]);
      ctx.closePath();
      ctx.fill();
    }
    const core = g.w * 0.3;
    const cg = ctx.createLinearGradient(cx - core, cy - core, cx + core, cy + core);
    cg.addColorStop(0, '#FFFFFF');
    cg.addColorStop(0.5, s.faceTop);
    cg.addColorStop(1, s.faceBottom);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(cx, cy - core);
    ctx.lineTo(cx + core, cy);
    ctx.lineTo(cx, cy + core);
    ctx.lineTo(cx - core, cy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1, size * 0.02);
    ctx.beginPath();
    ctx.moveTo(g.x0, g.y0);
    ctx.lineTo(cx, cy);
    ctx.lineTo(g.x0 + g.w, g.y0);
    ctx.stroke();
    ctx.restore();
  },
});
