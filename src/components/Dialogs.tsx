import React, { useEffect, useRef, useState } from 'react';
import type { GameState } from '../core/types';
import {
  SKINS,
  SKINS_BY_ID,
  getCachedSkinThumbnail,
  getSkinThumbnail,
  pickRandomSkin,
  type ColorPaletteId,
} from '../ui/skins';
import type { SkinDefinition } from '../ui/skin-api';
import type {
  ReducedMotionPreference,
  TouchLiftPreset,
  UserSettings,
} from '../storage';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFD05A]';

/** Initial focus, Tab trapping and Escape handling for a modal panel. */
export function useModalKeys(
  panelRef: React.RefObject<HTMLDivElement | null>,
  onEscape: () => void
): void {
  const escapeRef = useRef(onEscape);
  escapeRef.current = onEscape;

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const focusables = (): HTMLElement[] =>
      Array.from(
        panel.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]):not([tabindex="-1"])')
      );
    focusables()[0]?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        escapeRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [panelRef]);
}

function SwitchRow(props: {
  readonly label: string;
  readonly hint?: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onToggle: () => void;
}): React.JSX.Element {
  const on = props.checked && !props.disabled;
  // The whole row is the switch, so the hit target is the full row (>= 52 px tall).
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={props.disabled}
      onClick={props.onToggle}
      className={`press flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl bg-[#253159] px-3.5 py-2 text-left ${FOCUS_RING} ${
        props.disabled ? 'cursor-not-allowed opacity-55' : ''
      }`}
    >
      <span>
        <span className="block text-sm font-bold">{props.label}</span>
        {props.hint && <span className="block text-xs text-[#AEBEE8]">{props.hint}</span>}
      </span>
      <span
        aria-hidden="true"
        className={`flex h-7 w-12 shrink-0 items-center rounded-full ${
          on ? 'bg-[#44C759]' : 'bg-white/20'
        }`}
      >
        <span
          className={`switch-thumb block h-5 w-5 rounded-full bg-white shadow ${
            on ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}

function Segmented<T extends string>(props: {
  readonly label: string;
  readonly value: T;
  readonly options: ReadonlyArray<{ readonly id: T; readonly label: string }>;
  readonly onSelect: (id: T) => void;
}): React.JSX.Element {
  return (
    <div className="rounded-xl bg-[#253159] p-2.5" role="group" aria-label={props.label}>
      <div className="mb-1.5 px-1 text-sm font-bold">{props.label}</div>
      <div className="flex gap-1.5">
        {props.options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            aria-pressed={props.value === opt.id}
            onClick={() => props.onSelect(opt.id)}
            className={`press touch-target flex-1 rounded-lg px-1 text-sm font-bold ${FOCUS_RING} ${
              props.value === opt.id
                ? 'bg-[#4F7CFF] text-white shadow'
                : 'bg-[#192244] text-[#CBD7F5]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function VolumeSlider(props: {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly onChange: (v: number) => void;
}): React.JSX.Element {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-[#253159] px-3.5">
      <label htmlFor={props.id} className="w-24 shrink-0 text-xs font-semibold text-[#BDCBF0]">
        {props.label}
      </label>
      <input
        id={props.id}
        type="range"
        min={0.1}
        max={1}
        step={0.05}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="touch-range min-w-0 flex-1"
      />
    </div>
  );
}

export interface SettingsDialogProps {
  readonly settings: UserSettings;
  readonly hapticsSupported: boolean;
  readonly hasLiveProgress: boolean;
  readonly score: number;
  readonly bestScore: number;
  readonly onChange: (patch: Partial<UserSettings>) => void;
  readonly onClose: () => void;
  readonly onNewGame: () => void;
  readonly onAudioGesture: () => void;
  readonly onOpenSkins: () => void;
  readonly onOpenBackground: () => void;
}

export function SettingsDialog(props: SettingsDialogProps): React.JSX.Element {
  const { settings, onChange } = props;
  const [confirming, setConfirming] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useModalKeys(panelRef, () => {
    if (confirming) setConfirming(false);
    else props.onClose();
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
      className="modal-backdrop fixed inset-0 z-40 flex items-center justify-center bg-[#0B1024]/75 p-3"
    >
      <div
        ref={panelRef}
        className="modal-panel flex max-h-full w-full max-w-sm flex-col rounded-2xl border border-[#526DB0]/40 bg-[#1E284D] text-[#F4F7FF] shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between px-4 pt-3 pb-1">
          <h2 id="settings-title" className="text-xl font-extrabold">
            {confirming ? 'Start New Game?' : 'Settings'}
          </h2>
          <button
            type="button"
            onClick={props.onClose}
            aria-label="Close settings"
            className={`press touch-target flex items-center justify-center rounded-full text-[#CBD7F5] hover:bg-white/10 ${FOCUS_RING}`}
          >
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </div>

        {confirming ? (
          <div className="space-y-4 px-4 pb-4 pt-2">
            <p className="text-sm leading-relaxed text-[#D7E2FF]">
              Abandon the current board with <strong className="text-white">{props.score}</strong>{' '}
              points and start a fresh run? Your personal best (
              <strong className="text-[#FFD05A]">{props.bestScore}</strong>) is kept.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className={`press min-h-[48px] flex-1 rounded-xl bg-white/10 text-sm font-bold ${FOCUS_RING}`}
              >
                Keep Playing
              </button>
              <button
                type="button"
                onClick={props.onNewGame}
                className={`press min-h-[48px] flex-1 rounded-xl bg-[#EB4D4B] text-sm font-extrabold text-white shadow-md ${FOCUS_RING}`}
              >
                New Game
              </button>
            </div>
          </div>
        ) : (
          <div className="min-h-0 space-y-2 overflow-y-auto px-4 pb-4 pt-1">
            <SwitchRow
              label="Sound Effects"
              checked={settings.soundEnabled}
              onToggle={() => {
                props.onAudioGesture();
                onChange({ soundEnabled: !settings.soundEnabled });
              }}
            />
            {settings.soundEnabled && (
              <VolumeSlider
                id="sfx-volume"
                label="Effects volume"
                value={settings.sfxVolume}
                onChange={(v) => onChange({ sfxVolume: v })}
              />
            )}
            <SwitchRow
              label="Ambient Music"
              hint="Calm procedural synth loop"
              checked={settings.musicEnabled}
              onToggle={() => {
                props.onAudioGesture();
                onChange({ musicEnabled: !settings.musicEnabled });
              }}
            />
            {settings.musicEnabled && (
              <VolumeSlider
                id="music-volume"
                label="Music volume"
                value={settings.musicVolume}
                onChange={(v) => onChange({ musicVolume: v })}
              />
            )}
            <SwitchRow
              label="Vibration"
              hint={props.hapticsSupported ? undefined : 'Not available on this device'}
              checked={settings.vibrationEnabled}
              disabled={!props.hapticsSupported}
              onToggle={() => onChange({ vibrationEnabled: !settings.vibrationEnabled })}
            />
            <Segmented<ReducedMotionPreference>
              label="Motion"
              value={settings.reducedMotion}
              options={[
                { id: 'system', label: 'System' },
                { id: 'off', label: 'Full' },
                { id: 'on', label: 'Reduced' },
              ]}
              onSelect={(id) => onChange({ reducedMotion: id })}
            />
            <Segmented<TouchLiftPreset>
              label="Touch drag lift"
              value={settings.touchLift}
              options={[
                { id: 'compact', label: 'Low' },
                { id: 'standard', label: 'Medium' },
                { id: 'high', label: 'High' },
              ]}
              onSelect={(id) => onChange({ touchLift: id })}
            />
            <button
              type="button"
              onClick={props.onOpenSkins}
              aria-haspopup="dialog"
              className={`press flex min-h-[56px] w-full items-center gap-3 rounded-xl bg-[#253159] px-3.5 text-left ${FOCUS_RING}`}
            >
              <img
                src={getSkinThumbnail(settings.palette, 56, 40, Math.min(2, window.devicePixelRatio || 1))}
                alt=""
                width={56}
                height={40}
                className="h-10 w-14 shrink-0 rounded-md"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">Skins</span>
                <span className="block truncate text-xs text-[#AEBEE8]">
                  {SKINS_BY_ID[settings.palette].name}
                  {settings.randomSkinOnNewGame ? ' · random on new game' : ''}
                </span>
              </span>
              <span aria-hidden="true" className="text-lg text-[#AEBEE8]">›</span>
            </button>
            <button
              type="button"
              onClick={props.onOpenBackground}
              aria-haspopup="dialog"
              className={`press flex min-h-[56px] w-full items-center justify-between rounded-xl bg-[#253159] px-3.5 text-left ${FOCUS_RING}`}
            >
              <span>
                <span className="block text-sm font-bold">Background</span>
                <span className="block text-xs text-[#AEBEE8]">
                  {settings.backgroundMode === 'custom' ? 'Personal photo' : 'Skin background'}
                </span>
              </span>
              <span aria-hidden="true" className="text-lg text-[#AEBEE8]">›</span>
            </button>
            <SwitchRow
              label="Performance overlay"
              hint="Live frame, input and generation timings"
              checked={settings.perfOverlay}
              onToggle={() => onChange({ perfOverlay: !settings.perfOverlay })}
            />
            <button
              type="button"
              onClick={() => (props.hasLiveProgress ? setConfirming(true) : props.onNewGame())}
              className={`press min-h-[48px] w-full rounded-xl bg-[#44C759] text-base font-extrabold text-[#0B2211] shadow-md ${FOCUS_RING}`}
            >
              New Game
            </button>
            <p className="pt-0.5 text-center text-[11px] text-[#9FB2E3]">
              Drag, or tap a piece then tap the board · Keys 1–3, arrows, Enter
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export interface GameOverDialogProps {
  readonly state: GameState;
  readonly onPlayAgain: () => void;
  readonly onViewBoard: () => void;
}

export function GameOverDialog(props: GameOverDialogProps): React.JSX.Element {
  const { state } = props;
  const panelRef = useRef<HTMLDivElement | null>(null);
  useModalKeys(panelRef, props.onViewBoard);
  const isRecord = state.hadPositiveBestAtStart && state.recordCelebrated;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
      className="modal-backdrop fixed inset-0 z-30 flex items-center justify-center bg-[#0B1024]/75 p-4"
    >
      <div
        ref={panelRef}
        className="modal-panel w-full max-w-xs rounded-3xl border border-[#5A76BD]/45 bg-[#1E284D] p-5 text-center text-[#F4F7FF] shadow-2xl"
      >
        {isRecord && (
          <div className="mx-auto mb-2 inline-flex rounded-full border border-[#FFD05A]/40 bg-[#FFD05A]/20 px-3 py-1 text-xs font-extrabold tracking-wide text-[#FFD05A]">
            ★ NEW PERSONAL BEST
          </div>
        )}
        <h2 id="gameover-title" className="text-2xl font-black tracking-tight">
          No More Moves
        </h2>

        <div className="mt-3 rounded-2xl border border-white/10 bg-[#161F3E] p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-[#A7B9E8]">Final Score</div>
          <div className="tabular-nums-strict mt-0.5 text-4xl font-black">{state.score}</div>
          <div className="mt-3 flex items-center justify-center gap-2 border-t border-white/10 pt-2.5 text-sm font-bold text-[#FFD05A]">
            <span>Best</span>
            <span className="tabular-nums-strict text-base font-extrabold">{state.bestScore}</span>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-[#253159]/80 py-2">
            <div className="text-[11px] text-[#9FB2E3]">Lines cleared</div>
            <div className="tabular-nums-strict text-sm font-extrabold">{state.linesClearedTotal}</div>
          </div>
          <div className="rounded-xl bg-[#253159]/80 py-2">
            <div className="text-[11px] text-[#9FB2E3]">Max combo</div>
            <div className="tabular-nums-strict text-sm font-extrabold">×{state.maxComboThisRun}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={props.onPlayAgain}
          className={`press mt-4 min-h-[52px] w-full rounded-2xl bg-[#44C759] text-lg font-black text-[#0B2211] shadow-lg ${FOCUS_RING}`}
        >
          Play Again
        </button>
        <button
          type="button"
          onClick={props.onViewBoard}
          className={`press mt-2 min-h-[44px] w-full rounded-xl text-sm font-bold text-[#B9C9F2] hover:bg-white/5 ${FOCUS_RING}`}
        >
          View Final Board
        </button>
      </div>
    </div>
  );
}

export interface SkinGalleryDialogProps {
  readonly settings: UserSettings;
  readonly onChange: (patch: Partial<UserSettings>) => void;
  readonly onClose: () => void;
}

function GalleryThumbnail({ skin, index, dpr }: { readonly skin: SkinDefinition; readonly index: number; readonly dpr: number }) {
  const width = 104;
  const height = 76;
  const [src, setSrc] = useState<string | null>(() => getCachedSkinThumbnail(skin.id, width, height, dpr));
  useEffect(() => {
    if (src) return;
    let cancelled = false;
    let idleId: number | null = null;
    const draw = () => {
      if (!cancelled) setSrc(getSkinThumbnail(skin.id, width, height, dpr));
    };
    // At most one or two new previews per frame. Opening the gallery must not cause
    // a >50 ms task when many procedural skins are bundled.
    const timeout = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') idleId = window.requestIdleCallback(draw, { timeout: 900 });
      else draw();
    }, index * 28);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      if (idleId !== null && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId);
    };
  }, [skin.id, index, dpr, src]);

  return src ? (
    <img src={src} alt="" width={width} height={height} className="aspect-[104/76] w-full object-cover" />
  ) : (
    <span aria-hidden="true" className="flex aspect-[104/76] w-full items-center justify-center" style={{ backgroundColor: skin.appBg }}>
      <span className="h-8 w-8 rounded-md" style={{ backgroundColor: skin.blocks.blue.faceTop, boxShadow: `12px 8px 0 ${skin.blocks.yellow.faceTop}` }} />
    </span>
  );
}

/**
 * Skin gallery: every skin is free and applies instantly (the live board behind the dimmed
 * backdrop is the preview). Presentation only: choosing a skin never touches game state.
 */
export function SkinGalleryDialog(props: SkinGalleryDialogProps): React.JSX.Element {
  const { settings, onChange } = props;
  const panelRef = useRef<HTMLDivElement | null>(null);
  useModalKeys(panelRef, props.onClose);
  const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);

  const choose = (id: ColorPaletteId): void => {
    // A deliberate pick switches "random on new game" off; the user can re-enable it.
    onChange({ palette: id, randomSkinOnNewGame: false });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="skins-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
      className="modal-backdrop fixed inset-0 z-40 flex items-center justify-center bg-[#0B1024]/60 p-3"
    >
      <div
        ref={panelRef}
        className="modal-panel flex max-h-full w-full max-w-sm flex-col rounded-2xl border border-[#526DB0]/40 bg-[#1E284D] text-[#F4F7FF] shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between px-4 pt-3 pb-1">
          <div>
            <h2 id="skins-title" className="text-xl font-extrabold">Skins</h2>
            <p className="text-xs text-[#AEBEE8]">{SKINS.length} original skins · all available · tap to apply</p>
          </div>
          <button
            type="button"
            onClick={props.onClose}
            aria-label="Close skins"
            className={`press touch-target flex items-center justify-center rounded-full text-[#CBD7F5] hover:bg-white/10 ${FOCUS_RING}`}
          >
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto px-3 pb-3 pt-1">
          <div role="radiogroup" aria-label="Choose a skin" className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-3">
            {SKINS.map((skin, index) => {
              const selected = skin.id === settings.palette;
              return (
                <button
                  key={skin.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={`${skin.name}. ${skin.description}`}
                  onClick={() => choose(skin.id)}
                  className={`press relative flex flex-col items-stretch overflow-hidden rounded-xl border-2 bg-[#141B38] text-left ${FOCUS_RING} ${
                    selected ? 'border-[#4F7CFF]' : 'border-white/10'
                  }`}
                >
                  <GalleryThumbnail key={`${skin.id}-${dpr}`} skin={skin} index={index} dpr={dpr} />
                  <span className="truncate px-1.5 py-1 text-center text-[11px] font-bold">{skin.name}</span>
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#4F7CFF] text-white shadow"
                    >
                      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 10.5l4 4 8-9" />
                      </svg>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={() => onChange({ palette: pickRandomSkin(settings.palette) })}
              className={`press min-h-[48px] w-full rounded-xl bg-[#4F7CFF] text-sm font-extrabold text-white shadow-md ${FOCUS_RING}`}
            >
              Random skin
            </button>
            <SwitchRow
              label="Random on new game"
              hint="Pick a different skin each time a run starts"
              checked={settings.randomSkinOnNewGame}
              onToggle={() => onChange({ randomSkinOnNewGame: !settings.randomSkinOnNewGame })}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
