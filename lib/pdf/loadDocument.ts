import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { DocumentInitParameters } from 'pdfjs-dist/types/src/display/api';
import { getLimits } from './limits';
import { getPdfjs } from './pdfjs';

export type PdfErrorCode =
  | 'TOO_LARGE'
  | 'NOT_PDF'
  | 'CORRUPT'
  | 'PASSWORD_REQUIRED'
  | 'WRONG_PASSWORD'
  | 'TOO_MANY_PAGES'
  | 'UNKNOWN';

export class PdfError extends Error {
  readonly code: PdfErrorCode;

  constructor(code: PdfErrorCode, message?: string, cause?: unknown) {
    super(message ?? code, { cause });
    this.name = 'PdfError';
    this.code = code;
    Object.setPrototypeOf(this, PdfError.prototype);
  }
}

export interface OutlineItem {
  title: string;
  pageIndex: number | null;
  children: OutlineItem[];
}

export interface PdfBook {
  readonly doc: PDFDocumentProxy;
  readonly numPages: number;
  readonly medianAspect: number;
  readonly outline: OutlineItem[];
  readonly fileName: string;
  readonly fileSize: number;
  destroy: () => Promise<void>;
}

export interface LoadPdfOptions {
  password?: string;
  onProgress?: (progress: { loaded: number; total: number }) => void;
  signal?: AbortSignal;
}

/**
 * Checks if the first 1024 bytes contain the '%PDF-' (0x25, 0x50, 0x44, 0x46, 0x2D) header.
 */
export function isPdfHeader(bytes: Uint8Array): boolean {
  const maxSearch = Math.min(bytes.length, 1024);
  const magic = [0x25, 0x50, 0x44, 0x46, 0x2d]; // '%PDF-'

  if (maxSearch < magic.length) {
    return false;
  }

  for (let i = 0; i <= maxSearch - magic.length; i++) {
    let match = true;
    for (let j = 0; j < magic.length; j++) {
      if (bytes[i + j] !== magic[j]) {
        match = false;
        break;
      }
    }
    if (match) {
      return true;
    }
  }

  return false;
}

/**
 * Calculates the median of an array of numbers.
 */
export function median(values: number[]): number {
  if (values.length === 0) {
    return 1;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }

  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Selects 1-indexed page numbers to sample for computing the aspect ratio:
 * Page 1 plus up to 24 evenly spaced pages (max 25 pages total).
 */
export function getSamplePageNumbers(numPages: number): number[] {
  if (numPages <= 1) {
    return [1];
  }

  if (numPages <= 25) {
    return Array.from({ length: numPages }, (_, i) => i + 1);
  }

  const pages = new Set<number>([1]);
  const step = (numPages - 1) / 24;

  for (let i = 1; i <= 24; i++) {
    pages.add(Math.min(numPages, Math.max(1, Math.round(1 + i * step))));
  }

  return Array.from(pages).sort((a, b) => a - b);
}

interface RawOutlineNode {
  title?: string;
  dest?: unknown;
  items?: RawOutlineNode[];
}

/**
 * Resolves a destination reference to a 0-indexed page number.
 * Fails gracefully returning null, never throws.
 */
async function resolveDestination(doc: PDFDocumentProxy, dest: unknown): Promise<number | null> {
  try {
    let explicitDest = dest;
    if (typeof dest === 'string') {
      explicitDest = await doc.getDestination(dest);
    }

    if (Array.isArray(explicitDest) && explicitDest.length > 0) {
      const firstTarget = explicitDest[0];
      if (typeof firstTarget === 'number') {
        return firstTarget;
      }

      if (firstTarget && typeof firstTarget === 'object') {
        // Explicit destination with page dictionary reference
        const pageIndex = await doc.getPageIndex(firstTarget as import('pdfjs-dist/types/src/display/api').RefProxy);
        if (typeof pageIndex === 'number' && pageIndex >= 0) {
          return pageIndex;
        }
      }
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Normalizes PDF outline nodes recursively up to a cap of 2000 total items.
 */
async function normalizeOutline(doc: PDFDocumentProxy, rawNodes: RawOutlineNode[]): Promise<OutlineItem[]> {
  let count = 0;
  const MAX_OUTLINE_ITEMS = 2000;

  async function traverse(nodes: RawOutlineNode[]): Promise<OutlineItem[]> {
    const result: OutlineItem[] = [];

    for (const node of nodes) {
      if (count >= MAX_OUTLINE_ITEMS) {
        break;
      }
      count++;

      const title = typeof node.title === 'string' && node.title.trim().length > 0 ? node.title : 'Untitled';
      const pageIndex = node.dest ? await resolveDestination(doc, node.dest) : null;

      let children: OutlineItem[] = [];
      if (Array.isArray(node.items) && node.items.length > 0 && count < MAX_OUTLINE_ITEMS) {
        children = await traverse(node.items);
      }

      result.push({
        title,
        pageIndex,
        children,
      });
    }

    return result;
  }

  return traverse(rawNodes);
}

interface ExtendedDocumentInitParameters extends DocumentInitParameters {
  isEvalSupported?: boolean;
}

/**
 * Loads and validates a PDF file client-side.
 */
export async function loadPdf(
  file: File | Blob | Uint8Array | ArrayBuffer,
  options: LoadPdfOptions = {}
): Promise<PdfBook> {
  const limits = getLimits();

  const fileName =
    typeof File !== 'undefined' && file instanceof File
      ? file.name
      : typeof file === 'object' && file !== null && 'name' in file && typeof file.name === 'string'
        ? file.name
        : 'document.pdf';

  const fileSize =
    typeof Blob !== 'undefined' && file instanceof Blob
      ? file.size
      : typeof file === 'object' && file !== null && 'size' in file && typeof file.size === 'number'
        ? file.size
        : typeof file === 'object' && file !== null && 'byteLength' in file && typeof file.byteLength === 'number'
          ? file.byteLength
          : 0;

  // 1. Validate file size BEFORE heavy parsing
  if (fileSize > limits.maxFileSize) {
    throw new PdfError(
      'TOO_LARGE',
      `File size (${(fileSize / (1024 * 1024)).toFixed(1)} MB) exceeds maximum limit of ${(limits.maxFileSize / (1024 * 1024)).toFixed(0)} MB`
    );
  }

  // 2. Validate header (%PDF-) within the first 1024 bytes BEFORE full buffer allocation
  let headerBytes: Uint8Array;
  if (file instanceof Blob) {
    const headerSlice = file.slice(0, 1024);
    headerBytes = new Uint8Array(await headerSlice.arrayBuffer());
  } else if (file instanceof Uint8Array) {
    headerBytes = file.subarray(0, 1024);
  } else {
    headerBytes = new Uint8Array(file, 0, Math.min(file.byteLength, 1024));
  }

  if (!isPdfHeader(headerBytes)) {
    throw new PdfError('NOT_PDF', 'File does not contain a valid %PDF- header');
  }

  // 3. Obtain full Uint8Array data
  let data: Uint8Array;
  if (file instanceof Blob) {
    data = new Uint8Array(await file.arrayBuffer());
  } else if (file instanceof Uint8Array) {
    data = file;
  } else {
    data = new Uint8Array(file);
  }

  if (options.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  // 4. Load pdfjs-dist dynamically (client-only)
  const pdfjs = await getPdfjs();

  const initParams: ExtendedDocumentInitParameters = {
    data,
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    isEvalSupported: false,
    enableXfa: false,
    password: options.password,
  };

  const loadingTask = pdfjs.getDocument(initParams);

  if (options.onProgress) {
    loadingTask.onProgress = options.onProgress;
  }

  const onAbort = () => {
    try {
      loadingTask.destroy();
    } catch {
      // ignore
    }
  };

  if (options.signal) {
    options.signal.addEventListener('abort', onAbort, { once: true });
  }

  let doc: PDFDocumentProxy;
  try {
    doc = await loadingTask.promise;
  } catch (err: unknown) {
    if (options.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    if (err && typeof err === 'object') {
      const errName = 'name' in err ? String(err.name) : '';
      const isPasswordException =
        errName === 'PasswordException' ||
        (Boolean(pdfjs.PasswordException) && err instanceof pdfjs.PasswordException);

      if (isPasswordException) {
        const code = 'code' in err ? err.code : undefined;
        const hasPassword = typeof options.password === 'string' && options.password.length > 0;

        if (hasPassword && code === pdfjs.PasswordResponses?.INCORRECT_PASSWORD) {
          throw new PdfError('WRONG_PASSWORD', 'Incorrect password for this PDF document', err);
        }

        if (!hasPassword || code === pdfjs.PasswordResponses?.NEED_PASSWORD) {
          throw new PdfError('PASSWORD_REQUIRED', 'Password is required to open this PDF document', err);
        }

        throw new PdfError('WRONG_PASSWORD', 'Incorrect password for this PDF document', err);
      }

      const isCorrupt =
        errName === 'InvalidPDFException' ||
        errName === 'MissingPDFException' ||
        errName === 'FormatError' ||
        (Boolean(pdfjs.InvalidPDFException) && err instanceof pdfjs.InvalidPDFException);

      if (isCorrupt) {
        throw new PdfError('CORRUPT', 'PDF file is corrupt or invalid', err);
      }
    }

    if (err instanceof PdfError) {
      throw err;
    }

    throw new PdfError(
      'UNKNOWN',
      err instanceof Error ? err.message : 'An unknown error occurred while loading the PDF',
      err
    );
  } finally {
    if (options.signal) {
      options.signal.removeEventListener('abort', onAbort);
    }
  }

  // 5. Check page count against maximum limit
  if (doc.numPages > limits.maxPages) {
    try {
      await doc.cleanup();
      await loadingTask.destroy();
    } catch {
      // ignore cleanup errors
    }
    throw new PdfError(
      'TOO_MANY_PAGES',
      `PDF has ${doc.numPages} pages, which exceeds the maximum limit of ${limits.maxPages} pages`
    );
  }

  // 6. Sample pages (page 1 + up to 24 evenly spaced pages) to determine medianAspect
  const samplePages = getSamplePageNumbers(doc.numPages);
  const aspects: number[] = [];

  for (const pageNum of samplePages) {
    try {
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      if (viewport.height > 0) {
        aspects.push(viewport.width / viewport.height);
      }
    } catch {
      // If a single sample page fails to load viewport, continue
    }
  }

  const medianAspect = aspects.length > 0 ? median(aspects) : 1;

  // 7. Extract and normalize outline (max 2000 items)
  let rawOutline: RawOutlineNode[] | null = null;
  try {
    rawOutline = (await doc.getOutline()) as RawOutlineNode[] | null;
  } catch {
    rawOutline = null;
  }

  const outline = rawOutline ? await normalizeOutline(doc, rawOutline) : [];

  let isDestroyed = false;
  const destroy = async () => {
    if (isDestroyed) {
      return;
    }
    isDestroyed = true;
    try {
      await doc.cleanup();
    } catch {
      // ignore
    }
    try {
      await loadingTask.destroy();
    } catch {
      // ignore
    }
  };

  return {
    doc,
    numPages: doc.numPages,
    medianAspect,
    outline,
    fileName,
    fileSize,
    destroy,
  };
}
