import React, { useRef } from 'react';
import type { UserSettings } from '../storage';
import { useModalKeys } from './Dialogs';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFD05A]';

interface Props {
  readonly settings: UserSettings;
  readonly photoUrl: string | null;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onImport: (file: File) => Promise<boolean>;
  readonly onRemove: () => Promise<boolean>;
  readonly onChange: (patch: Partial<UserSettings>) => void;
  readonly onClose: () => void;
}

function Slider({ id, label, value, min, max, step, suffix, onChange }: {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly suffix: string;
  readonly onChange: (value: number) => void;
}) {
  return (
    <div className="rounded-xl bg-[#253159] px-3 py-2">
      <div className="flex items-center justify-between gap-3 text-sm">
        <label htmlFor={id} className="font-semibold">{label}</label>
        <span className="tabular-nums-strict text-[#D6E2FF]">{Math.round(value * (suffix === '%' && max === 1 ? 100 : 1))}{suffix}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="touch-range w-full"
      />
    </div>
  );
}

export function BackgroundDialog({ settings, photoUrl, busy, error, onImport, onRemove, onChange, onClose }: Props): React.JSX.Element {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  useModalKeys(panelRef, onClose);

  const chooseFile = () => inputRef.current?.click();
  const handleFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    // Allow replacing with the same filename after a failed import.
    event.currentTarget.value = '';
    if (file) void onImport(file);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="background-title"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="modal-backdrop fixed inset-0 z-40 flex items-center justify-center bg-[#0B1024]/70 p-3"
    >
      <div ref={panelRef} className="modal-panel flex max-h-full w-full max-w-sm flex-col rounded-2xl border border-[#526DB0]/40 bg-[#1E284D] text-[#F4F7FF] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between px-4 pb-1 pt-3">
          <div>
            <h2 id="background-title" className="text-xl font-extrabold">Background</h2>
            <p className="text-xs text-[#AEBEE8]">Your photo stays on this device only</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close background settings" className={`press touch-target flex items-center justify-center rounded-full text-[#CBD7F5] hover:bg-white/10 ${FOCUS}`}>
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
          </button>
        </div>

        <div className="min-h-0 space-y-2 overflow-y-auto px-4 pb-4 pt-1">
          <div role="group" aria-label="Background source" className="grid grid-cols-2 gap-2 rounded-xl bg-[#253159] p-2">
            <button
              type="button"
              aria-pressed={settings.backgroundMode === 'skin'}
              onClick={() => onChange({ backgroundMode: 'skin' })}
              className={`press min-h-[48px] rounded-lg px-2 text-sm font-bold ${FOCUS} ${settings.backgroundMode === 'skin' ? 'bg-[#4F7CFF] text-white' : 'bg-[#192244] text-[#CBD7F5]'}`}
            >
              Skin default
            </button>
            <button
              type="button"
              aria-pressed={settings.backgroundMode === 'custom'}
              disabled={!photoUrl || busy}
              onClick={() => onChange({ backgroundMode: 'custom' })}
              className={`press min-h-[48px] rounded-lg px-2 text-sm font-bold disabled:opacity-45 ${FOCUS} ${settings.backgroundMode === 'custom' ? 'bg-[#4F7CFF] text-white' : 'bg-[#192244] text-[#CBD7F5]'}`}
            >
              My photo
            </button>
          </div>

          <div className="flex h-28 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#142039]">
            {photoUrl ? (
              <img src={photoUrl} alt="Preview of your saved background" className="h-full w-full" style={{ objectFit: settings.backgroundFit, objectPosition: `${settings.backgroundX}% ${settings.backgroundY}%` }} />
            ) : (
              <span className="px-4 text-center text-sm text-[#AEBEE8]">No photo selected. The skin background is active.</span>
            )}
          </div>

          <input
            ref={inputRef}
            tabIndex={-1}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Choose a local background image"
            onChange={handleFile}
            className="sr-only"
          />
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={chooseFile} className={`press min-h-[48px] flex-1 rounded-xl bg-[#4F7CFF] px-2 text-sm font-bold text-white disabled:opacity-50 ${FOCUS}`}>
              {busy ? 'Optimizing...' : photoUrl ? 'Replace image' : 'Choose image'}
            </button>
            {photoUrl && (
              <button type="button" disabled={busy} onClick={() => void onRemove()} className={`press min-h-[48px] rounded-xl bg-white/10 px-4 text-sm font-bold text-[#F4F7FF] disabled:opacity-50 ${FOCUS}`}>
                Remove
              </button>
            )}
          </div>

          {error && <p role="alert" className="rounded-lg border border-[#F8A8A5]/40 bg-[#70343F]/50 px-3 py-2 text-sm text-[#FFE2E0]">{error}</p>}

          {photoUrl && (
            <>
              <div role="group" aria-label="Image fit" className="grid grid-cols-2 gap-2 rounded-xl bg-[#253159] p-2">
                {(['cover', 'contain'] as const).map((fit) => (
                  <button
                    key={fit}
                    type="button"
                    aria-pressed={settings.backgroundFit === fit}
                    onClick={() => onChange({ backgroundFit: fit })}
                    className={`press min-h-[44px] rounded-lg text-sm font-bold capitalize ${FOCUS} ${settings.backgroundFit === fit ? 'bg-[#4F7CFF]' : 'bg-[#192244] text-[#CBD7F5]'}`}
                  >
                    {fit}
                  </button>
                ))}
              </div>
              <Slider id="bg-position-x" label="Horizontal position" value={settings.backgroundX} min={0} max={100} step={1} suffix="%" onChange={(backgroundX) => onChange({ backgroundX })} />
              <Slider id="bg-position-y" label="Vertical position" value={settings.backgroundY} min={0} max={100} step={1} suffix="%" onChange={(backgroundY) => onChange({ backgroundY })} />
              <Slider id="bg-dimming" label="Dim photo" value={settings.backgroundDim} min={0.3} max={0.85} step={0.05} suffix="%" onChange={(backgroundDim) => onChange({ backgroundDim })} />
            </>
          )}
          <p className="text-[11px] leading-relaxed text-[#9FB2E3]">JPEG, PNG or WebP, up to 20 MiB. Compressed locally; the photo may be removed by browser storage cleanup.</p>
        </div>
      </div>
    </div>
  );
}