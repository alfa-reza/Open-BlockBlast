import type { RngState } from './types';

function splitMix32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  };
}

/**
 * Creates a deterministic 128-bit SFC32 state from any integer seed.
 * Guaranteed non-zero internal state.
 */
export function createRngFromSeed(seed: number): RngState {
  const nextWord = splitMix32(seed >>> 0);
  const a = nextWord();
  const b = nextWord();
  const c = nextWord();
  let d = nextWord();
  if ((a | b | c | d) === 0) {
    d = 1;
  }
  return { a, b, c, d };
}

export function isValidRngState(value: unknown): value is RngState {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  const fields = [r.a, r.b, r.c, r.d];
  if (
    !fields.every(
      (n) =>
        typeof n === 'number' &&
        Number.isInteger(n) &&
        n >= 0 &&
        n <= 0xffffffff
    )
  ) {
    return false;
  }
  const [a, b, c, d] = fields as number[];
  return ((a | b | c | d) >>> 0) !== 0;
}

/**
 * Pure step of SFC32 PRNG. Returns a float in [0, 1) and the next immutable RngState.
 */
export function nextFloat(rng: RngState): { value: number; rng: RngState } {
  let a = rng.a >>> 0;
  let b = rng.b >>> 0;
  let c = rng.c >>> 0;
  let d = rng.d >>> 0;

  const t = (((a + b) >>> 0) + d) >>> 0;
  d = (d + 1) >>> 0;
  a = (b ^ (b >>> 9)) >>> 0;
  b = (c + (c << 3)) >>> 0;
  c = ((c << 21) | (c >>> 11)) >>> 0;
  c = (c + t) >>> 0;

  return {
    value: t / 4294967296,
    rng: { a, b, c, d },
  };
}

/**
 * Returns an integer in [0, maxExclusive - 1]. Requires maxExclusive >= 1.
 */
export function nextInt(
  rng: RngState,
  maxExclusive: number
): { value: number; rng: RngState } {
  if (maxExclusive <= 1) {
    return { value: 0, rng };
  }
  const step = nextFloat(rng);
  return {
    value: Math.min(maxExclusive - 1, Math.floor(step.value * maxExclusive)),
    rng: step.rng,
  };
}

/**
 * Pure weighted selection. Weights must be >= 0 with positive sum.
 */
export function pickWeightedIndex(
  rng: RngState,
  weights: readonly number[]
): { index: number; rng: RngState } {
  let total = 0;
  for (let i = 0; i < weights.length; i++) {
    if (weights[i] > 0) total += weights[i];
  }
  if (total <= 0) {
    const fallback = nextInt(rng, Math.max(1, weights.length));
    return { index: fallback.value, rng: fallback.rng };
  }
  const step = nextFloat(rng);
  let threshold = step.value * total;
  let lastPositive = 0;
  for (let i = 0; i < weights.length; i++) {
    const w = weights[i];
    if (w > 0) {
      lastPositive = i;
      threshold -= w;
      if (threshold < 0) {
        return { index: i, rng: step.rng };
      }
    }
  }
  return { index: lastPositive, rng: step.rng };
}

/**
 * Pure Fisher-Yates shuffle returning a new array and updated RngState.
 */
export function shuffleArray<T>(
  rng: RngState,
  items: readonly T[]
): { items: T[]; rng: RngState } {
  const copy = items.slice();
  let cur = rng;
  for (let i = copy.length - 1; i > 0; i--) {
    const pick = nextInt(cur, i + 1);
    cur = pick.rng;
    const j = pick.value;
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return { items: copy, rng: cur };
}
