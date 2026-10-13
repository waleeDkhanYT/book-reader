import { isMobileLike } from './limits';
import { PdfBook } from './loadDocument';
import { computeTargetLongEdge, LOW_RES_LONG_EDGE, renderPage } from './pageRenderer';
import { TextureCache, TextureQuality } from './textureCache';

export interface WindowSpec {
  visible: number[];
  near: number[];
  far: number[];
}

interface QueueJob {
  pageNumber: number;
  quality: TextureQuality;
  priority: number; // 0: visible-low, 1: visible-high, 2: near-low, 3: near-high, 4: far-low
  longEdgePx: number;
}

interface InFlightJob {
  job: QueueJob;
  abortController: AbortController;
}

export class Scheduler {
  private book: PdfBook;
  private cache: TextureCache;
  private concurrency: number;
  private queue: QueueJob[] = [];
  private inFlight = new Map<number, InFlightJob>();
  private isAnimating = false;
  private idleCallbacks = new Set<() => void>();
  private getDisplayLongEdge: () => number;

  constructor(
    book: PdfBook,
    cache: TextureCache,
    options?: {
      concurrency?: number;
      getDisplayLongEdge?: () => number;
    }
  ) {
    this.book = book;
    this.cache = cache;
    this.concurrency = options?.concurrency ?? (isMobileLike() ? 1 : 2);
    this.getDisplayLongEdge = options?.getDisplayLongEdge ?? (() => 1536);
  }

  /**
   * Sets whether a page turn animation is currently in progress.
   * While true, no new render jobs will start; pending jobs resume when false.
   */
  public setAnimating(animating: boolean): void {
    this.isAnimating = animating;
    this.cache.setAnimating(animating);
    if (!animating) {
      this.drain();
    }
  }

  /**
   * Sets the display long edge getter function.
   */
  public setDisplayLongEdge(fn: () => number): void {
    this.getDisplayLongEdge = fn;
  }

  /**
   * Configures the priority window around the currently visible pages:
   * - visible-low: priority 0
   * - visible-high: priority 1
   * - near-low: priority 2
   * - near-high: priority 3
   * - far-low: priority 4
   *
   * Automatically aborts in-flight jobs for pages that left the window,
   * prunes pending queue jobs, and deduplicates requests.
   */
  public setWindow({ visible, near, far }: WindowSpec): void {
    const filterValid = (pages: number[]) =>
      pages.filter((p) => Number.isInteger(p) && p >= 1 && p <= this.book.numPages);

    const validVisible = filterValid(visible);
    const validNear = filterValid(near);
    const validFar = filterValid(far);

    // Keep visible and near pages pinned in memory to prevent LRU eviction
    this.cache.setPinned(Array.from(new Set([...validVisible, ...validNear])));

    const activeWindowSet = new Set([...validVisible, ...validNear, ...validFar]);

    // 1. Abort any in-flight job whose page is no longer in the window
    for (const [pageNumber, inFlight] of this.inFlight.entries()) {
      if (!activeWindowSet.has(pageNumber)) {
        inFlight.abortController.abort();
        this.inFlight.delete(pageNumber);
      }
    }

    // 2. Remove queued jobs whose pages left the window
    this.queue = this.queue.filter((job) => activeWindowSet.has(job.pageNumber));

    // 3. Assemble new jobs for pages in the window
    const targetHighLongEdge = computeTargetLongEdge(this.getDisplayLongEdge());

    const addJob = (pageNumber: number, quality: TextureQuality, priority: number) => {
      // Check cache: re-render high quality only if long edge changed by >25%
      const cached = this.cache.get(pageNumber);
      if (cached?.quality === 'high') {
        if (quality === 'low') {
          return;
        }
        const currentLongEdge = Math.max(cached.canvas.width, cached.canvas.height);
        const changeRatio = Math.abs(targetHighLongEdge - currentLongEdge) / currentLongEdge;
        if (changeRatio <= 0.25) {
          return;
        }
      }
      if (quality === 'low' && cached?.quality === 'low') {
        return;
      }

      // Check in-flight: if currently rendering this quality (or low while high is wanted), skip duplicate
      const inFlight = this.inFlight.get(pageNumber);
      if (inFlight?.job.quality === quality) {
        return;
      }

      // Check queue: if already queued for this quality, skip
      const alreadyQueued = this.queue.some(
        (j) => j.pageNumber === pageNumber && j.quality === quality
      );
      if (alreadyQueued) {
        return;
      }

      this.queue.push({
        pageNumber,
        quality,
        priority,
        longEdgePx: quality === 'low' ? LOW_RES_LONG_EDGE : targetHighLongEdge,
      });
    };

    // Visible: ALWAYS low first (0), then high (1)
    for (const p of validVisible) {
      addJob(p, 'low', 0);
      addJob(p, 'high', 1);
    }

    // Near: low (2), then high (3)
    for (const p of validNear) {
      addJob(p, 'low', 2);
      addJob(p, 'high', 3);
    }

    // Far: low only (4)
    for (const p of validFar) {
      addJob(p, 'low', 4);
    }

    // Sort queue by priority ascending (0, 1, 2, 3, 4)
    this.sortQueue();

    // Trigger queue execution
    this.drain();
  }

  /**
   * Returns current count of queued jobs waiting to run.
   */
  public queueLength(): number {
    return this.queue.length;
  }

  /**
   * Subscribes a callback to run whenever the queue and in-flight workers become idle.
   * Returns an unsubscribe function.
   */
  public onIdle(callback: () => void): () => void {
    this.idleCallbacks.add(callback);
    if (this.queue.length === 0 && this.inFlight.size === 0) {
      callback();
    }
    return () => {
      this.idleCallbacks.delete(callback);
    };
  }

  /**
   * Aborts all in-flight tasks and clears the queue.
   */
  public destroy(): void {
    for (const inFlight of this.inFlight.values()) {
      inFlight.abortController.abort();
    }
    this.inFlight.clear();
    this.queue = [];
    this.idleCallbacks.clear();
  }

  private sortQueue(): void {
    this.queue.sort((a, b) => {
      if (a.priority !== b.priority) {
        return a.priority - b.priority;
      }
      // Ensure low quality runs before high quality if priority matches
      if (a.quality === 'low' && b.quality === 'high') {
        return -1;
      }
      if (a.quality === 'high' && b.quality === 'low') {
        return 1;
      }
      return 0;
    });
  }

  private drain(): void {
    if (this.isAnimating) {
      return;
    }

    while (this.inFlight.size < this.concurrency && this.queue.length > 0) {
      const job = this.queue.shift();
      if (!job) {
        break;
      }

      // Check if cache already satisfied this request while it was in queue
      const cached = this.cache.get(job.pageNumber);
      if (cached?.quality === 'high') {
        if (job.quality === 'low') {
          continue;
        }
        const currentLongEdge = Math.max(cached.canvas.width, cached.canvas.height);
        const changeRatio = Math.abs(job.longEdgePx - currentLongEdge) / currentLongEdge;
        if (changeRatio <= 0.25) {
          continue;
        }
      }
      if (job.quality === 'low' && cached?.quality === 'low') {
        continue;
      }

      // If page is currently in-flight (e.g. rendering low while high is next), requeue high after low
      if (this.inFlight.has(job.pageNumber)) {
        this.queue.push(job);
        this.sortQueue();
        break;
      }

      this.executeJob(job);
    }

    this.checkIdle();
  }

  private executeJob(job: QueueJob): void {
    const abortController = new AbortController();
    this.inFlight.set(job.pageNumber, { job, abortController });

    renderPage(this.book, job.pageNumber, {
      longEdgePx: job.longEdgePx,
      signal: abortController.signal,
    })
      .then((canvas) => {
        if (!abortController.signal.aborted) {
          this.cache.set(job.pageNumber, job.quality, canvas);
        }
      })
      .catch((err) => {
        if (!abortController.signal.aborted) {
          console.error(`[Scheduler] Error rendering page ${job.pageNumber}:`, err);
        }
      })
      .finally(() => {
        // Only delete from inFlight if this controller is still the active one
        const active = this.inFlight.get(job.pageNumber);
        if (active?.abortController === abortController) {
          this.inFlight.delete(job.pageNumber);
        }
        this.drain();
        this.checkIdle();
      });
  }

  private checkIdle(): void {
    if (this.queue.length === 0 && this.inFlight.size === 0) {
      for (const cb of this.idleCallbacks) {
        try {
          cb();
        } catch (err) {
          console.error('[Scheduler] Error in idle callback:', err);
        }
      }
    }
  }
}
