import { useCallback, useEffect, useRef, useState } from 'react';
import { optimizePhoto, readBackgroundPhoto, removeBackgroundPhoto, saveBackgroundPhoto } from './photo-background';
import type { UserSettings } from './storage';

/** Independent of game state and the canvas rAF loop. Holds at most one active object URL. */
export function usePhotoBackground(
  mode: UserSettings['backgroundMode'],
  updateSettings: (patch: Partial<UserSettings>) => void
) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  const operationRef = useRef(0);
  const activeRef = useRef(false);

  const replaceUrl = useCallback((next: string | null) => {
    const previous = urlRef.current;
    urlRef.current = next;
    setUrl(next);
    if (previous) URL.revokeObjectURL(previous);
  }, []);

  useEffect(() => {
    activeRef.current = true;
    const operation = operationRef.current;
    void readBackgroundPhoto().then((blob) => {
      if (!activeRef.current || operationRef.current !== operation) return;
      if (blob) replaceUrl(URL.createObjectURL(blob));
      else if (mode === 'custom') {
        setError('Saved photo was not found. Using the skin background.');
        updateSettings({ backgroundMode: 'skin' });
      }
    }).catch((reason: unknown) => {
      if (!activeRef.current || operationRef.current !== operation) return;
      if (mode === 'custom') {
        setError(reason instanceof Error ? reason.message : 'Photo storage is unavailable.');
        updateSettings({ backgroundMode: 'skin' });
      }
    });
    return () => {
      activeRef.current = false;
      operationRef.current++;
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
    };
    // Initial hydration only. Later skin/mode changes must not re-read the Blob.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const importImage = useCallback(async (file: File): Promise<boolean> => {
    if (busyRef.current) return false;
    busyRef.current = true;
    operationRef.current++;
    setBusy(true);
    setError(null);
    let candidateUrl: string | null = null;
    try {
      const blob = await optimizePhoto(file);
      candidateUrl = URL.createObjectURL(blob);
      await saveBackgroundPhoto(blob);
      if (activeRef.current) {
        replaceUrl(candidateUrl);
        candidateUrl = null;
        updateSettings({ backgroundMode: 'custom' });
      }
      return true;
    } catch (reason) {
      if (activeRef.current) setError(reason instanceof Error ? reason.message : 'Could not import the photo.');
      return false;
    } finally {
      if (candidateUrl) URL.revokeObjectURL(candidateUrl);
      busyRef.current = false;
      if (activeRef.current) setBusy(false);
    }
  }, [replaceUrl, updateSettings]);

  const removeImage = useCallback(async (): Promise<boolean> => {
    if (busyRef.current) return false;
    busyRef.current = true;
    operationRef.current++;
    setBusy(true);
    setError(null);
    try {
      await removeBackgroundPhoto();
      if (activeRef.current) {
        replaceUrl(null);
        updateSettings({ backgroundMode: 'skin' });
      }
      return true;
    } catch (reason) {
      if (activeRef.current) setError(reason instanceof Error ? reason.message : 'Could not remove the photo.');
      return false;
    } finally {
      busyRef.current = false;
      if (activeRef.current) setBusy(false);
    }
  }, [replaceUrl, updateSettings]);

  return { url, busy, error, importImage, removeImage, clearError: () => setError(null) };
}