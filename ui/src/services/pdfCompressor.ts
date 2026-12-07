import { PDFDocument } from 'pdf-lib';
import { base64ToBytes } from './binaryEncoding';
import { readPdfBytes } from './pdfSplit';

const MAX_STRONG_COMPRESSION_PAGES = 100;
const STRONG_COMPRESSION_TIMEOUT_MS = 30 * 60 * 1000;

interface StrongCompressionSession {
  uri: string;
  resolve: (bytes: Uint8Array) => void;
  reject: (reason: Error) => void;
  onProgress: (current: number, total: number) => void;
  timeout: ReturnType<typeof setTimeout>;
  initialization: Promise<void>;
  originalSize?: number;
  output?: PDFDocument;
  totalPages?: number;
  nextPage: number;
  settled: boolean;
}

let activeStrongCompression: StrongCompressionSession | undefined;

/** Re-saves a PDF with object streams while preserving its existing page content. */
export async function compressPdfSmart(uri: string): Promise<Uint8Array> {
  try {
    const source = await PDFDocument.load(await readPdfBytes(uri), {
      updateMetadata: false,
    });
    if (source.isEncrypted) {
      throw new Error('This PDF is encrypted or password-protected and cannot be compressed.');
    }

    removeDocumentMetadata(source);
    return await source.save({
      useObjectStreams: true,
      addDefaultPage: false,
    });
  } catch (reason) {
    if (reason instanceof Error && /encrypted|password/i.test(reason.message)) {
      throw reason;
    }
    throw explainCompressionError(reason);
  }
}

/**
 * Rebuilds a PDF from sequentially rendered JPEG pages supplied by the PDF.js
 * WebView bridge. The original bytes are returned when rasterization grows it.
 */
export function compressPdfStrong(
  uri: string,
  onProgress: (current: number, total: number) => void,
  originalSize?: number,
): Promise<Uint8Array> {
  if (activeStrongCompression) {
    return Promise.reject(new Error('A PDF compression is already in progress.'));
  }

  let resolve!: (bytes: Uint8Array) => void;
  let reject!: (reason: Error) => void;
  const result = new Promise<Uint8Array>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  const session: StrongCompressionSession = {
    uri,
    resolve,
    reject,
    onProgress,
    nextPage: 1,
    settled: false,
    timeout: setTimeout(() => {
      failStrongCompression(
        session,
        new Error('Compression timed out. Try a smaller PDF.'),
      );
    }, STRONG_COMPRESSION_TIMEOUT_MS),
    initialization: Promise.resolve(),
  };
  activeStrongCompression = session;
  session.initialization = initializeStrongCompression(
    session,
    uri,
    originalSize,
  );
  void session.initialization.catch((reason: unknown) => {
    failStrongCompression(session, explainCompressionError(reason));
  });
  return result;
}

/**
 * Accepts one rendered-page message from the PDF.js WebView and reports whether
 * that renderer should be asked to continue with the next page.
 */
export async function handleStrongCompressionMessage(
  incomingMessage: string | object,
): Promise<boolean> {
  const session = activeStrongCompression;
  if (!session || session.settled) return false;

  try {
    const message: unknown =
      typeof incomingMessage === 'string'
        ? JSON.parse(incomingMessage)
        : incomingMessage;
    if (!isCompressionPageMessage(message)) {
      if (isCompressionErrorMessage(message)) {
        throw new Error(message.message || `Could not render page ${message.page}.`);
      }
      throw new Error('The PDF renderer returned an invalid page.');
    }

    await session.initialization;
    if (activeStrongCompression !== session || session.settled) return false;
    if (!session.output || session.originalSize === undefined) {
      throw new Error('The PDF compression engine is not ready.');
    }
    if (
      !Number.isInteger(message.total) ||
      message.total < 1 ||
      message.total > MAX_STRONG_COMPRESSION_PAGES
    ) {
      throw new Error(
        `Strong compression supports PDFs up to ${MAX_STRONG_COMPRESSION_PAGES} pages.`,
      );
    }
    if (!session.totalPages) session.totalPages = message.total;
    if (
      message.page !== session.nextPage ||
      message.total !== session.totalPages
    ) {
      throw new Error('The PDF renderer returned pages out of order.');
    }

    const jpg = base64ToBytes(message.base64);
    const image = await embedJpegWithTiming(session.output, jpg);
    const page = session.output.addPage([message.width, message.height]);
    page.drawImage(image, {
      x: 0,
      y: 0,
      width: message.width,
      height: message.height,
    });
    session.onProgress(message.page, session.totalPages);
    session.nextPage += 1;

    if (message.page < session.totalPages) return true;

    removeDocumentMetadata(session.output);
    const compressed = await session.output.save({
      useObjectStreams: true,
      addDefaultPage: false,
    });
    const result =
      compressed.length > session.originalSize
        ? await readPdfBytes(session.uri)
        : compressed;
    finishStrongCompression(session, result);
  } catch (reason) {
    failStrongCompression(session, explainCompressionError(reason));
  }
  return false;
}

async function embedJpegWithTiming(
  document: PDFDocument,
  jpg: Uint8Array,
) {
  return document.embedJpg(jpg);
}

/** Rejects an active compression when its WebView renderer is interrupted. */
export function cancelPdfCompression(reason: Error): void {
  if (activeStrongCompression) {
    failStrongCompression(activeStrongCompression, reason);
  }
}

async function initializeStrongCompression(
  session: StrongCompressionSession,
  _uri: string,
  originalSize?: number,
): Promise<void> {
  if (!Number.isSafeInteger(originalSize) || (originalSize ?? 0) < 1) {
    throw new Error('Could not determine the PDF file size.');
  }
  session.originalSize = originalSize;
  session.output = await PDFDocument.create({ updateMetadata: false });
  removeDocumentMetadata(session.output);
}

function finishStrongCompression(
  session: StrongCompressionSession,
  bytes: Uint8Array,
): void {
  if (session.settled) return;
  session.settled = true;
  clearTimeout(session.timeout);
  if (activeStrongCompression === session) activeStrongCompression = undefined;
  session.resolve(bytes);
}

function failStrongCompression(
  session: StrongCompressionSession,
  reason: Error,
): void {
  if (session.settled) return;
  session.settled = true;
  clearTimeout(session.timeout);
  if (activeStrongCompression === session) activeStrongCompression = undefined;
  session.reject(reason);
}

/** Removes the document information dictionary without rewriting its fields. */
function removeDocumentMetadata(document: PDFDocument): void {
  document.context.trailerInfo.Info = undefined;
  document.catalog.delete(document.context.obj('Metadata'));
}

function explainCompressionError(reason: unknown): Error {
  if (reason instanceof Error && /encrypted|password|supports PDFs up to|no pages|timed out|already in progress|out of order/i.test(reason.message)) {
    return reason;
  }
  const message = reason instanceof Error ? reason.message : String(reason);
  if (/out of memory|allocation failed|memory/i.test(message)) {
    return new Error('Compression exceeded available memory. Try a smaller PDF.');
  }
  return new Error(
    'Could not compress this PDF. It may be damaged, encrypted, or unsupported.',
  );
}

function isCompressionPageMessage(
  value: unknown,
): value is {
  type: 'compression-page';
  page: number;
  total: number;
  width: number;
  height: number;
  base64: string;
} {
  if (typeof value !== 'object' || value === null) return false;
  return (
    'type' in value &&
    value.type === 'compression-page' &&
    'page' in value &&
    typeof value.page === 'number' &&
    'total' in value &&
    typeof value.total === 'number' &&
    'width' in value &&
    typeof value.width === 'number' &&
    Number.isFinite(value.width) &&
    value.width > 0 &&
    'height' in value &&
    typeof value.height === 'number' &&
    Number.isFinite(value.height) &&
    value.height > 0 &&
    'base64' in value &&
    typeof value.base64 === 'string'
  );
}

function isCompressionErrorMessage(
  value: unknown,
): value is { type: 'compression-error'; page: number; message: string } {
  if (typeof value !== 'object' || value === null) return false;
  return (
    'type' in value &&
    value.type === 'compression-error' &&
    'page' in value &&
    typeof value.page === 'number' &&
    'message' in value &&
    typeof value.message === 'string'
  );
}
