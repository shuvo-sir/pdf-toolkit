import { scanDocument } from 'expo-document-scanner';
import {
  MAX_IMAGE_INPUT_BYTES,
  type ImageInput,
} from './imagePicker';
import {
  deleteScannerPage,
  MAX_DOCUMENT_PAGES,
  persistScannerPage,
} from './scannerPageStorage';

let isScannerActive = false;

/** Opens the native scanner and validates its pages for the image-to-PDF flow. */
export async function scanDocumentPages(
  existingImages: ImageInput[],
): Promise<ImageInput[] | null> {
  if (isScannerActive) {
    console.warn('Scanner is already active, ignoring request.');
    return null;
  }
  isScannerActive = true;

  try {
    const remainingCapacity = MAX_DOCUMENT_PAGES - existingImages.length;
    if (remainingCapacity <= 0) {
      throw new Error(
        `A document can contain up to ${MAX_DOCUMENT_PAGES} pages.`,
      );
    }

    const result = await scanDocument({
      quality: 0.92,
      maxNumDocuments: remainingCapacity,
      galleryImportAllowed: true,
    });
    if (result.pages.length === 0) {
      throw new Error('No document pages were scanned.');
    }

    const scanned: ImageInput[] = [];
    const scannedAt = Date.now();
    try {
      for (const [index, page] of result.pages
        .slice(0, remainingCapacity)
        .entries()) {
        if (existingImages.some((image) => image.uri === page.uri)) continue;

        const name = `scanned-${scannedAt}-page-${index + 1}.jpg`;
        const image = await persistScannerPage(
          page.uri,
          name,
          'image/jpeg',
        );
        scanned.push(image);
        const combinedSize = [...existingImages, ...scanned].reduce(
          (total, current) => total + current.sizeBytes,
          0,
        );
        if (combinedSize > MAX_IMAGE_INPUT_BYTES) {
          throw new Error('Scanned pages exceed the combined 50 MB limit.');
        }
      }
    } catch (error) {
      for (const image of scanned) {
        try {
          deleteScannerPage(image.uri);
        } catch {
          // Preserve the scanning error if cleanup fails.
        }
      }
      throw error;
    }

    return scanned;
  } finally {
    isScannerActive = false;
  }
}
