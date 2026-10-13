import type { PageViewport } from 'pdfjs-dist/types/src/display/page_viewport';
import { getLimits } from './limits';
import { PdfBook } from './loadDocument';

export const LOW_RES_LONG_EDGE = 384;

export interface FitResult {
  canvasW: number;
  canvasH: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Computes canvas dimensions and centering letterbox offsets for a page.
 * The canvas always matches the book's normalized aspect ratio (medianAspect)
 * with the long edge = longEdgePx (integer pixels).
 *
 * Exported for reuse by the text overlay layer.
 */
export function computeFit(
  pageViewportAtScale1: { width: number; height: number },
  aspect: number,
  longEdgePx: number
): FitResult {
  const safeLongEdge = Math.max(1, Math.round(longEdgePx));
  const safeAspect = aspect > 0 ? aspect : 1;

  let canvasW: number;
  let canvasH: number;

  if (safeAspect <= 1) {
    // Portrait or square: height is the long edge
    canvasH = safeLongEdge;
    canvasW = Math.max(1, Math.round(safeLongEdge * safeAspect));
  } else {
    // Landscape: width is the long edge
    canvasW = safeLongEdge;
    canvasH = Math.max(1, Math.round(safeLongEdge / safeAspect));
  }

  const pageW = pageViewportAtScale1.width;
  const pageH = pageViewportAtScale1.height;

  const scaleX = canvasW / pageW;
  const scaleY = canvasH / pageH;
  const scale = Math.min(scaleX, scaleY);

  const renderedW = pageW * scale;
  const renderedH = pageH * scale;

  const offsetX = Math.max(0, (canvasW - renderedW) / 2);
  const offsetY = Math.max(0, (canvasH - renderedH) / 2);

  return {
    canvasW,
    canvasH,
    scale,
    offsetX,
    offsetY,
  };
}

/**
 * Calculates the target high-resolution long edge in pixels.
 * Target size = min(profileCap, ceil(displayLongEdgeCssPx * min(devicePixelRatio, 2))).
 */
export function computeTargetLongEdge(
  displayLongEdgeCssPx: number,
  devicePixelRatio?: number,
  profileCap?: number
): number {
  const dpr = Math.min(
    devicePixelRatio ?? (typeof window !== 'undefined' ? window.devicePixelRatio : 1) ?? 1,
    2
  );
  const cap = profileCap ?? getLimits().textureLongEdgeCap;
  const target = Math.ceil(displayLongEdgeCssPx * dpr);
  return Math.min(cap, Math.max(LOW_RES_LONG_EDGE, target));
}

export interface RenderPageOptions {
  longEdgePx: number;
  signal?: AbortSignal;
}

/**
 * Creates a fallback white canvas with a small "Page could not be rendered" label
 * for broken or unreadable PDF pages.
 */
export function createErrorFallbackCanvas(
  aspect: number,
  longEdgePx: number
): HTMLCanvasElement {
  const safeAspect = aspect > 0 ? aspect : 0.75;
  const fit = computeFit(
    { width: 100, height: 100 / safeAspect },
    safeAspect,
    longEdgePx
  );

  if (typeof document === 'undefined') {
    return {
      width: fit.canvasW,
      height: fit.canvasH,
      getContext: () => null,
    } as unknown as HTMLCanvasElement;
  }

  const canvas = document.createElement('canvas');
  canvas.width = fit.canvasW;
  canvas.height = fit.canvasH;

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, fit.canvasW, fit.canvasH);

    ctx.fillStyle = '#6b7280';
    const fontSize = Math.max(12, Math.round(fit.canvasH * 0.025));
    ctx.font = `${fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Page could not be rendered', fit.canvasW / 2, fit.canvasH / 2);
  }

  return canvas;
}

/**
 * Renders a PDF page onto an HTMLCanvasElement letterboxed with pure white background.
 * Supports cancellation via renderTask.cancel() when signal aborts (swallows RenderingCancelledException).
 * Calls page.cleanup() afterwards.
 * On corrupt/broken pages, returns a white page with a small "Page could not be rendered" label.
 */
export async function renderPage(
  book: PdfBook,
  pageNumber: number,
  options: RenderPageOptions
): Promise<HTMLCanvasElement> {
  if (typeof document === 'undefined') {
    return createErrorFallbackCanvas(book.medianAspect, options.longEdgePx);
  }

  if (options.signal?.aborted) {
    return createErrorFallbackCanvas(book.medianAspect, options.longEdgePx);
  }

  try {
    const page = await book.doc.getPage(pageNumber);

    try {
      const viewport1 = page.getViewport({ scale: 1 });
      const fit = computeFit(viewport1, book.medianAspect, options.longEdgePx);

      const canvas = document.createElement('canvas');
      canvas.width = fit.canvasW;
      canvas.height = fit.canvasH;

      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        throw new Error('Failed to acquire 2D canvas context.');
      }

      // Fill white background for letterboxing
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, fit.canvasW, fit.canvasH);

      if (options.signal?.aborted) {
        return canvas;
      }

      const viewport = page.getViewport({
        scale: fit.scale,
        offsetX: fit.offsetX,
        offsetY: fit.offsetY,
      }) as PageViewport;

      const renderTask = page.render({
        canvas,
        canvasContext: ctx,
        viewport,
        background: 'rgb(255,255,255)',
      });

      const onAbort = () => {
        try {
          renderTask.cancel();
        } catch {
          // ignore cancellation error
        }
      };

      if (options.signal) {
        options.signal.addEventListener('abort', onAbort, { once: true });
      }

      try {
        await renderTask.promise;
      } catch (err: unknown) {
        const isCancelled =
          options.signal?.aborted ||
          (err &&
            typeof err === 'object' &&
            'name' in err &&
            (err.name === 'RenderingCancelledException' || err.name === 'AbortException'));

        if (!isCancelled) {
          throw err;
        }
      } finally {
        if (options.signal) {
          options.signal.removeEventListener('abort', onAbort);
        }
      }

      return canvas;
    } finally {
      try {
        page.cleanup();
      } catch {
        // ignore cleanup errors
      }
    }
  } catch (err: unknown) {
    const isCancelled =
      options.signal?.aborted ||
      (err &&
        typeof err === 'object' &&
        'name' in err &&
        (err.name === 'RenderingCancelledException' || err.name === 'AbortException'));

    if (isCancelled) {
      return createErrorFallbackCanvas(book.medianAspect, options.longEdgePx);
    }

    console.warn(`[pageRenderer] Page ${pageNumber} could not be rendered:`, err);
    return createErrorFallbackCanvas(book.medianAspect, options.longEdgePx);
  }
}
