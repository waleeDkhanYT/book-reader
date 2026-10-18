'use client';

import 'pdfjs-dist/web/pdf_viewer.css';

import { invalidate } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { anim } from '@/lib/book/anim';
import { buildLayout, convertSpread, LayoutMode, pageLabel, pagesNeeded } from '@/lib/book/layout';
import { useBookStore } from '@/store/bookStore';
import { useViewStore } from '@/store/viewStore';
import BookCanvas from './book/BookCanvas';
import { TocPanel } from './TocPanel';
import { Toolbar } from './Toolbar';

export function Reader() {
  const { book, fileName, reset, openFile, textureCache, scheduler } = useBookStore();
  const {
    spread,
    mode,
    setSpread,
    setMode,
    textSelect,
    toggleTextSelect,
    tocOpen,
    setTocOpen,
    toggleToc,
  } = useViewStore();

  const [isDragOver, setIsDragOver] = useState(false);

  const numPages = book?.numPages ?? 0;
  const layout = useMemo(() => buildLayout(numPages, mode), [numPages, mode]);
  const currentLabel = useMemo(() => pageLabel(layout, spread), [layout, spread]);

  // Mode selection: single-page mode when viewport width < 768 OR width/height < 0.9; else spread mode.
  // Re-evaluated on resize / orientationchange (debounced).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    const evaluateMode = () => {
      if (typeof window === 'undefined') return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const targetMode: LayoutMode = w < 768 || (h > 0 && w / h < 0.9) ? 'single' : 'spread';

      const currentMode = useViewStore.getState().mode;
      if (targetMode !== currentMode) {
        anim.cancel();
        const currentSpread = useViewStore.getState().spread;
        const oldLayout = buildLayout(numPages, currentMode);
        const newLayout = buildLayout(numPages, targetMode);
        const newSpread = convertSpread(oldLayout, currentSpread, newLayout);

        useViewStore.getState().setMode(targetMode);
        useViewStore.getState().setSpread(newSpread, newLayout.totalSpreads);

        if (textureCache && scheduler) {
          const needed = pagesNeeded(newLayout, newSpread);
          textureCache.setPinned(Array.from(new Set([...needed.visible, ...needed.near])));
          scheduler.setWindow(needed);
        }
        invalidate();
      }
    };

    evaluateMode();

    const debouncedHandler = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(evaluateMode, 150);
    };

    window.addEventListener('resize', debouncedHandler);
    window.addEventListener('orientationchange', debouncedHandler);

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('resize', debouncedHandler);
      window.removeEventListener('orientationchange', debouncedHandler);
    };
  }, [numPages, textureCache, scheduler]);

  // Sync prefers-reduced-motion to anim module
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    anim.reducedMotion = mediaQuery.matches;

    const onChange = (e: MediaQueryListEvent) => {
      anim.reducedMotion = e.matches;
    };
    mediaQuery.addEventListener('change', onChange);
    return () => {
      mediaQuery.removeEventListener('change', onChange);
    };
  }, []);

  // Prevent pull-to-refresh and overscroll interference while reading
  useEffect(() => {
    document.documentElement.style.overscrollBehavior = 'none';
    document.body.style.overscrollBehavior = 'none';
    return () => {
      document.documentElement.style.overscrollBehavior = '';
      document.body.style.overscrollBehavior = '';
    };
  }, []);

  const maxSpread = mode === 'single' ? Math.max(0, layout.totalSpreads - 1) : layout.totalSpreads;

  // Protect against out-of-bounds spread on document load or mode change
  useEffect(() => {
    const curMax = mode === 'single' ? Math.max(0, layout.totalSpreads - 1) : layout.totalSpreads;
    if (spread > curMax || spread < 0) {
      anim.cancel();
      useViewStore.getState().setSpread(0, layout.totalSpreads);
      invalidate();
    }
  }, [book, layout.totalSpreads, mode, spread]);

  // Wire animation commit to single Zustand write
  useEffect(() => {
    anim.setOnCommit((dir) => {
      const currentSpread = useViewStore.getState().spread;
      const currentMode = useViewStore.getState().mode;
      const currentLayout = buildLayout(numPages, currentMode);
      const curMax =
        currentMode === 'single'
          ? Math.max(0, currentLayout.totalSpreads - 1)
          : currentLayout.totalSpreads;
      const nextSpreadVal = Math.max(0, Math.min(currentSpread + dir, curMax));
      useViewStore.getState().setSpread(nextSpreadVal, currentLayout.totalSpreads);

      // Handle queued flips if user triggered another flip while animating
      const queued = anim.queuedFlip;
      if (queued !== null) {
        anim.queuedFlip = null;
        if (queued > 0 && nextSpreadVal < curMax) {
          anim.autoFlip(nextSpreadVal, 1);
          invalidate();
        } else if (queued < 0 && nextSpreadVal > 0) {
          anim.autoFlip(nextSpreadVal - 1, -1);
          invalidate();
        }
      }
    });

    return () => {
      anim.setOnCommit(null);
    };
  }, [numPages]);

  const handleNext = useCallback(() => {
    const curMax = mode === 'single' ? Math.max(0, layout.totalSpreads - 1) : layout.totalSpreads;
    if (spread < curMax) {
      anim.autoFlip(spread, 1);
      invalidate();
    }
  }, [spread, mode, layout.totalSpreads]);

  const handlePrev = useCallback(() => {
    if (spread > 0) {
      anim.autoFlip(spread - 1, -1);
      invalidate();
    }
  }, [spread]);

  // Jumping logic: animated flip if 1 spread away; instant cut otherwise
  const handleJumpToSpread = useCallback(
    (targetSpread: number) => {
      const currentSpread = useViewStore.getState().spread;
      if (targetSpread === currentSpread) return;

      if (targetSpread === currentSpread + 1) {
        anim.autoFlip(currentSpread, 1);
        invalidate();
      } else if (targetSpread === currentSpread - 1) {
        anim.autoFlip(currentSpread - 1, -1);
        invalidate();
      } else {
        anim.cancel();
        useViewStore.getState().setSpread(targetSpread, layout.totalSpreads);
        if (textureCache && scheduler) {
          const needed = pagesNeeded(layout, targetSpread);
          textureCache.setPinned(Array.from(new Set([...needed.visible, ...needed.near])));
          scheduler.setWindow(needed);
        }
        invalidate();
      }
    },
    [layout, textureCache, scheduler]
  );

  // Toggle page mode (spread vs single page)
  const handleToggleMode = useCallback(() => {
    anim.cancel();
    const nextMode: LayoutMode = mode === 'spread' ? 'single' : 'spread';
    const newLayout = buildLayout(numPages, nextMode);
    const newSpread = convertSpread(layout, spread, newLayout);
    setMode(nextMode);
    setSpread(newSpread, newLayout.totalSpreads);
    if (textureCache && scheduler) {
      const needed = pagesNeeded(newLayout, newSpread);
      textureCache.setPinned(Array.from(new Set([...needed.visible, ...needed.near])));
      scheduler.setWindow(needed);
    }
    invalidate();
  }, [mode, numPages, layout, spread, setMode, setSpread, textureCache, scheduler]);

  // Keyboard navigation & global shortcuts (Arrow, PageUp, PageDown, Home, End, T, F, +, -, 0, M, Esc)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept if user is typing in an input
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }

      switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
          e.preventDefault();
          handleNext();
          break;
        case 'ArrowLeft':
        case 'PageUp':
          e.preventDefault();
          handlePrev();
          break;
        case '+':
        case '=':
          e.preventDefault();
          useViewStore.getState().zoomIn();
          break;
        case '-':
        case '_':
          e.preventDefault();
          useViewStore.getState().zoomOut();
          break;
        case '0':
          e.preventDefault();
          useViewStore.getState().resetZoom();
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          handleToggleMode();
          break;
        case 'Home':
          e.preventDefault();
          anim.cancel();
          setSpread(0, layout.totalSpreads);
          invalidate();
          break;
        case 'End':
          e.preventDefault();
          anim.cancel();
          setSpread(layout.totalSpreads, layout.totalSpreads);
          invalidate();
          break;
        case 't':
        case 'T':
          e.preventDefault();
          toggleTextSelect();
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          } else {
            document.documentElement.requestFullscreen().catch(() => {});
          }
          break;
        case 'Escape':
          setTocOpen(false);
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [layout.totalSpreads, setSpread, handleNext, handlePrev, toggleTextSelect, setTocOpen, handleToggleMode]);

  // Drag-and-drop new PDF onto the reader window (opens with confirm)
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);

      const file = e.dataTransfer.files?.[0];
      if (!file) return;

      const isPdf =
        file.type === 'application/pdf' ||
        file.name.toLowerCase().endsWith('.pdf');

      if (!isPdf) return;

      const confirmed = window.confirm(
        'Open this PDF? The current document will be closed.'
      );
      if (confirmed) {
        anim.cancel();
        openFile(file);
      }
    },
    [openFile]
  );

  const canGoPrev = spread > 0;
  const canGoNext = spread < maxSpread;

  return (
    <div
      className="relative w-screen h-[100dvh] bg-[#EDE7DF] text-stone-900 flex flex-col justify-between overflow-hidden select-none"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Drop PDF Overlay */}
      {isDragOver && (
        <div className="absolute inset-0 z-50 bg-[#8B5E3C]/20 backdrop-blur-xs border-4 border-dashed border-[#8B5E3C] flex items-center justify-center pointer-events-none">
          <div className="bg-white/95 px-6 py-4 rounded-2xl shadow-xl text-center">
            <p className="font-serif font-bold text-stone-800 text-base">Drop PDF to open</p>
            <p className="text-xs text-stone-500 mt-1">Replaces current document</p>
          </div>
        </div>
      )}

      {/* Top Header */}
      <header className="z-10 flex items-center justify-between px-6 py-3 bg-[#FAF8F5]/90 backdrop-blur-sm border-b border-stone-300/60 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-[#8B5E3C] shrink-0" aria-hidden="true" />
          <span className="font-serif font-bold text-sm text-stone-800 truncate max-w-xs sm:max-w-md">
            {fileName || book?.fileName || 'Document'}
          </span>
        </div>

        {/* Spread / Page Indicator */}
        <div
          aria-live="polite"
          className="text-xs font-serif font-medium text-stone-700 bg-stone-100/80 px-3 py-1 rounded-full border border-stone-200 shadow-2xs"
        >
          {currentLabel}
        </div>

        {/* Header Controls */}
        <div className="flex items-center gap-2">
          {/* Mode Switcher */}
          <button
            type="button"
            onClick={handleToggleMode}
            title={mode === 'spread' ? 'Switch to single page (larger text)' : 'Switch to two-page spread'}
            className="px-2.5 py-1 text-xs font-medium text-stone-600 hover:text-stone-900 bg-white hover:bg-stone-50 border border-stone-300 rounded-lg shadow-2xs transition-colors cursor-pointer"
          >
            {mode === 'spread' ? '2-Page Spread' : 'Single Page'}
          </button>

          {/* Reset / Open Another */}
          <button
            type="button"
            onClick={() => {
              anim.cancel();
              reset();
            }}
            className="px-3 py-1 bg-white hover:bg-stone-50 border border-stone-300 text-stone-700 hover:text-stone-900 text-xs font-semibold rounded-lg shadow-2xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C] cursor-pointer"
          >
            Open another PDF
          </button>
        </div>
      </header>

      {/* Banner when text selection mode is active */}
      {textSelect && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-[#8B5E3C] text-white text-xs font-medium shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-200">
          <span>Text selection on — drag turning is off</span>
          <button
            type="button"
            onClick={toggleTextSelect}
            className="underline hover:no-underline font-semibold text-[11px] ml-1 cursor-pointer"
          >
            Turn off (T)
          </button>
        </div>
      )}

      {/* 3D Book Area */}
      <main className="flex-1 w-full h-full relative">
        {book && textureCache && scheduler && (
          <BookCanvas book={book} cache={textureCache} scheduler={scheduler} />
        )}

        {/* Floating Left (Prev) Arrow Button */}
        <button
          type="button"
          onClick={handlePrev}
          disabled={!canGoPrev}
          aria-label="Previous Page"
          className="absolute left-4 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white/80 hover:bg-white text-stone-700 hover:text-stone-900 shadow-md border border-stone-200/80 flex items-center justify-center transition-all disabled:opacity-0 disabled:pointer-events-none hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C] cursor-pointer"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        {/* Floating Right (Next) Arrow Button */}
        <button
          type="button"
          onClick={handleNext}
          disabled={!canGoNext}
          aria-label="Next Page"
          className="absolute right-4 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white/80 hover:bg-white text-stone-700 hover:text-stone-900 shadow-md border border-stone-200/80 flex items-center justify-center transition-all disabled:opacity-0 disabled:pointer-events-none hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C] cursor-pointer"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </main>

      {/* Slide-over Table of Contents Panel */}
      {book && (
        <TocPanel
          outline={book.outline}
          layout={layout}
          currentSpread={spread}
          isOpen={tocOpen}
          onClose={() => setTocOpen(false)}
          onJumpToSpread={handleJumpToSpread}
        />
      )}

      {/* Floating Translucent Navigation Toolbar */}
      {book && (
        <Toolbar
          book={book}
          layout={layout}
          spread={spread}
          textSelect={textSelect}
          tocOpen={tocOpen}
          onPrev={handlePrev}
          onNext={handleNext}
          onJumpToSpread={handleJumpToSpread}
          onToggleTextSelect={toggleTextSelect}
          onToggleToc={toggleToc}
          onToggleMode={handleToggleMode}
          onReset={() => {
            anim.cancel();
            reset();
          }}
        />
      )}
    </div>
  );
}

export default Reader;
