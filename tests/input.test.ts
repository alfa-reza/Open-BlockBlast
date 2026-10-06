import { describe, expect, it } from 'vitest';
import { cellIndex, createEmptyBoard } from '../src/core/board';
import { SHAPES_BY_ID, createTrayPiece } from '../src/core/shapes';
import type { BoardCell } from '../src/core/types';
import {
  computeStageLayout,
  pointInRect,
  resolveSnapAnchor,
} from '../src/ui/input';

describe('Stage Layout & Responsive Geometry (U04)', () => {
  it('fits board and all 3 tray slots inside 320px narrow phone, tall phone, landscape, and desktop viewports', () => {
    const viewports = [
      { w: 308, h: 460, label: '320px phone stage' },
      { w: 390, h: 720, label: 'typical tall phone' },
      { w: 640, h: 320, label: 'short landscape phone' },
      { w: 1024, h: 700, label: 'desktop' },
    ];

    for (const vp of viewports) {
      const layout = computeStageLayout(vp.w, vp.h);

      expect(layout.cellSize).toBeGreaterThanOrEqual(22);
      expect(layout.trayCellSize).toBeGreaterThanOrEqual(10);

      // Board frame stays inside stage bounds
      expect(layout.boardFrame.left).toBeGreaterThanOrEqual(0);
      expect(layout.boardFrame.top).toBeGreaterThanOrEqual(0);
      expect(
        layout.boardFrame.left + layout.boardFrame.width
      ).toBeLessThanOrEqual(layout.stageWidth);
      expect(
        layout.boardFrame.top + layout.boardFrame.height
      ).toBeLessThanOrEqual(layout.stageHeight);

      // All 3 tray slots fit inside stage bounds and accommodate 5-cell bar
      for (const slot of layout.slotRects) {
        expect(slot.left).toBeGreaterThanOrEqual(0);
        expect(slot.top).toBeGreaterThanOrEqual(0);
        expect(slot.left + slot.width).toBeLessThanOrEqual(layout.stageWidth);
        expect(slot.top + slot.height).toBeLessThanOrEqual(layout.stageHeight);
        expect(5 * layout.trayCellSize).toBeLessThanOrEqual(slot.width);
        expect(5 * layout.trayCellSize).toBeLessThanOrEqual(slot.height);
      }

      // Board frame and tray slots do not overlap
      for (const slot of layout.slotRects) {
        const cx = slot.left + slot.width * 0.5;
        const cy = slot.top + slot.height * 0.5;
        expect(pointInRect(cx, cy, layout.boardFrame)).toBe(false);
      }
    }
  });
});

describe('Magnetic Snapping & Anti-Jitter Hysteresis (Section 8, U01)', () => {
  const mono = createTrayPiece(SHAPES_BY_ID.get('mono_1')!, 'blue', 'm');

  it('snaps to nearby legal cell within 0.35 cell radius and never teleports across the board', () => {
    const board: BoardCell[] = createEmptyBoard().slice();
    // Fill everything EXCEPT (2, 2)
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (r !== 2 || c !== 2) {
          board[cellIndex(r, c)] = 'red';
        }
      }
    }

    // Hovering slightly into blocked (2, 3) at floatCol = 2.75 (0.25 past edge of col 2 <= 0.35)
    const nearSnap = resolveSnapAnchor({
      board,
      piece: mono,
      floatRow: 2.1,
      floatCol: 2.75,
      previousAnchor: null,
    });
    expect(nearSnap.snappedAnchor).toEqual({ row: 2, col: 2 });

    // Hovering at floatCol = 3.0 (0.50 past edge of col 2 > 0.35) -> must NOT snap!
    const tooFar = resolveSnapAnchor({
      board,
      piece: mono,
      floatRow: 2.1,
      floatCol: 3.0,
      previousAnchor: null,
    });
    expect(tooFar.snappedAnchor).toBeNull();
    expect(tooFar.isNearBoard).toBe(true);

    // Distant corner (6, 6) -> never teleports to (2, 2)
    const distant = resolveSnapAnchor({
      board,
      piece: mono,
      floatRow: 6.0,
      floatCol: 6.0,
      previousAnchor: null,
    });
    expect(distant.snappedAnchor).toBeNull();
  });

  it('prevents boundary jitter using hysteresis when pointer trembles near 0.5 cell edge', () => {
    const empty = createEmptyBoard();

    // Initially snapped to (3, 3)
    const step1 = resolveSnapAnchor({
      board: empty,
      piece: mono,
      floatRow: 3.45,
      floatCol: 3.0,
      previousAnchor: null,
    });
    expect(step1.snappedAnchor).toEqual({ row: 3, col: 3 });

    // Slight tremor across 3.50 to 3.54 retains (3, 3) instead of flickering
    const step2 = resolveSnapAnchor({
      board: empty,
      piece: mono,
      floatRow: 3.54,
      floatCol: 3.0,
      previousAnchor: step1.snappedAnchor,
    });
    expect(step2.snappedAnchor).toEqual({ row: 3, col: 3 });

    // Deliberate movement past hysteresis threshold (3.62) transitions cleanly to (4, 3)
    const step3 = resolveSnapAnchor({
      board: empty,
      piece: mono,
      floatRow: 3.62,
      floatCol: 3.0,
      previousAnchor: step2.snappedAnchor,
    });
    expect(step3.snappedAnchor).toEqual({ row: 4, col: 3 });
  });
});
