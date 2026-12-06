import { Directory, File, Paths } from 'expo-file-system';
import type { ImageInput } from './imagePicker';

export type ScannerPageSize = 'a4' | 'original';

export interface ScannerProject {
  id: string;
  name: string;
  pdfName: string;
  modifiedMs: number;
  pageSize: ScannerPageSize;
  images: ImageInput[];
}

export interface ScannerProjectSummary {
  id: string;
  name: string;
  pdfName: string;
  modifiedMs: number;
  pageCount: number;
}

const PROJECTS_DIRECTORY = 'scanner-projects';
const PROJECT_FILE = 'project.json';

/** Lists saved editable scanner projects, newest first. */
export async function listScannerProjects(): Promise<ScannerProjectSummary[]> {
  const directory = new Directory(Paths.document, PROJECTS_DIRECTORY);
  if (!directory.exists) return [];

  const projects: ScannerProjectSummary[] = [];
  for (const entry of directory.list()) {
    if (!(entry instanceof Directory)) continue;
    const projectFile = new File(entry, PROJECT_FILE);
    if (!projectFile.exists) {
      try {
        entry.delete();
      } catch {
        // An invalid project directory can be cleaned on a later attempt.
      }
      continue;
    }
    try {
      const project = parseProject(await projectFile.text());
      const availableImages = project.images.filter(
        (image) => new File(image.uri).exists,
      );
      if (availableImages.length === 0 && project.images.length > 0) continue;
      projects.push({
        id: project.id,
        name: project.name,
        pdfName: project.pdfName,
        modifiedMs: project.modifiedMs,
        pageCount: availableImages.length,
      });
    } catch {
      // Keep one invalid project from hiding all valid recent documents.
      try {
        entry.delete();
      } catch {
        // Best-effort cleanup; the entry will remain safely inaccessible.
      }
    }
  }
  return projects.sort((left, right) => right.modifiedMs - left.modifiedMs);
}

/** Loads one editable project and its persistent source pages. */
export async function loadScannerProject(id: string): Promise<ScannerProject> {
  const file = new File(
    new Directory(Paths.document, PROJECTS_DIRECTORY, id),
    PROJECT_FILE,
  );
  if (!file.exists) throw new Error('Recent document not found.');
  const project = parseProject(await file.text());
  if (project.id !== id) throw new Error('Recent document data is invalid.');
  const images = project.images.filter((image) => new File(image.uri).exists);
  if (images.length === 0 && project.images.length > 0) {
    throw new Error('The source pages for this recent document are missing.');
  }
  return { ...project, images };
}

/** Deletes a scanner project and all of its private source pages. */
export async function deleteScannerProject(id: string): Promise<void> {
  const directory = new Directory(
    Paths.document,
    PROJECTS_DIRECTORY,
    id,
  );
  if (!directory.exists) return;
  try {
    directory.delete();
  } catch (error) {
    if (directory.exists) throw error;
  }
}

/** Saves the current pages and their editing settings for later reopening. */
export async function saveScannerProject(
  project: ScannerProject,
): Promise<ScannerProject> {
  const directory = new Directory(
    Paths.document,
    PROJECTS_DIRECTORY,
    project.id,
  );
  directory.create({ intermediates: true, idempotent: true });
  const projectPrefix = directory.uri.endsWith('/')
    ? directory.uri
    : `${directory.uri}/`;

  const images: ImageInput[] = [];
  for (const [index, image] of project.images.entries()) {
    if (image.uri.startsWith(projectPrefix) && new File(image.uri).exists) {
      images.push(image);
      continue;
    }

    const extension = image.mimeType === 'image/png' ? 'png' : 'jpg';
    const pageFile = new File(
      directory,
      `page-${index + 1}-${Math.random().toString(36).slice(2, 8)}.${extension}`,
    );
    const sourceFile = new File(image.uri);
    if (!sourceFile.exists) {
      throw new Error(`Could not save the source page ${image.name}.`);
    }
    const bytes = await sourceFile.bytes();
    if (bytes.length === 0) {
      throw new Error(`Could not save the source page ${image.name}.`);
    }
    pageFile.create();
    await pageFile.write(bytes);
    images.push({ ...image, uri: pageFile.uri, id: pageFile.uri });
  }

  const savedProject = { ...project, images, modifiedMs: Date.now() };
  const projectFile = new File(directory, PROJECT_FILE);
  if (!projectFile.exists) projectFile.create();
  await projectFile.write(JSON.stringify(savedProject));

  const referencedUris = new Set(savedProject.images.map((image) => image.uri));
  for (const entry of directory.list()) {
    if (!(entry instanceof File)) continue;
    if (entry.name === PROJECT_FILE || referencedUris.has(entry.uri)) continue;
    if (/^page-\d+-.+\.(?:png|jpe?g)$/i.test(entry.name)) {
      try {
        entry.delete();
      } catch {
        // Removing stale source pages is best-effort.
      }
    }
  }
  return savedProject;
}

export function parseProject(serialized: string): ScannerProject {
  let value: unknown;
  try {
    value = JSON.parse(serialized);
  } catch {
    throw new Error('Recent document data is invalid.');
  }

  if (
    typeof value !== 'object' ||
    value === null ||
    !('id' in value) ||
    typeof value.id !== 'string' ||
    !value.id.trim() ||
    !('name' in value) ||
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    !('pdfName' in value) ||
    typeof value.pdfName !== 'string' ||
    !('modifiedMs' in value) ||
    typeof value.modifiedMs !== 'number' ||
    !Number.isFinite(value.modifiedMs) ||
    !('pageSize' in value) ||
    (value.pageSize !== 'a4' && value.pageSize !== 'original') ||
    !('images' in value) ||
    !Array.isArray(value.images) ||
    !value.images.every(isImageInput)
  ) {
    throw new Error('Recent document data is invalid.');
  }
  return {
    id: value.id,
    name: value.name,
    pdfName: value.pdfName,
    modifiedMs: value.modifiedMs,
    pageSize: value.pageSize,
    images: value.images,
  };
}

function isImageInput(value: unknown): value is ImageInput {
  if (typeof value !== 'object' || value === null) return false;
  return (
    'id' in value &&
    typeof value.id === 'string' &&
    'name' in value &&
    typeof value.name === 'string' &&
    'uri' in value &&
    typeof value.uri === 'string' &&
    'mimeType' in value &&
    (value.mimeType === 'image/jpeg' || value.mimeType === 'image/png') &&
    'sizeBytes' in value &&
    typeof value.sizeBytes === 'number' &&
    Number.isFinite(value.sizeBytes) &&
    value.sizeBytes > 0 &&
    'width' in value &&
    typeof value.width === 'number' &&
    Number.isFinite(value.width) &&
    value.width > 0 &&
    'height' in value &&
    typeof value.height === 'number' &&
    Number.isFinite(value.height) &&
    value.height > 0 &&
    'rotation' in value &&
    typeof value.rotation === 'number' &&
    Number.isFinite(value.rotation) &&
    'zoomScale' in value &&
    typeof value.zoomScale === 'number' &&
    Number.isFinite(value.zoomScale) &&
    value.zoomScale > 0 &&
    'offsetX' in value &&
    typeof value.offsetX === 'number' &&
    Number.isFinite(value.offsetX) &&
    'offsetY' in value &&
    typeof value.offsetY === 'number' &&
    Number.isFinite(value.offsetY)
  );
}
