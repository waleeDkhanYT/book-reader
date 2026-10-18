import { create } from 'zustand';
import { loadPdf, PdfBook, PdfError, PdfErrorCode } from '@/lib/pdf/loadDocument';
import { Scheduler } from '@/lib/pdf/scheduler';
import { TextureCache } from '@/lib/pdf/textureCache';
import { anim } from '@/lib/book/anim';
import { useViewStore } from './viewStore';

export type BookPhase = 'idle' | 'loading' | 'password' | 'reading' | 'error';

export interface BookState {
  phase: BookPhase;
  book: PdfBook | null;
  errorCode: PdfErrorCode | null;
  errorMessage: string | null;
  fileName: string | null;
  progress: number;
  textureCache: TextureCache | null;
  scheduler: Scheduler | null;

  // Actions
  openFile: (file: File) => Promise<void>;
  submitPassword: (password: string) => Promise<void>;
  cancelPassword: () => void;
  reset: () => void;
}

// Module-level reference to the active AbortController and pending File for password retries
let currentAbortController: AbortController | null = null;
let currentPendingFile: File | null = null;

export const useBookStore = create<BookState>((set, get) => ({
  phase: 'idle',
  book: null,
  errorCode: null,
  errorMessage: null,
  fileName: null,
  progress: 0,
  textureCache: null,
  scheduler: null,

  openFile: async (file: File) => {
    // 0. Cancel active animations and reset view state so new book starts cleanly at spread 0
    anim.cancel();
    useViewStore.getState().resetView();

    // 1. Abort any previous load in progress
    if (currentAbortController) {
      currentAbortController.abort();
      currentAbortController = null;
    }

    // 2. Clean up previous book and cache if already loaded
    const prevBook = get().book;
    const prevCache = get().textureCache;
    const prevScheduler = get().scheduler;

    if (prevScheduler) {
      prevScheduler.destroy();
    }
    if (prevCache) {
      prevCache.disposeAll();
    }
    if (prevBook) {
      prevBook.destroy().catch(() => {});
    }

    const abortController = new AbortController();
    currentAbortController = abortController;
    currentPendingFile = file;

    set({
      phase: 'loading',
      book: null,
      errorCode: null,
      errorMessage: null,
      fileName: file.name,
      progress: 0,
      textureCache: null,
      scheduler: null,
    });

    try {
      const book = await loadPdf(file, {
        signal: abortController.signal,
        onProgress: (p) => {
          if (abortController.signal.aborted) return;
          if (p.total > 0) {
            const pct = Math.round((p.loaded / p.total) * 100);
            set({ progress: pct });
          }
        },
      });

      if (abortController.signal.aborted) {
        book.destroy().catch(() => {});
        if (get().phase === 'loading') {
          set({ phase: 'idle', progress: 0 });
        }
        return;
      }

      const cache = new TextureCache();
      const scheduler = new Scheduler(book, cache);

      currentAbortController = null;

      set({
        phase: 'reading',
        book,
        textureCache: cache,
        scheduler,
        progress: 100,
        errorCode: null,
        errorMessage: null,
      });
    } catch (err: unknown) {
      if (abortController.signal.aborted) {
        if (get().phase === 'loading') {
          set({ phase: 'idle', progress: 0 });
        }
        return;
      }

      currentAbortController = null;

      if (err instanceof PdfError) {
        if (err.code === 'PASSWORD_REQUIRED' || err.code === 'WRONG_PASSWORD') {
          set({
            phase: 'password',
            errorCode: err.code,
            errorMessage: err.message,
            progress: 0,
          });
          return;
        }

        set({
          phase: 'error',
          errorCode: err.code,
          errorMessage: err.message,
          progress: 0,
        });
        return;
      }

      set({
        phase: 'error',
        errorCode: 'UNKNOWN',
        errorMessage: err instanceof Error ? err.message : 'Failed to open document',
        progress: 0,
      });
    }
  },

  submitPassword: async (password: string) => {
    const file = currentPendingFile;
    if (!file) return;

    if (currentAbortController) {
      currentAbortController.abort();
      currentAbortController = null;
    }

    const abortController = new AbortController();
    currentAbortController = abortController;

    set({
      phase: 'loading',
      progress: 0,
      errorCode: null,
      errorMessage: null,
    });

    try {
      const book = await loadPdf(file, {
        password,
        signal: abortController.signal,
        onProgress: (p) => {
          if (abortController.signal.aborted) return;
          if (p.total > 0) {
            const pct = Math.round((p.loaded / p.total) * 100);
            set({ progress: pct });
          }
        },
      });

      if (abortController.signal.aborted) {
        book.destroy().catch(() => {});
        if (get().phase === 'loading') {
          set({ phase: 'idle', progress: 0 });
        }
        return;
      }

      const cache = new TextureCache();
      const scheduler = new Scheduler(book, cache);

      currentAbortController = null;
      currentPendingFile = null;

      anim.cancel();
      useViewStore.getState().resetView();

      set({
        phase: 'reading',
        book,
        textureCache: cache,
        scheduler,
        progress: 100,
        errorCode: null,
        errorMessage: null,
      });
    } catch (err: unknown) {
      if (abortController.signal.aborted) {
        if (get().phase === 'loading') {
          set({ phase: 'idle', progress: 0 });
        }
        return;
      }

      currentAbortController = null;

      if (err instanceof PdfError) {
        if (err.code === 'PASSWORD_REQUIRED' || err.code === 'WRONG_PASSWORD') {
          set({
            phase: 'password',
            errorCode: err.code,
            errorMessage: err.message,
            progress: 0,
          });
          return;
        }

        set({
          phase: 'error',
          errorCode: err.code,
          errorMessage: err.message,
          progress: 0,
        });
        return;
      }

      set({
        phase: 'error',
        errorCode: 'UNKNOWN',
        errorMessage: err instanceof Error ? err.message : 'Failed to decrypt document',
        progress: 0,
      });
    }
  },

  cancelPassword: () => {
    if (currentAbortController) {
      currentAbortController.abort();
      currentAbortController = null;
    }
    currentPendingFile = null;
    set({
      phase: 'idle',
      errorCode: null,
      errorMessage: null,
      fileName: null,
      progress: 0,
    });
  },

  reset: () => {
    if (currentAbortController) {
      currentAbortController.abort();
      currentAbortController = null;
    }
    currentPendingFile = null;

    const { book, textureCache, scheduler } = get();

    if (scheduler) {
      scheduler.destroy();
    }
    if (textureCache) {
      textureCache.disposeAll();
    }
    if (book) {
      book.destroy().catch(() => {});
    }

    anim.cancel();
    useViewStore.getState().resetView();

    set({
      phase: 'idle',
      book: null,
      errorCode: null,
      errorMessage: null,
      fileName: null,
      progress: 0,
      textureCache: null,
      scheduler: null,
    });
  },
}));
