export type LayoutMode = 'spread' | 'single';

export interface BookLayout {
  numPages: number;
  mode: LayoutMode;
  totalLeaves: number;
  totalSpreads: number;
}

export interface LeafPages {
  front: number | null;
  back: number | null;
}

export interface SpreadPages {
  left: number | null;
  right: number | null;
}

export interface PagesNeeded {
  visible: number[];
  near: number[];
  far: number[];
}

/**
 * Builds a book layout descriptor based on page count and mode.
 */
export function buildLayout(numPages: number, mode: LayoutMode): BookLayout {
  const safePages = Math.max(0, numPages);

  if (mode === 'single') {
    return {
      numPages: safePages,
      mode: 'single',
      totalLeaves: safePages,
      totalSpreads: safePages,
    };
  }

  // Spread mode: L = ceil(N / 2) leaves
  const totalLeaves = Math.ceil(safePages / 2);
  return {
    numPages: safePages,
    mode: 'spread',
    totalLeaves,
    totalSpreads: totalLeaves,
  };
}

/**
 * Returns the 1-indexed page numbers on the front and back of leaf k (0-indexed).
 */
export function leafPages(layout: BookLayout, k: number): LeafPages {
  if (k < 0 || k >= layout.totalLeaves) {
    return { front: null, back: null };
  }

  if (layout.mode === 'single') {
    return {
      front: k + 1 <= layout.numPages ? k + 1 : null,
      back: null,
    };
  }

  // Spread mode: front = 2k + 1, back = 2k + 2 (if <= N)
  const front = 2 * k + 1;
  const back = 2 * k + 2;

  return {
    front: front <= layout.numPages ? front : null,
    back: back <= layout.numPages ? back : null,
  };
}

/**
 * Returns the pages currently displayed at spread index s.
 * s in [0, totalSpreads].
 */
export function spreadPages(layout: BookLayout, s: number): SpreadPages {
  if (layout.numPages === 0) {
    return { left: null, right: null };
  }

  const clampedS = Math.max(0, Math.min(s, layout.totalSpreads));

  if (layout.mode === 'single') {
    return {
      left: null,
      right: clampedS < layout.totalLeaves ? clampedS + 1 : null,
    };
  }

  // Spread mode: left = leaf(s - 1).back, right = leaf(s).front
  const left = clampedS > 0 ? leafPages(layout, clampedS - 1).back : null;
  const right = clampedS < layout.totalLeaves ? leafPages(layout, clampedS).front : null;

  return { left, right };
}

/**
 * Returns indices of visible leaves to render for spread index s.
 * Spread mode: [s - 2, s + 1] clipped to [0, L - 1].
 * Single mode: [s - 1, s + 1] clipped to [0, L - 1].
 */
export function visibleLeaves(layout: BookLayout, s: number): number[] {
  if (layout.totalLeaves === 0) {
    return [];
  }

  const clampedS = Math.max(0, Math.min(s, layout.totalSpreads));
  const L = layout.totalLeaves;

  const minLeaf = layout.mode === 'single' ? clampedS - 1 : clampedS - 2;
  const maxLeaf = clampedS + 1;

  const start = Math.max(0, minLeaf);
  const end = Math.min(L - 1, maxLeaf);

  const leaves: number[] = [];
  for (let i = start; i <= end; i++) {
    leaves.push(i);
  }

  return leaves;
}

/**
 * Returns the page numbers needed by the cache/scheduler:
 * - visible: pages on screen right now
 * - near: pages revealed by 1 turn forward or backward
 * - far: pages revealed by 2 turns forward or backward
 */
export function pagesNeeded(layout: BookLayout, s: number): PagesNeeded {
  if (layout.numPages === 0) {
    return { visible: [], near: [], far: [] };
  }

  const clampedS = Math.max(0, Math.min(s, layout.totalSpreads));

  const getPagesAt = (spreadIdx: number): number[] => {
    if (spreadIdx < 0 || spreadIdx > layout.totalSpreads) {
      return [];
    }
    const { left, right } = spreadPages(layout, spreadIdx);
    const pages: number[] = [];
    if (left !== null) pages.push(left);
    if (right !== null) pages.push(right);
    return pages;
  };

  const visibleSet = new Set(getPagesAt(clampedS));

  const nearSet = new Set<number>();
  for (const offset of [-1, 1]) {
    for (const p of getPagesAt(clampedS + offset)) {
      if (!visibleSet.has(p)) {
        nearSet.add(p);
      }
    }
  }

  const farSet = new Set<number>();
  for (const offset of [-2, 2]) {
    for (const p of getPagesAt(clampedS + offset)) {
      if (!visibleSet.has(p) && !nearSet.has(p)) {
        farSet.add(p);
      }
    }
  }

  return {
    visible: Array.from(visibleSet).sort((a, b) => a - b),
    near: Array.from(nearSet).sort((a, b) => a - b),
    far: Array.from(farSet).sort((a, b) => a - b),
  };
}

/**
 * Formats a user-facing label for the current spread.
 * e.g. "Cover", "Pages 2-3 of 120", "Page 120 of 120".
 */
export function pageLabel(layout: BookLayout, s: number): string {
  if (layout.numPages === 0) {
    return '';
  }

  const clampedS = Math.max(0, Math.min(s, layout.totalSpreads));

  if (clampedS === 0) {
    return 'Cover';
  }

  const { left, right } = spreadPages(layout, clampedS);

  if (left !== null && right !== null) {
    return `Pages ${left}-${right} of ${layout.numPages}`;
  }

  if (left !== null) {
    return `Page ${left} of ${layout.numPages}`;
  }

  if (right !== null) {
    return `Page ${right} of ${layout.numPages}`;
  }

  return `Spread ${clampedS} of ${layout.totalSpreads}`;
}

/**
 * Converts a spread index from layoutA to layoutB, preserving the current page.
 */
export function convertSpread(layoutA: BookLayout, s: number, layoutB: BookLayout): number {
  if (layoutB.numPages === 0) {
    return 0;
  }

  const clampedS = Math.max(0, Math.min(s, layoutA.totalSpreads));

  // Find the primary page number being viewed in layoutA
  let targetPage = 1;
  const { left, right } = spreadPages(layoutA, clampedS);

  if (left !== null) {
    targetPage = left;
  } else if (right !== null) {
    targetPage = right;
  }

  if (layoutB.mode === 'single') {
    return Math.max(0, Math.min(targetPage - 1, layoutB.totalSpreads));
  }

  // Convert to spread mode: page 1 -> spread 0; page 2 or 3 -> spread 1; etc.
  if (targetPage <= 1) {
    return 0;
  }

  const targetSpread = Math.floor(targetPage / 2);
  return Math.max(0, Math.min(targetSpread, layoutB.totalSpreads));
}

/**
 * Converts a 1-indexed page number into the spread index where that page appears.
 */
export function pageToSpread(layout: BookLayout, pageNumber: number): number {
  if (layout.numPages === 0) {
    return 0;
  }

  const clampedPage = Math.max(1, Math.min(pageNumber, layout.numPages));

  if (layout.mode === 'single') {
    return Math.max(0, Math.min(clampedPage - 1, layout.totalSpreads));
  }

  // Spread mode: page 1 is Cover (spread 0).
  // Pages 2-3 are spread 1, pages 4-5 are spread 2, etc.
  if (clampedPage <= 1) {
    return 0;
  }

  const spreadIndex = Math.floor(clampedPage / 2);
  return Math.max(0, Math.min(spreadIndex, layout.totalSpreads));
}
