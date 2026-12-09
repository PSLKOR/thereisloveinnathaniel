import JSZip from 'jszip';
import type { CustomSlideItem, SavedMassDatePlan, StoredImageAsset } from '../types/mass';

const DB_NAME = 'dongkwang_mass_ppt_studio';
const DB_VERSION = 1;
const STORE_ASSETS = 'assets';
const LS_PREFS_KEY = 'dongkwang_mass_ppt_prefs_v1';
const CUSTOM_SLIDES_DB_KEY = '__custom_slides_v1__';
const SAVED_PLANS_DB_KEY = '__saved_mass_plans_v1__';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadAllStoredAssets(): Promise<Record<string, StoredImageAsset>> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ASSETS, 'readonly');
      const store = tx.objectStore(STORE_ASSETS);
      const req = store.getAll();
      req.onsuccess = () => {
        const out: Record<string, StoredImageAsset> = {};
        for (const item of (req.result as StoredImageAsset[]) ?? []) {
          if (
            !item?.key ||
            item.key === CUSTOM_SLIDES_DB_KEY ||
            item.key === SAVED_PLANS_DB_KEY
          ) {
            continue;
          }
          out[item.key] = item;
        }
        resolve(out);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return {};
  }
}

export async function loadAllSavedMassPlans(): Promise<Record<string, SavedMassDatePlan>> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ASSETS, 'readonly');
      const req = tx.objectStore(STORE_ASSETS).get(SAVED_PLANS_DB_KEY);
      req.onsuccess = () => {
        const rec = req.result as
          | { key: string; plans?: Record<string, SavedMassDatePlan> }
          | undefined;
        resolve(rec?.plans && typeof rec.plans === 'object' ? rec.plans : {});
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return {};
  }
}

export async function saveAllMassPlans(
  plans: Record<string, SavedMassDatePlan>,
): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).put({
      key: SAVED_PLANS_DB_KEY,
      plans,
      updatedAt: Date.now(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadCustomSlides(): Promise<CustomSlideItem[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ASSETS, 'readonly');
      const req = tx.objectStore(STORE_ASSETS).get(CUSTOM_SLIDES_DB_KEY);
      req.onsuccess = () => {
        const rec = req.result as { key: string; items?: CustomSlideItem[] } | undefined;
        resolve(Array.isArray(rec?.items) ? rec.items : []);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveCustomSlides(items: CustomSlideItem[]): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ASSETS, 'readwrite');
      tx.objectStore(STORE_ASSETS).put({
        key: CUSTOM_SLIDES_DB_KEY,
        items,
        updatedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore storage quota errors
  }
}

export async function saveStoredAsset(asset: StoredImageAsset): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).put(asset);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteStoredAsset(key: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function loadSavedPrefs<T>(fallback: T): T {
  try {
    const raw = localStorage.getItem(LS_PREFS_KEY);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export function savePrefs(partial: Record<string, unknown>): void {
  try {
    const prev = loadSavedPrefs<Record<string, unknown>>({});
    localStorage.setItem(LS_PREFS_KEY, JSON.stringify({ ...prev, ...partial }));
  } catch {
    // ignore quota errors
  }
}

export function readImageFileAsAsset(
  key: string,
  file: File,
): Promise<StoredImageAsset> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        resolve({
          key,
          name: file.name,
          dataUrl,
          width: img.naturalWidth,
          height: img.naturalHeight,
          updatedAt: Date.now(),
        });
      };
      img.onerror = () => reject(new Error('이미지를 불러올 수 없습니다.'));
      img.src = dataUrl;
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export interface ExtractedPptxImage {
  fileName: string;
  dataUrl: string;
  width: number;
  height: number;
}

function getImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = dataUrl;
  });
}

/**
 * Extracts embedded images from an existing .pptx file right inside the browser.
 */
export async function extractImagesFromPptx(file: File): Promise<ExtractedPptxImage[]> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const results: ExtractedPptxImage[] = [];

  const mediaEntries = Object.entries(zip.files)
    .filter(([path, entry]) => {
      if (entry.dir) return false;
      return /^ppt\/media\/.*\.(png|jpe?g|webp|gif)$/i.test(path);
    })
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));

  for (const [path, entry] of mediaEntries) {
    const ext = path.split('.').pop()?.toLowerCase() ?? 'png';
    const mime =
      ext === 'jpg' || ext === 'jpeg'
        ? 'image/jpeg'
        : ext === 'webp'
          ? 'image/webp'
          : ext === 'gif'
            ? 'image/gif'
            : 'image/png';
    const base64 = await entry.async('base64');
    const dataUrl = `data:${mime};base64,${base64}`;
    const dims = await getImageDimensions(dataUrl);
    // Filter out tiny icons like speaker icon (e.g. < 90px)
    if (dims.width >= 90 && dims.height >= 45) {
      results.push({
        fileName: path.split('/').pop() ?? path,
        dataUrl,
        width: dims.width,
        height: dims.height,
      });
    }
  }

  return results;
}
