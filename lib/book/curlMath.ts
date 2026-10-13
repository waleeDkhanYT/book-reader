/**
 * curlMath.ts
 * Pure mathematical model of the inextensible page curl.
 * Mirrors the exact GLSL formulas in leafVertexShader without any THREE imports.
 */

export const BEND_RAD = 0.9;
export const SKEW = 1.2;
export const BEND_POW = 0.6;

/**
 * Computes curvature bend intensity for a given angle theta and page width W.
 * Zero at rest (theta = 0 or PI), maximum mid-turn (theta = PI/2).
 */
export function bendFor(theta: number, W: number): number {
  if (W <= 0 || theta <= 0 || theta >= Math.PI) return 0;
  const sinVal = Math.max(Math.sin(theta), 0);
  return (BEND_RAD / W) * Math.pow(sinVal, BEND_POW);
}

export interface LeafPointParams {
  theta: number;
  dir: number;
  bend: number;
  skew: number;
  grabY?: number;
}

export interface LeafPointResult {
  x: number;
  y: number;
  z: number;
  phi: number;
}

/**
 * Computes 3D position and tangent angle phi for any point (s, yNorm) on a leaf.
 * - s: distance along page from spine, in [0, W].
 * - yNorm: vertical position, in [-0.5, 0.5].
 * - grabY: touch/grab height on the leaf in [-0.5, 0.5] (defaults to -0.5 bottom).
 */
export function leafPoint(
  s: number,
  yNorm: number,
  { theta, dir, bend, skew, grabY = -0.5 }: LeafPointParams,
  W: number
): LeafPointResult {
  const effectiveW = W > 0 ? W : 1.0;
  // Dynamic skew: when grabY = -0.5, t = 0.5 - yNorm (bottom bends most).
  // When grabY = +0.5, t = 0.5 + yNorm (top bends most).
  const effectiveGrabY = Math.max(-0.5, Math.min(0.5, grabY));
  const t = Math.min(Math.max(0.5 + 2.0 * effectiveGrabY * yNorm, 0.0), 1.0);

  // Curvature c (1/unit); row near grab point bends most
  let c = bend * (1.0 + skew * t);
  const room = dir > 0 ? Math.PI - theta : theta;
  const roomCap = Math.max(room - 0.02, 0.0) / effectiveW;
  c = Math.min(c, roomCap);

  const a = dir * c; // signed curvature
  const phi0 = theta;
  let x: number;
  let z: number;

  if (Math.abs(a) < 1e-4) {
    x = s * Math.cos(phi0);
    z = s * Math.sin(phi0);
  } else {
    x = (Math.sin(phi0 + a * s) - Math.sin(phi0)) / a;
    z = (Math.cos(phi0) - Math.cos(phi0 + a * s)) / a;
  }

  const phi = phi0 + a * s;
  return { x, y: yNorm, z, phi };
}

export interface CornerPointResult extends LeafPointResult {
  phiCorner: number;
  phiNear: number;
  nearPoint: LeafPointResult;
}

/**
 * Computes the 3D position and tangent angles of the grab point (s = W, y = grabY),
 * where the user's hand / grab indicator sits.
 */
export function cornerPoint(
  theta: number,
  dir: number,
  W: number,
  grabY: number = -0.5
): CornerPointResult {
  const bend = bendFor(theta, W);
  const effectiveGrabY = Math.max(-0.5, Math.min(0.5, grabY));
  const params: LeafPointParams = { theta, dir, bend, skew: SKEW, grabY: effectiveGrabY };
  const corner = leafPoint(W, effectiveGrabY, params, W);
  const nearPoint = leafPoint(Math.max(0, W - 0.02), effectiveGrabY, params, W);

  return {
    ...corner,
    phiCorner: corner.phi,
    phiNear: nearPoint.phi,
    nearPoint,
  };
}
