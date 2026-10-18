'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { anim, FrameInfo } from '@/lib/book/anim';
import { calculateCameraFit } from '@/lib/book/camera';
import {
  computeHandTransform,
  HandPose,
  HandRenderer,
  HandSide,
  VIEWBOX_H,
  VIEWBOX_W,
} from '@/lib/book/handRenderer';
import { buildLayout } from '@/lib/book/layout';
import { PdfBook } from '@/lib/pdf/loadDocument';
import { useViewStore } from '@/store/viewStore';
import { HandOpen, HandPinch } from './book/hand/poses';

export interface HandOverlayProps {
  book: PdfBook;
}

/**
 * 2D DOM/SVG implementation of the HandRenderer interface.
 * Imperatively controls SVG pose crossfade, bobbing, and corner tracking with 0 React re-renders per frame.
 */
class DomHandRenderer implements HandRenderer {
  private outerEl: HTMLDivElement | null = null;
  private bobEl: HTMLDivElement | null = null;
  private openPoseEl: HTMLDivElement | null = null;
  private pinchPoseEl: HTMLDivElement | null = null;

  private currentSide: HandSide = 'right';
  private currentPose: HandPose = 'open';
  private handWidthPx = 80;

  attach(
    outer: HTMLDivElement | null,
    bob: HTMLDivElement | null,
    openPose: HTMLDivElement | null,
    pinchPose: HTMLDivElement | null
  ) {
    this.outerEl = outer;
    this.bobEl = bob;
    this.openPoseEl = openPose;
    this.pinchPoseEl = pinchPose;
  }

  setHandWidth(widthPx: number) {
    this.handWidthPx = widthPx;
    if (this.outerEl) {
      const heightPx = widthPx * (VIEWBOX_H / VIEWBOX_W);
      this.outerEl.style.width = `${widthPx}px`;
      this.outerEl.style.height = `${heightPx}px`;
    }
  }

  getSide(): HandSide {
    return this.currentSide;
  }

  setSide(side: HandSide): void {
    this.currentSide = side;
  }

  getPose(): HandPose {
    return this.currentPose;
  }

  setPose(pose: HandPose): void {
    this.currentPose = pose;
    if (this.openPoseEl && this.pinchPoseEl) {
      if (pose === 'open') {
        this.openPoseEl.style.opacity = '1';
        this.pinchPoseEl.style.opacity = '0';
      } else {
        this.openPoseEl.style.opacity = '0';
        this.pinchPoseEl.style.opacity = '1';
      }
    }
  }

  setBobbing(bobbing: boolean): void {
    if (this.bobEl) {
      if (bobbing) {
        this.bobEl.classList.add('hand-bob');
      } else {
        this.bobEl.classList.remove('hand-bob');
      }
    }
  }

  update(cornerScreen: { x: number; y: number }, angleDeg: number): void {
    if (!this.outerEl) return;
    const transform = computeHandTransform(
      cornerScreen,
      angleDeg,
      this.currentSide,
      this.handWidthPx
    );
    this.outerEl.style.transform = transform;
  }

  setVisible(visible: boolean): void {
    if (this.outerEl) {
      this.outerEl.style.opacity = visible ? '1' : '0';
    }
  }

  setTransition(transition: string): void {
    if (this.outerEl) {
      this.outerEl.style.transition = transition;
    }
  }
}

export function HandOverlay({ book }: HandOverlayProps) {
  const { spread, mode } = useViewStore();

  const outerRef = useRef<HTMLDivElement>(null);
  const bobRef = useRef<HTMLDivElement>(null);
  const openPoseRef = useRef<HTMLDivElement>(null);
  const pinchPoseRef = useRef<HTMLDivElement>(null);

  const rendererRef = useRef<DomHandRenderer>(new DomHandRenderer());
  const metricsRef = useRef({
    pagePx: 300,
    handWidthPx: 48,
    spineX: 0,
    restRight: { x: 0, y: 0 },
    restLeft: { x: 0, y: 0 },
  });

  const prefersReducedMotionRef = useRef(false);
  const wasAnimatingRef = useRef(false);

  const numPages = book?.numPages ?? 0;
  const layout = useMemo(() => buildLayout(numPages, mode), [numPages, mode]);
  const pageW = book.medianAspect > 0 ? book.medianAspect : 0.75;

  // 1. Attach DOM elements to renderer and preload hand assets
  useEffect(() => {
    rendererRef.current.attach(
      outerRef.current,
      bobRef.current,
      openPoseRef.current,
      pinchPoseRef.current
    );
    if (typeof window !== 'undefined') {
      const img1 = new Image();
      img1.src = '/hand/open.webp';
      const img2 = new Image();
      img2.src = '/hand/pinch.webp';
    }
  }, []);

  // 2. Check prefers-reduced-motion media query
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    prefersReducedMotionRef.current = mediaQuery.matches;

    const handler = (e: MediaQueryListEvent) => {
      prefersReducedMotionRef.current = e.matches;
    };
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  // 3. Compute rest corners and metrics based on canvas dimensions and camera fit
  const updateRestMetrics = useCallback(() => {
    const parent = outerRef.current?.parentElement;
    if (!parent) return;

    const viewportW = parent.clientWidth;
    const viewportH = parent.clientHeight;
    if (viewportW <= 0 || viewportH <= 0) return;

    const fit = calculateCameraFit(pageW, mode, viewportW, viewportH);
    const halfFovRad = ((30 / 2) * Math.PI) / 180;
    const visibleWorldHeight = 2 * fit.distance * Math.tan(halfFovRad);
    const pixelsPerUnit = viewportH / visibleWorldHeight;
    const pagePx = pageW * pixelsPerUnit;

    const spineX = viewportW / 2 + (0 - fit.targetX) * pixelsPerUnit;
    const bottomY = viewportH / 2 + 0.5 * pixelsPerUnit;

    const rightCornerX = viewportW / 2 + (pageW - fit.targetX) * pixelsPerUnit;
    const leftCornerWx = mode === 'single' ? 0 : -pageW;
    const leftCornerX = viewportW / 2 + (leftCornerWx - fit.targetX) * pixelsPerUnit;

    const handWidthPx = Math.max(32, 0.16 * pagePx);

    metricsRef.current = {
      pagePx,
      handWidthPx,
      spineX,
      restRight: { x: rightCornerX, y: bottomY },
      restLeft: { x: leftCornerX, y: bottomY },
    };

    rendererRef.current.setHandWidth(handWidthPx);
  }, [pageW, mode]);

  // 4. Update metrics on mount, resize, and layout changes
  useEffect(() => {
    updateRestMetrics();
    const handleResize = () => {
      updateRestMetrics();
      if (anim.mode === 'idle') {
        const side = rendererRef.current.getSide() ?? 'right';
        const targetPos =
          side === 'left' ? metricsRef.current.restLeft : metricsRef.current.restRight;
        rendererRef.current.setTransition('none');
        rendererRef.current.update(targetPos, 0);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [updateRestMetrics]);

  // 5. Initial rest position and side determination on spread change
  useEffect(() => {
    updateRestMetrics();
    const canGoRight = spread < layout.totalSpreads;
    const canGoLeft = spread > 0;

    let initialSide: HandSide = 'right';
    if (mode === 'single') {
      initialSide = 'right';
    } else if (!canGoRight && canGoLeft) {
      initialSide = 'left';
    } else if (canGoRight && !canGoLeft) {
      initialSide = 'right';
    } else if (!canGoRight && !canGoLeft) {
      initialSide = null;
    }

    if (initialSide === null) {
      rendererRef.current.setVisible(false);
      return;
    }

    rendererRef.current.setSide(initialSide);
    rendererRef.current.setPose('open');
    rendererRef.current.setBobbing(!prefersReducedMotionRef.current);
    rendererRef.current.setTransition('none');

    const restPos =
      initialSide === 'left' ? metricsRef.current.restLeft : metricsRef.current.restRight;
    rendererRef.current.update(restPos, 0);

    // Initial load fade-in
    if (prefersReducedMotionRef.current) {
      rendererRef.current.setVisible(true);
    } else {
      const timer = setTimeout(() => {
        rendererRef.current.setTransition('opacity 300ms ease');
        rendererRef.current.setVisible(true);
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [spread, layout.totalSpreads, mode, updateRestMetrics]);

  // 6. Pointer movement on parent: mouse hover side glide & touch snapping
  useEffect(() => {
    const parent = outerRef.current?.parentElement;
    if (!parent) return;

    const handlePointerMove = (e: PointerEvent) => {
      // Touch does not hover
      if (e.pointerType === 'touch') return;
      if (anim.mode !== 'idle') return;
      // In single mode or reduced motion, hand rests at bottom-right with no glide
      if (mode === 'single' || prefersReducedMotionRef.current) return;

      const canGoRight = spread < layout.totalSpreads;
      const canGoLeft = spread > 0;
      if (!canGoRight || !canGoLeft) return; // Only switch if both turns are possible

      const rect = parent.getBoundingClientRect();
      const relativeX = e.clientX - rect.left;
      const spineX = metricsRef.current.spineX;
      const currentSide = rendererRef.current.getSide();

      const glideTransition = prefersReducedMotionRef.current
        ? 'none'
        : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)';

      if (relativeX < spineX && currentSide !== 'left') {
        // Move to left page
        rendererRef.current.setSide('left');
        rendererRef.current.setTransition(glideTransition);
        rendererRef.current.update(metricsRef.current.restLeft, 0);
      } else if (relativeX >= spineX && currentSide !== 'right') {
        // Move to right page
        rendererRef.current.setSide('right');
        rendererRef.current.setTransition(glideTransition);
        rendererRef.current.update(metricsRef.current.restRight, 0);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const rect = parent.getBoundingClientRect();
      const relativeX = e.clientX - rect.left;
      const spineX = metricsRef.current.spineX;
      const maxSpread =
        mode === 'single' ? Math.max(0, layout.totalSpreads - 1) : layout.totalSpreads;

      const canGoRight = spread < maxSpread;
      const canGoLeft = spread > 0;

      let targetSide: 'left' | 'right' | null = null;
      if (mode === 'single') {
        targetSide =
          relativeX < spineX + 0.2 * metricsRef.current.pagePx && canGoLeft ? 'left' : 'right';
      } else if (relativeX < spineX && canGoLeft) {
        targetSide = 'left';
      } else if (relativeX >= spineX && canGoRight) {
        targetSide = 'right';
      }

      if (targetSide) {
        rendererRef.current.setSide(targetSide);
        // Position hand at touched height along the active page edge
        const edgeX =
          targetSide === 'right' ? metricsRef.current.restRight.x : metricsRef.current.restLeft.x;
        rendererRef.current.update({ x: edgeX, y: e.clientY - rect.top }, 0);

        // Stop bobbing, crossfade to pinch, remove glide transition
        rendererRef.current.setBobbing(false);
        rendererRef.current.setPose('pinch');
        rendererRef.current.setTransition('none');
      }
    };

    const handlePointerUp = () => {
      if (anim.mode === 'idle') {
        rendererRef.current.setPose('open');
        rendererRef.current.setBobbing(!prefersReducedMotionRef.current);
        const side = rendererRef.current.getSide() ?? 'right';
        const targetPos =
          side === 'left' ? metricsRef.current.restLeft : metricsRef.current.restRight;
        rendererRef.current.update(targetPos, 0);
      }
    };

    parent.addEventListener('pointermove', handlePointerMove);
    parent.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      parent.removeEventListener('pointermove', handlePointerMove);
      parent.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [spread, layout.totalSpreads, mode]);

  // 7. Subscribe to anim.onFrame: corner tracking and settle transitions
  useEffect(() => {
    return anim.onFrame((info: FrameInfo) => {
      const renderer = rendererRef.current;

      if (info.mode !== 'idle') {
        wasAnimatingRef.current = true;
        renderer.setSide(info.dir > 0 ? 'right' : 'left');
        renderer.setPose('pinch');
        renderer.setBobbing(false);
        renderer.setTransition('none');
        renderer.update(info.cornerScreen, info.tangentAngleDeg);
      } else if (wasAnimatingRef.current) {
        // Just settled from animation to idle
        wasAnimatingRef.current = false;
        renderer.setPose('open');

        const canGoRight = spread < layout.totalSpreads;
        const canGoLeft = spread > 0;
        const targetSide = mode === 'single' ? 'right' : (canGoRight ? 'right' : canGoLeft ? 'left' : null);

        if (targetSide === null) {
          renderer.setVisible(false);
          return;
        }

        const isReduced = prefersReducedMotionRef.current;
        const targetPos =
          targetSide === 'left' ? metricsRef.current.restLeft : metricsRef.current.restRight;

        if (isReduced) {
          renderer.setSide(targetSide);
          renderer.setTransition('none');
          renderer.update(targetPos, 0);
          renderer.setBobbing(false);
          renderer.setVisible(true);
        } else {
          // Fade out 150ms -> move to new rest corner -> fade in 200ms
          renderer.setTransition('opacity 150ms ease');
          renderer.setVisible(false);

          setTimeout(() => {
            renderer.setSide(targetSide);
            renderer.setTransition('none');
            renderer.update(targetPos, 0);

            setTimeout(() => {
              renderer.setTransition('opacity 200ms ease');
              renderer.setVisible(true);
              renderer.setBobbing(true);
            }, 30);
          }, 150);
        }
      }
    });
  }, [spread, layout.totalSpreads, mode]);

  return (
    <div
      ref={outerRef}
      className="absolute top-0 left-0 z-20 pointer-events-none select-none will-change-transform"
      style={{
        opacity: 0,
        transformOrigin: '0 0',
      }}
      aria-hidden="true"
    >
      {/* Inner wrapper handling compositor-only keyframe bob */}
      <div ref={bobRef} className="w-full h-full relative transition-none">
        {/* Open pose */}
        <div
          ref={openPoseRef}
          className="absolute inset-0 transition-opacity duration-80 ease-out"
          style={{ opacity: 1 }}
        >
          <HandOpen />
        </div>

        {/* Pinch pose */}
        <div
          ref={pinchPoseRef}
          className="absolute inset-0 transition-opacity duration-80 ease-out"
          style={{ opacity: 0 }}
        >
          <HandPinch />
        </div>
      </div>
    </div>
  );
}

export default HandOverlay;
