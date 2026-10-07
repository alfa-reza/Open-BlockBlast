import { defineSkin } from '../../src/ui/skin-api';

export default defineSkin({
  id: 'classic',
  name: 'Classic',
  description: 'Deep blue board with glossy beveled tiles.',
  material: 'bevel',
  appBg: '#374D85',
  boardOuterFrame: '#192244',
  boardFrameBorder: '#4A63A3',
  boardInterior: '#1E284D',
  emptyCell: '#253159',
  gridLine: '#1A2344',
  hudText: '#F4F7FF',
  hudBest: '#FFD05A',
  sparkle: '#FFFFFF',
  // Hand-tuned values preserved exactly from the original palette.
  blocks: {
    blue: { faceTop: '#4F7CFF', faceBottom: '#3962E6', bevelTop: '#82A6FF', bevelLeft: '#6A92FF', bevelRight: '#294BC2', bevelBottom: '#1E3AA3', innerHighlight: 'rgba(255, 255, 255, 0.35)', glow: '#7AA2FF' },
    cyan: { faceTop: '#42C6F5', faceBottom: '#26A9DF', bevelTop: '#84E1FF', bevelLeft: '#64D4FA', bevelRight: '#1986B8', bevelBottom: '#126B96', innerHighlight: 'rgba(255, 255, 255, 0.38)', glow: '#7CE0FF' },
    green: { faceTop: '#44C759', faceBottom: '#2EA843', bevelTop: '#7EE58E', bevelLeft: '#62D875', bevelRight: '#218733', bevelBottom: '#186B27', innerHighlight: 'rgba(255, 255, 255, 0.34)', glow: '#75E887' },
    yellow: { faceTop: '#F5C43D', faceBottom: '#E0A81E', bevelTop: '#FFE07D', bevelLeft: '#FAD35C', bevelRight: '#BA8511', bevelBottom: '#96680A', innerHighlight: 'rgba(255, 255, 255, 0.42)', glow: '#FFE17D' },
    orange: { faceTop: '#F48B29', faceBottom: '#DC6E14', bevelTop: '#FFB469', bevelLeft: '#FA9F46', bevelRight: '#B5530A', bevelBottom: '#8F3E05', innerHighlight: 'rgba(255, 255, 255, 0.36)', glow: '#FFB266' },
    red: { faceTop: '#EB4D4B', faceBottom: '#CF3333', bevelTop: '#FF8583', bevelLeft: '#F56A68', bevelRight: '#A62122', bevelBottom: '#821718', innerHighlight: 'rgba(255, 255, 255, 0.34)', glow: '#FF807E' },
    purple: { faceTop: '#9B65E8', faceBottom: '#7E46CF', bevelTop: '#C49BFF', bevelLeft: '#B080F5', bevelRight: '#5E2EA8', bevelBottom: '#471F87', innerHighlight: 'rgba(255, 255, 255, 0.35)', glow: '#C499FF' },
  },
  drawBlock(ctx, block, helpers) {
    helpers.drawBeveledBlock(ctx, block.size, block.shades);
  },
});
