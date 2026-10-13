import { describe, expect, it } from 'vitest';
import {
  buildLayout,
  convertSpread,
  leafPages,
  pageLabel,
  pagesNeeded,
  pageToSpread,
  spreadPages,
  visibleLeaves,
} from './layout';

describe('BookLayout', () => {
  describe('N = 1 (Single Page / Cover Only)', () => {
    it('sets up spread mode with 1 leaf and 1 spread', () => {
      const layout = buildLayout(1, 'spread');
      expect(layout.totalLeaves).toBe(1);
      expect(layout.totalSpreads).toBe(1);

      // Leaf 0: front = 1, back = null
      expect(leafPages(layout, 0)).toEqual({ front: 1, back: null });

      // Spread 0: left = null, right = 1 (Cover)
      expect(spreadPages(layout, 0)).toEqual({ left: null, right: 1 });
      expect(pageLabel(layout, 0)).toBe('Cover');

      // Spread 1: left = null (leaf 0 back is null), right = null
      expect(spreadPages(layout, 1)).toEqual({ left: null, right: null });

      expect(visibleLeaves(layout, 0)).toEqual([0]);
    });
  });

  describe('N = 2 (Two Pages)', () => {
    it('handles 2 pages with 1 leaf', () => {
      const layout = buildLayout(2, 'spread');
      expect(layout.totalLeaves).toBe(1);
      expect(layout.totalSpreads).toBe(1);

      // Leaf 0: front = 1, back = 2
      expect(leafPages(layout, 0)).toEqual({ front: 1, back: 2 });

      // Spread 0: Cover on right (page 1)
      expect(spreadPages(layout, 0)).toEqual({ left: null, right: 1 });
      expect(pageLabel(layout, 0)).toBe('Cover');

      // Spread 1: Page 2 on left, right is null
      expect(spreadPages(layout, 1)).toEqual({ left: 2, right: null });
      expect(pageLabel(layout, 1)).toBe('Page 2 of 2');

      expect(visibleLeaves(layout, 0)).toEqual([0]);
      expect(visibleLeaves(layout, 1)).toEqual([0]);
    });
  });

  describe('N = 3 (Three Pages / Odd N)', () => {
    it('handles 3 pages with 2 leaves', () => {
      const layout = buildLayout(3, 'spread');
      expect(layout.totalLeaves).toBe(2);
      expect(layout.totalSpreads).toBe(2);

      // Leaf 0: front = 1, back = 2
      expect(leafPages(layout, 0)).toEqual({ front: 1, back: 2 });
      // Leaf 1: front = 3, back = null
      expect(leafPages(layout, 1)).toEqual({ front: 3, back: null });

      // Spread 0: Cover (page 1)
      expect(spreadPages(layout, 0)).toEqual({ left: null, right: 1 });
      expect(pageLabel(layout, 0)).toBe('Cover');

      // Spread 1: Left = 2, Right = 3
      expect(spreadPages(layout, 1)).toEqual({ left: 2, right: 3 });
      expect(pageLabel(layout, 1)).toBe('Pages 2-3 of 3');

      // Spread 2: Left = null, Right = null (leaf 1 back is null)
      expect(spreadPages(layout, 2)).toEqual({ left: null, right: null });
    });
  });

  describe('N = 4 (Four Pages / Even N)', () => {
    it('handles 4 pages with 2 leaves', () => {
      const layout = buildLayout(4, 'spread');
      expect(layout.totalLeaves).toBe(2);
      expect(layout.totalSpreads).toBe(2);

      expect(leafPages(layout, 0)).toEqual({ front: 1, back: 2 });
      expect(leafPages(layout, 1)).toEqual({ front: 3, back: 4 });

      // Spread 0: Cover
      expect(spreadPages(layout, 0)).toEqual({ left: null, right: 1 });

      // Spread 1: Pages 2 and 3
      expect(spreadPages(layout, 1)).toEqual({ left: 2, right: 3 });
      expect(pageLabel(layout, 1)).toBe('Pages 2-3 of 4');

      // Spread 2: Page 4 on left
      expect(spreadPages(layout, 2)).toEqual({ left: 4, right: null });
      expect(pageLabel(layout, 2)).toBe('Page 4 of 4');
    });
  });

  describe('Large book (N = 120)', () => {
    it('computes correct page pairs and labels', () => {
      const layout = buildLayout(120, 'spread');
      expect(layout.totalLeaves).toBe(60);

      expect(pageLabel(layout, 0)).toBe('Cover');
      expect(pageLabel(layout, 1)).toBe('Pages 2-3 of 120');
      expect(pageLabel(layout, 50)).toBe('Pages 100-101 of 120');
      expect(pageLabel(layout, 60)).toBe('Page 120 of 120');

      // Check visible leaf window [s-2, s+1]
      expect(visibleLeaves(layout, 10)).toEqual([8, 9, 10, 11]);
      // Clipped at start
      expect(visibleLeaves(layout, 0)).toEqual([0, 1]);
      // Clipped at end
      expect(visibleLeaves(layout, 60)).toEqual([58, 59]);
    });
  });

  describe('pagesNeeded', () => {
    it('returns visible, near, and far page sets', () => {
      const layout = buildLayout(20, 'spread');
      // Spread 3 has pages 6 and 7
      const needed = pagesNeeded(layout, 3);

      expect(needed.visible).toEqual([6, 7]);
      // Near: spread 2 (pages 4, 5) and spread 4 (pages 8, 9)
      expect(needed.near).toEqual([4, 5, 8, 9]);
      // Far: spread 1 (pages 2, 3) and spread 5 (pages 10, 11)
      expect(needed.far).toEqual([2, 3, 10, 11]);
    });
  });

  describe('Single Mode', () => {
    it('configures single-page mode (mobile phone mode)', () => {
      const layout = buildLayout(5, 'single');
      expect(layout.totalLeaves).toBe(5);
      expect(layout.totalSpreads).toBe(5);

      expect(spreadPages(layout, 0)).toEqual({ left: null, right: 1 });
      expect(spreadPages(layout, 1)).toEqual({ left: null, right: 2 });
      expect(pageLabel(layout, 0)).toBe('Cover');
      expect(pageLabel(layout, 2)).toBe('Page 3 of 5');

      expect(visibleLeaves(layout, 2)).toEqual([1, 2, 3]);
    });
  });

  describe('convertSpread', () => {
    it('preserves page number when toggling between single and spread modes', () => {
      const spreadL = buildLayout(20, 'spread');
      const singleL = buildLayout(20, 'single');

      // In spread mode at spread 2 (pages 4-5), switching to single should show page 4 (spread 3)
      const singleSpread = convertSpread(spreadL, 2, singleL);
      expect(singleSpread).toBe(3); // 0-indexed spread 3 is page 4

      // Switching back to spread mode should return to spread 2
      const backToSpread = convertSpread(singleL, singleSpread, spreadL);
      expect(backToSpread).toBe(2);
    });
  });

  describe('pageToSpread', () => {
    it('converts page numbers to spread indices in spread mode', () => {
      const layout = buildLayout(120, 'spread');
      expect(pageToSpread(layout, 1)).toBe(0); // Cover
      expect(pageToSpread(layout, 2)).toBe(1); // Pages 2-3
      expect(pageToSpread(layout, 3)).toBe(1);
      expect(pageToSpread(layout, 4)).toBe(2);
      expect(pageToSpread(layout, 5)).toBe(2);
      expect(pageToSpread(layout, 120)).toBe(60);
    });

    it('converts page numbers to spread indices in single mode', () => {
      const layout = buildLayout(120, 'single');
      expect(pageToSpread(layout, 1)).toBe(0);
      expect(pageToSpread(layout, 2)).toBe(1);
      expect(pageToSpread(layout, 50)).toBe(49);
      expect(pageToSpread(layout, 120)).toBe(119);
    });
  });
});
