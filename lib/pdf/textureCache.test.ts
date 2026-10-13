import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { estimateTextureBytes, TextureCache } from './textureCache';

describe('estimateTextureBytes', () => {
  it('calculates w * h * 4 * 2 * 1.33 accurately', () => {
    // 100 x 100 canvas: 100 * 100 * 4 * 2 * 1.33 = 106400 bytes
    const bytes = estimateTextureBytes(100, 100);
    expect(bytes).toBe(106400);
  });
});

describe('TextureCache', () => {
  const createMockCanvas = (w: number, h: number) =>
    ({
      width: w,
      height: h,
    }) as unknown as HTMLCanvasElement;

  it('stores entries and tracks total bytes', () => {
    const cache = new TextureCache(5000000); // 5 MB budget
    const canvas = createMockCanvas(200, 200);

    const entry = cache.set(1, 'low', canvas);
    expect(entry.pageNumber).toBe(1);
    expect(entry.quality).toBe('low');
    expect(entry.texture).toBeInstanceOf(THREE.CanvasTexture);
    expect(entry.texture.colorSpace).toBe(THREE.SRGBColorSpace);

    const stats = cache.stats();
    expect(stats.entries).toBe(1);
    expect(stats.bytes).toBe(entry.bytes);

    cache.disposeAll();
    expect(cache.stats().entries).toBe(0);
    expect(cache.stats().bytes).toBe(0);
  });

  it('upgrades low to high quality by swapping texture and disposing old one', () => {
    const cache = new TextureCache(10000000);
    const lowCanvas = createMockCanvas(100, 100);
    const highCanvas = createMockCanvas(400, 400);

    const lowEntry = cache.set(1, 'low', lowCanvas);
    const oldTexture = lowEntry.texture;

    const highEntry = cache.set(1, 'high', highCanvas);
    expect(highEntry.quality).toBe('high');
    expect(cache.get(1)?.quality).toBe('high');
    expect(highEntry.texture).not.toBe(oldTexture);

    // Old canvas width was reset to 0
    expect(lowCanvas.width).toBe(0);

    // Total bytes updated to highEntry bytes
    expect(cache.stats().bytes).toBe(highEntry.bytes);

    cache.disposeAll();
  });

  it('evicts unpinned entries when budget is exceeded (LRU)', () => {
    // 100x100 is 106,400 bytes. Budget for ~2 entries: 250,000 bytes.
    const cache = new TextureCache(250000);

    const c1 = createMockCanvas(100, 100);
    const c2 = createMockCanvas(100, 100);
    const c3 = createMockCanvas(100, 100);

    cache.set(1, 'low', c1);
    cache.set(2, 'low', c2);

    expect(cache.stats().entries).toBe(2);

    // Page 1 is unpinned. Page 2 is accessed more recently.
    // Adding page 3 should evict page 1.
    cache.set(3, 'low', c3);

    expect(cache.stats().entries).toBe(2);
    expect(cache.get(1)).toBeUndefined();
    expect(cache.get(2)).toBeDefined();
    expect(cache.get(3)).toBeDefined();
    expect(cache.stats().bytes).toBeLessThanOrEqual(250000);

    cache.disposeAll();
  });

  it('never evicts pinned entries', () => {
    const cache = new TextureCache(250000);

    const c1 = createMockCanvas(100, 100);
    const c2 = createMockCanvas(100, 100);
    const c3 = createMockCanvas(100, 100);

    cache.set(1, 'low', c1);
    cache.set(2, 'low', c2);

    // Pin page 1
    cache.setPinned([1]);

    // Adding page 3: since page 1 is pinned, page 2 must be evicted instead of page 1!
    cache.set(3, 'low', c3);

    expect(cache.get(1)).toBeDefined();
    expect(cache.get(2)).toBeUndefined(); // evicted!
    expect(cache.get(3)).toBeDefined();

    cache.disposeAll();
  });

  it('notifies subscribers when high quality texture arrives', () => {
    const cache = new TextureCache(1000000);
    const lowCanvas = createMockCanvas(100, 100);
    const highCanvas = createMockCanvas(200, 200);

    const notifications: string[] = [];
    cache.subscribe(1, (entry) => {
      if (entry) {
        notifications.push(entry.quality);
      }
    });

    cache.set(1, 'low', lowCanvas);
    expect(notifications).toEqual(['low']);

    cache.set(1, 'high', highCanvas);
    expect(notifications).toEqual(['low', 'high']);

    cache.disposeAll();
  });

  it('notifies subscribers with null when an entry is evicted', () => {
    const cache = new TextureCache(250000);
    const c1 = createMockCanvas(100, 100);
    const c2 = createMockCanvas(100, 100);
    const c3 = createMockCanvas(100, 100);

    const received: (string | null)[] = [];
    cache.subscribe(1, (entry) => {
      received.push(entry ? entry.quality : null);
    });

    cache.set(1, 'low', c1);
    cache.set(2, 'low', c2);
    // Page 3 causes unpinned page 1 to be evicted
    cache.set(3, 'low', c3);

    expect(received).toEqual(['low', null]);
    cache.disposeAll();
  });
});
