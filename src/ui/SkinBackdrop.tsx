import { useEffect, useRef } from 'react';
import type { UserSettings } from '../storage';
import { drawSkinBackground, skinBackgroundCss } from './skin-drawing';
import type { SkinDefinition } from './skin-api';

interface Props {
  readonly skin: SkinDefinition;
  readonly settings: UserSettings;
  readonly photoUrl: string | null;
}

/** Static DOM layer. Photo decoding and skin art are never part of game animation frames. */
export function SkinBackdrop({ skin, settings, photoUrl }: Props) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const showingPhoto = settings.backgroundMode === 'custom' && photoUrl !== null;

  useEffect(() => {
    if (!skin.drawBackground || showingPhoto) return;
    const layer = layerRef.current;
    const canvas = canvasRef.current;
    if (!layer || !canvas) return;
    const draw = () => {
      const width = layer.clientWidth;
      const height = layer.clientHeight;
      if (width <= 0 || height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      drawSkinBackground(ctx, skin, { x: 0, y: 0, width, height });
    };
    draw();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(draw) : null;
    observer?.observe(layer);
    return () => observer?.disconnect();
  }, [skin, showingPhoto]);

  return (
    <div ref={layerRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden" style={skinBackgroundCss(skin)}>
      {skin.drawBackground && !showingPhoto && <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />}
      {showingPhoto && (
        <div className="absolute inset-0 bg-[#0E172A]">
          <img
            src={photoUrl}
            alt=""
            draggable={false}
            className="photo-background-image absolute inset-0 h-full w-full select-none"
            style={{ objectFit: settings.backgroundFit, objectPosition: `${settings.backgroundX}% ${settings.backgroundY}%` }}
          />
          <div className="absolute inset-0 bg-[#07101E]" style={{ opacity: settings.backgroundDim }} />
        </div>
      )}
    </div>
  );
}