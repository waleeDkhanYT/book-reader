import { beforeEach, describe, expect, it } from 'vitest';
import { useViewStore } from './viewStore';

describe('viewStore', () => {
  beforeEach(() => {
    useViewStore.getState().resetView();
  });

  it('initializes with default values', () => {
    const state = useViewStore.getState();
    expect(state.spread).toBe(0);
    expect(state.mode).toBe('spread');
    expect(state.textSelect).toBe(false);
    expect(state.tocOpen).toBe(false);
    expect(state.zoom).toBe(1.0);
  });

  it('updates spread within totalSpreads limits', () => {
    const store = useViewStore.getState();
    store.setSpread(5, 10);
    expect(useViewStore.getState().spread).toBe(5);

    store.setSpread(15, 10);
    expect(useViewStore.getState().spread).toBe(10); // clamped to totalSpreads

    store.setSpread(-2, 10);
    expect(useViewStore.getState().spread).toBe(0); // clamped to 0
  });

  it('toggles textSelect and tocOpen', () => {
    const store = useViewStore.getState();
    expect(store.textSelect).toBe(false);
    store.toggleTextSelect();
    expect(useViewStore.getState().textSelect).toBe(true);

    expect(store.tocOpen).toBe(false);
    store.toggleToc();
    expect(useViewStore.getState().tocOpen).toBe(true);

    useViewStore.getState().resetView();
    expect(useViewStore.getState().textSelect).toBe(false);
    expect(useViewStore.getState().tocOpen).toBe(false);
  });

  it('handles zoomIn, zoomOut, and resetZoom properly', () => {
    const store = useViewStore.getState();
    expect(store.zoom).toBe(1.0);

    store.zoomIn();
    expect(useViewStore.getState().zoom).toBe(1.2);

    store.zoomIn();
    expect(useViewStore.getState().zoom).toBe(1.4);

    store.zoomOut();
    expect(useViewStore.getState().zoom).toBe(1.2);

    store.resetZoom();
    expect(useViewStore.getState().zoom).toBe(1.0);

    // Clamps at minimum 1.0
    store.zoomOut();
    expect(useViewStore.getState().zoom).toBe(1.0);
  });
});
