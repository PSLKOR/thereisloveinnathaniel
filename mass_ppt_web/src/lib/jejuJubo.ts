import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface JejuJuboEntry {
  date: string; // YYYY-MM-DD (Sunday date)
  title: string;
  documentSrl: string;
  postUrl: string;
  imagePath: string;
  width: number;
  height: number;
  syncedAt?: string;
}

export interface JejuJuboManifest {
  source: string;
  diocese: string;
  publication: string;
  updatedAt: string;
  count: number;
  latestDate: string | null;
  entries: Record<string, JejuJuboEntry>;
}

export interface ResolvedJejuJubo {
  entry: JejuJuboEntry;
  matchKind: 'exact' | 'nearby' | 'override' | 'latest';
  dayDiff: number;
}

const DEFAULT_ART_BOX_FRAC = {
  left: 0.072,
  top: 0.159,
  right: 0.928,
  bottom: 0.646,
};

export async function loadJejuJuboManifest(): Promise<JejuJuboManifest | null> {
  try {
    const res = await fetch('./data/jeju_jubo/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return null;
    return (await res.json()) as JejuJuboManifest;
  } catch {
    return null;
  }
}

function parseIsoDayMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return NaN;
  return Date.UTC(y, m - 1, d);
}

/**
 * Matches the selected Mass date to the corresponding Jeju Diocese weekly bulletin (<가톨릭제주>).
 * - Checks manual date override first
 * - Exact date match (e.g. Sunday 2026-12-06)
 * - Nearby match within +/- 3 days (e.g. Saturday vigil Mass matches the next day's Sunday bulletin)
 * - Fallback to the latest available synced bulletin
 */
export function resolveJejuJuboForDate(
  manifest: JejuJuboManifest | null,
  targetDate: string,
  overrideDate?: string | null,
): ResolvedJejuJubo | null {
  if (!manifest || !manifest.entries) return null;
  const entries = manifest.entries;
  const dates = Object.keys(entries).sort().reverse();
  if (dates.length === 0) return null;

  if (overrideDate && entries[overrideDate]) {
    return {
      entry: entries[overrideDate],
      matchKind: 'override',
      dayDiff: 0,
    };
  }

  if (entries[targetDate]) {
    return {
      entry: entries[targetDate],
      matchKind: 'exact',
      dayDiff: 0,
    };
  }

  const targetMs = parseIsoDayMs(targetDate);
  if (Number.isFinite(targetMs)) {
    let bestDate: string | null = null;
    let bestAbsDiff = Infinity;
    let bestSignedDiff = 0;

    for (const d of dates) {
      const ms = parseIsoDayMs(d);
      if (!Number.isFinite(ms)) continue;
      const diffDays = Math.round((ms - targetMs) / 86400000);
      const absDiff = Math.abs(diffDays);
      if (absDiff <= 3 && absDiff < bestAbsDiff) {
        bestAbsDiff = absDiff;
        bestSignedDiff = diffDays;
        bestDate = d;
      }
    }

    if (bestDate && entries[bestDate]) {
      return {
        entry: entries[bestDate],
        matchKind: 'nearby',
        dayDiff: bestSignedDiff,
      };
    }
  }

  const latestKey = (manifest.latestDate && entries[manifest.latestDate])
    ? manifest.latestDate
    : dates[0];
  return {
    entry: entries[latestKey],
    matchKind: 'latest',
    dayDiff: 0,
  };
}

/**
 * Crops the central cover artwork/photograph from a full <가톨릭제주> page-1 canvas.
 */
function cropJejuBulletinCanvas(source: HTMLCanvasElement): {
  dataUrl: string;
  width: number;
  height: number;
} {
  const w = source.width;
  const h = source.height;

  // Check if image looks like a vertical A4 bulletin page (height > width * 1.15).
  // If user already uploaded a horizontal photo/artwork directly, keep it as-is!
  if (h <= w * 1.15) {
    return {
      dataUrl: source.toDataURL('image/jpeg', 0.9),
      width: w,
      height: h,
    };
  }

  // Downscale to ~400px wide for fast dense-artwork detection
  const sw = 400;
  const sh = Math.max(1, Math.round((h * sw) / w));
  const probe = document.createElement('canvas');
  probe.width = sw;
  probe.height = sh;
  const pCtx = probe.getContext('2d', { willReadFrequently: true });
  if (!pCtx) {
    return { dataUrl: source.toDataURL('image/jpeg', 0.9), width: w, height: h };
  }
  pCtx.drawImage(source, 0, 0, sw, sh);
  const pData = pCtx.getImageData(0, 0, sw, sh).data;

  const isWhite = (r: number, g: number, b: number, thr = 244) =>
    r >= thr && g >= thr && b >= thr;

  const x0Scan = Math.floor(sw * 0.05);
  const x1Scan = Math.floor(sw * 0.95);
  const scanW = Math.max(1, x1Scan - x0Scan);

  const rowDense = new Float32Array(sh);
  for (let y = 0; y < sh; y++) {
    let nonWhite = 0;
    const rowOff = y * sw * 4;
    for (let x = x0Scan; x < x1Scan; x++) {
      const idx = rowOff + x * 4;
      if (!isWhite(pData[idx], pData[idx + 1], pData[idx + 2], 244)) {
        nonWhite++;
      }
    }
    rowDense[y] = nonWhite / scanW;
  }

  const yMin = Math.floor(sh * 0.11);
  const yMax = Math.floor(sh * 0.76);
  let bestTop = 0;
  let bestBot = 0;
  let curStart = -1;
  let gap = 0;

  for (let y = yMin; y < yMax; y++) {
    const d = rowDense[y];
    if (d > 0.55) {
      if (curStart < 0) curStart = y;
      gap = 0;
    } else if (curStart >= 0) {
      if (d < 0.05) {
        const end = y - gap;
        if (end - curStart > bestBot - bestTop) {
          bestTop = curStart;
          bestBot = end;
        }
        curStart = -1;
        gap = 0;
      } else {
        gap++;
        if (gap > 3) {
          const end = y - gap;
          if (end - curStart > bestBot - bestTop) {
            bestTop = curStart;
            bestBot = end;
          }
          curStart = -1;
          gap = 0;
        }
      }
    }
  }
  if (curStart >= 0) {
    const end = yMax - gap;
    if (end - curStart > bestBot - bestTop) {
      bestTop = curStart;
      bestBot = end;
    }
  }

  let left = Math.round(w * DEFAULT_ART_BOX_FRAC.left);
  let top = Math.round(h * DEFAULT_ART_BOX_FRAC.top);
  let right = Math.round(w * DEFAULT_ART_BOX_FRAC.right);
  let bottom = Math.round(h * DEFAULT_ART_BOX_FRAC.bottom);

  const spanH = bestBot - bestTop;
  if (spanH >= Math.floor(sh * 0.18)) {
    const colDense = new Float32Array(sw);
    for (let x = 0; x < sw; x++) {
      let nonWhite = 0;
      for (let y = bestTop; y < bestBot; y++) {
        const idx = (y * sw + x) * 4;
        if (!isWhite(pData[idx], pData[idx + 1], pData[idx + 2], 244)) {
          nonWhite++;
        }
      }
      colDense[x] = nonWhite / spanH;
    }

    let leftS = Math.floor(sw * DEFAULT_ART_BOX_FRAC.left);
    let rightS = Math.floor(sw * DEFAULT_ART_BOX_FRAC.right);
    for (let x = 0; x < sw; x++) {
      if (colDense[x] > 0.45) {
        leftS = x;
        break;
      }
    }
    for (let x = sw - 1; x >= 0; x--) {
      if (colDense[x] > 0.45) {
        rightS = x;
        break;
      }
    }

    if (rightS - leftS >= Math.floor(sw * 0.55)) {
      const sx = w / sw;
      const sy = h / sh;
      left = Math.max(0, Math.round(leftS * sx) + 3);
      top = Math.max(0, Math.round(bestTop * sy) + 3);
      right = Math.min(w, Math.round((rightS + 1) * sx) - 3);
      bottom = Math.min(h, Math.round((bestBot + 1) * sy) - 3);
    }
  }

  const cropW = Math.max(100, right - left);
  const cropH = Math.max(100, bottom - top);
  const maxOutW = 1600;
  const scale = cropW > maxOutW ? maxOutW / cropW : 1;
  const outW = Math.max(1, Math.round(cropW * scale));
  const outH = Math.max(1, Math.round(cropH * scale));

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const outCtx = out.getContext('2d');
  if (!outCtx) {
    return { dataUrl: source.toDataURL('image/jpeg', 0.9), width: w, height: h };
  }
  outCtx.drawImage(source, left, top, cropW, cropH, 0, 0, outW, outH);
  return {
    dataUrl: out.toDataURL('image/jpeg', 0.88),
    width: outW,
    height: outH,
  };
}

/**
 * Extracts and auto-crops the page-1 artwork from a locally uploaded Jeju Diocese
 * weekly bulletin file (either a PDF or a PNG/JPG of page 1).
 */
export async function extractJejuJuboArtworkFromFile(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    const buf = await file.arrayBuffer();
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
    try {
      const page = await doc.getPage(1);
      const viewport = page.getViewport({ scale: 2.2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      return cropJejuBulletinCanvas(canvas);
    } finally {
      await doc.destroy();
    }
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('이미지를 불러올 수 없습니다.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dataUrl, width: img.naturalWidth, height: img.naturalHeight };
  ctx.drawImage(img, 0, 0);
  return cropJejuBulletinCanvas(canvas);
}
