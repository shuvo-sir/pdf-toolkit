import { Image } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';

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
 * Opens the system picker for multiple JPG/PNG images and validates each result.
 *
 * @param existingImages Images already included in the review list.
 * @returns Newly selected images, or null when the picker is cancelled.
 * @throws If a selected image is unreadable or the combined input exceeds 50 MB.
 */
export async function pickImageFiles(
  existingImages: ImageInput[],
): Promise<ImageInput[] | null> {
  const selection = await DocumentPicker.getDocumentAsync({
    type: ['image/jpeg', 'image/png'],
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (selection.canceled) return null;

  const selected: ImageInput[] = [];
  for (const asset of selection.assets) {
    if (
      existingImages.some((image) => image.uri === asset.uri) ||
      selected.some((image) => image.uri === asset.uri)
    ) {
      continue;
    }

    const extension = asset.name.split('.').pop()?.toLowerCase();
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
      throw new Error(`${asset.name} is not a supported JPG or PNG image.`);
    }

    const info = await FileSystem.getInfoAsync(asset.uri);
    const sizeBytes = asset.size ?? (info.exists ? info.size : undefined);
    if (!info.exists || typeof sizeBytes !== 'number' || sizeBytes <= 0) {
      throw new Error(`Could not read ${asset.name}. Please choose it again.`);
    }

    const dimensions = await readImageDimensions(asset.uri, asset.name);
    selected.push({
      id: asset.uri,
      name: asset.name,
      uri: asset.uri,
      mimeType: mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
      sizeBytes,
      width: dimensions.width,
      height: dimensions.height,
      rotation: 0,
      zoomScale: 1,
      offsetX: 0,
      offsetY: 0,
    });
  }

  const combinedSize = [...existingImages, ...selected].reduce(
    (total, image) => total + image.sizeBytes,
    0,
  );
  if (combinedSize > MAX_IMAGE_INPUT_BYTES) {
    throw new Error('Selected images exceed the combined 50 MB limit.');
  }
  return selected;
}

/** Resolves image dimensions through the platform decoder to catch unreadable files. */
function readImageDimensions(
  uri: string,
  name: string,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => {
        if (width <= 0 || height <= 0) {
          reject(new Error(`Could not read ${name}. Please choose it again.`));
          return;
        }
        resolve({ width, height });
      },
      () => reject(new Error(`Could not read ${name}. Please choose it again.`)),
    );
  });
}
