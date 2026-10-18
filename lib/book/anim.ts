/**
 * anim.ts
 * Module-level mutable singleton managing page-turn animations and drag state.
 * No React state, no Zustand writes per frame.
 */

import { isSettled, REDUCED_MOTION_SPRING, stepSpring } from './spring';

export type AnimMode = 'idle' | 'dragging' | 'settling' | 'auto';

export interface PointerSample {
  t: number;
  x: number;
}

export interface FrameInfo {
  cornerScreen: { x: number; y: number };
  tangentAngleDeg: number;
  mode: AnimMode;
  dir: 1 | -1;
  theta: number;
  leafIndex: number;
  grabY: number;
}

export type FrameSubscriber = (info: FrameInfo) => void;
export type CommitCallback = (dir: 1 | -1, leafIndex: number) => void;

class AnimationState {
  mode: AnimMode = 'idle';
  leafIndex = 0;
  dir: 1 | -1 = 1;
  theta = 0;
  thetaVel = 0;
  target = 0;
  startTheta = 0;
  pointerStart = { x: 0, y: 0 };
  grabY = -0.5;
  samples: PointerSample[] = [];
  pointerId: number | null = null;
  queuedFlip: (1 | -1) | null = null;
  hasMovedPastDeadzone = false;
  reducedMotion = false;

  private frameSubscribers: Set<FrameSubscriber> = new Set();
  private onCommitCallback: CommitCallback | null = null;

  /**
   * Subscribe to per-frame animation and corner tracking updates.
   */
  onFrame(cb: FrameSubscriber): () => void {
    this.frameSubscribers.add(cb);
    return () => {
      this.frameSubscribers.delete(cb);
    };
  }

  /**
   * Set callback invoked when a page turn completes and commits.
   */
  setOnCommit(cb: CommitCallback | null): void {
    this.onCommitCallback = cb;
  }

  /**
   * Broadcast frame info to all active subscribers (e.g. hand overlay).
   */
  notifyFrame(info: FrameInfo): void {
    for (const sub of this.frameSubscribers) {
      sub(info);
    }
  }

  /**
   * Start tracking a potential drag on pointerdown.
   */
  startPointer(
    leafIndex: number,
    dir: 1 | -1,
    x: number,
    y: number,
    pointerId: number,
    grabY: number = -0.5
  ): void {
    this.leafIndex = leafIndex;
    this.dir = dir;
    this.startTheta = dir > 0 ? 0 : Math.PI;
    this.theta = this.startTheta;
    this.thetaVel = 0;
    this.target = dir > 0 ? Math.PI : 0;
    this.pointerStart = { x, y };
    this.grabY = Math.max(-0.48, Math.min(0.48, grabY));
    this.samples = [{ t: performance.now(), x }];
    this.pointerId = pointerId;
    this.hasMovedPastDeadzone = false;
    // Remains idle until deadzone (4px) is passed
    this.mode = 'idle';
  }

  /**
   * Update pointer position during pointermove.
   * Enforces 4px deadzone before switching to 'dragging'.
   */
  updatePointer(clientX: number, clientY: number, pagePx: number): boolean {
    if (this.pointerId === null) return false;

    const dx = clientX - this.pointerStart.x;
    const dy = clientY - this.pointerStart.y;

    if (!this.hasMovedPastDeadzone) {
      if (Math.hypot(dx, dy) >= 4) {
        this.hasMovedPastDeadzone = true;
        this.mode = 'dragging';
      } else {
        return false;
      }
    }

    if (this.mode !== 'dragging') return false;

    // Mapping (same formula for both forward and backward):
    // theta = clamp(startTheta - (dx / (1.8 * pagePx)) * PI, 0, PI)
    const effectivePagePx = pagePx > 0 ? pagePx : 300;
    const deltaTheta = (dx / (1.8 * effectivePagePx)) * Math.PI;
    this.theta = Math.max(0, Math.min(Math.PI, this.startTheta - deltaTheta));

    // Sample tracking for velocity over the last ~80ms
    const now = performance.now();
    this.samples.push({ t: now, x: clientX });
    const cutoff = now - 80;
    while (this.samples.length > 2 && this.samples[0].t < cutoff) {
      this.samples.shift();
    }

    if (this.samples.length >= 2) {
      const oldest = this.samples[0];
      const latest = this.samples[this.samples.length - 1];
      const dtSec = (latest.t - oldest.t) / 1000;
      if (dtSec > 0.005) {
        const vx = (latest.x - oldest.x) / dtSec;
        this.thetaVel = -(vx / (1.8 * effectivePagePx)) * Math.PI;
      }
    }

    return true;
  }

  /**
   * Release pointer on pointerup / pointercancel / blur.
   * If released within deadzone, returns true if treated as click.
   */
  releasePointer(): { isClick: boolean } {
    if (this.pointerId === null) {
      return { isClick: false };
    }

    const wasDragging = this.hasMovedPastDeadzone && this.mode === 'dragging';
    this.pointerId = null;

    if (!wasDragging) {
      // Released inside 4px deadzone -> treat as click
      this.mode = 'idle';
      return { isClick: true };
    }

    // Drag completed: decide whether to complete or snap back
    // p = dir > 0 ? theta/PI : 1 - theta/PI
    // fling = dir > 0 ? thetaVel : -thetaVel (positive = toward completion)
    const p = this.dir > 0 ? this.theta / Math.PI : 1 - this.theta / Math.PI;
    const fling = this.dir > 0 ? this.thetaVel : -this.thetaVel;

    const complete = (p > 0.5 && fling > -2) || fling > 3;

    // Target angle
    if (this.dir > 0) {
      this.target = complete ? Math.PI : 0;
    } else {
      this.target = complete ? 0 : Math.PI;
    }

    this.mode = 'settling';
    return { isClick: false };
  }

  /**
   * Trigger an animated auto-flip (from keyboard, click, or toolbar buttons).
   */
  autoFlip(leafIndex: number, dir: 1 | -1, grabY: number = -0.5): void {
    if (this.mode !== 'idle') {
      // Queue at most one flip
      this.queuedFlip = dir;
      return;
    }

    this.leafIndex = leafIndex;
    this.dir = dir;
    this.grabY = Math.max(-0.48, Math.min(0.48, grabY));
    this.startTheta = dir > 0 ? 0 : Math.PI;
    this.theta = this.startTheta;
    this.target = dir > 0 ? Math.PI : 0;
    // Initial impulse: gentler if reduced motion, standard +/-4 rad/s otherwise
    this.thetaVel = this.reducedMotion
      ? (dir > 0 ? 0.5 : -0.5)
      : (dir > 0 ? 4.0 : -4.0);
    this.mode = 'auto';
  }

  /**
   * Step physical spring during 'settling' or 'auto' modes.
   * Returns true if settled to rest.
   */
  step(dt: number): boolean {
    if (this.mode !== 'settling' && this.mode !== 'auto') {
      return this.mode === 'idle';
    }

    const springParams = this.reducedMotion ? REDUCED_MOTION_SPRING : undefined;
    const next = stepSpring({ x: this.theta, v: this.thetaVel }, this.target, dt, springParams);
    this.theta = Math.max(0, Math.min(Math.PI, next.x));
    this.thetaVel = next.v;

    if (isSettled({ x: this.theta, v: this.thetaVel }, this.target)) {
      this.theta = this.target;
      this.thetaVel = 0;

      // Check whether this turn completed
      const isCompleted = this.target === (this.dir > 0 ? Math.PI : 0);
      const turnedDir = this.dir;
      const turnedLeaf = this.leafIndex;

      // Reset to idle
      this.mode = 'idle';
      this.grabY = -0.5;

      // Commit if completed
      if (isCompleted && this.onCommitCallback) {
        this.onCommitCallback(turnedDir, turnedLeaf);
      }

      // If a flip was queued or newly triggered while settling, indicate not fully settled to caller
      if (this.queuedFlip !== null || this.mode !== 'idle') {
        return false;
      }

      return true;
    }

    return false;
  }

  /**
   * Cancel any active animation or drag immediately (for jumps, home/end, reset).
   */
  cancel(): void {
    this.mode = 'idle';
    this.grabY = -0.5;
    this.pointerId = null;
    this.queuedFlip = null;
    this.hasMovedPastDeadzone = false;
    this.thetaVel = 0;
  }
}

export const anim = new AnimationState();
