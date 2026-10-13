import { describe, expect, it } from 'vitest';
import { DESKTOP_LIMITS, getLimits, MOBILE_LIMITS } from './limits';
import { getSamplePageNumbers, isPdfHeader, loadPdf, median, PdfError } from './loadDocument';

describe('isPdfHeader', () => {
  it('detects a standard %PDF- header at the beginning', () => {
    const encoder = new TextEncoder();
    const data = encoder.encode('%PDF-1.7\n%some content');
    expect(isPdfHeader(data)).toBe(true);
  });

  it('detects %PDF- even if prefixed with whitespace or comments within 1024 bytes', () => {
    const encoder = new TextEncoder();
    const padding = ' '.repeat(100);
    const data = encoder.encode(`${padding}%PDF-2.0\n`);
    expect(isPdfHeader(data)).toBe(true);
  });

  it('rejects plain text files', () => {
    const encoder = new TextEncoder();
    const data = encoder.encode('This is just a text file renamed to .pdf');
    expect(isPdfHeader(data)).toBe(false);
  });

  it('rejects HTML/XML or other non-PDF files', () => {
    const encoder = new TextEncoder();
    const data = encoder.encode('<!DOCTYPE html><html><body>Not a PDF</body></html>');
    expect(isPdfHeader(data)).toBe(false);
  });

  it('rejects empty or very short buffers', () => {
    expect(isPdfHeader(new Uint8Array([]))).toBe(false);
    expect(isPdfHeader(new Uint8Array([0x25, 0x50]))).toBe(false);
  });

  it('rejects if %PDF- is only after the first 1024 bytes', () => {
    const buffer = new Uint8Array(2048);
    // Fill the first 1024 bytes with non-matching characters
    buffer.fill(0x61, 0, 1024);
    // Put %PDF- at byte 1050
    const magic = [0x25, 0x50, 0x44, 0x46, 0x2d];
    magic.forEach((byte, idx) => {
      buffer[1050 + idx] = byte;
    });
    expect(isPdfHeader(buffer)).toBe(false);
  });
});

describe('median', () => {
  it('returns default 1 for empty arrays', () => {
    expect(median([])).toBe(1);
  });

  it('returns single element for length 1', () => {
    expect(median([0.75])).toBe(0.75);
  });

  it('computes median for odd count of numbers', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([10, 5, 20, 15, 30])).toBe(15);
  });

  it('computes median for even count of numbers (average of middle two)', () => {
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([10, 30, 20, 40])).toBe(25);
  });

  it('handles negative and floating point values', () => {
    expect(median([0.707, 0.707, 1.414])).toBe(0.707);
  });
});

describe('getSamplePageNumbers', () => {
  it('returns [1] for single page document', () => {
    expect(getSamplePageNumbers(1)).toEqual([1]);
  });

  it('returns all pages when total pages <= 25', () => {
    const pages = getSamplePageNumbers(10);
    expect(pages).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('samples at most 25 pages and always includes page 1 and the last page', () => {
    const pages = getSamplePageNumbers(100);
    expect(pages.length).toBeLessThanOrEqual(25);
    expect(pages[0]).toBe(1);
    expect(pages[pages.length - 1]).toBe(100);
  });

  it('handles large page counts like 1500 pages smoothly', () => {
    const pages = getSamplePageNumbers(1500);
    expect(pages.length).toBeLessThanOrEqual(25);
    expect(pages[0]).toBe(1);
    expect(pages[pages.length - 1]).toBe(1500);
  });
});

describe('limits', () => {
  it('provides desktop and mobile limits accurately per AGENTS.md', () => {
    expect(DESKTOP_LIMITS.maxFileSize).toBe(100 * 1024 * 1024);
    expect(DESKTOP_LIMITS.maxPages).toBe(1500);
    expect(DESKTOP_LIMITS.textureLongEdgeCap).toBe(2048);
    expect(DESKTOP_LIMITS.textureCacheBudget).toBe(160 * 1024 * 1024);

    expect(MOBILE_LIMITS.maxFileSize).toBe(40 * 1024 * 1024);
    expect(MOBILE_LIMITS.maxPages).toBe(1500);
    expect(MOBILE_LIMITS.textureLongEdgeCap).toBe(1536);
    expect(MOBILE_LIMITS.textureCacheBudget).toBe(80 * 1024 * 1024);
  });

  it('returns correct limits based on device flag override', () => {
    expect(getLimits(false)).toBe(DESKTOP_LIMITS);
    expect(getLimits(true)).toBe(MOBILE_LIMITS);
  });
});

describe('PdfError', () => {
  it('creates error with correct code and prototype chain', () => {
    const err = new PdfError('PASSWORD_REQUIRED', 'Password needed');
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(PdfError);
    expect(err.code).toBe('PASSWORD_REQUIRED');
    expect(err.message).toBe('Password needed');
  });
});

describe('loadPdf validation', () => {
  it('rejects a plain text file renamed to .pdf with NOT_PDF', async () => {
    const textData = new TextEncoder().encode('Hello, this is not a PDF file.');
    await expect(loadPdf(textData)).rejects.toThrowError(
      expect.objectContaining({
        name: 'PdfError',
        code: 'NOT_PDF',
      })
    );
  });

  it('rejects an oversized file with TOO_LARGE before parsing', async () => {
    const oversizedBlob = {
      size: 150 * 1024 * 1024, // 150 MB exceeds desktop 100 MB limit
      slice: () => new Blob([]),
    } as unknown as Blob;

    await expect(loadPdf(oversizedBlob)).rejects.toThrowError(
      expect.objectContaining({
        name: 'PdfError',
        code: 'TOO_LARGE',
      })
    );
  });
});

