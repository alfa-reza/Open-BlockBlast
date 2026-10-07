/// <reference types="vite/client" />
import { BLOCK_COLORS, type BlockColorId } from '../core/types';
import type { BlockBevelShades, ColorPaletteId, SkinDefinition } from './skin-api';
import {
  RAINBOW_STOPS,
  buildGlowSprite,
  buildSweepSprite,
  createSkinSprite,
  drawRoundedRectPath,
  drawSkinBackground,
  drawSkinBackgroundBase,
  drawSkinBoardFrame,
  drawSkinBoardTexture,
  drawSkinEmptyCell,
  shadesFromBase,
} from './skin-drawing';

export type { BlockBevelShades, ColorPaletteId, SkinDefinition } from './skin-api';
export {
  RAINBOW_STOPS,
  buildGlowSprite,
  buildSweepSprite,
  createSkinSprite,
  drawRoundedRectPath,
  drawSkinBackground,
  drawSkinBackgroundBase,
  drawSkinBoardFrame,
  drawSkinBoardTexture,
  drawSkinEmptyCell,
  shadesFromBase,
};

const HEX = /^#(?:[\da-f]{3}|[\da-f]{6})$/i;
const ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const CORE_FIELDS = [
  'appBg', 'boardOuterFrame', 'boardFrameBorder', 'boardInterior',
  'emptyCell', 'gridLine', 'hudText', 'hudBest', 'sparkle',
] as const;
const SHADE_FIELDS: ReadonlyArray<keyof BlockBevelShades> = [
  'faceTop', 'faceBottom', 'bevelTop', 'bevelLeft', 'bevelRight', 'bevelBottom', 'innerHighlight', 'glow',
];
const HOOKS = [
  'drawBlock', 'drawEmptyCell', 'drawBoardTexture', 'drawBoardFrame',
  'drawBackground', 'drawFragment', 'drawParticle',
] as const;

function invalid(path: string, issue: string): never {
  throw new Error(`Invalid skin at ${path}: ${issue}. See skills/skins-generator/references/skin-api.md.`);
}

/** Validate executable, build-time skin contributions and report the exact broken path/field. */
export function validateSkin(path: string, value: unknown): SkinDefinition {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(path, 'default export must be defineSkin({...})');
  const skin = value as Record<string, unknown>;
  if (typeof skin.id !== 'string' || !ID.test(skin.id)) invalid(path, 'id must be lowercase a-z, 0-9 or single hyphens, starting with a letter');
  for (const field of ['name', 'material'] as const) {
    if (typeof skin[field] !== 'string' || !skin[field].trim()) invalid(path, `${field} must be a nonempty string`);
  }
  if (skin.description !== undefined && typeof skin.description !== 'string') invalid(path, 'description must be a string');
  for (const field of CORE_FIELDS) {
    if (typeof skin[field] !== 'string' || !HEX.test(skin[field])) invalid(path, `${field} must be a #RGB or #RRGGBB colour`);
  }
  if (skin.background !== undefined) {
    const bg = skin.background;
    if (!bg || typeof bg !== 'object' || Array.isArray(bg)) invalid(path, 'background must be a solid or linear background object');
    const b = bg as Record<string, unknown>;
    if (b.kind === 'solid') {
      if (typeof b.color !== 'string' || !HEX.test(b.color)) invalid(path, 'background.color must be a hex colour');
    } else if (b.kind === 'linear') {
      if (typeof b.angle !== 'number' || !Number.isFinite(b.angle)) invalid(path, 'background.angle must be finite');
      if (!Array.isArray(b.stops) || b.stops.length < 2 || !b.stops.every((s) => typeof s === 'string' && HEX.test(s))) invalid(path, 'background.stops must contain at least two hex colours');
    } else invalid(path, 'background.kind must be solid or linear');
  }
  if (!skin.blocks || typeof skin.blocks !== 'object' || Array.isArray(skin.blocks)) invalid(path, 'blocks must map all seven BlockColorId values');
  const blocks = skin.blocks as Record<string, unknown>;
  if (Object.keys(blocks).length !== BLOCK_COLORS.length) invalid(path, 'blocks must contain exactly seven colour mappings');
  for (const color of BLOCK_COLORS) {
    const shades = blocks[color];
    if (!shades || typeof shades !== 'object' || Array.isArray(shades)) invalid(path, `blocks.${color} is missing`);
    const record = shades as Record<string, unknown>;
    for (const field of SHADE_FIELDS) {
      const v = record[field];
      if (typeof v !== 'string' || !v.trim() || (field !== 'innerHighlight' && !HEX.test(v))) {
        invalid(path, `blocks.${color}.${field} must be ${field === 'innerHighlight' ? 'a nonempty CSS colour' : 'a hex colour'}`);
      }
    }
  }
  for (const hook of HOOKS) {
    if ((hook === 'drawBlock' || skin[hook] !== undefined) && typeof skin[hook] !== 'function') invalid(path, `${hook} must be a function`);
  }
  if (skin.pixelated !== undefined && typeof skin.pixelated !== 'boolean') invalid(path, 'pixelated must be a boolean');
  return value as SkinDefinition;
}

export interface SkinRegistry {
  readonly skins: readonly SkinDefinition[];
  readonly byId: Readonly<Record<string, SkinDefinition>>;
  readonly ids: readonly string[];
}

/** Pass a module map in tests; Vite supplies it via import.meta.glob in the application. */
export function createSkinRegistry(modules: Record<string, unknown>): SkinRegistry {
  const byId: Record<string, SkinDefinition> = Object.create(null) as Record<string, SkinDefinition>;
  const paths = new Map<string, string>();
  for (const [path, value] of Object.entries(modules).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
    if (!/\/skins\/[^/]+\/skin\.ts$/.test(path)) invalid(path, 'expected skins/<directory>/skin.ts');
    const skin = validateSkin(path, value);
    if (byId[skin.id]) invalid(path, `duplicate id "${skin.id}" also declared in ${paths.get(skin.id)}`);
    byId[skin.id] = skin;
    paths.set(skin.id, path);
  }
  if (!byId.classic) throw new Error('Skin registry requires skins/classic/skin.ts with id "classic".');
  if (!byId.vivid) throw new Error('Skin registry requires a skin with id "vivid" for saved settings.');
  const skins = Object.values(byId).sort((a, b) => {
    const order = (id: string) => id === 'classic' ? 0 : id === 'vivid' ? 1 : 2;
    return order(a.id) - order(b.id) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
  return { skins, byId, ids: skins.map((skin) => skin.id) };
}

// Eager modules are bundled locally, so a new valid one-file skin appears in dev & build.
const discoveredModules = import.meta.glob('../../skins/*/skin.ts', { eager: true, import: 'default' }) as Record<string, unknown>;
const registry = createSkinRegistry(discoveredModules);
export const SKINS = registry.skins;
export const SKINS_BY_ID = registry.byId;
export const SKIN_IDS = registry.ids;
export const THEME_PALETTES = SKINS_BY_ID;

export function isSkinId(value: unknown): value is ColorPaletteId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(SKINS_BY_ID, value);
}

export function getSkin(id: string): SkinDefinition {
  return SKINS_BY_ID[id] ?? SKINS_BY_ID.classic;
}

/** Random skin choice never uses gameplay RNG; it excludes the active skin. */
export function pickRandomSkin(current: ColorPaletteId, random: () => number = Math.random): ColorPaletteId {
  const others = SKIN_IDS.filter((id) => id !== current);
  if (others.length === 0) return 'classic';
  const n = random();
  return others[Math.min(others.length - 1, Math.max(0, Math.floor((Number.isFinite(n) ? n : 0) * others.length)))];
}

const THUMB_PATTERN: ReadonlyArray<readonly [number, number, BlockColorId]> = [
  [0, 0, 'blue'], [0, 1, 'blue'], [1, 1, 'blue'], [1, 0, 'cyan'], [2, 0, 'cyan'],
  [3, 0, 'green'], [4, 0, 'green'], [4, 1, 'green'], [3, 2, 'purple'], [4, 2, 'purple'],
  [0, 4, 'yellow'], [1, 4, 'yellow'], [2, 4, 'yellow'], [2, 3, 'orange'], [3, 4, 'red'], [4, 4, 'red'],
];

const thumbnailCache = new Map<string, string>();
const THUMB_CACHE_LIMIT = 48;

function thumbnailKey(id: string, width: number, height: number, dpr: number): string {
  return `${id}|${width}|${height}|${Math.max(1, Math.min(2, dpr))}`;
}

/** Non-generating lookup; lets the gallery open before the uncached artwork is drawn. */
export function getCachedSkinThumbnail(id: ColorPaletteId, width: number, height: number, dpr: number): string | null {
  return thumbnailCache.get(thumbnailKey(getSkin(id).id, width, height, dpr)) ?? null;
}

/** Thumbnail uses exactly the same block/board/background hooks as gameplay, at preview size. */
export function getSkinThumbnail(id: ColorPaletteId, width: number, height: number, dpr: number): string {
  const skin = getSkin(id);
  const ratio = Math.max(1, Math.min(2, dpr));
  const key = thumbnailKey(skin.id, width, height, ratio);
  const cached = thumbnailCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.scale(ratio, ratio);
  drawSkinBackgroundBase(ctx, skin, { x: 0, y: 0, width, height });
  drawSkinBackground(ctx, skin, { x: 0, y: 0, width, height });

  const count = 5;
  const cellSize = Math.floor(Math.min(width, height) * 0.14);
  const boardSize = cellSize * count;
  const pad = Math.max(3, Math.round(cellSize * 0.35));
  const x = (width - boardSize) / 2;
  const y = (height - boardSize) / 2;
  drawSkinBoardFrame(ctx, skin, { x: x - pad, y: y - pad, width: boardSize + pad * 2, height: boardSize + pad * 2, cellCount: count, cellSize });
  drawSkinBoardTexture(ctx, skin, { x, y, width: boardSize, height: boardSize, cellCount: count, cellSize });
  for (let r = 0; r < count; r++) for (let c = 0; c < count; c++) {
    drawSkinEmptyCell(ctx, skin, { x: x + c * cellSize, y: y + r * cellSize, size: cellSize, width: cellSize, height: cellSize });
  }
  const sprites = new Map<BlockColorId, HTMLCanvasElement>();
  for (const [c, r, color] of THUMB_PATTERN) {
    let sprite = sprites.get(color);
    if (!sprite) {
      sprite = createSkinSprite(skin, color, cellSize * ratio, ratio);
      sprites.set(color, sprite);
    }
    ctx.drawImage(sprite, x + c * cellSize, y + r * cellSize, cellSize, cellSize);
  }
  const url = canvas.toDataURL('image/png');
  if (thumbnailCache.size >= THUMB_CACHE_LIMIT) thumbnailCache.delete(thumbnailCache.keys().next().value!);
  thumbnailCache.set(key, url);
  return url;
}
