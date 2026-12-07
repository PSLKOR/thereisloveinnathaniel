import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface RenderedPdfPage {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
}

class LocalPdfScoreExtractor {
  private doc: pdfjsLib.PDFDocumentProxy | null = null;
  private fileName: string | null = null;
  private pageCache = new Map<string, RenderedPdfPage>();

  get isLoaded(): boolean {
    return this.doc !== null;
  }

  get currentFileName(): string | null {
    return this.fileName;
  }

  get numPages(): number {
    return this.doc?.numPages ?? 0;
  }

  async loadFile(file: File): Promise<{ fileName: string; numPages: number }> {
    if (this.doc) {
      await this.doc.destroy();
      this.doc = null;
    }
    this.pageCache.clear();

    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
    });
    this.doc = await loadingTask.promise;
    this.fileName = file.name;

    return {
      fileName: file.name,
      numPages: this.doc.numPages,
    };
  }

  clearCache() {
    this.pageCache.clear();
  }

  async renderPage(
    pageNumber: number,
    options: { scale?: number; autoCrop?: boolean } = {},
  ): Promise<RenderedPdfPage | null> {
    if (!this.doc) return null;
    if (pageNumber < 1 || pageNumber > this.doc.numPages) return null;

    const scale = options.scale ?? 2.0;
    const autoCrop = options.autoCrop ?? true;
    const cacheKey = `${pageNumber}:${scale}:${autoCrop}`;
    const cached = this.pageCache.get(cacheKey);
    if (cached) return cached;

    const page = await this.doc.getPage(pageNumber);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
    }).promise;

    let finalCanvas = canvas;
    if (autoCrop) {
      finalCanvas = cropWhitespace(canvas, 24);
    }

    const rendered: RenderedPdfPage = {
      pageNumber,
      dataUrl: finalCanvas.toDataURL('image/png'),
      width: finalCanvas.width,
      height: finalCanvas.height,
    };

    this.pageCache.set(cacheKey, rendered);
    return rendered;
  }
}

/**
 * Automatically trims blank white scanner margins while keeping comfortable breathing room.
 */
function cropWhitespace(source: HTMLCanvasElement, padding = 24): HTMLCanvasElement {
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (!ctx) return source;

  const { width, height } = source;
  const imgData = ctx.getImageData(0, 0, width, height).data;

  let top = height;
  let bottom = 0;
  let left = width;
  let right = 0;
  const threshold = 244;
  const step = 2; // fast scan

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const idx = (y * width + x) * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      if (r < threshold || g < threshold || b < threshold) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }

  // If page is blank or nearly full-bleed, return original
  if (top >= bottom || left >= right) return source;

  const cropX = Math.max(0, left - padding);
  const cropY = Math.max(0, top - padding);
  const cropW = Math.min(width - cropX, right - left + padding * 2);
  const cropH = Math.min(height - cropY, bottom - top + padding * 2);

  if (cropW < 100 || cropH < 100) return source;

  const out = document.createElement('canvas');
  out.width = cropW;
  out.height = cropH;
  const outCtx = out.getContext('2d');
  if (!outCtx) return source;

  outCtx.fillStyle = '#FFFFFF';
  outCtx.fillRect(0, 0, cropW, cropH);
  outCtx.drawImage(source, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  return out;
}

export const pdfExtractor = new LocalPdfScoreExtractor();
