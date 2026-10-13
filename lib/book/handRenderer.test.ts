import { describe, expect, it } from 'vitest';
import {
  ANCHOR_SVG_X,
  ANCHOR_SVG_Y,
  computeHandTransform,
  VIEWBOX_H,
  VIEWBOX_W,
} from './handRenderer';

describe('handRenderer', () => {
  it('computes right-side transform with correct anchor offsets', () => {
    const corner = { x: 500, y: 400 };
    const handWidth = 100;
    const handHeight = handWidth * (VIEWBOX_H / VIEWBOX_W); // 130
    const expectedAnchorX = (ANCHOR_SVG_X / VIEWBOX_W) * handWidth; // 20
    const expectedAnchorY = (ANCHOR_SVG_Y / VIEWBOX_H) * handHeight; // 24

    const transform = computeHandTransform(corner, 0, 'right', handWidth);
    expect(transform).toContain('translate3d(500px, 400px, 0px)');
    expect(transform).toContain('rotate(0deg)');
    expect(transform).toContain('scale(1, 1)');
    expect(transform).toContain(`translate(${-expectedAnchorX}px, ${-expectedAnchorY}px)`);
  });

  it('computes left-side transform with mirrored scaleX = -1', () => {
    const corner = { x: 100, y: 400 };
    const transform = computeHandTransform(corner, 0, 'left', 100);
    expect(transform).toContain('scale(-1, 1)');
  });

  it('clamps rotation angle to +/-25 degrees', () => {
    const corner = { x: 200, y: 200 };
    // Large positive angle (80 * 0.5 = 40 -> clamp to 25)
    const tHigh = computeHandTransform(corner, 80, 'right', 100);
    expect(tHigh).toContain('rotate(25deg)');

    // Large negative angle (-90 * 0.5 = -45 -> clamp to -25)
    const tLow = computeHandTransform(corner, -90, 'right', 100);
    expect(tLow).toContain('rotate(-25deg)');

    // Moderate angle (20 * 0.5 = 10 -> 10deg)
    const tMid = computeHandTransform(corner, 20, 'right', 100);
    expect(tMid).toContain('rotate(10deg)');
  });
});
