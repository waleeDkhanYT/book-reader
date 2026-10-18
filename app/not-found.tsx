import type { Metadata } from 'next';
import Link from 'next/link';
import { DynamicYear } from '@/components/DynamicYear';

export const metadata: Metadata = {
  title: 'Page Not Found — Leaf Book Reader',
  description: 'The requested page could not be found.',
};

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#121110] text-[#FAF6F0] flex flex-col justify-between selection:bg-[#E0A96D]/30 font-sans antialiased">
      {/* Top Header */}
      <header className="max-w-4xl mx-auto w-full px-6 py-6 flex items-center justify-between">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-[#FAF6F0] hover:text-[#E0A96D] transition-colors"
        >
          <span className="w-3 h-3 rounded-full bg-[#E0A96D]" />
          <span className="font-serif tracking-wide text-lg font-semibold">Leaf</span>
        </Link>
      </header>

      {/* Hero 404 Area */}
      <main className="max-w-xl mx-auto w-full px-6 py-12 flex flex-col items-center text-center">
        <div className="w-20 h-20 rounded-3xl bg-[#26221E] border border-[#3E3731] text-[#E0A96D] flex items-center justify-center mb-6 shadow-md">
          <svg
            className="w-10 h-10"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
            />
          </svg>
        </div>

        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#26221E] text-[#E0A96D] border border-[#3E3731] mb-3 tracking-wider uppercase">
          404 · Missing Page
        </span>

        <h1 className="font-serif text-3xl sm:text-4xl text-[#FAF6F0] font-normal tracking-tight mb-3">
          This page has turned
        </h1>

        <p className="text-[#C2BCB2] text-sm sm:text-base font-normal max-w-md mx-auto mb-8 leading-relaxed">
          The chapter you were looking for doesn&rsquo;t exist or has moved. Return to the book reader to open and enjoy your documents.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="px-6 py-2.5 rounded-xl bg-[#E0A96D] hover:bg-[#D4955A] text-[#121110] text-sm font-semibold tracking-wide shadow-md transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A96D]"
          >
            Return to Reader
          </Link>
          <Link
            href="/terms"
            className="px-5 py-2.5 rounded-xl bg-[#26221E] hover:bg-[#302B26] border border-[#3E3731] text-[#FAF6F0] text-sm font-medium transition-all"
          >
            Terms & Privacy
          </Link>
        </div>
      </main>

      {/* Footer */}
      <footer className="text-center text-xs text-[#A8A29E] py-8 border-t border-[#2D2824] max-w-4xl mx-auto w-full px-6">
        <p>© <DynamicYear /> Leaf Book Reader · Client-Only Document Viewer</p>
      </footer>
    </div>
  );
}
