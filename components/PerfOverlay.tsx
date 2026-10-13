'use client';

import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { perfMetrics } from '@/components/book/SceneController';
import { Scheduler } from '@/lib/pdf/scheduler';
import { TextureCache } from '@/lib/pdf/textureCache';

export interface PerfOverlayProps {
  rendererRef: React.RefObject<THREE.WebGLRenderer | null>;
  cache: TextureCache;
  scheduler: Scheduler;
}

interface PerfStats {
  fps: number;
  p50: number;
  p95: number;
  textures: number;
  geometries: number;
  cacheEntries: number;
  cacheBytesMB: string;
  cacheBudgetMB: string;
  queueLength: number;
  heapMB: string | null;
}

export function PerfOverlay({ rendererRef, cache, scheduler }: PerfOverlayProps) {
  const [stats, setStats] = useState<PerfStats>({
    fps: 60,
    p50: 0,
    p95: 0,
    textures: 0,
    geometries: 0,
    cacheEntries: 0,
    cacheBytesMB: '0.0',
    cacheBudgetMB: '0',
    queueLength: 0,
    heapMB: null,
  });

  useEffect(() => {
    if (process.env.NODE_ENV === 'production') {
      return;
    }

    const updateStats = () => {
      const cacheStats = cache.stats();
      const memory = (
        performance as unknown as { memory?: { usedJSHeapSize: number } }
      ).memory;
      const renderer = rendererRef.current;

      setStats({
        fps: perfMetrics.currentFps,
        p50: perfMetrics.lastP50,
        p95: perfMetrics.lastP95,
        textures: renderer?.info.memory.textures ?? 0,
        geometries: renderer?.info.memory.geometries ?? 0,
        cacheEntries: cacheStats.entries,
        cacheBytesMB: (cacheStats.bytes / 1024 / 1024).toFixed(1),
        cacheBudgetMB: (cacheStats.budget / 1024 / 1024).toFixed(0),
        queueLength: scheduler.queueLength(),
        heapMB: memory ? (memory.usedJSHeapSize / 1024 / 1024).toFixed(1) : null,
      });
    };

    updateStats();
    const intervalId = setInterval(updateStats, 250);
    return () => clearInterval(intervalId);
  }, [rendererRef, cache, scheduler]);

  if (process.env.NODE_ENV === 'production') {
    return null;
  }

  return (
    <div
      id="perf-overlay"
      className="absolute top-3 left-3 z-50 pointer-events-none select-none font-mono text-[11px] leading-tight bg-black/85 text-emerald-400 p-3 rounded-lg border border-emerald-900 shadow-xl backdrop-blur-sm max-w-xs space-y-1"
    >
      <div className="font-bold text-emerald-300 border-b border-emerald-900/80 pb-1 mb-1 flex items-center justify-between">
        <span>PERF OVERLAY (?debug=1)</span>
        <span
          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
            stats.fps >= 55
              ? 'bg-emerald-950 text-emerald-300'
              : stats.fps >= 30
              ? 'bg-amber-950 text-amber-300'
              : 'bg-red-950 text-red-300'
          }`}
        >
          {stats.fps} FPS
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-stone-300">
        <span className="text-stone-400">Turn p50 / p95:</span>
        <span className="text-right text-emerald-300">
          {stats.p50 > 0 ? `${stats.p50.toFixed(1)}ms` : '-'} /{' '}
          {stats.p95 > 0 ? `${stats.p95.toFixed(1)}ms` : '-'}
        </span>

        <span className="text-stone-400">GPU Textures:</span>
        <span className="text-right text-emerald-300">{stats.textures}</span>

        <span className="text-stone-400">GPU Geometries:</span>
        <span className="text-right text-emerald-300">{stats.geometries}</span>

        <span className="text-stone-400">Cache Entries:</span>
        <span className="text-right text-emerald-300">{stats.cacheEntries}</span>

        <span className="text-stone-400">Cache Memory:</span>
        <span className="text-right text-emerald-300">
          {stats.cacheBytesMB} / {stats.cacheBudgetMB} MB
        </span>

        <span className="text-stone-400">Queue Length:</span>
        <span className="text-right text-emerald-300">{stats.queueLength}</span>

        <span className="text-stone-400">JS Heap Size:</span>
        <span className="text-right text-emerald-300">
          {stats.heapMB !== null ? `${stats.heapMB} MB` : 'N/A'}
        </span>
      </div>
    </div>
  );
}

export default PerfOverlay;
