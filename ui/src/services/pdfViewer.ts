import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { bytesToBase64 } from './binaryEncoding';

const PDFJS_ASSET = require('../../assets/pdfjs/pdf.min.txt');
const PDFJS_WORKER_ASSET = require('../../assets/pdfjs/pdf.worker.min.txt');

/** Builds an offline HTML viewer from a PDF and the bundled PDF.js sources. */
export async function buildPdfViewerHtml(bytes: Uint8Array): Promise<string> {
  const [pdfjsAsset, workerAsset] = await Asset.loadAsync([
    PDFJS_ASSET,
    PDFJS_WORKER_ASSET,
  ]);
  if (!pdfjsAsset.localUri || !workerAsset.localUri) {
    throw new Error('PDF.js assets are unavailable.');
  }
  const [pdfjsSource, workerSource] = await Promise.all([
    new File(pdfjsAsset.localUri).text(),
    new File(workerAsset.localUri).text(),
  ]);
  return buildViewerHtml(bytesToBase64(bytes), pdfjsSource, workerSource);
}

/** Serializes the bundled modules and PDF bytes into a self-contained viewer. */
function buildViewerHtml(
  base64Pdf: string,
  pdfjsSource: string,
  workerSource: string,
): string {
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
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5, user-scalable=yes">
  <style>
    html, body { margin: 0; min-height: 100%; background: #525659; }
    body { padding: 8px; overflow-x: hidden; }
    canvas { display: block; height: auto; max-width: 100%; margin: 8px auto; background: white; box-shadow: 0 2px 8px rgba(0,0,0,.4); }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="module">
    const send = (message) => window.ReactNativeWebView.postMessage(JSON.stringify(message));

    try {
      {
        ${inlineWorkerModule}
      }
      {
        ${inlinePdfjsModule}
      }
      const pdfjsLib = globalThis.__pdfjsLib;
      window.Worker = undefined;

      const base64 = '${base64Pdf}';
      const raw = atob(base64);
      const pdfBytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) pdfBytes[i] = raw.charCodeAt(i);

      const pdf = await pdfjsLib.getDocument({
        data: pdfBytes,
        disableWorkerRendering: true,
        useWorkerFetch: false
      }).promise;
      if (pdf.numPages === 0) throw new Error('The PDF contains no pages.');
      const root = document.getElementById('root');
      const renderScale = Math.min(window.devicePixelRatio || 1.5, 1.5);
      const firstPage = await pdf.getPage(1);
      const firstViewport = firstPage.getViewport({ scale: 1 });
      const pageSlots = [];

      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const container = document.createElement('div');
        container.style.width = '100%';
        container.style.aspectRatio = firstViewport.width + ' / ' + firstViewport.height;
        container.style.margin = '8px auto';
        container.style.background = 'white';
        container.style.boxShadow = '0 2px 8px rgba(0,0,0,.4)';
        container.dataset.pageNumber = String(pageNumber);
        root.appendChild(container);
        pageSlots.push({ pageNumber, container, started: false });
      }

      const renderPage = async (slot, pageOverride) => {
        const page = pageOverride || await pdf.getPage(slot.pageNumber);
        const viewport = page.getViewport({ scale: renderScale });
        slot.container.style.aspectRatio = viewport.width + ' / ' + viewport.height;
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.margin = '0';
        await page.render({
          canvasContext: canvas.getContext('2d'),
          viewport
        }).promise;
        slot.container.replaceChildren(canvas);
      }

      await renderPage(pageSlots[0], firstPage);
      send({ type: 'ready', pages: pdf.numPages });

      let renderQueue = Promise.resolve();
      const schedulePage = (slot) => {
        if (slot.started) return;
        slot.started = true;
        renderQueue = renderQueue.then(async () => {
          try {
            await renderPage(slot);
          } catch (error) {
            slot.container.textContent = 'Could not render page ' + slot.pageNumber;
          }
        });
      };

      if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            observer.unobserve(entry.target);
            const pageNumber = Number(entry.target.dataset.pageNumber);
            const slot = pageSlots[pageNumber - 1];
            if (slot) schedulePage(slot);
          }
        }, { rootMargin: '700px 0px' });

        for (const slot of pageSlots.slice(1)) observer.observe(slot.container);
      } else {
        for (const slot of pageSlots.slice(1)) schedulePage(slot);
      }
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

/** Exposes selected module exports while keeping each bundle's variables isolated. */
function exposeModuleExports(
  source: string,
  globalName: string,
  requestedExports: string[],
): string {
  const match = /export\s*\{([^}]*)\}\s*;?\s*$/.exec(source);
  if (!match || match.index === undefined) {
    throw new Error('The bundled PDF.js module has an unsupported format.');
  }

  const exportsByName = new Map<string, string>();
  for (const specifier of match[1].split(',')) {
    const [localName, exportedName] = specifier
      .trim()
      .split(/\s+as\s+/);
    exportsByName.set(exportedName ?? localName, localName);
  }

  const assignments = requestedExports.map((exportName) => {
    const localName = exportsByName.get(exportName);
    if (!localName) {
      throw new Error(`PDF.js export "${exportName}" was not found.`);
    }
    return `${JSON.stringify(exportName)}: ${localName}`;
  });
  const moduleBody = source.slice(0, match.index);
  return `(function () {
${moduleBody}
globalThis[${JSON.stringify(globalName)}] = { ${assignments.join(', ')} };
})();`;
}
