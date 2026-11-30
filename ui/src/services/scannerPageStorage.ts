import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'react-native';
import type { ImageInput } from './imagePicker';

export const MAX_DOCUMENT_PAGES = 100;
const SESSION_DIRECTORY = 'scanner-session';

/** Copies one source image into persistent scanner-session storage and reads its dimensions. */
export async function persistScannerPage(
  sourceUri: string,
  name: string,
  mimeType: ImageInput['mimeType'],
): Promise<ImageInput> {
  const directory = new Directory(Paths.document, SESSION_DIRECTORY);
  directory.create({ intermediates: true, idempotent: true });

  const extension = mimeType === 'image/png' ? 'png' : 'jpg';
  const file = new File(
    directory,
    `page-${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${extension}`,
  );
  const response = await fetch(sourceUri);
  if (!response.ok) throw new Error(`Could not read ${name}.`);

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length === 0) throw new Error(`Could not read ${name}.`);

  file.create();
  try {
    await file.write(bytes);
    const dimensions = await readImageDimensions(file.uri, name);
    return {
      id: file.uri,
      name,
      uri: file.uri,
      mimeType,
      sizeBytes: bytes.length,
      width: dimensions.width,
      height: dimensions.height,
      rotation: 0,
      zoomScale: 1,
      offsetX: 0,
      offsetY: 0,
    };
  } catch (error) {
    if (file.exists) {
      try {
        file.delete();
      } catch {
        // Preserve the original processing error if temporary-file cleanup fails.
      }
    }
    throw error;
  }
}

/** Removes a page copied to scanner-session storage. */
export function deleteScannerPage(uri: string): void {
  const file = new File(uri);
  if (file.exists) file.delete();
}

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
