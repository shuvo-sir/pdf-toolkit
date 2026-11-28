import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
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
}

/** Displays bundled PDF.js thumbnails and selected-page previews offline. */
export function PdfPageGrid({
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
}: PdfPageGridProps) {
  const webView = useRef<{ injectJavaScript: (script: string) => void } | null>(
    null,
  );
  const ready = useRef(false);
  const onErrorRef = useRef(onError);
  const source = useMemo(
    () => ({ html, baseUrl: 'about:blank' }),
    [html],
  );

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

  function handleMessage(event: WebViewMessageEvent): void {
    try {
      const message: unknown = JSON.parse(event.nativeEvent.data);
      if (typeof message !== 'object' || message === null || !('type' in message)) {
        throw new Error('Invalid PDF preview response.');
      }
      if (message.type === 'toggle-page' && 'page' in message && typeof message.page === 'number') {
        onTogglePage(message.page);
      } else if (message.type === 'document-loaded' && 'pages' in message && typeof message.pages === 'number') {
        onDocumentLoaded(message.pages);
        markReady();
      } else if (message.type === 'thumbnail-progress' && 'done' in message && 'total' in message && typeof message.done === 'number' && typeof message.total === 'number') {
        onThumbnailProgress(message.done, message.total);
      } else if (message.type === 'thumbnail-error' && 'page' in message && typeof message.page === 'number') {
        const detail =
          'message' in message && typeof message.message === 'string'
            ? message.message
            : 'Page thumbnail could not be rendered.';
        onThumbnailError(message.page, detail);
      } else if (message.type === 'preview-progress' && 'done' in message && 'total' in message && typeof message.done === 'number' && typeof message.total === 'number') {
        onPreviewProgress(message.done, message.total);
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

  function markReady(): void {
    if (ready.current) return;
    ready.current = true;
    onReady();
    webView.current?.injectJavaScript(
      `window.setSelectedPages(${JSON.stringify(selectedPages)}); window.setPreviewMode(${previewing},${JSON.stringify(selectedPages)}); true;`,
    );
  }

  return (
    <View style={styles.container}>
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
        onError={(event) => onError(event.nativeEvent.description)}
        style={styles.webView}
        scrollEnabled
        scalesPageToFit={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 360,
    overflow: 'hidden',
    backgroundColor: '#F6F8FC',
    borderRadius: 12,
  },
  webView: { flex: 1, backgroundColor: '#F6F8FC' },
});
