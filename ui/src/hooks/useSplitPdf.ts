import { useRef, useState } from 'react';
import type { PdfInput } from '@pdf-toolkit/shared';
import { buildPdfThumbnailHtml } from '../services/pdfViewer';
import { pickPdfFile } from '../services/documentPicker';
import { saveSplitBytes, type SavedFile } from '../services/localFiles';
import {
  parsePageRanges,
  PdfSplitError,
  readPdfBase64,
  readPdfBytes,
  splitPdfPages,
} from '../services/pdfSplit';

/** Owns source selection, page selection, preview progress, and PDF export. */
export function useSplitPdf() {
  const exportOperationActive = useRef(false);
  const [file, setFile] = useState<PdfInput | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [rangeInput, setRangeInput] = useState('');
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [rangeFeedback, setRangeFeedback] = useState<string | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [thumbnailProgress, setThumbnailProgress] = useState({ done: 0, total: 0 });
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState({ done: 0, total: 0 });
  const [previewing, setPreviewing] = useState(false);
  const [previewProgress, setPreviewProgress] = useState({ done: 0, total: 0 });
  const [viewerReady, setViewerReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFile, setSavedFile] = useState<SavedFile | null>(null);

  /** Selects one local PDF and prepares its offline page thumbnail grid. */
  async function choosePdf(): Promise<void> {
    setIsPicking(true);
    setError(null);
    setSavedFile(null);
    try {
      const picked = await pickPdfFile();
      if (!picked) return;
      setFile(picked);
      setHtml(null);
      setSelectedPages([]);
      setPageCount(0);
      setRangeInput('');
      setRangeError(null);
      setRangeFeedback(null);
      setThumbnailProgress({ done: 0, total: 0 });
      setViewerReady(false);
      setPreviewing(false);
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

  /** Adds validated page numbers and ranges to the current page selection. */
  function addRange(): void {
    if (!rangeInput.trim()) {
      setRangeError('Enter page numbers or ranges, such as 1, 3-5.');
      setRangeFeedback(null);
      return;
    }
    try {
      const pages = parsePageRanges(rangeInput, pageCount);
      const newPages = pages.filter((page) => !selectedPages.includes(page));
      setSelectedPages(
        [...new Set([...selectedPages, ...pages])].sort((a, b) => a - b),
      );
      setRangeError(null);
      setRangeFeedback(
        newPages.length === 0
          ? 'Those pages are already selected.'
          : `Added ${newPages.length} ${newPages.length === 1 ? 'page' : 'pages'} to the selection.`,
      );
    } catch (reason) {
      setRangeError(toUserMessage(reason));
      setRangeFeedback(null);
    }
  }

  /** Clears range feedback while the user edits the range expression. */
  function updateRangeInput(value: string): void {
    setRangeInput(value);
    setRangeError(null);
    setRangeFeedback(null);
  }

  /** Toggles a page selected from the thumbnail grid. */
  function togglePage(page: number): void {
    setSelectedPages((current) =>
      current.includes(page)
        ? current.filter((value) => value !== page)
        : [...current, page].sort((left, right) => left - right),
    );
    setRangeFeedback(null);
    setSavedFile(null);
  }

  /** Clears the selection without changing the source PDF. */
  function clearSelection(): void {
    setSelectedPages([]);
    setRangeInput('');
    setRangeError(null);
    setRangeFeedback(null);
    setSavedFile(null);
  }

  /** Splits the selected pages and saves the result to the platform's output folder. */
  async function exportSelection(): Promise<void> {
    if (!file || selectedPages.length === 0 || rangeError || exportOperationActive.current) return;
    exportOperationActive.current = true;
    setIsExporting(true);
    setError(null);
    setSavedFile(null);
    setExportProgress({ done: 0, total: selectedPages.length });
    try {
      const bytes = await readPdfBytes(file.uri);
      const output = await splitPdfPages(
        bytes,
        selectedPages,
        (done, total) => setExportProgress({ done, total }),
      );
      setSavedFile(await saveSplitBytes(output));
    } catch (reason) {
      setError(toUserMessage(reason));
    } finally {
      setIsExporting(false);
      exportOperationActive.current = false;
    }
  }

  /** Clears the current source, preview, selection, and result. */
  function reset(): void {
    setFile(null);
    setHtml(null);
    setPageCount(0);
    setSelectedPages([]);
    setRangeInput('');
    setRangeError(null);
    setRangeFeedback(null);
    setIsLoading(false);
    setThumbnailProgress({ done: 0, total: 0 });
    setPreviewing(false);
    setViewerReady(false);
    setError(null);
    setSavedFile(null);
  }

  /** Reports encrypted or damaged PDF.js failures and stops loading feedback. */
  function reportPreviewError(message: string): void {
    setError(
      /encrypt|password/i.test(message)
        ? 'This PDF is encrypted or password-protected and cannot be previewed.'
        : `Could not read this PDF. It may be damaged or unsupported. ${message}`,
    );
    setHtml(null);
    setIsLoading(false);
    setViewerReady(false);
  }

  /** Reports a single page thumbnail failure without discarding other pages. */
  function reportThumbnailError(page: number, message: string): void {
    setError(
      `Could not render page ${page}. The PDF may be damaged or unsupported. ${message}`,
    );
  }

  /** Maps file, PDF.js, and memory failures into concise user-facing text. */
  function toUserMessage(reason: unknown): string {
    if (reason instanceof PdfSplitError) return reason.message;
    const message = reason instanceof Error ? reason.message : '';
    if (/encrypt|password/i.test(message)) {
      return 'This PDF is encrypted or password-protected and cannot be split.';
    }
    if (/out of memory|allocation failed|memory/i.test(message)) {
      return 'The split exceeded available memory. Try a smaller PDF or fewer pages.';
    }
    if (message) return message;
    return 'Could not process this PDF. It may be damaged or unsupported.';
  }

  return {
    file,
    html,
    pageCount,
    selectedPages,
    rangeInput,
    rangeError,
    rangeFeedback,
    isPicking,
    isLoading,
    thumbnailProgress,
    isExporting,
    exportProgress,
    previewing,
    previewProgress,
    viewerReady,
    error,
    savedFile,
    choosePdf,
    addRange,
    togglePage,
    clearSelection,
    exportSelection,
    reset,
    reportPreviewError,
    reportThumbnailError,
    setRangeInput: updateRangeInput,
    setPageCount,
    setThumbnailProgress,
    setPreviewProgress,
    setPreviewing,
    setViewerReady,
    setLoading: setIsLoading,
    setError,
  };
}
