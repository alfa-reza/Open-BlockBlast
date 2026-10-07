import { findCompletedLines, hasAnyMove } from './core/board';
import { createNewGame } from './core/game';
import { isValidRngState } from './core/rng';
import { SHAPES_BY_ID, createTrayPiece, isValidBlockColor } from './core/shapes';
import {
  BOARD_CELL_COUNT,
  type BoardCell,
  type GameState,
  type RngState,
  type TraySlot,
  type TrayTuple,
} from './core/types';
import { isSkinId, type ColorPaletteId } from './ui/skins';

export const SAVE_SCHEMA_VERSION = 1 as const;

export const STORAGE_KEYS = {
  RUN: 'open_block_blast.run.v1',
  BEST: 'open_block_blast.best.v1',
  SETTINGS: 'open_block_blast.settings.v1',
} as const;

export type ReducedMotionPreference = 'system' | 'on' | 'off';
export type TouchLiftPreset = 'compact' | 'standard' | 'high';
export type { ColorPaletteId } from './ui/skins';
export type BackgroundMode = 'skin' | 'custom';
export type BackgroundFit = 'cover' | 'contain';

export interface UserSettings {
  readonly soundEnabled: boolean;
  readonly sfxVolume: number;
  readonly musicEnabled: boolean;
  readonly musicVolume: number;
  readonly vibrationEnabled: boolean;
  readonly reducedMotion: ReducedMotionPreference;
  readonly touchLift: TouchLiftPreset;
  readonly palette: ColorPaletteId;
  /** Presentation only: pick a different skin when a new run starts. Never touches game RNG. */
  readonly randomSkinOnNewGame: boolean;
  readonly backgroundMode: BackgroundMode;
  readonly backgroundFit: BackgroundFit;
  /** Percentage along each axis, from 0 to 100. */
  readonly backgroundX: number;
  readonly backgroundY: number;
  /** Fixed dark overlay opacity; kept above 0.3 to maintain HUD contrast. */
  readonly backgroundDim: number;
  readonly perfOverlay: boolean;
}

export const DEFAULT_SETTINGS: UserSettings = {
  soundEnabled: true,
  sfxVolume: 0.8,
  musicEnabled: false,
  musicVolume: 0.45,
  vibrationEnabled: true,
  reducedMotion: 'system',
  touchLift: 'standard',
  palette: 'classic',
  randomSkinOnNewGame: false,
  backgroundMode: 'skin',
  backgroundFit: 'cover',
  backgroundX: 50,
  backgroundY: 50,
  backgroundDim: 0.48,
  perfOverlay: false,
};

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface SerializedTrayPiece {
  readonly instanceId: string;
  readonly shapeId: string;
  readonly color: string;
}

interface SerializedRunV1 {
  readonly schemaVersion: typeof SAVE_SCHEMA_VERSION;
  readonly board: ReadonlyArray<string | null>;
  readonly tray: ReadonlyArray<SerializedTrayPiece | null>;
  readonly score: number;
  readonly combo: number;
  readonly comboMissCount: number;
  readonly isGameOver: boolean;
  readonly moveCount: number;
  readonly linesClearedTotal: number;
  readonly maxComboThisRun: number;
  readonly rng: RngState;
  readonly hadPositiveBestAtStart: boolean;
  readonly recordCelebrated: boolean;
}

interface SerializedBestV1 {
  readonly schemaVersion: typeof SAVE_SCHEMA_VERSION;
  readonly bestScore: number;
}

interface SerializedSettingsV1 {
  readonly schemaVersion: typeof SAVE_SCHEMA_VERSION;
  readonly settings: Partial<UserSettings>;
}

export interface HydrationResult {
  readonly state: GameState;
  readonly settings: UserSettings;
  readonly storageAvailable: boolean;
  readonly recoveredFromCorruption: boolean;
}

function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const probeKey = '__obb_probe__';
    window.localStorage.setItem(probeKey, '1');
    window.localStorage.removeItem(probeKey);
    return window.localStorage;
  } catch {
    return null;
  }
}

function isNonNegativeSafeInt(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
}

function clampUnit(n: unknown, fallback: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

function clampRange(n: unknown, fallback: number, min: number, max: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

export function serializeRun(state: GameState): string {
  const payload: SerializedRunV1 = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    board: state.board,
    tray: state.tray.map((slot) =>
      slot === null
        ? null
        : {
            instanceId: slot.instanceId,
            shapeId: slot.shapeId,
            color: slot.color,
          }
    ),
    score: state.score,
    combo: state.combo,
    comboMissCount: state.comboMissCount,
    isGameOver: state.isGameOver,
    moveCount: state.moveCount,
    linesClearedTotal: state.linesClearedTotal,
    maxComboThisRun: state.maxComboThisRun,
    rng: state.rng,
    hadPositiveBestAtStart: state.hadPositiveBestAtStart,
    recordCelebrated: state.recordCelebrated,
  };
  return JSON.stringify(payload);
}

export function parseAndValidateRun(
  rawJson: string,
  persistedBestScore: number
): GameState | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object') return null;
  const data = parsed as Record<string, unknown>;

  if (data.schemaVersion !== SAVE_SCHEMA_VERSION) return null;

  // Validate 64-cell board
  if (!Array.isArray(data.board) || data.board.length !== BOARD_CELL_COUNT) {
    return null;
  }
  const board: BoardCell[] = [];
  for (let i = 0; i < BOARD_CELL_COUNT; i++) {
    const cell = data.board[i];
    if (cell === null) {
      board.push(null);
    } else if (isValidBlockColor(cell)) {
      board.push(cell);
    } else {
      return null;
    }
  }

  // Resolved board must not contain un-cleared complete rows or columns
  const unCleared = findCompletedLines(board);
  if (unCleared.rows.length > 0 || unCleared.cols.length > 0) {
    return null;
  }

  // Validate 3-slot tray
  if (!Array.isArray(data.tray) || data.tray.length !== 3) {
    return null;
  }
  const slots: TraySlot[] = [];
  const seenInstanceIds = new Set<string>();
  let nonNullCount = 0;

  for (let i = 0; i < 3; i++) {
    const rawSlot = data.tray[i];
    if (rawSlot === null) {
      slots.push(null);
      continue;
    }
    if (!rawSlot || typeof rawSlot !== 'object') return null;
    const s = rawSlot as Record<string, unknown>;
    if (
      typeof s.instanceId !== 'string' ||
      s.instanceId.length === 0 ||
      seenInstanceIds.has(s.instanceId)
    ) {
      return null;
    }
    if (typeof s.shapeId !== 'string' || !isValidBlockColor(s.color)) {
      return null;
    }
    const shapeDef = SHAPES_BY_ID.get(s.shapeId);
    if (!shapeDef) {
      return null;
    }
    seenInstanceIds.add(s.instanceId);
    nonNullCount++;
    slots.push(createTrayPiece(shapeDef, s.color, s.instanceId));
  }

  // A resolved state always has at least 1 unconsumed piece in the tray
  if (nonNullCount === 0) {
    return null;
  }

  const tray: TrayTuple = [slots[0], slots[1], slots[2]];

  if (
    !isNonNegativeSafeInt(data.score) ||
    !isNonNegativeSafeInt(data.combo) ||
    !isNonNegativeSafeInt(data.comboMissCount) ||
    !isNonNegativeSafeInt(data.moveCount) ||
    !isNonNegativeSafeInt(data.linesClearedTotal) ||
    !isNonNegativeSafeInt(data.maxComboThisRun)
  ) {
    return null;
  }

  if (data.comboMissCount > 2) return null;
  if (data.combo === 0 && data.comboMissCount !== 0) return null;

  if (
    typeof data.isGameOver !== 'boolean' ||
    typeof data.hadPositiveBestAtStart !== 'boolean' ||
    typeof data.recordCelebrated !== 'boolean'
  ) {
    return null;
  }

  if (!isValidRngState(data.rng)) {
    return null;
  }

  const computedGameOver = !hasAnyMove(board, tray);
  if (data.isGameOver !== computedGameOver) {
    return null;
  }

  const bestScore = Math.max(persistedBestScore, data.score);

  return {
    board,
    tray,
    score: data.score,
    bestScore,
    combo: data.combo,
    comboMissCount: data.comboMissCount,
    isGameOver: data.isGameOver,
    moveCount: data.moveCount,
    linesClearedTotal: data.linesClearedTotal,
    maxComboThisRun: Math.max(data.maxComboThisRun, data.combo),
    rng: data.rng,
    hadPositiveBestAtStart: data.hadPositiveBestAtStart,
    recordCelebrated: data.recordCelebrated,
  };
}

export function parseBestScore(rawJson: string | null): number {
  if (!rawJson) return 0;
  try {
    const parsed = JSON.parse(rawJson) as Partial<SerializedBestV1>;
    if (
      parsed &&
      parsed.schemaVersion === SAVE_SCHEMA_VERSION &&
      isNonNegativeSafeInt(parsed.bestScore)
    ) {
      return parsed.bestScore;
    }
  } catch {
    // ignore corrupt best score record
  }
  return 0;
}

export function parseSettings(rawJson: string | null): UserSettings {
  if (!rawJson) return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(rawJson) as Partial<SerializedSettingsV1>;
    if (!parsed || parsed.schemaVersion !== SAVE_SCHEMA_VERSION || !parsed.settings) {
      return DEFAULT_SETTINGS;
    }
    const s = parsed.settings;
    const reducedMotion: ReducedMotionPreference =
      s.reducedMotion === 'on' || s.reducedMotion === 'off' || s.reducedMotion === 'system'
        ? s.reducedMotion
        : DEFAULT_SETTINGS.reducedMotion;
    const touchLift: TouchLiftPreset =
      s.touchLift === 'compact' || s.touchLift === 'standard' || s.touchLift === 'high'
        ? s.touchLift
        : DEFAULT_SETTINGS.touchLift;
    // Unknown or removed skin IDs fall back to Classic; every other setting is kept.
    const palette: ColorPaletteId = isSkinId(s.palette) ? s.palette : DEFAULT_SETTINGS.palette;

    return {
      soundEnabled:
        typeof s.soundEnabled === 'boolean'
          ? s.soundEnabled
          : DEFAULT_SETTINGS.soundEnabled,
      sfxVolume: clampUnit(s.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
      musicEnabled:
        typeof s.musicEnabled === 'boolean'
          ? s.musicEnabled
          : DEFAULT_SETTINGS.musicEnabled,
      musicVolume: clampUnit(s.musicVolume, DEFAULT_SETTINGS.musicVolume),
      vibrationEnabled:
        typeof s.vibrationEnabled === 'boolean'
          ? s.vibrationEnabled
          : DEFAULT_SETTINGS.vibrationEnabled,
      reducedMotion,
      touchLift,
      palette,
      randomSkinOnNewGame: s.randomSkinOnNewGame === true,
      backgroundMode: s.backgroundMode === 'custom' ? 'custom' : 'skin',
      backgroundFit: s.backgroundFit === 'contain' ? 'contain' : 'cover',
      backgroundX: clampRange(s.backgroundX, DEFAULT_SETTINGS.backgroundX, 0, 100),
      backgroundY: clampRange(s.backgroundY, DEFAULT_SETTINGS.backgroundY, 0, 100),
      backgroundDim: clampRange(s.backgroundDim, DEFAULT_SETTINGS.backgroundDim, 0.3, 0.85),
      perfOverlay: s.perfOverlay === true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function loadHydratedSession(
  customStorage?: StorageLike | null,
  freshSeedGenerator: () => number = () =>
    ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1
): HydrationResult {
  const storage =
    customStorage !== undefined ? customStorage : getBrowserStorage();

  if (!storage) {
    return {
      state: createNewGame({ seed: freshSeedGenerator(), bestScore: 0 }),
      settings: DEFAULT_SETTINGS,
      storageAvailable: false,
      recoveredFromCorruption: false,
    };
  }

  let rawBest: string | null = null;
  let rawSettings: string | null = null;
  let rawRun: string | null = null;
  let storageAvailable = true;

  try {
    rawBest = storage.getItem(STORAGE_KEYS.BEST);
    rawSettings = storage.getItem(STORAGE_KEYS.SETTINGS);
    rawRun = storage.getItem(STORAGE_KEYS.RUN);
  } catch {
    storageAvailable = false;
  }

  const bestScore = parseBestScore(rawBest);
  const settings = parseSettings(rawSettings);

  if (rawRun !== null) {
    const restored = parseAndValidateRun(rawRun, bestScore);
    if (restored) {
      return {
        state: restored,
        settings,
        storageAvailable,
        recoveredFromCorruption: false,
      };
    }

    // Corrupt or incompatible run record: recover safely into a new run while preserving bestScore & settings
    const recoveredState = createNewGame({
      seed: freshSeedGenerator(),
      bestScore,
    });
    try {
      storage.setItem(STORAGE_KEYS.RUN, serializeRun(recoveredState));
    } catch {
      storageAvailable = false;
    }
    return {
      state: recoveredState,
      settings,
      storageAvailable,
      recoveredFromCorruption: true,
    };
  }

  const initialState = createNewGame({
    seed: freshSeedGenerator(),
    bestScore,
  });
  try {
    storage.setItem(STORAGE_KEYS.RUN, serializeRun(initialState));
  } catch {
    storageAvailable = false;
  }

  return {
    state: initialState,
    settings,
    storageAvailable,
    recoveredFromCorruption: false,
  };
}

export function persistGameState(
  state: GameState,
  customStorage?: StorageLike | null
): boolean {
  const storage =
    customStorage !== undefined ? customStorage : getBrowserStorage();
  if (!storage) return false;

  try {
    storage.setItem(STORAGE_KEYS.RUN, serializeRun(state));
    const bestPayload: SerializedBestV1 = {
      schemaVersion: SAVE_SCHEMA_VERSION,
      bestScore: state.bestScore,
    };
    storage.setItem(STORAGE_KEYS.BEST, JSON.stringify(bestPayload));
    return true;
  } catch {
    return false;
  }
}

export function persistSettings(
  settings: UserSettings,
  customStorage?: StorageLike | null
): boolean {
  const storage =
    customStorage !== undefined ? customStorage : getBrowserStorage();
  if (!storage) return false;

  try {
    const payload: SerializedSettingsV1 = {
      schemaVersion: SAVE_SCHEMA_VERSION,
      settings,
    };
    storage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}
