import { Directory, File, Paths } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

interface MultiShareModule {
  shareAsync(contentUris: string[]): Promise<void>;
}

const multiShareModule =
  requireOptionalNativeModule<MultiShareModule>('PdfMultiShare');

export interface SavedFile {
  uri: string;
  name: string;
  sizeBytes: number;
  modifiedMs: number;
}

/** Ensures the private merged-PDF directory exists and returns its URI. */
export async function ensureMergedDir(): Promise<string> {
  const directory = new Directory(Paths.document, 'merged');
  directory.create({ intermediates: true, idempotent: true });
  return directory.uri;
}

/** Saves merged PDF bytes in app-private storage. */
export async function saveMergedBytes(bytes: Uint8Array): Promise<SavedFile> {
  return savePdfBytes(bytes, 'merged');
}

/** Saves split PDF bytes in app-private storage. */
export async function saveSplitBytes(bytes: Uint8Array): Promise<SavedFile> {
  return savePdfBytes(bytes, 'split');
}

/** Writes a generated PDF to the shared private collection with a tool prefix. */
async function savePdfBytes(
  bytes: Uint8Array,
  prefix: 'merged' | 'split',
): Promise<SavedFile> {
  let file: File | undefined;
  try {
    const directory = new Directory(await ensureMergedDir());
    let timestamp = new Date();
    file = new File(directory, `${prefix}-${formatTimestamp(timestamp)}.pdf`);

    for (let attempt = 0; file.exists && attempt < 1000; attempt += 1) {
      timestamp = new Date(timestamp.getTime() + 1000);
      file = new File(directory, `${prefix}-${formatTimestamp(timestamp)}.pdf`);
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

/** Lists saved PDFs, newest first. */
export async function listSavedFiles(): Promise<SavedFile[]> {
  const directory = new Directory(Paths.document, 'merged');
  if (!directory.exists) return [];

  return directory
    .list()
    .filter(
      (entry): entry is File =>
        entry instanceof File && entry.name.toLowerCase().endsWith('.pdf'),
    )
    .map((file) => {
      const info = file.info();
      return {
        uri: file.uri,
        name: file.name,
        sizeBytes: file.size,
        modifiedMs:
          info.modificationTime ?? timestampFromFilename(file.name) ?? 0,
      };
    })
    .sort((left, right) => right.modifiedMs - left.modifiedMs);
}

/** Removes a saved PDF; deleting an already-missing file is harmless. */
export async function deleteSavedFile(uri: string): Promise<void> {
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
  const file = new File(uri);
  if (!file.exists) throw new Error('File not found');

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

/** Opens the system share sheet for a saved PDF. */
export async function shareSavedFile(uri: string): Promise<void> {
  if (!(await new File(uri).exists)) throw new Error('File not found');
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: 'Share PDF',
  });
}

/** Opens the system share sheet with one or more saved PDFs. */
export async function shareSavedFiles(uris: string[]): Promise<void> {
  if (uris.length === 0) throw new Error('Select at least one PDF to share.');
  if (uris.length === 1) {
    await shareSavedFile(uris[0]);
    return;
  }
  if (Platform.OS !== 'android') {
    throw new Error('Sharing multiple PDFs is currently supported on Android only.');
  }

  const files = uris.map((uri) => new File(uri));
  if (files.some((file) => !file.exists)) throw new Error('File not found');

  const contentUris = await Promise.all(
    uris.map((uri) => FileSystem.getContentUriAsync(uri)),
  );
  if (!multiShareModule) {
    throw new Error('Multi-file sharing is unavailable. Rebuild the Android app.');
  }
  await multiShareModule.shareAsync(contentUris);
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
  const match =
    /^(?:merged|split)-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})\.pdf$/i.exec(
      name,
    );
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
