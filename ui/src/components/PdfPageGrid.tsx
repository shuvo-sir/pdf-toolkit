import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import {
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

interface PdfPageGridProps {
  html: string;
  selectedPages: number[];
  previewing: boolean;
  onTogglePage: (page: number) => void;
  onDocumentLoaded: (pageCount: number) => void;
  onThumbnailProgress: (done: number, total: number) => void;
  onThumbnailError: (page: number, message: string) => void;
  onPreviewProgress: (done: number, total: number) => void;
  onReady: () => void;
  onError: (message: string) => void;
  containerStyle?: StyleProp<ViewStyle>;
}

export type ImageFormat = 'png' | 'jpg';

export interface PdfPageGridHandle {
  renderPage(
    page: number,
    format: ImageFormat,
    maxDimension?: number,
  ): Promise<string>;
}

interface PendingRender {
  page: number;
  resolve: (base64: string) => void;
  reject: (reason: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
}

/** Displays offline PDF thumbnails, previews, and on-demand page renders. */
export const PdfPageGrid = forwardRef<PdfPageGridHandle, PdfPageGridProps>(
  function PdfPageGrid(
    {
      html,
      selectedPages,
      previewing,
      onTogglePage,
      onDocumentLoaded,
      onThumbnailProgress,
      onThumbnailError,
      onPreviewProgress,
      onReady,
      onError,
      containerStyle,
    },
    ref,
  ) {
    const webView = useRef<{
      injectJavaScript: (script: string) => void;
    } | null>(null);
    const ready = useRef(false);
    const pendingRender = useRef<PendingRender | null>(null);
    const onErrorRef = useRef(onError);
    const source = useMemo(() => ({ html, baseUrl: 'about:blank' }), [html]);

    useEffect(() => {
      onErrorRef.current = onError;
    }, [onError]);

    useEffect(() => {
      ready.current = false;
      const timeout = setTimeout(() => {
        if (!ready.current) {
          onErrorRef.current(
            'The PDF is taking too long to open. Try a smaller or different file.',
          );
        }
      }, 20000);
      return () => clearTimeout(timeout);
    }, [html]);

    useEffect(() => {
      if (ready.current) {
        webView.current?.injectJavaScript(
          `window.setSelectedPages(${JSON.stringify(selectedPages)}); true;`,
        );
      }
    }, [selectedPages]);

    useEffect(() => {
      if (ready.current) {
        webView.current?.injectJavaScript(
          `window.setPreviewMode(${previewing},${JSON.stringify(selectedPages)}); true;`,
        );
      }
    }, [previewing, selectedPages]);

    useEffect(
      () => () => {
        if (pendingRender.current) {
          clearTimeout(pendingRender.current.timeout);
          pendingRender.current.reject(
            new Error('Image rendering was interrupted.'),
          );
          pendingRender.current = null;
        }
      },
      [],
    );

    useImperativeHandle(
      ref,
      () => ({
        renderPage(page, format, maxDimension) {
          if (!ready.current || !webView.current) {
            return Promise.reject(new Error('The PDF renderer is not ready.'));
          }
          if (
            maxDimension !== undefined &&
            (!Number.isFinite(maxDimension) || maxDimension <= 0)
          ) {
            return Promise.reject(new Error('The render size is invalid.'));
          }
          if (pendingRender.current) {
            return Promise.reject(
              new Error('A page is already being rendered.'),
            );
          }

          return new Promise<string>((resolve, reject) => {
            const timeout = setTimeout(() => {
              pendingRender.current = null;
              reject(new Error(`Page ${page} took too long to render.`));
            }, 60000);
            pendingRender.current = { page, resolve, reject, timeout };
            try {
              webView.current?.injectJavaScript(
                `window.renderPdfPage(${page},${JSON.stringify(format)},${maxDimension ?? 'null'}); true;`,
              );
            } catch (reason) {
              clearTimeout(timeout);
              pendingRender.current = null;
              reject(
                reason instanceof Error
                  ? reason
                  : new Error('Could not start page rendering.'),
              );
            }
          });
        },
      }),
      [],
    );

    function handleMessage(event: WebViewMessageEvent): void {
      try {
        const message: unknown = JSON.parse(event.nativeEvent.data);
        if (
          typeof message !== 'object' ||
          message === null ||
          !('type' in message)
        ) {
          throw new Error('Invalid PDF preview response.');
        }
        if (
          message.type === 'toggle-page' &&
          'page' in message &&
          typeof message.page === 'number'
        ) {
          onTogglePage(message.page);
        } else if (
          message.type === 'document-loaded' &&
          'pages' in message &&
          typeof message.pages === 'number'
        ) {
          onDocumentLoaded(message.pages);
          markReady();
        } else if (
          message.type === 'thumbnail-progress' &&
          'done' in message &&
          'total' in message &&
          typeof message.done === 'number' &&
          typeof message.total === 'number'
        ) {
          onThumbnailProgress(message.done, message.total);
        } else if (
          message.type === 'thumbnail-error' &&
          'page' in message &&
          typeof message.page === 'number'
        ) {
          const detail =
            'message' in message && typeof message.message === 'string'
              ? message.message
              : 'Page thumbnail could not be rendered.';
          onThumbnailError(message.page, detail);
        } else if (
          message.type === 'preview-progress' &&
          'done' in message &&
          'total' in message &&
          typeof message.done === 'number' &&
          typeof message.total === 'number'
        ) {
          onPreviewProgress(message.done, message.total);
        } else if (
          message.type === 'image' &&
          'page' in message &&
          'base64' in message &&
          typeof message.page === 'number' &&
          typeof message.base64 === 'string'
        ) {
          settleRender(message.page, message.base64);
        } else if (
          message.type === 'render-error' &&
          'page' in message &&
          typeof message.page === 'number'
        ) {
          const detail =
            'message' in message && typeof message.message === 'string'
              ? message.message
              : `Could not render page ${message.page}.`;
          rejectRender(message.page, new Error(detail));
        } else if (message.type === 'web-ready') {
          markReady();
        } else if (message.type === 'error') {
          const detail =
            'message' in message && typeof message.message === 'string'
              ? message.message
              : 'PDF.js could not render the file.';
          onError(detail);
        }
      } catch (reason) {
        onError(
          reason instanceof Error
            ? reason.message
            : 'Could not read the PDF preview response.',
        );
      }
    }

    function settleRender(page: number, base64: string): void {
      const request = pendingRender.current;
      if (!request || request.page !== page) return;
      clearTimeout(request.timeout);
      pendingRender.current = null;
      request.resolve(base64);
    }

    function rejectRender(page: number, reason: Error): void {
      const request = pendingRender.current;
      if (!request || request.page !== page) return;
      clearTimeout(request.timeout);
      pendingRender.current = null;
      request.reject(reason);
    }

    function markReady(): void {
      if (ready.current) return;
      ready.current = true;
      onReady();
      webView.current?.injectJavaScript(
        `window.setSelectedPages(${JSON.stringify(selectedPages)}); window.setPreviewMode(${previewing},${JSON.stringify(selectedPages)}); true;`,
      );
    }

    return (
      <View
        pointerEvents={containerStyle ? 'none' : 'auto'}
        style={[styles.container, containerStyle]}
      >
        <WebView
          ref={(instance) => {
            if (
              typeof instance === 'object' &&
              instance !== null &&
              'injectJavaScript' in instance &&
              typeof instance.injectJavaScript === 'function'
            ) {
              webView.current = {
                injectJavaScript: instance.injectJavaScript.bind(instance),
              };
            } else {
              webView.current = null;
            }
          }}
          source={source}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          nestedScrollEnabled
          onMessage={handleMessage}
          onError={(event) => onErrorRef.current(event.nativeEvent.description)}
          style={styles.webView}
          scrollEnabled
          scalesPageToFit={false}
        />
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    height: 360,
    overflow: 'hidden',
    backgroundColor: '#F6F8FC',
    borderRadius: 12,
  },
  webView: { flex: 1, backgroundColor: '#F6F8FC' },
});
