import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { DimensionValue } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { PdfInput } from '@pdf-toolkit/shared';
import { ActionButton } from '../components/ActionButton';
import type { RootStackScreenProps } from '../navigation/RootNavigator';
import { pickPdfFile } from '../services/documentPicker';
import {
  cancelPdfCompression,
  compressPdfSmart,
  compressPdfStrong,
  handleStrongCompressionMessage,
} from '../services/pdfCompressor';
import {
  saveCompressedBytes,
  shareSavedFile,
  type SavedFile,
} from '../services/localFiles';
import { readPdfBase64 } from '../services/pdfSplit';
import { buildPdfCompressionHtml } from '../services/pdfViewer';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

type CompressionMode = 'smart' | 'strong';

interface CompressionResult {
  bytes: Uint8Array;
  originalSize: number;
  mode: CompressionMode;
  alreadyOptimized: boolean;
}

/** Provides text-safe and rasterized compression as a focused tool screen. */
export function CompressScreen({
  navigation,
}: RootStackScreenProps<'Compress'>) {
  const { theme } = useSettings();
  const colors = getAppThemeColors(theme);
  const styles = createStyles(theme);
  const compressionOperationActive = useRef(false);
  const renderer = useRef<{
    injectJavaScript: (script: string) => void;
  } | null>(null);
  const started = useRef(false);
  const [file, setFile] = useState<PdfInput | null>(null);
  const [mode, setMode] = useState<CompressionMode | null>(null);
  const [rendererHtml, setRendererHtml] = useState<string | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [result, setResult] = useState<CompressionResult | null>(null);
  const [savedFile, setSavedFile] = useState<SavedFile | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    navigation.setOptions({
      headerBackVisible: !isCompressing,
      gestureEnabled: !isCompressing,
    });
  }, [isCompressing, navigation]);

  useEffect(
    () => () => cancelPdfCompression(new Error('Compression was interrupted.')),
    [],
  );

  async function choosePdf(): Promise<void> {
    setIsPicking(true);
    setError(null);
    setNotice(null);
    try {
      const picked = await pickPdfFile();
      if (!picked) return;
      setFile(picked);
      setMode(null);
      setResult(null);
      setSavedFile(null);
      setRendererHtml(null);
      setProgress({ current: 0, total: 0 });
    } catch (reason) {
      setError(toMessage(reason));
    } finally {
      setIsPicking(false);
    }
  }

  async function startCompression(): Promise<void> {
    if (!file || !mode || isCompressing || compressionOperationActive.current) return;
    compressionOperationActive.current = true;
    setError(null);
    setNotice(null);
    setResult(null);
    setSavedFile(null);
    setIsCompressing(true);
    setProgress({ current: 0, total: 0 });
    started.current = false;

    if (mode === 'smart') {
      try {
        const bytes = await compressPdfSmart(file.uri);
        setResult({
          bytes,
          originalSize: file.sizeBytes,
          mode,
          alreadyOptimized: bytes.length >= file.sizeBytes,
        });
      } catch (reason) {
        setError(toMessage(reason));
      } finally {
        setIsCompressing(false);
        compressionOperationActive.current = false;
      }
      return;
    }

    try {
      const base64 = await readPdfBase64(file.uri);
      setRendererHtml(await buildPdfCompressionHtml(base64));
    } catch (reason) {
      setError(toMessage(reason));
      setIsCompressing(false);
      compressionOperationActive.current = false;
    }
  }

  function handleRendererReady(pageCount: number): void {
    if (started.current || !file || mode !== 'strong') return;
    if (pageCount > 100) {
      setError('Strong compression supports PDFs up to 100 pages.');
      setRendererHtml(null);
      setIsCompressing(false);
      compressionOperationActive.current = false;
      return;
    }
    started.current = true;
    setProgress({ current: 0, total: pageCount });
    const compression = compressPdfStrong(
      file.uri,
      (current, total) => {
        setProgress({ current, total });
      },
      file.sizeBytes,
    );
    void compression
      .then((bytes) => {
        setResult({
          bytes,
          originalSize: file.sizeBytes,
          mode: 'strong',
          alreadyOptimized: bytes.length >= file.sizeBytes,
        });
      })
      .catch((reason: unknown) => setError(toMessage(reason)))
      .finally(() => {
        setIsCompressing(false);
        setRendererHtml(null);
        started.current = false;
        compressionOperationActive.current = false;
      });
    renderer.current?.injectJavaScript('window.startCompression(); true;');
  }

  function handleRendererMessage(event: WebViewMessageEvent): void {
    let message: unknown;
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      const reason = new Error('Could not read the PDF renderer response.');
      cancelPdfCompression(reason);
      setError(reason.message);
      setIsCompressing(false);
      setRendererHtml(null);
      compressionOperationActive.current = false;
      return;
    }
    if (
      typeof message === 'object' &&
      message !== null &&
      'type' in message &&
      message.type === 'renderer-ready' &&
      'pages' in message &&
      typeof message.pages === 'number'
    ) {
      handleRendererReady(message.pages);
      return;
    }
    if (
      typeof message === 'object' &&
      message !== null &&
      'type' in message &&
      message.type === 'compression-error' &&
      !started.current
    ) {
      const detail =
        'message' in message && typeof message.message === 'string'
          ? message.message
          : 'The PDF renderer could not open this document.';
      setError(detail);
      setIsCompressing(false);
      setRendererHtml(null);
      compressionOperationActive.current = false;
      return;
    }
    if (
      typeof message === 'object' &&
      message !== null &&
      'type' in message &&
      message.type === 'compression-page' &&
      'page' in message &&
      typeof message.page === 'number' &&
      Number.isInteger(message.page)
    ) {
      renderer.current?.injectJavaScript(
        `window.acknowledgeCompressionBridge(${message.page}); true;`,
      );
    }

    void handleStrongCompressionMessage(
      typeof message === 'object' && message !== null
        ? message
        : event.nativeEvent.data,
    ).then(
      (hasMorePages) => {
        if (hasMorePages) {
          renderer.current?.injectJavaScript(
            'window.renderNextCompressionPage(); true;',
          );
        }
      },
    );
  }

  async function saveResult(): Promise<SavedFile | null> {
    if (!result) return null;
    if (savedFile) return savedFile;
    try {
      const saved = await saveCompressedBytes(result.bytes);
      setSavedFile(saved);
      setNotice(`Saved ${saved.name} to My Files.`);
      return saved;
    } catch (reason) {
      setError(toMessage(reason));
      return null;
    }
  }

  async function shareResult(): Promise<void> {
    const saved = await saveResult();
    if (!saved) return;
    try {
      await shareSavedFile(saved.uri);
    } catch (reason) {
      setError(toMessage(reason));
    }
  }

  const progressPercent =
    progress.total > 0
      ? Math.min(100, (progress.current / progress.total) * 100)
      : 0;

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['left', 'right', 'bottom']}
    >
      {isCompressing ? (
        <View style={styles.progressScreen}>
          <View style={styles.progressIcon}>
            <MaterialCommunityIcons
              name="file-cog-outline"
              size={34}
              color="#2457D6"
            />
          </View>
          <Text style={styles.progressTitle}>Compressing PDF</Text>
          <Text style={styles.progressDescription}>
            {progress.total > 0
              ? `Optimizing page ${Math.max(1, progress.current)} of ${progress.total} (${Math.round(progressPercent)}%)...`
              : 'Preparing your PDF...'}
          </Text>
          <View
            accessibilityRole="progressbar"
            accessibilityValue={{
              min: 0,
              max: 100,
              now: Math.round(progressPercent),
            }}
            style={styles.progressTrack}
          >
            <View
              style={[
                styles.progressFill,
                { width: `${progressPercent}%` as DimensionValue },
              ]}
            />
          </View>
          {progress.total === 0 ? (
            <ActivityIndicator color={colors.accent} style={styles.spinner} />
          ) : null}
          {rendererHtml ? (
            <WebView
              ref={(instance) => {
                renderer.current =
                  instance && typeof instance.injectJavaScript === 'function'
                    ? {
                        injectJavaScript:
                          instance.injectJavaScript.bind(instance),
                      }
                    : null;
              }}
              source={{ html: rendererHtml, baseUrl: 'about:blank' }}
              originWhitelist={['*']}
              javaScriptEnabled
              onMessage={handleRendererMessage}
              onError={() => {
                const reason = new Error(
                  'The PDF renderer could not open this document.',
                );
                cancelPdfCompression(reason);
                setError(reason.message);
                setIsCompressing(false);
                setRendererHtml(null);
                compressionOperationActive.current = false;
              }}
              style={styles.hiddenRenderer}
            />
          ) : null}
        </View>
      ) : result ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.resultIcon}>
            <MaterialCommunityIcons
              name="check"
              size={32}
              color="#21804A"
            />
          </View>
          <Text style={styles.title}>Compression complete</Text>
          <Text style={styles.description}>
            {result.alreadyOptimized
              ? result.mode === 'strong'
                ? 'This PDF is already highly optimized.'
                : 'Smart compression did not reduce this file size.'
              : `${Math.round(
                  ((result.originalSize - result.bytes.length) /
                    result.originalSize) *
                    100,
                )}% smaller`}
          </Text>
          <View style={styles.comparison}>
            <Text style={styles.comparisonLabel}>Original</Text>
            <Text style={styles.comparisonValue}>
              {formatBytes(result.originalSize)}
            </Text>
            <View style={styles.comparisonArrow}>
              <MaterialCommunityIcons
                name="arrow-down"
                size={22}
                color="#687385"
              />
            </View>
            <Text style={styles.comparisonLabel}>Compressed</Text>
            <Text style={styles.comparisonValue}>
              {formatBytes(result.bytes.length)}
            </Text>
          </View>
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
          <ActionButton
            title={savedFile ? 'Saved to My Files' : 'Save to My Files'}
            onPress={() => void saveResult()}
          />
          <View style={styles.secondaryAction}>
            <ActionButton title="Share" onPress={() => void shareResult()} secondary />
          </View>
          {savedFile ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('MainTabs', { screen: 'Files' })}
              style={styles.filesLink}
            >
              <Text style={styles.filesLinkText}>View My Files</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.description}>
            Choose a compression method that fits your document.
          </Text>

          <ActionButton
            title={isPicking ? 'Choosing PDF…' : 'Choose PDF'}
            onPress={() => void choosePdf()}
            disabled={isPicking}
            secondary
          />

          {file ? (
            <View style={styles.fileCard}>
              <View style={styles.fileIcon}>
                <MaterialCommunityIcons
                  name="file-pdf-box"
                  size={28}
                  color="#2457D6"
                />
              </View>
              <View style={styles.fileDetails}>
                <Text numberOfLines={1} style={styles.fileName}>
                  {file.name}
                </Text>
                <Text style={styles.fileSize}>
                  {formatBytes(file.sizeBytes)}
                </Text>
              </View>
            </View>
          ) : null}

          <Text style={styles.sectionTitle}>Compression options</Text>
          <OptionCard
            title="Smart Compression (Text-Safe)"
            subtitle="Reduces size while keeping text searchable. (5–15%)"
            icon="lightning-bolt"
            selected={mode === 'smart'}
            onPress={() => setMode('smart')}
          />
          <OptionCard
            title="Strong Compression (Best for scans)"
            subtitle="Significantly reduces size. Text becomes unsearchable. Rendered at 96 DPI (Mobile Standard). (50–80%)"
            icon="arrow-collapse-all"
            selected={mode === 'strong'}
            onPress={() => setMode('strong')}
          />
          {mode === 'strong' ? (
            <View style={styles.warning}>
              <MaterialCommunityIcons
                name="alert-outline"
                size={21}
                color="#8A5A00"
              />
              <Text style={styles.warningText}>
                Warning: This will turn pages into images. Text will not be
                selectable or searchable.
              </Text>
            </View>
          ) : null}
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
          <View style={styles.primaryAction}>
            <ActionButton
              title="Compress PDF"
              onPress={() => void startCompression()}
              disabled={!file || !mode}
            />
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

interface OptionCardProps {
  title: string;
  subtitle: string;
  icon: 'lightning-bolt' | 'arrow-collapse-all';
  selected: boolean;
  onPress: () => void;
}

function OptionCard({
  title,
  subtitle,
  icon,
  selected,
  onPress,
}: OptionCardProps) {
  const { theme } = useSettings();
  const colors = getAppThemeColors(theme);
  const styles = createStyles(theme);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.optionCard, selected && styles.optionCardSelected]}
    >
      <View style={[styles.optionIcon, selected && styles.optionIconSelected]}>
        <MaterialCommunityIcons
          name={icon}
          size={25}
          color={selected ? colors.accent : colors.secondaryText}
        />
      </View>
      <View style={styles.optionText}>
        <View style={styles.optionTitleRow}>
          <Text style={styles.optionTitle}>{title}</Text>
          <MaterialCommunityIcons
            name={selected ? 'check-circle' : 'circle-outline'}
            size={22}
            color={selected ? colors.accent : colors.mutedText}
          />
        </View>
        <Text style={styles.optionSubtitle}>{subtitle}</Text>
      </View>
    </Pressable>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function toMessage(reason: unknown): string {
  return reason instanceof Error
    ? reason.message
    : 'Could not compress this PDF. Try another file.';
}

const baseStyles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F6F8FC' },
  content: { padding: 20, paddingTop: 18, paddingBottom: 36 },
  primaryAction: { marginTop: 20 },
  title: { color: '#17233B', fontSize: 28, fontWeight: '800', marginBottom: 8 },
  description: {
    color: '#596579',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 18,
  },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#E8EDF5',
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  fileIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#EEF3FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileDetails: { flex: 1, marginLeft: 12 },
  fileName: { color: '#17233B', fontSize: 15, fontWeight: '700' },
  fileSize: { color: '#687385', fontSize: 13, marginTop: 4 },
  sectionTitle: {
    color: '#17233B',
    fontSize: 17,
    fontWeight: '700',
    marginTop: 24,
    marginBottom: 10,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E1E5EC',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  optionCardSelected: {
    borderColor: '#2457D6',
    backgroundColor: '#EEF2FF',
    borderWidth: 1.5,
  },
  optionIcon: {
    width: 42,
    height: 42,
    borderRadius: 11,
    backgroundColor: '#F2F4F7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  optionIconSelected: { backgroundColor: '#E8EEFC' },
  optionText: { flex: 1, minWidth: 0 },
  optionTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  optionTitle: {
    flex: 1,
    color: '#17233B',
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '700',
  },
  optionSubtitle: {
    color: '#687385',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 5,
  },
  warning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFF4D6',
    borderRadius: 10,
    padding: 12,
    marginTop: 2,
    marginBottom: 16,
  },
  warningText: {
    flex: 1,
    color: '#704B00',
    fontSize: 13,
    lineHeight: 19,
    marginLeft: 8,
  },
  error: {
    color: '#9B1C15',
    backgroundColor: '#FCE8E6',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  notice: { color: '#205C38', fontSize: 13, marginVertical: 12 },
  progressScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  progressIcon: {
    width: 72,
    height: 72,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8EEFC',
  },
  progressTitle: {
    color: '#17233B',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 18,
  },
  progressDescription: {
    color: '#596579',
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
  },
  progressTrack: {
    width: '100%',
    height: 9,
    backgroundColor: '#DFE5F0',
    borderRadius: 9,
    overflow: 'hidden',
    marginTop: 24,
  },
  progressFill: { height: '100%', backgroundColor: '#2457D6' },
  spinner: { marginTop: 20 },
  hiddenRenderer: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: 1,
    height: 1,
    opacity: 0,
  },
  resultIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E9F4ED',
    alignSelf: 'center',
    marginBottom: 18,
  },
  comparison: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    marginVertical: 22,
    borderWidth: 1,
    borderColor: '#E8EDF5',
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  comparisonLabel: { color: '#687385', fontSize: 13 },
  comparisonValue: {
    color: '#17233B',
    fontSize: 21,
    fontWeight: '800',
    marginTop: 4,
  },
  comparisonArrow: { marginVertical: 10 },
  secondaryAction: { marginTop: 10 },
  filesLink: { alignItems: 'center', padding: 14 },
  filesLinkText: { color: '#2457D6', fontSize: 14, fontWeight: '700' },
});

function createStyles(theme: 'light' | 'dark') {
  const colors = getAppThemeColors(theme);

  return {
    ...baseStyles,
    safeArea: [baseStyles.safeArea, { backgroundColor: colors.background }],
    title: [baseStyles.title, { color: colors.text }],
    description: [baseStyles.description, { color: colors.secondaryText }],
    fileCard: [baseStyles.fileCard, { backgroundColor: colors.surface }],
    fileIcon: [baseStyles.fileIcon, { backgroundColor: colors.accentSurface }],
    fileName: [baseStyles.fileName, { color: colors.text }],
    fileSize: [baseStyles.fileSize, { color: colors.secondaryText }],
    sectionTitle: [baseStyles.sectionTitle, { color: colors.text }],
    optionCard: [baseStyles.optionCard, { backgroundColor: colors.surface }],
    optionCardSelected: [
      baseStyles.optionCardSelected,
      { borderColor: colors.accent, backgroundColor: colors.accentSurface },
    ],
    optionIcon: [
      baseStyles.optionIcon,
      { backgroundColor: colors.surfaceRaised },
    ],
    optionIconSelected: [
      baseStyles.optionIconSelected,
      { backgroundColor: colors.accentSurface },
    ],
    optionTitle: [baseStyles.optionTitle, { color: colors.text }],
    optionSubtitle: [baseStyles.optionSubtitle, { color: colors.secondaryText }],
    progressIcon: [
      baseStyles.progressIcon,
      { backgroundColor: colors.accentSurface },
    ],
    progressTitle: [baseStyles.progressTitle, { color: colors.text }],
    progressDescription: [
      baseStyles.progressDescription,
      { color: colors.secondaryText },
    ],
    progressTrack: [
      baseStyles.progressTrack,
      { backgroundColor: colors.border },
    ],
    comparison: [baseStyles.comparison, { backgroundColor: colors.surface }],
    comparisonLabel: [
      baseStyles.comparisonLabel,
      { color: colors.secondaryText },
    ],
    comparisonValue: [baseStyles.comparisonValue, { color: colors.text }],
    filesLinkText: [baseStyles.filesLinkText, { color: colors.accent }],
  };
}
