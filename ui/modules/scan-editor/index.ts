import { requireNativeModule } from 'expo-modules-core';

export type ScanEditorPage = {
  uri: string;
  name: string;
  mimeType: 'image/jpeg' | 'image/png';
};

export type ScanEditorResultPage = {
  uri: string;
  name: string;
  mimeType: 'image/jpeg' | 'image/png';
  sourceIndex: number;
};

type ScanEditorNativeModule = {
  openEditor(
    pages: ScanEditorPage[],
    selectFromGallery: boolean
  ): Promise<ScanEditorResultPage[] | null>;
};

const ScanEditor = requireNativeModule<ScanEditorNativeModule>('ScanEditor');

export function openEditor(
  pages: ScanEditorPage[],
  selectFromGallery: boolean
): Promise<ScanEditorResultPage[] | null> {
  return ScanEditor.openEditor(pages, selectFromGallery);
}
