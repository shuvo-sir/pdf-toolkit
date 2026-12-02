import { Directory, File, Paths } from 'expo-file-system';
import { listScannerProjects } from './scannerProjects';

const SESSION_DIRECTORY = 'scanner-session';
const PROJECTS_DIRECTORY = 'scanner-projects';
const PDF_VIEWER_CACHE_DIRECTORY = 'pdf-viewer';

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
