# Skin API (Current Implementation)

Place one `skin.ts` in `skins/<directory>/`. Its imports, from that directory, are:

```ts
import { defineSkin, blockSet, type SkinBlock, type SkinDrawingHelpers } from '../../src/ui/skin-api';
```

The file must `export default defineSkin({...})`. `src/ui/skins.ts` discovers all `skins/*/skin.ts` with Vite's **eager** `import.meta.glob`, validates each module, orders Classic first and Vivid second then the rest by ID, and builds the gallery. No registry edit is needed. File/directory name can differ from an existing persisted ID (`cookie-box` / `cookie` is a legacy example), but for new skins make them match.

## Required Definition

`defineSkin<T extends SkinDefinition>(skin: T): T` checks types at compile time. Runtime validation throws an actionable file/field error for malformed bundled modules and duplicate IDs.

| Field | Meaning |
|---|---|
| `id: string` | Stable persistence ID, pattern `^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$`. Never change it after release. |
| `name: string`, `material: string` | Nonempty display name and free-form material description. Material **never** selects a central renderer branch. |
| `appBg: string` | Solid fallback background colour (`#RGB` or `#RRGGBB`). |
| `boardOuterFrame`, `boardFrameBorder`, `boardInterior`, `emptyCell`, `gridLine` | All required hex colours. |
| `hudText`, `hudBest`, `sparkle` | Required hex HUD and effect colours. Provide readable text contrast. |
| `blocks: Record<BlockColorId, BlockBevelShades>` | Exactly seven mappings: `blue`, `green`, `red`, `yellow`, `cyan`, `purple`, `orange`. These are **internal identifiers**, not required visible hues. |
| `drawBlock(ctx, block, helpers)` | Required. Renders the whole block sprite. Use raw Canvas 2D or the helpers. |

`BlockBevelShades` contains hex `faceTop`, `faceBottom`, `bevelTop`, `bevelLeft`, `bevelRight`, `bevelBottom`, `glow`; `innerHighlight` is a nonempty CSS colour (RGBA accepted). Use `blockSet({ blue: '#...', ... }, depth?, highlight?)` to derive seven complete shade sets. You may supply individual shade objects instead. `shadesFromBase(base, depth?, highlight?)` derives one shade set. Both are exported by `skin-api.ts`.

Optional metadata:

```ts
description?: string;
material: string;            // Required, free-form, no central enum.
pixelated?: boolean;         // Nearest-neighbour sprite scaling, false by default.
background?:
  | { kind: 'solid'; color: string }
  | { kind: 'linear'; angle: number; stops: [string, string, ...string[]] };
```

The background config is a CSS layer behind the board. Angles are degrees; stops are hex. When omitted, `appBg` is used. A user's personal photo overrides this background without changing the skin or its cached sprites.

## Drawing Callbacks

The drawing callback receives a `CanvasRenderingContext2D` and only rendering inputs, **never** game state, board contents, score or RNG:

```ts
drawBlock(ctx, block, helpers) { /* required */ }
drawEmptyCell?(ctx, cell, helpers) { /* optional */ }
drawBoardTexture?(ctx, board, helpers) { /* optional */ }
drawBoardFrame?(ctx, board, helpers) { /* optional; replaces default frame */ }
drawBackground?(ctx, rect, helpers) { /* optional static art */ }
drawFragment?(ctx, block, helpers) { /* optional; defaults to drawBlock */ }
drawParticle?(ctx, block, helpers) { /* optional; defaults to a glow sprite */ }
```

- `SkinBlock`: `size` is the **physical pixel** side of a separate sprite canvas; its origin is `(0,0)`. `colorId` is one of the seven internal IDs; `color` is the resolved `shades.faceTop`; `shades` is the full mapping; `scale` is effective DPR. The same hook generates board, tray, drag, ghost and gallery sprites. Do not call `ctx.scale(scale, scale)` inside the block callback.
- `SkinCell`: `{x, y, width, height, size}` is an empty cell in CSS-pixel coordinates of a DPR-scaled cached board canvas.
- `SkinBoard`: `{x, y, width, height, cellSize, cellCount}` is a board rect, with `cellCount=8` in-game and `5` in thumbnails. `drawBoardTexture` is called once behind empty cells. `drawBoardFrame` replaces the default frame **and** board interior, so draw both.
- `SkinRect`: `{x, y, width, height}` is the app background. `drawBackground` is drawn on an independent static canvas only on skin change or viewport resize. It is hidden while a personal photo is active.
- `drawFragment` builds a cached sprite per block ID at board-cell size and is used by the existing capped shard pool. `drawParticle` builds a cached 64px per-ID sparkle sprite; no per-particle callback is made in the animation loop.
- The host calls `ctx.save()` / `ctx.restore()` around each hook. If you call `helpers.beginTile()`, **you must call `ctx.restore()` once** to close its clip. Avoid unbounded loops or side effects. Drawing is deterministic for identical inputs; `helpers.noiseFrom('stable-seed')` is a tiny local drawing-noise stream, not gameplay RNG. Seed by ID/colour, not the wall clock.

## Helpers

Available on `SkinDrawingHelpers`:

- `roundedRect(ctx,x,y,w,h,radius)` creates a path; fill or stroke it yourself.
- `beginTile(ctx,size,radiusRatio,backing=true)` paints optional shadow, saves context and clips to rounded tile; returns `{size,x0,y0,w,h,radius}`. Close with `ctx.restore()`.
- `paintBevelFrame(ctx,geometry,shades,bevelRatio)` and `paintFace(ctx,geometry,shades)` paint relief/gradient face inside a clipped tile.
- `paintInnerShadowRim(ctx,geometry,shades,width)` paints subtle rim.
- `drawBeveledBlock(ctx,size,shades,bevelRatio=0.165)` paints the original Classic bevel, including balanced save/restore.
- `drawHeart(ctx,x,y,size,fill)` and `drawStar(ctx,x,y,radius,fill,points=5)` paint vector motifs. Ordinary Canvas paths are always allowed for other motifs.
- `mixHex(colorA,colorB,amount)`, `hexWithAlpha(color,alpha)`, `noiseFrom(seed)` for shading and deterministic textures.

## Caching and Validation

The active renderer caches **one** skin's seven board, seven tray, optional fragment, optional sparkle and board-layer sprites, keyed by skin ID, cell sizes and DPR. Skin switching/resize regenerates only affected caches. Gallery thumbnails use the same hooks at 104x76 CSS pixels and a bounded 48-item cache. `drawBlock` is **not called on each animation frame**. No remote assets, base64 skin payloads, or new dependencies are needed.

```bash
npx tsc --noEmit
npx vitest run
npm run build
```

The normal output is exactly one `skins/<your-id>/skin.ts` file. Trusted repository contributions are reviewed before bundling; TypeScript and Canvas isolation are not a security sandbox. Cosmetic per-block variants/RNG are not implemented. A photo background is user-controlled outside this API and skins must never read it.

The reference examples and template are source material for copying into `skins/<id>/skin.ts`: their `../../src/ui/skin-api` imports intentionally resolve **after relocation**. Do not add files under `skills/` to the runtime glob or copy an example unchanged with a duplicate ID.