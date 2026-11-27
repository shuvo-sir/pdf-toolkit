import { File, Paths } from 'expo-file-system';
import * as FS from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import type { ExportResult } from '@pdf-toolkit/shared';

const SAF_CALL_TIMEOUT_MS = 5000;

/** Describes failures while exporting a merged PDF. */
export class PdfExportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PdfExportError';
  }
}

/**
 * Saves merged PDF bytes through SAF, falling back to the system share sheet
 * when folder selection, file creation, or writing fails.
 *
 * @param bytes Merged PDF contents.
 * @returns The successful export destination and file metadata.
 * @throws If both SAF and sharing fail.
 */
export async function saveMergedPdf(bytes: Uint8Array): Promise<ExportResult> {
  const fileName = `merged-pdf-${Date.now()}.pdf`;
  let permission: Awaited<
    ReturnType<typeof FS.StorageAccessFramework.requestDirectoryPermissionsAsync>
  >;

  try {
    permission = await withTimeout(
      FS.StorageAccessFramework.requestDirectoryPermissionsAsync(),
      SAF_CALL_TIMEOUT_MS,
      'SAF permission request',
    );
  } catch (error) {
    console.log('[SAVE DEBUG] SAF permission request failed:', error);
    return sharePdf(bytes, fileName);
  }

  if (!permission.granted) {
    console.log('[SAVE DEBUG] SAF permission denied');
    return sharePdf(bytes, fileName);
  }
  console.log('[SAVE DEBUG] SAF permission granted');

  let safUri: string;
  try {
    const fileNameWithoutExtension = fileName.slice(0, -'.pdf'.length);
    safUri = await withTimeout(
      FS.StorageAccessFramework.createFileAsync(
        permission.directoryUri,
        fileNameWithoutExtension,
        'application/pdf',
      ),
      SAF_CALL_TIMEOUT_MS,
      'SAF file creation',
    );
    console.log('[SAVE DEBUG] SAF file created:', safUri);
  } catch (error) {
    console.log('[SAVE DEBUG] SAF file creation failed:', error);
    return sharePdf(bytes, fileName);
  }

  try {
    await writeBytesToFile(safUri, bytes);
    console.log('[SAVE DEBUG] Final path: saf');
    return {
      fileName,
      sizeBytes: bytes.byteLength,
      destination: 'saf',
    };
  } catch (error) {
    console.log('[SAVE DEBUG] SAF write failed; using share fallback:', error);
    return sharePdf(bytes, fileName);
  }
}

/**
 * Writes bytes to an existing local or SAF file using the SDK's File API.
 *
 * @param uri Destination file URI.
 * @param bytes Binary file contents.
 * @throws PdfExportError when the File API cannot write the destination.
 */
async function writeBytesToFile(
  uri: string,
  bytes: Uint8Array,
): Promise<void> {
  console.log('[SAVE DEBUG] Trying File.write:', uri, bytes.length, 'bytes');
  try {
    const file = new File(uri);
    await file.write(bytes);
    console.log('[SAVE DEBUG] File.write OK:', uri, bytes.length, 'bytes');
  } catch (error) {
    console.log('[SAVE DEBUG] File.write failed:', error);
    throw new PdfExportError('Could not write the PDF to the selected folder.');
  }
}

/**
 * Writes merged bytes to the app cache using the modern File API.
 *
 * @param bytes Binary PDF contents.
 * @param fileName Name of the cached PDF.
 * @returns The cache file URI.
 * @throws If the cache file cannot be written.
 */
async function writeCacheFile(
  bytes: Uint8Array,
  fileName: string,
): Promise<string> {
  try {
    const file = new File(Paths.cache, fileName);
    await file.write(bytes);
    console.log('[SAVE DEBUG] Cache file written:', file.uri, bytes.length);
    return file.uri;
  } catch (error) {
    console.log('[SAVE DEBUG] Cache file write failed:', error);
    throw new PdfExportError('Could not prepare the PDF for sharing.');
  }
}

/**
 * Opens the Android share sheet with a temporary cached PDF.
 *
 * @param bytes Binary PDF contents.
 * @param fileName Name for the shared PDF.
 * @returns Export metadata indicating the share route.
 * @throws If sharing is unavailable or the cache/share operation fails.
 */
async function sharePdf(
  bytes: Uint8Array,
  fileName: string,
): Promise<ExportResult> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new PdfExportError('Sharing is unavailable; the PDF was not saved.');
  }

  const fileUri = await writeCacheFile(bytes, fileName);
  await Sharing.shareAsync(fileUri, {
    dialogTitle: 'Share merged PDF',
    mimeType: 'application/pdf',
  });
  console.log('[SAVE DEBUG] Final path: share');
  return {
    fileName,
    sizeBytes: bytes.byteLength,
    destination: 'share',
  };
}

/**
 * Rejects a hung SAF request after a bounded wait and clears its timer.
 *
 * @param promise SAF operation to await.
 * @param ms Maximum wait in milliseconds.
 * @param label Operation name included in timeout errors.
 * @returns The operation result.
 * @throws If the operation rejects or exceeds the timeout.
 */
function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  let timeout: ReturnType<typeof setTimeout>;
  const timeoutPromise = new Promise<T>((_, reject) => {
    timeout = setTimeout(
      () => reject(new Error(`${label} timed out after ${ms}ms`)),
      ms,
    );
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timeout);
  });
}
