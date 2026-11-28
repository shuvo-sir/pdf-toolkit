import { exposeModuleExports, loadPdfJsSources } from './pdfViewer';

/**
 * Builds an offline PDF.js renderer that exports one requested page at a time.
 *
 * @param base64Pdf PDF bytes encoded by the local file system.
 * @returns Self-contained HTML for the image-rendering WebView.
 * @throws If bundled PDF.js assets are unavailable or incompatible.
 */
export async function buildPdfImageExportHtml(
  base64Pdf: string,
): Promise<string> {
  const { pdfjsSource, workerSource } = await loadPdfJsSources();
  const inlineWorkerModule = exposeModuleExports(
    workerSource,
    'pdfjsWorker',
    ['WorkerMessageHandler'],
  );
  const inlinePdfjsModule = exposeModuleExports(
    pdfjsSource,
    '__pdfjsLib',
    ['GlobalWorkerOptions', 'getDocument'],
  );

  return `<!doctype html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body>
  <script type="module">
    const send = (message) => window.ReactNativeWebView.postMessage(JSON.stringify(message));

    try {
      {
        ${inlineWorkerModule}
      }
      {
        ${inlinePdfjsModule}
      }
      window.Worker = undefined;

      const raw = atob('${base64Pdf}');
      const data = new Uint8Array(raw.length);
      for (let index = 0; index < raw.length; index++) data[index] = raw.charCodeAt(index);
      const pdf = await globalThis.__pdfjsLib.getDocument({
        data,
        disableWorkerRendering: true,
        useWorkerFetch: false
      }).promise;
      if (pdf.numPages < 1) throw new Error('The PDF contains no pages.');

      window.renderPdfPage = async (pageNumber, format) => {
        let canvas;
        let page;
        try {
          page = await pdf.getPage(pageNumber);
          const baseViewport = page.getViewport({ scale: 1 });
          const scale = Math.min(
            2,
            2500 / Math.max(baseViewport.width, baseViewport.height),
            Math.sqrt(5000000 / (baseViewport.width * baseViewport.height))
          );
          const viewport = page.getViewport({ scale });
          canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const canvasContext = canvas.getContext('2d');
          if (!canvasContext) throw new Error('Could not create an image canvas.');
          await page.render({
            canvasContext,
            viewport,
            background: '#ffffff'
          }).promise;
          const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
          const dataUrl = canvas.toDataURL(mimeType, 0.9);
          send({
            type: 'image',
            page: pageNumber,
            format,
            base64: dataUrl.slice(dataUrl.indexOf(',') + 1)
          });
        } catch (error) {
          send({
            type: 'render-error',
            page: pageNumber,
            message: error && error.message ? error.message : String(error)
          });
        } finally {
          if (canvas) {
            canvas.width = 0;
            canvas.height = 0;
          }
          if (page) page.cleanup();
        }
      };
      send({ type: 'document-loaded', pages: pdf.numPages });
    } catch (error) {
      send({
        type: 'error',
        message: error && error.message ? error.message : String(error)
      });
    }
  </script>
</body>
</html>`;
}
