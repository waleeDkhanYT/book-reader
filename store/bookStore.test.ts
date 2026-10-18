import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useBookStore } from './bookStore';
import { useViewStore } from './viewStore';

vi.mock('@/lib/pdf/loadDocument', async () => {
  const actual = await vi.importActual<typeof import('@/lib/pdf/loadDocument')>(
    '@/lib/pdf/loadDocument'
  );
  return {
    ...actual,
    loadPdf: vi.fn(
      async (file: File, options?: { password?: string; signal?: AbortSignal }) => {
        if (options?.signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }

        if (file.name === 'large.pdf') {
          throw new actual.PdfError('TOO_LARGE', 'Too large');
        }

        if (file.name === 'notpdf.txt') {
          throw new actual.PdfError('NOT_PDF', 'Not a PDF');
        }

        if (file.name === 'encrypted.pdf') {
          if (!options?.password) {
            throw new actual.PdfError('PASSWORD_REQUIRED', 'Password required');
          }
          if (options.password !== 'correct123') {
            throw new actual.PdfError('WRONG_PASSWORD', 'Wrong password');
          }
        }

        return {
          numPages: 10,
          medianAspect: 0.75,
          fileName: file.name,
          fileSize: 1024,
          doc: {} as unknown,
          outline: [],
          destroy: vi.fn().mockResolvedValue(undefined),
        };
      }
    ),
  };
});

describe('useBookStore', () => {
  beforeEach(() => {
    useBookStore.getState().reset();
  });

  it('starts in idle phase', () => {
    const state = useBookStore.getState();
    expect(state.phase).toBe('idle');
    expect(state.book).toBeNull();
    expect(state.errorCode).toBeNull();
  });

  it('opens valid PDF and enters reading phase', async () => {
    const file = new File(['%PDF-1.4'], 'book.pdf', { type: 'application/pdf' });
    await useBookStore.getState().openFile(file);

    const state = useBookStore.getState();
    expect(state.phase).toBe('reading');
    expect(state.book).not.toBeNull();
    expect(state.book?.numPages).toBe(10);
    expect(state.fileName).toBe('book.pdf');
    expect(state.textureCache).not.toBeNull();
    expect(state.scheduler).not.toBeNull();
  });

  it('handles encrypted PDF password flow', async () => {
    const file = new File(['%PDF-1.4'], 'encrypted.pdf', { type: 'application/pdf' });
    await useBookStore.getState().openFile(file);

    let state = useBookStore.getState();
    expect(state.phase).toBe('password');
    expect(state.errorCode).toBe('PASSWORD_REQUIRED');

    // Wrong password attempt
    await useBookStore.getState().submitPassword('wrong');
    state = useBookStore.getState();
    expect(state.phase).toBe('password');
    expect(state.errorCode).toBe('WRONG_PASSWORD');

    // Correct password attempt
    await useBookStore.getState().submitPassword('correct123');
    state = useBookStore.getState();
    expect(state.phase).toBe('reading');
    expect(state.book).not.toBeNull();
  });

  it('handles error codes like TOO_LARGE and NOT_PDF', async () => {
    const notPdfFile = new File(['hello'], 'notpdf.txt', { type: 'text/plain' });
    await useBookStore.getState().openFile(notPdfFile);

    let state = useBookStore.getState();
    expect(state.phase).toBe('error');
    expect(state.errorCode).toBe('NOT_PDF');

    const largeFile = new File(['%PDF-1.4'], 'large.pdf', { type: 'application/pdf' });
    await useBookStore.getState().openFile(largeFile);

    state = useBookStore.getState();
    expect(state.phase).toBe('error');
    expect(state.errorCode).toBe('TOO_LARGE');
  });

  it('reset() cleans up book, texture cache, and returns to idle', async () => {
    const file = new File(['%PDF-1.4'], 'book.pdf', { type: 'application/pdf' });
    await useBookStore.getState().openFile(file);

    const loadedBook = useBookStore.getState().book;
    const destroySpy = loadedBook?.destroy;

    useBookStore.getState().reset();

    const state = useBookStore.getState();
    expect(state.phase).toBe('idle');
    expect(state.book).toBeNull();
    expect(state.textureCache).toBeNull();
    expect(state.scheduler).toBeNull();
    expect(destroySpy).toHaveBeenCalled();
  });

  it('cancelPassword() returns to idle phase', async () => {
    const file = new File(['%PDF-1.4'], 'encrypted.pdf', { type: 'application/pdf' });
    await useBookStore.getState().openFile(file);

    expect(useBookStore.getState().phase).toBe('password');
    useBookStore.getState().cancelPassword();

    expect(useBookStore.getState().phase).toBe('idle');
  });

  it('resets viewStore spread to 0 when opening a new PDF', async () => {
    useViewStore.getState().setSpread(5, 10);
    expect(useViewStore.getState().spread).toBe(5);

    const file = new File(['%PDF-1.4'], 'book.pdf', { type: 'application/pdf' });
    await useBookStore.getState().openFile(file);

    expect(useViewStore.getState().spread).toBe(0);
  });
});
