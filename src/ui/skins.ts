import { BLOCK_COLORS, type BlockColorId } from '../core/types';

/**
 * Skin registry: colours, material and procedural sprite builders for every skin.
 * Pure presentation. Imports only `core/types` so it can be used by storage, the
 * renderer, dialogs and tests without circular imports. Nothing here touches game
 * state, geometry or the seeded RNG.
 */

export const SKIN_IDS = [
  'classic',
  'vivid',
  'pastel',
  'neon',
  'woodcraft',
  'cookie',
  'toybricks',
  'crystal',
  'terrazzo',
  'monochrome',
  'retro',
  'oceanglass',
  'candy',
] as const;

/** Kept under its historical name: it is the persisted `settings.palette` value. */
export type ColorPaletteId = (typeof SKIN_IDS)[number];

export type SkinMaterial =
  | 'bevel'
  | 'soft'
  | 'neon'
  | 'wood'
  | 'cookie'
  | 'studs'
  | 'crystal'
  | 'terrazzo'
  | 'matte'
  | 'pixel'
  | 'glass'
  | 'candy';

export interface BlockBevelShades {
  readonly faceTop: string;
  readonly faceBottom: string;
  readonly bevelTop: string;
  readonly bevelLeft: string;
  readonly bevelRight: string;
  readonly bevelBottom: string;
  readonly innerHighlight: string;
  readonly glow: string;
}

export interface SkinDefinition {
  readonly id: ColorPaletteId;
  readonly name: string;
  readonly description: string;
  readonly material: SkinMaterial;
  readonly appBg: string;
  readonly boardOuterFrame: string;
  readonly boardFrameBorder: string;
  readonly boardInterior: string;
  readonly emptyCell: string;
  readonly gridLine: string;
  /** HUD text colours so light skins keep contrast. */
  readonly hudText: string;
  readonly hudBest: string;
  /** Default sparkle / glint colour for effects. */
  readonly sparkle: string;
  readonly boardTexture: 'none' | 'wood';
  readonly blocks: Record<BlockColorId, BlockBevelShades>;
}

/** Backwards-compatible alias used by the renderer and App. */
export type ThemeColors = SkinDefinition;

// ---------------------------------------------------------------------------------------
// Colour helpers (pure)
// ---------------------------------------------------------------------------------------

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

export function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

export function hexWithAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Derives a full bevel shade set from one base colour. `depth` scales the relief. */
export function shadesFromBase(base: string, depth = 1, highlight = 0.35): BlockBevelShades {
  return {
    faceTop: mixHex(base, '#FFFFFF', 0.05 * depth),
    faceBottom: mixHex(base, '#000000', 0.12 * depth),
    bevelTop: mixHex(base, '#FFFFFF', 0.36 * depth),
    bevelLeft: mixHex(base, '#FFFFFF', 0.2 * depth),
    bevelRight: mixHex(base, '#000000', 0.3 * depth),
    bevelBottom: mixHex(base, '#000000', 0.45 * depth),
    innerHighlight: `rgba(255, 255, 255, ${highlight})`,
    glow: mixHex(base, '#FFFFFF', 0.32),
  };
}

function blockSet(
  bases: Record<BlockColorId, string>,
  depth = 1,
  highlight = 0.35
): Record<BlockColorId, BlockBevelShades> {
  const out = {} as Record<BlockColorId, BlockBevelShades>;
  for (const color of BLOCK_COLORS) out[color] = shadesFromBase(bases[color], depth, highlight);
  return out;
}

// ---------------------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------------------

const DARK_HUD = { hudText: '#F4F7FF', hudBest: '#FFD05A' } as const;

const CLASSIC: SkinDefinition = {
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
  ...DARK_HUD,
  sparkle: '#FFFFFF',
  boardTexture: 'none',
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
};

const VIVID: SkinDefinition = {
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
  ...DARK_HUD,
  sparkle: '#FFFFFF',
  boardTexture: 'none',
  blocks: {
    blue: { faceTop: '#3B82F6', faceBottom: '#2563EB', bevelTop: '#93C5FD', bevelLeft: '#60A5FA', bevelRight: '#1D4ED8', bevelBottom: '#1E3A8A', innerHighlight: 'rgba(255, 255, 255, 0.42)', glow: '#93C5FD' },
    cyan: { faceTop: '#06B6D4', faceBottom: '#0891B2', bevelTop: '#67E8F9', bevelLeft: '#22D3EE', bevelRight: '#0E7490', bevelBottom: '#155E75', innerHighlight: 'rgba(255, 255, 255, 0.44)', glow: '#67E8F9' },
    green: { faceTop: '#10B981', faceBottom: '#059669', bevelTop: '#6EE7B7', bevelLeft: '#34D399', bevelRight: '#047857', bevelBottom: '#065F46', innerHighlight: 'rgba(255, 255, 255, 0.4)', glow: '#6EE7B7' },
    yellow: { faceTop: '#FACC15', faceBottom: '#EAB308', bevelTop: '#FEF08A', bevelLeft: '#FDE047', bevelRight: '#CA8A04', bevelBottom: '#854D0E', innerHighlight: 'rgba(255, 255, 255, 0.48)', glow: '#FEF08A' },
    orange: { faceTop: '#FB923C', faceBottom: '#EA580C', bevelTop: '#FDBA74', bevelLeft: '#FB923C', bevelRight: '#C2410C', bevelBottom: '#9A3412', innerHighlight: 'rgba(255, 255, 255, 0.42)', glow: '#FDBA74' },
    red: { faceTop: '#F43F5E', faceBottom: '#E11D48', bevelTop: '#FDA4AF', bevelLeft: '#FB7185', bevelRight: '#BE123C', bevelBottom: '#881337', innerHighlight: 'rgba(255, 255, 255, 0.4)', glow: '#FDA4AF' },
    purple: { faceTop: '#A855F7', faceBottom: '#7E22CE', bevelTop: '#D8B4FE', bevelLeft: '#C084FC', bevelRight: '#6B21A8', bevelBottom: '#4C1D95', innerHighlight: 'rgba(255, 255, 255, 0.4)', glow: '#D8B4FE' },
  },
};

function skin(
  base: Omit<SkinDefinition, 'blocks' | 'hudText' | 'hudBest' | 'sparkle' | 'boardTexture'> &
    Partial<Pick<SkinDefinition, 'hudText' | 'hudBest' | 'sparkle' | 'boardTexture'>>,
  bases: Record<BlockColorId, string>,
  depth = 1,
  highlight = 0.35
): SkinDefinition {
  return {
    ...DARK_HUD,
    sparkle: '#FFFFFF',
    boardTexture: 'none',
    ...base,
    blocks: blockSet(bases, depth, highlight),
  };
}

export const SKINS: readonly SkinDefinition[] = [
  CLASSIC,
  VIVID,
  skin(
    { id: 'pastel', name: 'Pastel', description: 'Soft cushions in chalky sorbet tones.', material: 'soft', appBg: '#E6DCEF', boardOuterFrame: '#CFC2DD', boardFrameBorder: '#BBA9CC', boardInterior: '#D8CDE5', emptyCell: '#E2D8EC', gridLine: '#CDC0DA', hudText: '#3A3352', hudBest: '#A86A00', sparkle: '#FFFFFF' },
    { blue: '#9AB7F2', green: '#A6DDAE', red: '#F1A3A8', yellow: '#F5E09A', cyan: '#A4E1EA', purple: '#D1B1EE', orange: '#F6C79A' },
    0.5,
    0.5
  ),
  skin(
    { id: 'neon', name: 'Midnight Neon', description: 'Glowing outlines on a near-black grid.', material: 'neon', appBg: '#0B0F24', boardOuterFrame: '#070A18', boardFrameBorder: '#263066', boardInterior: '#0E1330', emptyCell: '#141A3C', gridLine: '#0A0E26', hudText: '#E8F6FF', hudBest: '#F6FF3D', sparkle: '#DFFBFF' },
    { blue: '#3D7BFF', green: '#39FF88', red: '#FF3D6E', yellow: '#F6FF3D', cyan: '#26F3FF', purple: '#C04DFF', orange: '#FF8A2B' },
    1,
    0.6
  ),
  skin(
    { id: 'woodcraft', name: 'Woodcraft', description: 'Stained hardwood tiles on a walnut board.', material: 'wood', appBg: '#C58F62', boardOuterFrame: '#5A3620', boardFrameBorder: '#8A5A38', boardInterior: '#6B4327', emptyCell: '#77502F', gridLine: '#5E3B22', hudText: '#FFF4E6', hudBest: '#FFE08A', sparkle: '#FFE9C7', boardTexture: 'wood' },
    { blue: '#6E7FA6', green: '#7F9A5A', red: '#A8553F', yellow: '#D9A64A', cyan: '#6FA3A0', purple: '#8E6E9C', orange: '#C27A3E' },
    0.8,
    0.22
  ),
  skin(
    { id: 'cookie', name: 'Cookie Box', description: 'Perforated biscuits in a chocolate tray.', material: 'cookie', appBg: '#C98C5A', boardOuterFrame: '#4E311C', boardFrameBorder: '#7D5436', boardInterior: '#5B3A21', emptyCell: '#6A4628', gridLine: '#51331C', hudText: '#FFF8EE', hudBest: '#FFE08A', sparkle: '#FFF1D6' },
    { blue: '#86C5E8', green: '#A3CF6B', red: '#E88B6E', yellow: '#F2CC6B', cyan: '#7FD3D6', purple: '#D7A8E0', orange: '#F0A85A' },
    0.55,
    0.3
  ),
  skin(
    { id: 'toybricks', name: 'Toy Bricks', description: 'Primary-coloured bricks with a raised stud.', material: 'studs', appBg: '#2F3F74', boardOuterFrame: '#161E3E', boardFrameBorder: '#4A5FA3', boardInterior: '#1B2449', emptyCell: '#232E58', gridLine: '#172043' },
    { blue: '#2E63E8', green: '#2EBF4F', red: '#E63946', yellow: '#FFC93C', cyan: '#27B5E6', purple: '#8E4EDB', orange: '#FF7A1F' },
    1,
    0.3
  ),
  skin(
    { id: 'crystal', name: 'Crystal', description: 'Faceted gems that catch the light.', material: 'crystal', appBg: '#3B2A6B', boardOuterFrame: '#241846', boardFrameBorder: '#5A4591', boardInterior: '#2C1F55', emptyCell: '#352864', gridLine: '#271B4C', sparkle: '#FFFFFF' },
    { blue: '#6FA6FF', green: '#7FE6B0', red: '#FF8CA6', yellow: '#FFE48A', cyan: '#8FF0FF', purple: '#C79BFF', orange: '#FFBE7A' },
    1.1,
    0.6
  ),
  skin(
    { id: 'terrazzo', name: 'Terrazzo', description: 'Matte stone with tiny chips of colour.', material: 'terrazzo', appBg: '#E8DED1', boardOuterFrame: '#C8BAA7', boardFrameBorder: '#B2A28D', boardInterior: '#D6C9B9', emptyCell: '#E0D5C7', gridLine: '#CBBEAD', hudText: '#2E2A26', hudBest: '#8F6410', sparkle: '#FFFFFF' },
    { blue: '#7E9CC9', green: '#8FB996', red: '#D98479', yellow: '#D9BE73', cyan: '#86BFC6', purple: '#AF93C6', orange: '#DDA06B' },
    0.45,
    0.25
  ),
  skin(
    { id: 'monochrome', name: 'Monochrome', description: 'Ink and paper: seven grey values, no colour.', material: 'matte', appBg: '#1C1F26', boardOuterFrame: '#0F1116', boardFrameBorder: '#3A3F4B', boardInterior: '#15171D', emptyCell: '#22252D', gridLine: '#101217', hudBest: '#F0F2F6', sparkle: '#FFFFFF' },
    { blue: '#AEB4C2', green: '#858B98', red: '#CDD2DD', yellow: '#F0F2F6', cyan: '#666C7A', purple: '#4A4F58', orange: '#9CA2B0' },
    0.5,
    0.3
  ),
  skin(
    { id: 'retro', name: 'Retro Arcade', description: 'Hard pixel edges and arcade primaries.', material: 'pixel', appBg: '#1E1239', boardOuterFrame: '#120A24', boardFrameBorder: '#3E2A6E', boardInterior: '#180E30', emptyCell: '#22143F', gridLine: '#140B28', hudBest: '#FFD93D', sparkle: '#FFFFFF' },
    { blue: '#3FA7FF', green: '#4CE04C', red: '#FF4F6A', yellow: '#FFD93D', cyan: '#40E8E0', purple: '#B45BFF', orange: '#FF8F3F' },
    1,
    0.4
  ),
  skin(
    { id: 'oceanglass', name: 'Ocean Glass', description: 'Sea-worn translucent glass on deep teal.', material: 'glass', appBg: '#0F4C5C', boardOuterFrame: '#093440', boardFrameBorder: '#2C7384', boardInterior: '#0C3E4C', emptyCell: '#11505F', gridLine: '#0A3744', hudBest: '#F5DE8A', sparkle: '#E6FFFF' },
    { blue: '#4FA3E8', green: '#5ED6A4', red: '#F28C8C', yellow: '#F5DE8A', cyan: '#7FE3F0', purple: '#B39CF0', orange: '#F7B27A' },
    0.7,
    0.55
  ),
  skin(
    { id: 'candy', name: 'Candy', description: 'Glossy sweets on a berry-coloured board.', material: 'candy', appBg: '#A85A96', boardOuterFrame: '#6E3462', boardFrameBorder: '#C57FB5', boardInterior: '#86467A', emptyCell: '#935385', gridLine: '#7A3E6E', hudBest: '#FFE066', sparkle: '#FFFFFF' },
    { blue: '#74A9FF', green: '#86E57F', red: '#FF6F91', yellow: '#FFE066', cyan: '#7FE9F5', purple: '#C98BFF', orange: '#FFA552' },
    0.9,
    0.55
  ),
];

export const SKINS_BY_ID: Readonly<Record<ColorPaletteId, SkinDefinition>> = Object.fromEntries(
  SKINS.map((s) => [s.id, s])
) as Record<ColorPaletteId, SkinDefinition>;

/** Same object as `SKINS_BY_ID`; kept so existing imports keep working. */
export const THEME_PALETTES = SKINS_BY_ID;

export function isSkinId(value: unknown): value is ColorPaletteId {
  return typeof value === 'string' && (SKIN_IDS as readonly string[]).includes(value);
}

/**
 * Picks a skin different from `current`. `random` is injectable (defaults to Math.random)
 * and is deliberately NOT the game's seeded RNG: skins never influence deals.
 */
export function pickRandomSkin(current: ColorPaletteId, random: () => number = Math.random): ColorPaletteId {
  const others = SKIN_IDS.filter((id) => id !== current);
  return others[Math.min(others.length - 1, Math.floor(random() * others.length))];
}

export const RAINBOW_STOPS = ['#FF5E7E', '#FFB347', '#FFE66D', '#6BF178', '#5CE1FF', '#8A7CFF', '#FF7AD9'] as const;

// ---------------------------------------------------------------------------------------
// Procedural sprites (pure functions of size + colours; results are cached by callers)
// ---------------------------------------------------------------------------------------

export function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Tiny deterministic generator for flecks and grain, seeded from the colour string. */
function noiseFrom(seedText: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) h = Math.imul(h ^ seedText.charCodeAt(i), 16777619);
  let state = h >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

interface TileGeom {
  size: number;
  x0: number;
  y0: number;
  w: number;
  h: number;
  radius: number;
}

function beginTile(ctx: CanvasRenderingContext2D, size: number, cornerRatio: number, backing = true): TileGeom {
  const gap = Math.max(1, Math.round(size * 0.028));
  const g: TileGeom = {
    size,
    x0: gap,
    y0: gap,
    w: size - gap * 2,
    h: size - gap * 2,
    radius: Math.max(cornerRatio === 0 ? 0 : 2, size * cornerRatio),
  };
  if (backing) {
    ctx.fillStyle = 'rgba(10, 15, 34, 0.55)';
    drawRoundedRectPath(ctx, g.x0 - gap * 0.5, g.y0 - gap * 0.5, g.w + gap, g.h + gap, size * 0.09);
    ctx.fill();
  }
  ctx.save();
  drawRoundedRectPath(ctx, g.x0, g.y0, g.w, g.h, g.radius);
  ctx.clip();
  return g;
}

function paintBevelFrame(ctx: CanvasRenderingContext2D, g: TileGeom, s: BlockBevelShades, bevelRatio: number): void {
  const { x0, y0 } = g;
  const x1 = x0 + g.w;
  const y1 = y0 + g.h;
  const bevel = Math.max(2, Math.round(g.w * bevelRatio));
  const ix0 = x0 + bevel;
  const iy0 = y0 + bevel;
  const ix1 = x1 - bevel;
  const iy1 = y1 - bevel;

  const trap = (color: string, pts: number[][]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fill();
  };
  trap(s.bevelTop, [[x0, y0], [x1, y0], [ix1, iy0], [ix0, iy0]]);
  trap(s.bevelLeft, [[x0, y0], [ix0, iy0], [ix0, iy1], [x0, y1]]);
  trap(s.bevelRight, [[x1, y0], [x1, y1], [ix1, iy1], [ix1, iy0]]);
  trap(s.bevelBottom, [[x0, y1], [ix0, iy1], [ix1, iy1], [x1, y1]]);

  const grad = ctx.createLinearGradient(ix0, iy0, ix0, iy1);
  grad.addColorStop(0, s.faceTop);
  grad.addColorStop(1, s.faceBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(ix0, iy0, ix1 - ix0, iy1 - iy0);

  ctx.strokeStyle = s.innerHighlight;
  ctx.lineWidth = Math.max(1, g.size * 0.025);
  ctx.beginPath();
  ctx.moveTo(ix0 + 0.5, iy1 - 0.5);
  ctx.lineTo(ix0 + 0.5, iy0 + 0.5);
  ctx.lineTo(ix1 - 0.5, iy0 + 0.5);
  ctx.stroke();
}

function paintFace(ctx: CanvasRenderingContext2D, g: TileGeom, s: BlockBevelShades): void {
  const grad = ctx.createLinearGradient(g.x0, g.y0, g.x0, g.y0 + g.h);
  grad.addColorStop(0, s.faceTop);
  grad.addColorStop(1, s.faceBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(g.x0, g.y0, g.w, g.h);
}

function paintInnerShadowRim(ctx: CanvasRenderingContext2D, g: TileGeom, s: BlockBevelShades, width: number): void {
  ctx.lineWidth = width;
  ctx.strokeStyle = s.bevelBottom;
  ctx.globalAlpha = 0.55;
  drawRoundedRectPath(ctx, g.x0 + width * 0.5, g.y0 + width * 0.5, g.w - width, g.h - width, g.radius);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function paintMaterial(ctx: CanvasRenderingContext2D, size: number, s: BlockBevelShades, material: SkinMaterial): void {
  switch (material) {
    case 'bevel': {
      const g = beginTile(ctx, size, 0.08);
      paintBevelFrame(ctx, g, s, 0.165);
      break;
    }
    case 'soft': {
      const g = beginTile(ctx, size, 0.22);
      paintFace(ctx, g, s);
      const glow = ctx.createRadialGradient(g.x0 + g.w * 0.35, g.y0 + g.h * 0.3, 0, g.x0 + g.w * 0.5, g.y0 + g.h * 0.5, g.w * 0.75);
      glow.addColorStop(0, 'rgba(255,255,255,0.45)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(g.x0, g.y0, g.w, g.h);
      paintInnerShadowRim(ctx, g, s, Math.max(1.5, size * 0.05));
      break;
    }
    case 'neon': {
      const g = beginTile(ctx, size, 0.12, false);
      ctx.fillStyle = mixHex(s.faceBottom, '#05071A', 0.72);
      ctx.fillRect(g.x0, g.y0, g.w, g.h);
      const inner = ctx.createRadialGradient(g.x0 + g.w / 2, g.y0 + g.h / 2, 0, g.x0 + g.w / 2, g.y0 + g.h / 2, g.w * 0.7);
      inner.addColorStop(0, hexWithAlpha(s.faceTop, 0.35));
      inner.addColorStop(1, hexWithAlpha(s.faceTop, 0));
      ctx.fillStyle = inner;
      ctx.fillRect(g.x0, g.y0, g.w, g.h);
      const lw = Math.max(1.5, size * 0.07);
      ctx.lineWidth = lw * 2.2;
      ctx.strokeStyle = hexWithAlpha(s.bevelTop, 0.35);
      drawRoundedRectPath(ctx, g.x0 + lw, g.y0 + lw, g.w - lw * 2, g.h - lw * 2, g.radius * 0.8);
      ctx.stroke();
      ctx.lineWidth = lw;
      ctx.strokeStyle = s.bevelTop;
      ctx.stroke();
      ctx.lineWidth = Math.max(1, lw * 0.4);
      ctx.strokeStyle = '#FFFFFF';
      ctx.globalAlpha = 0.8;
      ctx.stroke();
      ctx.globalAlpha = 1;
      break;
    }
    case 'wood': {
      const g = beginTile(ctx, size, 0.1);
      paintBevelFrame(ctx, g, s, 0.1);
      const rnd = noiseFrom(s.faceTop);
      ctx.lineWidth = Math.max(1, size * 0.02);
      ctx.strokeStyle = hexWithAlpha(s.bevelBottom, 0.45);
      for (let i = 0; i < 6; i++) {
        const y = g.y0 + g.h * (0.12 + i * 0.15) + rnd() * size * 0.04;
        const amp = size * (0.015 + rnd() * 0.03);
        ctx.beginPath();
        for (let x = g.x0; x <= g.x0 + g.w; x += 2) {
          const yy = y + Math.sin((x / size) * 6 + i) * amp;
          if (x === g.x0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      break;
    }
    case 'cookie': {
      const g = beginTile(ctx, size, 0.2);
      paintFace(ctx, g, s);
      ctx.lineWidth = Math.max(1.5, size * 0.07);
      ctx.strokeStyle = s.bevelTop;
      ctx.globalAlpha = 0.9;
      drawRoundedRectPath(ctx, g.x0 + ctx.lineWidth * 0.5, g.y0 + ctx.lineWidth * 0.5, g.w - ctx.lineWidth, g.h - ctx.lineWidth, g.radius);
      ctx.stroke();
      ctx.globalAlpha = 1;
      paintInnerShadowRim(ctx, g, s, Math.max(1, size * 0.03));
      const n = size >= 28 ? 4 : 3;
      const r = Math.max(0.8, size * 0.035);
      ctx.fillStyle = s.bevelBottom;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const cx = g.x0 + g.w * ((i + 1) / (n + 1));
          const cy = g.y0 + g.h * ((j + 1) / (n + 1));
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'studs': {
      const g = beginTile(ctx, size, 0.06);
      paintBevelFrame(ctx, g, s, 0.12);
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
      break;
    }
    case 'crystal': {
      const g = beginTile(ctx, size, 0.07);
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
      break;
    }
    case 'terrazzo': {
      const g = beginTile(ctx, size, 0.1);
      paintFace(ctx, g, s);
      const rnd = noiseFrom(s.faceTop);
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
      paintInnerShadowRim(ctx, g, s, Math.max(1, size * 0.04));
      break;
    }
    case 'matte': {
      const g = beginTile(ctx, size, 0.12);
      paintFace(ctx, g, s);
      ctx.lineWidth = Math.max(1, size * 0.035);
      ctx.strokeStyle = s.bevelBottom;
      drawRoundedRectPath(ctx, g.x0 + ctx.lineWidth * 0.5, g.y0 + ctx.lineWidth * 0.5, g.w - ctx.lineWidth, g.h - ctx.lineWidth, g.radius);
      ctx.stroke();
      ctx.strokeStyle = s.innerHighlight;
      ctx.beginPath();
      ctx.moveTo(g.x0 + ctx.lineWidth * 1.5, g.y0 + g.h * 0.7);
      ctx.lineTo(g.x0 + ctx.lineWidth * 1.5, g.y0 + ctx.lineWidth * 1.5);
      ctx.lineTo(g.x0 + g.w * 0.7, g.y0 + ctx.lineWidth * 1.5);
      ctx.stroke();
      break;
    }
    case 'pixel': {
      ctx.imageSmoothingEnabled = false;
      const px = Math.max(1, Math.round(size / 10));
      const g = beginTile(ctx, size, 0, false);
      ctx.fillStyle = s.faceTop;
      ctx.fillRect(g.x0, g.y0, g.w, g.h);
      ctx.fillStyle = s.bevelTop;
      ctx.fillRect(g.x0, g.y0, g.w, px * 1.5);
      ctx.fillRect(g.x0, g.y0, px * 1.5, g.h);
      ctx.fillStyle = s.bevelBottom;
      ctx.fillRect(g.x0, g.y0 + g.h - px * 1.5, g.w, px * 1.5);
      ctx.fillRect(g.x0 + g.w - px * 1.5, g.y0, px * 1.5, g.h);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(g.x0 + px * 2, g.y0 + px * 2, px, px);
      break;
    }
    case 'glass': {
      const g = beginTile(ctx, size, 0.16);
      paintFace(ctx, g, s);
      ctx.fillStyle = hexWithAlpha(s.bevelTop, 0.55);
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
      drawRoundedRectPath(ctx, g.x0 + ctx.lineWidth * 0.5, g.y0 + ctx.lineWidth * 0.5, g.w - ctx.lineWidth, g.h - ctx.lineWidth, g.radius);
      ctx.stroke();
      break;
    }
    case 'candy': {
      const g = beginTile(ctx, size, 0.26);
      paintBevelFrame(ctx, g, s, 0.1);
      const gloss = ctx.createLinearGradient(g.x0, g.y0, g.x0, g.y0 + g.h * 0.5);
      gloss.addColorStop(0, 'rgba(255,255,255,0.7)');
      gloss.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gloss;
      ctx.beginPath();
      ctx.ellipse(g.x0 + g.w / 2, g.y0 + g.h * 0.28, g.w * 0.36, g.h * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

/** Builds one block tile sprite at exact physical pixel size (callers cache the result). */
export function buildBlockSprite(pixelSize: number, shades: BlockBevelShades, material: SkinMaterial): HTMLCanvasElement {
  const size = Math.max(8, Math.round(pixelSize));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) paintMaterial(ctx, size, shades, material);
  return canvas;
}

/** Soft radial glow used for sparkles, flares and shard halos (no per-particle blur). */
export function buildGlowSprite(pixelSize: number, color: string): HTMLCanvasElement {
  const size = Math.max(8, Math.round(pixelSize));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.25, hexWithAlpha(color, 0.85));
  g.addColorStop(1, hexWithAlpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

/**
 * Horizontal light-sweep strip: a bright narrow core with a coloured falloff behind it.
 * Drawn stretched along a row (or rotated for a column). `rainbow` uses the spectrum.
 */
export function buildSweepSprite(length: number, thickness: number, color: string | 'rainbow'): HTMLCanvasElement {
  const w = Math.max(16, Math.round(length));
  const h = Math.max(4, Math.round(thickness));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const along = ctx.createLinearGradient(0, 0, w, 0);
  if (color === 'rainbow') {
    RAINBOW_STOPS.forEach((c, i) => along.addColorStop(i / (RAINBOW_STOPS.length - 1), hexWithAlpha(c, 0.75)));
  } else {
    along.addColorStop(0, hexWithAlpha(color, 0));
    along.addColorStop(0.7, hexWithAlpha(color, 0.55));
    along.addColorStop(0.9, hexWithAlpha(mixHex(color, '#FFFFFF', 0.5), 0.9));
    along.addColorStop(1, 'rgba(255,255,255,1)');
  }
  ctx.fillStyle = along;
  ctx.fillRect(0, 0, w, h);
  const across = ctx.createLinearGradient(0, 0, 0, h);
  across.addColorStop(0, 'rgba(255,255,255,0)');
  across.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  across.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, w, h);
  return canvas;
}

/** Optional board surface texture painted behind the empty cells. */
export function paintBoardTexture(ctx: CanvasRenderingContext2D, skin: SkinDefinition, x: number, y: number, w: number, h: number): void {
  if (skin.boardTexture !== 'wood') return;
  const rnd = noiseFrom(skin.id);
  ctx.save();
  ctx.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const yy = y + (i / 26) * h + rnd() * 6;
    ctx.strokeStyle = hexWithAlpha(i % 3 === 0 ? skin.boardOuterFrame : skin.emptyCell, 0.35 + rnd() * 0.3);
    ctx.beginPath();
    for (let xx = x; xx <= x + w; xx += 6) {
      const wave = Math.sin(xx / 38 + i * 1.7) * 2.5;
      if (xx === x) ctx.moveTo(xx, yy + wave);
      else ctx.lineTo(xx, yy + wave);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------
// Gallery thumbnails (small, cached as data URLs)
// ---------------------------------------------------------------------------------------

const THUMB_PATTERN: ReadonlyArray<readonly [number, number, BlockColorId]> = [
  [0, 0, 'blue'], [0, 1, 'blue'], [1, 1, 'blue'], [1, 0, 'cyan'], [2, 0, 'cyan'],
  [3, 0, 'green'], [4, 0, 'green'], [4, 1, 'green'], [3, 2, 'purple'], [4, 2, 'purple'],
  [0, 4, 'yellow'], [1, 4, 'yellow'], [2, 4, 'yellow'], [2, 3, 'orange'], [3, 4, 'red'], [4, 4, 'red'],
];

const thumbnailCache = new Map<string, string>();

export function getSkinThumbnail(id: ColorPaletteId, width: number, height: number, dpr: number): string {
  const key = `${id}|${width}|${height}|${dpr}`;
  const cached = thumbnailCache.get(key);
  if (cached) return cached;

  const skin = SKINS_BY_ID[id];
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.scale(dpr, dpr);
  ctx.fillStyle = skin.appBg;
  ctx.fillRect(0, 0, width, height);

  const cells = 5;
  const cell = Math.floor(Math.min(width, height) * 0.14);
  const board = cell * cells;
  const pad = Math.max(3, Math.round(cell * 0.35));
  const bx = (width - board) / 2;
  const by = (height - board) / 2;
  ctx.fillStyle = skin.boardOuterFrame;
  drawRoundedRectPath(ctx, bx - pad, by - pad, board + pad * 2, board + pad * 2, pad);
  ctx.fill();
  ctx.fillStyle = skin.boardInterior;
  ctx.fillRect(bx, by, board, board);
  paintBoardTexture(ctx, skin, bx, by, board, board);
  ctx.fillStyle = skin.emptyCell;
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      drawRoundedRectPath(ctx, bx + c * cell + 1, by + r * cell + 1, cell - 2, cell - 2, 2);
      ctx.fill();
    }
  }
  const sprites = new Map<BlockColorId, HTMLCanvasElement>();
  for (const [c, r, color] of THUMB_PATTERN) {
    let sprite = sprites.get(color);
    if (!sprite) {
      sprite = buildBlockSprite(cell * dpr, skin.blocks[color], skin.material);
      sprites.set(color, sprite);
    }
    ctx.drawImage(sprite, bx + c * cell, by + r * cell, cell, cell);
  }
  const url = canvas.toDataURL('image/png');
  thumbnailCache.set(key, url);
  return url;
}
