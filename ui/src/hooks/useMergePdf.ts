import { useRef, useState } from 'react';
import type { PdfInput } from '@pdf-toolkit/shared';
import { pickPdfFiles } from '../services/documentPicker';
import { PdfMergeError, mergePdfFiles } from '../services/pdfMerge';
import { saveMergedBytes, type SavedFile } from '../services/localFiles';

/** Owns selection, ordering, merge progress, and private-save feedback. */
export function useMergePdf() {
  const mergeOperationActive = useRef(false);
  const [files, setFiles] = useState<PdfInput[]>([]);
  const [isPicking, setIsPicking] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFile, setSavedFile] = useState<SavedFile | null>(null);

  /** Picks PDFs and retains the current list if the system picker is cancelled. */
  async function addFiles(): Promise<void> {
    setIsPicking(true);
    setError(null);
    setSavedFile(null);
    try {
      const updatedFiles = await pickPdfFiles(files);
      if (updatedFiles) setFiles(updatedFiles);
    } catch (reason) {
      setError(toUserMessage(reason));
    } finally {
      setIsPicking(false);
    }
  }

  /** Reorders a selected file by one position, ignoring out-of-range moves. */
  function moveFile(fileId: string, direction: -1 | 1): void {
    setFiles((currentFiles) => {
      const currentIndex = currentFiles.findIndex((file) => file.id === fileId);
      const nextIndex = currentIndex + direction;
      if (
        currentIndex < 0 ||
        nextIndex < 0 ||
        nextIndex >= currentFiles.length
      ) {
        return currentFiles;
      }
      const reordered = [...currentFiles];
      [reordered[currentIndex], reordered[nextIndex]] = [
        reordered[nextIndex],
        reordered[currentIndex],
      ];
      return reordered;
    });
  }

  /** Removes one PDF from the ordered merge selection. */
  function removeFile(fileId: string): void {
    setFiles((currentFiles) => currentFiles.filter((file) => file.id !== fileId));
    setError(null);
    setSavedFile(null);
  }

  /** Merges the current order and saves the result to the platform's output folder. */
  async function mergeAndSave(): Promise<void> {
    if (mergeOperationActive.current) return;
    mergeOperationActive.current = true;
    setIsMerging(true);
    setError(null);
    setSavedFile(null);
    try {
      const mergedBytes = await mergePdfFiles(files);
      setSavedFile(await saveMergedBytes(mergedBytes));
    } catch (reason) {
      setError(toUserMessage(reason));
    } finally {
      setIsMerging(false);
      mergeOperationActive.current = false;
    }
  }

  /** Clears the selection and save confirmation so another merge can start. */
  function resetMerge(): void {
    setFiles([]);
    setError(null);
    setSavedFile(null);
  }

  return {
    files,
    isBusy: isPicking || isMerging,
    isPicking,
    isMerging,
    error,
    savedFile,
    addFiles,
    moveFile,
    removeFile,
    mergeAndSave,
    resetMerge,
  };
}

/** Converts known service errors and runtime failures to short UI messages. */
function toUserMessage(reason: unknown): string {
  if (reason instanceof PdfMergeError) return reason.message;
  const message = reason instanceof Error ? reason.message : '';
  if (/out of memory|allocation failed/i.test(message)) {
    return 'The merge exceeded available memory. Try smaller PDFs or fewer pages.';
  }
  if (/space|storage|quota/i.test(message)) {
    return 'Not enough storage to complete this operation.';
  }
  if (message) return message;
  return 'Something went wrong. Please try again with a different PDF.';
}
