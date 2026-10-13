'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { leafFragmentShader, leafVertexShader } from '@/lib/book/shaders';
import { TextureCache } from '@/lib/pdf/textureCache';

export interface LeafProps {
  leafIndex: number;
  pageW: number;
  spread: number;
  frontPage: number | null;
  backPage: number | null;
  cache: TextureCache;
  registerMaterial?: (leafIndex: number, mat: THREE.ShaderMaterial | null) => void;
  backEndpaperTexture?: THREE.CanvasTexture | null;
}

export function Leaf({
  leafIndex,
  pageW,
  spread,
  frontPage,
  backPage,
  cache,
  registerMaterial,
  backEndpaperTexture,
}: LeafProps) {
  const { invalidate } = useThree();

  // Compute rest theta and Z stack position
  const isTurned = leafIndex < spread;
  const restTheta = isTurned ? Math.PI : 0;
  const rank = isTurned ? spread - 1 - leafIndex : leafIndex - spread;
  const zPos = -rank * 0.001;

  // Geometry: PlaneGeometry(W, 1, 48, 16) translated by +W/2 along X
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(pageW, 1.0, 48, 16);
    geo.translate(pageW / 2, 0, 0);
    return geo;
  }, [pageW]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  // ShaderMaterial uniforms initial map
  const placeholder = useMemo(() => cache.getPlaceholder(), [cache]);
  const defaultBack = useMemo(
    () => backEndpaperTexture || placeholder,
    [backEndpaperTexture, placeholder]
  );

  const uniforms = useMemo(
    () => ({
      uW: { value: pageW },
      uTheta: { value: restTheta },
      uBend: { value: 0.0 },
      uSkew: { value: 0.0 },
      uDir: { value: 1.0 },
      uFront: { value: placeholder },
      uBack: { value: defaultBack },
      uShade: { value: 0.0 },
      uShadow: { value: 0.0 },
      uEdgeX: { value: 0.0 },
      uTurnTheta: { value: 0.0 },
      uGrabY: { value: -0.5 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const materialRef = useRef<THREE.ShaderMaterial>(null);

  // Register material with SceneController for per-frame animation uniforms
  useEffect(() => {
    const mat = materialRef.current;
    if (mat && registerMaterial) {
      registerMaterial(leafIndex, mat);
      return () => {
        registerMaterial(leafIndex, null);
      };
    }
  }, [leafIndex, registerMaterial]);

  // Update static rest uniforms when spread or pageW changes
  useEffect(() => {
    const mat = materialRef.current;
    if (!mat) return;
    mat.uniforms.uW.value = pageW;
    mat.uniforms.uTheta.value = restTheta;
    mat.uniforms.uBend.value = 0.0;
    mat.uniforms.uShade.value = 0.0;
    mat.uniforms.uShadow.value = 0.0;
    invalidate();
  }, [pageW, restTheta, invalidate]);

  // Texture wiring: subscribe to front page
  useEffect(() => {
    const mat = materialRef.current;
    if (!mat) return;

    if (frontPage === null) {
      mat.uniforms.uFront.value = placeholder;
      invalidate();
      return;
    }

    const currentEntry = cache.get(frontPage);
    mat.uniforms.uFront.value = currentEntry ? currentEntry.texture : placeholder;
    invalidate();

    const unsubscribe = cache.subscribe(frontPage, (entry) => {
      if (materialRef.current) {
        materialRef.current.uniforms.uFront.value = entry ? entry.texture : placeholder;
        invalidate();
      }
    });

    return () => {
      unsubscribe();
    };
  }, [frontPage, cache, placeholder, invalidate]);

  // Texture wiring: subscribe to back page
  useEffect(() => {
    const mat = materialRef.current;
    if (!mat) return;

    const fallback = backEndpaperTexture || placeholder;

    if (backPage === null) {
      mat.uniforms.uBack.value = fallback;
      invalidate();
      return;
    }

    const currentEntry = cache.get(backPage);
    mat.uniforms.uBack.value = currentEntry ? currentEntry.texture : fallback;
    invalidate();

    const unsubscribe = cache.subscribe(backPage, (entry) => {
      if (materialRef.current) {
        materialRef.current.uniforms.uBack.value = entry ? entry.texture : fallback;
        invalidate();
      }
    });

    return () => {
      unsubscribe();
    };
  }, [backPage, cache, placeholder, backEndpaperTexture, invalidate]);

  return (
    <mesh geometry={geometry} position={[0, 0, zPos]}>
      <shaderMaterial
        ref={(mat) => {
          materialRef.current = mat;
          if (registerMaterial) {
            registerMaterial(leafIndex, mat);
          }
        }}
        attach="material"
        vertexShader={leafVertexShader}
        fragmentShader={leafFragmentShader}
        side={THREE.DoubleSide}
        toneMapped={false}
        depthWrite={true}
        uniforms={uniforms}
      />
    </mesh>
  );
}
