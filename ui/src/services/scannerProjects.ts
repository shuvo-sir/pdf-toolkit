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
    if (!projectFile.exists) continue;
    const project = parseProject(await projectFile.text());
    projects.push({
      id: project.id,
      name: project.name,
      pdfName: project.pdfName,
      modifiedMs: project.modifiedMs,
      pageCount: project.images.length,
    });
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
  return project;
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
    const response = await fetch(image.uri);
    if (!response.ok) {
      throw new Error(`Could not save the source page ${image.name}.`);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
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
  return savedProject;
}

function parseProject(serialized: string): ScannerProject {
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
    !('name' in value) ||
    typeof value.name !== 'string' ||
    !('pdfName' in value) ||
    typeof value.pdfName !== 'string' ||
    !('modifiedMs' in value) ||
    typeof value.modifiedMs !== 'number' ||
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
    'width' in value &&
    typeof value.width === 'number' &&
    'height' in value &&
    typeof value.height === 'number' &&
    'rotation' in value &&
    typeof value.rotation === 'number' &&
    'zoomScale' in value &&
    typeof value.zoomScale === 'number' &&
    'offsetX' in value &&
    typeof value.offsetX === 'number' &&
    'offsetY' in value &&
    typeof value.offsetY === 'number'
  );
}
