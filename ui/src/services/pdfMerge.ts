import { PDFDocument } from 'pdf-lib';
import { File } from 'expo-file-system';
import type { PdfInput } from '@pdf-toolkit/shared';
import { MAX_INPUT_BYTES } from './documentPicker';

export class PdfMergeError extends Error {
  constructor(
    message: string,
    readonly code: 'too-few-files' | 'encrypted' | 'invalid' | 'memory',
  ) {
    super(message);
    this.name = 'PdfMergeError';
  }
}

/**
 * Reads each input in order and copies its pages into one in-memory PDF.
 *
 * @param files Ordered local PDF inputs.
 * @returns The merged PDF bytes.
 * @throws PdfMergeError for invalid, encrypted, oversized, or unmergeable input.
 */
export async function mergePdfFiles(files: PdfInput[]): Promise<Uint8Array> {
  if (files.length < 2) {
    throw new PdfMergeError('Choose at least two PDFs to merge.', 'too-few-files');
  }
  if (files.reduce((total, file) => total + file.sizeBytes, 0) > MAX_INPUT_BYTES) {
    throw new PdfMergeError('Selected PDFs exceed the combined 50 MB limit.', 'invalid');
  }

  const output = await PDFDocument.create();
  for (const file of files) {
    try {
      const localFile = new File(file.uri);
      if (!localFile.exists) {
        throw new PdfMergeError(`Could not find ${file.name}.`, 'invalid');
      }
      const inputBytes = await localFile.bytes();
      if (inputBytes.length === 0) {
        throw new PdfMergeError(
          `File ${file.name} is empty or unreadable. Please re-pick it.`,
          'invalid',
        );
      }

      const source = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
      if (source.isEncrypted) {
        throw new PdfMergeError(
          `${file.name} is encrypted and cannot be merged.`,
          'encrypted',
        );
      }
      const pages = await output.copyPages(source, source.getPageIndices());
      if (pages.length === 0) {
        throw new PdfMergeError(`${file.name} has no pages to merge.`, 'invalid');
      }
      for (const page of pages) output.addPage(page);
    } catch (error) {
      if (error instanceof PdfMergeError) throw error;
      throw classifyPdfError(error, file.name);
    }
  }

  try {
    return await output.save();
  } catch (error) {
    throw classifyPdfError(error, 'the merged PDF');
  }
}

/** Converts parser and runtime errors to clear, user-facing PDF failures. */
function classifyPdfError(error: unknown, fileName: string): PdfMergeError {
  const message = error instanceof Error ? error.message : String(error);
  if (/encrypt|password/i.test(message)) {
    return new PdfMergeError(
      `${fileName} is encrypted and cannot be merged.`,
      'encrypted',
    );
  }
  if (/out of memory|allocation failed|memory/i.test(message)) {
    return new PdfMergeError(
      'The merge exceeded available memory. Try smaller PDFs or fewer pages.',
      'memory',
    );
  }
  return new PdfMergeError(
    `Could not read ${fileName}. It may be damaged or unsupported.`,
    'invalid',
  );
}
