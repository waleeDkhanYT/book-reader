import type * as PdfjsLib from 'pdfjs-dist';

let pdfjsPromise: Promise<typeof PdfjsLib> | null = null;

/**
 * Lazily loads the legacy build of pdfjs-dist on the client.
 * GlobalWorkerOptions.workerSrc is pointed at our self-hosted static worker.
 */
export async function getPdfjs(): Promise<typeof PdfjsLib> {
  if (typeof window === 'undefined') {
    throw new Error('pdfjs-dist must only be imported and called on the client.');
  }

  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjs: typeof PdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');

      if (pdfjs.GlobalWorkerOptions) {
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
      }

      return pdfjs;
    })();
  }

  return pdfjsPromise;
}

export type { PdfjsLib };
