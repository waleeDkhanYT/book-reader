import { describe, expect, it } from 'vitest';
import { isSettled, stepSpring } from './spring';

describe('spring', () => {
  it('converges to target from displaced position at rest', () => {
    let state = { x: 0, v: 0 };
    const target = Math.PI;

    // Simulate for 1 second at 60fps
    for (let i = 0; i < 60; i++) {
      state = stepSpring(state, target, 1 / 60);
    }

    expect(isSettled(state, target)).toBe(true);
    expect(state.x).toBeCloseTo(target, 2);
    expect(Math.abs(state.v)).toBeLessThan(0.01);
  });

  it('handles initial velocity impulse', () => {
    let state = { x: 0, v: 4.0 };
    const target = Math.PI;

    for (let i = 0; i < 90; i++) {
      state = stepSpring(state, target, 1 / 60);
    }

    expect(isSettled(state, target)).toBe(true);
    expect(state.x).toBeCloseTo(target, 2);
  });

  it('clamps dt and substeps without exploding even on large frame drops', () => {
    let state = { x: 0, v: 0 };
    const target = 1.0;

    // Simulate a huge frame drop (e.g. 0.5s)
    state = stepSpring(state, target, 0.5);

    // It clamped to 1/30 and performed stable substepping
    expect(Number.isFinite(state.x)).toBe(true);
    expect(Number.isFinite(state.v)).toBe(true);
    expect(state.x).toBeGreaterThan(0);
    expect(state.x).toBeLessThan(1.5);
  });

  it('correctly evaluates isSettled threshold', () => {
    expect(isSettled({ x: 1.0, v: 0.005 }, 1.0)).toBe(true);
    expect(isSettled({ x: 1.001, v: 0.009 }, 1.0)).toBe(true);
    expect(isSettled({ x: 1.003, v: 0.005 }, 1.0)).toBe(false); // x distance > 0.002
    expect(isSettled({ x: 1.0, v: 0.02 }, 1.0)).toBe(false); // velocity > 0.01
  });
});
