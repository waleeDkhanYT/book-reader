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
    set({ spread: Math.max(0, Math.min(s, totalSpreads)) });
  },

  nextSpread: (totalSpreads: number) => {
    set((state) => ({
      spread: Math.min(state.spread + 1, totalSpreads),
    }));
  },

  prevSpread: () => {
    set((state) => ({
      spread: Math.max(0, state.spread - 1),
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
