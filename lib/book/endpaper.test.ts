import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBackEndpaperTexture, createFrontEndpaperTexture } from './endpaper';

describe('endpaper textures', () => {
  it('safely handles non-browser SSR environment returning a placeholder texture', () => {
    const front = createFrontEndpaperTexture({
      title: 'Sample Document',
      numPages: 24,
      aspect: 0.75,
    });
    expect(front).toBeInstanceOf(THREE.Texture);

    const back = createBackEndpaperTexture({
      title: 'Sample Document',
      numPages: 24,
      aspect: 0.75,
    });
    expect(back).toBeInstanceOf(THREE.Texture);
  });

  it('safely generates textures when document and canvas are mocked without throwing', () => {
    const mockCtx = {
      createRadialGradient: () => ({ addColorStop: () => {} }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      fillRect: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
      save: () => {},
      restore: () => {},
      moveTo: () => {},
      lineTo: () => {},
      quadraticCurveTo: () => {},
      fillText: () => {},
      // intentionally omit roundRect to test fallback
    };

    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: () => mockCtx,
    };

    // Temporarily mock window and document
    const originalWindow = global.window;
    const originalDocument = global.document;

    try {
      global.window = {} as unknown as Window & typeof globalThis;
      global.document = {
        createElement: (tag: string) => (tag === 'canvas' ? mockCanvas : {}),
      } as unknown as Document;

      const front = createFrontEndpaperTexture({
        title: 'Document with Muhammad Waleed Khan',
        numPages: 120,
        aspect: 0.707,
      });
      expect(front).toBeDefined();

      const back = createBackEndpaperTexture({
        title: 'Document with Muhammad Waleed Khan',
        numPages: 120,
        aspect: 0.707,
      });
      expect(back).toBeDefined();
    } finally {
      global.window = originalWindow;
      global.document = originalDocument;
    }
  });
});
