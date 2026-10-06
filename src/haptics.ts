import type { GameEvent } from './core/types';

export type HapticKind =
  | 'pickup'
  | 'place'
  | 'single_clear'
  | 'multi_clear'
  | 'all_clear'
  | 'game_over';

interface AndroidHapticsBridge {
  performHaptic?: (kind: HapticKind) => void;
  isSupported?: () => boolean;
}

declare global {
  interface Window {
    OpenBlockBlastHaptics?: AndroidHapticsBridge;
  }
}

function getAndroidBridge(): AndroidHapticsBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = window.OpenBlockBlastHaptics;
  if (bridge && typeof bridge.performHaptic === 'function') {
    if (typeof bridge.isSupported === 'function' && !bridge.isSupported()) {
      return null;
    }
    return bridge;
  }
  return null;
}

export function isHapticsSupported(): boolean {
  if (getAndroidBridge() !== null) return true;
  return (
    typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
  );
}

const VIBRATE_PATTERNS: Record<HapticKind, number | number[]> = {
  pickup: 6,
  place: 10,
  single_clear: 20,
  multi_clear: [18, 28, 26],
  all_clear: [18, 30, 22, 30, 40],
  game_over: 25,
};

export class HapticsController {
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.cancel();
    }
  }

  public cancel(): void {
    try {
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
      ) {
        navigator.vibrate(0);
      }
    } catch {
      // Ignore browser restriction errors
    }
  }

  public trigger(kind: HapticKind): void {
    if (!this.enabled || !isHapticsSupported()) return;

    const bridge = getAndroidBridge();
    if (bridge && bridge.performHaptic) {
      try {
        bridge.performHaptic(kind);
        return;
      } catch {
        // Fall through to Web Vibration API
      }
    }

    try {
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
      ) {
        navigator.vibrate(VIBRATE_PATTERNS[kind]);
      }
    } catch {
      // Ignore blocked vibration calls prior to user activation
    }
  }

  /**
   * Fires a single prioritized haptic response per committed move.
   */
  public triggerMoveEvents(events: readonly GameEvent[]): void {
    if (!this.enabled || !isHapticsSupported()) return;

    if (events.some((e) => e.type === 'all_clear')) {
      this.trigger('all_clear');
      return;
    }

    const clearEvent = events.find((e) => e.type === 'lines_cleared');
    if (clearEvent && clearEvent.type === 'lines_cleared') {
      this.trigger(clearEvent.totalLines >= 2 ? 'multi_clear' : 'single_clear');
      return;
    }

    if (events.some((e) => e.type === 'game_over')) {
      this.trigger('game_over');
      return;
    }

    if (events.some((e) => e.type === 'piece_placed')) {
      this.trigger('place');
    }
  }
}
