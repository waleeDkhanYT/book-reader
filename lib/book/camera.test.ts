import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { calculateCameraFit, getPagePixelWidth, worldToScreen } from './camera';

describe('Camera fitting and projections', () => {
  it('calculates camera fit for spread mode', () => {
    // 1600 x 900 desktop viewport, page aspect 0.75 (so 2W = 1.5)
    const fit = calculateCameraFit(0.75, 'spread', 1600, 900);

    expect(fit.targetX).toBe(0);
    expect(fit.distance).toBeGreaterThan(1.5);
  });

  it('calculates camera fit for single mode (centers on W/2)', () => {
    const fit = calculateCameraFit(0.75, 'single', 400, 800);

    expect(fit.targetX).toBe(0.75 / 2); // W / 2
    expect(fit.distance).toBeGreaterThan(1.0);
  });

  it('projects world coordinates to screen pixel coordinates accurately', () => {
    const camera = new THREE.PerspectiveCamera(30, 1600 / 900, 0.1, 100);
    camera.position.set(0, 0, 3);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    const origin = new THREE.Vector3(0, 0, 0);
    const screen = worldToScreen(origin, camera, { width: 1600, height: 900 });

    expect(screen.x).toBeCloseTo(800);
    expect(screen.y).toBeCloseTo(450);
  });

  it('computes rendered pixel width of a page', () => {
    const camera = new THREE.PerspectiveCamera(30, 1600 / 900, 0.1, 100);
    camera.position.set(0, 0, 3);
    camera.updateMatrixWorld();

    const pagePx = getPagePixelWidth(camera, 0.75, 900);
    expect(pagePx).toBeGreaterThan(100);
    expect(pagePx).toBeLessThan(1000);
  });

  it('scales camera distance closer when zoomed in', () => {
    const baseFit = calculateCameraFit(0.75, 'spread', 1600, 900, 1.0);
    const zoomedFit = calculateCameraFit(0.75, 'spread', 1600, 900, 1.5);

    expect(zoomedFit.distance).toBeCloseTo(baseFit.distance / 1.5, 4);
    expect(zoomedFit.targetX).toBe(baseFit.targetX);
  });
});
