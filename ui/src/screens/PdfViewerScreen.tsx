import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { File } from 'expo-file-system';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import type { RootStackScreenProps } from '../navigation/RootNavigator';
import { ActionButton } from '../components/ActionButton';
import { openSavedFile, preparePdfForViewer } from '../services/localFiles';
import { buildPdfViewerHtml } from '../services/pdfViewer';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

const BASE64_TRANSFER_CHUNK_SIZE = 512 * 1024;

/** Displays a saved PDF inside a WebView without editing capabilities. */
export function PdfViewerScreen({
  route,
}: RootStackScreenProps<'PdfViewer'>) {
  const { theme } = useSettings();
  const styles = createStyles(theme);
  const { uri, name } = route.params;
  const [html, setHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const isMounted = useRef(true);
  const pdfBase64 = useRef<string | null>(null);
  const transferringPdf = useRef(false);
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
    pdfBase64.current = null;
    transferringPdf.current = false;
    setHtml(null);
    setError(null);
    setLoading(true);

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
        if (!file.exists) throw new Error('File not found');
        const fileSize = file.size;
        if (typeof fileSize !== 'number' || fileSize <= 0) {
          throw new Error('The PDF file is empty or its size is unavailable.');
        }
        if (cancelled) return;

        const base64 = await file.base64();
        if (cancelled) return;
        if (base64.length !== Math.ceil(fileSize / 3) * 4) {
          throw new Error('The PDF file could not be read completely.');
        }
        pdfBase64.current = base64;
        const viewerHtml = await buildPdfViewerHtml(fileSize, name);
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
      pdfBase64.current = null;
      transferringPdf.current = false;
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

  const transferPdfData = useCallback(async () => {
    const base64 = pdfBase64.current;
    if (!base64 || transferringPdf.current || !isMounted.current) return;
    transferringPdf.current = true;

    try {
      for (
        let offset = 0;
        offset < base64.length;
        offset += BASE64_TRANSFER_CHUNK_SIZE
      ) {
        if (!isMounted.current || pdfBase64.current !== base64) return;
        const viewer = webView.current;
        if (!viewer) throw new Error('The PDF viewer is unavailable.');
        const chunk = base64.slice(
          offset,
          offset + BASE64_TRANSFER_CHUNK_SIZE,
        );
        const byteOffset = (offset / 4) * 3;
        viewer.injectJavaScript(
          `window.providePdfDataChunk(${byteOffset},${JSON.stringify(chunk)}); true;`,
        );
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
      if (pdfBase64.current === base64) pdfBase64.current = null;
    } catch (reason) {
      if (!isMounted.current || pdfBase64.current !== base64) return;
      transferringPdf.current = false;
      setHtml(null);
      const detail =
        reason instanceof Error ? reason.message : 'Unknown file error.';
      setError(`Could not read PDF data: ${detail}`);
      setLoading(false);
    }
  }, []);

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
        if (message.type === 'request-pdf-data') {
          void transferPdfData();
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
    [transferPdfData],
  );

  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right', 'bottom']}>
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
    </SafeAreaView>
  );
}

function createStyles(theme: 'light' | 'dark') {
  const colors = getAppThemeColors(theme);

  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  webView: { flex: 1, backgroundColor: '#525659' },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  statusText: { color: colors.secondaryText, fontSize: 14, marginTop: 12 },
  messagePanel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.background,
  },
  messageTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 14,
  },
  messageBody: {
    color: colors.secondaryText,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 8,
  },
  buttons: { width: '100%', gap: 10, marginTop: 22 },
});
}
