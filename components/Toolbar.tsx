'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookLayout, pageLabel, pageToSpread } from '@/lib/book/layout';
import { PdfBook } from '@/lib/pdf/loadDocument';
import { useViewStore } from '@/store/viewStore';

export interface ToolbarProps {
  book: PdfBook;
  layout: BookLayout;
  spread: number;
  textSelect: boolean;
  tocOpen: boolean;
  onPrev: () => void;
  onNext: () => void;
  onJumpToSpread: (targetSpread: number) => void;
  onToggleTextSelect: () => void;
  onToggleToc: () => void;
  onReset: () => void;
  onToggleMode?: () => void;
}

export function Toolbar({
  book,
  layout,
  spread,
  textSelect,
  tocOpen,
  onPrev,
  onNext,
  onJumpToSpread,
  onToggleTextSelect,
  onToggleToc,
  onReset,
  onToggleMode,
}: ToolbarProps) {
  const { zoom, zoomIn, zoomOut, resetZoom } = useViewStore();
  const [isVisible, setIsVisible] = useState(true);
  const [jumpInput, setJumpInput] = useState('');
  const [jumpError, setJumpError] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenSupported] = useState(
    () => typeof document !== 'undefined' && !!document.fullscreenEnabled
  );
  const [showHelp, setShowHelp] = useState(false);

  const toolbarRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isHoveredRef = useRef(false);

  const currentLabel = pageLabel(layout, spread);
  const maxSpread = layout.mode === 'single' ? Math.max(0, layout.totalSpreads - 1) : layout.totalSpreads;
  const canGoPrev = spread > 0;
  const canGoNext = spread < maxSpread;
  const hasOutline = book.outline && book.outline.length > 0;

  // 1. Fullscreen change listener
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // 2. Auto-hide timer: 2.5s of pointer inactivity
  const resetHideTimer = useCallback(() => {
    setIsVisible(true);
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = setTimeout(() => {
      if (!isHoveredRef.current && !showHelp) {
        setIsVisible(false);
      }
    }, 2500);
  }, [showHelp]);

  useEffect(() => {
    // Start initial timer
    hideTimerRef.current = setTimeout(() => {
      if (!isHoveredRef.current && !showHelp) {
        setIsVisible(false);
      }
    }, 2500);

    const handlePointerActivity = () => {
      resetHideTimer();
    };

    window.addEventListener('pointermove', handlePointerActivity);
    window.addEventListener('touchstart', handlePointerActivity);
    return () => {
      window.removeEventListener('pointermove', handlePointerActivity);
      window.removeEventListener('touchstart', handlePointerActivity);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [resetHideTimer, showHelp]);

  // 3. Jump to page handler
  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pageNum = parseInt(jumpInput.trim(), 10);
    if (isNaN(pageNum) || pageNum < 1 || pageNum > book.numPages) {
      setJumpError(true);
      setTimeout(() => setJumpError(false), 1200);
      return;
    }

    const targetSpread = pageToSpread(layout, pageNum);
    onJumpToSpread(targetSpread);
    setJumpInput('');
    setJumpError(false);
  };

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        // ignore
      }
    } else {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore
      }
    }
  };

  return (
    <>
      {/* Keyboard Map "?" Popover Modal */}
      {showHelp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#FAF8F5] text-stone-800 p-6 shadow-2xl border border-stone-300 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="font-serif font-bold text-sm flex items-center gap-2 text-stone-900">
                <span className="w-5 h-5 rounded-full bg-[#8B5E3C] text-white flex items-center justify-center text-xs font-mono">
                  ?
                </span>
                Keyboard Shortcuts
              </h3>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="text-stone-400 hover:text-stone-700 p-1 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C] cursor-pointer"
                aria-label="Close shortcuts"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between items-center py-1 border-b border-stone-100">
                <span className="text-stone-600">Turn Page Forward</span>
                <span className="font-mono bg-stone-200/80 px-2 py-0.5 rounded text-[11px] text-stone-800">
                  → / PageDown
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-stone-100">
                <span className="text-stone-600">Turn Page Backward</span>
                <span className="font-mono bg-stone-200/80 px-2 py-0.5 rounded text-[11px] text-stone-800">
                  ← / PageUp
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-stone-100">
                <span className="text-stone-600">First / Cover Page</span>
                <span className="font-mono bg-stone-200/80 px-2 py-0.5 rounded text-[11px] text-stone-800">
                  Home
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-stone-100">
                <span className="text-stone-600">Last Page</span>
                <span className="font-mono bg-stone-200/80 px-2 py-0.5 rounded text-[11px] text-stone-800">
                  End
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-stone-100">
                <span className="text-stone-600">Zoom In (Larger Font)</span>
                <span className="font-mono bg-stone-200/80 px-2 py-0.5 rounded text-[11px] text-stone-800">
                  + / =
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-stone-100">
                <span className="text-stone-600">Zoom Out</span>
                <span className="font-mono bg-stone-200/80 px-2 py-0.5 rounded text-[11px] text-stone-800">
                  -
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-stone-100">
                <span className="text-stone-600">Reset Zoom (100%)</span>
                <span className="font-mono bg-stone-200/80 px-2 py-0.5 rounded text-[11px] text-stone-800">
                  0
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-stone-100">
                <span className="text-stone-600">Toggle Page Mode (Spread / Single)</span>
                <span className="font-mono bg-stone-200/80 px-2 py-0.5 rounded text-[11px] text-stone-800">
                  M
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-stone-100">
                <span className="text-stone-600">Toggle Text Selection</span>
                <span className="font-mono bg-stone-200/80 px-2 py-0.5 rounded text-[11px] text-stone-800">
                  T
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-stone-100">
                <span className="text-stone-600">Toggle Fullscreen</span>
                <span className="font-mono bg-stone-200/80 px-2 py-0.5 rounded text-[11px] text-stone-800">
                  F
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-stone-600">Close Panel / Popover</span>
                <span className="font-mono bg-stone-200/80 px-2 py-0.5 rounded text-[11px] text-stone-800">
                  Esc
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Translucent Toolbar */}
      <nav
        ref={toolbarRef}
        aria-label="Reader Navigation Toolbar"
        onMouseEnter={() => {
          isHoveredRef.current = true;
          resetHideTimer();
        }}
        onMouseLeave={() => {
          isHoveredRef.current = false;
          resetHideTimer();
        }}
        onFocus={() => {
          resetHideTimer();
        }}
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-30 transition-all duration-300 ease-out pb-[env(safe-area-inset-bottom)] ${
          isVisible ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 px-3 py-2 bg-stone-900/85 backdrop-blur-md text-stone-100 border border-stone-700/60 rounded-2xl shadow-2xl">
          {/* TOC Button (if outline exists) */}
          {hasOutline && (
            <button
              type="button"
              onClick={onToggleToc}
              aria-label={tocOpen ? 'Close table of contents' : 'Open table of contents'}
              title="Table of Contents"
              className={`p-2 rounded-xl transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C] ${
                tocOpen ? 'bg-[#8B5E3C] text-white' : 'hover:bg-stone-800 text-stone-300 hover:text-white'
              }`}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h7" />
              </svg>
            </button>
          )}

          {/* Prev Spread */}
          <button
            type="button"
            onClick={onPrev}
            disabled={!canGoPrev}
            aria-label="Previous Page"
            title="Previous Page (←)"
            className="p-2 rounded-xl hover:bg-stone-800 text-stone-300 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C]"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          {/* Current Page Label Indicator */}
          <div
            aria-live="polite"
            className="px-2 text-xs font-serif font-medium text-stone-200 whitespace-nowrap min-w-[7rem] text-center"
          >
            {currentLabel}
          </div>

          {/* Next Spread */}
          <button
            type="button"
            onClick={onNext}
            disabled={!canGoNext}
            aria-label="Next Page"
            title="Next Page (→)"
            className="p-2 rounded-xl hover:bg-stone-800 text-stone-300 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C]"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>

          <span className="w-px h-5 bg-stone-700/80 mx-0.5" />

          {/* Jump to Page Input Form */}
          <form onSubmit={handleJumpSubmit} className="flex items-center gap-1">
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={jumpInput}
              onChange={(e) => {
                setJumpInput(e.target.value);
                setJumpError(false);
              }}
              placeholder="Go to"
              aria-label="Jump to page number"
              className={`w-14 px-2 py-1 bg-stone-800/90 text-xs text-stone-100 placeholder:text-stone-500 rounded-lg border text-center transition-all focus:outline-none focus-visible:ring-2 ${
                jumpError
                  ? 'border-red-500 ring-2 ring-red-500/50'
                  : 'border-stone-700 focus:border-[#8B5E3C] focus-visible:ring-[#8B5E3C]'
              }`}
            />
          </form>

          <span className="w-px h-5 bg-stone-700/80 mx-0.5" />

          {/* Mode Switcher: 2-Page Spread vs Single Page */}
          {onToggleMode && (
            <button
              type="button"
              onClick={onToggleMode}
              aria-label={layout.mode === 'spread' ? 'Switch to single page view (M)' : 'Switch to 2-page spread view (M)'}
              title={layout.mode === 'spread' ? 'Single Page (M) - larger text' : '2-Page Spread (M)'}
              className="px-2 py-1 text-xs font-medium rounded-xl hover:bg-stone-800 text-stone-300 hover:text-white transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C] flex items-center gap-1.5"
            >
              {layout.mode === 'spread' ? (
                <>
                  <svg className="w-3.5 h-3.5 text-amber-400/90" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                  </svg>
                  <span className="hidden sm:inline">Single</span>
                </>
              ) : (
                <>
                  <svg className="w-3.5 h-3.5 text-amber-400/90" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <span className="hidden sm:inline">Spread</span>
                </>
              )}
            </button>
          )}

          <span className="w-px h-5 bg-stone-700/80 mx-0.5" />

          {/* Zoom In / Out Controls */}
          <div className="flex items-center gap-0.5 bg-stone-800/80 p-0.5 rounded-xl border border-stone-700/60">
            <button
              type="button"
              onClick={zoomOut}
              disabled={zoom <= 1.0}
              aria-label="Zoom out (-)"
              title="Zoom out (-)"
              className="p-1 rounded-lg hover:bg-stone-700 text-stone-300 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#8B5E3C]"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
              </svg>
            </button>

            <button
              type="button"
              onClick={resetZoom}
              aria-label={`Current zoom ${Math.round(zoom * 100)}%, click to reset (0)`}
              title="Reset Zoom (0)"
              className="px-1 text-[11px] font-mono font-medium text-stone-300 hover:text-white rounded transition-colors cursor-pointer select-none"
            >
              {Math.round(zoom * 100)}%
            </button>

            <button
              type="button"
              onClick={zoomIn}
              disabled={zoom >= 2.2}
              aria-label="Zoom in (+)"
              title="Zoom in (+ / =)"
              className="p-1 rounded-lg hover:bg-stone-700 text-stone-300 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#8B5E3C]"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
            </button>
          </div>

          <span className="w-px h-5 bg-stone-700/80 mx-0.5" />

          {/* Text-Select Toggle (T) */}
          <button
            type="button"
            onClick={onToggleTextSelect}
            aria-label={textSelect ? 'Turn off text selection' : 'Turn on text selection (T)'}
            title="Text Selection Mode (T)"
            className={`p-2 rounded-xl transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C] ${
              textSelect
                ? 'bg-[#8B5E3C] text-white shadow-xs'
                : 'hover:bg-stone-800 text-stone-300 hover:text-white'
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M10 6v12m4-12v12M7 18h10" />
            </svg>
          </button>

          {/* Fullscreen Button (if supported) */}
          {fullscreenSupported && (
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
              title="Toggle Fullscreen (F)"
              className="p-2 rounded-xl hover:bg-stone-800 text-stone-300 hover:text-white transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C]"
            >
              {isFullscreen ? (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 9L4 4m0 0h4m-4 0v4m11 11l5 5m0 0h-4m4 0v-4M9 15l-5 5m0 0h4m-4 0v-4m11-11l5-5m0 0h-4m4 0v4" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-5h-4m4 0v4m0-4l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5h-4m4 0v-4m0 4l-5-5" />
                </svg>
              )}
            </button>
          )}

          {/* Help Shortcuts (?) Button */}
          <button
            type="button"
            onClick={() => setShowHelp(true)}
            aria-label="Keyboard shortcuts (?)"
            title="Shortcuts (?)"
            className="w-8 h-8 rounded-xl hover:bg-stone-800 text-stone-300 hover:text-white text-xs font-mono font-semibold flex items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C]"
          >
            ?
          </button>

          <span className="w-px h-5 bg-stone-700/80 mx-0.5" />

          {/* Open Another PDF */}
          <button
            type="button"
            onClick={onReset}
            aria-label="Open another PDF"
            title="Open another PDF"
            className="px-2.5 py-1 text-xs font-medium bg-stone-800 hover:bg-stone-700 text-stone-200 hover:text-white rounded-lg transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C]"
          >
            Open another
          </button>
        </div>
      </nav>
    </>
  );
}

export default Toolbar;
