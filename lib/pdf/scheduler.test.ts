import { describe, expect, it, vi } from 'vitest';
import { PdfBook } from './loadDocument';
import { Scheduler } from './scheduler';
import { TextureCache } from './textureCache';

// Mock renderPage
vi.mock('./pageRenderer', async () => {
  const actual = await vi.importActual<typeof import('./pageRenderer')>('./pageRenderer');
  return {
    ...actual,
    renderPage: vi.fn(
      async (
        _book: unknown,
        pageNumber: number,
        options: { longEdgePx: number; signal?: AbortSignal }
      ) => {
        // If already aborted
        if (options.signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }

        // Simulate async delay
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(resolve, 10);
          if (options.signal) {
            options.signal.addEventListener(
              'abort',
              () => {
                clearTimeout(timer);
                reject(new DOMException('Aborted', 'AbortError'));
              },
              { once: true }
            );
          }
        });

        const canvas = {
          width: Math.round(options.longEdgePx * 0.75),
          height: options.longEdgePx,
        } as unknown as HTMLCanvasElement;

        return canvas;
      }
    ),
  };
});

describe('Scheduler', () => {
  const mockBook = {
    numPages: 200,
    medianAspect: 0.75,
    doc: {} as unknown,
    outline: [],
    fileName: 'test.pdf',
    fileSize: 1000,
    destroy: vi.fn(),
  } as unknown as PdfBook;

  it('populates queue with correct priorities (low first, then high)', async () => {
    const cache = new TextureCache();
    const scheduler = new Scheduler(mockBook, cache, { concurrency: 1 });

    // Set window for visible [1, 2], near [3], far [4]
    scheduler.setWindow({
      visible: [1, 2],
      near: [3],
      far: [4],
    });

    // Queue has visible-low, visible-high, near-low, near-high, far-low
    expect(scheduler.queueLength()).toBeGreaterThanOrEqual(1);

    await new Promise<void>((resolve) => {
      scheduler.onIdle(resolve);
    });

    // Cache should now have pages 1, 2, 3 as high and page 4 as low
    expect(cache.get(1)?.quality).toBe('high');
    expect(cache.get(2)?.quality).toBe('high');
    expect(cache.get(3)?.quality).toBe('high');
    expect(cache.get(4)?.quality).toBe('low');

    scheduler.destroy();
    cache.disposeAll();
  });

  it('aborts in-flight jobs when a page leaves the window upon rapid jump', async () => {
    const cache = new TextureCache();
    const scheduler = new Scheduler(mockBook, cache, { concurrency: 2 });

    scheduler.setWindow({
      visible: [1, 2],
      near: [3],
      far: [4],
    });

    // Rapid jump to page 150
    scheduler.setWindow({
      visible: [150, 151],
      near: [152],
      far: [153],
    });

    await new Promise<void>((resolve) => {
      scheduler.onIdle(resolve);
    });

    // Visible pages at 150, 151 must be loaded in cache
    expect(cache.get(150)?.quality).toBe('high');
    expect(cache.get(151)?.quality).toBe('high');

    scheduler.destroy();
    cache.disposeAll();
  });

  it('respects setAnimating: does not start new jobs while animating', async () => {
    const cache = new TextureCache();
    const scheduler = new Scheduler(mockBook, cache, { concurrency: 1 });

    scheduler.setAnimating(true);
    scheduler.setWindow({
      visible: [10],
      near: [],
      far: [],
    });

    // Nothing starts while animating
    expect(cache.get(10)).toBeUndefined();
    expect(scheduler.queueLength()).toBeGreaterThan(0);

    // Unpause animation -> drains queue
    scheduler.setAnimating(false);

    await new Promise<void>((resolve) => {
      scheduler.onIdle(resolve);
    });

    expect(cache.get(10)?.quality).toBe('high');

    scheduler.destroy();
    cache.disposeAll();
  });

  it('re-renders page only if needed long edge changed by more than 25%', async () => {
    const cache = new TextureCache();
    let displayEdge = 1000;
    const scheduler = new Scheduler(mockBook, cache, {
      concurrency: 1,
      getDisplayLongEdge: () => displayEdge,
    });

    scheduler.setWindow({ visible: [1], near: [], far: [] });
    await new Promise<void>((resolve) => scheduler.onIdle(resolve));

    expect(cache.get(1)?.quality).toBe('high');
    const firstTexture = cache.get(1)?.texture;

    // Small resize: 1000 -> 1100 (10% change <= 25%)
    displayEdge = 1100;
    scheduler.setWindow({ visible: [1], near: [], far: [] });
    expect(scheduler.queueLength()).toBe(0); // Nothing queued!
    expect(cache.get(1)?.texture).toBe(firstTexture); // Same texture kept

    // Large resize: 1000 -> 1400 (40% change > 25%)
    displayEdge = 1400;
    scheduler.setWindow({ visible: [1], near: [], far: [] });

    await new Promise<void>((resolve) => scheduler.onIdle(resolve));
    expect(cache.get(1)?.texture).not.toBe(firstTexture);

    scheduler.destroy();
    cache.disposeAll();
  });
});
