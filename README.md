# PDF Book Reader

A realistic 3D curl page-turn book reader for your PDF files. It displays PDFs as an authentic open physical book with realistic inextensible page curling computed on GPU shaders, smooth click-and-drag page turning, responsive single-page mode on mobile devices, selectable text overlays, and an interactive hand overlay.

**Privacy-First & Client-Only**: The entire document processing, rendering, and 3D simulation happens 100% locally on your device in your browser. No files are uploaded to any server, no analytics are gathered, and no data is persisted.

---

## Architecture

The application is built with Next.js (App Router, TypeScript strict), Three.js, React Three Fiber (v9) with `frameloop="demand"`, Zustand, and PDF.js (legacy build executing in a client Web Worker). PDF pages are decoded locally, rendered to offscreen HTML canvases with median aspect-ratio letterboxing on pure white, and managed by an LRU texture cache that strictly adheres to GPU memory budgets. The 3D scene models turning pages using custom GLSL vertex shaders that deform plane geometries along inextensible cylindrical curl paths with dynamic shadows and edge-thickness lighting, driven at 60 fps with zero React state updates or re-renders per frame by applying pointer deltas and physical springs directly to shader uniforms and DOM transforms, paired with straight-on projected DOM text selection layers and an SVG vector hand overlay.

---

## Getting Started

### Prerequisites
- Node.js 18.18+ or 20+
- npm 9+

### Installation & Run

1. **Clone the repository**:
   ```bash
   git clone https://github.com/your-username/book-reader.git
   cd book-reader
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```
   *(The `postinstall` script automatically copies the PDF.js legacy worker, CMaps, and standard fonts into `public/pdfjs`)*.

3. **Run the development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser. Append `?debug=1` to inspect live performance stats (FPS, turn p50/p95, GPU textures/geometries, heap size) via the dev-only `PerfOverlay`.

4. **Production Build & Verification**:
   ```bash
   npm run build
   npm run start
   ```

5. **Test & Quality Checks**:
   ```bash
   npm run typecheck   # TypeScript strict type checking
   npm run lint        # ESLint static analysis
   npm run test        # Vitest unit & integration test suites
   ```

---

## Device Limits

| Limit | Desktop Profile | Mobile-Like Profile |
|---|---|---|
| **Max File Size** | 100 MB | 40 MB |
| **Max Page Count** | 1,500 pages | 1,500 pages |
| **Texture Long Edge Cap** | 2,048 px | 1,536 px |
| **Texture Cache Budget** | 160 MB | 80 MB |
| **Concurrency** | 2 worker threads | 1 worker thread |

*Mobile profile is automatically activated when a coarse touch pointer is detected, viewport width is $< 768\text{px}$, or device memory is $\le 4\text{ GB}$.*

---

## Known Limitations

- **No Zoom / Pinch-to-Zoom**: The book is designed to fit the viewport straight-on to maintain realistic proportions and accurate text overlay alignment.
- **No In-Document Search**: The reader focuses on a pure, distraction-free reading experience without indexed text search.
- **No Interactive Hyperlinks**: PDF annotation links and forms are not rendered.
- **No Persistence**: Designed as a zero-persistence viewer; refreshing the browser unloads the document from memory.
