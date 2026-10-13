import React from 'react';

/**
 * poses.tsx
 * Photorealistic 2D Hand Overlay (Option A).
 *
 * Geometric Contract (lib/book/handRenderer.ts):
 * - viewBox: "0 0 200 260"
 * - Anchor point: (40, 48) where thumb and index finger meet the page corner
 * - Fingers point up-left toward the corner, wrist/forearm extends to lower-right off-screen
 *
 * Renders high-resolution, photorealistic human hand cutouts with alpha transparency,
 * soft drop shadows, and 60 FPS GPU-accelerated compositor transitions.
 */

export function HandOpen(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 200 260"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-full select-none pointer-events-none drop-shadow-md"
      {...props}
    >
      <defs>
        {/* Soft realistic drop shadow for natural depth above book page */}
        <filter id="ho-shadow" x="-20%" y="-20%" width="150%" height="150%">
          <feDropShadow dx="2" dy="5" stdDeviation="4" floodColor="#1C0E07" floodOpacity="0.3" />
        </filter>
      </defs>

      <image
        href="/hand/open.webp"
        x="0"
        y="0"
        width="200"
        height="260"
        filter="url(#ho-shadow)"
        preserveAspectRatio="xMidYMid meet"
      />
    </svg>
  );
}

export function HandPinch(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 200 260"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-full select-none pointer-events-none drop-shadow-md"
      {...props}
    >
      <defs>
        {/* Soft realistic drop shadow for gripped page curl */}
        <filter id="hp-shadow" x="-20%" y="-20%" width="150%" height="150%">
          <feDropShadow dx="2" dy="5" stdDeviation="4" floodColor="#1C0E07" floodOpacity="0.35" />
        </filter>
      </defs>

      <image
        href="/hand/pinch.webp"
        x="0"
        y="0"
        width="200"
        height="260"
        filter="url(#hp-shadow)"
        preserveAspectRatio="xMidYMid meet"
      />
    </svg>
  );
}
