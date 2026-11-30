import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import {
  pickImageFiles,
  type ImageInput,
} from '../services/imagePicker';
import { scanDocumentPages } from '../services/documentScanner';
import { editScannerPages } from '../services/scanEditor';
import { createImagePdf } from '../services/imageToPdf';
import {
  normalizePdfName,
  saveNamedImagePdfBytes,
  type SavedFile,
} from '../services/localFiles';
import {
  loadScannerProject,
  saveScannerProject,
  type ScannerPageSize,
} from '../services/scannerProjects';

/** Owns image selection, review edits, PDF generation, and save feedback. */
export function useImageToPdf(
  projectId?: string,
  projectLoadId?: number,
) {
  const [images, setImages] = useState<ImageInput[]>([]);
  const [pageSize, setPageSize] = useState<ScannerPageSize>('a4');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [isLoadingProject, setIsLoadingProject] = useState(false);
  const [isPicking, setIsPicking] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [exportProgress, setExportProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedFile, setSavedFile] = useState<SavedFile | null>(null);

  useEffect(() => {
    if (!projectId) return;
    let isCurrent = true;
    setIsLoadingProject(true);
    setImages([]);
    setActiveProjectId(null);
    setPageSize('a4');
    setError(null);
    setNotice(null);
    setSavedFile(null);
    void loadScannerProject(projectId)
      .then((project) => {
        if (!isCurrent) return;
        setImages(project.images);
        setPageSize(project.pageSize);
        setActiveProjectId(project.id);
      })
      .catch((reason: unknown) => {
        if (!isCurrent) return;
        setError(toUserMessage(reason, 'Could not open this recent document.'));
      })
      .finally(() => {
        if (isCurrent) setIsLoadingProject(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [projectId, projectLoadId]);

  async function addImagesFromGallery(): Promise<boolean> {
    if (isPicking || isScanning || isExporting || isLoadingProject) return false;
    setIsPicking(true);
    setError(null);
    setNotice(null);
    setSavedFile(null);
    try {
      if (Platform.OS === 'android') {
        const edited = await editScannerPages(images, true);
        if (edited === null) {
          setNotice('Image selection was cancelled. No changes were made.');
          return false;
        }
        setImages(edited);
        return edited.length > images.length;
      }

      const selected = await pickImageFiles(images);
      if (selected === null) {
        setNotice('Image selection was cancelled. No changes were made.');
        return false;
      } else if (selected.length > 0) {
        setImages((current) => [...current, ...selected]);
        return true;
      }
      return false;
    } catch (reason) {
      setError(toGalleryError(reason));
      return false;
    } finally {
      setIsPicking(false);
    }
  }

  async function scanDocuments(): Promise<boolean> {
    if (isPicking || isScanning || isExporting || isLoadingProject) return false;
    setIsScanning(true);
    setError(null);
    setNotice(null);
    setSavedFile(null);
    try {
      const scanned = await scanDocumentPages(images);
      if (scanned.length === 0) return true;

      const combined = [...images, ...scanned];
      if (Platform.OS === 'android') {
        try {
          const edited = await editScannerPages(combined, false);
          setImages(edited ?? combined);
          if (edited === null) {
            setNotice('Scanned pages were added without further edits.');
          }
        } catch (reason) {
          setImages(combined);
          setError(
            toUserMessage(reason, 'Could not open the page editor.'),
          );
        }
      } else {
        setImages(combined);
      }
      return true;
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '';
      if (/cancel/i.test(message)) {
        setNotice('Document scanning was cancelled. No changes were made.');
      } else {
        setError(toUserMessage(reason, 'Could not scan documents. Please try again.'));
      }
      return false;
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

  function choosePageSize(nextPageSize: ScannerPageSize): void {
    setPageSize(nextPageSize);
    setSavedFile(null);
  }

  function reportPreviewError(name: string): void {
    setError(`Could not preview ${name}. Please choose a readable JPG or PNG.`);
  }

  async function createAndSave(name: string): Promise<void> {
    if (
      images.length === 0 ||
      isPicking ||
      isScanning ||
      isExporting ||
      isLoadingProject
    ) {
      return;
    }
    setIsExporting(true);
    setIsSaving(false);
    setError(null);
    setNotice(null);
    setSavedFile(null);
    setExportProgress({ done: 0, total: images.length });
    try {
      const projectId =
        activeProjectId ??
        `scanner-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const normalizedName = normalizePdfName(name);
      const pdfName = `${normalizedName}.pdf`;
      const project = await saveScannerProject({
        id: projectId,
        name: normalizedName,
        pdfName,
        modifiedMs: Date.now(),
        pageSize,
        images,
      });
      setActiveProjectId(project.id);
      const pdfBytes = await createImagePdf(
        images,
        (done, total) => setExportProgress({ done, total }),
        pageSize,
      );
      setIsSaving(true);
      const savedFile = await saveNamedImagePdfBytes(pdfBytes, normalizedName);
      await saveScannerProject({ ...project, pdfName: savedFile.name });
      setSavedFile(savedFile);
      setImages([]);
    } catch (reason) {
      setError(toUserMessage(reason));
    } finally {
      setIsExporting(false);
      setIsSaving(false);
    }
  }

  function reset(): void {
    setImages([]);
    setPageSize('a4');
    setActiveProjectId(null);
    setError(null);
    setNotice(null);
    setSavedFile(null);
    setExportProgress({ done: 0, total: 0 });
  }

  return {
    images,
    pageSize,
    isLoadingProject,
    isPicking,
    isScanning,
    isExporting,
    isSaving,
    exportProgress,
    error,
    notice,
    savedFile,
    addImagesFromGallery,
    scanDocuments,
    moveImageTo,
    rotateImage,
    setImageTransform,
    removeImage,
    choosePageSize,
    reportPreviewError,
    createAndSave,
    reset,
  };
}

function toGalleryError(reason: unknown): string {
  const message = reason instanceof Error ? reason.message : '';
  if (/permission|denied|not authorized/i.test(message)) {
    return 'Photo access was denied. Allow photo access in Settings and try again.';
  }
  return toUserMessage(
    reason,
    'Could not open the gallery. Check photo access and try again.',
  );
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
