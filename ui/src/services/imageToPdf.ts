import { degrees, PDFDocument, rgb } from 'pdf-lib';
import type { ImageInput } from './imagePicker';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const PAGE_MARGIN = 28;

/**
 * Creates one white A4 page per image in the supplied review order.
 *
 * @param images Ordered images with their requested rotations, zoom, and position.
 * @param onProgress Called after each image is embedded.
 * @returns The generated PDF bytes.
 * @throws If an image cannot be read or the document cannot be created.
 */
export async function createImagePdf(
  images: ImageInput[],
  onProgress?: (done: number, total: number) => void,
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
      const page = output.addPage([A4_WIDTH, A4_HEIGHT]);
      page.drawRectangle({
        x: 0,
        y: 0,
        width: A4_WIDTH,
        height: A4_HEIGHT,
        color: rgb(1, 1, 1),
      });

      const clockwiseRotation =
        ((imageInput.rotation % 360) + 360) % 360;
      const pdfRotation = (360 - clockwiseRotation) % 360;
      const isSideways =
        clockwiseRotation === 90 || clockwiseRotation === 270;
      const naturalSize = embedded.size();
      const visibleWidth = isSideways ? naturalSize.height : naturalSize.width;
      const visibleHeight = isSideways ? naturalSize.width : naturalSize.height;
      const scale = Math.min(
        (A4_WIDTH - PAGE_MARGIN * 2) / visibleWidth,
        (A4_HEIGHT - PAGE_MARGIN * 2) / visibleHeight,
      );
      const zoomedScale = scale * imageInput.zoomScale;
      const fittedWidth = visibleWidth * zoomedScale;
      const fittedHeight = visibleHeight * zoomedScale;
      const centerX = A4_WIDTH * (0.5 + imageInput.offsetX);
      const centerY = A4_HEIGHT * (0.5 - imageInput.offsetY);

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
