import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PDFDocument } from 'pdf-lib';
import {
  addSignatureToPdf,
  getPdfPageSizes,
  registerPdfPagePreviewRenderer,
  renderPdfPageToBase64,
} from '../services/pdfSigner';

const mockFileBytes = new Map<string, Uint8Array>();
const fileUri = 'source.pdf';
const signature =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC';

jest.mock('expo-file-system', () => ({
  File: jest.fn((uri: string) => ({
    get exists() {
      return mockFileBytes.has(uri);
    },
    bytes: async () => {
      const bytes = mockFileBytes.get(uri);
      if (!bytes) throw new Error(`Missing mock file: ${uri}`);
      return bytes;
    },
  })),
}));

async function createSourcePdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  document.addPage([300, 400]);
  document.addPage([500, 600]);
  return document.save();
}

describe('pdfSigner', () => {
  let sourceBytes: Uint8Array;

  beforeEach(async () => {
    mockFileBytes.clear();
    sourceBytes = await createSourcePdf();
    mockFileBytes.set(fileUri, sourceBytes);
  });

  it('returns dimensions for every page', async () => {
    await expect(getPdfPageSizes(fileUri)).resolves.toEqual([
      { width: 300, height: 400 },
      { width: 500, height: 600 },
    ]);
  });

  it('embeds a PNG signature while preserving the PDF pages', async () => {
    const result = await addSignatureToPdf(
      fileUri,
      signature,
      1,
      150,
      200,
      80,
      40,
    );
    const output = await PDFDocument.load(result);

    expect(output.getPageCount()).toBe(2);
    expect(result.length).toBeGreaterThan(sourceBytes.length);
  });

  it('rejects a page index outside the document', async () => {
    await expect(
      addSignatureToPdf(fileUri, signature, 2, 0, 0, 80, 40),
    ).rejects.toThrow('Choose a valid PDF page.');
  });

  it('renders the requested zero-based page as a JPEG data URL', async () => {
    const renderedPages: number[] = [];
    const unregister = registerPdfPagePreviewRenderer(
      fileUri,
      async (pageIndex) => {
        renderedPages.push(pageIndex);
        return 'jpeg-base64';
      },
    );

    try {
      await expect(renderPdfPageToBase64(fileUri, 1)).resolves.toBe(
        'data:image/jpeg;base64,jpeg-base64',
      );
      expect(renderedPages).toEqual([1]);
    } finally {
      unregister();
    }
  });
});
