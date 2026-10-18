import { create } from 'zustand';
import { LayoutMode } from '@/lib/book/layout';

export interface ViewState {
  spread: number;
  mode: LayoutMode;
  textSelect: boolean;
  tocOpen: boolean;
  zoom: number;

  setSpread: (s: number, totalSpreads: number) => void;
  nextSpread: (totalSpreads: number) => void;
  prevSpread: () => void;
  setMode: (mode: LayoutMode) => void;
  setTextSelect: (on: boolean) => void;
  toggleTextSelect: () => void;
  setTocOpen: (open: boolean) => void;
  toggleToc: () => void;
  setZoom: (zoom: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  resetView: () => void;
}

export const useViewStore = create<ViewState>((set) => ({
  spread: 0,
  mode: 'spread',
  textSelect: false,
  tocOpen: false,
  zoom: 1.0,

  setSpread: (s: number, totalSpreads: number) => {
    const safeTotal = Number.isFinite(totalSpreads) ? Math.max(0, totalSpreads) : 0;
    const safeS = Number.isFinite(s) ? Math.max(0, Math.min(s, safeTotal)) : 0;
    set({ spread: safeS });
  },

  nextSpread: (totalSpreads: number) => {
    const safeTotal = Number.isFinite(totalSpreads) ? Math.max(0, totalSpreads) : 0;
    set((state) => ({
      spread: Math.min(state.spread + 1, safeTotal),
    }));
  },

  prevSpread: () => {
    set((state) => ({
      spread: Math.max(0, (Number.isFinite(state.spread) ? state.spread : 0) - 1),
    }));
  },

  setMode: (mode: LayoutMode) => {
    set({ mode });
  },

  setTextSelect: (on: boolean) => {
    set({ textSelect: on });
  },

  toggleTextSelect: () => {
    set((state) => ({ textSelect: !state.textSelect }));
  },

  setTocOpen: (open: boolean) => {
    set({ tocOpen: open });
  },

  toggleToc: () => {
    set((state) => ({ tocOpen: !state.tocOpen }));
  },

  setZoom: (zoom: number) => {
    const clamped = Math.max(1.0, Math.min(2.2, Math.round(zoom * 100) / 100));
    set({ zoom: clamped });
  },

  zoomIn: () => {
    set((state) => ({
      zoom: Math.min(2.2, Math.round((state.zoom + 0.2) * 100) / 100),
    }));
  },

  zoomOut: () => {
    set((state) => ({
      zoom: Math.max(1.0, Math.round((state.zoom - 0.2) * 100) / 100),
    }));
  },

  resetZoom: () => {
    set({ zoom: 1.0 });
  },

  resetView: () => {
    set({ spread: 0, mode: 'spread', textSelect: false, tocOpen: false, zoom: 1.0 });
  },
}));
