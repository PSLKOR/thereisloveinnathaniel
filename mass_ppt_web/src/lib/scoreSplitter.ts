export interface StaveBand {
  top: number;
  bottom: number;
  lineSpacing: number;
  lines: number[];
}

export interface SystemBand {
  top: number;
  bottom: number;
  lineSpacing: number;
  staveCount: number;
}

export interface ScoreSliceBox {
  x: number;
  y: number;
  w: number;
  h: number;
  systemStart: number; // 1-based inclusive
  systemEnd: number; // 1-based inclusive
}

export interface ScoreSplitAnalysis {
  width: number;
  height: number;
  systems: SystemBand[];
  slices: ScoreSliceBox[];
  wasSplit: boolean;
}

export interface SplitScoreResult {
  chunks: string[];
  systemCount: number;
  wasSplit: boolean;
  sliceMeta: Array<{ systemStart: number; systemEnd: number }>;
}

/**
 * Pure pixel-buffer analyzer for Korean hymnbook score pages.
 * Detects 5-line musical staves, preserves coupled 2-staff systems (e.g. SATB),
 * and finds clean whitespace boundaries below lyrics to split into N-line slides.
 */
export function analyzeScoreLayout(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  linesPerSlide: number,
): ScoreSplitAnalysis {
  if (width < 80 || height < 80) {
    return {
      width,
      height,
      systems: [],
      slices: [{ x: 0, y: 0, w: width, h: height, systemStart: 1, systemEnd: 1 }],
      wasSplit: false,
    };
  }

  // 1. Precompute grayscale luminance once
  const lum = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
    lum[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
  }

  // 2. Find active horizontal content span (ignoring 1% outer scanner edge shadows)
  const edgeX = Math.max(2, Math.floor(width * 0.01));
  const scanY0 = Math.floor(height * 0.04);
  const scanY1 = Math.ceil(height * 0.96);
  const scanH = Math.max(1, scanY1 - scanY0);

  let contentLeft = edgeX;
  let contentRight = width - 1 - edgeX;
  const colMinInk = Math.max(3, Math.floor(scanH * 0.004));

  for (let x = edgeX; x < width - edgeX; x++) {
    let dark = 0;
    for (let y = scanY0; y < scanY1; y += 2) {
      if (lum[y * width + x] < 205) dark++;
    }
    if (dark * 2 >= colMinInk) {
      contentLeft = x;
      break;
    }
  }
  for (let x = width - 1 - edgeX; x > contentLeft; x--) {
    let dark = 0;
    for (let y = scanY0; y < scanY1; y += 2) {
      if (lum[y * width + x] < 205) dark++;
    }
    if (dark * 2 >= colMinInk) {
      contentRight = x;
      break;
    }
  }

  const contentW = Math.max(1, contentRight - contentLeft + 1);
  const padX = Math.max(14, Math.round(width * 0.015));
  const cropLeft = Math.max(0, contentLeft - padX);
  const cropRight = Math.min(width, contentRight + 1 + padX);
  const cropW = Math.max(1, cropRight - cropLeft);

  // 3. Build per-row ink density & horizontal staff-line run score
  const inkDensity = new Float32Array(height);
  const staffLineScore = new Float32Array(height);
  const maxGap = Math.max(2, Math.round(contentW * 0.0025));
  const minRunLen = Math.max(36, Math.round(contentW * 0.14));

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    let darkTotal = 0;
    let longRunTotal = 0;
    let runLen = 0;
    let gap = 0;

    for (let x = contentLeft; x <= contentRight; x++) {
      const v = lum[rowOff + x];
      if (v < 205) {
        darkTotal++;
      }
      if (v < 195) {
        runLen += gap + 1;
        gap = 0;
      } else if (runLen > 0) {
        gap++;
        if (gap > maxGap) {
          if (runLen >= minRunLen) longRunTotal += runLen;
          runLen = 0;
          gap = 0;
        }
      }
    }
    if (runLen >= minRunLen) longRunTotal += runLen;

    inkDensity[y] = darkTotal / contentW;
    staffLineScore[y] = longRunTotal / contentW;
  }

  // Helper to trim top/bottom white margins for a vertical slice [y0, y1)
  const makeTrimmedSlice = (
    y0: number,
    y1: number,
    systemStart: number,
    systemEnd: number,
  ): ScoreSliceBox => {
    const padY = Math.max(14, Math.round(height * 0.012));
    let t = Math.max(0, y0);
    let b = Math.min(height - 1, y1 - 1);
    while (t < b && inkDensity[t] <= 0.002) t++;
    while (b > t && inkDensity[b] <= 0.002) b--;
    const finalTop = Math.max(y0, t - padY);
    const finalBot = Math.min(y1, b + 1 + padY);
    return {
      x: cropLeft,
      y: finalTop,
      w: cropW,
      h: Math.max(1, finalBot - finalTop),
      systemStart,
      systemEnd,
    };
  };

  // If splitting is disabled, return single cleanly trimmed page
  if (linesPerSlide <= 0) {
    return {
      width,
      height,
      systems: [],
      slices: [makeTrimmedSlice(0, height, 1, 1)],
      wasSplit: false,
    };
  }

  // 4. Detect 5-line musical staves (retry slightly looser threshold if skewed/faint)
  let staves = detectStavesFromProfile(staffLineScore, height, 0.22);
  if (staves.length < 2) {
    staves = detectStavesFromProfile(staffLineScore, height, 0.14);
  }

  // 5. Merge coupled multi-staff systems (e.g. SATB / piano grand staff joined by left barline)
  const systems = groupIntoSystems(staves, lum, width, contentLeft, contentW);

  if (systems.length <= linesPerSlide) {
    return {
      width,
      height,
      systems,
      slices: [
        makeTrimmedSlice(0, height, 1, Math.max(1, systems.length)),
      ],
      wasSplit: false,
    };
  }

  // 6. Pick safest whitespace cut-points at every `linesPerSlide` boundary
  const cutYs: number[] = [0];
  const chunkRanges: Array<{ startIdx: number; endIdx: number }> = [];

  for (let startIdx = 0; startIdx < systems.length; startIdx += linesPerSlide) {
    const endIdx = Math.min(systems.length - 1, startIdx + linesPerSlide - 1);
    chunkRanges.push({ startIdx, endIdx });
    if (endIdx < systems.length - 1) {
      const upper = systems[endIdx];
      const lower = systems[endIdx + 1];
      const cutY = findBestCutY(inkDensity, upper, lower);
      cutYs.push(cutY);
    }
  }
  cutYs.push(height);

  const slices: ScoreSliceBox[] = chunkRanges.map((range, i) =>
    makeTrimmedSlice(
      cutYs[i],
      cutYs[i + 1],
      range.startIdx + 1,
      range.endIdx + 1,
    ),
  );

  return {
    width,
    height,
    systems,
    slices,
    wasSplit: slices.length > 1,
  };
}

function detectStavesFromProfile(
  staffLineScore: Float32Array,
  height: number,
  threshold: number,
): StaveBand[] {
  const maxLineThickness = Math.max(7, Math.round(height * 0.0055));

  // Extract thin horizontal line centers
  const peaks: number[] = [];
  let y = 0;
  while (y < height) {
    if (staffLineScore[y] >= threshold) {
      const start = y;
      let weightedSum = 0;
      let weightTotal = 0;
      while (y < height && staffLineScore[y] >= threshold * 0.65) {
        const w = staffLineScore[y];
        weightedSum += y * w;
        weightTotal += w;
        y++;
      }
      const thickness = y - start;
      if (thickness <= maxLineThickness && weightTotal > 0) {
        const center = weightedSum / weightTotal;
        if (peaks.length === 0 || center - peaks[peaks.length - 1] >= 3) {
          peaks.push(center);
        }
      }
    } else {
      y++;
    }
  }

  if (peaks.length < 4) return [];

  const minD = Math.max(4, height * 0.0035);
  const maxD = Math.max(24, height * 0.024);

  // First pass: find high-confidence 5-line staves
  const staves: StaveBand[] = [];
  const used = new Uint8Array(peaks.length);

  let i = 0;
  while (i <= peaks.length - 5) {
    if (used[i]) {
      i++;
      continue;
    }

    let bestMatch: { indices: number[]; spacing: number; score: number } | null = null;

    // Try second line among next 1..2 peaks (in case a tiny ledger line sits near peak i)
    for (let second = i + 1; second < Math.min(peaks.length, i + 3); second++) {
      const d0 = peaks[second] - peaks[i];
      if (d0 < minD || d0 > maxD) continue;

      const indices = [i, second];
      let prevIdx = second;
      let runningD = d0;
      let totalErr = 0;

      for (let step = 2; step < 5; step++) {
        const target = peaks[prevIdx] + runningD;
        let bestNext = -1;
        let bestDiff = runningD * 0.34;
        for (let cand = prevIdx + 1; cand < Math.min(peaks.length, prevIdx + 4); cand++) {
          const diff = Math.abs(peaks[cand] - target);
          if (diff <= bestDiff) {
            bestDiff = diff;
            bestNext = cand;
          }
        }
        if (bestNext < 0) break;
        const actualGap = peaks[bestNext] - peaks[prevIdx];
        totalErr += Math.abs(actualGap - runningD) / runningD;
        runningD = (peaks[bestNext] - peaks[i]) / step;
        indices.push(bestNext);
        prevIdx = bestNext;
      }

      if (indices.length === 5) {
        const score = totalErr;
        if (!bestMatch || score < bestMatch.score) {
          bestMatch = {
            indices,
            spacing: (peaks[indices[4]] - peaks[indices[0]]) / 4,
            score,
          };
        }
      }
    }

    if (bestMatch) {
      const lines = bestMatch.indices.map((idx) => peaks[idx]);
      for (const idx of bestMatch.indices) used[idx] = 1;
      staves.push({
        top: Math.round(lines[0]),
        bottom: Math.round(lines[4]),
        lineSpacing: bestMatch.spacing,
        lines,
      });
      i = bestMatch.indices[4] + 1;
    } else {
      i++;
    }
  }

  // Second pass: recover any 4-line staff (e.g. 1 faint top/bottom line) matching page median spacing
  if (staves.length >= 2) {
    const sortedD = staves.map((s) => s.lineSpacing).sort((a, b) => a - b);
    const medianD = sortedD[Math.floor(sortedD.length / 2)];

    let k = 0;
    while (k <= peaks.length - 4) {
      if (used[k]) {
        k++;
        continue;
      }
      const indices = [k];
      let prevIdx = k;
      for (let step = 1; step < 4; step++) {
        const target = peaks[prevIdx] + medianD;
        let bestNext = -1;
        let bestDiff = medianD * 0.28;
        for (let cand = prevIdx + 1; cand < Math.min(peaks.length, prevIdx + 3); cand++) {
          if (used[cand]) continue;
          const diff = Math.abs(peaks[cand] - target);
          if (diff <= bestDiff) {
            bestDiff = diff;
            bestNext = cand;
          }
        }
        if (bestNext < 0) break;
        indices.push(bestNext);
        prevIdx = bestNext;
      }

      if (indices.length === 4) {
        const lines = indices.map((idx) => peaks[idx]);
        const candTop = Math.round(lines[0]);
        const candBot = Math.round(lines[3] + medianD);
        const overlapsExisting = staves.some(
          (s) => !(candBot < s.top - medianD || candTop > s.bottom + medianD),
        );
        if (!overlapsExisting) {
          for (const idx of indices) used[idx] = 1;
          staves.push({
            top: candTop,
            bottom: Math.min(height - 1, candBot),
            lineSpacing: medianD,
            lines,
          });
          k = indices[3] + 1;
          continue;
        }
      }
      k++;
    }

    staves.sort((a, b) => a.top - b.top);
  }

  return staves;
}

/**
 * Merges consecutive staves that are connected by a continuous vertical left barline/brace
 * (e.g. 2-staff SATB or piano accompaniment systems) so splits never sever a coupled system.
 */
function groupIntoSystems(
  staves: StaveBand[],
  lum: Uint8Array,
  width: number,
  contentLeft: number,
  contentW: number,
): SystemBand[] {
  if (staves.length === 0) return [];

  const sortedD = staves.map((s) => s.lineSpacing).sort((a, b) => a - b);
  const medianD = sortedD[Math.floor(sortedD.length / 2)] || 12;

  const isCoupled = (upper: StaveBand, lower: StaveBand): boolean => {
    const gap = lower.top - upper.bottom;
    if (gap <= 2 || gap > medianD * 18) return false;

    const searchX0 = Math.max(0, contentLeft - 4);
    const searchX1 = Math.min(width - 2, contentLeft + Math.round(contentW * 0.14));
    const y0 = upper.bottom;
    const y1 = lower.top;
    const span = y1 - y0;
    if (span < 4) return true;

    // Look for a continuous 3px-wide vertical barline spanning >= 85% of the gap
    for (let x = searchX0; x <= searchX1; x++) {
      let darkRows = 0;
      for (let y = y0; y < y1; y++) {
        const off = y * width + x;
        if (lum[off] < 190 || lum[off + 1] < 190 || (x > 0 && lum[off - 1] < 190)) {
          darkRows++;
        }
      }
      if (darkRows / span >= 0.85) {
        return true;
      }
    }
    return false;
  };

  const systems: SystemBand[] = [];
  let idx = 0;
  while (idx < staves.length) {
    let top = staves[idx].top;
    let bottom = staves[idx].bottom;
    let spacing = staves[idx].lineSpacing;
    let count = 1;

    while (idx + 1 < staves.length && isCoupled(staves[idx], staves[idx + 1])) {
      idx++;
      bottom = staves[idx].bottom;
      spacing = (spacing + staves[idx].lineSpacing) / 2;
      count++;
    }

    systems.push({ top, bottom, lineSpacing: spacing, staveCount: count });
    idx++;
  }

  return systems;
}

/**
 * Finds the cleanest whitespace horizontal cut line between the lyrics of `upper`
 * and the chords/notes of `lower`.
 */
function findBestCutY(
  inkDensity: Float32Array,
  upper: SystemBand,
  lower: SystemBand,
): number {
  const gap = lower.top - upper.bottom;
  if (gap <= 4) {
    return Math.round((upper.bottom + lower.top) / 2);
  }

  const margin = Math.min(Math.round(upper.lineSpacing * 0.45), Math.floor(gap * 0.12));
  const searchTop = upper.bottom + margin;
  const searchBot = lower.top - margin;
  const searchSpan = Math.max(1, searchBot - searchTop);

  // Collect pure-white horizontal valleys
  interface Valley {
    top: number;
    bot: number;
    score: number;
  }
  const valleys: Valley[] = [];
  let y = searchTop;
  while (y <= searchBot) {
    if (inkDensity[y] <= 0.004) {
      const vTop = y;
      while (y <= searchBot && inkDensity[y] <= 0.004) y++;
      const vBot = y - 1;
      const vHeight = vBot - vTop + 1;
      const vCenter = (vTop + vBot) / 2;
      const relPos = (vCenter - searchTop) / searchSpan;

      // Prefer the gap BELOW upper's lyrics (typically in lower 65% of inter-staff span)
      // while avoiding the narrow gap directly between upper's staff and its lyrics.
      const posWeight = relPos < 0.25 ? 0.55 : relPos > 0.92 ? 0.78 : 1.15;
      valleys.push({
        top: vTop,
        bot: vBot,
        score: vHeight * posWeight,
      });
    } else {
      y++;
    }
  }

  if (valleys.length > 0) {
    valleys.sort((a, b) => b.score - a.score);
    const best = valleys[0];
    return Math.round((best.top + best.bot) / 2);
  }

  // Fallback: minimum 5-row moving average ink density in middle 65% of gap
  const fallbackStart = searchTop + Math.floor(searchSpan * 0.22);
  const fallbackEnd = searchBot - Math.floor(searchSpan * 0.13);
  let bestY = Math.round((searchTop + searchBot) / 2);
  let bestInk = Infinity;

  for (let cy = fallbackStart; cy <= fallbackEnd; cy++) {
    let sum = 0;
    for (let dy = -2; dy <= 2; dy++) {
      sum += inkDensity[Math.max(0, Math.min(inkDensity.length - 1, cy + dy))];
    }
    if (sum < bestInk) {
      bestInk = sum;
      bestY = cy;
    }
  }

  return bestY;
}

// ==================== Browser Canvas Wrapper & Cache ====================

const splitCache = new Map<string, SplitScoreResult>();

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('악보 이미지를 불러오지 못했습니다.'));
    img.src = src;
  });
}

/**
 * Splits a hymn score image into readable multi-slide chunks (default 3 staves/lines per slide).
 * Caches results by caller-supplied cacheKey + linesPerSlide.
 */
export async function splitScoreImage(
  imageUrl: string,
  linesPerSlide: number,
  cacheKey?: string,
): Promise<SplitScoreResult> {
  if (linesPerSlide <= 0) {
    return {
      chunks: [imageUrl],
      systemCount: 0,
      wasSplit: false,
      sliceMeta: [{ systemStart: 1, systemEnd: 1 }],
    };
  }

  const fullKey = cacheKey ? `${cacheKey}::lines=${linesPerSlide}` : null;
  if (fullKey && splitCache.has(fullKey)) {
    return splitCache.get(fullKey)!;
  }

  const img = await loadImageElement(imageUrl);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w < 80 || h < 80) {
    return {
      chunks: [imageUrl],
      systemCount: 0,
      wasSplit: false,
      sliceMeta: [{ systemStart: 1, systemEnd: 1 }],
    };
  }

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      chunks: [imageUrl],
      systemCount: 0,
      wasSplit: false,
      sliceMeta: [{ systemStart: 1, systemEnd: 1 }],
    };
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0);

  const imgData = ctx.getImageData(0, 0, w, h);
  const analysis = analyzeScoreLayout(imgData.data, w, h, linesPerSlide);

  if (!analysis.wasSplit) {
    const singleResult: SplitScoreResult = {
      chunks: [imageUrl],
      systemCount: analysis.systems.length,
      wasSplit: false,
      sliceMeta: [
        {
          systemStart: 1,
          systemEnd: Math.max(1, analysis.systems.length),
        },
      ],
    };
    if (fullKey) splitCache.set(fullKey, singleResult);
    return singleResult;
  }

  const chunks: string[] = [];
  const sliceMeta: Array<{ systemStart: number; systemEnd: number }> = [];

  for (const slice of analysis.slices) {
    const out = document.createElement('canvas');
    out.width = slice.w;
    out.height = slice.h;
    const outCtx = out.getContext('2d');
    if (!outCtx) continue;
    outCtx.fillStyle = '#FFFFFF';
    outCtx.fillRect(0, 0, slice.w, slice.h);
    outCtx.drawImage(
      srcCanvas,
      slice.x,
      slice.y,
      slice.w,
      slice.h,
      0,
      0,
      slice.w,
      slice.h,
    );
    chunks.push(out.toDataURL('image/jpeg', 0.92));
    sliceMeta.push({
      systemStart: slice.systemStart,
      systemEnd: slice.systemEnd,
    });
  }

  const result: SplitScoreResult = {
    chunks: chunks.length > 0 ? chunks : [imageUrl],
    systemCount: analysis.systems.length,
    wasSplit: chunks.length > 1,
    sliceMeta: sliceMeta.length > 0 ? sliceMeta : [{ systemStart: 1, systemEnd: 1 }],
  };

  if (fullKey) splitCache.set(fullKey, result);
  return result;
}

export function clearScoreSplitCache(): void {
  splitCache.clear();
}
