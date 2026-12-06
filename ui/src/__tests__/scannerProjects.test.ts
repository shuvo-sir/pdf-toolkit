import { describe, expect, it, jest } from '@jest/globals';
import { parseProject } from '../services/scannerProjects';

jest.mock('expo-file-system', () => ({
  Directory: jest.fn(),
  File: jest.fn(),
  Paths: { document: 'document:' },
}));

function validProject() {
  return {
    id: 'scanner-test',
    name: 'Test document',
    pdfName: 'Test document.pdf',
    modifiedMs: 1700000000000,
    pageSize: 'a4',
    images: [
      {
        id: 'page-1',
        name: 'page-1.jpg',
        uri: 'file:///page-1.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 100,
        width: 600,
        height: 800,
        rotation: 0,
        zoomScale: 1,
        offsetX: 0,
        offsetY: 0,
      },
    ],
  };
}

describe('scannerProjects', () => {
  it('parses a valid project', () => {
    expect(parseProject(JSON.stringify(validProject()))).toEqual(validProject());
  });

  it('rejects malformed JSON', () => {
    expect(() => parseProject('{bad json')).toThrow(
      'Recent document data is invalid.',
    );
  });

  it('rejects invalid image dimensions and transforms', () => {
    const invalid = validProject();
    invalid.images[0].width = 0;
    invalid.images[0].zoomScale = Number.NaN;

    expect(() => parseProject(JSON.stringify(invalid))).toThrow(
      'Recent document data is invalid.',
    );
  });

  it('rejects missing project identifiers', () => {
    const invalid = { ...validProject(), id: '  ' };

    expect(() => parseProject(JSON.stringify(invalid))).toThrow(
      'Recent document data is invalid.',
    );
  });
});
