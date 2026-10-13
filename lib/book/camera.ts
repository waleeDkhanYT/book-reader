import * as THREE from 'three';
import { LayoutMode } from './layout';

export const CAMERA_FOV = 30; // degrees
export const BOOK_MARGIN = 0.02; // 2% margin (reduced from 6% to naturally increase page size)

export interface CameraFit {
  distance: number;
  targetX: number;
}

export interface ScreenSize {
  width: number;
  height: number;
}

/**
 * Calculates straight-on camera distance and target X so the full book
 * fits the viewport in both width and height, scaled by zoom factor.
 * Page height = 1, page width = aspect (medianAspect).
 */
export function calculateCameraFit(
  pageAspect: number,
  mode: LayoutMode,
  viewportW: number,
  viewportH: number,
  zoom = 1.0
): CameraFit {
  const safeW = Math.max(1, viewportW);
  const safeH = Math.max(1, viewportH);
  const viewportAspect = safeW / safeH;

  const pageW = pageAspect > 0 ? pageAspect : 0.75;
  const bookW = mode === 'spread' ? 2 * pageW : pageW;
  const bookH = 1.0;

  const reqW = bookW * (1 + BOOK_MARGIN);
  const reqH = bookH * (1 + BOOK_MARGIN);

  const halfFovRad = ((CAMERA_FOV / 2) * Math.PI) / 180;
  const tanHalfFov = Math.tan(halfFovRad);

  const distForHeight = reqH / (2 * tanHalfFov);
  const distForWidth = reqW / (2 * tanHalfFov * viewportAspect);

  const baseDistance = Math.max(distForHeight, distForWidth);
  const safeZoom = Math.max(0.5, Math.min(3.0, zoom));
  const distance = baseDistance / safeZoom;
  const targetX = mode === 'single' ? pageW / 2 : 0;

  return { distance, targetX };
}

/**
 * Projects a 3D world position to 2D CSS screen pixel coordinates.
 */
export function worldToScreen(
  worldPos: THREE.Vector3,
  camera: THREE.Camera,
  sizePx: ScreenSize
): { x: number; y: number } {
  const temp = worldPos.clone().project(camera);
  const x = ((temp.x + 1) / 2) * sizePx.width;
  const y = ((-temp.y + 1) / 2) * sizePx.height;
  return { x, y };
}

/**
 * Computes the rendered pixel width of one page (width = pageW) on screen.
 */
export function getPagePixelWidth(
  camera: THREE.PerspectiveCamera,
  pageW: number,
  viewportH: number
): number {
  const halfFovRad = ((camera.fov / 2) * Math.PI) / 180;
  const visibleWorldHeight = 2 * camera.position.z * Math.tan(halfFovRad);
  if (visibleWorldHeight <= 0) return 0;

  const pixelsPerUnit = viewportH / visibleWorldHeight;
  return pageW * pixelsPerUnit;
}
