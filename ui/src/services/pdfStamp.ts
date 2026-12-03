import { File } from 'expo-file-system';
import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';

/**
 * Adds a centered, diagonal watermark to every page of a local PDF.
 *
 * @param uri URI of the local PDF.
 * @param text Watermark text.
 * @returns The modified PDF bytes.
 * @throws If the file is missing, empty, encrypted, or cannot be modified.
 */
export async function addWatermark(
  uri: string,
  text: string,
): Promise<Uint8Array> {
  const watermark = text.trim();
  if (!watermark) throw new Error('Enter watermark text.');

  const document = await loadPdf(uri);
  const font = await document.embedFont(StandardFonts.HelveticaBold);

  for (const page of document.getPages()) {
    const { width, height } = page.getSize();
    const maxFontSize = Math.max(1, Math.min(60, Math.min(width, height) * 0.18));
    const widthAtMaxSize = font.widthOfTextAtSize(watermark, maxFontSize);
    const rotatedExtent = (widthAtMaxSize + maxFontSize) * Math.SQRT1_2;
    const fitScale =
      rotatedExtent > 0
        ? Math.min(1, (Math.min(width, height) * 0.9) / rotatedExtent)
        : 1;
    const fontSize = maxFontSize * fitScale;
    const textWidth = font.widthOfTextAtSize(watermark, fontSize);
    const halfTurn = Math.SQRT1_2;

    page.drawText(watermark, {
      x: width / 2 - (textWidth * halfTurn - fontSize * halfTurn) / 2,
      y: height / 2 - (textWidth * halfTurn + fontSize * halfTurn) / 2,
      size: fontSize,
      font,
      rotate: degrees(45),
      color: rgb(0.5, 0.5, 0.5),
      opacity: 0.3,
    });
  }

  return document.save({ useObjectStreams: true });
}

/**
 * Adds centered "Page X of Y" labels near the bottom of every page.
 *
 * @param uri URI of the local PDF.
 * @returns The modified PDF bytes.
 * @throws If the file is missing, empty, encrypted, or cannot be modified.
 */
export async function addPageNumbers(uri: string): Promise<Uint8Array> {
  const document = await loadPdf(uri);
  const font = await document.embedFont(StandardFonts.Helvetica);
  const pages = document.getPages();
  const total = pages.length;

  pages.forEach((page, index) => {
    const text = `Page ${index + 1} of ${total}`;
    const fontSize = 10;
    const textWidth = font.widthOfTextAtSize(text, fontSize);
    const { width } = page.getSize();

    page.drawText(text, {
      x: (width - textWidth) / 2,
      y: 20,
      size: fontSize,
      font,
      color: rgb(0.35, 0.35, 0.35),
    });
  });

  return document.save({ useObjectStreams: true });
}

async function loadPdf(uri: string): Promise<PDFDocument> {
  const file = new File(uri);
  if (!file.exists) throw new Error('The selected PDF was not found.');

  const bytes = await file.bytes();
  if (bytes.length === 0) throw new Error('The selected PDF is empty.');
  return PDFDocument.load(bytes);
}
