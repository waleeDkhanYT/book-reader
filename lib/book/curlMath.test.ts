import { describe, expect, it } from 'vitest';
import {
  BEND_POW,
  BEND_RAD,
  bendFor,
  cornerPoint,
  leafPoint,
  SKEW,
} from './curlMath';

describe('curlMath', () => {
  const W = 0.75;

  it('correctly calculates bendFor', () => {
    expect(bendFor(0, W)).toBe(0);
    expect(bendFor(Math.PI, W)).toBe(0);
    const midBend = bendFor(Math.PI / 2, W);
    expect(midBend).toBeCloseTo((BEND_RAD / W) * Math.pow(1.0, BEND_POW), 5);
  });

  // (a) theta=0, bend=0 -> (s, y, 0); theta=PI -> (-s, y, 0)
  it('(a) theta=0, bend=0 -> (s, y, 0); theta=PI -> (-s, y, 0)', () => {
    const s = 0.5;
    const y = -0.2;
    const pt0 = leafPoint(s, y, { theta: 0, dir: 1, bend: 0, skew: SKEW }, W);
    expect(pt0.x).toBeCloseTo(s, 5);
    expect(pt0.y).toBeCloseTo(y, 5);
    expect(pt0.z).toBeCloseTo(0, 5);

    const ptPi = leafPoint(s, y, { theta: Math.PI, dir: 1, bend: 0, skew: SKEW }, W);
    expect(ptPi.x).toBeCloseTo(-s, 5);
    expect(ptPi.y).toBeCloseTo(y, 5);
    expect(ptPi.z).toBeCloseTo(0, 5);
  });

  // (b) arc-length preservation: numerically integrate |dp/ds| over s for random theta/dir/yNorm; equals W within 1e-3
  it('(b) arc-length preservation: numerically integrate |dp/ds| over s equals W within 1e-3', () => {
    const testCases = [
      { theta: 0.3, dir: 1, yNorm: -0.5 },
      { theta: 1.57, dir: 1, yNorm: 0.0 },
      { theta: 2.8, dir: 1, yNorm: 0.5 },
      { theta: 0.7, dir: -1, yNorm: -0.3 },
      { theta: 2.2, dir: -1, yNorm: 0.2 },
    ];

    for (const { theta, dir, yNorm } of testCases) {
      const bend = bendFor(theta, W);
      const params = { theta, dir, bend, skew: SKEW };
      const steps = 1000;
      let totalLength = 0;

      let prev = leafPoint(0, yNorm, params, W);
      for (let i = 1; i <= steps; i++) {
        const s = (i / steps) * W;
        const current = leafPoint(s, yNorm, params, W);
        const dx = current.x - prev.x;
        const dz = current.z - prev.z;
        totalLength += Math.sqrt(dx * dx + dz * dz);
        prev = current;
      }

      expect(Math.abs(totalLength - W)).toBeLessThan(1e-3);
    }
  });

  // (c) the edge angle phi(W) stays within [0, PI] for 1000 random states
  it('(c) the edge angle phi(W) stays within [0, PI] for 1000 random states', () => {
    for (let i = 0; i < 1000; i++) {
      const randomTheta = Math.random() * Math.PI;
      const randomDir = Math.random() > 0.5 ? 1 : -1;
      const randomY = Math.random() - 0.5;
      const randomW = 0.4 + Math.random() * 0.8;
      const bend = bendFor(randomTheta, randomW);

      const pt = leafPoint(randomW, randomY, { theta: randomTheta, dir: randomDir, bend, skew: SKEW }, randomW);
      expect(pt.phi).toBeGreaterThanOrEqual(-1e-6);
      expect(pt.phi).toBeLessThanOrEqual(Math.PI + 1e-6);
    }
  });

  // (d) continuity across the |a| = 1e-4 branch switch
  it('(d) continuity across the |a| = 1e-4 branch switch', () => {
    const s = 0.6;
    const yNorm = -0.5;
    const theta = 1.0;
    const dir = 1;

    // We can test two curvatures very close to the threshold where a = 1e-4
    // Since a = dir * min(bend * (1 + skew * t), roomCap)
    // We can directly construct params where a is just below and just above 1e-4:
    // With t = 1 (yNorm = -0.5), c = bend * (1 + SKEW) = bend * 2.2
    // If bend = 1e-4 / 2.2, a will be right at the boundary
    const bendThreshold = 1e-4 / (1.0 + SKEW * 1.0);
    const eps = 1e-8;

    const ptBelow = leafPoint(s, yNorm, { theta, dir, bend: bendThreshold - eps, skew: SKEW }, W);
    const ptAbove = leafPoint(s, yNorm, { theta, dir, bend: bendThreshold + eps, skew: SKEW }, W);

    expect(Math.abs(ptBelow.x - ptAbove.x)).toBeLessThan(2e-5);
    expect(Math.abs(ptBelow.z - ptAbove.z)).toBeLessThan(2e-5);
    expect(Math.abs(ptBelow.phi - ptAbove.phi)).toBeLessThan(2e-5);
  });

  // (e) forward/backward symmetry: leafPoint(theta, dir=+1) mirrored equals leafPoint(PI - theta, dir=-1) mirrored in x
  it('(e) forward/backward symmetry: leafPoint(theta, dir=+1) mirrored equals leafPoint(PI - theta, dir=-1) mirrored in x', () => {
    const thetas = [0.2, 0.8, 1.57, 2.3, 2.9];
    const yNorms = [-0.5, -0.2, 0.0, 0.4];

    for (const theta of thetas) {
      for (const yNorm of yNorms) {
        const bend = bendFor(theta, W);
        const fwd = leafPoint(W, yNorm, { theta, dir: 1, bend, skew: SKEW }, W);

        // For backward with PI - theta:
        const thetaBwd = Math.PI - theta;
        const bendBwd = bendFor(thetaBwd, W); // bend is symmetric since sin(PI - theta) == sin(theta)
        const bwd = leafPoint(W, yNorm, { theta: thetaBwd, dir: -1, bend: bendBwd, skew: SKEW }, W);

        // Mirrored in x: x_fwd == -x_bwd, z_fwd == z_bwd
        expect(fwd.x).toBeCloseTo(-bwd.x, 5);
        expect(fwd.z).toBeCloseTo(bwd.z, 5);
        expect(fwd.y).toBeCloseTo(bwd.y, 5);
        expect(fwd.phi).toBeCloseTo(Math.PI - bwd.phi, 5);
      }
    }
  });

  it('provides cornerPoint with nearPoint and phi tangent', () => {
    const corner = cornerPoint(Math.PI / 4, 1, W);
    expect(corner.x).toBeDefined();
    expect(corner.y).toBe(-0.5);
    expect(corner.phiCorner).toBe(corner.phi);
    expect(corner.phiNear).toBeDefined();
    expect(corner.nearPoint).toBeDefined();
  });

  it('supports dynamic grabY: top grab bends top more, bottom grab bends bottom more', () => {
    const theta = Math.PI / 3;
    const bend = bendFor(theta, W);

    // Top grab (grabY = 0.5): top point should have higher displacement/bend than bottom
    const topGrabTop = leafPoint(W, 0.5, { theta, dir: 1, bend, skew: SKEW, grabY: 0.5 }, W);
    const topGrabBtm = leafPoint(W, -0.5, { theta, dir: 1, bend, skew: SKEW, grabY: 0.5 }, W);
    // At top grab, the top edge curls more, so phi(top) > phi(btm)
    expect(topGrabTop.phi).toBeGreaterThan(topGrabBtm.phi);

    // Bottom grab (grabY = -0.5): bottom edge curls more
    const btmGrabTop = leafPoint(W, 0.5, { theta, dir: 1, bend, skew: SKEW, grabY: -0.5 }, W);
    const btmGrabBtm = leafPoint(W, -0.5, { theta, dir: 1, bend, skew: SKEW, grabY: -0.5 }, W);
    expect(btmGrabBtm.phi).toBeGreaterThan(btmGrabTop.phi);

    // cornerPoint with custom grabY
    const customCorner = cornerPoint(theta, 1, W, 0.3);
    expect(customCorner.y).toBeCloseTo(0.3, 5);
    expect(customCorner.phiCorner).toBeDefined();
  });
});
