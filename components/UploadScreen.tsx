'use client';

import Link from 'next/link';
import { ChangeEvent, DragEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { getLimits } from '@/lib/pdf/limits';
import { PdfErrorCode } from '@/lib/pdf/loadDocument';
import { useBookStore } from '@/store/bookStore';

function getErrorMessage(code: PdfErrorCode | null, message?: string | null): string {
  const limits = getLimits();
  const maxMb = Math.round(limits.maxFileSize / (1024 * 1024));

  switch (code) {
    case 'TOO_LARGE':
      return `This file exceeds the maximum size limit of ${maxMb} MB. Please choose a smaller PDF.`;
    case 'TOO_MANY_PAGES':
      return `This document exceeds the limit of ${limits.maxPages} pages. Please select a shorter document.`;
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
  const limits = getLimits();
  const maxMb = Math.round(limits.maxFileSize / (1024 * 1024));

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
    // Clear value so re-selecting the exact same file fires change event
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
    <main className="min-h-screen w-full bg-gradient-to-b from-[#FAF8F5] via-[#F7F3EC] to-[#FAF8F5] text-stone-900 flex flex-col justify-between p-6 sm:p-10 relative select-none">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="sr-only"
        onChange={handleFileSelect}
        aria-label="Upload PDF File"
      />

      {/* Top Header */}
      <header className="flex justify-between items-center max-w-5xl mx-auto w-full pt-2 sm:pt-4">
        <div className="flex items-center gap-3">
          <div className="relative flex items-center justify-center">
            <span className="w-3.5 h-3.5 rounded-full bg-[#8B5E3C]" aria-hidden="true" />
            <span className="absolute w-5 h-5 rounded-full bg-[#8B5E3C]/20 animate-ping" aria-hidden="true" />
          </div>
          <div className="flex flex-col">
            <span className="font-serif tracking-wide text-xl text-stone-900 font-semibold leading-none">
              Leaf
            </span>
            <span className="text-[11px] text-stone-500 font-sans tracking-tight">
              3D Book Reader
            </span>
          </div>
        </div>

        <nav className="flex items-center gap-4 text-xs font-medium text-stone-600">
          <Link
            href="/terms"
            className="hover:text-stone-900 transition-colors py-1 px-2.5 rounded-lg hover:bg-stone-200/60"
          >
            Privacy & Terms
          </Link>
          <a
            href="https://github.com"
            target="_blank"
            rel="noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 py-1 px-3 rounded-lg bg-white/80 hover:bg-white text-stone-700 border border-stone-200/80 shadow-2xs transition-all hover:shadow-xs"
          >
            <span>v1.0</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>Client-Only</span>
          </a>
        </nav>
      </header>

      {/* Center Hero & Upload Zone */}
      <div className="max-w-2xl mx-auto w-full py-8 sm:py-12 flex flex-col items-center">
        {/* Hero Title & Pill */}
        <div className="text-center mb-8 flex flex-col items-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#8B5E3C]/10 border border-[#8B5E3C]/20 text-[#8B5E3C] text-xs font-medium mb-4 shadow-2xs backdrop-blur-xs">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            <span>Realistic 3D Curl Physics · Zero Cloud Uploads</span>
          </div>

          <h1 className="font-serif text-3xl sm:text-5xl text-stone-900 font-normal tracking-tight mb-3">
            Read without distractions
          </h1>
          <p className="text-sm sm:text-base text-stone-600 font-light max-w-lg mx-auto leading-relaxed">
            Experience books and documents with natural physical page turns, high-fidelity typography, and complete local privacy.
          </p>
        </div>

        {/* Drop Zone */}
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
          className={`w-full rounded-3xl border-2 border-dashed p-8 sm:p-12 flex flex-col items-center justify-center text-center transition-all duration-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C] focus-visible:ring-offset-2 ${
            isDragOver
              ? 'border-[#8B5E3C] bg-[#8B5E3C]/10 scale-[1.01] shadow-md ring-4 ring-[#8B5E3C]/10'
              : 'border-stone-300/80 bg-white/80 hover:border-[#8B5E3C]/60 hover:bg-white shadow-sm hover:shadow-md'
          } ${isLoading ? 'pointer-events-none opacity-85' : ''}`}
        >
          {/* Animated Icon / Progress */}
          <div className="w-16 h-16 rounded-2xl bg-[#FAF6F0] border border-[#8B5E3C]/15 flex items-center justify-center text-[#8B5E3C] mb-5 shadow-xs group-hover:scale-105 transition-transform">
            {isLoading ? (
              <svg className="animate-spin w-7 h-7 text-[#8B5E3C]" viewBox="0 0 24 24" fill="none">
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="3"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                />
              </svg>
            ) : (
              <svg
                className="w-7 h-7"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.75}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 4v12m0 0l-4-4m4 4l4-4M4 18h16"
                />
              </svg>
            )}
          </div>

          <p className="text-base sm:text-lg font-medium text-stone-800 mb-1">
            {isLoading ? 'Preparing book leaves...' : 'Drop your PDF here'}
          </p>
          <p className="text-xs sm:text-sm text-stone-500 mb-6">
            {isLoading
              ? `${progress}% compiled`
              : `Supports PDF files up to ${maxMb} MB · No size limits sent to cloud`}
          </p>

          {!isLoading && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                className="px-6 py-2.5 rounded-xl bg-[#8B5E3C] text-white text-xs sm:text-sm font-medium tracking-wide shadow-sm hover:bg-[#724C30] active:scale-95 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#8B5E3C] cursor-pointer"
              >
                Choose PDF
              </button>
              <button
                type="button"
                onClick={handleLoadSample}
                className="px-5 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200/90 text-stone-800 text-xs sm:text-sm font-medium tracking-wide border border-stone-200/70 shadow-2xs active:scale-95 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#8B5E3C] cursor-pointer inline-flex items-center gap-1.5"
              >
                <span>✨</span>
                <span>Try Sample Book</span>
              </button>
            </div>
          )}

          {/* Progress Bar */}
          {isLoading && (
            <div className="w-56 bg-stone-200 h-2 rounded-full overflow-hidden mt-3 shadow-inner">
              <div
                className="bg-[#8B5E3C] h-full transition-all duration-300"
                style={{ width: `${Math.max(8, progress)}%` }}
              />
            </div>
          )}
        </div>

        {/* Error Notification */}
        {isError && (
          <div
            role="alert"
            className="mt-6 w-full p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-amber-900 text-xs sm:text-sm flex items-start gap-3 shadow-sm animate-fade-in"
          >
            <svg
              className="w-5 h-5 text-amber-700 shrink-0 mt-0.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
            <div>
              <p className="font-semibold">{getErrorMessage(errorCode, errorMessage)}</p>
            </div>
          </div>
        )}

        {/* Feature Highlights Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mt-10 w-full">
          <div className="bg-white/70 border border-stone-200/70 rounded-2xl p-4 shadow-2xs hover:bg-white transition-colors">
            <div className="w-8 h-8 rounded-lg bg-[#8B5E3C]/10 text-[#8B5E3C] flex items-center justify-center font-bold text-sm mb-2.5">
              3D
            </div>
            <h3 className="font-serif font-semibold text-stone-800 text-sm mb-1">
              GPU Vertex Curl
            </h3>
            <p className="text-xs text-stone-500 leading-relaxed">
              Custom GLSL shaders simulate authentic paper bend, skew, and ambient lighting.
            </p>
          </div>

          <div className="bg-white/70 border border-stone-200/70 rounded-2xl p-4 shadow-2xs hover:bg-white transition-colors">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-sm mb-2.5">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <h3 className="font-serif font-semibold text-stone-800 text-sm mb-1">
              Zero Cloud Uploads
            </h3>
            <p className="text-xs text-stone-500 leading-relaxed">
              Every page is parsed locally in browser memory. Nothing ever leaves your device.
            </p>
          </div>

          <div className="bg-white/70 border border-stone-200/70 rounded-2xl p-4 shadow-2xs hover:bg-white transition-colors">
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-800 flex items-center justify-center font-bold text-sm mb-2.5">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </div>
            <h3 className="font-serif font-semibold text-stone-800 text-sm mb-1">
              Dual & Single Modes
            </h3>
            <p className="text-xs text-stone-500 leading-relaxed">
              Open spreads on desktop monitors and fluid single leaf mode for tablets & phones.
            </p>
          </div>
        </div>

        {/* Keyboard Shortcuts Hint Bar */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-2 text-[11px] text-stone-500">
          <span className="font-medium text-stone-600">Quick Controls:</span>
          <span className="px-2 py-0.5 rounded-md bg-stone-200/70 text-stone-700 font-mono">
            ← / → Turn
          </span>
          <span className="px-2 py-0.5 rounded-md bg-stone-200/70 text-stone-700 font-mono">
            Drag Corner
          </span>
          <span className="px-2 py-0.5 rounded-md bg-stone-200/70 text-stone-700 font-mono">
            T Text Select
          </span>
          <span className="px-2 py-0.5 rounded-md bg-stone-200/70 text-stone-700 font-mono">
            F Fullscreen
          </span>
        </div>
      </div>

      {/* Footer / Privacy Guarantee */}
      <footer className="text-center text-xs text-stone-500 pb-4 max-w-2xl mx-auto w-full border-t border-stone-200/50 pt-6">
        <div className="flex items-center justify-center gap-1.5 mb-1 text-stone-700 font-medium">
          <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          <span>Your file stays on your device.</span>
        </div>
        <p className="text-[11px] text-stone-500 mb-2">
          No cloud uploads. No servers. Everything parses in your browser.
        </p>
        <div className="flex items-center justify-center gap-4 text-[11px] text-stone-500">
          <Link href="/terms" className="hover:text-stone-800 underline underline-offset-2">
            Terms of Service
          </Link>
          <span>·</span>
          <Link href="/terms#privacy" className="hover:text-stone-800 underline underline-offset-2">
            Privacy Policy
          </Link>
        </div>
      </footer>

      {/* Password Modal */}
      {isPasswordModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="password-modal-title"
        >
          <div
            ref={modalRef}
            className="w-full max-w-sm bg-white rounded-2xl shadow-xl border border-stone-200 p-6 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center text-amber-800">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <div>
                <h2 id="password-modal-title" className="text-base font-serif font-bold text-stone-800">
                  Password Required
                </h2>
                <p className="text-xs text-stone-500">
                  This document is encrypted.
                </p>
              </div>
            </div>

            {errorCode === 'WRONG_PASSWORD' && (
              <div className="p-2.5 rounded bg-red-50 text-red-700 text-xs font-medium border border-red-200">
                Incorrect password. Please try again.
              </div>
            )}

            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <label htmlFor="modal-password-input" className="block text-xs font-medium text-stone-700 mb-1">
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
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#8B5E3C]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCancelPassword}
                  className="px-3 py-2 text-xs font-semibold text-stone-600 hover:text-stone-800 rounded-lg hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={passwordInput.trim().length === 0}
                  className="px-4 py-2 bg-[#8B5E3C] hover:bg-[#724C30] text-white text-xs font-semibold rounded-lg shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  Unlock Document
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
