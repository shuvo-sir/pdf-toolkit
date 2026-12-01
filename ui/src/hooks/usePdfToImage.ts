import { useEffect, useRef, useState } from 'react';
import type { PdfInput } from '@pdf-toolkit/shared';
import {
  type ImageFormat,
  type PdfPageGridHandle,
} from '../components/PdfPageGrid';
import { pickPdfFile } from '../services/documentPicker';
import { savePageImage, type SavedFile } from '../services/localFiles';
import { parsePageRanges, readPdfBase64 } from '../services/pdfSplit';
import {
  buildPdfThumbnailHtml,
  PDF_PREVIEW_START_TIMEOUT_MS,
} from '../services/pdfViewer';

/** Owns PDF selection, page selection, sequential rendering, and image saves. */
export function usePdfToImage() {
  const rendererRef = useRef<PdfPageGridHandle>(null);
  const [file, setFile] = useState<PdfInput | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [rangeInput, setRangeInput] = useState('');
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [format, setFormat] = useState<ImageFormat>('png');
  const [isPicking, setIsPicking] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [thumbnailProgress, setThumbnailProgress] = useState({
    done: 0,
    total: 0,
  });
  const [previewing, setPreviewing] = useState(false);
  const [previewProgress, setPreviewProgress] = useState({
    done: 0,
    total: 0,
  });
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [savedFiles, setSavedFiles] = useState<SavedFile[]>([]);

  useEffect(() => {
    if (!html || pageCount > 0) return;
    const timeout = setTimeout(() => {
      reportError('The PDF is taking too long to open. Try a smaller file.');
    }, PDF_PREVIEW_START_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [html, pageCount]);

  /** Selects a PDF and prepares the bundled offline PDF.js renderer. */
  async function choosePdf(): Promise<void> {
    setIsPicking(true);
    setError(null);
    try {
      const picked = await pickPdfFile();
      if (!picked) return;

      setFile(picked);
      setHtml(null);
      setPageCount(0);
      setSelectedPages([]);
      setRangeInput('');
      setRangeError(null);
      setSavedFiles([]);
      setIsReady(false);
      setThumbnailProgress({ done: 0, total: 0 });
      setPreviewing(false);
      setPreviewProgress({ done: 0, total: 0 });
      setIsLoading(true);
      const base64 = await readPdfBase64(picked.uri);
      setHtml(await buildPdfThumbnailHtml(base64));
    } catch (reason) {
      setError(toUserMessage(reason));
      setIsLoading(false);
    } finally {
      setIsPicking(false);
    }
  }

  /** Toggles one page selected from the rendered thumbnail grid. */
  function togglePage(page: number): void {
    setSelectedPages((current) =>
      current.includes(page)
        ? current.filter((value) => value !== page)
        : [...current, page].sort((left, right) => left - right),
    );
    setSavedFiles([]);
  }

  /** Clears every selected page and page-range entry. */
  function clearSelection(): void {
    setSelectedPages([]);
    setRangeInput('');
    setRangeError(null);
    setSavedFiles([]);
    setPreviewing(false);
    setPreviewProgress({ done: 0, total: 0 });
  }

  /** Adds individual page numbers and inclusive ranges to the selection. */
  function addPages(): void {
    try {
      const pages = parsePageRanges(rangeInput, pageCount);
      setSelectedPages((current) =>
        [...new Set([...current, ...pages])].sort((left, right) => left - right),
      );
      setRangeInput('');
      setRangeError(null);
      setSavedFiles([]);
    } catch (reason) {
      setRangeError(toUserMessage(reason));
    }
  }

  /** Selects every page, or clears the selection when all are selected. */
  function toggleAllPages(): void {
    setSelectedPages((current) =>
      current.length === pageCount
        ? []
        : Array.from({ length: pageCount }, (_, index) => index + 1),
    );
    setRangeError(null);
    setSavedFiles([]);
  }

  /** Clears a page-selection syntax error while the user edits the input. */
  function updateRangeInput(value: string): void {
    setRangeInput(value);
    setRangeError(null);
  }

  /** Changes output type and invalidates any prior export confirmation. */
  function updateFormat(value: ImageFormat): void {
    setFormat(value);
    setSavedFiles([]);
  }

  /** Renders and saves selected pages one at a time to limit peak memory use. */
  async function exportSelection(): Promise<void> {
    if (!file || selectedPages.length === 0 || !isReady || rangeError) return;
    setIsExporting(true);
    setError(null);
    setSavedFiles([]);
    setExportProgress({ done: 0, total: selectedPages.length });
    const saved: SavedFile[] = [];

    try {
      for (let index = 0; index < selectedPages.length; index += 1) {
        const page = selectedPages[index];
        const base64 = await rendererRef.current?.renderPage(page, format);
        if (!base64) throw new Error('The PDF renderer is unavailable.');
        saved.push(await savePageImage(base64, page, format));
        setSavedFiles([...saved]);
        setExportProgress({ done: index + 1, total: selectedPages.length });
      }
    } catch (reason) {
      const detail = toUserMessage(reason);
      setError(
        saved.length > 0
          ? `Export stopped after saving ${saved.length} image${saved.length === 1 ? '' : 's'} to My Files. ${detail}`
          : detail,
      );
    } finally {
      setIsExporting(false);
    }
  }

  /** Reports fatal PDF.js errors without hiding the failure. */
  function reportError(message: string): void {
    setError(
      /encrypt|password/i.test(message)
        ? 'This PDF is encrypted or password-protected and cannot be converted.'
        : /did not start within|taking too long/i.test(message)
          ? 'PDF preview took too long to start. Try a smaller PDF or another file.'
          : `Could not read this PDF. It may be damaged or unsupported. ${message}`,
    );
    setHtml(null);
    setPageCount(0);
    setIsLoading(false);
    setIsReady(false);
  }

  /** Reports a single thumbnail failure while retaining other pages. */
  function reportThumbnailError(page: number, message: string): void {
    setError(
      `Could not render page ${page}. The PDF may be damaged or unsupported. ${message}`,
    );
  }

  /** Resets the current selection so another PDF can be converted. */
  function reset(): void {
    if (isExporting) return;
    setFile(null);
    setHtml(null);
    setPageCount(0);
    setSelectedPages([]);
    setRangeInput('');
    setRangeError(null);
    setIsLoading(false);
    setIsReady(false);
    setThumbnailProgress({ done: 0, total: 0 });
    setPreviewing(false);
    setPreviewProgress({ done: 0, total: 0 });
    setError(null);
    setSavedFiles([]);
  }

  return {
    rendererRef,
    file,
    html,
    pageCount,
    selectedPages,
    rangeInput,
    rangeError,
    format,
    isPicking,
    isLoading,
    isReady,
    thumbnailProgress,
    previewing,
    previewProgress,
    isExporting,
    exportProgress,
    error,
    savedFiles,
    choosePdf,
    addPages,
    toggleAllPages,
    togglePage,
    clearSelection,
    updateRangeInput,
    updateFormat,
    exportSelection,
    reportError,
    reportThumbnailError,
    reset,
    setPageCount: (count: number) => {
      setPageCount(count);
    },
    setThumbnailProgress,
    setPreviewProgress,
    setPreviewing,
    setViewerReady: (ready: boolean) => {
      setIsReady(ready);
      if (ready) setIsLoading(false);
    },
    setLoading: setIsLoading,
  };
}

/** Maps common parser and memory failures to useful UI messages. */
function toUserMessage(reason: unknown): string {
  const message = reason instanceof Error ? reason.message : '';
  if (/encrypt|password/i.test(message)) {
    return 'This PDF is encrypted or password-protected and cannot be converted.';
  }
  if (/out of memory|allocation failed|memory/i.test(message)) {
    return 'The conversion exceeded available memory. Try a smaller PDF or fewer pages.';
  }
  return message || 'Could not process this PDF. Try another file.';
}
