/**
 * spring.ts
 * Physical spring integration using semi-implicit Euler.
 * Clamps large frame deltas and uses substepping for unconditional stability.
 */

export interface SpringState {
  x: number;
  v: number;
}

export interface SpringParams {
  k?: number;
  damping?: number;
}

/**
 * Critically damped spring parameters for prefers-reduced-motion:
 * k=400 (shorter duration ~0.2s), damping=40 (2 * sqrt(400) -> zeta=1.0, zero overshoot).
 */
export const REDUCED_MOTION_SPRING: SpringParams = {
  k: 400,
  damping: 40,
};

/**
 * Steps the spring toward `target` across timestep `dt`.
 * Clamps dt to 1/30s maximum, substepping if dt > 1/60s.
 */
export function stepSpring(
  state: SpringState,
  target: number,
  dt: number,
  params?: SpringParams
): SpringState {
  const k = params?.k ?? 150;
  const damping = params?.damping ?? 0.92 * 2 * Math.sqrt(k);

  const clampedDt = Math.max(0, Math.min(dt, 1 / 30));
  if (clampedDt <= 0) {
    return { x: state.x, v: state.v };
  }

  const numSteps = clampedDt > 1 / 60 ? Math.ceil(clampedDt / (1 / 60)) : 1;
  const h = clampedDt / numSteps;

  let x = state.x;
  let v = state.v;

  for (let i = 0; i < numSteps; i++) {
    const a = -k * (x - target) - damping * v;
    v = v + a * h;
    x = x + v * h;
  }

  return { x, v };
}

/**
 * Returns true if the spring has settled close to rest at `target`.
 */
export function isSettled(state: SpringState, target: number): boolean {
  return Math.abs(state.x - target) < 0.002 && Math.abs(state.v) < 0.01;
}
