import { File } from 'expo-file-system';
import { PDFDocument } from 'pdf-lib';
import type { PdfInput } from '@pdf-toolkit/shared';
import { MAX_INPUT_BYTES } from './documentPicker';

export class PdfSplitError extends Error {
  constructor(
    message: string,
    readonly code: 'encrypted' | 'invalid' | 'memory' | 'no-pages',
  ) {
    super(message);
    this.name = 'PdfSplitError';
  }
}

/**
 * Reads a picked PDF from local storage and enforces the app's input size cap.
 *
 * @param uri Local URI returned by the document picker.
 * @returns PDF bytes held in memory for local processing.
 * @throws If the file is missing, empty, unreadable, or over the size limit.
 */
export async function readPdfBytes(uri: string): Promise<Uint8Array> {
  const file = new File(uri);
  if (!file.exists) throw new PdfSplitError('The selected PDF was not found.', 'invalid');
  if (file.size > MAX_INPUT_BYTES) {
    throw new PdfSplitError('The PDF exceeds the 50 MB limit.', 'invalid');
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length === 0) {
    throw new PdfSplitError('The selected PDF is empty.', 'invalid');
  }
  return bytes;
}

/**
 * Reads a picked PDF directly as Base64, avoiding a large JS-side byte encoding
 * pass when preparing the WebView preview.
 *
 * @param uri Local URI returned by the document picker.
 * @returns Base64-encoded PDF contents.
 * @throws If the file is missing, empty, unreadable, or over the size limit.
 */
export async function readPdfBase64(uri: string): Promise<string> {
  const file = new File(uri);
  if (!file.exists) throw new PdfSplitError('The selected PDF was not found.', 'invalid');
  if (file.size > MAX_INPUT_BYTES) {
    throw new PdfSplitError('The PDF exceeds the 50 MB limit.', 'invalid');
  }

  const base64 = await file.base64();
  if (!base64) {
    throw new PdfSplitError('The selected PDF is empty.', 'invalid');
  }
  return base64;
}

/**
 * Parses comma-separated page numbers and inclusive ranges into sorted pages.
 *
 * @param value Input such as "1, 3-5".
 * @param pageCount Total pages in the source PDF.
 * @returns Unique 1-based page numbers in ascending order.
 * @throws If syntax, page bounds, or range order is invalid.
 */
export function parsePageRanges(value: string, pageCount: number): number[] {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new PdfSplitError('Enter page numbers or ranges, such as 1, 3-5.', 'no-pages');
  }

  const pages = new Set<number>();
  for (const segment of trimmed.split(',')) {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(segment);
    if (!match) {
      throw new PdfSplitError(
        'Use comma-separated page numbers and ranges, such as 1, 3-5.',
        'invalid',
      );
    }

    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start < 1 || end < 1 || start > pageCount || end > pageCount) {
      throw new PdfSplitError(
        `Page numbers must be between 1 and ${pageCount}.`,
        'invalid',
      );
    }
    if (start > end) {
      throw new PdfSplitError('Range start must not exceed its end.', 'invalid');
    }
    for (let page = start; page <= end; page += 1) pages.add(page);
  }
  return [...pages].sort((left, right) => left - right);
}

/**
 * Copies selected 1-based pages into a new local PDF.
 *
 * @param bytes Source PDF bytes.
 * @param pageNumbers Unique or repeated 1-based page numbers.
 * @param onProgress Called after each page is copied and before saving.
 * @returns The new PDF bytes.
 * @throws PdfSplitError for encrypted, invalid, empty, or memory failures.
 */
export async function splitPdfPages(
  bytes: Uint8Array,
  pageNumbers: number[],
  onProgress?: (copied: number, total: number) => void,
): Promise<Uint8Array> {
  if (pageNumbers.length === 0) {
    throw new PdfSplitError('Select at least one page to export.', 'no-pages');
  }

  try {
    const source = await PDFDocument.load(bytes, { ignoreEncryption: true });
    if (source.isEncrypted) {
      throw new PdfSplitError(
        'This PDF is encrypted or password-protected and cannot be split.',
        'encrypted',
      );
    }

    const pageCount = source.getPageCount();
    const uniquePages = [...new Set(pageNumbers)].sort(
      (left, right) => left - right,
    );
    if (
      pageCount === 0 ||
      uniquePages.some(
        (page) => !Number.isInteger(page) || page < 1 || page > pageCount,
      )
    ) {
      throw new PdfSplitError(
        `Select pages between 1 and ${pageCount}.`,
        'invalid',
      );
    }

    const output = await PDFDocument.create();
    for (let index = 0; index < uniquePages.length; index += 1) {
      const [page] = await output.copyPages(source, [uniquePages[index] - 1]);
      output.addPage(page);
      onProgress?.(index + 1, uniquePages.length);
    }
    return await output.save();
  } catch (reason) {
    if (reason instanceof PdfSplitError) throw reason;
    throw classifyPdfError(reason);
  }
}

/** Converts parser and runtime errors into actionable split failures. */
function classifyPdfError(reason: unknown): PdfSplitError {
  const message = reason instanceof Error ? reason.message : String(reason);
  if (/encrypt|password/i.test(message)) {
    return new PdfSplitError(
      'This PDF is encrypted or password-protected and cannot be split.',
      'encrypted',
    );
  }
  if (/out of memory|allocation failed|memory/i.test(message)) {
    return new PdfSplitError(
      'The split exceeded available memory. Try a smaller PDF or fewer pages.',
      'memory',
    );
  }
  return new PdfSplitError(
    'Could not read this PDF. It may be damaged or unsupported.',
    'invalid',
  );
}
