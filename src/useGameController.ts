import type React from 'react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SoundEngine } from './audio';
import { canPlace, listLegalAnchors, predictClearedLines } from './core/board';
import { applyPlacementMove, createNewGame } from './core/game';
import { warmUpGenerator } from './core/generator';
import { SHAPES_BY_ID } from './core/shapes';
import { BOARD_SIZE, type GameEvent, type GameState } from './core/types';
import { HapticsController, isHapticsSupported } from './haptics';
import { AdaptiveQuality, PerfMonitor } from './perf';
import {
  loadHydratedSession,
  persistGameState,
  persistSettings,
  type UserSettings,
} from './storage';
import { EffectsManager } from './ui/effects';
import { pickRandomSkin } from './ui/skins';
import {
  computeDragFloatCoords,
  computeFloatingPieceTopLeft,
  computeStageLayout,
  findDefaultCursorAnchor,
  getTrayPiecePreviewRect,
  hitTestTraySlot,
  pointInRect,
  resolveSnapAnchor,
  type ActiveDragState,
  type KeyboardOrTapSelection,
  type StageLayout,
} from './ui/input';
import { MOTION, applyMotionCssVariables, easeStandard, progress } from './ui/motion';
import { GameCanvasRenderer } from './ui/renderer';

const STRESS_MOVES = 300;
const STRESS_INTERVAL_MS = 80;
const TAP_SNAP_RADIUS = 0.6;

type Slot = 0 | 1 | 2;

interface StressRun {
  remaining: number;
  nextAt: number;
  readonly saved: GameState;
}

interface CommitOptions {
  readonly settleFrom?: { readonly dx: number; readonly dy: number };
  readonly stress?: boolean;
}

function freshSeed(): number {
  try {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] || 1;
  } catch {
    return ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;
  }
}

function describeMove(events: readonly GameEvent[], next: GameState): string {
  const parts: string[] = [];
  const cleared = events.find((e) => e.type === 'lines_cleared');
  const combo = events.find((e) => e.type === 'combo_updated');
  if (events.some((e) => e.type === 'all_clear')) {
    parts.push('All clear! Bonus 300 points.');
  } else if (cleared && cleared.type === 'lines_cleared') {
    parts.push(`Cleared ${cleared.totalLines} ${cleared.totalLines === 1 ? 'line' : 'lines'}.`);
  } else {
    parts.push('Piece placed.');
  }
  if (combo && combo.type === 'combo_updated' && combo.combo >= 2) {
    parts.push(`Combo times ${combo.combo}.`);
  }
  if (events.some((e) => e.type === 'new_record')) {
    parts.push(`New personal best ${next.bestScore}.`);
  }
  parts.push(
    next.isGameOver
      ? `No moves left. Game over. Final score ${next.score}, best ${next.bestScore}.`
      : `Score ${next.score}.`
  );
  return parts.join(' ');
}

export function useGameController() {
  const initial = useMemo(() => loadHydratedSession(), []);
  const urlPerfFlag = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).has('perf');
    } catch {
      return false;
    }
  }, []);

  const [gameState, setGameState] = useState<GameState>(initial.state);
  const [settings, setSettings] = useState<UserSettings>(initial.settings);
  const [storageNoticeVisible, setStorageNoticeVisible] = useState(!initial.storageAvailable);
  const [systemReduced, setSystemReduced] = useState<boolean>(
    () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [gameOverDialogVisible, setGameOverDialogVisible] = useState(initial.state.isGameOver);
  const [peeking, setPeeking] = useState(false);
  const [selection, setSelectionState] = useState<KeyboardOrTapSelection | null>(null);
  const [srAnnouncement, setSrAnnouncement] = useState('');
  const [recordAnimSeq, setRecordAnimSeq] = useState(0);
  const [stageDims, setStageDims] = useState({ width: 360, height: 520 });
  const [stressRunning, setStressRunning] = useState(false);

  const reducedMotion =
    settings.reducedMotion === 'system' ? systemReduced : settings.reducedMotion === 'on';
  const perfEnabled = settings.perfOverlay || urlPerfFlag;
  const layout: StageLayout = useMemo(
    () => computeStageLayout(stageDims.width, stageDims.height),
    [stageDims]
  );
  const hapticsSupported = useMemo(() => isHapticsSupported(), []);

  // DOM refs
  const stageRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scoreRef = useRef<HTMLDivElement | null>(null);
  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);

  // Authoritative mutable mirrors read by the frame loop and pointer handlers.
  const stateRef = useRef(gameState);
  const settingsRef = useRef(settings);
  const reducedRef = useRef(reducedMotion);
  const layoutRef = useRef(layout);
  const selectionRef = useRef<KeyboardOrTapSelection | null>(null);
  const settingsOpenRef = useRef(false);
  const presentationBlockedRef = useRef(false);
  stateRef.current = gameState;
  settingsRef.current = settings;
  reducedRef.current = reducedMotion;
  layoutRef.current = layout;
  settingsOpenRef.current = settingsOpen;

  const dragRef = useRef<ActiveDragState | null>(null);
  const pointerDirtyRef = useRef(false);
  const stageOriginRef = useRef({ left: 0, top: 0 });
  const dimsRef = useRef({ width: 360, height: 520 });
  const effectsRef = useRef<EffectsManager | null>(null);
  const rendererRef = useRef<GameCanvasRenderer | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);
  const hapticsRef = useRef<HapticsController | null>(null);
  const perfRef = useRef<PerfMonitor | null>(null);
  const qualityRef = useRef<AdaptiveQuality | null>(null);
  if (!effectsRef.current) effectsRef.current = new EffectsManager();
  if (!rendererRef.current) rendererRef.current = new GameCanvasRenderer();
  if (!soundRef.current) soundRef.current = new SoundEngine();
  if (!hapticsRef.current) hapticsRef.current = new HapticsController();
  if (!perfRef.current) perfRef.current = new PerfMonitor();
  if (!qualityRef.current) qualityRef.current = new AdaptiveQuality();
  const effects = effectsRef.current;
  const renderer = rendererRef.current;
  const sound = soundRef.current;
  const haptics = hapticsRef.current;
  const perf = perfRef.current;
  const quality = qualityRef.current;

  const rafIdRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);
  const frameFnRef = useRef<(now: number) => void>(() => {});
  const shownScoreRef = useRef(-1);
  const scoreAnimRef = useRef<{ from: number; to: number; elapsed: number } | null>(null);
  const gameOverTimerRef = useRef<number | null>(null);
  const stressRef = useRef<StressRun | null>(null);

  // ---- Single requestAnimationFrame scheduler (dirty rendering) -----------------------
  const requestFrame = useCallback(() => {
    if (rafIdRef.current === null) {
      rafIdRef.current = requestAnimationFrame((now) => frameFnRef.current(now));
    }
  }, []);

  /** Writes the score straight to its DOM node: no React render, no layout shift. */
  const writeScore = useCallback((value: number) => {
    if (scoreRef.current && shownScoreRef.current !== value) {
      shownScoreRef.current = value;
      scoreRef.current.textContent = String(value);
    }
  }, []);

  const setSelection = useCallback(
    (next: KeyboardOrTapSelection | null) => {
      selectionRef.current = next;
      setSelectionState(next);
      requestFrame();
    },
    [requestFrame]
  );

  const measureStage = useCallback(() => {
    const el = stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    stageOriginRef.current = { left: rect.left, top: rect.top };
    return rect;
  }, []);

  const resolveDragSnap = (drag: ActiveDragState): void => {
    const coords = computeDragFloatCoords(drag, layoutRef.current, settingsRef.current.touchLift);
    const snap = resolveSnapAnchor({
      board: stateRef.current.board,
      piece: drag.piece,
      floatRow: coords.floatRow,
      floatCol: coords.floatCol,
      previousAnchor: drag.snappedAnchor,
    });
    drag.snappedAnchor = snap.snappedAnchor;
    drag.isNearBoard = snap.isNearBoard;
  };

  const releaseCapture = (pointerId: number): void => {
    const el = stageRef.current;
    try {
      if (el && el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
    } catch {
      // capture may already be gone
    }
  };

  /** Safely aborts a drag. The piece glides back to its tray slot unless layout changed. */
  const cancelActiveDrag = useCallback(
    (withReturnTween: boolean) => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      pointerDirtyRef.current = false;
      if (withReturnTween) {
        const pose = computeFloatingPieceTopLeft(drag, layoutRef.current, settingsRef.current.touchLift);
        effects.startReturnTween(
          {
            slotIndex: drag.slotIndex,
            piece: drag.piece,
            fromLeft: pose.left,
            fromTop: pose.top,
            fromCellSize: pose.currentCellSize,
          },
          reducedRef.current
        );
      }
      releaseCapture(drag.pointerId);
      requestFrame();
    },
    [effects, requestFrame]
  );

  const adoptState = useCallback(
    (next: GameState) => {
      stateRef.current = next;
      setGameState(next);
      scoreAnimRef.current = null;
      writeScore(next.score);
      requestFrame();
    },
    [requestFrame, writeScore]
  );

  // ---- Committing a move: logic first, presentation derived from events ----------------
  const commitMove = useCallback(
    (slot: Slot, row: number, col: number, options: CommitOptions = {}): boolean => {
      const t0 = performance.now();
      const transition = applyPlacementMove(stateRef.current, slot, row, col);
      if (!transition.accepted) return false;
      if (transition.events.some((e) => e.type === 'tray_refilled')) {
        perf.recordGeneration(performance.now() - t0);
      }

      const next = transition.state;
      stateRef.current = next;
      setGameState(next);
      selectionRef.current = null;
      setSelectionState(null);

      const lay = layoutRef.current;
      effects.ingestMoveEvents(
        transition.events,
        { boardLeft: lay.boardLeft, boardTop: lay.boardTop, cellSize: lay.cellSize },
        reducedRef.current,
        options.settleFrom
      );

      if (reducedRef.current) {
        scoreAnimRef.current = null;
        writeScore(next.score);
      } else {
        // Coalesce toward the latest authoritative score from whatever is on screen now.
        scoreAnimRef.current = { from: Math.max(0, shownScoreRef.current), to: next.score, elapsed: 0 };
      }

      if (!options.stress) {
        if (!persistGameState(next)) setStorageNoticeVisible(true);
        sound.playMoveEvents(transition.events);
        haptics.triggerMoveEvents(transition.events);
        if (transition.events.some((e) => e.type === 'new_record')) {
          setRecordAnimSeq((n) => n + 1);
        }
        setSrAnnouncement(describeMove(transition.events, next));
        if (next.isGameOver) {
          setPeeking(false);
          if (gameOverTimerRef.current !== null) window.clearTimeout(gameOverTimerRef.current);
          gameOverTimerRef.current = window.setTimeout(
            () => setGameOverDialogVisible(true),
            reducedRef.current ? 80 : MOTION.gameOverReveal
          );
        }
      }
      requestFrame();
      return true;
    },
    [effects, haptics, perf, requestFrame, sound, writeScore]
  );

  // ---- Stress test (validation tool): rapid autoplay on a sandboxed copy of the run ------
  const finishStress = useCallback(() => {
    const run = stressRef.current;
    if (!run) return;
    stressRef.current = null;
    effects.reset();
    adoptState(run.saved);
    setStressRunning(false);
  }, [adoptState, effects]);

  const runStressStep = (run: StressRun): void => {
    const s = stateRef.current;
    if (s.isGameOver) {
      adoptState(createNewGame({ seed: freshSeed(), bestScore: s.bestScore }));
      return;
    }
    let best: { slot: Slot; row: number; col: number; lines: number } | null = null;
    for (const slot of [0, 1, 2] as const) {
      const piece = s.tray[slot];
      if (!piece) continue;
      const anchors = listLegalAnchors(s.board, piece);
      for (let k = 0; k < Math.min(6, anchors.length); k++) {
        const a = anchors[Math.floor(Math.random() * anchors.length)];
        const predicted = predictClearedLines(s.board, piece, a.row, a.col);
        const lines = predicted.rows.length + predicted.cols.length;
        if (!best || lines > best.lines) best = { slot, row: a.row, col: a.col, lines };
      }
    }
    if (best) commitMove(best.slot, best.row, best.col, { stress: true });
    run.remaining--;
    if (run.remaining <= 0) finishStress();
  };

  const toggleStress = useCallback(() => {
    if (stressRef.current) {
      finishStress();
      return;
    }
    cancelActiveDrag(false);
    setSelection(null);
    perf.reset();
    stressRef.current = { remaining: STRESS_MOVES, nextAt: 0, saved: stateRef.current };
    setStressRunning(true);
    requestFrame();
  }, [cancelActiveDrag, finishStress, perf, requestFrame, setSelection]);

  // ---- The frame: sample input once, advance animations by delta time, draw once --------
  frameFnRef.current = (now: number) => {
    rafIdRef.current = null;
    const workStart = performance.now();
    const last = lastFrameRef.current;
    const dt = last > 0 ? Math.min(100, now - last) : 0;
    lastFrameRef.current = now;

    const run = stressRef.current;
    if (run && now >= run.nextAt) {
      run.nextAt = now + STRESS_INTERVAL_MS;
      runStressStep(run);
    }

    const drag = dragRef.current;
    if (drag) {
      // Pointer sampling: many pointer events per frame collapse into one snap resolution.
      if (pointerDirtyRef.current) {
        pointerDirtyRef.current = false;
        resolveDragSnap(drag);
      }
      if (drag.pickupElapsedMs < MOTION.pickup) {
        drag.pickupElapsedMs = Math.min(MOTION.pickup, drag.pickupElapsedMs + dt);
      }
    }

    effects.update(dt);

    const anim = scoreAnimRef.current;
    if (anim) {
      anim.elapsed += dt;
      const t = progress(anim.elapsed, MOTION.scoreCount);
      writeScore(Math.round(anim.from + (anim.to - anim.from) * easeStandard(t)));
      if (t >= 1) scoreAnimRef.current = null;
    }

    let pulse = false;
    const canvas = canvasRef.current;
    if (canvas) {
      pulse = renderer.render(canvas, {
        state: stateRef.current,
        layout: layoutRef.current,
        drag,
        selection: selectionRef.current,
        effects,
        paletteId: settingsRef.current.palette,
        touchLift: settingsRef.current.touchLift,
        reducedMotion: reducedRef.current,
        nowMs: now,
        maxDpr: quality.maxDpr,
      }).needsNextFrame;
    }

    const workEnd = performance.now();
    perf.recordFrame(dt, workEnd - workStart, workEnd);

    const animating =
      effects.hasActiveEffects() ||
      scoreAnimRef.current !== null ||
      (drag !== null && drag.pickupElapsedMs < MOTION.pickup) ||
      pulse ||
      stressRef.current !== null;

    if (animating) {
      if (dt > 0 && quality.sample(dt)) {
        effects.particleScale = quality.particleScale;
        effects.shakeAllowed = quality.level === 'high';
        effects.lowQuality = quality.level === 'low';
      }
      requestFrame();
    } else {
      // Idle: the loop stops completely until the next input or state change.
      lastFrameRef.current = 0;
    }
  };

  // ---- Pointer input ---------------------------------------------------------------------
  const onPointerDown = (e: React.PointerEvent<HTMLElement>): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    sound.unlockOnUserGesture();
    if (stateRef.current.isGameOver || settingsOpenRef.current || presentationBlockedRef.current || stressRef.current) return;
    if (dragRef.current !== null) return; // extra fingers never start a second drag

    measureStage(); // the only layout read of the gesture; none happen while moving
    const origin = stageOriginRef.current;
    const x = e.clientX - origin.left;
    const y = e.clientY - origin.top;
    const lay = layoutRef.current;
    const state = stateRef.current;

    const slot = hitTestTraySlot(lay, state.tray, x, y);
    const piece = slot !== null ? state.tray[slot] : null;
    if (slot !== null && piece !== null) {
      const rect = getTrayPiecePreviewRect(lay, slot, piece);
      const drag: ActiveDragState = {
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        slotIndex: slot,
        piece,
        grabNormX: Math.max(0, Math.min(1, (x - rect.left) / Math.max(1, rect.width))),
        grabNormY: Math.max(0, Math.min(1, (y - rect.top) / Math.max(1, rect.height))),
        startStageX: x,
        startStageY: y,
        stageX: x,
        stageY: y,
        hasMovedBeyondTapSlop: false,
        pickupElapsedMs: 0,
        snappedAnchor: null,
        isNearBoard: false,
      };
      resolveDragSnap(drag);
      dragRef.current = drag;
      if (effects.returnTween && effects.returnTween.slotIndex === slot) effects.returnTween = null;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // synthetic events cannot be captured
      }
      sound.playPickup();
      haptics.trigger('pickup');
      perf.markInput(e.timeStamp);
      requestFrame();
      return;
    }

    const sel = selectionRef.current;
    if (sel === null) return;
    const selected = state.tray[sel.slotIndex];
    if (selected !== null && pointInRect(x, y, lay.boardFrame)) {
      // Tap-to-place: the piece centres on the tap, with a generous snap radius.
      const snap = resolveSnapAnchor({
        board: state.board,
        piece: selected,
        floatCol: (x - lay.boardLeft) / lay.cellSize - selected.cols * 0.5,
        floatRow: (y - lay.boardTop) / lay.cellSize - selected.rows * 0.5,
        previousAnchor: null,
        snapRadius: TAP_SNAP_RADIUS,
      });
      if (snap.snappedAnchor) commitMove(sel.slotIndex, snap.snappedAnchor.row, snap.snappedAnchor.col);
      else sound.playInvalidRelease();
    } else {
      setSelection(null);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>): void => {
    const drag = dragRef.current;
    const origin = stageOriginRef.current;
    if (drag !== null) {
      if (e.pointerId !== drag.pointerId) return;
      // Store the raw position only: the piece is drawn exactly here on the next frame.
      drag.stageX = e.clientX - origin.left;
      drag.stageY = e.clientY - origin.top;
      if (!drag.hasMovedBeyondTapSlop) {
        const slop = drag.pointerType === 'mouse' ? 5 : 10;
        if (Math.hypot(drag.stageX - drag.startStageX, drag.stageY - drag.startStageY) > slop) {
          drag.hasMovedBeyondTapSlop = true;
        }
      }
      pointerDirtyRef.current = true;
      perf.markInput(e.timeStamp);
      requestFrame();
      return;
    }

    const sel = selectionRef.current;
    if (sel === null || e.pointerType !== 'mouse' || stateRef.current.isGameOver) return;
    const lay = layoutRef.current;
    const x = e.clientX - origin.left;
    const y = e.clientY - origin.top;
    const piece = stateRef.current.tray[sel.slotIndex];
    if (!piece || !pointInRect(x, y, lay.boardFrame)) return;
    const col = Math.max(0, Math.min(BOARD_SIZE - piece.cols, Math.round((x - lay.boardLeft) / lay.cellSize - piece.cols * 0.5)));
    const row = Math.max(0, Math.min(BOARD_SIZE - piece.rows, Math.round((y - lay.boardTop) / lay.cellSize - piece.rows * 0.5)));
    if (row !== sel.cursorAnchor.row || col !== sel.cursorAnchor.col) {
      setSelection({ ...sel, cursorAnchor: { row, col } });
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLElement>): void => {
    const drag = dragRef.current;
    if (drag === null || e.pointerId !== drag.pointerId) return;
    const origin = stageOriginRef.current;
    drag.stageX = e.clientX - origin.left;
    drag.stageY = e.clientY - origin.top;
    pointerDirtyRef.current = false;
    resolveDragSnap(drag);

    const lay = layoutRef.current;
    const pose = computeFloatingPieceTopLeft(drag, lay, settingsRef.current.touchLift);
    dragRef.current = null;
    releaseCapture(drag.pointerId);

    const returnToTray = (): void =>
      effects.startReturnTween(
        {
          slotIndex: drag.slotIndex,
          piece: drag.piece,
          fromLeft: pose.left,
          fromTop: pose.top,
          fromCellSize: pose.currentCellSize,
        },
        reducedRef.current
      );

    if (!drag.hasMovedBeyondTapSlop && pointInRect(drag.stageX, drag.stageY, lay.slotRects[drag.slotIndex])) {
      // A tap (no drag) toggles tap-to-place selection.
      const current = selectionRef.current;
      returnToTray();
      setSelection(
        current && current.slotIndex === drag.slotIndex
          ? null
          : {
              slotIndex: drag.slotIndex,
              cursorAnchor: findDefaultCursorAnchor(stateRef.current.board, drag.piece),
              viaKeyboard: false,
            }
      );
    } else if (drag.snappedAnchor !== null) {
      const anchor = drag.snappedAnchor;
      commitMove(drag.slotIndex, anchor.row, anchor.col, {
        settleFrom: {
          dx: pose.left - (lay.boardLeft + anchor.col * lay.cellSize),
          dy: pose.top - (lay.boardTop + anchor.row * lay.cellSize),
        },
      });
    } else {
      sound.playInvalidRelease();
      returnToTray();
    }
    requestFrame();
  };

  const onPointerCancel = (e: React.PointerEvent<HTMLElement>): void => {
    const drag = dragRef.current;
    if (drag !== null && e.pointerId === drag.pointerId) cancelActiveDrag(true);
  };

  // ---- Keyboard / assistive selection ---------------------------------------------------
  const selectSlot = useCallback(
    (slot: Slot) => {
      const state = stateRef.current;
      const piece = state.tray[slot];
      if (state.isGameOver || !piece || stressRef.current) return;
      sound.unlockOnUserGesture();
      sound.playPickup();
      setSelection({
        slotIndex: slot,
        cursorAnchor: findDefaultCursorAnchor(state.board, piece),
        viaKeyboard: true,
      });
      // Keyboard focus follows the selected piece, so Enter/Space place it even if focus
      // was parked elsewhere (for example on the settings button after closing the dialog).
      stageRef.current
        ?.querySelector<HTMLElement>(`[data-slot="${slot}"]`)
        ?.focus({ preventScroll: true });
      const def = SHAPES_BY_ID.get(piece.shapeId);
      setSrAnnouncement(
        `Selected piece ${slot + 1}: ${def ? def.name : 'block'}. Arrow keys move, Enter places, Escape cancels.`
      );
    },
    [setSelection, sound]
  );

  const placeSelection = useCallback((): void => {
    const sel = selectionRef.current;
    if (!sel) return;
    const piece = stateRef.current.tray[sel.slotIndex];
    if (!piece) return;
    const { row, col } = sel.cursorAnchor;
    if (canPlace(stateRef.current.board, piece, row, col)) {
      commitMove(sel.slotIndex, row, col);
    } else {
      sound.playInvalidRelease();
      setSrAnnouncement(`Cannot place at row ${row + 1}, column ${col + 1}.`);
    }
  }, [commitMove, sound]);

  /** Activation of a tray button by keyboard or assistive technology. */
  const activateSlot = useCallback(
    (slot: Slot) => {
      const sel = selectionRef.current;
      if (sel && sel.slotIndex === slot) placeSelection();
      else selectSlot(slot);
    },
    [placeSelection, selectSlot]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (settingsOpenRef.current || presentationBlockedRef.current || stateRef.current.isGameOver || stressRef.current) return;
      const sel = selectionRef.current;

      if (e.key === 'Escape') {
        if (dragRef.current !== null) {
          e.preventDefault();
          cancelActiveDrag(true);
        } else if (sel !== null) {
          e.preventDefault();
          setSelection(null);
          setSrAnnouncement('Selection cancelled.');
        }
        return;
      }
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const slot = (Number(e.key) - 1) as Slot;
        if (stateRef.current.tray[slot] !== null) {
          e.preventDefault();
          selectSlot(slot);
        }
        return;
      }
      if (e.key.startsWith('Arrow')) {
        if (sel === null) {
          const first = ([0, 1, 2] as const).find((i) => stateRef.current.tray[i] !== null);
          if (first !== undefined) {
            e.preventDefault();
            selectSlot(first);
          }
          return;
        }
        const piece = stateRef.current.tray[sel.slotIndex];
        if (!piece) return;
        e.preventDefault();
        const dRow = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
        const dCol = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        setSelection({
          ...sel,
          cursorAnchor: {
            row: Math.max(0, Math.min(BOARD_SIZE - piece.rows, sel.cursorAnchor.row + dRow)),
            col: Math.max(0, Math.min(BOARD_SIZE - piece.cols, sel.cursorAnchor.col + dCol)),
          },
        });
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && sel !== null) {
        if (document.activeElement === settingsBtnRef.current) return;
        e.preventDefault();
        placeSelection();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cancelActiveDrag, placeSelection, selectSlot, setSelection]);

  // ---- Run / settings actions -------------------------------------------------------------
  const startFreshRun = useCallback(() => {
    cancelActiveDrag(false);
    if (gameOverTimerRef.current !== null) window.clearTimeout(gameOverTimerRef.current);
    gameOverTimerRef.current = null;
    stressRef.current = null;
    presentationBlockedRef.current = false;
    setStressRunning(false);
    const fresh = createNewGame({ seed: freshSeed(), bestScore: stateRef.current.bestScore });
    // Presentation-only option: a different skin per run. Uses Math.random, never the
    // game's seeded RNG, so deals are identical with the option on or off.
    if (settingsRef.current.randomSkinOnNewGame) {
      const nextSettings = { ...settingsRef.current, palette: pickRandomSkin(settingsRef.current.palette) };
      settingsRef.current = nextSettings;
      setSettings(nextSettings);
      if (!persistSettings(nextSettings)) setStorageNoticeVisible(true);
    }
    effects.reset();
    selectionRef.current = null;
    setSelectionState(null);
    setGameOverDialogVisible(false);
    setPeeking(false);
    setSettingsOpen(false);
    setSrAnnouncement('New game started. Empty board, score 0.');
    adoptState(fresh);
    if (!persistGameState(fresh)) setStorageNoticeVisible(true);
  }, [adoptState, cancelActiveDrag, effects]);

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    if (!persistSettings(next)) setStorageNoticeVisible(true);
  }, []);

  const openSettings = useCallback(() => {
    sound.unlockOnUserGesture();
    cancelActiveDrag(true);
    setSettingsOpen(true);
  }, [cancelActiveDrag, sound]);

  const closeSettings = useCallback((restoreFocus = true) => {
    setSettingsOpen(false);
    if (restoreFocus) requestAnimationFrame(() => settingsBtnRef.current?.focus());
  }, []);

  // ---- Lifecycle effects -------------------------------------------------------------------
  useLayoutEffect(() => {
    applyMotionCssVariables(document.documentElement);
    writeScore(stateRef.current.score);
  }, [writeScore]);

  useEffect(() => {
    sound.applySettings(settings);
    haptics.setEnabled(settings.vibrationEnabled);
  }, [haptics, settings, sound]);

  useEffect(() => {
    perf.setEnabled(perfEnabled);
  }, [perf, perfEnabled]);

  // Warm the dealer's code paths in idle slices so the first real refill is not JIT-cold.
  useEffect(() => {
    let cancelled = false;
    let step = 0;
    const schedule = (cb: () => void): void => {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(cb, { timeout: 1500 });
      } else {
        window.setTimeout(cb, 300);
      }
    };
    const run = (): void => {
      if (cancelled) return;
      warmUpGenerator(step++);
      if (step < 3) schedule(run);
    };
    schedule(run);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const listener = (ev: MediaQueryListEvent) => setSystemReduced(ev.matches);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  // Redraw whenever committed state, geometry or appearance changes.
  useEffect(() => {
    requestFrame();
  }, [gameState, layout, selection, settings.palette, settings.touchLift, reducedMotion, requestFrame]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const sync = (): void => {
      const rect = measureStage();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const width = Math.floor(rect.width);
      const height = Math.floor(rect.height);
      if (dimsRef.current.width === width && dimsRef.current.height === height) return;
      dimsRef.current = { width, height };
      cancelActiveDrag(false); // geometry changed under the finger: abort safely
      setStageDims({ width, height });
    };
    sync();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    observer?.observe(el);
    const onHide = (): void => cancelActiveDrag(true);
    window.addEventListener('resize', sync);
    window.addEventListener('blur', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', sync);
      window.removeEventListener('blur', onHide);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [cancelActiveDrag, measureStage]);

  useEffect(
    () => () => {
      sound.destroy();
      if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
      if (gameOverTimerRef.current !== null) window.clearTimeout(gameOverTimerRef.current);
    },
    [sound]
  );

  return {
    gameState,
    settings,
    layout,
    selection,
    reducedMotion,
    hapticsSupported,
    perfEnabled,
    stressRunning,
    storageNoticeVisible,
    dismissStorageNotice: () => setStorageNoticeVisible(false),
    settingsOpen,
    openSettings,
    closeSettings,
    setPresentationBlocked: (blocked: boolean) => { presentationBlockedRef.current = blocked; },
    gameOverDialogVisible,
    peeking,
    setPeeking,
    srAnnouncement,
    recordAnimSeq,
    stageRef,
    canvasRef,
    scoreRef,
    settingsBtnRef,
    stageHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onLostPointerCapture: onPointerCancel,
    },
    activateSlot,
    updateSettings,
    startFreshRun,
    unlockAudio: () => sound.unlockOnUserGesture(),
    perf,
    quality,
    toggleStress,
    resetPerf: () => perf.reset(),
    stressRemaining: () => stressRef.current?.remaining ?? 0,
  };
}
