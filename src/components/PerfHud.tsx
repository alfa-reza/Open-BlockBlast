import React, { useEffect, useRef, useState } from 'react';
import type { AdaptiveQuality, PerfMonitor, PerfSnapshot } from '../perf';

export interface PerfTargets {
  readonly frameIntervalP95: number;
  readonly frameWorkP95: number;
  readonly inputToRenderP95: number;
  readonly generationP95: number;
}

/** Engineering targets scaled to the display refresh rate actually observed. */
export function targetsForHz(hz: number): PerfTargets {
  const rate = hz >= 105 ? 120 : hz >= 80 ? 90 : 60;
  return {
    frameIntervalP95: rate === 120 ? 10 : rate === 90 ? 13.5 : 20,
    frameWorkP95: rate === 120 ? 4 : rate === 90 ? 5.5 : 8,
    inputToRenderP95: rate === 120 ? 17 : rate === 90 ? 22 : 33,
    generationP95: 50,
  };
}

function mark(ok: boolean, hasData: boolean): string {
  return !hasData ? '·' : ok ? '✓' : '✗';
}

export function formatPerfReport(s: PerfSnapshot, quality: string, stress: string): string {
  const t = targetsForHz(s.estimatedHz);
  const hasFrames = s.frameIntervalP95 > 0;
  return [
    `display ~${s.estimatedHz || '?'} Hz   frames drawn ${s.framesRendered}`,
    `${mark(s.frameIntervalP95 <= t.frameIntervalP95, hasFrames)} frame interval p95 ${s.frameIntervalP95.toFixed(1)} ms (≤${t.frameIntervalP95})`,
    `${mark(s.frameWorkP95 <= t.frameWorkP95, hasFrames)} JS+render p95 ${s.frameWorkP95.toFixed(2)} ms, max ${s.frameWorkMax.toFixed(1)} (≤${t.frameWorkP95})`,
    `${mark(s.inputToRenderP95 <= t.inputToRenderP95, s.inputSamples > 0)} input→render p95 ${s.inputToRenderP95.toFixed(1)} ms (≤${t.inputToRenderP95}) n=${s.inputSamples}`,
    `${mark(s.generationP95 <= t.generationP95, s.generationSamples > 0)} generation p95 ${s.generationP95.toFixed(2)} ms, max ${s.generationMax.toFixed(1)} (≤50) n=${s.generationSamples}`,
    `${mark(s.longTasks === 0 && s.longFrames === 0, true)} long tasks ${s.longTaskApiSupported ? s.longTasks : 'n/a'}   frames >50ms ${s.longFrames}`,
    `effects quality ${quality}   ${stress}`,
  ].join('\n');
}

function formatSummary(s: PerfSnapshot): string {
  return `${s.estimatedHz || '–'}Hz · ${s.frameWorkP95.toFixed(1)}ms · LT ${s.longTasks + s.longFrames}`;
}

export interface PerfHudProps {
  readonly monitor: PerfMonitor;
  readonly quality: AdaptiveQuality;
  readonly stressRunning: boolean;
  readonly stressRemaining: () => number;
  readonly onToggleStress: () => void;
  readonly onReset: () => void;
}

/**
 * Validation overlay. Collapsed, it is a small pill in the free centre of the top bar so
 * it never covers the board or tray. It refreshes twice per second by writing textContent
 * directly: no React render and no canvas frame, so "frames drawn" stays constant while
 * the game is idle (which is how idle rendering suspension can be verified on a device).
 */
export function PerfHud(props: PerfHudProps): React.JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const textRef = useRef<HTMLPreElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const update = (): void => {
      const p = propsRef.current;
      const snapshot = p.monitor.snapshot();
      if (pillRef.current) pillRef.current.textContent = formatSummary(snapshot);
      if (textRef.current) {
        const remaining = p.stressRemaining();
        textRef.current.textContent = formatPerfReport(
          snapshot,
          p.quality.level,
          remaining > 0 ? `stress: ${remaining} moves left` : ''
        );
      }
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [expanded]);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top,0px)+10px)] z-50 flex flex-col items-center">
      <button
        type="button"
        aria-label="Performance stats"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="press touch-target pointer-events-auto rounded-full border border-white/20 bg-[#0B1024]/85 px-3 font-mono text-[11px] text-[#DCE6FF]"
      >
        <span ref={pillRef} />
      </button>
      {expanded && (
        <div className="pointer-events-auto mt-1 w-[min(94vw,350px)] rounded-lg border border-white/15 bg-[#0B1024]/92 p-2 text-[10px] leading-tight text-[#DCE6FF] shadow-lg">
          <pre ref={textRef} className="m-0 whitespace-pre-wrap font-mono" />
          <div className="mt-1.5 flex gap-1.5">
            <button
              type="button"
              onClick={props.onToggleStress}
              className="press touch-target flex-1 rounded-md bg-[#4F7CFF] px-3 text-xs font-bold text-white"
            >
              {props.stressRunning ? 'Stop stress test' : 'Run stress test'}
            </button>
            <button
              type="button"
              onClick={props.onReset}
              className="press touch-target flex-1 rounded-md bg-white/15 px-3 text-xs font-bold text-white"
            >
              Reset stats
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
