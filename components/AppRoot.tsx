'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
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

export function AppRoot() {
  const { phase, reset } = useBookStore();
  const [webglSupported, setWebglSupported] = useState<boolean | null>(() => {
    if (typeof window === 'undefined') return null;
    return isWebGL2Supported();
  });

  // StrictMode-safe: clean up book and active tasks when AppRoot unmounts completely
  useEffect(() => {
    return () => {
      if (useBookStore.getState().phase === 'reading') {
        reset();
      }
    };
  }, [reset]);

  const handleRetryWebgl = () => {
    setWebglSupported(isWebGL2Supported());
  };

  if (webglSupported === false) {
    return (
      <div className="min-h-screen bg-[#F5F2EB] flex flex-col items-center justify-center p-6 text-stone-900 select-none">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center border border-stone-200">
          <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200">
            <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <h2 className="text-xl font-serif font-bold text-stone-800 mb-2">WebGL 2 Required</h2>
          <p className="text-sm text-stone-600 mb-6">
            WebGL 2 is not supported or is disabled in your browser. A WebGL 2 compatible graphics driver and browser are required to render the 3D book.
          </p>
          <button
            type="button"
            onClick={handleRetryWebgl}
            className="w-full px-5 py-2.5 bg-[#8B5E3C] hover:bg-[#724C30] text-white font-medium rounded-xl shadow-sm transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C]"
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

