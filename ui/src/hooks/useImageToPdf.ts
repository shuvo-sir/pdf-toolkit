import { useCallback, useEffect, useRef, useState } from 'react';
import {
  pickImageFiles,
  type ImageInput,
} from '../services/imagePicker';
import { scanDocumentPages } from '../services/documentScanner';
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
import { deleteScannerPage } from '../services/scannerPageStorage';
import { useSettings } from '../context/SettingsContext';

/** Owns image selection, review edits, PDF generation, and save feedback. */
export function useImageToPdf(
  projectId?: string,
  projectLoadId?: number,
) {
  const { defaultPageSize, isLoaded: areSettingsLoaded } = useSettings();
  const createOperationActive = useRef(false);
  const scanOperationActive = useRef(false);
  const [images, setImages] = useState<ImageInput[]>([]);
  const [pageSize, setPageSize] = useState<ScannerPageSize>(() =>
    toScannerPageSize(defaultPageSize),
  );
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState<string>('Document');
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
    if (
      !areSettingsLoaded ||
      projectId ||
      activeProjectId
    ) {
      return;
    }
    setPageSize(toScannerPageSize(defaultPageSize));
  }, [activeProjectId, areSettingsLoaded, defaultPageSize, projectId]);

  useEffect(() => {
    if (!projectId) return;
    let isCurrent = true;
    setIsLoadingProject(true);
    setImages([]);
    setActiveProjectId(null);
    setProjectName('Document');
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
        setProjectName(project.name);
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

  const scanDocuments = useCallback(async (): Promise<
    'scanned' | 'cancelled' | 'failed'
  > => {
    if (
      scanOperationActive.current ||
      isPicking ||
      isScanning ||
      isExporting ||
      isLoadingProject
    ) {
      return 'failed';
    }
    scanOperationActive.current = true;
    setIsScanning(true);
    setError(null);
    setNotice(null);
    setSavedFile(null);
    try {
      const scanned = await scanDocumentPages(images);
      if (scanned === null) return 'failed';
      if (scanned.length > 0) {
        setImages((current) => [...current, ...scanned]);
      }
      return 'scanned';
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '';
      if (/cancel/i.test(message)) {
        setNotice('Document scanning was cancelled. No changes were made.');
        return 'cancelled';
      } else if (
        /scan.*already in progress|already.*scan.*in progress/i.test(message)
      ) {
        setError(
          'A document scan is already open. Finish or cancel it before starting another scan.',
        );
        return 'failed';
      } else {
        setError(
          toUserMessage(reason, 'Could not scan documents. Please try again.'),
        );
        return 'failed';
      }
    } finally {
      setIsScanning(false);
      scanOperationActive.current = false;
    }
  }, [images, isExporting, isLoadingProject, isPicking, isScanning]);

  function moveImageTo(imageId: string, targetIndex: number): void {
    const fromIndex = images.findIndex((image) => image.id === imageId);
    if (
      fromIndex < 0 ||
      targetIndex < 0 ||
      targetIndex >= images.length ||
      fromIndex === targetIndex
    ) {
      return;
    }
    const reordered = [...images];
    const [image] = reordered.splice(fromIndex, 1);
    reordered.splice(targetIndex, 0, image);
    setImages(reordered);
    setSavedFile(null);
    persistActiveProject(reordered, pageSize);
  }

  function rotateImage(imageId: string): void {
    const rotated = images.map((image) =>
      image.id === imageId
        ? { ...image, rotation: (image.rotation + 90) % 360 }
        : image,
    );
    setImages(rotated);
    setSavedFile(null);
    persistActiveProject(rotated, pageSize);
  }

  function setImageTransform(
    imageId: string,
    transform: Pick<ImageInput, 'zoomScale' | 'offsetX' | 'offsetY'>,
  ): void {
    const transformed = images.map((image) =>
      image.id === imageId
        ? {
            ...image,
            zoomScale: Math.max(0.25, Math.min(4, transform.zoomScale)),
            offsetX: Math.max(-1, Math.min(1, transform.offsetX)),
            offsetY: Math.max(-1, Math.min(1, transform.offsetY)),
          }
        : image,
    );
    setImages(transformed);
    setSavedFile(null);
    persistActiveProject(transformed, pageSize);
  }

  function removeImage(imageId: string): void {
    const removed = images.find((image) => image.id === imageId);
    if (!removed) return;
    const remaining = images.filter((image) => image.id !== imageId);
    setImages(remaining);
    setError(null);
    setSavedFile(null);
    if (activeProjectId) {
      void saveScannerProject({
        id: activeProjectId,
        name: projectName,
        pdfName: `${projectName}.pdf`,
        modifiedMs: Date.now(),
        pageSize,
        images: remaining,
      }).catch((reason: unknown) => {
        setError(toUserMessage(reason, 'Could not update this recent document.'));
      });
    } else {
      deleteScannerPage(removed.uri);
    }
  }

  function choosePageSize(nextPageSize: ScannerPageSize): void {
    setPageSize(nextPageSize);
    setSavedFile(null);
    persistActiveProject(images, nextPageSize);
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
      isLoadingProject ||
      createOperationActive.current
    ) {
      return;
    }
    createOperationActive.current = true;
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
      const pdfBytes = await createImagePdf(
        images,
        (done, total) => setExportProgress({ done, total }),
        pageSize,
      );
      setIsSaving(true);
      const savedFile = await saveNamedImagePdfBytes(pdfBytes, normalizedName);
      try {
        const project = await saveScannerProject({
          id: projectId,
          name: normalizedName,
          pdfName: savedFile.name,
          modifiedMs: Date.now(),
          pageSize,
          images,
        });
        setActiveProjectId(project.id);
        setProjectName(project.name);
      } catch (reason) {
        setNotice(
          `Saved ${savedFile.name}, but the recent-document project could not be updated.`,
        );
      }
      setSavedFile(savedFile);
      setImages([]);
    } catch (reason) {
      setError(toUserMessage(reason));
    } finally {
      setIsExporting(false);
      setIsSaving(false);
      createOperationActive.current = false;
    }
  }

  function reset(): void {
    if (!activeProjectId) {
      for (const image of images) {
        try {
          deleteScannerPage(image.uri);
        } catch {
          // Temporary page cleanup is best effort.
        }
      }
    }
    setImages([]);
    setPageSize(toScannerPageSize(defaultPageSize));
    setActiveProjectId(null);
    setProjectName('Document');
    setError(null);
    setNotice(null);
    setSavedFile(null);
    setExportProgress({ done: 0, total: 0 });
  }

  function persistActiveProject(
    nextImages: ImageInput[],
    nextPageSize: ScannerPageSize,
  ): void {
    if (!activeProjectId) return;
    void saveScannerProject({
      id: activeProjectId,
      name: projectName,
      pdfName: `${projectName}.pdf`,
      modifiedMs: Date.now(),
      pageSize: nextPageSize,
      images: nextImages,
    }).catch((reason: unknown) => {
      setError(toUserMessage(reason, 'Could not update this recent document.'));
    });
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

function toScannerPageSize(pageSize: 'A4' | 'Original'): ScannerPageSize {
  return pageSize === 'A4' ? 'a4' : 'original';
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
