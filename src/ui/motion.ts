/**
 * Motion design system: the single source of truth for animation timing and easing.
 * Canvas effects, DOM transitions (via CSS variables) and tests all read from here,
 * so no animation invents its own duration.
 *
 * Rule: easing is applied to size, opacity, snap and settling only.
 * The dragged piece position always tracks the pointer 1:1 with no smoothing.
 */
export const MOTION = {
  buttonPress: 80,
  pickup: 100,
  placementSnap: 100,
  invalidReturn: 160,
  modal: 200,
  trayRefill: 200,
  shake: 200,
  singleClear: 240,
  multiClear: 300,
  scoreCount: 300,
  gameOverReveal: 300,
  pointsCallout: 600,
  combo: 600,
  record: 600,
  allClear: 900,
  /** Maximum per-cell ripple delay; it is included inside the clear durations above. */
  clearStaggerMax: 60,

  // --- Presentation-only phases and tails. They decorate a committed move and never
  // --- delay the logical clear (which still ends at singleClear / multiClear).
  /** Accent pre-flash on cells about to clear ("impact"). */
  clearCharge: 40,
  /** The light sweep's bright core has crossed the whole line by this time. */
  clearSweepEnd: 100,
  /** Flying shards from an ordinary clear are gone by this time. */
  shardTail: 380,
  /** Larger tumbling shards (triple+, rainbow) and flares. */
  multiTail: 600,
  /** Rainbow glints for combo 5+. */
  comboTail: 650,
  /** Combo counter pop 0.75 -> 1.10 -> 1 and the "+1" trail start. */
  comboCounter: 200,
  /** Expanding All Clear shock ring. */
  shockRing: 500,
  /** Small combo indicator fade-out on reset. */
  comboReset: 160,
} as const;

export type MotionToken = keyof typeof MOTION;

/** CSS equivalents of the canvas easing curves below. */
export const CSS_EASE_STANDARD = 'cubic-bezier(0.215, 0.61, 0.355, 1)';
export const CSS_EASE_EXIT = 'cubic-bezier(0.55, 0.055, 0.675, 0.19)';

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function progress(elapsedMs: number, durationMs: number): number {
  return durationMs <= 0 ? 1 : clamp01(elapsedMs / durationMs);
}

/** Standard curve: everything that enters, grows, snaps or settles. */
export function easeStandard(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

/** Exit curve: everything that leaves the screen (shrinking cleared cells, fades). */
export function easeExit(t: number): number {
  const c = clamp01(t);
  return c * c * c;
}

/** Symmetric bump 0 -> 1 -> 0, used for the placement settle "pop". */
export function bump(t: number): number {
  return Math.sin(clamp01(t) * Math.PI);
}

/** Publishes the tokens as CSS custom properties so DOM transitions stay in sync. */
export function applyMotionCssVariables(root: HTMLElement): void {
  root.style.setProperty('--dur-press', `${MOTION.buttonPress}ms`);
  root.style.setProperty('--dur-modal', `${MOTION.modal}ms`);
  root.style.setProperty('--dur-record', `${MOTION.record}ms`);
  root.style.setProperty('--ease-standard', CSS_EASE_STANDARD);
  root.style.setProperty('--ease-exit', CSS_EASE_EXIT);
}
