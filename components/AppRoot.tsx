'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState, useCallback, useSyncExternalStore } from 'react';
import { ReaderErrorBoundary } from '@/components/ReaderErrorBoundary';
import { UploadScreen } from '@/components/UploadScreen';
import { isWebGL2Supported } from '@/lib/webgl';
import { useBookStore } from '@/store/bookStore';

// Reader is loaded dynamically with ssr: false (client-only R3F canvas and web workers)
const Reader = dynamic(() => import('@/components/Reader'), {
  ssr: false,
  loading: () => (
    <div className="min-h-screen bg-[#F5F2EB] flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 border-stone-300 border-t-[#8B5E3C] animate-spin" />
    </div>
  ),
});

// Filter known upstream Three.js 0.186 Clock deprecation caused by R3F v9 internal store
if (typeof window !== 'undefined') {
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    if (typeof args[0] === 'string' && args[0].includes('THREE.Clock: This module has been deprecated')) {
      return;
    }
    originalWarn.apply(console, args);
  };
}

const emptySubscribe = () => () => {};
const getWebglServerSnapshot = () => true;

export function AppRoot() {
  const { phase, reset } = useBookStore();
  const [retryCount, setRetryCount] = useState(0);

  const clientSnapshot = useCallback(() => {
    // re-evaluate on retry
    void retryCount;
    return isWebGL2Supported();
  }, [retryCount]);

  const webglSupported = useSyncExternalStore(
    emptySubscribe,
    clientSnapshot,
    getWebglServerSnapshot
  );

  // StrictMode-safe: clean up book and active tasks when AppRoot unmounts completely
  useEffect(() => {
    return () => {
      if (useBookStore.getState().phase === 'reading') {
        reset();
      }
    };
  }, [reset]);

  const handleRetryWebgl = () => {
    setRetryCount((c) => c + 1);
  };

  if (webglSupported === false) {
    return (
      <div className="min-h-screen bg-[#121110] flex flex-col items-center justify-center p-6 text-[#FAF6F0] select-none font-sans">
        <div className="bg-[#1C1A18] rounded-3xl shadow-2xl p-8 max-w-md w-full text-center border border-[#2D2824]">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-amber-950/60 text-amber-400 flex items-center justify-center border border-amber-800/60">
            <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <h2 className="text-xl font-serif font-bold text-[#FAF6F0] mb-2">WebGL 2 Required</h2>
          <p className="text-sm text-[#C2BCB2] mb-6 leading-relaxed">
            WebGL 2 is not supported or is disabled in your browser. A WebGL 2 compatible graphics driver and browser are required to render the 3D book.
          </p>
          <button
            type="button"
            onClick={handleRetryWebgl}
            className="w-full px-5 py-3 bg-[#E0A96D] hover:bg-[#D4955A] text-[#121110] font-semibold rounded-xl shadow-md transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A96D]"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'reading') {
    return (
      <ReaderErrorBoundary onReset={reset}>
        <Reader />
      </ReaderErrorBoundary>
    );
  }

  return <UploadScreen />;
}

