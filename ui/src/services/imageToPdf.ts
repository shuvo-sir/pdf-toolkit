import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { PDFDocument, rgb } from 'pdf-lib';
import type { ImageInput } from './imagePicker';
import type { ScannerPageSize } from './scannerProjects';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const PAGE_MARGIN = 28;

/**
 * Creates one page per image in the supplied review order and selected size.
 *
 * @param images Ordered images with their requested rotations, zoom, and position.
 * @param onProgress Called after each image is embedded.
 * @returns The generated PDF bytes.
 * @throws If an image cannot be read or the document cannot be created.
 */
export async function createImagePdf(
  images: ImageInput[],
  onProgress?: (done: number, total: number) => void,
  pageSize: ScannerPageSize = 'a4',
): Promise<Uint8Array> {
  if (images.length === 0) throw new Error('Choose at least one image.');

  const output = await PDFDocument.create();
  for (let index = 0; index < images.length; index += 1) {
    const imageInput = images[index];
    let normalizedFile: File | null = null;
    let rotatedFile: File | null = null;
    try {
      const format =
        imageInput.mimeType === 'image/png'
          ? SaveFormat.PNG
          : SaveFormat.JPEG;

      // Re-saving the source applies platform EXIF/orientation decoding before
      // the user-selected clockwise rotation is applied.
      const normalized = await manipulateAsync(imageInput.uri, [], {
        compress: 1,
        format,
      });
      normalizedFile = new File(normalized.uri);

      const clockwiseRotation =
        ((imageInput.rotation % 360) + 360) % 360;
      let finalImage = normalized;
      if (clockwiseRotation !== 0) {
        const rotated = await manipulateAsync(normalized.uri, [
          { rotate: clockwiseRotation },
        ], {
          compress: 1,
          format,
        });
        rotatedFile = new File(rotated.uri);
        finalImage = rotated;
      }

      if (!normalizedFile.exists) {
        throw new Error(`Could not read ${imageInput.name}.`);
      }
      const finalFile = rotatedFile ?? normalizedFile;
      if (!finalFile.exists) {
        throw new Error(`Could not read ${imageInput.name}.`);
      }
      const imageBytes = await finalFile.bytes();
      if (imageBytes.length === 0) {
        throw new Error(`Could not read ${imageInput.name}.`);
      }

      const embedded =
        imageInput.mimeType === 'image/png'
          ? await output.embedPng(imageBytes)
          : await output.embedJpg(imageBytes);
      const naturalSize = embedded.size();
      const pageWidth =
        pageSize === 'a4' ? A4_WIDTH : naturalSize.width;
      const pageHeight =
        pageSize === 'a4' ? A4_HEIGHT : naturalSize.height;
      const page = output.addPage([pageWidth, pageHeight]);
      if (pageSize === 'a4') {
        page.drawRectangle({
          x: 0,
          y: 0,
          width: pageWidth,
          height: pageHeight,
          color: rgb(1, 1, 1),
        });
      }

      const margin = pageSize === 'a4' ? PAGE_MARGIN : 0;
      const scale = Math.min(
        (pageWidth - margin * 2) / naturalSize.width,
        (pageHeight - margin * 2) / naturalSize.height,
      );
      const zoomedScale = scale * imageInput.zoomScale;
      const fittedWidth = naturalSize.width * zoomedScale;
      const fittedHeight = naturalSize.height * zoomedScale;

      // offsetY is stored in React Native's top-left coordinate system:
      // positive offsets move the image down. PDF-lib uses bottom-left
      // coordinates, so positive UI Y is translated to negative PDF Y.
      const centerX = pageWidth * (0.5 + imageInput.offsetX);
      const centerY = pageHeight * (0.5 - imageInput.offsetY);
      const x = centerX - fittedWidth / 2;
      const y = centerY - fittedHeight / 2;

      page.drawImage(embedded, {
        x,
        y,
        width: fittedWidth,
        height: fittedHeight,
      });
      onProgress?.(index + 1, images.length);
    } catch (reason) {
      if (reason instanceof Error && reason.message.includes(imageInput.name)) {
        throw reason;
      }
      const message = reason instanceof Error ? reason.message : '';
      if (/out of memory|allocation failed|memory/i.test(message)) {
        throw new Error(
          'The images exceeded available memory. Try fewer or smaller images.',
        );
      }
      throw new Error(
        `Could not read ${imageInput.name}. It may be damaged or unsupported.`,
      );
    } finally {
      if (normalizedFile?.exists) {
        try {
          normalizedFile.delete();
        } catch {
          // Temporary image cleanup is best effort.
        }
      }
      if (rotatedFile?.exists) {
        try {
          rotatedFile.delete();
        } catch {
          // Temporary rotated image cleanup is best effort.
        }
      }
    }
  }

  try {
    return await output.save();
  } catch (reason) {
    const message = reason instanceof Error ? reason.message : '';
    if (/out of memory|allocation failed|memory/i.test(message)) {
      throw new Error(
        'The images exceeded available memory. Try fewer or smaller images.',
      );
    }
    throw new Error('Could not create the PDF. Please try fewer images.');
  }
}
