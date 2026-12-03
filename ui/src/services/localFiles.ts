import { Directory, File, Paths } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { bytesToBase64 } from './binaryEncoding';

interface MultiShareModule {
  shareAsync(contentUris: string[], mimeTypes: string[]): Promise<void>;
  shareFileAsync(contentUri: string, mimeType: string): Promise<void>;
  saveFile(name: string, mimeType: string, base64: string): Promise<SavedFile>;
  listFiles(): Promise<SavedFile[]>;
  deleteFile(uri: string): Promise<boolean>;
}

const multiShareModule =
  requireOptionalNativeModule<MultiShareModule>('PdfMultiShare');

export interface SavedFile {
  uri: string;
  name: string;
  sizeBytes: number;
  modifiedMs: number;
  mimeType: string;
}

const CONTENT_URI_PREFIX = 'content://';

/**
 * Copies a MediaStore PDF into app cache for range-based PDF.js viewing.
 *
 * @param uri Android content URI or private file URI.
 * @param name Suggested filename for the temporary copy.
 * @returns A private file with a file:// URI.
 * @throws If a content URI cannot be copied or the copy is empty.
 */
export async function preparePdfForViewer(
  uri: string,
  name: string,
): Promise<File> {
  if (!uri.startsWith(CONTENT_URI_PREFIX)) {
    return new File(uri);
  }

  const directory = new Directory(Paths.cache, 'pdf-viewer');
  directory.create({ intermediates: true, idempotent: true });
  const safeName = name
    .replace(/\.pdf$/i, '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/[. ]+$/g, '')
    .trim();
  const fileName = `viewer-${Date.now()}-${safeName || 'document'}.pdf`;
  const file = new File(directory, fileName);

  try {
    await FileSystem.copyAsync({ from: uri, to: file.uri });
  } catch {
    throw new Error('Could not copy the PDF from device storage for viewing.');
  }
  if (!file.exists || file.size <= 0) {
    if (file.exists) {
      try {
        file.delete();
      } catch {
        // Keep the original copy error as the user-facing failure.
      }
    }
    throw new Error('The PDF is empty or could not be read.');
  }
  return file;
}

/** Ensures the private merged-PDF directory exists and returns its URI. */
export async function ensureMergedDir(): Promise<string> {
  const directory = new Directory(Paths.document, 'merged');
  directory.create({ intermediates: true, idempotent: true });
  return directory.uri;
}

/** Saves merged PDF bytes to Documents/PDFToolkit on Android or private storage on iOS. */
export async function saveMergedBytes(bytes: Uint8Array): Promise<SavedFile> {
  return savePdfBytes(bytes, 'merged');
}

/** Saves a signed PDF using the requested base name. */
export async function saveSignedBytes(
  bytes: Uint8Array,
  requestedName: string,
): Promise<SavedFile> {
  return savePdfBytes(bytes, 'merged', normalizePdfName(requestedName));
}

/** Saves split PDF bytes to Documents/PDFToolkit on Android or private storage on iOS. */
export async function saveSplitBytes(bytes: Uint8Array): Promise<SavedFile> {
  return savePdfBytes(bytes, 'split');
}

/** Saves a compressed PDF to My Files on the current platform. */
export async function saveCompressedBytes(bytes: Uint8Array): Promise<SavedFile> {
  return savePdfBytes(bytes, 'compressed');
}

/** Saves a watermarked or page-numbered PDF to My Files. */
export async function saveStampedBytes(
  bytes: Uint8Array,
  kind: 'watermark' | 'numbers',
): Promise<SavedFile> {
  return savePdfBytes(bytes, kind === 'watermark' ? 'watermarked' : 'numbered');
}

/** Saves an image-generated PDF to My Files on the current platform. */
export async function saveImagePdfBytes(bytes: Uint8Array): Promise<SavedFile> {
  return savePdfBytes(bytes, 'image-to-pdf');
}

/** Saves an image-generated PDF using a user-provided document name. */
export async function saveNamedImagePdfBytes(
  bytes: Uint8Array,
  requestedName: string,
): Promise<SavedFile> {
  const baseName = normalizePdfName(requestedName);
  return savePdfBytes(bytes, 'image-to-pdf', baseName);
}

/** Returns a filesystem-safe PDF base name or reports an empty name. */
export function normalizePdfName(requestedName: string): string {
  const baseName = requestedName
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/[. ]+$/g, '')
    .trim();
  if (!baseName) throw new Error('Enter a valid PDF name.');
  return baseName;
}

/**
 * Saves one rendered page image to Documents/PDFToolkit on Android or private storage on iOS.
 *
 * @param base64 Encoded image data without a data-URL prefix.
 * @param pageNumber One-based source PDF page number.
 * @param format Output image format.
 * @returns Metadata for the saved image.
 * @throws If the image cannot be written to the platform's output storage.
 */
export async function savePageImage(
  base64: string,
  pageNumber: number,
  format: 'png' | 'jpg',
): Promise<SavedFile> {
  if (Platform.OS === 'android') {
    return saveSharedImage(base64, pageNumber, format);
  }
  const directory = new Directory(Paths.document, 'images');
  directory.create({ intermediates: true, idempotent: true });

  let timestamp = new Date();
  let file = new File(directory, imageFileName(timestamp, pageNumber, format));
  for (let attempt = 0; file.exists && attempt < 1000; attempt += 1) {
    timestamp = new Date(timestamp.getTime() + 1000);
    file = new File(directory, imageFileName(timestamp, pageNumber, format));
  }
  if (file.exists) throw new Error('Could not find an available filename.');

  try {
    file.create();
    await file.write(base64, { encoding: 'base64' });
    const info = file.info();
    return {
      uri: file.uri,
      name: file.name,
      sizeBytes: file.size,
      modifiedMs: info.modificationTime ?? timestamp.getTime(),
      mimeType: format === 'png' ? 'image/png' : 'image/jpeg',
    };
  } catch {
    if (file.exists) {
      try {
        file.delete();
      } catch {
        // The save failure is reported below; cleanup is best effort.
      }
    }
    throw new Error('Could not save image. Check free storage.');
  }
}

/**
 * Copies existing app-private outputs into the Android shared output folder.
 * Private originals are intentionally retained until the user deletes them.
 *
 * @returns The number of private files copied successfully.
 * @throws If shared storage cannot write a migrated file.
 */
export async function migratePrivateFiles(): Promise<number> {
  const imageDirectory = new Directory(Paths.document, 'images');
  const sources: File[] = [
    ...(new Directory(Paths.document, 'merged').exists
      ? new Directory(Paths.document, 'merged').list().filter(
          (entry): entry is File => entry instanceof File,
        )
      : []),
    ...(imageDirectory.exists
      ? imageDirectory.list().filter(
          (entry): entry is File => entry instanceof File,
        )
      : []),
  ];

  let copied = 0;
  for (const source of sources) {
    if (!/\.(pdf|png|jpe?g)$/i.test(source.name) || !source.exists) continue;
    const bytes = new Uint8Array(await source.arrayBuffer());
    await saveSharedBytes(bytes, source.name);
    copied += 1;
  }
  return copied;
}

/** Writes a generated PDF to Documents/PDFToolkit on Android or private storage on iOS. */
async function savePdfBytes(
  bytes: Uint8Array,
  prefix:
    | 'merged'
    | 'split'
    | 'compressed'
    | 'watermarked'
    | 'numbered'
    | 'image-to-pdf',
  requestedName?: string,
): Promise<SavedFile> {
  if (Platform.OS === 'android') {
    let timestamp = new Date();
    let name = requestedName
      ? `${requestedName}.pdf`
      : `${prefix}-${formatTimestamp(timestamp)}.pdf`;
    const existing = new Set((await listSavedFiles()).map((file) => file.name));
    for (let attempt = 0; existing.has(name) && attempt < 1000; attempt += 1) {
      name = requestedName
        ? `${requestedName}-copy-${attempt + 2}.pdf`
        : `${prefix}-${formatTimestamp(
            new Date(timestamp.getTime() + (attempt + 1) * 1000),
          )}.pdf`;
    }
    if (existing.has(name)) throw new Error('Could not find an available filename.');
    return saveSharedBytes(bytes, name);
  }

  let file: File | undefined;
  try {
    const directory = new Directory(await ensureMergedDir());
    let timestamp = new Date();
    file = new File(
      directory,
      requestedName
        ? `${requestedName}.pdf`
        : `${prefix}-${formatTimestamp(timestamp)}.pdf`,
    );

    for (let attempt = 0; file.exists && attempt < 1000; attempt += 1) {
      file = new File(
        directory,
        requestedName
          ? `${requestedName}-copy-${attempt + 2}.pdf`
          : `${prefix}-${formatTimestamp(
              new Date(timestamp.getTime() + (attempt + 1) * 1000),
            )}.pdf`,
      );
    }
    if (file.exists) throw new Error('Could not find an available filename.');

    file.create();
    await file.write(bytes);
    const info = file.info();
    return {
      uri: file.uri,
      name: file.name,
      sizeBytes: file.size,
      modifiedMs: info.modificationTime ?? timestamp.getTime(),
      mimeType: 'application/pdf',
    };
  } catch {
    if (file?.exists) {
      try {
        file.delete();
      } catch {
        // The save failure is reported below; cleanup is best effort.
      }
    }
    throw new Error('Could not save PDF. Check free storage.');
  }
}

/**
 * Saves one binary file in the app-owned Documents/PDFToolkit folder.
 *
 * @param bytes Complete file contents.
 * @param name Desired filename.
 * @returns Metadata for the created shared file.
 * @throws If the native storage module cannot write the file.
 */
async function saveSharedBytes(bytes: Uint8Array, name: string): Promise<SavedFile> {
  const storage = getStorageModule();
  const existing = new Set((await storage.listFiles()).map((file) => file.name));
  if (existing.has(name)) {
    const dot = name.lastIndexOf('.');
    const base = dot >= 0 ? name.slice(0, dot) : name;
    const extension = dot >= 0 ? name.slice(dot) : '';
    let copyNumber = 2;
    while (existing.has(`${base}-copy-${copyNumber}${extension}`)) copyNumber += 1;
    name = `${base}-copy-${copyNumber}${extension}`;
  }

  return storage.saveFile(name, mimeTypeFromName(name), bytesToBase64(bytes));
}

/** Saves one rendered page image in the Android shared output folder. */
async function saveSharedImage(
  base64: string,
  pageNumber: number,
  format: 'png' | 'jpg',
): Promise<SavedFile> {
  let timestamp = new Date();
  let name = imageFileName(timestamp, pageNumber, format);
  const existing = new Set((await listSavedFiles()).map((file) => file.name));
  for (let attempt = 0; existing.has(name) && attempt < 1000; attempt += 1) {
    timestamp = new Date(timestamp.getTime() + 1000);
    name = imageFileName(timestamp, pageNumber, format);
  }
  if (existing.has(name)) throw new Error('Could not find an available filename.');

  const storage = getStorageModule();
  return storage.saveFile(
    name,
    format === 'png' ? 'image/png' : 'image/jpeg',
    base64,
  );
}

/** Returns the native scoped-storage bridge or explains when a rebuild is needed. */
function getStorageModule(): MultiShareModule {
  if (
    !multiShareModule?.saveFile ||
    !multiShareModule.listFiles ||
    !multiShareModule.deleteFile ||
    !multiShareModule.shareAsync ||
    !multiShareModule.shareFileAsync
  ) {
    throw new Error(
      'Shared file storage is unavailable. Rebuild and reinstall the Android app to enable Documents/PDFToolkit.',
    );
  }
  return multiShareModule;
}

/** Lists shared outputs and legacy private outputs, newest first. */
export async function listSavedFiles(): Promise<SavedFile[]> {
  if (Platform.OS === 'android') {
    const sharedFiles = (await getStorageModule().listFiles()).filter((file) =>
      /\.(pdf|png|jpe?g)$/i.test(file.name),
    );
    return [...sharedFiles, ...listPrivateFiles()].sort(
      (left, right) => right.modifiedMs - left.modifiedMs,
    );
  }

  return listPrivateFiles();
}

/** Lists legacy app-private files so existing exports remain available. */
function listPrivateFiles(): SavedFile[] {
  const directories = [
    new Directory(Paths.document, 'merged'),
    new Directory(Paths.document, 'images'),
  ];
  return directories
    .filter((directory) => directory.exists)
    .flatMap((directory) => directory.list())
    .filter(
      (entry): entry is File =>
        entry instanceof File &&
        /\.(pdf|png|jpe?g)$/i.test(entry.name),
    )
    .map((file) => {
      const info = file.info();
      return {
        uri: file.uri,
        name: file.name,
        sizeBytes: file.size,
        modifiedMs:
          info.modificationTime ?? timestampFromFilename(file.name) ?? 0,
        mimeType: mimeTypeFromName(file.name),
      };
    })
    .sort((left, right) => right.modifiedMs - left.modifiedMs);
}

/** Removes a saved file; deleting an already-missing file is harmless. */
export async function deleteSavedFile(uri: string): Promise<void> {
  if (uri.startsWith(CONTENT_URI_PREFIX)) {
    await getStorageModule().deleteFile(uri);
    return;
  }

  const file = new File(uri);
  if (!file.exists) return;

  try {
    file.delete();
  } catch (error) {
    if (file.exists) throw error;
  }
}

/** Opens a saved PDF in an installed viewer, falling back to the share sheet. */
export async function openSavedFile(uri: string): Promise<void> {
  if (uri.startsWith(CONTENT_URI_PREFIX)) {
    const savedFile = await getSharedSavedFile(uri);
    if (savedFile.mimeType !== 'application/pdf') {
      throw new Error('Only PDF files can be opened in the PDF viewer.');
    }
    try {
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: uri,
        flags: 1,
        type: 'application/pdf',
      });
    } catch {
      await shareSavedFile(uri);
    }
    return;
  }

  const file = new File(uri);
  if (!file.exists) throw new Error('File not found');
  if (file.extension.toLowerCase() !== '.pdf') {
    throw new Error('Only PDF files can be opened in the PDF viewer.');
  }

  try {
    const contentUri = await FileSystem.getContentUriAsync(uri);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      flags: 1,
      type: 'application/pdf',
    });
  } catch {
    await shareSavedFile(uri);
  }
}

/** Opens the system share sheet for a saved PDF or image. */
export async function shareSavedFile(uri: string): Promise<void> {
  if (uri.startsWith(CONTENT_URI_PREFIX)) {
    const savedFile = await getSharedSavedFile(uri);
    await getStorageModule().shareFileAsync(uri, savedFile.mimeType);
    return;
  }

  const file = new File(uri);
  if (!file.exists) throw new Error('File not found');
  const mimeType = mimeTypeFromName(file.name);
  await Sharing.shareAsync(uri, {
    mimeType,
    dialogTitle: mimeType === 'application/pdf' ? 'Share PDF' : 'Share image',
  });
}

/** Opens the system share sheet with one or more saved files. */
export async function shareSavedFiles(uris: string[]): Promise<void> {
  if (uris.length === 0) throw new Error('Select at least one file to share.');
  if (uris.length === 1) {
    await shareSavedFile(uris[0]);
    return;
  }
  if (Platform.OS !== 'android') {
    throw new Error('Sharing multiple files is currently supported on Android only.');
  }

  const module = getStorageModule();
  const sharedFiles = await module.listFiles();
  const files = await Promise.all(
    uris.map(async (uri) => {
      if (uri.startsWith(CONTENT_URI_PREFIX)) {
        const savedFile = sharedFiles.find((file) => file.uri === uri);
        if (!savedFile) throw new Error('File not found');
        return { contentUri: uri, mimeType: savedFile.mimeType };
      }

      const file = new File(uri);
      if (!file.exists) throw new Error('File not found');
      return {
        contentUri: await FileSystem.getContentUriAsync(uri),
        mimeType: mimeTypeFromName(file.name),
      };
    }),
  );
  await module.shareAsync(
    files.map((file) => file.contentUri),
    files.map((file) => file.mimeType),
  );
}

/** Looks up a shared content URI without treating it as a filesystem path. */
async function getSharedSavedFile(uri: string): Promise<SavedFile> {
  const savedFile = (await getStorageModule().listFiles()).find(
    (file) => file.uri === uri,
  );
  if (!savedFile) throw new Error('File not found');
  return savedFile;
}

/** Formats a local date as the sortable filename suffix used for saved PDFs. */
function formatTimestamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

/** Parses the timestamp suffix for SDK/platforms without file modification times. */
function timestampFromFilename(name: string): number | undefined {
  const pdfMatch =
    /^(?:merged|split|compressed|image-to-pdf)-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})\.pdf$/i.exec(
      name,
    );
  const imageMatch =
    /^page-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})-\d+\.(?:png|jpe?g)$/i.exec(
      name,
    );
  const match = pdfMatch ?? imageMatch;
  if (!match) return undefined;
  const [, year, month, day, hour, minute, second] = match;
  return new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
  ).getTime();
}

/** Builds a sortable private image filename for one exported PDF page. */
function imageFileName(
  date: Date,
  pageNumber: number,
  format: 'png' | 'jpg',
): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  const timestamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `page-${timestamp}-${String(pageNumber).padStart(4, '0')}.${format}`;
}

/** Resolves supported saved file extensions to their sharing MIME types. */
function mimeTypeFromName(name: string): string {
  const extension = name.split('.').pop()?.toLowerCase();
  if (extension === 'pdf') return 'application/pdf';
  if (extension === 'png') return 'image/png';
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  throw new Error(`Unsupported saved file type: ${name}`);
}
