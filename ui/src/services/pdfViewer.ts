import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

const PDFJS_ASSET = require('../../assets/pdfjs/pdf.min.txt');
const PDFJS_WORKER_ASSET = require('../../assets/pdfjs/pdf.worker.min.txt');

let pdfJsSourcesPromise: Promise<{
  pdfjsSource: string;
  workerSource: string;
}> | null = null;

/** Builds an offline viewer that receives PDF data from the native app. */
export async function buildPdfViewerHtml(
  fileSize: number,
  name: string,
): Promise<string> {
  const { pdfjsSource, workerSource } = await loadPdfJsSources();
  return buildViewerHtml(fileSize, name, pdfjsSource, workerSource);
}

/**
 * Builds an offline, interactive thumbnail grid for a local PDF.
 *
 * @param bytes PDF contents to render.
 * @returns Self-contained HTML that reports page and preview progress via WebView.
 * @throws If the bundled PDF.js assets are unavailable or incompatible.
 */
export async function buildPdfThumbnailHtml(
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
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; min-height: 100%; background: #F6F8FC; color: #17233B; font-family: sans-serif; }
    body { padding: 8px; }
    #grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .thumb { min-width: 0; padding: 7px; border: 2px solid #DDE2EA; border-radius: 10px; background: white; color: #596579; }
    .thumb.selected { border-color: #2457D6; background: #E8EEFF; color: #1C3F9B; }
    .thumb.failed { border-color: #B42318; }
    .thumb canvas { display: block; width: 100%; height: auto; background: white; }
    .label { display: block; padding-top: 6px; font-size: 13px; font-weight: 700; }
    #preview { display: none; }
    .preview-page { margin: 0 0 14px; padding: 8px; background: white; box-shadow: 0 2px 8px rgba(23,35,59,.16); }
    .preview-page canvas { display: block; width: 100%; height: auto; }
    .preview-label { margin: 0 0 6px; color: #596579; font-size: 13px; }
  </style>
</head>
<body>
  <div id="grid"></div>
  <div id="preview"></div>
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

      const raw = atob('${base64Pdf}');
      const data = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) data[i] = raw.charCodeAt(i);
      const pdf = await pdfjsLib.getDocument({
        data,
        disableWorkerRendering: true,
        useWorkerFetch: false
      }).promise;
      if (pdf.numPages < 1) throw new Error('The PDF contains no pages.');

      const grid = document.getElementById('grid');
      const preview = document.getElementById('preview');
      const cards = new Map();
      const renderedPages = new Set();
      const pendingPages = [];
      const queuedPages = new Set();
      let queueRunning = false;
      let completedCount = 0;
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const card = document.createElement('button');
        card.className = 'thumb';
        card.type = 'button';
        card.dataset.page = String(pageNumber);
        card.setAttribute('aria-label', 'Select page ' + pageNumber);
        card.addEventListener('click', () => send({ type: 'toggle-page', page: pageNumber }));
        const canvas = document.createElement('canvas');
        canvas.style.aspectRatio = '0.72';
        const label = document.createElement('span');
        label.className = 'label';
        label.textContent = 'Page ' + pageNumber;
        card.append(canvas, label);
        grid.appendChild(card);
        cards.set(pageNumber, card);
      }
      window.setSelectedPages = (pages) => {
        const selected = new Set(pages);
        for (const [page, card] of cards) {
          card.classList.toggle('selected', selected.has(page));
        }
      };
      window.setPreviewMode = async (enabled, pages) => {
        grid.style.display = enabled ? 'none' : 'grid';
        preview.style.display = enabled ? 'block' : 'none';
        if (!enabled) return;

        preview.replaceChildren();
        const selected = [...new Set(pages)].sort((a, b) => a - b);
        for (let index = 0; index < selected.length; index++) {
          const pageNumber = selected[index];
          const page = await pdf.getPage(pageNumber);
          const baseViewport = page.getViewport({ scale: 1 });
          const scale = Math.min(1.6, (window.innerWidth - 32) / baseViewport.width);
          const viewport = page.getViewport({ scale });
          const section = document.createElement('section');
          section.className = 'preview-page';
          const label = document.createElement('p');
          label.className = 'preview-label';
          label.textContent = 'Page ' + pageNumber;
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          section.append(label, canvas);
          preview.appendChild(section);
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
          send({ type: 'preview-progress', done: index + 1, total: selected.length });
        }
        send({ type: 'preview-ready' });
      };
      window.renderPdfPage = async (pageNumber, format, maxImageDimension) => {
        let canvas;
        let page;
        try {
          page = await pdf.getPage(pageNumber);
          const baseViewport = page.getViewport({ scale: 1 });
          const maxDimension =
            Number.isFinite(maxImageDimension) && maxImageDimension > 0
              ? Math.min(2500, maxImageDimension)
              : 2500;
          const scale = Math.min(
            2,
            maxDimension / Math.max(baseViewport.width, baseViewport.height),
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
      const renderThumbnail = async (pageNumber) => {
        const page = await pdf.getPage(pageNumber);
        const baseViewport = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(0.35, 112 / baseViewport.width) });
        const canvas = cards.get(pageNumber).querySelector('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      };
      const processThumbnail = async (pageNumber) => {
        if (renderedPages.has(pageNumber)) return;
        renderedPages.add(pageNumber);
        try {
          await renderThumbnail(pageNumber);
        } catch (error) {
          const card = cards.get(pageNumber);
          card.classList.add('failed');
          card.querySelector('.label').textContent = 'Page ' + pageNumber + ' · preview unavailable';
          send({
            type: 'thumbnail-error',
            page: pageNumber,
            message: error && error.message ? error.message : String(error)
          });
        }
        completedCount++;
        send({ type: 'thumbnail-progress', done: completedCount, total: pdf.numPages });
      };
      const runQueue = async () => {
        if (queueRunning) return;
        queueRunning = true;
        while (pendingPages.length > 0) {
          const pageNumber = pendingPages.shift();
          queuedPages.delete(pageNumber);
          await processThumbnail(pageNumber);
        }
        queueRunning = false;
      };
      const enqueueThumbnail = (pageNumber) => {
        if (renderedPages.has(pageNumber) || queuedPages.has(pageNumber)) return;
        queuedPages.add(pageNumber);
        pendingPages.push(pageNumber);
        void runQueue();
      };

      const initialPageCount = Math.min(2, pdf.numPages);
      await processThumbnail(1);
      send({ type: 'web-ready' });
      if (initialPageCount > 1) enqueueThumbnail(2);

      if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            observer.unobserve(entry.target);
            enqueueThumbnail(Number(entry.target.dataset.page));
          }
        }, { rootMargin: '200px 0px' });
        for (let pageNumber = initialPageCount + 1; pageNumber <= pdf.numPages; pageNumber++) {
          observer.observe(cards.get(pageNumber));
        }
      } else {
        const enqueueVisibleThumbnails = () => {
          for (let pageNumber = initialPageCount + 1; pageNumber <= pdf.numPages; pageNumber++) {
            if (renderedPages.has(pageNumber) || queuedPages.has(pageNumber)) continue;
            const bounds = cards.get(pageNumber).getBoundingClientRect();
            if (bounds.top < window.innerHeight + 200 && bounds.bottom > -200) {
              enqueueThumbnail(pageNumber);
            }
          }
        };
        window.addEventListener('scroll', enqueueVisibleThumbnails);
        enqueueVisibleThumbnails();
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

/** Builds an offline PDF.js renderer that exports JPEG pages one at a time. */
export async function buildPdfCompressionHtml(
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
<head><meta charset="utf-8"></head>
<body>
<script type="module">
  const send = (message) => window.ReactNativeWebView.postMessage(JSON.stringify(message));
  let pdf;
  let nextPage = 1;
  let pendingBridgePage = 0;
  let pendingBridgeStartedAt = 0;
  window.acknowledgeCompressionBridge = (pageNumber) => {
    if (pendingBridgePage !== pageNumber) return;
    console.timeEnd('time_bridge');
    send({
      type: 'compression-timing',
      page: pageNumber,
      time_bridge: performance.now() - pendingBridgeStartedAt
    });
    pendingBridgePage = 0;
  };
  {
    ${inlineWorkerModule}
  }
  {
    ${inlinePdfjsModule}
  }
  (async () => {
    try {
      const pdfjsLib = globalThis.__pdfjsLib;
      window.Worker = undefined;
      const raw = atob('${base64Pdf}');
      const data = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) data[i] = raw.charCodeAt(i);
      pdf = await pdfjsLib.getDocument({
        data,
        disableWorkerRendering: true,
        useWorkerFetch: false
      }).promise;
      if (pdf.numPages < 1) throw new Error('The PDF contains no pages.');
      send({ type: 'renderer-ready', pages: pdf.numPages });
    } catch (error) {
      send({
        type: 'compression-error',
        page: 0,
        message: error && error.message ? error.message : String(error)
      });
    }
  })();

  const encodeCanvasAsJpegBase64 = (canvas) => new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Could not encode the rendered page.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') {
          reject(new Error('Could not read the encoded page image.'));
          return;
        }
        const separator = reader.result.indexOf(',');
        if (separator < 0) {
          reject(new Error('The encoded page image is invalid.'));
          return;
        }
        resolve(reader.result.slice(separator + 1));
      };
      reader.onerror = () => reject(reader.error || new Error('Could not read the encoded page image.'));
      reader.readAsDataURL(blob);
    }, 'image/jpeg', 0.5);
  });

  window.renderNextCompressionPage = async () => {
    if (!pdf || nextPage > pdf.numPages) return;
    const pageNumber = nextPage++;
    let page;
    let canvas;
    let base64;
    let width;
    let height;
    let renderMs;
    let encodeMs;
    let failure;
    try {
      page = await pdf.getPage(pageNumber);
      const pageViewport = page.getViewport({ scale: 1 });
      width = pageViewport.width;
      height = pageViewport.height;
      const viewport = page.getViewport({ scale: 96 / 72 });
      canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Could not create an image canvas.');
      const renderStartedAt = performance.now();
      console.time('time_render');
      try {
        await page.render({
          canvasContext: context,
          viewport,
          background: '#ffffff'
        }).promise;
      } finally {
        console.timeEnd('time_render');
        renderMs = performance.now() - renderStartedAt;
      }
      const encodeStartedAt = performance.now();
      console.time('time_encode');
      try {
        base64 = await encodeCanvasAsJpegBase64(canvas);
      } finally {
        console.timeEnd('time_encode');
        encodeMs = performance.now() - encodeStartedAt;
      }
    } catch (error) {
      failure = error && error.message ? error.message : String(error);
    } finally {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      if (page) {
        page.cleanup();
        page = null;
      }
    }

    if (failure) {
      send({ type: 'compression-error', page: pageNumber, message: failure });
      return;
    }
    console.time('time_bridge');
    pendingBridgePage = pageNumber;
    pendingBridgeStartedAt = performance.now();
    send({
      type: 'compression-page',
      page: pageNumber,
      total: pdf.numPages,
      width,
      height,
      time_render: renderMs,
      time_encode: encodeMs,
      base64
    });
  };
  window.startCompression = () => window.renderNextCompressionPage();
</script>
</body>
</html>`;
}

/** Loads bundled PDF.js and worker sources from local app assets. */
async function loadPdfJsSources(): Promise<{
  pdfjsSource: string;
  workerSource: string;
}> {
  if (!pdfJsSourcesPromise) {
    pdfJsSourcesPromise = (async () => {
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
      return { pdfjsSource, workerSource };
    })();
  }

  try {
    return await pdfJsSourcesPromise;
  } catch (error) {
    pdfJsSourcesPromise = null;
    throw error;
  }
}

/** Serializes the bundled modules and Base64 data receiver into a self-contained viewer. */
function buildViewerHtml(
  fileSize: number,
  name: string,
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
    #page-name { position: fixed; top: 12px; left: 50%; z-index: 10; max-width: calc(100% - 48px); overflow: hidden; transform: translateX(-50%); padding: 8px 12px; border-radius: 8px; background: rgba(23,35,59,.78); color: white; font: 700 15px sans-serif; text-overflow: ellipsis; white-space: nowrap; pointer-events: none; }
  </style>
</head>
<body>
  <div id="page-name"></div>
  <div id="root"></div>
  <script type="module">
    const send = (message) => window.ReactNativeWebView.postMessage(JSON.stringify(message));
    const pageName = document.getElementById('page-name');
    pageName.textContent = ${JSON.stringify(name).replace(/</g, '\\u003c')};
    document.addEventListener('click', () => {
      pageName.hidden = !pageName.hidden;
    });

    try {
      {
        ${inlineWorkerModule}
      }
      {
        ${inlinePdfjsModule}
      }
      const pdfjsLib = globalThis.__pdfjsLib;
      window.Worker = undefined;

      const pdfData = new Uint8Array(${fileSize});
      let receivedBytes = 0;
      let pdfLoading = false;
      const loadPdf = async (data) => {
        try {
      const pdf = await pdfjsLib.getDocument({
        data,
        disableWorkerRendering: true,
        useWorkerFetch: false
      }).promise;
      if (pdf.numPages === 0) throw new Error('The PDF contains no pages.');
      const root = document.getElementById('root');
      const renderScale = Math.min(window.devicePixelRatio || 1.5, 1.5);
      const firstPage = await pdf.getPage(1);
      const firstViewport = firstPage.getViewport({ scale: 1 });
      const pageSlots = [];
      if (pdf.numPages === 1) {
        root.style.minHeight = 'calc(100vh - 16px)';
        root.style.display = 'flex';
        root.style.alignItems = 'center';
        root.style.justifyContent = 'center';
      }

      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const container = document.createElement('div');
        container.style.width = '100%';
        container.style.aspectRatio = firstViewport.width + ' / ' + firstViewport.height;
        container.style.margin = '8px auto';
        container.style.background = 'white';
        container.style.boxShadow = '0 2px 8px rgba(0,0,0,.4)';
        container.dataset.pageNumber = String(pageNumber);
        root.appendChild(container);
        pageSlots.push({
          pageNumber,
          container,
          visible: false,
          rendering: false,
          rendered: false,
          failed: false,
        });
      }

      const renderPage = async (slot, pageOverride) => {
        const page = pageOverride || await pdf.getPage(slot.pageNumber);
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(
          renderScale,
          Math.sqrt(2000000 / (baseViewport.width * baseViewport.height))
        );
        const viewport = page.getViewport({ scale });
        slot.container.style.aspectRatio = viewport.width + ' / ' + viewport.height;
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.margin = '0';
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Could not create a page canvas.');
        try {
          await page.render({ canvasContext: context, viewport }).promise;
          slot.container.replaceChildren(canvas);
          slot.rendered = true;
        } finally {
          page.cleanup();
          if (!slot.rendered) {
            canvas.width = 0;
            canvas.height = 0;
          }
        }
      }

      await renderPage(pageSlots[0], firstPage);
      send({ type: 'ready', pages: pdf.numPages });

      let renderQueue = Promise.resolve();
      const discardRenderedPage = (slot) => {
        const canvas = slot.container.querySelector('canvas');
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
          slot.container.replaceChildren();
        }
        slot.rendered = false;
      };
      const schedulePage = (slot) => {
        if (slot.rendered || slot.rendering || slot.failed) return;
        slot.rendering = true;
        renderQueue = renderQueue.then(async () => {
          try {
            await renderPage(slot);
            if (!slot.visible) discardRenderedPage(slot);
          } catch (error) {
            slot.failed = true;
            slot.container.textContent = 'Could not render page ' + slot.pageNumber;
          } finally {
            slot.rendering = false;
          }
        });
      };

      if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver((entries) => {
          for (const entry of entries) {
            const pageNumber = Number(entry.target.dataset.pageNumber);
            const slot = pageSlots[pageNumber - 1];
            if (!slot) continue;
            slot.visible = entry.isIntersecting;
            if (slot.visible) {
              schedulePage(slot);
            } else if (slot.rendered) {
              discardRenderedPage(slot);
            }
          }
        }, { rootMargin: '700px 0px' });

        for (const slot of pageSlots.slice(1)) observer.observe(slot.container);
      } else {
        const renderVisiblePages = () => {
          for (const slot of pageSlots.slice(1)) {
            const bounds = slot.container.getBoundingClientRect();
            slot.visible =
              bounds.top < window.innerHeight + 700 && bounds.bottom > -700;
            if (slot.visible) {
              schedulePage(slot);
            } else if (slot.rendered) {
              discardRenderedPage(slot);
            }
          }
        };
        window.addEventListener('scroll', renderVisiblePages, { passive: true });
        window.addEventListener('resize', renderVisiblePages);
        renderVisiblePages();
      }
        } catch (error) {
          send({
            type: 'error',
            message: error && error.message ? error.message : String(error)
          });
        }
      };

      window.providePdfDataChunk = (begin, base64) => {
        try {
          if (!Number.isSafeInteger(begin) || begin !== receivedBytes) {
            throw new Error('The PDF data transfer was out of order.');
          }
          const raw = atob(base64);
          if (begin + raw.length > pdfData.length) {
            throw new Error('The PDF data transfer exceeded the file size.');
          }
          for (let index = 0; index < raw.length; index++) {
            pdfData[begin + index] = raw.charCodeAt(index);
          }
          receivedBytes += raw.length;
          if (receivedBytes === pdfData.length && !pdfLoading) {
            pdfLoading = true;
            void loadPdf(pdfData);
          }
        } catch (error) {
          send({
            type: 'error',
            message: error && error.message ? error.message : String(error)
          });
        }
      };

      send({ type: 'request-pdf-data' });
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
