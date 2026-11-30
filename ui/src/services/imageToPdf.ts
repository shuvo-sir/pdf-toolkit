import { degrees, PDFDocument, rgb } from 'pdf-lib';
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
    try {
      const response = await fetch(imageInput.uri);
      if (!response.ok) {
        throw new Error(`Could not read ${imageInput.name}.`);
      }
      const imageBytes = new Uint8Array(await response.arrayBuffer());
      if (imageBytes.length === 0) {
        throw new Error(`Could not read ${imageInput.name}.`);
      }

      const embedded =
        imageInput.mimeType === 'image/png'
          ? await output.embedPng(imageBytes)
          : await output.embedJpg(imageBytes);
      const clockwiseRotation =
        ((imageInput.rotation % 360) + 360) % 360;
      const pdfRotation = (360 - clockwiseRotation) % 360;
      const isSideways =
        clockwiseRotation === 90 || clockwiseRotation === 270;
      const naturalSize = embedded.size();
      const visibleWidth = isSideways ? naturalSize.height : naturalSize.width;
      const visibleHeight = isSideways ? naturalSize.width : naturalSize.height;
      const pageWidth = pageSize === 'a4' ? A4_WIDTH : visibleWidth;
      const pageHeight = pageSize === 'a4' ? A4_HEIGHT : visibleHeight;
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
        (pageWidth - margin * 2) / visibleWidth,
        (pageHeight - margin * 2) / visibleHeight,
      );
      const zoomedScale = scale * imageInput.zoomScale;
      const fittedWidth = visibleWidth * zoomedScale;
      const fittedHeight = visibleHeight * zoomedScale;
      const centerX = pageWidth * (0.5 + imageInput.offsetX);
      const centerY = pageHeight * (0.5 - imageInput.offsetY);

      let x = centerX - fittedWidth / 2;
      let y = centerY - fittedHeight / 2;
      let drawWidth = fittedWidth;
      let drawHeight = fittedHeight;
      if (pdfRotation === 90) {
        x = centerX + fittedWidth / 2;
        y = centerY - fittedHeight / 2;
        drawWidth = fittedHeight;
        drawHeight = fittedWidth;
      } else if (pdfRotation === 180) {
        x = centerX + fittedWidth / 2;
        y = centerY + fittedHeight / 2;
      } else if (pdfRotation === 270) {
        x = centerX - fittedWidth / 2;
        y = centerY + fittedHeight / 2;
        drawWidth = fittedHeight;
        drawHeight = fittedWidth;
      }

      page.drawImage(embedded, {
        x,
        y,
        width: drawWidth,
        height: drawHeight,
        rotate: degrees(pdfRotation),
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
