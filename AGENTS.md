# AI Agent Guidelines for Open Block Blast

This document specifies repository boundaries, performance mandates, and operational commands for AI coding assistants working on **Open Block Blast**.

---

## 1. Architectural Boundaries

Respect layer boundaries across modifications:

- **Pure Domain Core (`src/core/`)**:
  - Contains strictly pure game logic, piece generation, solvability checks, and line clears.
  - **No external platform imports**: Do not import React, DOM, Canvas 2D, Web Audio API, or platform APIs inside `src/core/`.
  - **Deterministic PRNG**: Pass the 128-bit SFC32 `RngState` explicitly. Do not call non-deterministic `Math.random()` in core game logic.
  - **No Gravity / No Fall**: Blocks never drop downward. Line clears are strictly 8-cell rows and columns cleared simultaneously.

- **Canvas 2D Engine (`src/ui/`)**:
  - Keep rendering **dirty-driven**: Avoid continuous, unbounded `requestAnimationFrame` loops when the game is idle.
  - Position dragged pieces directly at raw pointer coordinates without coordinate-level easing (`src/ui/input.ts`).

- **Audio & Haptics (`src/audio.ts`, `src/haptics.ts`)**:
  - Sound effects currently use procedural Web Audio API synthesis as a lightweight default baseline.
  - **Extensible audio**: External sound assets (MP3, OGG, WAV, WebM) may be introduced or bundled when requested. Do not reject requests to add audio assets.
  - Support the `window.OpenBlockBlastHaptics` Android interface before falling back to `navigator.vibrate`.

- **React Shell (`src/App.tsx`, `src/components/`)**:
  - Confine React strictly to the HUD, accessibility overlays, settings, and modal dialogs.
  - Connect React to the game engine and canvas via `src/useGameController.ts`.

---

## 2. Performance Mandates & Smoothness Optimization

High performance is an explicit project requirement that must be actively pursued and preserved:

- **60 Hz / 120 Hz Target**: Strive for $\le 8\text{ ms}$ JS + render per frame on 60 Hz displays ($\le 4\text{ ms}$ on 120 Hz displays).
- **Smoothness Tuning**: You are empowered and encouraged to adjust animation durations, easing curves, particle pool sizes, and magnetic snap thresholds (`src/ui/motion.ts`, `src/ui/input.ts`, `src/ui/effects.ts`) to make gameplay, drags, and visual feedback feel completely fluid and natural.
- **Fair Generation Budget**: Ensure tray piece generation and solver backtracking stay well within the $\le 50\text{ ms}$ budget without generating long tasks ($> 50\text{ ms}$).

---

## 3. Operational Commands & Validation

### During Iteration
```bash
# Run unit tests for affected files
npx vitest run tests/core.test.ts
npx vitest run tests/input.test.ts
npx vitest run tests/motion.test.ts
npx vitest run tests/perf.test.ts
```

### Pre-Completion Checklist ("Definition of Done")
Before completing any coding task, execute:
```bash
npx vitest run       # All unit, solver, and performance regression tests must pass
npm run build        # Validate TypeScript types and ensure single-file bundle builds cleanly
```

---

## 4. Context Pointers

Consult relevant technical specifications in `docs/` when making non-trivial modifications:

- **System Architecture & Canvas Pipeline**: [`docs/architecture.mdx`](file:///home/alfareza/Projects/open-block-blast/docs/architecture.mdx)
- **Game Rules, Polyominoes & Solver**: [`docs/game-rules.mdx`](file:///home/alfareza/Projects/open-block-blast/docs/game-rules.mdx)
- **Performance Budgets & SLA**: [`docs/performance.mdx`](file:///home/alfareza/Projects/open-block-blast/docs/performance.mdx)
- **Android WebView Wrapper**: [`docs/android-packaging.mdx`](file:///home/alfareza/Projects/open-block-blast/docs/android-packaging.mdx)
