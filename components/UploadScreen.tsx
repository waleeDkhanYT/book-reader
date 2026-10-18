'use client';

import Link from 'next/link';
import { ChangeEvent, DragEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { DynamicYear } from '@/components/DynamicYear';
import { PdfErrorCode } from '@/lib/pdf/loadDocument';
import { useBookStore } from '@/store/bookStore';

function getErrorMessage(code: PdfErrorCode | null, message?: string | null): string {
  switch (code) {
    case 'TOO_LARGE':
      return 'This file exceeds the maximum size limit (100 MB desktop / 40 MB mobile). Please choose a smaller PDF.';
    case 'TOO_MANY_PAGES':
      return 'This document exceeds the limit of 1,500 pages. Please select a shorter document.';
    case 'NOT_PDF':
      return 'This file does not appear to be a valid PDF document. Please check the file.';
    case 'CORRUPT':
      return 'This PDF file is damaged or corrupted and could not be parsed.';
    case 'WRONG_PASSWORD':
      return 'The password entered was incorrect. Please try again.';
    case 'PASSWORD_REQUIRED':
      return 'This document is protected with a password.';
    case 'UNKNOWN':
    default:
      return message || 'An unexpected error occurred while reading your file. Please try again.';
  }
}

export function UploadScreen() {
  const { phase, progress, errorCode, errorMessage, openFile, submitPassword, cancelPassword } =
    useBookStore();

  const [isDragOver, setIsDragOver] = useState(false);
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  const isPasswordModalOpen = phase === 'password';
  const isLoading = phase === 'loading' || isLoadingSample;
  const isError = phase === 'error';

  // Prevent browser default file drop behavior globally on window
  useEffect(() => {
    const handleWindowDragOver = (e: globalThis.DragEvent) => {
      e.preventDefault();
    };

    const handleWindowDrop = (e: globalThis.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
    };

    window.addEventListener('dragover', handleWindowDragOver);
    window.addEventListener('drop', handleWindowDrop);

    return () => {
      window.removeEventListener('dragover', handleWindowDragOver);
      window.removeEventListener('drop', handleWindowDrop);
    };
  }, []);

  const handleCancelPassword = useCallback(() => {
    setPasswordInput('');
    cancelPassword();
  }, [cancelPassword]);

  // Password modal focus trap & keyboard handler
  useEffect(() => {
    if (isPasswordModalOpen) {
      const timer = setTimeout(() => {
        passwordInputRef.current?.focus();
      }, 50);

      const handleKeyDown = (e: globalThis.KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          handleCancelPassword();
        } else if (e.key === 'Tab' && modalRef.current) {
          const focusable = modalRef.current.querySelectorAll<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
          );
          if (focusable.length === 0) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];

          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isPasswordModalOpen, handleCancelPassword]);

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (isLoading) return;

    const file = e.dataTransfer.files?.[0];
    if (file) {
      openFile(file);
    }
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      openFile(file);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleZoneKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInputRef.current?.click();
    }
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput.trim().length > 0) {
      const pw = passwordInput;
      setPasswordInput('');
      submitPassword(pw);
    }
  };

  const handleLoadSample = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isLoading) return;
    setIsLoadingSample(true);
    try {
      const response = await fetch('/sample-book.pdf');
      if (!response.ok) {
        throw new Error('Sample PDF not found');
      }
      const blob = await response.blob();
      const sampleFile = new File([blob], 'The-Art-of-Reading-Sample.pdf', {
        type: 'application/pdf',
      });
      await openFile(sampleFile);
    } catch (err) {
      console.error('Failed to load sample book:', err);
    } finally {
      setIsLoadingSample(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#121110] text-[#FAF6F0] selection:bg-[#E0A96D]/30 flex flex-col font-sans antialiased">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="sr-only"
        onChange={handleFileSelect}
        aria-label="Upload PDF File"
      />

      {/* ========================================================= */}
      {/* 1. FLOATING NAVIGATION BAR                                */}
      {/* ========================================================= */}
      <header className="sticky top-0 z-40 w-full backdrop-blur-xl bg-[#121110]/85 border-b border-[#2D2824]">
        <div className="max-w-6xl mx-auto px-6 sm:px-10 h-16 flex items-center justify-between">
          {/* Logo & Identity */}
          <Link
            href="/"
            className="flex items-center gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A96D] rounded-xl"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#E0A96D] to-[#B3793F] text-[#121110] flex items-center justify-center shadow-md shadow-[#E0A96D]/10 group-hover:scale-105 transition-transform">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </div>
            <div className="flex flex-col">
              <span className="font-serif tracking-tight text-xl text-[#FAF6F0] font-bold leading-tight">
                Leaf
              </span>
              <span className="text-[10px] text-[#A8A29E] font-mono tracking-wider uppercase font-medium">
                3D Book Reader
              </span>
            </div>
          </Link>

          {/* Center Navigation Links */}
          <nav className="hidden md:flex items-center gap-8 text-xs font-medium text-[#C2BCB2]">
            <a href="#features" className="hover:text-[#FAF6F0] transition-colors py-1">
              Features
            </a>
            <a href="#experience" className="hover:text-[#FAF6F0] transition-colors py-1">
              Experience
            </a>
            <a href="#privacy" className="hover:text-[#FAF6F0] transition-colors py-1">
              Privacy
            </a>
            <a href="#shortcuts" className="hover:text-[#FAF6F0] transition-colors py-1">
              Shortcuts
            </a>
            <Link href="/terms" className="hover:text-[#FAF6F0] transition-colors py-1">
              Terms
            </Link>
          </nav>

          {/* Action CTAs */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleLoadSample}
              disabled={isLoading}
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-medium text-[#FAF6F0] bg-[#221F1C] hover:bg-[#2C2723] border border-[#3E3731] shadow-sm transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A96D]"
            >
              <span>✨</span>
              <span>Sample Book</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-[#121110] bg-[#E0A96D] hover:bg-[#D4955A] shadow-md shadow-[#E0A96D]/15 active:scale-95 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A96D]"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              <span>Open PDF</span>
            </button>
          </div>
        </div>
      </header>

      {/* ========================================================= */}
      {/* 2. HERO SECTION & WARM DROP DOCK                          */}
      {/* ========================================================= */}
      <section className="relative pt-16 pb-20 sm:pt-24 sm:pb-32 px-6 sm:px-10 overflow-hidden">
        {/* Ambient reading lamp glow */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[350px] bg-gradient-to-tr from-[#E0A96D]/15 via-[#B3793F]/10 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />

        <div className="max-w-4xl mx-auto flex flex-col items-center text-center">
          {/* Release Badge */}
          <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#1C1A18] border border-[#352F29] text-[#C2BCB2] text-xs font-medium mb-8 shadow-sm">
            <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-semibold text-[#E0A96D]">Version 1.2</span>
            <span className="text-stone-600">·</span>
            <span>Real 3D Vertex Curl Physics</span>
            <span className="text-stone-600">·</span>
            <span className="text-emerald-400 font-medium">100% Client-Side Privacy</span>
          </div>

          {/* Hero Headline */}
          <h1 className="font-serif text-4xl sm:text-6xl md:text-7xl text-[#FAF6F0] font-normal tracking-tight mb-6 leading-[1.12] max-w-3xl">
            The tactile feel of paper.{' '}
            <span className="italic font-serif text-[#E0A96D]">Reimagined.</span>
          </h1>

          <p className="text-base sm:text-lg md:text-xl text-[#C2BCB2] font-normal max-w-2xl mx-auto leading-relaxed mb-12">
            Experience your PDF books with authentic 3D vertex curl mechanics, tactile drag gestures,
            and complete local privacy. No cloud uploads, no accounts, zero tracking.
          </p>

          {/* ===================================================== */}
          {/* The Upload Card                                       */}
          {/* ===================================================== */}
          <div className="w-full max-w-2xl">
            <div
              role="button"
              tabIndex={0}
              onKeyDown={handleZoneKeyDown}
              onDragOver={(e) => e.preventDefault()}
              onDragEnter={handleDragEnter}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !isLoading && fileInputRef.current?.click()}
              aria-label="Drop PDF here or press Enter to choose a file"
              className={`relative group w-full rounded-3xl bg-[#1C1A18] border p-10 sm:p-14 flex flex-col items-center justify-center text-center transition-all duration-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A96D] ${
                isDragOver
                  ? 'border-[#E0A96D] bg-[#25211D] scale-[1.01] shadow-[0_20px_60px_-15px_rgba(224,169,109,0.25)]'
                  : 'border-[#352F29] shadow-xl hover:border-[#E0A96D]/50 hover:shadow-[0_25px_65px_-15px_rgba(0,0,0,0.5)]'
              } ${isLoading ? 'pointer-events-none opacity-90' : ''}`}
            >
              {/* Center Upload Icon */}
              <div className="w-16 h-16 rounded-2xl bg-[#26221E] border border-[#3E3731] flex items-center justify-center text-[#E0A96D] mb-6 group-hover:scale-105 group-hover:border-[#E0A96D]/50 transition-all shadow-inner">
                {isLoading ? (
                  <svg className="animate-spin w-8 h-8 text-[#E0A96D]" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                  </svg>
                ) : (
                  <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                )}
              </div>

              {/* Title & Description */}
              <h2 className="text-xl sm:text-2xl font-serif text-[#FAF6F0] font-semibold mb-2">
                {isLoading ? 'Compiling 3D Book Spreads...' : 'Drop your PDF here to read'}
              </h2>
              <p className="text-xs sm:text-sm text-[#A8A29E] mb-8 max-w-sm">
                {isLoading
                  ? `Rendering document in local WebAssembly memory (${progress}%)`
                  : 'Supports local PDF files up to 100 MB · Zero bytes transmitted'}
              </p>

              {/* Action Buttons */}
              {!isLoading && (
                <div className="flex flex-wrap items-center justify-center gap-3.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className="px-7 py-3.5 rounded-xl bg-[#E0A96D] hover:bg-[#D4955A] text-[#121110] text-xs sm:text-sm font-semibold tracking-wide shadow-md active:scale-95 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A96D] cursor-pointer"
                  >
                    Select PDF from Device
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSample}
                    className="px-6 py-3.5 rounded-xl bg-[#26221E] hover:bg-[#302B26] text-[#FAF6F0] text-xs sm:text-sm font-medium tracking-wide border border-[#3E3731] shadow-sm active:scale-95 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A96D] cursor-pointer inline-flex items-center gap-2"
                  >
                    <span>✨</span>
                    <span>Launch Sample Book</span>
                  </button>
                </div>
              )}

              {/* Progress Bar */}
              {isLoading && (
                <div className="w-64 bg-[#26221E] h-2 rounded-full overflow-hidden mt-2 border border-[#3E3731]">
                  <div
                    className="bg-[#E0A96D] h-full transition-all duration-300"
                    style={{ width: `${Math.max(10, progress)}%` }}
                  />
                </div>
              )}
            </div>

            {/* Error Notification */}
            {isError && (
              <div
                role="alert"
                className="mt-6 w-full p-4 rounded-2xl bg-amber-950/50 border border-amber-600/50 text-amber-200 text-xs sm:text-sm flex items-start gap-3 shadow-md text-left"
              >
                <svg className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <div>
                  <p className="font-semibold text-amber-100">{getErrorMessage(errorCode, errorMessage)}</p>
                </div>
              </div>
            )}

            {/* Privacy Badges */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-6 text-xs text-[#A8A29E] font-medium">
              <span className="inline-flex items-center gap-1.5">
                <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                Zero Cloud Uploads
              </span>
              <span className="inline-flex items-center gap-1.5">
                <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                No Accounts or Cookies
              </span>
              <span className="inline-flex items-center gap-1.5">
                <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                Up to 1,500 Pages
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 3. VISUAL BOOK EXPERIENCE SHOWCASE                        */}
      {/* ========================================================= */}
      <section id="experience" className="py-20 sm:py-28 px-6 sm:px-10 bg-[#161412] border-y border-[#2D2824]">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <span className="text-xs uppercase tracking-widest text-[#E0A96D] font-semibold">
              The Reader Experience
            </span>
            <h2 className="font-serif text-3xl sm:text-5xl text-[#FAF6F0] font-normal mt-3 mb-4">
              Real book physics in your browser
            </h2>
            <p className="text-base text-[#C2BCB2] font-normal max-w-xl mx-auto leading-relaxed">
              Every detail is engineered to recreate the quiet comfort of reading a physical volume under a warm desk lamp.
            </p>
          </div>

          {/* Book Presentation Canvas Mock */}
          <div className="relative mx-auto max-w-4xl rounded-3xl bg-[#1C1A18] p-8 sm:p-12 border border-[#352F29] shadow-2xl">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 relative bg-[#FAF5EC] rounded-2xl p-6 sm:p-10 shadow-lg text-[#1C1A18]">
              {/* Left Page Mock */}
              <div className="flex flex-col justify-between space-y-6">
                <div>
                  <span className="text-[10px] uppercase font-mono tracking-widest text-stone-500 font-semibold">
                    The Art of Reading · Chapter I
                  </span>
                  <h3 className="font-serif text-2xl text-stone-900 font-bold mt-2 mb-3">
                    Spatial Memory in Books
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-700 leading-relaxed font-serif">
                    When digital documents are reduced to endless vertical feeds, reading loses tactile orientation.
                    By preserving facing spreads, physical page bends, and paper shadows, Leaf brings depth back to digital reading.
                  </p>
                </div>
                <div className="pt-4 border-t border-stone-300 flex justify-between items-center text-[11px] text-stone-600 font-mono">
                  <span>Page 14</span>
                  <span>Spread 7 of 48</span>
                </div>
              </div>

              {/* Right Page Mock */}
              <div className="flex flex-col justify-between space-y-6">
                <div>
                  <span className="text-[10px] uppercase font-mono tracking-widest text-[#8A5A36] font-semibold">
                    Interactive Curl
                  </span>
                  <h3 className="font-serif text-2xl text-stone-900 font-bold mt-2 mb-3">
                    Fluid Drag Gestures
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-700 leading-relaxed font-serif">
                    Click and drag anywhere on the page corner. Custom GLSL vertex deformation shaders compute authentic paper curvature
                    and underside shadow gradients in real time at 60 FPS.
                  </p>
                </div>
                <div className="pt-4 border-t border-stone-300 flex justify-between items-center text-[11px] text-stone-600 font-mono">
                  <span>Page 15</span>
                  <span className="text-emerald-800 font-medium">🖐️ Tactile Hand Ready</span>
                </div>
              </div>

              {/* Central Spine Gutter Shadow */}
              <div className="hidden md:block absolute left-1/2 top-0 bottom-0 w-px bg-gradient-to-b from-transparent via-stone-400 to-transparent -translate-x-1/2" />
            </div>

            {/* Performance Indicators Grid */}
            <div className="mt-8 pt-8 border-t border-[#352F29] grid grid-cols-2 sm:grid-cols-4 gap-6 text-center">
              <div>
                <span className="block text-sm font-semibold text-[#FAF6F0]">Flat sRGB #FFFFFF</span>
                <span className="text-xs text-[#A8A29E]">Pure color accuracy</span>
              </div>
              <div>
                <span className="block text-sm font-semibold text-[#FAF6F0]">60 FPS Turning</span>
                <span className="text-xs text-[#A8A29E]">GLSL vertex curl</span>
              </div>
              <div>
                <span className="block text-sm font-semibold text-[#FAF6F0]">Smart Zoom</span>
                <span className="text-xs text-[#A8A29E]">100% to 220% scale</span>
              </div>
              <div>
                <span className="block text-sm font-semibold text-[#FAF6F0]">Zero Cloud Uploads</span>
                <span className="text-xs text-[#A8A29E]">100% Client-Only</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 4. CORE FEATURES (BENTO GRID)                             */}
      {/* ========================================================= */}
      <section id="features" className="py-20 sm:py-28 px-6 sm:px-10 max-w-6xl mx-auto w-full">
        <div className="text-center mb-16">
          <span className="text-xs uppercase tracking-widest text-[#E0A96D] font-semibold">
            Capabilities
          </span>
          <h2 className="font-serif text-3xl sm:text-5xl text-[#FAF6F0] font-normal mt-3 mb-4">
            Engineered for pure focus
          </h2>
          <p className="text-base text-[#C2BCB2] font-normal max-w-lg mx-auto leading-relaxed">
            Every feature is designed to disappear into the background so you can immerse yourself in reading.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Feature 1 */}
          <div className="bg-[#181614] rounded-3xl p-8 border border-[#2D2824] shadow-md hover:border-[#E0A96D]/40 transition-all flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-2xl bg-[#26221E] text-[#E0A96D] flex items-center justify-center font-bold text-sm mb-6 border border-[#3E3731]">
                3D
              </div>
              <h3 className="font-serif text-xl font-bold text-[#FAF6F0] mb-2">
                Physical Vertex Curl
              </h3>
              <p className="text-sm text-[#C2BCB2] leading-relaxed">
                Pages do not simply slide horizontally. Custom Three.js GLSL shaders calculate realistic paper bend,
                curling cones, cylindrical radii, and ambient lighting as you pull.
              </p>
            </div>
            <div className="mt-8 pt-4 border-t border-[#2D2824] text-xs text-[#A8A29E] font-mono">
              Smooth 60 FPS performance
            </div>
          </div>

          {/* Feature 2 */}
          <div className="bg-[#181614] rounded-3xl p-8 border border-[#2D2824] shadow-md hover:border-[#E0A96D]/40 transition-all flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-2xl bg-emerald-950/60 text-emerald-400 flex items-center justify-center font-bold text-sm mb-6 border border-emerald-800/60">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h3 className="font-serif text-xl font-bold text-[#FAF6F0] mb-2">
                Zero Cloud Uploads
              </h3>
              <p className="text-sm text-[#C2BCB2] leading-relaxed">
                Your PDF never touches an API route or remote cloud storage. Every page is decoded directly in your
                browser’s volatile memory and erased the moment you close the tab.
              </p>
            </div>
            <div className="mt-8 pt-4 border-t border-[#2D2824] text-xs text-emerald-400 font-medium">
              100% local WebAssembly decoding
            </div>
          </div>

          {/* Feature 3 */}
          <div className="bg-[#181614] rounded-3xl p-8 border border-[#2D2824] shadow-md hover:border-[#E0A96D]/40 transition-all flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-2xl bg-[#26221E] text-[#E0A96D] flex items-center justify-center font-bold text-sm mb-6 border border-[#3E3731]">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 11.5V14m0-2.5v-6a1.5 1.5 0 113 0m-3 6a1.5 1.5 0 00-3 0v2a7.5 7.5 0 0015 0v-5a1.5 1.5 0 00-3 0m-6-3V11m0-5.5v-1a1.5 1.5 0 013 0v1m0 0V11m0-5.5a1.5 1.5 0 013 0v3m0 0V11" />
                </svg>
              </div>
              <h3 className="font-serif text-xl font-bold text-[#FAF6F0] mb-2">
                Tactile Hand Overlay
              </h3>
              <p className="text-sm text-[#C2BCB2] leading-relaxed">
                A natural, photographic hand overlay rests at the corner of the leaf. It tracks your drag gesture,
                pinches the paper, and settles back smoothly with zero React re-renders.
              </p>
            </div>
            <div className="mt-8 pt-4 border-t border-[#2D2824] text-xs text-[#A8A29E] font-mono">
              Compositor-only transforms
            </div>
          </div>

          {/* Feature 4 */}
          <div className="bg-[#181614] rounded-3xl p-8 border border-[#2D2824] shadow-md hover:border-[#E0A96D]/40 transition-all flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-2xl bg-[#26221E] text-[#E0A96D] flex items-center justify-center font-bold text-sm mb-6 border border-[#3E3731]">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
              </div>
              <h3 className="font-serif text-xl font-bold text-[#FAF6F0] mb-2">
                Spread & Single Modes
              </h3>
              <p className="text-sm text-[#C2BCB2] leading-relaxed">
                Enjoy two-page spreads on wide desktop displays, and toggle or automatically adapt to
                single-page view on mobile phones and portrait tablets.
              </p>
            </div>
            <div className="mt-8 pt-4 border-t border-[#2D2824] text-xs text-[#A8A29E] font-mono">
              Press &ldquo;M&rdquo; to toggle mode
            </div>
          </div>

          {/* Feature 5 */}
          <div className="bg-[#181614] rounded-3xl p-8 border border-[#2D2824] shadow-md hover:border-[#E0A96D]/40 transition-all flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-2xl bg-[#26221E] text-[#E0A96D] flex items-center justify-center font-bold text-sm mb-6 border border-[#3E3731]">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16m-7 6h7" />
                </svg>
              </div>
              <h3 className="font-serif text-xl font-bold text-[#FAF6F0] mb-2">
                Selectable Vector Text
              </h3>
              <p className="text-sm text-[#C2BCB2] leading-relaxed">
                Toggle text-select mode (`T` key) anytime to highlight, copy, and search vector text directly over the
                rendered pages. Navigate complex books via the slide-over table of contents.
              </p>
            </div>
            <div className="mt-8 pt-4 border-t border-[#2D2824] text-xs text-[#A8A29E] font-mono">
              Press &ldquo;T&rdquo; for text select
            </div>
          </div>

          {/* Feature 6 */}
          <div className="bg-[#181614] rounded-3xl p-8 border border-[#2D2824] shadow-md hover:border-[#E0A96D]/40 transition-all flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-2xl bg-[#26221E] text-[#E0A96D] flex items-center justify-center font-bold text-sm mb-6 border border-[#3E3731]">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <h3 className="font-serif text-xl font-bold text-[#FAF6F0] mb-2">
                Adaptive GPU Budgeting
              </h3>
              <p className="text-sm text-[#C2BCB2] leading-relaxed">
                An intelligent LRU texture cache with strict memory bounds ensures the reader never crashes or exhausts
                device RAM, even across 1,500-page academic texts.
              </p>
            </div>
            <div className="mt-8 pt-4 border-t border-[#2D2824] text-xs text-[#A8A29E] font-mono">
              160 MB desktop budget cap
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 5. PRIVACY & SECURITY COMPARISON                          */}
      {/* ========================================================= */}
      <section id="privacy" className="py-20 sm:py-28 px-6 sm:px-10 bg-[#161412] border-y border-[#2D2824]">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-16">
            <span className="text-xs uppercase tracking-widest text-emerald-400 font-semibold">
              Security Guarantee
            </span>
            <h2 className="font-serif text-3xl sm:text-5xl text-[#FAF6F0] font-normal mt-3 mb-4">
              Your documents stay on your machine
            </h2>
            <p className="text-base text-[#C2BCB2] font-normal max-w-lg mx-auto leading-relaxed">
              Why client-side processing is the ultimate guarantee of personal data sovereignty.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Standard Cloud Readers */}
            <div className="p-8 rounded-3xl bg-[#1C1A18] border border-[#2D2824] text-[#FAF6F0] space-y-5">
              <div className="flex items-center gap-2 text-stone-400 font-semibold text-xs uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-stone-500" />
                <span>Typical Cloud PDF Tools</span>
              </div>
              <ul className="space-y-4 text-xs sm:text-sm text-[#C2BCB2]">
                <li className="flex items-start gap-3">
                  <span className="text-red-400 font-bold shrink-0">✕</span>
                  <span>Files uploaded to remote cloud servers and third-party storage.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-red-400 font-bold shrink-0">✕</span>
                  <span>Persistent account requirements and telemetry tracking.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-red-400 font-bold shrink-0">✕</span>
                  <span>Reading latency dependent on server connection speeds.</span>
                </li>
              </ul>
            </div>

            {/* Leaf Reader */}
            <div className="p-8 rounded-3xl bg-[#1C1A18] border border-emerald-500/40 text-[#FAF6F0] space-y-5 shadow-lg shadow-emerald-950/20">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold text-xs uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Leaf 3D Reader Engine</span>
              </div>
              <ul className="space-y-4 text-xs sm:text-sm text-[#FAF6F0]">
                <li className="flex items-start gap-3">
                  <span className="text-emerald-400 font-bold shrink-0">✓</span>
                  <span><strong>100% In-Browser Memory:</strong> Not a single byte ever leaves your device.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-emerald-400 font-bold shrink-0">✓</span>
                  <span><strong>Zero Accounts & Cookies:</strong> Fully stateless, one-session architecture.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-emerald-400 font-bold shrink-0">✓</span>
                  <span><strong>Instant RAM Clearance:</strong> Closing the tab immediately destroys all cached textures.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 6. KEYBOARD CONTROLS GUIDE                                */}
      {/* ========================================================= */}
      <section id="shortcuts" className="py-20 sm:py-28 px-6 sm:px-10 max-w-5xl mx-auto w-full">
        <div className="text-center mb-16">
          <span className="text-xs uppercase tracking-widest text-[#E0A96D] font-semibold">
            Keyboard Map
          </span>
          <h2 className="font-serif text-3xl sm:text-5xl text-[#FAF6F0] font-normal mt-3 mb-4">
            Navigation at your fingertips
          </h2>
          <p className="text-base text-[#C2BCB2] font-normal max-w-md mx-auto leading-relaxed">
            Fast, responsive keyboard shortcuts designed for frictionless reading sessions.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-6 rounded-2xl bg-[#181614] border border-[#2D2824] text-center shadow-md">
            <kbd className="px-3 py-1.5 rounded-lg bg-[#26221E] text-[#E0A96D] text-xs font-mono font-semibold border border-[#3E3731] inline-block mb-3 shadow-inner">
              ← / →
            </kbd>
            <h4 className="text-sm font-semibold text-[#FAF6F0]">Turn Pages</h4>
            <p className="text-xs text-[#A8A29E] mt-1">Previous or next spread</p>
          </div>

          <div className="p-6 rounded-2xl bg-[#181614] border border-[#2D2824] text-center shadow-md">
            <kbd className="px-3 py-1.5 rounded-lg bg-[#26221E] text-[#E0A96D] text-xs font-mono font-semibold border border-[#3E3731] inline-block mb-3 shadow-inner">
              Drag Corner
            </kbd>
            <h4 className="text-sm font-semibold text-[#FAF6F0]">Physical Curl</h4>
            <p className="text-xs text-[#A8A29E] mt-1">Pull page like paper</p>
          </div>

          <div className="p-6 rounded-2xl bg-[#181614] border border-[#2D2824] text-center shadow-md">
            <kbd className="px-3 py-1.5 rounded-lg bg-[#26221E] text-[#E0A96D] text-xs font-mono font-semibold border border-[#3E3731] inline-block mb-3 shadow-inner">
              + / - / 0
            </kbd>
            <h4 className="text-sm font-semibold text-[#FAF6F0]">Zoom Control</h4>
            <p className="text-xs text-[#A8A29E] mt-1">100% to 220% scale</p>
          </div>

          <div className="p-6 rounded-2xl bg-[#181614] border border-[#2D2824] text-center shadow-md">
            <kbd className="px-3 py-1.5 rounded-lg bg-[#26221E] text-[#E0A96D] text-xs font-mono font-semibold border border-[#3E3731] inline-block mb-3 shadow-inner">
              M
            </kbd>
            <h4 className="text-sm font-semibold text-[#FAF6F0]">Switch Mode</h4>
            <p className="text-xs text-[#A8A29E] mt-1">Toggle Single / Spread</p>
          </div>

          <div className="p-6 rounded-2xl bg-[#181614] border border-[#2D2824] text-center shadow-md">
            <kbd className="px-3 py-1.5 rounded-lg bg-[#26221E] text-[#E0A96D] text-xs font-mono font-semibold border border-[#3E3731] inline-block mb-3 shadow-inner">
              T
            </kbd>
            <h4 className="text-sm font-semibold text-[#FAF6F0]">Text Selection</h4>
            <p className="text-xs text-[#A8A29E] mt-1">Highlight & copy words</p>
          </div>

          <div className="p-6 rounded-2xl bg-[#181614] border border-[#2D2824] text-center shadow-md">
            <kbd className="px-3 py-1.5 rounded-lg bg-[#26221E] text-[#E0A96D] text-xs font-mono font-semibold border border-[#3E3731] inline-block mb-3 shadow-inner">
              F
            </kbd>
            <h4 className="text-sm font-semibold text-[#FAF6F0]">Fullscreen</h4>
            <p className="text-xs text-[#A8A29E] mt-1">Distraction-free reading</p>
          </div>

          <div className="p-6 rounded-2xl bg-[#181614] border border-[#2D2824] text-center shadow-md">
            <kbd className="px-3 py-1.5 rounded-lg bg-[#26221E] text-[#E0A96D] text-xs font-mono font-semibold border border-[#3E3731] inline-block mb-3 shadow-inner">
              Esc
            </kbd>
            <h4 className="text-sm font-semibold text-[#FAF6F0]">Close Panes</h4>
            <p className="text-xs text-[#A8A29E] mt-1">Dismiss table of contents</p>
          </div>

          <div className="p-6 rounded-2xl bg-[#181614] border border-[#2D2824] text-center shadow-md">
            <kbd className="px-3 py-1.5 rounded-lg bg-[#26221E] text-[#E0A96D] text-xs font-mono font-semibold border border-[#3E3731] inline-block mb-3 shadow-inner">
              Home / End
            </kbd>
            <h4 className="text-sm font-semibold text-[#FAF6F0]">First / Last</h4>
            <p className="text-xs text-[#A8A29E] mt-1">Jump to start or finish</p>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 7. BOTTOM CTA SECTION                                     */}
      {/* ========================================================= */}
      <section className="py-20 sm:py-28 px-6 sm:px-10 max-w-5xl mx-auto w-full">
        <div className="rounded-3xl bg-[#1C1A18] text-[#FAF6F0] p-10 sm:p-16 text-center border border-[#352F29] shadow-2xl relative overflow-hidden">
          {/* Subtle warm ambient highlight */}
          <div className="absolute top-0 right-0 w-80 h-80 bg-[#E0A96D]/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 max-w-xl mx-auto space-y-6">
            <h2 className="font-serif text-3xl sm:text-5xl font-normal tracking-tight">
              Ready to rediscover reading?
            </h2>
            <p className="text-sm sm:text-base text-[#C2BCB2] font-light leading-relaxed">
              Open any PDF on your machine, or test drive our interactive sample book in one click.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-7 py-3.5 rounded-xl bg-[#E0A96D] hover:bg-[#D4955A] text-[#121110] font-semibold text-xs sm:text-sm shadow-md active:scale-95 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A96D]"
              >
                Choose PDF from Device
              </button>
              <button
                type="button"
                onClick={handleLoadSample}
                className="px-6 py-3.5 rounded-xl bg-[#26221E] hover:bg-[#302B26] text-[#FAF6F0] font-medium text-xs sm:text-sm border border-[#3E3731] active:scale-95 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A96D] inline-flex items-center gap-2"
              >
                <span>✨</span>
                <span>Launch Sample Book</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 8. FOOTER & CREATOR ATTRIBUTION                           */}
      {/* ========================================================= */}
      <footer className="w-full bg-[#0F0E0D] border-t border-[#2D2824] py-12 px-6 sm:px-10 text-xs text-[#A8A29E]">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6 text-center sm:text-left">
          <div className="space-y-1.5">
            <div className="flex items-center justify-center sm:justify-start gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E0A96D]" />
              <span className="font-serif font-bold text-[#FAF6F0] text-sm tracking-wide">Leaf 3D Book Reader</span>
            </div>
            <p className="text-xs text-[#C2BCB2]">
              Created with passion by <span className="font-semibold text-[#FAF6F0]">Muhammad Waleed Khan</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-[#C2BCB2]">
            <Link href="/terms" className="hover:text-[#E0A96D] transition-colors">
              Terms of Service
            </Link>
            <Link href="/terms#privacy" className="hover:text-[#E0A96D] transition-colors">
              Privacy Notice
            </Link>
            <a
              href="https://github.com"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#E0A96D] transition-colors"
            >
              GitHub
            </a>
          </div>

          <div className="text-[11px] text-stone-500 font-mono">
            © <DynamicYear /> Leaf · Client-only document viewer
          </div>
        </div>
      </footer>

      {/* ========================================================= */}
      {/* 9. ENCRYPTED PDF PASSWORD MODAL                           */}
      {/* ========================================================= */}
      {isPasswordModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="password-modal-title"
        >
          <div
            ref={modalRef}
            className="w-full max-w-sm bg-[#1C1A18] rounded-3xl shadow-2xl border border-[#3E3731] p-6 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-950/60 flex items-center justify-center text-amber-400 border border-amber-800/60">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <div>
                <h2 id="password-modal-title" className="text-base font-serif font-bold text-[#FAF6F0]">
                  Password Required
                </h2>
                <p className="text-xs text-[#A8A29E]">
                  This document is encrypted.
                </p>
              </div>
            </div>

            {errorCode === 'WRONG_PASSWORD' && (
              <div className="p-2.5 rounded-xl bg-red-950/60 text-red-200 text-xs font-medium border border-red-800/60">
                Incorrect password. Please try again.
              </div>
            )}

            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <label htmlFor="modal-password-input" className="block text-xs font-medium text-[#C2BCB2] mb-1">
                  Document Password
                </label>
                <input
                  id="modal-password-input"
                  ref={passwordInputRef}
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  className="w-full px-3.5 py-2.5 bg-[#121110] border border-[#3E3731] rounded-xl text-sm text-[#FAF6F0] placeholder:text-stone-600 focus:outline-none focus:ring-2 focus:ring-[#E0A96D]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCancelPassword}
                  className="px-3.5 py-2 text-xs font-semibold text-[#C2BCB2] hover:text-[#FAF6F0] rounded-xl hover:bg-[#26221E] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={passwordInput.trim().length === 0}
                  className="px-4 py-2 bg-[#E0A96D] hover:bg-[#D4955A] text-[#121110] text-xs font-semibold rounded-xl shadow-md disabled:opacity-50 cursor-pointer"
                >
                  Unlock Document
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
