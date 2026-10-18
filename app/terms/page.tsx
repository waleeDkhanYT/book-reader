import type { Metadata } from 'next';
import Link from 'next/link';
import { DynamicYear } from '@/components/DynamicYear';

export const metadata: Metadata = {
  title: 'Terms of Service & Privacy Policy — Leaf Book Reader',
  description: 'Leaf is an entirely client-side, zero-upload PDF reader. Learn about our commitment to privacy and terms of use.',
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#121110] text-[#FAF6F0] flex flex-col justify-between selection:bg-[#E0A96D]/30 font-sans antialiased">
      {/* Top Navigation */}
      <header className="border-b border-[#2D2824] bg-[#121110]/80 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[#FAF6F0] hover:text-[#E0A96D] transition-colors group"
          >
            <span className="w-3.5 h-3.5 rounded-full bg-[#E0A96D] group-hover:scale-110 transition-transform" />
            <span className="font-serif tracking-wide text-lg font-semibold">Leaf</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#26221E] hover:bg-[#302B26] text-[#FAF6F0] text-xs sm:text-sm font-medium border border-[#3E3731] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A96D]"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Reader
          </Link>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-4xl mx-auto px-6 py-12 flex-1 w-full">
        <div className="bg-[#1C1A18] rounded-3xl p-8 sm:p-12 shadow-xl border border-[#2D2824] space-y-12">
          {/* Header Section */}
          <div className="border-b border-[#2D2824] pb-8">
            <span className="text-xs uppercase tracking-widest text-[#E0A96D] font-semibold">
              Legal & Privacy
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl text-[#FAF6F0] font-normal mt-2 mb-4">
              Terms of Service & Privacy Notice
            </h1>
            <p className="text-[#A8A29E] text-sm">
              Last updated: October 2026 · Leaf Book Reader Engine
            </p>
          </div>

          {/* Privacy Notice Anchor Section */}
          <section id="privacy" className="space-y-4">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-md bg-emerald-950/60 text-emerald-400 border border-emerald-800/60">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </span>
              <h2 className="font-serif text-2xl text-[#FAF6F0]">
                1. Privacy Policy: Zero Data Collection
              </h2>
            </div>

            <div className="bg-[#141210] rounded-2xl p-6 border border-[#2D2824] space-y-3 text-[#C2BCB2] text-sm leading-relaxed">
              <p className="font-medium text-[#FAF6F0]">
                Our core architectural principle: Your documents never leave your browser.
              </p>
              <ul className="list-disc pl-5 space-y-2 text-[#A8A29E]">
                <li>
                  <strong className="text-[#FAF6F0]">No Server Uploads:</strong> When you open or drag a PDF into Leaf, it is parsed directly in your device’s volatile memory using client-side WebAssembly / Web Workers.
                </li>
                <li>
                  <strong className="text-[#FAF6F0]">No Telemetry or Analytics:</strong> We do not track page views, reading speed, session duration, document titles, or interaction heatmaps.
                </li>
                <li>
                  <strong className="text-[#FAF6F0]">No User Accounts or Cookies:</strong> Leaf operates in a single, stateless session. No persistent tracking tokens, localStorage payloads, or third-party advertising cookies are stored.
                </li>
                <li>
                  <strong className="text-[#FAF6F0]">Instant Memory Clearance:</strong> When you refresh the page or close your browser tab, all rendered GPU textures, canvas buffers, and cached document objects are destroyed immediately.
                </li>
              </ul>
            </div>
          </section>

          {/* Terms of Service Section */}
          <section id="terms" className="space-y-4">
            <h2 className="font-serif text-2xl text-[#FAF6F0]">
              2. Terms of Service
            </h2>
            <div className="space-y-4 text-[#C2BCB2] text-sm leading-relaxed">
              <p>
                By accessing and using Leaf, you agree to these Terms of Service. If you do not agree with any part of these terms, you may cease using the service at any time.
              </p>

              <h3 className="font-serif text-lg text-[#FAF6F0] pt-2">Acceptable Use</h3>
              <p>
                Leaf is provided as a client-side reader for personal, educational, and professional document viewing. You are responsible for ensuring you have the legal right or copyright authorization to view and process any PDF documents you open within the application.
              </p>

              <h3 className="font-serif text-lg text-[#FAF6F0] pt-2">Intellectual Property</h3>
              <p>
                All rights, title, and ownership of any document you view remain strictly yours. Leaf claims no ownership, copyright, or licensing rights whatsoever to your files or their contents.
              </p>

              <h3 className="font-serif text-lg text-[#FAF6F0] pt-2">Disclaimer of Warranties</h3>
              <p>
                Leaf is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis without warranties of any kind, whether express or implied. While we strive for realistic physics, high performance, and robust compatibility across PDF standards, we do not warrant that operation will be error-free or uninterrupted across all hardware configurations.
              </p>
            </div>
          </section>

          {/* Technical Specifications */}
          <section className="space-y-4 border-t border-[#2D2824] pt-8">
            <h2 className="font-serif text-2xl text-[#FAF6F0]">
              3. Technology & Open Standards
            </h2>
            <p className="text-[#A8A29E] text-sm leading-relaxed">
              Leaf is built using modern open web technologies including React, Next.js, Three.js, React Three Fiber, and Mozilla&rsquo;s PDF.js project. GPU deformation shaders compute physical page turns in real-time without transmission of graphical assets.
            </p>
          </section>

          {/* Return CTA */}
          <div className="border-t border-[#2D2824] pt-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-[#A8A29E] text-xs">
              Questions or suggestions? Leaf runs 100% locally in your browser.
            </p>
            <Link
              href="/"
              className="px-5 py-2.5 rounded-xl bg-[#E0A96D] text-[#121110] hover:bg-[#D4955A] transition-colors text-sm font-semibold shadow-md"
            >
              Start Reading Now
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="text-center text-xs text-[#A8A29E] py-8 border-t border-[#2D2824] max-w-4xl mx-auto w-full px-6">
        <p>© <DynamicYear /> Leaf Book Reader · Client-Only Document Viewer</p>
      </footer>
    </div>
  );
}
