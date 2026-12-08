import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { deleteSavedFile, listSavedFiles } from './localFiles';
import {
  deleteScannerProject,
  listScannerProjects,
} from './scannerProjects';

const SESSION_DIRECTORY = 'scanner-session';
const PROJECTS_DIRECTORY = 'scanner-projects';
const PDF_VIEWER_CACHE_DIRECTORY = 'pdf-viewer';

/** Deletes app-generated files and saved scanner projects older than the given age. */
export async function deleteOldFiles(days: number): Promise<void> {
  if (!Number.isFinite(days) || days < 0) {
    throw new RangeError('The cleanup age must be a non-negative number of days.');
  }

  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const mergedDirectory = new Directory(Paths.document, 'merged');
  if (mergedDirectory.exists) {
    for (const entry of mergedDirectory.list()) {
      if (!(entry instanceof File)) continue;
      const modifiedMs = entry.info().modificationTime;
      if (modifiedMs !== null && modifiedMs !== undefined && modifiedMs < cutoff) {
        entry.delete();
      }
    }
  }

  const oldProjects = (await listScannerProjects()).filter(
    (project) => project.modifiedMs < cutoff,
  );
  for (const project of oldProjects) {
    await deleteScannerProject(project.id);
  }

  if (Platform.OS === 'android') {
    const oldSharedFiles = (await listSavedFiles()).filter(
      (file) => file.modifiedMs < cutoff,
    );
    for (const file of oldSharedFiles) {
      await deleteSavedFile(file.uri);
    }
  }
}

/**
 * Removes temporary scanner pages, inactive scanner projects, and stale PDF
 * viewer copies while preserving current saved projects.
 */
export async function cleanupOrphanedFiles(): Promise<void> {
  try {
    await cleanupScannerSession();
  } catch {
    // Cleanup is best effort and must never block app startup.
  }

  try {
    await cleanupInactiveProjects();
  } catch {
    // Cleanup is best effort and must never block app startup.
  }

  try {
    cleanupPdfViewerCache();
  } catch {
    // Cleanup is best effort and must never block app startup.
  }
}

async function cleanupScannerSession(): Promise<void> {
  const directory = new Directory(Paths.document, SESSION_DIRECTORY);
  if (!directory.exists) return;
  deleteDirectoryContents(directory);
}

async function cleanupInactiveProjects(): Promise<void> {
  const projects = await listScannerProjects();
  const activeIds = new Set(projects.map((project) => project.id));
  const directory = new Directory(Paths.document, PROJECTS_DIRECTORY);
  if (!directory.exists) return;

  for (const entry of directory.list()) {
    if (!(entry instanceof Directory)) continue;
    const id = entry.name;
    const projectFile = new File(entry, 'project.json');
    if (!activeIds.has(id) || !projectFile.exists) {
      entry.delete();
    }
  }
}

function cleanupPdfViewerCache(): void {
  const directory = new Directory(Paths.cache, PDF_VIEWER_CACHE_DIRECTORY);
  if (!directory.exists) return;
  deleteDirectoryContents(directory);
}

function deleteDirectoryContents(directory: Directory): void {
  for (const entry of directory.list()) {
    try {
      entry.delete();
    } catch {
      // Keep other cleanup targets independent.
    }
  }
}
