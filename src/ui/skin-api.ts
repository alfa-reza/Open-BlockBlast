import type { BlockColorId } from '../core/types';

/** The saved `settings.palette` remains a string so future skins need no type edits. */
export type ColorPaletteId = string;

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

export interface SkinBlock {
  /** Physical pixel size in a cached sprite; coordinates start at (0, 0). */
  readonly size: number;
  /** Cosmetic identifier only: it never constrains the displayed hue. */
  readonly colorId: BlockColorId;
  /** Resolved face colour for this skin. */
  readonly color: string;
  readonly shades: BlockBevelShades;
  /** Effective device-pixel ratio used for the sprite. */
  readonly scale: number;
}

export interface SkinRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface SkinCell extends SkinRect {
  readonly size: number;
}

export interface SkinBoard extends SkinRect {
  /** Number of cells per axis: 8 in-game, 5 in gallery previews. */
  readonly cellCount: number;
  readonly cellSize: number;
}

export interface TileGeometry {
  readonly size: number;
  readonly x0: number;
  readonly y0: number;
  readonly w: number;
  readonly h: number;
  readonly radius: number;
}

/** Small reusable drawing vocabulary; skins may always use raw Canvas 2D instead. */
export interface SkinDrawingHelpers {
  readonly roundedRect: (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) => void;
  /** Saves context and clips to the tile. Pair with ctx.restore() in the skin callback. */
  readonly beginTile: (ctx: CanvasRenderingContext2D, size: number, radiusRatio: number, backing?: boolean) => TileGeometry;
  readonly paintBevelFrame: (ctx: CanvasRenderingContext2D, geometry: TileGeometry, shades: BlockBevelShades, ratio: number) => void;
  readonly paintFace: (ctx: CanvasRenderingContext2D, geometry: TileGeometry, shades: BlockBevelShades) => void;
  readonly paintInnerShadowRim: (ctx: CanvasRenderingContext2D, geometry: TileGeometry, shades: BlockBevelShades, width: number) => void;
  /** Reproduces the original Classic/Vivid bevel. Handles save/restore internally. */
  readonly drawBeveledBlock: (ctx: CanvasRenderingContext2D, size: number, shades: BlockBevelShades, ratio?: number) => void;
  readonly drawHeart: (ctx: CanvasRenderingContext2D, x: number, y: number, size: number, fill: string) => void;
  readonly drawStar: (ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string, points?: number) => void;
  readonly mixHex: (a: string, b: string, amount: number) => string;
  readonly hexWithAlpha: (color: string, alpha: number) => string;
  /** Deterministic local noise for reproducible grain/flecks; never gameplay RNG. */
  readonly noiseFrom: (seed: string) => () => number;
}

export type SkinBackground =
  | { readonly kind: 'solid'; readonly color: string }
  | { readonly kind: 'linear'; readonly angle: number; readonly stops: readonly [string, string, ...string[]] };

export interface SkinDefinition {
  /** Stable persisted ID; a-z, 0-9 and hyphens, starting with a letter. */
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  /** Free-form material description, never used by a renderer switch. */
  readonly material: string;
  readonly appBg: string;
  readonly background?: SkinBackground;
  readonly boardOuterFrame: string;
  readonly boardFrameBorder: string;
  readonly boardInterior: string;
  readonly emptyCell: string;
  readonly gridLine: string;
  readonly hudText: string;
  readonly hudBest: string;
  readonly sparkle: string;
  /** Use nearest-neighbour sprite scaling (useful for pixel art). Default: false. */
  readonly pixelated?: boolean;
  readonly blocks: Readonly<Record<BlockColorId, BlockBevelShades>>;
  /** Required; called only when a sprite is generated, not each gameplay frame. */
  readonly drawBlock: (ctx: CanvasRenderingContext2D, block: SkinBlock, helpers: SkinDrawingHelpers) => void;
  /** Optional; called when board/thumbnail cache is built. */
  readonly drawEmptyCell?: (ctx: CanvasRenderingContext2D, cell: SkinCell, helpers: SkinDrawingHelpers) => void;
  readonly drawBoardTexture?: (ctx: CanvasRenderingContext2D, board: SkinBoard, helpers: SkinDrawingHelpers) => void;
  /** Optional: replaces the default frame/interior when board cache is built. */
  readonly drawBoardFrame?: (ctx: CanvasRenderingContext2D, board: SkinBoard, helpers: SkinDrawingHelpers) => void;
  /** Optional static background art, drawn on an independent canvas only on resize/skin change. */
  readonly drawBackground?: (ctx: CanvasRenderingContext2D, rect: SkinRect, helpers: SkinDrawingHelpers) => void;
  /** Optional cached fragment sprite; defaults to `drawBlock`. */
  readonly drawFragment?: (ctx: CanvasRenderingContext2D, block: SkinBlock, helpers: SkinDrawingHelpers) => void;
  /** Optional cached sparkle sprite; defaults to the shared radial glow. */
  readonly drawParticle?: (ctx: CanvasRenderingContext2D, block: SkinBlock, helpers: SkinDrawingHelpers) => void;
}

/** Provides compile-time checking for a one-file skin contribution. */
export function defineSkin<T extends SkinDefinition>(skin: T): T {
  return skin;
}

export { blockSet, shadesFromBase } from './skin-drawing';