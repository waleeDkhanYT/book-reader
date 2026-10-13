import { beforeEach, describe, expect, it, vi } from 'vitest';
import { anim } from './anim';

describe('anim', () => {
  beforeEach(() => {
    anim.cancel();
    anim.setOnCommit(null);
  });

  it('starts pointer and respects 4px deadzone', () => {
    anim.startPointer(0, 1, 100, 100, 1);
    expect(anim.mode).toBe('idle');

    // Move 2px (within deadzone)
    const movedSmall = anim.updatePointer(102, 100, 300);
    expect(movedSmall).toBe(false);
    expect(anim.mode).toBe('idle');

    // Move past deadzone (>= 4px)
    const movedPast = anim.updatePointer(105, 100, 300);
    expect(movedPast).toBe(true);
    expect(anim.mode).toBe('dragging');
  });

  it('detects click when released within deadzone', () => {
    anim.startPointer(0, 1, 100, 100, 1);
    anim.updatePointer(101, 100, 300);
    const release = anim.releasePointer();
    expect(release.isClick).toBe(true);
    expect(anim.mode).toBe('idle');
  });

  it('computes forward drag angle correctly', () => {
    const pagePx = 200;
    anim.startPointer(0, 1, 300, 200, 1);
    // Drag 100px leftwards
    anim.updatePointer(200, 200, pagePx);
    // dx = -100
    // theta = clamp(0 - (-100 / (1.8 * 200)) * PI, 0, PI) = (100 / 360) * PI
    const expectedTheta = (100 / 360) * Math.PI;
    expect(anim.theta).toBeCloseTo(expectedTheta, 3);
  });

  it('settles forward drag past halfway to completion', () => {
    const pagePx = 200;
    anim.startPointer(0, 1, 300, 200, 1);
    // Drag past halfway (e.g. 250px leftwards)
    anim.updatePointer(50, 200, pagePx);
    expect(anim.theta).toBeGreaterThan(Math.PI * 0.5);

    const release = anim.releasePointer();
    expect(release.isClick).toBe(false);
    expect(anim.mode).toBe('settling');
    expect(anim.target).toBe(Math.PI); // completion target for forward
  });

  it('settles forward drag before halfway back to start when not flung', () => {
    const pagePx = 200;
    anim.startPointer(0, 1, 300, 200, 1);
    // Drag only 20px leftwards
    anim.updatePointer(280, 200, pagePx);
    anim.thetaVel = 0; // zero fling

    anim.releasePointer();
    expect(anim.mode).toBe('settling');
    expect(anim.target).toBe(0); // return to rest for forward
  });

  it('completes on fast fling even before halfway', () => {
    const pagePx = 200;
    anim.startPointer(0, 1, 300, 200, 1);
    anim.updatePointer(280, 200, pagePx);
    anim.thetaVel = 5.0; // high fling toward completion

    anim.releasePointer();
    expect(anim.mode).toBe('settling');
    expect(anim.target).toBe(Math.PI);
  });

  it('executes autoFlip and notifies commit callback upon settling', () => {
    const commitMock = vi.fn();
    anim.setOnCommit(commitMock);

    anim.autoFlip(0, 1);
    expect(anim.mode).toBe('auto');
    expect(anim.thetaVel).toBe(4.0);

    // Step until settled
    let settled = false;
    for (let i = 0; i < 100; i++) {
      settled = anim.step(1 / 60);
      if (settled) break;
    }

    expect(settled).toBe(true);
    expect(anim.mode).toBe('idle');
    expect(commitMock).toHaveBeenCalledWith(1, 0);
  });

  it('queues a flip if autoFlip is called while already animating', () => {
    anim.autoFlip(0, 1);
    expect(anim.mode).toBe('auto');

    // Queue another flip
    anim.autoFlip(1, 1);
    expect(anim.queuedFlip).toBe(1);
  });

  it('settles cleanly with zero overshoot when reducedMotion is enabled', () => {
    anim.reducedMotion = true;
    anim.autoFlip(0, 1);

    expect(anim.mode).toBe('auto');
    expect(anim.thetaVel).toBe(0.5);

    let maxTheta = 0;
    let settled = false;
    for (let i = 0; i < 60; i++) {
      settled = anim.step(1 / 60);
      maxTheta = Math.max(maxTheta, anim.theta);
      if (settled) break;
    }

    expect(settled).toBe(true);
    expect(maxTheta).toBeLessThanOrEqual(Math.PI); // Zero overshoot!
    expect(anim.theta).toBeCloseTo(Math.PI, 3);
    anim.reducedMotion = false;
  });

  it('stores and tracks dynamic grabY on pointer start and autoFlip', () => {
    anim.startPointer(0, 1, 100, 100, 1, 0.25);
    expect(anim.grabY).toBeCloseTo(0.25, 2);

    anim.cancel();
    expect(anim.grabY).toBe(-0.5);

    anim.autoFlip(0, 1, 0.4);
    expect(anim.grabY).toBeCloseTo(0.4, 2);
  });
});
