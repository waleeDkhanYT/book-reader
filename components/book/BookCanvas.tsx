'use client';

import { Canvas, invalidate } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { anim } from '@/lib/book/anim';
import { calculateCameraFit } from '@/lib/book/camera';
import { buildLayout } from '@/lib/book/layout';
import { isMobileLike } from '@/lib/pdf/limits';
import { PdfBook } from '@/lib/pdf/loadDocument';
import { Scheduler } from '@/lib/pdf/scheduler';
import { TextureCache } from '@/lib/pdf/textureCache';
import * as THREE from 'three';
import { useViewStore } from '@/store/viewStore';
import { HandOverlay } from '../HandOverlay';
import { PerfOverlay } from '../PerfOverlay';
import { TextLayerOverlay } from '../TextLayer';
import { SceneController } from './SceneController';

export interface BookCanvasProps {
  book: PdfBook;
  cache: TextureCache;
  scheduler: Scheduler;
}

export function BookCanvas({ book, cache, scheduler }: BookCanvasProps) {
  const isMobile = useMemo(() => isMobileLike(), []);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const cachedSpineX = useRef(0);
  const cachedCenterY = useRef(0);
  const cachedPixelsPerUnit = useRef(300);
  const cachedPagePx = useRef(300);
  const [isDebug] = useState(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('debug') === '1'
  );

  const { spread, mode, textSelect } = useViewStore();
  const pageW = book.medianAspect > 0 ? book.medianAspect : 0.75;
  const layout = useMemo(() => buildLayout(book.numPages, mode), [book.numPages, mode]);

  const [isContextLost, setIsContextLost] = useState(false);
  const [canvasDpr, setCanvasDpr] = useState<number | [number, number]>(() => [1, isMobile ? 1.5 : 2]);
  const glRef = useRef<THREE.WebGLRenderer | null>(null);
  const handleLowerDpr = useCallback(() => {
    setCanvasDpr(1);
  }, []);

  // Compute on-screen geometry metrics for pointer mapping
  const updateGeometryMetrics = () => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return;

    const viewportW = rect.width;
    const viewportH = rect.height;

    const { zoom } = useViewStore.getState();
    const fit = calculateCameraFit(pageW, mode, viewportW, viewportH, zoom);
    const halfFovRad = ((30 / 2) * Math.PI) / 180;
    const visibleWorldHeight = 2 * fit.distance * Math.tan(halfFovRad);
    const pixelsPerUnit = viewportH / visibleWorldHeight;
    const pagePx = pageW * pixelsPerUnit;

    // Spine at world X = 0 projected to CSS pixels
    const spineX = rect.left + viewportW / 2 + (0 - fit.targetX) * pixelsPerUnit;
    const centerY = rect.top + viewportH / 2;

    cachedSpineX.current = spineX;
    cachedCenterY.current = centerY;
    cachedPixelsPerUnit.current = pixelsPerUnit;
    cachedPagePx.current = pagePx;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // When text selection mode is on, drag-to-turn is disabled
    if (textSelect) return;

    // Only track one pointer (ignore additional pointers)
    if (anim.pointerId !== null) return;
    if (e.button !== 0) return; // Only primary button

    updateGeometryMetrics();

    const spineX = cachedSpineX.current;
    const pagePx = cachedPagePx.current;
    const { spread, mode } = useViewStore.getState();
    const layout = buildLayout(book.numPages, mode);
    const maxSpread = mode === 'single' ? Math.max(0, layout.totalSpreads - 1) : layout.totalSpreads;

    let dir: 1 | -1;
    let leafIndex: number;

    if (mode === 'single') {
      // In single mode: backward drag starts from left part of screen (off-screen left leaf)
      if (e.clientX < spineX + 0.2 * pagePx) {
        if (spread <= 0) return;
        dir = -1;
        leafIndex = spread - 1;
      } else {
        if (spread >= maxSpread) return;
        dir = 1;
        leafIndex = spread;
      }
    } else {
      if (e.clientX < spineX) {
        // Backward turn on left page
        if (spread <= 0) return;
        dir = -1;
        leafIndex = spread - 1;
      } else {
        // Forward turn on right page
        if (spread >= maxSpread) return;
        dir = 1;
        leafIndex = spread;
      }
    }

    // Convert touch Y to book height [-0.5, 0.5] (where 0 is vertical center, -0.5 is bottom, +0.5 is top)
    const pixelsPerUnit = cachedPixelsPerUnit.current > 0 ? cachedPixelsPerUnit.current : 300;
    const rawTouchWorldY = -(e.clientY - cachedCenterY.current) / pixelsPerUnit;
    const grabY = Math.max(-0.45, Math.min(0.45, rawTouchWorldY));

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture fails
    }

    anim.startPointer(leafIndex, dir, e.clientX, e.clientY, e.pointerId, grabY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== anim.pointerId) return;

    const moved = anim.updatePointer(e.clientX, e.clientY, cachedPagePx.current);
    if (moved) {
      invalidate();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== anim.pointerId) return;

    const pagePx = cachedPagePx.current;
    const { isClick } = anim.releasePointer();

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    if (isClick) {
      const spineX = cachedSpineX.current;
      const { spread, mode } = useViewStore.getState();
      const layout = buildLayout(book.numPages, mode);
      const maxSpread = mode === 'single' ? Math.max(0, layout.totalSpreads - 1) : layout.totalSpreads;

      if (mode === 'single') {
        // Single mode click: outer right forward, outer left / screen left backward
        if (e.clientX >= spineX + 0.75 * pagePx && spread < maxSpread) {
          anim.autoFlip(spread, 1);
          invalidate();
        } else if (e.clientX <= spineX + 0.25 * pagePx && spread > 0) {
          anim.autoFlip(spread - 1, -1);
          invalidate();
        }
      } else {
        if (e.clientX >= spineX) {
          // Click on right page: outer 25% flips forward
          const outerThreshold = spineX + 0.75 * pagePx;
          if (e.clientX >= outerThreshold && spread < maxSpread) {
            anim.autoFlip(spread, 1);
            invalidate();
          }
        } else {
          // Click on left page: outer 25% flips backward
          const outerThreshold = spineX - 0.75 * pagePx;
          if (e.clientX <= outerThreshold && spread > 0) {
            anim.autoFlip(spread - 1, -1);
            invalidate();
          }
        }
      }
    } else {
      invalidate();
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== anim.pointerId) return;
    anim.releasePointer();
    invalidate();
  };

  // Window blur release handler
  useEffect(() => {
    const handleBlur = () => {
      if (anim.pointerId !== null) {
        anim.cancel();
        invalidate();
      }
    };
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  return (
    <div
      ref={wrapperRef}
      className={`w-full h-full relative overflow-hidden ${textSelect ? 'select-text' : 'select-none'}`}
      style={{
        touchAction: textSelect ? 'auto' : 'none',
        userSelect: textSelect ? 'text' : 'none',
        WebkitUserSelect: textSelect ? 'text' : 'none',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handlePointerCancel}
      onDoubleClick={(e) => e.preventDefault()}
    >
      <Canvas
        frameloop="demand"
        flat
        dpr={canvasDpr}
        onCreated={({ gl }) => {
          glRef.current = gl;
        }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          stencil: false,
          alpha: true,
        }}
        camera={{
          fov: 30,
          near: 0.1,
          far: 100,
          position: [0, 0, 3],
        }}
        style={{
          width: '100%',
          height: '100%',
          background: 'transparent',
          touchAction: textSelect ? 'auto' : 'none',
        }}
      >
        <SceneController
          book={book}
          cache={cache}
          scheduler={scheduler}
          onContextLostChange={setIsContextLost}
          onLowerDpr={handleLowerDpr}
        />
      </Canvas>

      {/* Non-blocking WebGL context lost recovery notice */}
      {isContextLost && (
        <div className="absolute top-4 right-4 z-40 bg-stone-900/90 text-stone-200 text-xs px-3.5 py-1.5 rounded-lg shadow-lg backdrop-blur-sm border border-stone-700/60 flex items-center gap-2 animate-in fade-in duration-200 pointer-events-none">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
          <span>Graphics context lost — restoring...</span>
        </div>
      )}

      {/* Dev-only PerfOverlay shown with ?debug=1 (excluded from production by a build-time check) */}
      {process.env.NODE_ENV !== 'production' && isDebug && (
        <PerfOverlay
          rendererRef={glRef}
          cache={cache}
          scheduler={scheduler}
        />
      )}

      {/* Text selection layer when textSelect mode is active */}
      {textSelect && <TextLayerOverlay book={book} layout={layout} spread={spread} />}

      {/* Hand overlay subscribing to per-frame corner transform */}
      <HandOverlay book={book} />

      {/* Dev flag ?debug=1 red dot positioned at projected corner point */}
      {isDebug && (
        <div
          id="debug-corner-dot"
          className="absolute top-0 left-0 w-2.5 h-2.5 rounded-full bg-red-600 border border-white pointer-events-none z-50 hidden shadow-md"
        />
      )}
    </div>
  );
}

export default BookCanvas;
