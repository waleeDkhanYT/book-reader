import fs from 'fs';
import path from 'path';

function createPdf(pages) {
  const objects = [];
  const offsets = [];

  // Object 1: Catalog (points to Pages id 2)
  // Object 2: Pages (lists all page ids)
  const pageStartId = 4;
  const numPages = pages.length;

  const pageIds = [];
  for (let i = 0; i < numPages; i++) {
    pageIds.push(pageStartId + i * 2);
  }

  const catalog = `<< /Type /Catalog /Pages 2 0 R >>`;
  let pagesObj = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${numPages} >>`;
  let fontObj = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`;

  objects.push({ id: 1, content: catalog });
  objects.push({ id: 2, content: pagesObj });
  objects.push({ id: 3, content: fontObj });

  pages.forEach((pageTextLines, i) => {
    const pageId = pageStartId + i * 2;
    const contentId = pageId + 1;

    let stream = `BT\n/F1 28 Tf\n50 730 Td\n`;
    if (pageTextLines.title) {
      stream += `(${pageTextLines.title.replace(/[()\\]/g, '\\$&')}) Tj\nET\n`;
    }
    stream += `BT\n/F1 18 Tf\n`;
    let y = 660;
    for (const line of pageTextLines.lines) {
      stream += `50 ${y} Td\n(${line.replace(/[()\\]/g, '\\$&')}) Tj\nET\nBT\n/F1 18 Tf\n`;
      y -= 32;
    }
    stream += `ET\n`;

    const streamBytes = Buffer.from(stream, 'utf-8');
    const contentObj = `<< /Length ${streamBytes.length} >>\nstream\n${stream}endstream`;
    const pageObj = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`;

    objects.push({ id: pageId, content: pageObj });
    objects.push({ id: contentId, content: contentObj });
  });

  let out = `%PDF-1.4\n%\xE2\xE3\xCF\xD3\n`;
  for (const obj of objects) {
    offsets[obj.id] = Buffer.byteLength(out, 'utf-8');
    out += `${obj.id} 0 obj\n${obj.content}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(out, 'utf-8');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    const offsetStr = String(offsets[i]).padStart(10, '0');
    out += `${offsetStr} 00000 n \n`;
  }

  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(out, 'utf-8');
}

const samplePages = [
  {
    title: 'The Art of Reading',
    lines: [
      'A Beautiful 3D Book Demonstration',
      '',
      'Welcome to Leaf, a zero-upload client-side PDF book reader.',
      'This document is rendered as real 3D paper pages using WebGL',
      'and custom GLSL deformation shaders.',
      '',
      'Drag any corner or use your arrow keys to turn pages.',
      'Experience the natural curl physics and interactive hand.'
    ]
  },
  {
    title: 'Chapter I: The Digital Book',
    lines: [
      'Reading on screens often loses the tactile warmth of physical paper.',
      'Traditional PDF readers present rigid vertical scrolling lists.',
      '',
      'Leaf bridges the sensory divide between tangible print and',
      'modern web architecture. By computing real-time page curvature,',
      'ambient shading, and shadows, each spread comes to life.',
      '',
      'Turn forward to continue reading.'
    ]
  },
  {
    title: 'Chapter II: Pure Client Privacy',
    lines: [
      'Every byte of your document remains on your personal device.',
      'No cloud uploads. No external APIs. No remote telemetry.',
      '',
      'Your files are parsed directly in your browser using Mozilla PDF.js',
      'within isolated Web Workers, and textured directly into GPU memory.',
      '',
      'Closing your browser tab immediately frees all allocated memory.'
    ]
  },
  {
    title: 'Chapter III: Interactive Gestures',
    lines: [
      'You can interact with this book in several intuitive ways:',
      '',
      '- Click and drag from the bottom or outer edge to curl pages.',
      '- Press Left Arrow or Right Arrow to turn spread by spread.',
      '- Press T on your keyboard to enter Text Selection mode.',
      '- Press F to toggle Fullscreen immersion.',
      '- Use the bottom toolbar to navigate tables of contents or jump pages.'
    ]
  },
  {
    title: 'Chapter IV: Typography & Geometry',
    lines: [
      'Standard A4 and letter-ratio documents are dynamically fitted',
      'to maintain the median aspect ratio across all leaves.',
      '',
      'High-DPI retina rendering ensures crisp text rendering at every scale.',
      'Letterboxing preserves original margins with pristine white borders.',
      '',
      'Enjoy your reading journey.'
    ]
  },
  {
    title: 'Epilogue',
    lines: [
      'Thank you for trying Leaf Book Reader.',
      '',
      'Open your own PDF at any time by selecting the file drawer icon',
      'in the toolbar, or simply drag and drop any PDF file onto the app.',
      '',
      'Crafted with Next.js, Three.js, React Three Fiber, and Tailwind CSS.'
    ]
  }
];

export function generateSamplePdf() {
  const pdfBuffer = createPdf(samplePages);
  const targetPath = path.resolve(process.cwd(), 'public', 'sample-book.pdf');
  const targetDir = path.dirname(targetPath);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  fs.writeFileSync(targetPath, pdfBuffer);
  console.log(`[generate-sample-pdf] Created ${targetPath} (${pdfBuffer.length} bytes)`);
}

import { fileURLToPath } from 'url';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  generateSamplePdf();
}

