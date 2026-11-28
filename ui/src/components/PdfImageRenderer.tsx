import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

export type ImageFormat = 'png' | 'jpg';

export interface PdfImageRendererHandle {
  renderPage(page: number, format: ImageFormat): Promise<string>;
}

interface PdfImageRendererProps {
  html: string;
  onDocumentLoaded: (pageCount: number) => void;
  onError: (message: string) => void;
}

interface PendingRender {
  page: number;
  resolve: (base64: string) => void;
  reject: (reason: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
}

/** Renders a PDF page on demand and returns its encoded image to native code. */
export const PdfImageRenderer = forwardRef<
  PdfImageRendererHandle,
  PdfImageRendererProps
>(function PdfImageRenderer({ html, onDocumentLoaded, onError }, ref) {
  const webView = useRef<{
    injectJavaScript: (script: string) => void;
  } | null>(null);
  const pending = useRef<PendingRender | null>(null);
  const onErrorRef = useRef(onError);
  const onDocumentLoadedRef = useRef(onDocumentLoaded);

  useEffect(() => {
    onErrorRef.current = onError;
    onDocumentLoadedRef.current = onDocumentLoaded;
  }, [onDocumentLoaded, onError]);

  useEffect(
    () => () => {
      if (pending.current) {
        clearTimeout(pending.current.timeout);
        pending.current.reject(new Error('Image rendering was interrupted.'));
        pending.current = null;
      }
    },
    [],
  );

  useImperativeHandle(
    ref,
    () => ({
      renderPage(page, format) {
        if (!webView.current) {
          return Promise.reject(new Error('The PDF renderer is not ready.'));
        }
        if (pending.current) {
          return Promise.reject(new Error('A page is already being rendered.'));
        }

        return new Promise<string>((resolve, reject) => {
          const timeout = setTimeout(() => {
            pending.current = null;
            reject(new Error(`Page ${page} took too long to render.`));
          }, 60000);
          pending.current = { page, resolve, reject, timeout };
          try {
            webView.current?.injectJavaScript(
              `window.renderPdfPage(${page},${JSON.stringify(format)}); true;`,
            );
          } catch (reason) {
            clearTimeout(timeout);
            pending.current = null;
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
        !('type' in message) ||
        typeof message.type !== 'string'
      ) {
        throw new Error('Invalid PDF renderer response.');
      }

      if (
        message.type === 'document-loaded' &&
        'pages' in message &&
        typeof message.pages === 'number'
      ) {
        onDocumentLoadedRef.current(message.pages);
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
      } else if (message.type === 'error') {
        onErrorRef.current(
          'message' in message && typeof message.message === 'string'
            ? message.message
            : 'PDF.js could not read this file.',
        );
      }
    } catch (reason) {
      onErrorRef.current(
        reason instanceof Error
          ? reason.message
          : 'Could not read the PDF renderer response.',
      );
    }
  }

  function settleRender(page: number, base64: string): void {
    const request = pending.current;
    if (!request || request.page !== page) return;
    clearTimeout(request.timeout);
    pending.current = null;
    request.resolve(base64);
  }

  function rejectRender(page: number, reason: Error): void {
    const request = pending.current;
    if (!request || request.page !== page) return;
    clearTimeout(request.timeout);
    pending.current = null;
    request.reject(reason);
  }

  return (
    <View style={styles.container} pointerEvents="none">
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
        source={{ html, baseUrl: 'about:blank' }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        onMessage={handleMessage}
        onError={(event) => onErrorRef.current(event.nativeEvent.description)}
        style={styles.webView}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 2,
    height: 2,
    opacity: 0.01,
  },
  webView: { flex: 1, backgroundColor: 'transparent' },
});
