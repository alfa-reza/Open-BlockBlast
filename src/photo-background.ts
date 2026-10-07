/**
 * Local-only image import and IndexedDB Blob storage. The game save remains in
 * localStorage; this module does not import or alter gameplay state.
 */

export const PHOTO_LIMITS = {
  sourceBytes: 20 * 1024 * 1024,
  sourcePixels: 40_000_000,
  longestEdge: 1920,
  targetBytes: Math.round(1.5 * 1024 * 1024),
  storedBytes: 3 * 1024 * 1024,
} as const;

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp']);
const DB_NAME = 'open-block-blast-photos';
const STORE_NAME = 'backgrounds';
const PHOTO_KEY = 'selected-photo';

export function checkPhotoFile(file: Pick<File, 'type' | 'size'>): string | null {
  if (!ALLOWED.has(file.type)) return 'Choose a JPEG, PNG, or WebP image.';
  if (file.size <= 0) return 'The selected image is empty.';
  if (file.size > PHOTO_LIMITS.sourceBytes) return 'Choose an image under 20 MiB.';
  return null;
}

export function scaledDimensions(width: number, height: number, maxEdge: number = PHOTO_LIMITS.longestEdge): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || width * height > PHOTO_LIMITS.sourcePixels) {
    throw new Error('Image dimensions are invalid or exceed 40 megapixels.');
  }
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

interface DecodedSource {
  readonly source: CanvasImageSource;
  readonly width: number;
  readonly height: number;
  readonly release: () => void;
}

async function decodePhoto(file: File): Promise<DecodedSource> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      // Some WebViews lack ImageBitmap support for one of the accepted formats.
    }
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    if (typeof image.decode === 'function') await image.decode();
    else await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Could not decode the selected image.'));
    });
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, release: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('Could not decode the selected image.');
  }
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not optimize this image.')), type, quality);
  });
}

/**
 * Decode once, check dimensions, then asynchronously encode a bounded set of
 * progressively smaller candidates. Never upscales and never stores Base64.
 */
export async function optimizePhoto(file: File): Promise<Blob> {
  const error = checkPhotoFile(file);
  if (error) throw new Error(error);
  const decoded = await decodePhoto(file);
  try {
    const original = scaledDimensions(decoded.width, decoded.height);
    let best: Blob | null = null;
    for (const maxEdge of [PHOTO_LIMITS.longestEdge, 1536, 1152]) {
      const { width, height } = scaledDimensions(original.width, original.height, maxEdge);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('Image processing is unavailable on this device.');
      ctx.fillStyle = '#13213E';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(decoded.source, 0, 0, width, height);

      for (const [type, quality] of [
        ['image/webp', 0.85], ['image/webp', 0.69], ['image/jpeg', 0.76], ['image/jpeg', 0.58],
      ] as const) {
        const blob = await encode(canvas, type, quality);
        if (!ALLOWED.has(blob.type)) continue;
        if (blob.size <= PHOTO_LIMITS.targetBytes) {
          canvas.width = canvas.height = 0;
          return blob;
        }
        if (blob.size <= PHOTO_LIMITS.storedBytes && (!best || blob.size < best.size)) best = blob;
      }
      canvas.width = canvas.height = 0;
      if (best) return best;
    }
    throw new Error('The optimized image still exceeds 3 MiB. Choose a smaller photo.');
  } finally {
    decoded.release();
  }
}

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Photo storage is unavailable in this browser.'));
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try { request = indexedDB.open(DB_NAME, 1); }
    catch { reject(new Error('Photo storage is unavailable in this browser.')); return; }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onerror = () => reject(request.error ?? new Error('Could not open photo storage.'));
    request.onblocked = () => reject(new Error('Photo storage is blocked by another tab.'));
    request.onsuccess = () => resolve(request.result);
  });
}

async function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore, setResult: (result: T) => void) => void): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      let result: T;
      let tx: IDBTransaction;
      try {
        tx = db.transaction(STORE_NAME, mode);
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(tx.error ?? new Error('Photo storage transaction was cancelled.'));
        tx.onerror = () => reject(tx.error ?? new Error('Photo storage failed.'));
        action(tx.objectStore(STORE_NAME), (value) => { result = value; });
      } catch (error) { reject(error); }
    });
  } finally { db.close(); }
}

export async function readBackgroundPhoto(): Promise<Blob | null> {
  const record = await transact<unknown>('readonly', (store, setResult) => {
    const request = store.get(PHOTO_KEY);
    request.onsuccess = () => setResult(request.result ?? null);
  });
  if (record === null) return null;
  if (!(record instanceof Blob) || !ALLOWED.has(record.type) || record.size <= 0 || record.size > PHOTO_LIMITS.storedBytes) {
    throw new Error('Saved photo is invalid. The skin background is shown instead.');
  }
  return record;
}

/** A single atomic put: a failed replacement leaves the previous Blob intact. */
export async function saveBackgroundPhoto(blob: Blob): Promise<void> {
  if (!ALLOWED.has(blob.type) || blob.size <= 0 || blob.size > PHOTO_LIMITS.storedBytes) throw new Error('Optimized photo is invalid or exceeds 3 MiB.');
  try {
    await transact<void>('readwrite', (store) => { store.put(blob, PHOTO_KEY); });
  } catch {
    throw new Error('Could not save the photo locally. The previous background is unchanged.');
  }
}

export async function removeBackgroundPhoto(): Promise<void> {
  try {
    await transact<void>('readwrite', (store) => { store.delete(PHOTO_KEY); });
  } catch {
    throw new Error('Could not remove the photo. Please try again.');
  }
}