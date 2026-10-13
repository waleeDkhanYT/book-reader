import * as THREE from 'three';
import { createBackEndpaperTexture, createFrontEndpaperTexture, EndpaperOptions } from '@/lib/book/endpaper';
import { getLimits } from './limits';

export type TextureQuality = 'low' | 'high';

export interface CacheEntry {
  pageNumber: number;
  quality: TextureQuality;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  bytes: number;
  lastUsed: number;
  pinned: boolean;
}

export interface CacheStats {
  entries: number;
  bytes: number;
  budget: number;
}

/**
 * Calculates estimated memory bytes for a canvas texture:
 * w * h * 4 (RGBA) * 2 (CPU canvas buffer + GPU copy) * 1.33 (mipmaps).
 */
export function estimateTextureBytes(width: number, height: number): number {
  return Math.round(width * height * 4 * 2 * 1.33);
}

export class TextureCache {
  private entries = new Map<number, CacheEntry>();
  private pinnedSet = new Set<number>();
  private subscribers = new Map<number, Set<(entry: CacheEntry | null) => void>>();
  private totalBytes = 0;
  private budget: number;
  private renderer: THREE.WebGLRenderer | null = null;
  private maxAnisotropy = 1;
  private isAnimating = false;
  private placeholderTexture: THREE.CanvasTexture | null = null;
  private frontEndpaperTexture: THREE.CanvasTexture | null = null;
  private backEndpaperTexture: THREE.CanvasTexture | null = null;

  constructor(customBudget?: number) {
    this.budget = customBudget ?? getLimits().textureCacheBudget;
  }

  /**
   * Initializes the cache with the active Three.js WebGLRenderer.
   * Reads renderer's max supported anisotropy.
   */
  public init(renderer: THREE.WebGLRenderer): void {
    this.renderer = renderer;
    try {
      this.maxAnisotropy = renderer.capabilities?.getMaxAnisotropy?.() ?? 1;
    } catch {
      this.maxAnisotropy = 1;
    }
  }

  /**
   * Returns a shared pure white texture with SRGBColorSpace.
   * Owner is this cache; disposed upon disposeAll().
   */
  public getPlaceholder(): THREE.CanvasTexture {
    if (!this.placeholderTexture) {
      const canvas = document.createElement('canvas');
      canvas.width = 4;
      canvas.height = 4;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 4, 4);
      }
      this.placeholderTexture = new THREE.CanvasTexture(canvas);
      this.placeholderTexture.colorSpace = THREE.SRGBColorSpace;
      this.placeholderTexture.minFilter = THREE.LinearFilter;
      this.placeholderTexture.magFilter = THREE.LinearFilter;
      this.placeholderTexture.generateMipmaps = false;
      this.placeholderTexture.needsUpdate = true;
    }
    return this.placeholderTexture;
  }

  /**
   * Sets whether a page turn animation is active.
   * When animating, background GPU texture pre-uploading is paused.
   */
  public setAnimating(animating: boolean): void {
    this.isAnimating = animating;
  }

  /**
   * Updates pinned page numbers. Pinned entries are never evicted by LRU.
   */
  public setPinned(pageNumbers: number[]): void {
    this.pinnedSet = new Set(pageNumbers);
    for (const entry of this.entries.values()) {
      entry.pinned = this.pinnedSet.has(entry.pageNumber);
    }
  }

  /**
   * Retrieves a cached page entry, updating its lastUsed timestamp.
   */
  public get(pageNumber: number): CacheEntry | undefined {
    const entry = this.entries.get(pageNumber);
    if (entry) {
      entry.lastUsed = performance.now();
    }
    return entry;
  }

  /**
   * Subscribes to entry updates (such as low -> high quality upgrades) for a given page.
   * Returns an unsubscribe callback.
   */
  public subscribe(pageNumber: number, callback: (entry: CacheEntry | null) => void): () => void {
    let set = this.subscribers.get(pageNumber);
    if (!set) {
      set = new Set();
      this.subscribers.set(pageNumber, set);
    }
    set.add(callback);

    // If an entry already exists, notify immediately
    const current = this.entries.get(pageNumber);
    if (current) {
      callback(current);
    }

    return () => {
      const s = this.subscribers.get(pageNumber);
      if (s) {
        s.delete(callback);
        if (s.size === 0) {
          this.subscribers.delete(pageNumber);
        }
      }
    };
  }

  /**
   * Stores a newly rendered canvas in the cache.
   * Handles low->high upgrades with full texture disposal and swap.
   * Runs LRU eviction for unpinned entries to remain within budget.
   */
  public set(pageNumber: number, quality: TextureQuality, canvas: HTMLCanvasElement): CacheEntry {
    const existing = this.entries.get(pageNumber);

    // If we already have a high-quality texture, ignore downgrade attempts
    if (existing && existing.quality === 'high' && quality === 'low') {
      existing.lastUsed = performance.now();
      return existing;
    }

    const newBytes = estimateTextureBytes(canvas.width, canvas.height);

    // Evict unpinned entries if adding newBytes would exceed budget
    const netBytes = existing ? Math.max(0, newBytes - existing.bytes) : newBytes;
    this.evictToFit(netBytes);

    // Create the Three.js CanvasTexture with strict required settings
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = Math.min(8, this.maxAnisotropy);

    const isPinned = this.pinnedSet.has(pageNumber);
    const newEntry: CacheEntry = {
      pageNumber,
      quality,
      canvas,
      texture,
      bytes: newBytes,
      lastUsed: performance.now(),
      pinned: isPinned,
    };

    if (existing) {
      this.totalBytes -= existing.bytes;
    }
    this.entries.set(pageNumber, newEntry);
    this.totalBytes += newBytes;

    // Pre-upload to GPU using renderer.initTexture inside requestIdleCallback
    this.schedulePreUpload(newEntry);

    // Notify subscribers of the new or upgraded texture FIRST
    this.notifySubscribers(pageNumber, newEntry);

    // Safely dispose old texture AFTER subscribers are already swapped to the new one
    if (existing) {
      existing.texture.dispose();
      existing.canvas.width = 0;
      existing.canvas.height = 0;
    }

    return newEntry;
  }

  /**
   * Returns current cache statistics.
   */
  public stats(): CacheStats {
    return {
      entries: this.entries.size,
      bytes: this.totalBytes,
      budget: this.budget,
    };
  }

  /**
   * Returns a front endpaper canvas texture with project details and attribution.
   * Cached for the document lifetime and disposed on disposeAll().
   */
  public getFrontEndpaperTexture(options: EndpaperOptions): THREE.CanvasTexture {
    if (!this.frontEndpaperTexture) {
      this.frontEndpaperTexture = createFrontEndpaperTexture(options);
    }
    return this.frontEndpaperTexture;
  }

  /**
   * Returns a back endpaper canvas texture with the ending summary and attribution.
   * Cached for the document lifetime and disposed on disposeAll().
   */
  public getBackEndpaperTexture(options: EndpaperOptions): THREE.CanvasTexture {
    if (!this.backEndpaperTexture) {
      this.backEndpaperTexture = createBackEndpaperTexture(options);
    }
    return this.backEndpaperTexture;
  }

  /**
   * Marks all cached textures and placeholder as needsUpdate = true.
   * Called on webglcontextrestored to re-upload GPU texture data.
   */
  public markAllNeedsUpdate(): void {
    if (this.placeholderTexture) {
      this.placeholderTexture.needsUpdate = true;
    }
    if (this.frontEndpaperTexture) {
      this.frontEndpaperTexture.needsUpdate = true;
    }
    if (this.backEndpaperTexture) {
      this.backEndpaperTexture.needsUpdate = true;
    }
    for (const entry of this.entries.values()) {
      entry.texture.needsUpdate = true;
    }
  }

  /**
   * Completely disposes all textures and canvases.
   */
  public disposeAll(): void {
    for (const entry of this.entries.values()) {
      entry.texture.dispose();
      entry.canvas.width = 0;
      entry.canvas.height = 0;
    }
    this.entries.clear();
    this.subscribers.clear();
    this.pinnedSet.clear();
    this.totalBytes = 0;

    if (this.placeholderTexture) {
      this.placeholderTexture.dispose();
      this.placeholderTexture = null;
    }
    if (this.frontEndpaperTexture) {
      this.frontEndpaperTexture.dispose();
      this.frontEndpaperTexture = null;
    }
    if (this.backEndpaperTexture) {
      this.backEndpaperTexture.dispose();
      this.backEndpaperTexture = null;
    }
  }

  private notifySubscribers(pageNumber: number, entry: CacheEntry | null): void {
    const set = this.subscribers.get(pageNumber);
    if (set) {
      for (const cb of set) {
        try {
          cb(entry);
        } catch (err) {
          console.error(`[TextureCache] Error in subscriber callback for page ${pageNumber}:`, err);
        }
      }
    }
  }

  private schedulePreUpload(entry: CacheEntry): void {
    if (!this.renderer || this.isAnimating) {
      return;
    }

    const renderer = this.renderer;
    const schedule =
      typeof window !== 'undefined' && 'requestIdleCallback' in window
        ? (cb: () => void) => window.requestIdleCallback(cb, { timeout: 200 })
        : (cb: () => void) => setTimeout(cb, 50);

    schedule(() => {
      if (this.isAnimating) {
        return;
      }
      // Ensure the entry is still current and has not been evicted
      if (this.entries.get(entry.pageNumber) === entry) {
        try {
          renderer.initTexture(entry.texture);
        } catch {
          // Ignore WebGL context lost or initial upload quirks
        }
      }
    });
  }

  /**
   * Evicts unpinned entries according to LRU until budget allows newBytes.
   */
  private evictToFit(newBytes: number): void {
    while (this.totalBytes + newBytes > this.budget) {
      let oldestEntry: CacheEntry | null = null;

      for (const entry of this.entries.values()) {
        if (!entry.pinned) {
          if (!oldestEntry || entry.lastUsed < oldestEntry.lastUsed) {
            oldestEntry = entry;
          }
        }
      }

      // If no unpinned entries remain, we cannot evict further
      if (!oldestEntry) {
        break;
      }

      this.totalBytes -= oldestEntry.bytes;
      const evictedPage = oldestEntry.pageNumber;
      const evictedTexture = oldestEntry.texture;
      const evictedCanvas = oldestEntry.canvas;

      this.entries.delete(evictedPage);

      // Notify subscribers to revert to placeholder before disposing the texture
      this.notifySubscribers(evictedPage, null);

      evictedTexture.dispose();
      evictedCanvas.width = 0;
      evictedCanvas.height = 0;
    }
  }
}
