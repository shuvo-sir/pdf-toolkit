import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PDFDocument } from 'pdf-lib';
import { addPageNumbers, addWatermark } from '../services/pdfStamp';

const mockFileBytes = new Map<string, Uint8Array>();
const fileUri = 'source.pdf';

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

describe('pdfStamp', () => {
  let sourceBytes: Uint8Array;

  beforeEach(async () => {
    mockFileBytes.clear();
    sourceBytes = await createSourcePdf();
    mockFileBytes.set(fileUri, sourceBytes);
  });

  it('adds a watermark while preserving every source page', async () => {
    const result = await addWatermark(fileUri, 'CONFIDENTIAL');
    const output = await PDFDocument.load(result);

    expect(output.getPageCount()).toBe(2);
    expect(result.length).toBeGreaterThan(sourceBytes.length);
  });

  it('adds page numbers while preserving every source page', async () => {
    const result = await addPageNumbers(fileUri);
    const output = await PDFDocument.load(result);

    expect(output.getPageCount()).toBe(2);
    expect(result.length).toBeGreaterThan(sourceBytes.length);
  });
});
