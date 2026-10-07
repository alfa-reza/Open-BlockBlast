import { defineSkin } from '../../src/ui/skin-api';

export default defineSkin({
  id: 'vivid',
  name: 'Vivid',
  description: 'Higher contrast, saturated tiles on a darker board.',
  material: 'bevel',
  appBg: '#26355D',
  boardOuterFrame: '#131B36',
  boardFrameBorder: '#5271BA',
  boardInterior: '#182242',
  emptyCell: '#202D54',
  gridLine: '#141D3B',
  hudText: '#F4F7FF',
  hudBest: '#FFD05A',
  sparkle: '#FFFFFF',
  blocks: {
    blue: { faceTop: '#3B82F6', faceBottom: '#2563EB', bevelTop: '#93C5FD', bevelLeft: '#60A5FA', bevelRight: '#1D4ED8', bevelBottom: '#1E3A8A', innerHighlight: 'rgba(255, 255, 255, 0.42)', glow: '#93C5FD' },
    cyan: { faceTop: '#06B6D4', faceBottom: '#0891B2', bevelTop: '#67E8F9', bevelLeft: '#22D3EE', bevelRight: '#0E7490', bevelBottom: '#155E75', innerHighlight: 'rgba(255, 255, 255, 0.44)', glow: '#67E8F9' },
    green: { faceTop: '#10B981', faceBottom: '#059669', bevelTop: '#6EE7B7', bevelLeft: '#34D399', bevelRight: '#047857', bevelBottom: '#065F46', innerHighlight: 'rgba(255, 255, 255, 0.4)', glow: '#6EE7B7' },
    yellow: { faceTop: '#FACC15', faceBottom: '#EAB308', bevelTop: '#FEF08A', bevelLeft: '#FDE047', bevelRight: '#CA8A04', bevelBottom: '#854D0E', innerHighlight: 'rgba(255, 255, 255, 0.48)', glow: '#FEF08A' },
    orange: { faceTop: '#FB923C', faceBottom: '#EA580C', bevelTop: '#FDBA74', bevelLeft: '#FB923C', bevelRight: '#C2410C', bevelBottom: '#9A3412', innerHighlight: 'rgba(255, 255, 255, 0.42)', glow: '#FDBA74' },
    red: { faceTop: '#F43F5E', faceBottom: '#E11D48', bevelTop: '#FDA4AF', bevelLeft: '#FB7185', bevelRight: '#BE123C', bevelBottom: '#881337', innerHighlight: 'rgba(255, 255, 255, 0.4)', glow: '#FDA4AF' },
    purple: { faceTop: '#A855F7', faceBottom: '#7E22CE', bevelTop: '#D8B4FE', bevelLeft: '#C084FC', bevelRight: '#6B21A8', bevelBottom: '#4C1D95', innerHighlight: 'rgba(255, 255, 255, 0.4)', glow: '#D8B4FE' },
  },
  drawBlock(ctx, block, helpers) {
    helpers.drawBeveledBlock(ctx, block.size, block.shades);
  },
});
