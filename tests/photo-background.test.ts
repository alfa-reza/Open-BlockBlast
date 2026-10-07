import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNewGame } from '../src/core/game';
import {
  PHOTO_LIMITS, checkPhotoFile, optimizePhoto, readBackgroundPhoto,
  removeBackgroundPhoto, saveBackgroundPhoto, scaledDimensions,
} from '../src/photo-background';
import { DEFAULT_SETTINGS, STORAGE_KEYS, parseSettings, persistGameState, persistSettings, type StorageLike } from '../src/storage';

afterEach(() => vi.unstubAllGlobals());

class MemoryStorage implements StorageLike {
  private readonly data = new Map<string, string>();
  getItem(k: string): string | null { return this.data.get(k) ?? null; }
  setItem(k: string, v: string): void { this.data.set(k, v); }
  removeItem(k: string): void { this.data.delete(k); }
}

describe('Local photo validation and optimization limits', () => {
  it('accepts only JPEG/PNG/WebP <= 20 MiB, rejecting empty/unsupported files before decode', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) expect(checkPhotoFile({ type, size: 500 })).toBeNull();
    expect(checkPhotoFile({ type: 'image/svg+xml', size: 400 })).toMatch(/JPEG/);
    expect(checkPhotoFile({ type: 'image/gif', size: 400 })).toMatch(/JPEG/);
    expect(checkPhotoFile({ type: 'image/png', size: 0 })).toMatch(/empty/);
    expect(checkPhotoFile({ type: 'image/png', size: PHOTO_LIMITS.sourceBytes + 1 })).toMatch(/20 MiB/);
  });

  it('scales proportionally without upscaling and rejects invalid/oversize dimensions', () => {
    expect(scaledDimensions(4000, 2000)).toEqual({ width: 1920, height: 960 });
    expect(scaledDimensions(640, 480)).toEqual({ width: 640, height: 480 });
    expect(scaledDimensions(1000, 1600, 1152)).toEqual({ width: 720, height: 1152 });
    expect(() => scaledDimensions(8000, 8000)).toThrow(/40 megapixels/);
    expect(() => scaledDimensions(0, 200)).toThrow(/invalid/);
  });

  it('rejects invalid imports before touching browser canvas or IndexedDB', async () => {
    const file = { type: 'application/octet-stream', size: 100 } as File;
    await expect(optimizePhoto(file)).rejects.toThrow(/JPEG/);
  });
});

describe('Photo settings migration and failure isolation', () => {
  it('old settings default to skin background, cover, centered, and sufficient dimming', () => {
    const old = parseSettings(JSON.stringify({ schemaVersion: 1, settings: { palette: 'vivid', musicEnabled: true } }));
    expect(old.palette).toBe('vivid');
    expect(old.musicEnabled).toBe(true);
    expect(old.backgroundMode).toBe('skin');
    expect(old.backgroundFit).toBe('cover');
    expect(old.backgroundX).toBe(50);
    expect(old.backgroundY).toBe(50);
    expect(old.backgroundDim).toBeGreaterThanOrEqual(0.3);
  });

  it('background preferences persist independently from gameplay and skin choice', () => {
    const storage = new MemoryStorage();
    const run = createNewGame({ seed: 388 });
    persistGameState(run, storage);
    const before = storage.getItem(STORAGE_KEYS.RUN);
    const settings = { ...DEFAULT_SETTINGS, palette: 'marble', backgroundMode: 'custom' as const, backgroundFit: 'contain' as const, backgroundX: 14, backgroundY: 83, backgroundDim: 0.65 };
    persistSettings(settings, storage);
    expect(parseSettings(storage.getItem(STORAGE_KEYS.SETTINGS)).backgroundMode).toBe('custom');
    expect(parseSettings(storage.getItem(STORAGE_KEYS.SETTINGS)).backgroundFit).toBe('contain');
    expect(parseSettings(storage.getItem(STORAGE_KEYS.SETTINGS)).backgroundX).toBe(14);
    expect(parseSettings(storage.getItem(STORAGE_KEYS.SETTINGS)).backgroundY).toBe(83);
    expect(storage.getItem(STORAGE_KEYS.RUN)).toBe(before);
    persistSettings({ ...settings, palette: 'starlight' }, storage);
    expect(parseSettings(storage.getItem(STORAGE_KEYS.SETTINGS)).backgroundMode).toBe('custom');
    expect(storage.getItem(STORAGE_KEYS.RUN)).toBe(before);
  });

  it('clamps malformed settings to safe ranges and ignores invalid fit/mode', () => {
    const data = parseSettings(JSON.stringify({ schemaVersion: 1, settings: { backgroundMode: 'alien', backgroundFit: 'tile', backgroundX: -400, backgroundY: 500, backgroundDim: 0 } }));
    expect(data.backgroundMode).toBe('skin');
    expect(data.backgroundFit).toBe('cover');
    expect(data.backgroundX).toBe(0);
    expect(data.backgroundY).toBe(100);
    expect(data.backgroundDim).toBe(0.3);
  });

  it('storage unavailable reports failures without changing game saves', async () => {
    vi.stubGlobal('indexedDB', undefined);
    await expect(readBackgroundPhoto()).rejects.toThrow(/unavailable/);
    await expect(saveBackgroundPhoto(new Blob(['sample'], { type: 'image/jpeg' }))).rejects.toThrow(/previous background is unchanged/);
    await expect(removeBackgroundPhoto()).rejects.toThrow(/try again/);
    await expect(saveBackgroundPhoto(new Blob([new Uint8Array(PHOTO_LIMITS.storedBytes + 1)], { type: 'image/jpeg' }))).rejects.toThrow(/exceeds 3 MiB/);
  });
});