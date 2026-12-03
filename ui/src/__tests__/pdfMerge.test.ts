import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PDFDocument } from 'pdf-lib';
import type { PdfInput } from '@pdf-toolkit/shared';
import { mergePdfFiles } from '../services/pdfMerge';

const mockFileBytes = new Map<string, Uint8Array>();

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

async function createPdf(pageSizes: Array<[number, number]>): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  for (const size of pageSizes) document.addPage(size);
  return document.save();
}

describe('mergePdfFiles', () => {
  beforeEach(() => {
    mockFileBytes.clear();
  });

  it('combines pages from the selected PDF files in order', async () => {
    mockFileBytes.set('first.pdf', await createPdf([[300, 400]]));
    mockFileBytes.set(
      'second.pdf',
      await createPdf([
        [500, 600],
        [700, 800],
      ]),
    );

    const mergedBytes = await mergePdfFiles([
      { id: 'first', name: 'first.pdf', uri: 'first.pdf', sizeBytes: 100 },
      { id: 'second', name: 'second.pdf', uri: 'second.pdf', sizeBytes: 100 },
    ]);

    const merged = await PDFDocument.load(mergedBytes);
    expect(
      merged.getPages().map((page) => [page.getWidth(), page.getHeight()]),
    ).toEqual([
      [300, 400],
      [500, 600],
      [700, 800],
    ]);
  });

  it('throws when fewer than two files are provided', async () => {
    const file: PdfInput = {
      id: 'one',
      name: 'one.pdf',
      uri: 'one.pdf',
      sizeBytes: 100,
    };

    for (const files of [[], [file]]) {
      await expect(mergePdfFiles(files)).rejects.toMatchObject({
        name: 'PdfMergeError',
        code: 'too-few-files',
      });
    }
  });
});
