import {
  BOARD_CELL_COUNT,
  BLOCK_COLORS,
  type BlockColorId,
  type Board,
  type BoardCell,
  type RngState,
  type ShapeDefinition,
  type TrayTuple,
} from './types';
import {
  countOccupiedCells,
  hasLegalPlacement,
  listLegalAnchors,
  placeAndClear,
} from './board';
import { pickWeightedIndex, shuffleArray } from './rng';
import {
  DEFAULT_FAMILY_WEIGHTS,
  SHAPES_BY_FAMILY,
  SHAPES_BY_ID,
  SHAPE_CATALOG,
  createTrayPiece,
  type FamilyWeightSpec,
} from './shapes';
import { evaluateTraySolvability } from './solver';

export {
  canCompleteTray,
  evaluateTraySolvability,
  type SolvabilityEvaluation,
  type SolvabilityStatus,
  type SolvablePieceInput,
} from './solver';

export interface GeneratorOptions {
  readonly familyWeights?: readonly FamilyWeightSpec[];
  readonly maxCandidateAttempts?: number;
  readonly sharedNodeBudget?: number;
  readonly idNamespace?: string;
}

export interface GenerateTrayResult {
  readonly tray: TrayTuple;
  readonly rng: RngState;
  readonly usedFallback: boolean;
  readonly attemptsUsed: number;
  readonly nodesVisited: number;
}

const DEFAULT_MAX_CANDIDATE_ATTEMPTS = 12;
/**
 * Deterministic work bounds (search nodes, never wall-clock time):
 * - at most 3,000 nodes for one whole deal, so a deal can never become a long task;
 * - at most 1,000 nodes per candidate, so one hard candidate cannot starve the others.
 */
const DEFAULT_SHARED_NODE_BUDGET = 3_000;
const PER_CANDIDATE_NODE_CAP = 1_000;

function samplePieceColor(
  rng: RngState,
  shape: ShapeDefinition,
  usedColors: readonly BlockColorId[]
): { color: BlockColorId; rng: RngState } {
  const weights = BLOCK_COLORS.map((color) => {
    let w = color === shape.defaultColor ? 1.4 : 1.0;
    if (usedColors.includes(color)) {
      w *= 0.25;
    }
    return w;
  });
  const pick = pickWeightedIndex(rng, weights);
  return {
    color: BLOCK_COLORS[pick.index],
    rng: pick.rng,
  };
}

function sampleWeightedShape(
  rng: RngState,
  familyWeights: readonly FamilyWeightSpec[],
  chosenSoFar: readonly ShapeDefinition[]
): { shape: ShapeDefinition; rng: RngState } {
  const activeSpecs = familyWeights.filter(
    (spec) => spec.weight > 0 && (SHAPES_BY_FAMILY.get(spec.family)?.length ?? 0) > 0
  );

  const famWeights = activeSpecs.map((spec) => {
    const sameFamilyCount = chosenSoFar.filter((s) => s.family === spec.family).length;
    if (sameFamilyCount === 0) return spec.weight;
    if (sameFamilyCount === 1) return spec.weight * 0.55;
    return spec.weight * 0.2;
  });

  const famPick = pickWeightedIndex(rng, famWeights);
  let curRng = famPick.rng;
  const chosenFamily = activeSpecs[famPick.index].family;
  const variants = SHAPES_BY_FAMILY.get(chosenFamily) ?? SHAPE_CATALOG;

  const variantWeights = variants.map((v) =>
    chosenSoFar.some((s) => s.id === v.id) ? 0.35 : 1.0
  );
  const varPick = pickWeightedIndex(curRng, variantWeights);
  curRng = varPick.rng;

  return {
    shape: variants[varPick.index],
    rng: curRng,
  };
}

function buildConstructiveFallbackTray(
  board: Board,
  rng: RngState,
  familyWeights: readonly FamilyWeightSpec[],
  idNamespace: string
): { tray: TrayTuple; rng: RngState } {
  if (countOccupiedCells(board) >= BOARD_CELL_COUNT) {
    throw new Error(
      'Invariant violation: cannot deal tray onto a completely full 64-cell resolved board.'
    );
  }

  const familyWeightMap = new Map(familyWeights.map((fw) => [fw.family, fw.weight]));
  const monominoFallback = SHAPES_BY_ID.get('mono_1') ?? SHAPE_CATALOG[0];

  let simBoard: Board = board.slice();
  let curRng = rng;
  const chosenShapes: ShapeDefinition[] = [];
  const chosenColors: BlockColorId[] = [];

  for (let step = 0; step < 3; step++) {
    const legalShapes = SHAPE_CATALOG.filter((shape) =>
      hasLegalPlacement(simBoard, shape)
    );
    const pool = legalShapes.length > 0 ? legalShapes : [monominoFallback];

    const weights = pool.map((shape) => {
      const famW = familyWeightMap.get(shape.family) ?? 1;
      const famCount = SHAPES_BY_FAMILY.get(shape.family)?.length ?? 1;
      let w = famW / famCount;
      if (chosenShapes.some((s) => s.id === shape.id)) {
        w *= 0.45;
      }
      return w;
    });

    const shapePick = pickWeightedIndex(curRng, weights);
    curRng = shapePick.rng;
    const chosenShape = pool[shapePick.index];
    chosenShapes.push(chosenShape);

    const colorPick = samplePieceColor(curRng, chosenShape, chosenColors);
    curRng = colorPick.rng;
    chosenColors.push(colorPick.color);

    const anchors = listLegalAnchors(simBoard, chosenShape);
    const occupied = countOccupiedCells(simBoard);
    const anchorWeights = anchors.map((anchor) => {
      if (occupied < 32) return 1.0;
      const sim = placeAndClear(
        simBoard,
        { ...chosenShape, color: colorPick.color },
        anchor.row,
        anchor.col
      );
      const cleared = sim.clearedRows.length + sim.clearedCols.length;
      return cleared > 0 ? 1.0 + cleared * 2.5 : 1.0;
    });

    const anchorPick = pickWeightedIndex(curRng, anchorWeights);
    curRng = anchorPick.rng;
    const chosenAnchor = anchors[anchorPick.index];

    simBoard = placeAndClear(
      simBoard,
      { ...chosenShape, color: colorPick.color },
      chosenAnchor.row,
      chosenAnchor.col
    ).board;
  }

  const rawPieces = [0, 1, 2].map((idx) => ({
    shape: chosenShapes[idx],
    color: chosenColors[idx],
  }));

  const shuffled = shuffleArray(curRng, rawPieces);
  curRng = shuffled.rng;

  const finalPieces = shuffled.items.map((item, slotIdx) =>
    createTrayPiece(item.shape, item.color, `${idNamespace}-${slotIdx}`)
  );

  return {
    tray: [finalPieces[0], finalPieces[1], finalPieces[2]],
    rng: curRng,
  };
}

/**
 * Generates a fair 3-piece tray guaranteed to have at least one complete
 * legal placement sequence on `board`, using pure deterministic `rng` transitions
 * without mutating `board`.
 */
export function generateTray(
  board: Board,
  rng: RngState,
  options: GeneratorOptions = {}
): GenerateTrayResult {
  const familyWeights = options.familyWeights ?? DEFAULT_FAMILY_WEIGHTS;
  const maxAttempts = options.maxCandidateAttempts ?? DEFAULT_MAX_CANDIDATE_ATTEMPTS;
  const sharedBudget = options.sharedNodeBudget ?? DEFAULT_SHARED_NODE_BUDGET;
  const idNamespace = options.idNamespace ?? 'p';

  if (countOccupiedCells(board) >= BOARD_CELL_COUNT) {
    throw new Error(
      'Invariant violation: cannot deal tray onto a completely full 64-cell resolved board.'
    );
  }

  let curRng = rng;
  let totalNodes = 0;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const remainingBudget = sharedBudget - totalNodes;
    if (remainingBudget <= 0) {
      break;
    }

    const candidateShapes: ShapeDefinition[] = [];
    const candidateColors: BlockColorId[] = [];

    for (let s = 0; s < 3; s++) {
      const sp = sampleWeightedShape(curRng, familyWeights, candidateShapes);
      curRng = sp.rng;
      candidateShapes.push(sp.shape);

      const cp = samplePieceColor(curRng, sp.shape, candidateColors);
      curRng = cp.rng;
      candidateColors.push(cp.color);
    }

    const evalRes = evaluateTraySolvability(
      board,
      candidateShapes,
      Math.min(remainingBudget, PER_CANDIDATE_NODE_CAP)
    );
    totalNodes += evalRes.nodesVisited;

    if (evalRes.status === 'solvable') {
      const pieces = [0, 1, 2].map((slotIdx) =>
        createTrayPiece(
          candidateShapes[slotIdx],
          candidateColors[slotIdx],
          `${idNamespace}-${slotIdx}`
        )
      );
      return {
        tray: [pieces[0], pieces[1], pieces[2]],
        rng: curRng,
        usedFallback: false,
        attemptsUsed: attempt + 1,
        nodesVisited: totalNodes,
      };
    }
  }

  const fallback = buildConstructiveFallbackTray(
    board,
    curRng,
    familyWeights,
    idNamespace
  );

  return {
    tray: fallback.tray,
    rng: fallback.rng,
    usedFallback: true,
    attemptsUsed: maxAttempts,
    nodesVisited: totalNodes,
  };
}

/**
 * Runs the dealer once on a representative board (0 = empty, 1 = checkerboard that forces
 * the constructive fallback, 2 = dense) so every code path is JIT-warm before the player's
 * first refill. Pure: results are discarded and no game state is touched.
 */
export function warmUpGenerator(step: number): void {
  const board: BoardCell[] = new Array<BoardCell>(BOARD_CELL_COUNT).fill(null);
  if (step > 0) {
    for (let i = 0; i < BOARD_CELL_COUNT; i++) {
      const r = (i / 8) | 0;
      const c = i % 8;
      const filled = step === 1 ? (r + c) % 2 === 0 : c !== (r * 3) % 8 && (i * 7) % 5 !== 0;
      if (filled) board[i] = 'blue';
    }
  }
  generateTray(board, { a: 1, b: 2, c: 3, d: 4 + step }, { idNamespace: 'warm' });
}
