'use client';

import React, { useEffect, useRef, useState } from 'react';
import { anim } from '@/lib/book/anim';
import { calculateCameraFit } from '@/lib/book/camera';
import { BookLayout, spreadPages } from '@/lib/book/layout';
import { computeFit } from '@/lib/pdf/pageRenderer';
import { getPdfjs } from '@/lib/pdf/pdfjs';
import { PdfBook } from '@/lib/pdf/loadDocument';
import { useViewStore } from '@/store/viewStore';

export interface TextLayerOverlayProps {
  book: PdfBook;
  layout: BookLayout;
  spread: number;
}

interface SinglePageLayerProps {
  book: PdfBook;
  pageNumber: number;
  rect: { left: number; top: number; width: number; height: number };
}

function SinglePageLayer({ book, pageNumber, rect }: SinglePageLayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hasNoText, setHasNoText] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    let activeTextLayer: { cancel: () => void } | null = null;
    let activePdfPage: { cleanup: () => void } | null = null;

    const render = async () => {
      try {
        const container = containerRef.current;
        if (!container) return;
        container.innerHTML = '';

        const pdfPage = await book.doc.getPage(pageNumber);
        activePdfPage = pdfPage;
        if (isCancelled) return;

        const viewport1 = pdfPage.getViewport({ scale: 1 });
        const longEdge = Math.max(Math.round(rect.width), Math.round(rect.height));
        const fit = computeFit(viewport1, book.medianAspect, longEdge);

        const viewport = pdfPage.getViewport({
          scale: fit.scale,
          offsetX: fit.offsetX,
          offsetY: fit.offsetY,
        });

        if (isCancelled) return;

        const pdfjs = await getPdfjs();
        if (isCancelled) return;

        // Use streamTextContent if available, fallback to getTextContent
        const textContentSource =
          typeof pdfPage.streamTextContent === 'function'
            ? pdfPage.streamTextContent()
            : await pdfPage.getTextContent();

        if (isCancelled) return;

        const textLayer = new pdfjs.TextLayer({
          textContentSource,
          container,
          viewport,
        });
        activeTextLayer = textLayer;

        await textLayer.render();

        if (!isCancelled) {
          const divs = textLayer.textDivs;
          if (!divs || divs.length === 0) {
            setHasNoText(true);
          } else {
            setHasNoText(false);
          }
        }
      } catch (err: unknown) {
        if (!isCancelled) {
          // Check if error is cancellation
          const isAbort =
            err &&
            typeof err === 'object' &&
            'name' in err &&
            (err.name === 'AbortException' || err.name === 'RenderingCancelledException');
          if (!isAbort) {
            console.warn('[TextLayer] Render failed for page', pageNumber, err);
          }
        }
      }
    };

    const container = containerRef.current;

    render();

    return () => {
      isCancelled = true;
      if (activeTextLayer) {
        try {
          activeTextLayer.cancel();
        } catch {
          // ignore cancellation errors
        }
      }
      if (activePdfPage) {
        try {
          activePdfPage.cleanup();
        } catch {
          // ignore cleanup errors
        }
      }
      if (container) {
        container.innerHTML = '';
      }
    };
  }, [book, pageNumber, rect.width, rect.height]);

  return (
    <div
      style={{
        position: 'absolute',
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        pointerEvents: 'auto',
      }}
      className="select-text overflow-hidden"
    >
      <div
        ref={containerRef}
        className="textLayer relative w-full h-full"
        style={{
          width: `${rect.width}px`,
          height: `${rect.height}px`,
        }}
      />

      {/* Scanned / image-only page badge */}
      {hasNoText && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-full bg-stone-900/80 text-stone-200 text-[10px] font-sans pointer-events-none shadow-md backdrop-blur-xs whitespace-nowrap">
          No selectable text on this page
        </div>
      )}
    </div>
  );
}

export function TextLayerOverlay({ book, layout, spread }: TextLayerOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [shouldRender, setShouldRender] = useState(false);
  const [metrics, setMetrics] = useState<{
    leftRect: { left: number; top: number; width: number; height: number } | null;
    rightRect: { left: number; top: number; width: number; height: number } | null;
  }>({ leftRect: null, rightRect: null });

  const { zoom } = useViewStore();
  const pageW = book.medianAspect > 0 ? book.medianAspect : 0.75;
  const { left: leftPageNum, right: rightPageNum } = spreadPages(layout, spread);

  // 1. Hide overlays during active animations, debounce 100ms after settle
  useEffect(() => {
    if (anim.mode !== 'idle') {
      return;
    }

    const timer = setTimeout(() => {
      if (anim.mode === 'idle') {
        setShouldRender(true);
      }
    }, 100);

    return () => {
      clearTimeout(timer);
      setShouldRender(false);
    };
  }, [spread]);

  // Also subscribe to anim.onFrame to instantly hide if a drag/animation starts
  useEffect(() => {
    return anim.onFrame((info) => {
      if (info.mode !== 'idle') {
        setShouldRender(false);
      }
    });
  }, []);

  // 2. Compute screen geometry for left and right page overlays
  useEffect(() => {
    const parent = containerRef.current?.parentElement;
    if (!parent) return;

    const updateMetrics = () => {
      const parentW = parent.clientWidth;
      const parentH = parent.clientHeight;
      if (parentW <= 0 || parentH <= 0) return;

      const fit = calculateCameraFit(pageW, layout.mode, parentW, parentH, zoom);
      const halfFovRad = ((30 / 2) * Math.PI) / 180;
      const visibleWorldHeight = 2 * fit.distance * Math.tan(halfFovRad);
      const pixelsPerUnit = parentH / visibleWorldHeight;

      const pageWidthPx = pageW * pixelsPerUnit;
      const pageHeightPx = 1.0 * pixelsPerUnit;
      const topPx = parentH / 2 - 0.5 * pixelsPerUnit;

      // Right page
      const rightLeftPx = parentW / 2 + (0 - fit.targetX) * pixelsPerUnit;
      const rightRect = {
        left: rightLeftPx,
        top: topPx,
        width: pageWidthPx,
        height: pageHeightPx,
      };

      // Left page (only in spread mode)
      let leftRect: { left: number; top: number; width: number; height: number } | null = null;
      if (layout.mode === 'spread') {
        const leftLeftPx = parentW / 2 + (-pageW - fit.targetX) * pixelsPerUnit;
        leftRect = {
          left: leftLeftPx,
          top: topPx,
          width: pageWidthPx,
          height: pageHeightPx,
        };
      }

      setMetrics({ leftRect, rightRect });
    };

    updateMetrics();
    window.addEventListener('resize', updateMetrics);
    return () => window.removeEventListener('resize', updateMetrics);
  }, [pageW, layout.mode, zoom]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 z-25 pointer-events-none select-text"
      aria-label="Text selection overlay"
    >
      {shouldRender && (
        <>
          {/* Left Page Text Layer */}
          {leftPageNum !== null && metrics.leftRect && (
            <SinglePageLayer
              key={`text-left-${leftPageNum}`}
              book={book}
              pageNumber={leftPageNum}
              rect={metrics.leftRect}
            />
          )}

          {/* Right Page Text Layer */}
          {rightPageNum !== null && metrics.rightRect && (
            <SinglePageLayer
              key={`text-right-${rightPageNum}`}
              book={book}
              pageNumber={rightPageNum}
              rect={metrics.rightRect}
            />
          )}
        </>
      )}
    </div>
  );
}

export default TextLayerOverlay;
