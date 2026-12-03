import { File } from 'expo-file-system';
import { PDFDocument } from 'pdf-lib';

export interface PdfPageSize {
  width: number;
  height: number;
}

type PagePreviewRenderer = (pageIndex: number) => Promise<string>;

let activePagePreviewRenderer:
  | { uri: string; render: PagePreviewRenderer }
  | undefined;

/** Connects the mounted PDF.js WebView to page-preview requests. */
export function registerPdfPagePreviewRenderer(
  uri: string,
  render: PagePreviewRenderer,
): () => void {
  const registration = { uri, render };
  activePagePreviewRenderer = registration;

  return () => {
    if (activePagePreviewRenderer === registration) {
      activePagePreviewRenderer = undefined;
    }
  };
}

/**
 * Renders one PDF page through the currently mounted PDF.js WebView.
 *
 * @param uri URI of the PDF loaded by the WebView.
 * @param pageIndex Zero-based page index.
 * @returns A JPEG data URL suitable for a React Native Image source.
 * @throws If the renderer is unavailable or the page cannot be rendered.
 */
export async function renderPdfPageToBase64(
  uri: string,
  pageIndex: number,
): Promise<string> {
  if (!Number.isSafeInteger(pageIndex) || pageIndex < 0) {
    throw new Error('Choose a valid PDF page.');
  }
  const renderer = activePagePreviewRenderer;
  if (!renderer || renderer.uri !== uri) {
    throw new Error('The PDF renderer is unavailable for this document.');
  }

  const base64 = await renderer.render(pageIndex);
  if (!base64) throw new Error('The PDF page preview is empty.');
  return `data:image/jpeg;base64,${base64}`;
}

/**
 * Returns the dimensions of each page in a local PDF.
 *
 * @param uri URI of the PDF to inspect.
 * @throws If the file is missing, empty, or cannot be read as a PDF.
 */
export async function getPdfPageSizes(uri: string): Promise<PdfPageSize[]> {
  const document = await loadPdf(uri);
  return document.getPages().map((page) => page.getSize());
}

/**
 * Embeds a PNG signature at PDF coordinates on the selected page.
 *
 * @param uri URI of the local PDF.
 * @param signatureBase64 Base64 PNG data or a PNG data URL.
 * @param pageIndex Zero-based page index.
 * @param x Left coordinate in PDF points.
 * @param y Bottom coordinate in PDF points.
 * @param width Signature width in PDF points.
 * @param height Signature height in PDF points.
 * @returns The signed PDF bytes.
 * @throws If the PDF, signature, page, or placement is invalid.
 */
export async function addSignatureToPdf(
  uri: string,
  signatureBase64: string,
  pageIndex: number,
  x: number,
  y: number,
  width: number,
  height: number,
): Promise<Uint8Array> {
  if (!signatureBase64.trim()) throw new Error('Draw and save a signature first.');
  if (!Number.isSafeInteger(pageIndex) || pageIndex < 0) {
    throw new Error('Choose a valid PDF page.');
  }
  if (
    ![x, y, width, height].every(Number.isFinite) ||
    x < 0 ||
    y < 0 ||
    width <= 0 ||
    height <= 0
  ) {
    throw new Error('Choose a valid signature position.');
  }

  const document = await loadPdf(uri);
  if (pageIndex >= document.getPageCount()) {
    throw new Error('Choose a valid PDF page.');
  }

  const page = document.getPage(pageIndex);
  const pageSize = page.getSize();
  if (x + width > pageSize.width || y + height > pageSize.height) {
    throw new Error('The signature must fit within the selected page.');
  }

  const pngDataUrl = signatureBase64.startsWith('data:image/png;base64,')
    ? signatureBase64
    : `data:image/png;base64,${signatureBase64}`;
  const pngImage = await document.embedPng(pngDataUrl);
  page.drawImage(pngImage, { x, y, width, height });
  return document.save();
}

async function loadPdf(uri: string): Promise<PDFDocument> {
  const file = new File(uri);
  if (!file.exists) throw new Error('The selected PDF was not found.');

  const bytes = await file.bytes();
  if (bytes.length === 0) throw new Error('The selected PDF is empty.');
  return PDFDocument.load(bytes);
}
