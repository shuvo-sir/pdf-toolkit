import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { File, FileMode } from 'expo-file-system';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import type { RootStackScreenProps } from '../navigation/RootNavigator';
import { ActionButton } from '../components/ActionButton';
import { bytesToBase64 } from '../services/binaryEncoding';
import { openSavedFile, preparePdfForViewer } from '../services/localFiles';
import { buildPdfViewerHtml } from '../services/pdfViewer';

/** Displays a saved PDF inside a WebView without editing capabilities. */
export function PdfViewerScreen({
  navigation,
  route,
}: RootStackScreenProps<'PdfViewer'>) {
  const { uri, name } = route.params;
  const [html, setHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const isMounted = useRef(true);
  const pdfFile = useRef<File | null>(null);
  const temporaryPdfFile = useRef<File | null>(null);
  const webView = useRef<{
    injectJavaScript: (script: string) => void;
  } | null>(null);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      if (temporaryPdfFile.current?.exists) {
        try {
          temporaryPdfFile.current.delete();
        } catch {
          // Temporary cache cleanup is best effort.
        }
      }
      temporaryPdfFile.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    pdfFile.current = null;
    setHtml(null);
    setError(null);
    setLoading(true);
    let activeFile: File | null = null;

    async function readPdf(): Promise<void> {
      try {
        const file = await preparePdfForViewer(uri, name);
        if (cancelled) {
          if (uri.startsWith('content://') && file.exists) {
            try {
              file.delete();
            } catch {
              // Temporary cache cleanup is best effort.
            }
          }
          return;
        }
        if (uri.startsWith('content://')) temporaryPdfFile.current = file;
        else temporaryPdfFile.current = null;
        activeFile = file;
        if (!file.exists) throw new Error('File not found');
        const fileSize = file.size;
        if (typeof fileSize !== 'number' || fileSize <= 0) {
          throw new Error('The PDF file is empty or its size is unavailable.');
        }
        if (cancelled) return;

        pdfFile.current = file;
        const viewerHtml = await buildPdfViewerHtml(fileSize);
        if (!cancelled) setHtml(viewerHtml);
      } catch (reason) {
        if (!cancelled) {
          const detail =
            reason instanceof Error ? reason.message : 'Unknown file error.';
          setError(`Could not read the file: ${detail}`);
          setLoading(false);
        }
      }
    }

    void readPdf();
    return () => {
      cancelled = true;
      if (pdfFile.current === activeFile) pdfFile.current = null;
      if (temporaryPdfFile.current?.exists) {
        try {
          temporaryPdfFile.current.delete();
        } catch {
          // Temporary cache cleanup is best effort.
        }
      }
      temporaryPdfFile.current = null;
    };
  }, [retryToken, uri]);

  const readPdfRange = useCallback(
    async (requestId: number, begin: number, end: number) => {
      const file = pdfFile.current;
      if (!file || !isMounted.current) return;
      try {
        if (
          !Number.isSafeInteger(requestId) ||
          !Number.isSafeInteger(begin) ||
          !Number.isSafeInteger(end) ||
          begin < 0 ||
          end <= begin ||
          end > (file.size ?? 0) ||
          end - begin > 1024 * 1024
        ) {
          throw new Error('The PDF viewer requested an invalid byte range.');
        }

        const handle = file.open(FileMode.ReadOnly);
        let bytes: Uint8Array;
        try {
          handle.offset = begin;
          bytes = await handle.readBytes(end - begin);
        } finally {
          handle.close();
        }
        if (bytes.byteLength !== end - begin) {
          throw new Error('The PDF file could not provide the requested data.');
        }
        if (!isMounted.current || pdfFile.current !== file) return;

        const base64 = bytesToBase64(bytes);
        webView.current?.injectJavaScript(
          `window.providePdfRange(${requestId},${begin},${JSON.stringify(base64)}); true;`,
        );
      } catch (reason) {
        if (!isMounted.current || pdfFile.current !== file) return;
        setHtml(null);
        const detail =
          reason instanceof Error ? reason.message : 'Unknown file error.';
        setError(`Could not read PDF data: ${detail}`);
        setLoading(false);
      }
    },
    [],
  );

  const openInAnotherApp = useCallback(async () => {
    try {
      await openSavedFile(uri);
    } catch (reason) {
      Alert.alert(
        'Could not open PDF',
        reason instanceof Error ? reason.message : 'Please try again.',
      );
    }
  }, [uri]);

  const handleWebViewMessage = useCallback(
    (event: WebViewMessageEvent) => {
      try {
        const message: unknown = JSON.parse(event.nativeEvent.data);
        if (
          typeof message !== 'object' ||
          message === null ||
          !('type' in message)
        ) {
          throw new Error('Invalid viewer response.');
        }
        if (
          message.type === 'range-request' &&
          'requestId' in message &&
          typeof message.requestId === 'number' &&
          'begin' in message &&
          typeof message.begin === 'number' &&
          'end' in message &&
          typeof message.end === 'number'
        ) {
          void readPdfRange(message.requestId, message.begin, message.end);
        } else if (message.type === 'ready') {
          setLoading(false);
        } else if (message.type === 'error') {
          setHtml(null);
          const detail =
            'message' in message && typeof message.message === 'string'
              ? message.message
              : 'No renderer error details were provided.';
          setError(`PDF.js could not render the file: ${detail}`);
          setLoading(false);
        }
      } catch {
        setHtml(null);
        setError('Could not read the PDF viewer response.');
        setLoading(false);
      }
    },
    [readPdfRange],
  );

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <MaterialCommunityIcons name="arrow-left" size={25} color="#17233B" />
        </Pressable>
        <Text numberOfLines={1} style={styles.fileName}>
          {name}
        </Text>
      </View>

      {html && !error ? (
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
          onMessage={handleWebViewMessage}
          onError={(event) => {
            setHtml(null);
            setError(
              `The PDF viewer could not load: ${event.nativeEvent.description}`,
            );
            setLoading(false);
          }}
          style={styles.webView}
          scalesPageToFit={false}
          setBuiltInZoomControls
          setDisplayZoomControls={false}
        />
      ) : null}

      {loading && !error ? (
        <View style={styles.overlay}>
          <ActivityIndicator size="large" color="#2457D6" />
          <Text style={styles.statusText}>Loading PDF…</Text>
        </View>
      ) : null}

      {error ? (
        <View style={styles.messagePanel}>
          <MaterialCommunityIcons
            name="file-alert-outline"
            size={44}
            color="#B42318"
          />
          <Text style={styles.messageTitle}>Could not open PDF</Text>
          <Text style={styles.messageBody}>{error}</Text>
          <View style={styles.buttons}>
            <ActionButton
              title="Try again"
              onPress={() => setRetryToken((current) => current + 1)}
            />
            <ActionButton
              title="Open in another app"
              onPress={() => void openInAnotherApp()}
              secondary
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F8FC' },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F6F8FC',
    paddingHorizontal: 8,
  },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  fileName: { flex: 1, color: '#17233B', fontSize: 17, fontWeight: '700' },
  webView: { flex: 1, backgroundColor: '#525659' },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    top: 56,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F6F8FC',
  },
  statusText: { color: '#596579', fontSize: 14, marginTop: 12 },
  messagePanel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    top: 56,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#F6F8FC',
  },
  messageTitle: {
    color: '#17233B',
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 14,
  },
  messageBody: {
    color: '#596579',
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 8,
  },
  buttons: { width: '100%', gap: 10, marginTop: 22 },
});
