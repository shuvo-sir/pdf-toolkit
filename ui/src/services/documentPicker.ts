import * as DocumentPicker from 'expo-document-picker';
import * as FS from 'expo-file-system/legacy';
import type { PdfInput } from '@pdf-toolkit/shared';

export const MAX_INPUT_BYTES = 50 * 1024 * 1024;

/**
 * Opens the system picker and validates PDFs and their combined size.
 *
 * @param existingFiles Already selected PDFs.
 * @returns The updated list, or null when the user cancels.
 * @throws If a selected file is not a readable PDF or exceeds the size limit.
 */
export async function pickPdfFiles(
  existingFiles: PdfInput[],
): Promise<PdfInput[] | null> {
  const selection = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf',
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (selection.canceled) return null;

  const selected: PdfInput[] = [];
  for (const asset of selection.assets) {
    const uriScheme = asset.uri.includes('://')
      ? `${asset.uri.split('://')[0]}://`
      : 'unknown://';
    console.log('Picked URI:', asset.uri);
    console.log('Picked URI scheme:', uriScheme);

    const hasPdfExtension = asset.name.toLowerCase().endsWith('.pdf');
    if (asset.mimeType !== 'application/pdf' && !hasPdfExtension) {
      throw new Error(`${asset.name} is not a PDF file.`);
    }

    const info = await FS.getInfoAsync(asset.uri);
    const sizeBytes = asset.size ?? (info.exists ? info.size : undefined);
    if (typeof sizeBytes !== 'number' || sizeBytes <= 0) {
      throw new Error(`Could not read the size of ${asset.name}.`);
    }
    if (sizeBytes > MAX_INPUT_BYTES) {
      throw new Error(`${asset.name} exceeds the 50 MB PDF limit.`);
    }
    if (
      existingFiles.some((file) => file.uri === asset.uri) ||
      selected.some((file) => file.uri === asset.uri)
    ) {
      continue;
    }
    selected.push({
      id: asset.uri,
      name: asset.name,
      uri: asset.uri,
      sizeBytes,
    });
  }

  const combinedSize = [...existingFiles, ...selected].reduce(
    (total, file) => total + file.sizeBytes,
    0,
  );
  if (combinedSize > MAX_INPUT_BYTES) {
    throw new Error('Selected PDFs exceed the combined 50 MB limit.');
  }
  return [...existingFiles, ...selected];
}
