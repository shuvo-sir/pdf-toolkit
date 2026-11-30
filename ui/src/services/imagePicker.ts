import * as ImagePicker from 'expo-image-picker';
import {
  deleteScannerPage,
  MAX_DOCUMENT_PAGES,
  persistScannerPage,
} from './scannerPageStorage';

export const MAX_IMAGE_INPUT_BYTES = 50 * 1024 * 1024;

export interface ImageInput {
  id: string;
  name: string;
  uri: string;
  mimeType: 'image/jpeg' | 'image/png';
  sizeBytes: number;
  width: number;
  height: number;
  rotation: number;
  zoomScale: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Opens the device gallery, copies selected JPG/PNG images to session storage,
 * and validates each result.
 *
 * @param existingImages Images already included in the review list.
 * @returns Newly selected images, or null when the picker is cancelled.
 * @throws If a selected image is unreadable or the combined input exceeds 50 MB.
 */
export async function pickImageFiles(
  existingImages: ImageInput[],
): Promise<ImageInput[] | null> {
  const remainingCapacity = MAX_DOCUMENT_PAGES - existingImages.length;
  if (remainingCapacity <= 0) {
    throw new Error(`A document can contain up to ${MAX_DOCUMENT_PAGES} pages.`);
  }

  const selection = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsMultipleSelection: true,
    selectionLimit: remainingCapacity,
    quality: 1,
  });
  if (selection.canceled) return null;

  const selected: ImageInput[] = [];
  const processedUris = new Set<string>();
  try {
    for (const [index, asset] of selection.assets
      .slice(0, remainingCapacity)
      .entries()) {
      if (
        existingImages.some((image) => image.uri === asset.uri) ||
        processedUris.has(asset.uri)
      ) {
        continue;
      }
      processedUris.add(asset.uri);

      const sourceName =
        asset.fileName?.trim() || `gallery-image-${Date.now()}-${index + 1}`;
      const extension = sourceName.split('.').pop()?.toLowerCase();
      const detectedMimeType = asset.mimeType?.toLowerCase();
      const mimeType =
        detectedMimeType === 'image/png' ||
        detectedMimeType === 'image/jpeg' ||
        detectedMimeType === 'image/jpg'
          ? detectedMimeType
          : extension === 'png'
            ? 'image/png'
            : extension === 'jpg' || extension === 'jpeg'
              ? 'image/jpeg'
              : undefined;
      if (
        mimeType !== 'image/png' &&
        mimeType !== 'image/jpeg' &&
        mimeType !== 'image/jpg'
      ) {
        throw new Error(`${sourceName} is not a supported JPG or PNG image.`);
      }

      const page = await persistScannerPage(
        asset.uri,
        sourceName,
        mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
      );
      selected.push(page);
      const combinedSize = [...existingImages, ...selected].reduce(
        (total, image) => total + image.sizeBytes,
        0,
      );
      if (combinedSize > MAX_IMAGE_INPUT_BYTES) {
        throw new Error('Selected images exceed the combined 50 MB limit.');
      }
    }
  } catch (error) {
    for (const image of selected) {
      try {
        deleteScannerPage(image.uri);
      } catch {
        // Preserve the gallery processing error if cleanup fails.
      }
    }
    throw error;
  }
  return selected;
}
