import { describe, expect, it } from 'vitest';
import {
  computeFit,
  computeTargetLongEdge,
  createErrorFallbackCanvas,
  LOW_RES_LONG_EDGE,
  renderPage,
} from './pageRenderer';

describe('computeFit', () => {
  it('computes integer canvas dimensions matching aspect and longEdgePx', () => {
    // Standard portrait book aspect 0.75 (3:4), long edge 2048
    const fit = computeFit({ width: 600, height: 800 }, 0.75, 2048);

    expect(Number.isInteger(fit.canvasW)).toBe(true);
    expect(Number.isInteger(fit.canvasH)).toBe(true);
    expect(fit.canvasH).toBe(2048);
    expect(fit.canvasW).toBe(1536); // 2048 * 0.75
    expect(fit.offsetX).toBe(0);
    expect(fit.offsetY).toBe(0);
  });

  it('letterboxes wider page onto portrait canvas with top/bottom bars (offsetY > 0)', () => {
    // Book aspect is portrait (0.75). Page is square (aspect 1.0, 600x600).
    const fit = computeFit({ width: 600, height: 600 }, 0.75, 1000);

    expect(fit.canvasH).toBe(1000);
    expect(fit.canvasW).toBe(750); // 1000 * 0.75
    // Page is constrained by canvasW (750), so scale = 750 / 600 = 1.25
    expect(fit.scale).toBeCloseTo(1.25);
    // Rendered height = 600 * 1.25 = 750. Canvas height is 1000.
    // offsetY = (1000 - 750) / 2 = 125
    expect(fit.offsetX).toBe(0);
    expect(fit.offsetY).toBe(125);
  });

  it('letterboxes narrower/taller page onto canvas with left/right bars (offsetX > 0)', () => {
    // Book aspect is 0.75. Page is extra tall (300 x 600, aspect 0.5).
    const fit = computeFit({ width: 300, height: 600 }, 0.75, 1000);

    expect(fit.canvasH).toBe(1000);
    expect(fit.canvasW).toBe(750);
    // Constrained by canvasH (1000), so scale = 1000 / 600 = 1.6667
    expect(fit.scale).toBeCloseTo(1000 / 600);
    // Rendered width = 300 * (1000 / 600) = 500. Canvas width is 750.
    // offsetX = (750 - 500) / 2 = 125
    expect(fit.offsetX).toBe(125);
    expect(fit.offsetY).toBe(0);
  });

  it('handles landscape book aspect correctly (aspect > 1)', () => {
    // Landscape book aspect 1.5, long edge 1200
    const fit = computeFit({ width: 900, height: 600 }, 1.5, 1200);

    expect(fit.canvasW).toBe(1200);
    expect(fit.canvasH).toBe(800); // 1200 / 1.5
    expect(fit.offsetX).toBe(0);
    expect(fit.offsetY).toBe(0);
  });
});

describe('computeTargetLongEdge', () => {
  it('applies devicePixelRatio capped at 2 and respects profileCap', () => {
    // 800 CSS px * 2 DPR = 1600 px (under cap 2048)
    expect(computeTargetLongEdge(800, 2, 2048)).toBe(1600);

    // 800 CSS px * 3 DPR capped to 2 -> 1600 px
    expect(computeTargetLongEdge(800, 3, 2048)).toBe(1600);

    // 1200 CSS px * 2 DPR = 2400 px, capped by profileCap 2048
    expect(computeTargetLongEdge(1200, 2, 2048)).toBe(2048);

    // Very small CSS px clamps to LOW_RES_LONG_EDGE
    expect(computeTargetLongEdge(100, 1, 2048)).toBe(LOW_RES_LONG_EDGE);
  });
});

describe('createErrorFallbackCanvas', () => {
  it('creates a white canvas with appropriate dimensions', () => {
    const canvas = createErrorFallbackCanvas(0.75, 1000);
    expect(canvas).toBeDefined();
    expect(canvas.height).toBe(1000);
    expect(canvas.width).toBe(750);
  });

  it('handles broken getPage in renderPage by returning error fallback canvas', async () => {
    const mockBook = {
      medianAspect: 0.75,
      numPages: 10,
      doc: {
        getPage: () => Promise.reject(new Error('Corrupt page stream')),
      },
    } as unknown as import('./loadDocument').PdfBook;

    const canvas = await renderPage(mockBook, 3, { longEdgePx: 800 });
    expect(canvas).toBeDefined();
    expect(canvas.height).toBe(800);
    expect(canvas.width).toBe(600);
  });
});
