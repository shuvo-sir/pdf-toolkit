import { Image } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { scanDocument } from 'expo-document-scanner';
import {
  MAX_IMAGE_INPUT_BYTES,
  type ImageInput,
} from './imagePicker';

const MAX_SCAN_PAGES = 100;

/** Opens the native scanner and validates its pages for the image-to-PDF flow. */
export async function scanDocumentPages(
  existingImages: ImageInput[],
): Promise<ImageInput[]> {
  const result = await scanDocument({
    quality: 0.92,
    maxNumDocuments: MAX_SCAN_PAGES,
  });
  if (result.pages.length === 0) {
    throw new Error('No document pages were scanned.');
  }

  const scanned: ImageInput[] = [];
  const scannedAt = Date.now();
  for (const [index, page] of result.pages.entries()) {
    if (
      existingImages.some((image) => image.uri === page.uri) ||
      scanned.some((image) => image.uri === page.uri)
    ) {
      continue;
    }

    const name = `scanned-${scannedAt}-page-${index + 1}.jpg`;
    const info = await FileSystem.getInfoAsync(page.uri);
    if (!info.exists || typeof info.size !== 'number' || info.size <= 0) {
      throw new Error(
        `Could not read scanned page ${index + 1}. Please scan again.`,
      );
    }
    const dimensions = await readImageDimensions(page.uri, index + 1);
    scanned.push({
      id: page.uri,
      name,
      uri: page.uri,
      mimeType: 'image/jpeg',
      sizeBytes: info.size,
      width: dimensions.width,
      height: dimensions.height,
      rotation: 0,
      zoomScale: 1,
      offsetX: 0,
      offsetY: 0,
    });
  }

  const combinedSize = [...existingImages, ...scanned].reduce(
    (total, image) => total + image.sizeBytes,
    0,
  );
  if (combinedSize > MAX_IMAGE_INPUT_BYTES) {
    throw new Error('Scanned pages exceed the combined 50 MB limit.');
  }
  return scanned;
}

function readImageDimensions(
  uri: string,
  pageNumber: number,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => {
        if (width <= 0 || height <= 0) {
          reject(
            new Error(
              `Could not read scanned page ${pageNumber}. Please scan again.`,
            ),
          );
          return;
        }
        resolve({ width, height });
      },
      () =>
        reject(
          new Error(
            `Could not read scanned page ${pageNumber}. Please scan again.`,
          ),
        ),
    );
  });
}
