import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const pdfjsDistDir = path.join(rootDir, 'node_modules', 'pdfjs-dist');
const publicPdfjsDir = path.join(rootDir, 'public', 'pdfjs');

const copyTasks = [
  {
    src: path.join(pdfjsDistDir, 'legacy', 'build', 'pdf.worker.min.mjs'),
    dest: path.join(publicPdfjsDir, 'pdf.worker.min.mjs'),
    name: 'PDF.js worker (legacy)',
  },
  {
    src: path.join(pdfjsDistDir, 'cmaps'),
    dest: path.join(publicPdfjsDir, 'cmaps'),
    name: 'PDF.js CMaps',
  },
  {
    src: path.join(pdfjsDistDir, 'standard_fonts'),
    dest: path.join(publicPdfjsDir, 'standard_fonts'),
    name: 'PDF.js Standard Fonts',
  },
];

for (const task of copyTasks) {
  if (!fs.existsSync(task.src)) {
    console.error(`\x1b[31m[copy-pdfjs-assets] Missing source asset: "${task.src}". Run npm install to ensure pdfjs-dist is installed.\x1b[0m`);
    process.exit(1);
  }

  const destDir = path.dirname(task.dest);
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }

  try {
    fs.cpSync(task.src, task.dest, { recursive: true, force: true });
    console.log(`[copy-pdfjs-assets] Copied ${task.name} -> ${path.relative(rootDir, task.dest)}`);
  } catch (err) {
    console.error(`\x1b[31m[copy-pdfjs-assets] Failed copying ${task.name}: ${err.message}\x1b[0m`);
    process.exit(1);
  }
}

console.log('[copy-pdfjs-assets] All PDF.js assets successfully copied to public/pdfjs');

// Also ensure sample-book.pdf is generated
try {
  const { generateSamplePdf } = await import('./generate-sample-pdf.mjs');
  generateSamplePdf();
} catch (err) {
  console.warn('[copy-pdfjs-assets] Warning: Could not generate sample PDF:', err.message);
}
