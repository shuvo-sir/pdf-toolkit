import { requireOptionalNativeModule } from 'expo';
import {
  deleteScannerPage,
  MAX_DOCUMENT_PAGES,
  persistScannerPage,
} from './scannerPageStorage';
import {
  MAX_IMAGE_INPUT_BYTES,
  type ImageInput,
} from './imagePicker';

interface NativeEditorPage {
  uri: string;
  name: string;
  mimeType: ImageInput['mimeType'];
  sourceIndex: number;
}

interface NativeScanEditorModule {
  openEditor(
    pages: Pick<ImageInput, 'uri' | 'name' | 'mimeType'>[],
    selectFromGallery: boolean,
  ): Promise<NativeEditorPage[] | null>;
}

const scanEditor =
  requireOptionalNativeModule<NativeScanEditorModule>('ScanEditor');

/** Opens the Android-native page editor and persists its ordered output pages. */
export async function editScannerPages(
  existingPages: ImageInput[],
  selectFromGallery: boolean,
): Promise<ImageInput[] | null> {
  if (!scanEditor) {
    throw new Error('The native page editor is not available in this build.');
  }

  const result = await scanEditor.openEditor(
    existingPages.map(({ uri, name, mimeType }) => ({
      uri,
      name,
      mimeType,
    })),
    selectFromGallery,
  );
  if (result === null) return null;
  if (!Array.isArray(result) || result.length === 0) {
    throw new Error('The native editor returned no pages.');
  }
  if (result.length > MAX_DOCUMENT_PAGES) {
    throw new Error(`A document can contain up to ${MAX_DOCUMENT_PAGES} pages.`);
  }

  const preservedIndexes: number[] = [];
  let hasNewGalleryPage = false;
  for (const page of result) {
    if (
      page === null ||
      typeof page !== 'object' ||
      typeof page.uri !== 'string' ||
      typeof page.name !== 'string' ||
      (page.mimeType !== 'image/jpeg' && page.mimeType !== 'image/png') ||
      !Number.isInteger(page.sourceIndex)
    ) {
      throw new Error('The native editor returned an invalid page.');
    }
    if (page.sourceIndex === -1) {
      hasNewGalleryPage = true;
    } else {
      if (hasNewGalleryPage || page.sourceIndex < 0) {
        throw new Error('The native editor returned pages in an invalid order.');
      }
      preservedIndexes.push(page.sourceIndex);
    }
  }
  if (
    preservedIndexes.length !== existingPages.length ||
    preservedIndexes.some((sourceIndex, index) => sourceIndex !== index)
  ) {
    throw new Error('The native editor returned pages in an invalid order.');
  }

  const editedPages: ImageInput[] = [];
  try {
    for (const [index, page] of result.entries()) {
      const sourcePage =
        page.sourceIndex >= 0 ? existingPages[page.sourceIndex] : undefined;
      if (page.sourceIndex >= 0 && !sourcePage) {
        throw new Error('The native editor returned an unknown source page.');
      }
      const name =
        page.name.trim() ||
        sourcePage?.name ||
        `gallery-image-${Date.now()}-${index + 1}.jpg`;
      const editedPage = await persistScannerPage(
        page.uri,
        name,
        page.mimeType,
      );
      editedPages.push(editedPage);
      if (
        editedPages.reduce((total, current) => total + current.sizeBytes, 0) >
        MAX_IMAGE_INPUT_BYTES
      ) {
        throw new Error('Edited images exceed the combined 50 MB limit.');
      }
    }
  } catch (error) {
    for (const page of editedPages) {
      try {
        deleteScannerPage(page.uri);
      } catch {
        // Preserve the original editor processing error if cleanup fails.
      }
    }
    throw error;
  }
  return editedPages;
}
