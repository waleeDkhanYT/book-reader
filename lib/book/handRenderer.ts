/**
 * handRenderer.ts
 * Interface and math for hand overlays and 3D hand renderers.
 */

export type HandSide = 'left' | 'right' | null;
export type HandPose = 'open' | 'pinch';

export const ANCHOR_SVG_X = 40;
export const ANCHOR_SVG_Y = 48;
export const VIEWBOX_W = 200;
export const VIEWBOX_H = 260;

export interface HandRenderer {
  setSide(side: HandSide): void;
  setPose(pose: HandPose): void;
  update(cornerScreen: { x: number; y: number }, angleDeg: number): void;
  setVisible(visible: boolean): void;
}

/**
 * Computes the exact CSS transform for the hand on each frame:
 * translate3d(corner) rotate(angle) scale(sideX, 1) translate(-anchor)
 * where rotation is angle difference times 0.5 clamped to +/-25 deg.
 */
export function computeHandTransform(
  corner: { x: number; y: number },
  angleDeg: number,
  side: HandSide,
  handWidthPx: number
): string {
  const sideX = side === 'left' ? -1 : 1;
  const clampedAngle = Math.max(-25, Math.min(25, angleDeg * 0.5));
  const handHeightPx = handWidthPx * (VIEWBOX_H / VIEWBOX_W);
  const anchorX = (ANCHOR_SVG_X / VIEWBOX_W) * handWidthPx;
  const anchorY = (ANCHOR_SVG_Y / VIEWBOX_H) * handHeightPx;

  return `translate3d(${corner.x}px, ${corner.y}px, 0px) rotate(${clampedAngle}deg) scale(${sideX}, 1) translate(${-anchorX}px, ${-anchorY}px)`;
}
