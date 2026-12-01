import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { File } from 'expo-file-system';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import type { RootStackScreenProps } from '../navigation/RootNavigator';
import { ActionButton } from '../components/ActionButton';
import { openSavedFile } from '../services/localFiles';
import { buildPdfViewerHtml } from '../services/pdfViewer';

const MAX_INLINE_PDF_BYTES = 30 * 1024 * 1024;

/** Displays a saved PDF inside a WebView without editing capabilities. */
export function PdfViewerScreen({
  navigation,
  route,
}: RootStackScreenProps<'PdfViewer'>) {
  const { uri, name } = route.params;
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [largeWarning, setLargeWarning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPdfBytes(null);
    setHtml(null);
    setError(null);
    setLargeWarning(false);
    setLoading(true);

    async function readPdf(): Promise<void> {
      try {
        const file = new File(uri);
        if (!file.exists) throw new Error('File not found');
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (bytes.byteLength === 0) throw new Error('The PDF file is empty.');
        if (cancelled) return;

        setPdfBytes(bytes);
        if (bytes.byteLength > MAX_INLINE_PDF_BYTES) {
          setLargeWarning(true);
          setLoading(false);
          return;
        }

        const viewerHtml = await buildPdfViewerHtml(bytes);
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
    };
  }, [retryToken, uri]);

  const continueLargePdf = useCallback(async () => {
    if (!pdfBytes) return;
    setLargeWarning(false);
    setError(null);
    setLoading(true);
    try {
      const viewerHtml = await buildPdfViewerHtml(pdfBytes);
      if (isMounted.current) setHtml(viewerHtml);
    } catch (reason) {
      if (isMounted.current) {
        const detail =
          reason instanceof Error ? reason.message : 'Unknown PDF.js error.';
        setError(`Could not prepare the PDF viewer: ${detail}`);
        setLoading(false);
      }
    }
  }, [pdfBytes]);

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
        if (message.type === 'ready') {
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
    [],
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

      {loading && !largeWarning && !error ? (
        <View style={styles.overlay}>
          <ActivityIndicator size="large" color="#2457D6" />
          <Text style={styles.statusText}>Loading PDF…</Text>
        </View>
      ) : null}

      {largeWarning ? (
        <View style={styles.messagePanel}>
          <MaterialCommunityIcons
            name="file-alert-outline"
            size={44}
            color="#B45309"
          />
          <Text style={styles.messageTitle}>PDF is large and may be slow.</Text>
          <Text style={styles.messageBody}>
            This file is over 30 MB. Rendering it may take longer and use more
            memory.
          </Text>
          <View style={styles.buttons}>
            <ActionButton title="Continue" onPress={() => void continueLargePdf()} />
            <ActionButton
              title="Open in another app"
              onPress={() => void openInAnotherApp()}
              secondary
            />
          </View>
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
