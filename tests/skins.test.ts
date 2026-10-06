import { describe, expect, it } from 'vitest';
import { applyPlacementMove, createNewGame } from '../src/core/game';
import { createRngFromSeed } from '../src/core/rng';
import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  loadHydratedSession,
  parseSettings,
  persistGameState,
  persistSettings,
  type StorageLike,
} from '../src/storage';
import { SKINS, SKINS_BY_ID, SKIN_IDS, isSkinId, pickRandomSkin, shadesFromBase } from '../src/ui/skins';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

describe('Skin registry', () => {
  it('ships 13 skins with unique ids, Classic and Vivid first, all with 7 block shades', () => {
    expect(SKINS.length).toBe(13);
    expect(SKIN_IDS.length).toBe(13);
    expect(new Set(SKIN_IDS).size).toBe(13);
    expect(SKINS[0].id).toBe('classic');
    expect(SKINS[1].id).toBe('vivid');
    for (const skin of SKINS) {
      expect(Object.keys(skin.blocks).sort()).toEqual(['blue', 'cyan', 'green', 'orange', 'purple', 'red', 'yellow']);
      expect(skin.name.length).toBeGreaterThan(0);
      expect(skin.hudText).toMatch(/^#/);
    }
    const materials = new Set(SKINS.map((s) => s.material));
    expect(materials.size).toBeGreaterThanOrEqual(10);
  });

  it('keeps the original Classic and Vivid tile colours byte-for-byte', () => {
    expect(SKINS_BY_ID.classic.blocks.blue.faceTop).toBe('#4F7CFF');
    expect(SKINS_BY_ID.classic.blocks.yellow.bevelTop).toBe('#FFE07D');
    expect(SKINS_BY_ID.classic.appBg).toBe('#374D85');
    expect(SKINS_BY_ID.vivid.blocks.purple.bevelBottom).toBe('#4C1D95');
    expect(SKINS_BY_ID.vivid.appBg).toBe('#26355D');
  });

  it('derives bevel shades deterministically from a base colour', () => {
    const a = shadesFromBase('#4F7CFF');
    expect(a).toEqual(shadesFromBase('#4F7CFF'));
    expect(a.bevelTop).not.toBe(a.bevelBottom);
  });

  it('random pick always returns a different, valid skin and is injectable', () => {
    for (const id of SKIN_IDS) {
      for (let i = 0; i < 20; i++) {
        const next = pickRandomSkin(id);
        expect(next).not.toBe(id);
        expect(isSkinId(next)).toBe(true);
      }
    }
    expect(pickRandomSkin('classic', () => 0)).toBe('vivid');
    expect(pickRandomSkin('classic', () => 0.999)).toBe('candy');
  });
});

describe('Skin persistence and migration', () => {
  it('old classic / vivid settings records load unchanged', () => {
    const old = JSON.stringify({ schemaVersion: 1, settings: { soundEnabled: false, palette: 'vivid', touchLift: 'high' } });
    const parsed = parseSettings(old);
    expect(parsed.palette).toBe('vivid');
    expect(parsed.soundEnabled).toBe(false);
    expect(parsed.touchLift).toBe('high');
    expect(parsed.randomSkinOnNewGame).toBe(false);
  });

  it('unknown or removed skin ids fall back to classic while other settings are preserved', () => {
    const raw = JSON.stringify({ schemaVersion: 1, settings: { palette: 'lava-lamp', vibrationEnabled: false, randomSkinOnNewGame: true } });
    const parsed = parseSettings(raw);
    expect(parsed.palette).toBe('classic');
    expect(parsed.vibrationEnabled).toBe(false);
    expect(parsed.randomSkinOnNewGame).toBe(true);
    expect(parseSettings('{"schemaVersion":1,"settings":{"palette":42}}').palette).toBe('classic');
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('choosing a skin mid-run and reloading keeps both the skin and the exact run', () => {
    const storage = new MemoryStorage();
    let state = createNewGame({ seed: 4242, bestScore: 77 });
    state = applyPlacementMove(state, 0, 2, 2).state;
    persistGameState(state, storage);
    persistSettings({ ...DEFAULT_SETTINGS, palette: 'cookie' }, storage);

    const session = loadHydratedSession(storage, () => 1);
    expect(session.settings.palette).toBe('cookie');
    expect(session.state).toEqual(state);

    // Switching again does not touch the run record.
    const runBefore = storage.getItem(STORAGE_KEYS.RUN);
    persistSettings({ ...session.settings, palette: 'neon', randomSkinOnNewGame: true }, storage);
    expect(storage.getItem(STORAGE_KEYS.RUN)).toBe(runBefore);
    const again = loadHydratedSession(storage, () => 1);
    expect(again.settings.palette).toBe('neon');
    expect(again.settings.randomSkinOnNewGame).toBe(true);
    expect(again.state).toEqual(state);
  });

  it('random skin mode never influences the deterministic game state', () => {
    const rng = createRngFromSeed(2026);
    const a = createNewGame({ rng, bestScore: 0 });
    pickRandomSkin('classic');
    pickRandomSkin('candy');
    const b = createNewGame({ rng, bestScore: 0 });
    expect(b).toEqual(a);
    const movedA = applyPlacementMove(a, 0, 0, 0).state;
    const movedB = applyPlacementMove(b, 0, 0, 0).state;
    expect(movedB).toEqual(movedA);
  });
});
