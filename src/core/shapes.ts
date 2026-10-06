import {
  BOARD_SIZE,
  BLOCK_COLORS,
  type BlockColorId,
  type CellCoord,
  type ShapeDefinition,
  type ShapeFamilyId,
  type TrayPiece,
} from './types';

export interface FamilyWeightSpec {
  readonly family: ShapeFamilyId;
  readonly weight: number;
}

/**
 * Relative family weights from PRD Section 5.1.
 * Sampling selects a family first, then samples an orientation within that family,
 * preventing families with 4–8 rotations from unintentionally dominating.
 */
export const DEFAULT_FAMILY_WEIGHTS: readonly FamilyWeightSpec[] = [
  { family: 'monomino', weight: 3 },
  { family: 'domino', weight: 8 },
  { family: 'line_3_5', weight: 20 },
  { family: 'square_2', weight: 12 },
  { family: 'square_3', weight: 5 },
  { family: 'rect_2x3', weight: 10 },
  { family: 'corner_small', weight: 12 },
  { family: 'tetromino_lj', weight: 10 },
  { family: 'tetromino_t', weight: 8 },
  { family: 'tetromino_sz', weight: 6 },
  { family: 'corner_large', weight: 6 },
] as const;

export function normalizeCells(raw: readonly CellCoord[]): CellCoord[] {
  let minRow = Infinity;
  let minCol = Infinity;
  for (const c of raw) {
    if (c.row < minRow) minRow = c.row;
    if (c.col < minCol) minCol = c.col;
  }
  const seen = new Set<string>();
  const normalized: CellCoord[] = [];
  for (const c of raw) {
    const row = c.row - minRow;
    const col = c.col - minCol;
    const key = `${row},${col}`;
    if (!seen.has(key)) {
      seen.add(key);
      normalized.push({ row, col });
    }
  }
  normalized.sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));
  return normalized;
}

function rotate90Clockwise(cells: readonly CellCoord[]): CellCoord[] {
  return normalizeCells(cells.map((c) => ({ row: c.col, col: -c.row })));
}

function reflectHorizontal(cells: readonly CellCoord[]): CellCoord[] {
  return normalizeCells(cells.map((c) => ({ row: c.row, col: -c.col })));
}

export function cellsSignature(cells: readonly CellCoord[]): string {
  const norm = normalizeCells(cells);
  return norm.map((c) => `${c.row}:${c.col}`).join('|');
}

function computeBounds(cells: readonly CellCoord[]): { rows: number; cols: number } {
  let maxR = 0;
  let maxC = 0;
  for (const c of cells) {
    if (c.row > maxR) maxR = c.row;
    if (c.col > maxC) maxC = c.col;
  }
  return { rows: maxR + 1, cols: maxC + 1 };
}

function generateUniqueVariants(
  baseCoords: ReadonlyArray<readonly [number, number]>,
  includeMirrors: boolean
): CellCoord[][] {
  const base = normalizeCells(baseCoords.map(([row, col]) => ({ row, col })));
  const seeds = includeMirrors ? [base, reflectHorizontal(base)] : [base];
  const seen = new Set<string>();
  const results: CellCoord[][] = [];

  for (const seed of seeds) {
    let cur = seed;
    for (let rot = 0; rot < 4; rot++) {
      const sig = cellsSignature(cur);
      if (!seen.has(sig)) {
        seen.add(sig);
        results.push(cur);
      }
      cur = rotate90Clockwise(cur);
    }
  }
  return results;
}

interface CatalogSeedGroup {
  readonly idPrefix: string;
  readonly labelPrefix: string;
  readonly family: ShapeFamilyId;
  readonly color: BlockColorId;
  readonly includeMirrors: boolean;
  readonly baseCoords: ReadonlyArray<readonly [number, number]>;
}

const CATALOG_SEED_GROUPS: readonly CatalogSeedGroup[] = [
  {
    idPrefix: 'mono_1',
    labelPrefix: 'Single block',
    family: 'monomino',
    color: 'yellow',
    includeMirrors: false,
    baseCoords: [[0, 0]],
  },
  {
    idPrefix: 'domino_2',
    labelPrefix: 'Domino',
    family: 'domino',
    color: 'cyan',
    includeMirrors: false,
    baseCoords: [
      [0, 0],
      [0, 1],
    ],
  },
  {
    idPrefix: 'line_3',
    labelPrefix: '3-cell bar',
    family: 'line_3_5',
    color: 'orange',
    includeMirrors: false,
    baseCoords: [
      [0, 0],
      [0, 1],
      [0, 2],
    ],
  },
  {
    idPrefix: 'line_4',
    labelPrefix: '4-cell bar',
    family: 'line_3_5',
    color: 'cyan',
    includeMirrors: false,
    baseCoords: [
      [0, 0],
      [0, 1],
      [0, 2],
      [0, 3],
    ],
  },
  {
    idPrefix: 'line_5',
    labelPrefix: '5-cell bar',
    family: 'line_3_5',
    color: 'red',
    includeMirrors: false,
    baseCoords: [
      [0, 0],
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
    ],
  },
  {
    idPrefix: 'sq_2x2',
    labelPrefix: '2 by 2 square',
    family: 'square_2',
    color: 'blue',
    includeMirrors: false,
    baseCoords: [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ],
  },
  {
    idPrefix: 'sq_3x3',
    labelPrefix: '3 by 3 square',
    family: 'square_3',
    color: 'orange',
    includeMirrors: false,
    baseCoords: [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 1],
      [1, 2],
      [2, 0],
      [2, 1],
      [2, 2],
    ],
  },
  {
    idPrefix: 'rect_2x3',
    labelPrefix: '2 by 3 rectangle',
    family: 'rect_2x3',
    color: 'red',
    includeMirrors: false,
    baseCoords: [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 1],
      [1, 2],
    ],
  },
  {
    idPrefix: 'corner_sm',
    labelPrefix: 'Small corner',
    family: 'corner_small',
    color: 'green',
    includeMirrors: false,
    baseCoords: [
      [0, 0],
      [0, 1],
      [1, 0],
    ],
  },
  {
    idPrefix: 'tet_lj',
    labelPrefix: 'L block',
    family: 'tetromino_lj',
    color: 'yellow',
    includeMirrors: true,
    baseCoords: [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
    ],
  },
  {
    idPrefix: 'tet_t',
    labelPrefix: 'T block',
    family: 'tetromino_t',
    color: 'purple',
    includeMirrors: false,
    baseCoords: [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 1],
    ],
  },
  {
    idPrefix: 'tet_sz',
    labelPrefix: 'Zigzag block',
    family: 'tetromino_sz',
    color: 'green',
    includeMirrors: true,
    baseCoords: [
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 1],
    ],
  },
  {
    idPrefix: 'corner_lg',
    labelPrefix: 'Large 3 by 3 corner',
    family: 'corner_large',
    color: 'purple',
    includeMirrors: false,
    baseCoords: [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 0],
      [2, 0],
    ],
  },
];

function buildCatalog(): readonly ShapeDefinition[] {
  const globalSignatures = new Set<string>();
  const shapes: ShapeDefinition[] = [];

  for (const group of CATALOG_SEED_GROUPS) {
    const variants = generateUniqueVariants(group.baseCoords, group.includeMirrors);
    variants.forEach((cells, idx) => {
      const sig = cellsSignature(cells);
      if (globalSignatures.has(sig)) return;
      globalSignatures.add(sig);

      const { rows, cols } = computeBounds(cells);
      if (cells.length === 0 || rows > BOARD_SIZE || cols > BOARD_SIZE) {
        throw new Error(`Invalid shape geometry in group ${group.idPrefix}`);
      }

      const id = variants.length === 1 ? group.idPrefix : `${group.idPrefix}_${idx}`;
      const orientDesc =
        variants.length === 1
          ? group.labelPrefix
          : rows !== cols
          ? `${group.labelPrefix} (${rows}×${cols})`
          : `${group.labelPrefix} #${idx + 1}`;

      shapes.push({
        id,
        name: orientDesc,
        family: group.family,
        cells,
        rows,
        cols,
        defaultColor: group.color,
      });
    });
  }

  return shapes;
}

export const SHAPE_CATALOG: readonly ShapeDefinition[] = buildCatalog();

export const SHAPES_BY_ID: ReadonlyMap<string, ShapeDefinition> = new Map(
  SHAPE_CATALOG.map((s) => [s.id, s])
);

export const SHAPES_BY_FAMILY: ReadonlyMap<
  ShapeFamilyId,
  readonly ShapeDefinition[]
> = (() => {
  const map = new Map<ShapeFamilyId, ShapeDefinition[]>();
  for (const shape of SHAPE_CATALOG) {
    const arr = map.get(shape.family);
    if (arr) {
      arr.push(shape);
    } else {
      map.set(shape.family, [shape]);
    }
  }
  return map;
})();

export function isValidBlockColor(color: unknown): color is BlockColorId {
  return (
    typeof color === 'string' &&
    (BLOCK_COLORS as readonly string[]).includes(color)
  );
}

export function createTrayPiece(
  shape: ShapeDefinition,
  color: BlockColorId,
  instanceId: string
): TrayPiece {
  return {
    instanceId,
    shapeId: shape.id,
    color,
    cells: shape.cells,
    rows: shape.rows,
    cols: shape.cols,
  };
}
