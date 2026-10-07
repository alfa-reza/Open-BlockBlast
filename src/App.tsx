import React, { Component, useEffect, useRef, useState } from 'react';
import { BackgroundDialog } from './components/BackgroundDialog';
import { GameOverDialog, SettingsDialog, SkinGalleryDialog } from './components/Dialogs';
import { PerfHud } from './components/PerfHud';
import { hasLegalPlacement } from './core/board';
import { SHAPES_BY_ID } from './core/shapes';
import { STORAGE_KEYS } from './storage';
import { SkinBackdrop } from './ui/SkinBackdrop';
import { MOTION } from './ui/motion';
import { getSkin } from './ui/skins';
import { useGameController } from './useGameController';
import { usePhotoBackground } from './usePhotoBackground';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFD05A]';

interface BoundaryState {
  readonly hasError: boolean;
}

class GameErrorBoundary extends Component<{ readonly children: React.ReactNode }, BoundaryState> {
  public state: BoundaryState = { hasError: false };

  public static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  private recover = (): void => {
    try {
      window.localStorage.removeItem(STORAGE_KEYS.RUN);
    } catch {
      // storage may be unavailable
    }
    window.location.reload();
  };

  public render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#374D85] p-6 text-center text-[#F4F7FF]">
        <div className="max-w-sm rounded-2xl border border-[#4A63A3]/40 bg-[#202A50] p-6 shadow-xl">
          <h1 className="mb-2 text-xl font-bold">Something went wrong</h1>
          <p className="mb-5 text-sm text-[#CBD7F5]">
            The game hit an unexpected error. Your personal best is safe.
          </p>
          <button
            type="button"
            onClick={this.recover}
            className="press min-h-[48px] w-full rounded-xl bg-[#44C759] px-5 font-bold text-[#0E2414]"
          >
            Start Fresh Board
          </button>
        </div>
      </div>
    );
  }
}

function OpenBlockBlastGame(): React.JSX.Element {
  const g = useGameController();
  const { gameState, settings, layout, selection } = g;
  const theme = getSkin(settings.palette);
  const photo = usePhotoBackground(settings.backgroundMode, g.updateSettings);
  const showingPhoto = settings.backgroundMode === 'custom' && photo.url !== null;
  const hudText = showingPhoto ? '#FFF8EE' : theme.hudText;
  const hudBest = showingPhoto ? '#FFE3A0' : theme.hudBest;
  const comboGrace = Math.max(0, 3 - gameState.comboMissCount);
  const [skinsOpen, setSkinsOpen] = useState(false);
  const [backgroundOpen, setBackgroundOpen] = useState(false);

  const closeGallery = () => {
    setSkinsOpen(false);
    setBackgroundOpen(false);
    g.setPresentationBlocked(false);
    requestAnimationFrame(() => g.settingsBtnRef.current?.focus());
  };

  // Combo reset: keep the chip mounted briefly so it can fade out instead of vanishing.
  const [fadingCombo, setFadingCombo] = useState(0);
  const prevComboRef = useRef(gameState.combo);
  useEffect(() => {
    const prev = prevComboRef.current;
    prevComboRef.current = gameState.combo;
    if (prev > 0 && gameState.combo === 0) {
      setFadingCombo(prev);
      const id = window.setTimeout(() => setFadingCombo(0), MOTION.comboReset);
      return () => window.clearTimeout(id);
    }
    if (gameState.combo > 0) setFadingCombo(0);
    return undefined;
  }, [gameState.combo]);
  const chipCombo = gameState.combo >= 1 ? gameState.combo : fadingCombo;
  const hasLiveProgress =
    !gameState.isGameOver && (gameState.moveCount > 0 || gameState.score > 0);

  useEffect(() => {
    document.body.style.backgroundColor = theme.appBg;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.appBg);
  }, [theme.appBg]);

  return (
    <div
      data-reduced-motion={g.reducedMotion ? 'true' : 'false'}
      style={{ backgroundColor: theme.appBg, color: hudText }}
      className="safe-shell app-shell relative h-full w-full overflow-hidden"
    >
      <SkinBackdrop skin={theme} settings={settings} photoUrl={photo.url} />
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {g.srAnnouncement}
      </div>

      {/* HUD: stacked above the stage in portrait, a fixed side column in short landscape. */}
      <div className="hud-column">
      {/* Top bar: fixed height, layout-contained. */}
      <header className={`hud-box relative z-10 flex h-12 w-full max-w-[490px] items-center justify-between ${showingPhoto ? 'photo-hud' : ''}`}>
        <div
          key={g.recordAnimSeq}
          role="img"
          aria-label={`Personal best ${gameState.bestScore}`}
          className={`flex items-center gap-2 pl-1 ${g.recordAnimSeq > 0 ? 'record-celebrating' : ''}`}
        >
          <svg viewBox="0 0 28 24" className="h-6 w-7 shrink-0" aria-hidden="true">
            <path
              d="M2.5 19.5L1 6.5L8.2 12L14 3.2L19.8 12L27 6.5L25.5 19.5H2.5Z"
              fill="#FFD05A"
              stroke="#C98A12"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <rect x="2.5" y="20" width="23" height="2.6" rx="1.3" fill="#EAB308" />
          </svg>
          <span
            style={{ color: hudBest }}
            className="tabular-nums-strict text-xl font-extrabold tracking-tight sm:text-2xl"
          >
            {gameState.bestScore}
          </span>
        </div>

        <button
          ref={g.settingsBtnRef}
          type="button"
          onClick={g.openSettings}
          aria-label="Settings"
          aria-haspopup="dialog"
          aria-expanded={g.settingsOpen}
          style={{ color: hudText }}
          className={`press flex h-12 w-12 items-center justify-center rounded-full hover:bg-white/10 ${FOCUS_RING}`}
        >
          <svg
            viewBox="0 0 24 24"
            className="h-7 w-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="3.2" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </header>

      {/*
        Score: fixed-height box. The number is written imperatively by the frame loop
        (no React render per tick) and the combo chip lives in a reserved slot, so neither
        can shift the board or resize the canvas stage.
      */}
      <section
        aria-label="Current score"
        className={`hud-box relative z-10 flex h-[78px] w-full flex-col items-center justify-start ${showingPhoto ? 'photo-hud' : ''}`}
      >
        <span className="sr-only">{gameState.score}</span>
        <div
          key={g.recordAnimSeq}
          ref={g.scoreRef}
          aria-hidden="true"
          style={{ color: hudText }}
          className={`tabular-nums-strict h-[50px] text-[2.9rem] leading-[50px] font-black tracking-tight ${g.recordAnimSeq > 0 ? 'score-record' : ''}`}
        />
        <div className="flex h-7 items-center justify-center">
          {chipCombo >= 1 && (
            <div
              className={`flex items-center gap-2 rounded-full border border-[#84E1FF]/25 bg-[#192244]/75 px-2.5 py-0.5 text-xs font-bold text-[#84E1FF] ${gameState.combo === 0 ? 'combo-fade-out' : ''}`}
              title={`${comboGrace} placement${comboGrace === 1 ? '' : 's'} left to clear a line and keep the combo`}
            >
              <span>COMBO ×{chipCombo}</span>
              <span className="flex items-center gap-1" aria-hidden="true">
                {[0, 1, 2].map((seg) => (
                  <span
                    key={seg}
                    className={`h-1.5 w-3 rounded-full ${seg < comboGrace ? 'bg-[#FFD05A]' : 'bg-white/20'}`}
                  />
                ))}
              </span>
            </div>
          )}
        </div>
      </section>
      </div>

      {/* Gameplay stage: one canvas (board, tray, drag, effects) + accessible tray buttons. */}
      <main
        ref={g.stageRef}
        {...g.stageHandlers}
        className="game-drag-surface relative z-10 min-h-0 w-full max-w-[760px] flex-1"
      >
        <canvas
          ref={g.canvasRef}
          style={{ width: `${layout.stageWidth}px`, height: `${layout.stageHeight}px` }}
          className="pointer-events-none block"
        />

        {!gameState.isGameOver &&
          ([0, 1, 2] as const).map((slot) => {
            const piece = gameState.tray[slot];
            if (!piece) return null;
            const rect = layout.slotRects[slot];
            const def = SHAPES_BY_ID.get(piece.shapeId);
            const fits = hasLegalPlacement(gameState.board, piece);
            return (
              <button
                key={piece.instanceId}
                type="button"
                data-slot={slot}
                style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
                aria-label={`Piece ${slot + 1}: ${def ? def.name : 'block'}, ${piece.cells.length} ${
                  piece.cells.length === 1 ? 'block' : 'blocks'
                }${fits ? '' : ', no space on the board right now'}`}
                aria-pressed={selection?.slotIndex === slot}
                onClick={(ev) => {
                  // Keyboard / assistive activation only: pointer input is handled by the stage.
                  if (ev.detail === 0) g.activateSlot(slot);
                }}
                className="absolute rounded-xl bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#FFD05A]"
              />
            );
          })}

        {gameState.isGameOver && g.gameOverDialogVisible && g.peeking && (
          <div className="absolute inset-x-0 bottom-2 flex justify-center">
            <button
              type="button"
              onClick={() => g.setPeeking(false)}
              className={`press min-h-[48px] rounded-full border border-[#FFD05A]/40 bg-[#192244]/95 px-6 text-sm font-bold text-[#FFD05A] shadow-lg ${FOCUS_RING}`}
            >
              Back to Results
            </button>
          </div>
        )}
      </main>

      {/* Overlay toast: absolutely positioned so showing it never reflows the stage. */}
      {g.storageNoticeVisible && (
        <div
          role="status"
          className="absolute left-1/2 top-[calc(env(safe-area-inset-top,0px)+58px)] z-20 flex w-[min(92vw,420px)] -translate-x-1/2 items-center gap-2 rounded-xl border border-white/15 bg-[#192244]/95 py-1 pl-3 pr-1 text-xs text-[#CBD7F5] shadow-lg"
        >
          <span className="flex-1">Saving is unavailable — progress lasts for this session only.</span>
          <button
            type="button"
            onClick={g.dismissStorageNotice}
            aria-label="Dismiss notice"
            className={`press touch-target rounded-lg px-3 font-bold text-[#FFD05A] hover:bg-white/10 ${FOCUS_RING}`}
          >
            OK
          </button>
        </div>
      )}

      {g.settingsOpen && (
        <SettingsDialog
          settings={settings}
          hapticsSupported={g.hapticsSupported}
          hasLiveProgress={hasLiveProgress}
          score={gameState.score}
          bestScore={gameState.bestScore}
          onChange={g.updateSettings}
          onClose={g.closeSettings}
          onNewGame={g.startFreshRun}
          onAudioGesture={g.unlockAudio}
          onOpenSkins={() => {
            g.setPresentationBlocked(true);
            g.closeSettings(false);
            setSkinsOpen(true);
          }}
          onOpenBackground={() => {
            g.setPresentationBlocked(true);
            g.closeSettings(false);
            setBackgroundOpen(true);
          }}
        />
      )}

      {skinsOpen && (
        <SkinGalleryDialog
          settings={settings}
          onChange={g.updateSettings}
          onClose={closeGallery}
        />
      )}

      {backgroundOpen && (
        <BackgroundDialog
          settings={settings}
          photoUrl={photo.url}
          busy={photo.busy}
          error={photo.error}
          onImport={photo.importImage}
          onRemove={photo.removeImage}
          onChange={g.updateSettings}
          onClose={closeGallery}
        />
      )}

      {gameState.isGameOver && g.gameOverDialogVisible && !g.peeking && !g.settingsOpen && !skinsOpen && !backgroundOpen && (
        <GameOverDialog
          state={gameState}
          onPlayAgain={g.startFreshRun}
          onViewBoard={() => g.setPeeking(true)}
        />
      )}

      {g.perfEnabled && (
        <PerfHud
          monitor={g.perf}
          quality={g.quality}
          stressRunning={g.stressRunning}
          stressRemaining={g.stressRemaining}
          onToggleStress={g.toggleStress}
          onReset={g.resetPerf}
        />
      )}
    </div>
  );
}

export function App(): React.JSX.Element {
  return (
    <GameErrorBoundary>
      <OpenBlockBlastGame />
    </GameErrorBoundary>
  );
}

export default App;
