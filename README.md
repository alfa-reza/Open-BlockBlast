# Open Block Blast

A clean, fast, offline-first open-source block puzzle game built with TypeScript, HTML5 Canvas 2D, and procedural Web Audio.

---

## About the Game

**Open Block Blast** is an accessible, lightweight 8 × 8 polyomino puzzle game inspired by classic block blast mechanics. Drag or tap polyomino blocks from your tray onto the grid, complete rows and columns to clear lines, build massive combos, and keep the run alive for high scores!

### Key Features

- **100% Free & Open Source:** Licensed under GPLv3. No ads, trackers, analytics, accounts, daily energy systems, or in-app purchases.
- **Offline & Instant Startup:** Loads in under 0.1s. Bundles into a compact (~96 KB gzip) single-page application with zero runtime network requests.
- **Procedural 3D Visuals & Audio:** Features real-time rendered 3D beveled blocks and purely synthesized Web Audio sound effects—zero binary audio or sprite asset downloads.
- **Fair Generation Engine:** Uses a deterministic PRNG and a bounded solvability engine that evaluates valid moves to ensure every deal is fair and playable.
- **Cross-Platform & Accessible:** Fully responsive across mobile touchscreens, desktop mice, and Android WebView wrappers. Includes full keyboard support, high-contrast markers, and reduced-motion settings.

---

## How to Play

1. **The Board:** You play on a fixed `8 × 8` grid (64 cells).
2. **The Tray:** You are dealt 3 pieces at a time from a catalog of 37 polyomino shapes across 11 families (squares, bars, corners, tetrominoes, and more). Pieces **do not rotate** and **do not fall**.
3. **Placing Blocks:** Drag or tap a piece from the tray onto any legal empty spot on the grid.
4. **Clearing Lines:** Completing any full 8-cell horizontal row or vertical column clears those blocks immediately. Multiple rows and columns can clear simultaneously for massive bonus points!
5. **Building Combos:** Clearing at least one line on consecutive moves builds your combo multiplier. You get a grace window of up to two non-clearing moves before your combo resets.
6. **Game Over:** A new tray of 3 pieces is dealt only after all 3 current pieces are placed. The game ends when none of the remaining pieces in your tray can fit onto the board.

---

## Controls

- **Touch & Mouse Drag:** Drag any piece with your finger or mouse. Features magnetic snapping to legal positions and configurable touch-lift offsets.
- **Tap-to-Place:** Tap a piece in the tray to select it, then tap your target cell on the board.
- **Keyboard Navigation:**
  - Press `1`, `2`, or `3` to select a tray piece.
  - Use `Arrow Keys` to move the ghost piece across the grid.
  - Press `Enter` or `Space` to drop the piece.
  - Press `Escape` to cancel selection or dismiss menus.

---

## Quick Start

### Prerequisites
Node.js 18+ and npm installed.

### Run Locally

```bash
# Clone the repository and install dependencies
npm install

# Start local development server
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser to start playing.

### Build Production Bundle

```bash
# Typecheck and produce self-contained single-file bundle in dist/
npm run build
```

---

## Documentation & Development

For developers, contributors, and AI assistants:

- **Technical Documentation:** Deep architectural specs, math formulas, and platform guides are located in [`docs/`](file:///home/alfareza/Projects/open-block-blast/docs/README.mdx):
  - [Architecture & Design](file:///home/alfareza/Projects/open-block-blast/docs/architecture.mdx)
  - [Game Rules & Scoring Math](file:///home/alfareza/Projects/open-block-blast/docs/game-rules.mdx)
  - [Performance & Motion Guarantees](file:///home/alfareza/Projects/open-block-blast/docs/performance.mdx)
  - [Android WebView Packaging](file:///home/alfareza/Projects/open-block-blast/docs/android-packaging.mdx)
- **AI Coding Guidelines:** Rules, invariants, and constraints for AI agents are defined in [`AGENTS.md`](file:///home/alfareza/Projects/open-block-blast/AGENTS.md).
- **Automated Tests:** Run `npx vitest run` to execute test suites for rules, solver backtracking, board operations, and input handling.

---

## License & Attribution

- **License:** [GNU General Public License v3.0 (GPLv3)](file:///home/alfareza/Projects/open-block-blast/LICENSE).
- All source code, Canvas 2D procedural rendering, SVG icons, and procedural Web Audio synthesizers were created independently from original specifications. Not affiliated with or endorsed by Hungry Studio.
