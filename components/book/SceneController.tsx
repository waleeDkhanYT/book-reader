'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { anim } from '@/lib/book/anim';
import { calculateCameraFit, worldToScreen } from '@/lib/book/camera';
import { bendFor, cornerPoint, SKEW } from '@/lib/book/curlMath';
import { buildLayout, leafPages, pagesNeeded, visibleLeaves } from '@/lib/book/layout';
import { PdfBook } from '@/lib/pdf/loadDocument';
import { Scheduler } from '@/lib/pdf/scheduler';
import { TextureCache } from '@/lib/pdf/textureCache';
import { useBookStore } from '@/store/bookStore';
import { useViewStore } from '@/store/viewStore';
import { BookBlock } from './BookBlock';
import { Leaf } from './Leaf';

export interface PerfMetrics {
  currentFps: number;
  lastP50: number;
  lastP95: number;
}

export const perfMetrics: PerfMetrics = {
  currentFps: 60,
  lastP50: 0,
  lastP95: 0,
};

export interface SceneControllerProps {
  book: PdfBook;
  cache: TextureCache;
  scheduler: Scheduler;
  onContextLostChange?: (lost: boolean) => void;
  onLowerDpr?: () => void;
}

export function SceneController({
  book,
  cache,
  scheduler,
  onContextLostChange,
  onLowerDpr,
}: SceneControllerProps) {
  const { get, gl, size, invalidate } = useThree();
  const { spread, mode, zoom } = useViewStore();

  const pageW = book.medianAspect > 0 ? book.medianAspect : 0.75;
  const layout = useMemo(() => buildLayout(book.numPages, mode), [book.numPages, mode]);

  const fileName = useBookStore((s) => s.fileName);
  const docTitle = fileName || 'PDF Document';

  const frontEndpaperTexture = useMemo(() => {
    return cache.getFrontEndpaperTexture({
      title: docTitle,
      numPages: book.numPages,
      aspect: pageW,
    });
  }, [cache, docTitle, book.numPages, pageW]);

  const backEndpaperTexture = useMemo(() => {
    return cache.getBackEndpaperTexture({
      title: docTitle,
      numPages: book.numPages,
      aspect: pageW,
    });
  }, [cache, docTitle, book.numPages, pageW]);

  // Registry for active leaf materials to update per-frame uniforms imperatively
  const leafMaterialsRef = useRef<Map<number, THREE.ShaderMaterial>>(new Map());
  const registerMaterial = useCallback((leafIndex: number, mat: THREE.ShaderMaterial | null) => {
    if (mat) {
      leafMaterialsRef.current.set(leafIndex, mat);
    } else {
      leafMaterialsRef.current.delete(leafIndex);
    }
  }, []);

  // Adaptive quality tracking: p95 frame time across turns
  const turnTimesRef = useRef<number[]>([]);
  const consecutiveSlowTurnsRef = useRef(0);
  const wasAnimatingRef = useRef(false);
  const adaptiveDprActiveRef = useRef(false);

  // FPS calculation refs for PerfOverlay
  const frameCountRef = useRef(0);
  const lastFpsTimeRef = useRef(0);

  // Debug red dot element reference for ?debug=1 verification
  const debugDotEl = useRef<HTMLElement | null>(null);
  useEffect(() => {
    debugDotEl.current = document.getElementById('debug-corner-dot');
  }, []);

  // WebGL context lost / restored handling
  useEffect(() => {
    const canvasEl = gl.domElement;
    if (!canvasEl) return;

    const handleContextLost = (e: Event) => {
      e.preventDefault(); // Required to allow WebGL context recovery
      onContextLostChange?.(true);
    };

    const handleContextRestored = () => {
      onContextLostChange?.(false);
      cache.markAllNeedsUpdate();
      invalidate();
    };

    canvasEl.addEventListener('webglcontextlost', handleContextLost);
    canvasEl.addEventListener('webglcontextrestored', handleContextRestored);

    return () => {
      canvasEl.removeEventListener('webglcontextlost', handleContextLost);
      canvasEl.removeEventListener('webglcontextrestored', handleContextRestored);
    };
  }, [gl, cache, invalidate, onContextLostChange]);

  // 1. Initialize TextureCache with gl renderer
  useEffect(() => {
    cache.init(gl);
  }, [cache, gl]);

  // 2. Adjust PerspectiveCamera to fit the book + margin straight-on, scaled by zoom
  useEffect(() => {
    const camera = get().camera;
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = 30;
      const fit = calculateCameraFit(pageW, mode, size.width, size.height, zoom);
      camera.position.set(fit.targetX, 0, fit.distance);
      camera.lookAt(fit.targetX, 0, 0);
      camera.updateProjectionMatrix();
      invalidate();
    }
  }, [get, size.width, size.height, pageW, mode, zoom, invalidate]);

  // 3. Update scheduler window and pin visible and near pages on spread change
  useEffect(() => {
    const needed = pagesNeeded(layout, spread);
    cache.setPinned(Array.from(new Set([...needed.visible, ...needed.near])));
    scheduler.setWindow(needed);
    invalidate();
  }, [layout, spread, cache, scheduler, invalidate]);

  // 4. Per-frame loop for active page turns
  useFrame((state, delta) => {
    // Continuous FPS calculation
    frameCountRef.current++;
    const now = performance.now();
    if (lastFpsTimeRef.current === 0) {
      lastFpsTimeRef.current = now;
    }
    if (now - lastFpsTimeRef.current >= 400) {
      perfMetrics.currentFps = Math.round(
        (frameCountRef.current * 1000) / Math.max(1, now - lastFpsTimeRef.current)
      );
      frameCountRef.current = 0;
      lastFpsTimeRef.current = now;
    }

    if (anim.mode !== 'idle') {
      wasAnimatingRef.current = true;
      const frameMs = delta * 1000;
      if (frameMs < 200) {
        turnTimesRef.current.push(frameMs);
      }

      // Step physical spring if settling or in auto flip
      const settled = anim.step(delta);

      const theta = anim.theta;
      const dir = anim.dir;
      const turningLeafIndex = anim.leafIndex;
      const grabY = anim.grabY;

      // Uniforms on the turning leaf
      const turningMat = leafMaterialsRef.current.get(turningLeafIndex);
      if (turningMat) {
        turningMat.uniforms.uTheta.value = theta;
        turningMat.uniforms.uBend.value = bendFor(theta, pageW);
        turningMat.uniforms.uSkew.value = SKEW;
        turningMat.uniforms.uDir.value = dir;
        turningMat.uniforms.uGrabY.value = grabY;
        turningMat.uniforms.uShade.value = 1.0;
        turningMat.uniforms.uShadow.value = 0.0;
        turningMat.polygonOffset = true;
        turningMat.polygonOffsetFactor = -1;
        turningMat.polygonOffsetUnits = -1;
      }

      // Compute corner point and cast shadow parameters
      const corner = cornerPoint(theta, dir, pageW, grabY);
      const shadowIntensity = 0.35 * Math.sin(theta);

      // Uniforms on all other window leaves (cast shadow & edge detection)
      for (const [leafIdx, mat] of leafMaterialsRef.current.entries()) {
        if (leafIdx !== turningLeafIndex) {
          mat.uniforms.uShadow.value = shadowIntensity;
          mat.uniforms.uTurnTheta.value = theta;
          mat.uniforms.uEdgeX.value = corner.x;
          mat.uniforms.uShade.value = 0.0;
          mat.uniforms.uBend.value = 0.0;
          mat.polygonOffset = false;
        }
      }

      // Project 3D corner and near point to screen space
      const corner3D = new THREE.Vector3(corner.x, corner.y, corner.z);
      const near3D = new THREE.Vector3(corner.nearPoint.x, corner.nearPoint.y, corner.nearPoint.z);
      const cornerScreen = worldToScreen(corner3D, state.camera, state.size);
      const nearScreen = worldToScreen(near3D, state.camera, state.size);
      const dx = cornerScreen.x - nearScreen.x;
      const dy = cornerScreen.y - nearScreen.y;
      const tangentAngleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

      // Broadcast frame info to subscribers (HandOverlay)
      anim.notifyFrame({
        cornerScreen,
        tangentAngleDeg,
        mode: anim.mode,
        dir,
        theta,
        leafIndex: turningLeafIndex,
        grabY,
      });

      // Update dev red dot if ?debug=1
      if (debugDotEl.current) {
        debugDotEl.current.style.display = 'block';
        debugDotEl.current.style.transform = `translate3d(${cornerScreen.x - 4}px, ${cornerScreen.y - 4}px, 0)`;
      }

      scheduler.setAnimating(true);
      if (!settled) {
        invalidate();
      }
    } else {
      // Settle check: evaluate adaptive quality and record metrics on turn completion
      if (wasAnimatingRef.current) {
        wasAnimatingRef.current = false;
        const times = turnTimesRef.current;
        turnTimesRef.current = [];

        if (times.length > 0) {
          const sorted = [...times].sort((a, b) => a - b);
          const p50Idx = Math.floor(0.5 * (sorted.length - 1));
          const p95Idx = Math.min(
            sorted.length - 1,
            Math.floor(0.95 * (sorted.length - 1))
          );
          perfMetrics.lastP50 = sorted[p50Idx];
          perfMetrics.lastP95 = sorted[p95Idx];
          const p95 = sorted[p95Idx];

          if (times.length >= 3 && !adaptiveDprActiveRef.current) {
            if (p95 > 24) {
              consecutiveSlowTurnsRef.current += 1;
              if (consecutiveSlowTurnsRef.current >= 3) {
                adaptiveDprActiveRef.current = true;
                gl.setPixelRatio(1);
                gl.setSize(size.width, size.height, false);
                onLowerDpr?.();
                invalidate();
              }
            } else {
              consecutiveSlowTurnsRef.current = 0;
            }
          }
        }
      }

      // Idle state: reset uniforms to rest
      for (const [, mat] of leafMaterialsRef.current.entries()) {
        mat.uniforms.uBend.value = 0.0;
        mat.uniforms.uShade.value = 0.0;
        mat.uniforms.uShadow.value = 0.0;
        mat.polygonOffset = false;
      }
      if (debugDotEl.current) {
        debugDotEl.current.style.display = 'none';
      }
      scheduler.setAnimating(false);
    }
  });

  // 5. Compute active visible leaves to render in current window
  const activeLeafIndices = useMemo(
    () => visibleLeaves(layout, spread),
    [layout, spread]
  );

  return (
    <group>
      {/* Dynamic 3D Book Block (Page stack boxes + dark cover boards + endpapers) */}
      <BookBlock
        pageW={pageW}
        spread={spread}
        totalSpreads={layout.totalSpreads}
        mode={layout.mode}
        frontEndpaperTexture={frontEndpaperTexture}
        backEndpaperTexture={backEndpaperTexture}
      />

      {/* Visible Leaves (at most 4 rendered at any time) */}
      {activeLeafIndices.map((leafIndex) => {
        const { front, back } = leafPages(layout, leafIndex);
        return (
          <Leaf
            key={`${layout.mode}-${leafIndex}`}
            leafIndex={leafIndex}
            pageW={pageW}
            spread={spread}
            frontPage={front}
            backPage={back}
            cache={cache}
            registerMaterial={registerMaterial}
            backEndpaperTexture={backEndpaperTexture}
          />
        );
      })}
    </group>
  );
}
