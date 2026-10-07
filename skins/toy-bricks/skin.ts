import { defineSkin, blockSet } from '../../src/ui/skin-api';

export default defineSkin({
  id: 'toybricks',
  name: 'Toy Bricks',
  description: 'Primary-coloured bricks with a raised stud.',
  material: 'studs',
  appBg: '#2F3F74',
  boardOuterFrame: '#161E3E',
  boardFrameBorder: '#4A5FA3',
  boardInterior: '#1B2449',
  emptyCell: '#232E58',
  gridLine: '#172043',
  hudText: '#F4F7FF',
  hudBest: '#FFD05A',
  sparkle: '#FFFFFF',
  blocks: blockSet({
    blue: '#2E63E8',
    green: '#2EBF4F',
    red: '#E63946',
    yellow: '#FFC93C',
    cyan: '#27B5E6',
    purple: '#8E4EDB',
    orange: '#FF7A1F',
  }, 1, 0.3),
  drawBlock(ctx, block, helpers) {
    const { size, shades: s } = block;
    const g = helpers.beginTile(ctx, size, 0.06);
    helpers.paintBevelFrame(ctx, g, s, 0.12);
    const cx = g.x0 + g.w / 2;
    const cy = g.y0 + g.h / 2;
    const r = g.w * 0.26;
    ctx.fillStyle = s.bevelBottom;
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.22, r, 0, Math.PI * 2);
    ctx.fill();
    const top = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
    top.addColorStop(0, s.bevelTop);
    top.addColorStop(1, s.faceTop);
    ctx.fillStyle = top;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = s.innerHighlight;
    ctx.lineWidth = Math.max(1, size * 0.03);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.8, Math.PI * 1.05, Math.PI * 1.75);
    ctx.stroke();
    ctx.restore();
  },
});
