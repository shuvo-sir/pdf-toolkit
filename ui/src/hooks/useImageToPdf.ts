import { useState } from 'react';
import {
  pickImageFiles,
  type ImageInput,
} from '../services/imagePicker';
import { scanDocumentPages } from '../services/documentScanner';
import { createImagePdf } from '../services/imageToPdf';
import { saveImagePdfBytes, type SavedFile } from '../services/localFiles';

/** Owns image selection, review edits, PDF generation, and save feedback. */
export function useImageToPdf() {
  const [images, setImages] = useState<ImageInput[]>([]);
  const [isPicking, setIsPicking] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [exportProgress, setExportProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedFile, setSavedFile] = useState<SavedFile | null>(null);

  async function addImages(): Promise<void> {
    if (isPicking || isScanning || isExporting) return;
    setIsPicking(true);
    setError(null);
    setNotice(null);
    setSavedFile(null);
    try {
      const selected = await pickImageFiles(images);
      if (selected === null) {
        setNotice('Image selection was cancelled. No changes were made.');
      } else if (selected.length > 0) {
        setImages((current) => [...current, ...selected]);
      }
    } catch (reason) {
      setError(toUserMessage(reason));
    } finally {
      setIsPicking(false);
    }
  }

  async function scanDocuments(): Promise<void> {
    if (isPicking || isScanning || isExporting) return;
    setIsScanning(true);
    setError(null);
    setNotice(null);
    setSavedFile(null);
    try {
      const scanned = await scanDocumentPages(images);
      if (scanned.length > 0) {
        setImages((current) => [...current, ...scanned]);
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '';
      if (/cancel/i.test(message)) {
        setNotice('Document scanning was cancelled. No changes were made.');
      } else {
        setError(toUserMessage(reason, 'Could not scan documents. Please try again.'));
      }
    } finally {
      setIsScanning(false);
    }
  }

  function moveImageTo(imageId: string, targetIndex: number): void {
    setImages((current) => {
      const fromIndex = current.findIndex((image) => image.id === imageId);
      if (
        fromIndex < 0 ||
        targetIndex < 0 ||
        targetIndex >= current.length ||
        fromIndex === targetIndex
      ) {
        return current;
      }
      const reordered = [...current];
      const [image] = reordered.splice(fromIndex, 1);
      reordered.splice(targetIndex, 0, image);
      return reordered;
    });
    setSavedFile(null);
  }

  function rotateImage(imageId: string): void {
    setImages((current) =>
      current.map((image) =>
        image.id === imageId
          ? { ...image, rotation: (image.rotation + 90) % 360 }
          : image,
      ),
    );
    setSavedFile(null);
  }

  function setImageTransform(
    imageId: string,
    transform: Pick<ImageInput, 'zoomScale' | 'offsetX' | 'offsetY'>,
  ): void {
    setImages((current) =>
      current.map((image) =>
        image.id === imageId
          ? {
              ...image,
              zoomScale: Math.max(0.25, Math.min(4, transform.zoomScale)),
              offsetX: Math.max(-1, Math.min(1, transform.offsetX)),
              offsetY: Math.max(-1, Math.min(1, transform.offsetY)),
            }
          : image,
      ),
    );
    setSavedFile(null);
  }

  function removeImage(imageId: string): void {
    setImages((current) => current.filter((image) => image.id !== imageId));
    setError(null);
    setSavedFile(null);
  }

  function reportPreviewError(name: string): void {
    setError(`Could not preview ${name}. Please choose a readable JPG or PNG.`);
  }

  async function createAndSave(): Promise<void> {
    if (images.length === 0 || isPicking || isScanning || isExporting) return;
    setIsExporting(true);
    setIsSaving(false);
    setError(null);
    setNotice(null);
    setSavedFile(null);
    setExportProgress({ done: 0, total: images.length });
    try {
      const pdfBytes = await createImagePdf(images, (done, total) =>
        setExportProgress({ done, total }),
      );
      setIsSaving(true);
      setSavedFile(await saveImagePdfBytes(pdfBytes));
    } catch (reason) {
      setError(toUserMessage(reason));
    } finally {
      setIsExporting(false);
      setIsSaving(false);
    }
  }

  function reset(): void {
    setImages([]);
    setError(null);
    setNotice(null);
    setSavedFile(null);
    setExportProgress({ done: 0, total: 0 });
  }

  return {
    images,
    isPicking,
    isScanning,
    isExporting,
    isSaving,
    exportProgress,
    error,
    notice,
    savedFile,
    addImages,
    scanDocuments,
    moveImageTo,
    rotateImage,
    setImageTransform,
    removeImage,
    reportPreviewError,
    createAndSave,
    reset,
  };
}

function toUserMessage(
  reason: unknown,
  fallbackMessage = 'Could not create the PDF. Please try again with readable JPG or PNG images.',
): string {
  const message = reason instanceof Error ? reason.message : '';
  if (/no space|enospc|storage|quota|disk full|not enough space/i.test(message)) {
    return 'Not enough storage to save the PDF. Free up space and try again.';
  }
  if (/out of memory|allocation failed|memory/i.test(message)) {
    return 'The images exceeded available memory. Try fewer or smaller images.';
  }
  if (message) return message;
  return fallbackMessage;
}
