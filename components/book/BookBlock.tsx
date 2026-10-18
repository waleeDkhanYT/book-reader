'use client';

import * as THREE from 'three';
import { LayoutMode } from '@/lib/book/layout';

export interface BookBlockProps {
  pageW: number;
  spread: number;
  totalSpreads: number;
  mode: LayoutMode;
  frontEndpaperTexture?: THREE.CanvasTexture | null;
  backEndpaperTexture?: THREE.CanvasTexture | null;
}

const MIN_THICKNESS = 0.004;
const MAX_THICKNESS = 0.04;
const COVER_OVERHANG = 0.02; // 0.02 larger than pages
const COVER_THICKNESS = 0.006;

export function BookBlock({
  pageW,
  spread,
  totalSpreads,
  mode,
  frontEndpaperTexture,
  backEndpaperTexture,
}: BookBlockProps) {
  const L = Math.max(1, totalSpreads);
  const s = Math.max(0, Math.min(spread, L));

  // Dynamic stack thicknesses clamped between 0.004 and 0.04
  const tLeft = MIN_THICKNESS + (s / L) * (MAX_THICKNESS - MIN_THICKNESS);
  const tRight = MIN_THICKNESS + ((L - s) / L) * (MAX_THICKNESS - MIN_THICKNESS);

  // Endpaper planes are only visible when at the start / end of the book
  const showFrontEndpaper = mode === 'spread' ? s <= 1 : s === 0;
  const showBackEndpaper = s >= L - 1;

  return (
    <group>
      {/* Left Stack (Spread mode only) */}
      {mode === 'spread' && (
        <>
          {/* Left Page-Stack Box */}
          <mesh position={[-pageW / 2, 0, -0.005 - tLeft / 2]}>
            <boxGeometry args={[pageW, 1.0, tLeft]} />
            <meshBasicMaterial color="#E8E4DC" toneMapped={false} />
          </mesh>

          {/* Front Endpaper Plane (fills the empty space on left side at start) */}
          {frontEndpaperTexture && showFrontEndpaper && (
            <mesh position={[-pageW / 2, 0, -0.0048]}>
              <planeGeometry args={[pageW, 1.0]} />
              <meshBasicMaterial map={frontEndpaperTexture} toneMapped={false} />
            </mesh>
          )}

          {/* Left Cover Board */}
          <mesh
            position={[-(pageW + COVER_OVERHANG) / 2, 0, -0.005 - tLeft - COVER_THICKNESS / 2]}
          >
            <boxGeometry args={[pageW + COVER_OVERHANG, 1.0 + COVER_OVERHANG, COVER_THICKNESS]} />
            <meshBasicMaterial color="#241E1B" toneMapped={false} />
          </mesh>
        </>
      )}

      {/* Right Page-Stack Box */}
      <mesh position={[pageW / 2, 0, -0.005 - tRight / 2]}>
        <boxGeometry args={[pageW, 1.0, tRight]} />
        <meshBasicMaterial color="#E8E4DC" toneMapped={false} />
      </mesh>

      {/* Back Endpaper Plane (fills the empty space on right side at the end of the book) */}
      {backEndpaperTexture && showBackEndpaper && (
        <mesh position={[pageW / 2, 0, -0.0048]}>
          <planeGeometry args={[pageW, 1.0]} />
          <meshBasicMaterial map={backEndpaperTexture} toneMapped={false} />
        </mesh>
      )}

      {/* Right Cover Board */}
      <mesh position={[(pageW + COVER_OVERHANG) / 2, 0, -0.005 - tRight - COVER_THICKNESS / 2]}>
        <boxGeometry args={[pageW + COVER_OVERHANG, 1.0 + COVER_OVERHANG, COVER_THICKNESS]} />
        <meshBasicMaterial color="#241E1B" toneMapped={false} />
      </mesh>

      {/* Spine backing connector (Spread mode only) */}
      {mode === 'spread' && (
        <mesh
          position={[0, 0, -0.005 - Math.max(tLeft, tRight) - COVER_THICKNESS / 2]}
        >
          <boxGeometry args={[COVER_OVERHANG * 1.5, 1.0 + COVER_OVERHANG, COVER_THICKNESS]} />
          <meshBasicMaterial color="#241E1B" toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

export default BookBlock;
