import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import { ActionButton } from '../components/ActionButton';
import type { RootStackScreenProps } from '../navigation/RootNavigator';
import { pickPdfFile } from '../services/documentPicker';
import { addPageNumbers, addWatermark } from '../services/pdfStamp';
import {
  saveStampedBytes,
  type SavedFile,
} from '../services/localFiles';
import type { PdfInput } from '@pdf-toolkit/shared';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

type StampMode = 'watermark' | 'numbers';

/** Adds a text watermark or page numbers to a selected PDF. */
export function WatermarkScreen({
  navigation,
}: RootStackScreenProps<'Watermark'>) {
  const { theme } = useSettings();
  const colors = getAppThemeColors(theme);
  const styles = createStyles(theme);
  const [file, setFile] = useState<PdfInput | null>(null);
  const [mode, setMode] = useState<StampMode>('watermark');
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [isPicking, setIsPicking] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [savedFile, setSavedFile] = useState<SavedFile | null>(null);

  async function choosePdf(): Promise<void> {
    setIsPicking(true);
    try {
      const selected = await pickPdfFile();
      if (!selected) return;
      setFile(selected);
      setSavedFile(null);
    } catch (reason) {
      showError(reason);
    } finally {
      setIsPicking(false);
    }
  }

  async function applyChanges(): Promise<void> {
    if (!file || isProcessing) return;
    if (mode === 'watermark' && !watermarkText.trim()) {
      Alert.alert('Watermark required', 'Enter text to use as the watermark.');
      return;
    }

    setIsProcessing(true);
    setSavedFile(null);
    try {
      const bytes =
        mode === 'watermark'
          ? await addWatermark(file.uri, watermarkText)
          : await addPageNumbers(file.uri);
      setSavedFile(await saveStampedBytes(bytes, mode));
    } catch (reason) {
      showError(reason);
    } finally {
      setIsProcessing(false);
    }
  }

  function showError(reason: unknown): void {
    const message =
      reason instanceof Error ? reason.message : 'Please try again.';
    if (/encrypt|password/i.test(message)) {
      Alert.alert(
        'Password-protected PDF',
        'Cannot add watermarks to password-protected PDFs.',
      );
      return;
    }
    Alert.alert('Could not update PDF', message);
  }

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['left', 'right', 'bottom']}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.description}>
          Add a diagonal watermark or page numbers to every page of a PDF.
          Your document stays on this device.
        </Text>

        <ActionButton
          title={isPicking ? 'Choosing PDF…' : 'Choose PDF'}
          onPress={() => void choosePdf()}
          disabled={isPicking || isProcessing}
          secondary
        />

        {file ? (
          <View style={styles.fileCard}>
            <MaterialCommunityIcons
              name="file-pdf-box"
              size={30}
              color={colors.accent}
            />
            <Text numberOfLines={2} style={styles.fileName}>
              {file.name}
            </Text>
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>Choose an action</Text>
        <View style={styles.modeSelector}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: mode === 'watermark' }}
            onPress={() => {
              setMode('watermark');
              setSavedFile(null);
            }}
            style={[
              styles.modeButton,
              mode === 'watermark' && styles.selectedMode,
            ]}
          >
            <Text
              style={[
                styles.modeText,
                mode === 'watermark' && styles.selectedModeText,
              ]}
            >
              Watermark
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: mode === 'numbers' }}
            onPress={() => {
              setMode('numbers');
              setSavedFile(null);
            }}
            style={[
              styles.modeButton,
              mode === 'numbers' && styles.selectedMode,
            ]}
          >
            <Text
              style={[
                styles.modeText,
                mode === 'numbers' && styles.selectedModeText,
              ]}
            >
              Page Numbers
            </Text>
          </Pressable>
        </View>

        {mode === 'watermark' ? (
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Watermark text</Text>
            <TextInput
              accessibilityLabel="Watermark text"
              value={watermarkText}
              onChangeText={(text) => {
                setWatermarkText(text);
                setSavedFile(null);
              }}
              editable={!isProcessing}
              placeholder="CONFIDENTIAL"
              style={styles.input}
            />
          </View>
        ) : (
          <Text style={styles.helper}>
            Adds 'Page X of Y' to the bottom of every page.
          </Text>
        )}

        <View style={styles.primaryAction}>
          <ActionButton
            title="Apply Changes"
            onPress={() => void applyChanges()}
            disabled={!file || isPicking || isProcessing}
          />
        </View>

        {isProcessing ? (
          <View style={styles.processing}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.helper}>Processing PDF...</Text>
          </View>
        ) : null}

        {savedFile ? (
          <View style={styles.successCard}>
            <Text accessibilityRole="alert" style={styles.success}>
              Saved to My Files
            </Text>
            <Text numberOfLines={1} style={styles.savedName}>
              {savedFile.name}
            </Text>
            <ActionButton
              title="View My Files"
              onPress={() => navigation.navigate('MainTabs', { screen: 'Files' })}
            />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(theme: 'light' | 'dark') {
  const colors = getAppThemeColors(theme);

  return StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingTop: 18, paddingBottom: 36 },
  primaryAction: { marginTop: 20 },
  description: {
    color: colors.secondaryText,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 20,
  },
  fileCard: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginTop: 14,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: theme === 'dark' ? 0 : 0.05,
    shadowRadius: 8,
    elevation: theme === 'dark' ? 0 : 2,
  },
  fileName: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '600' },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
    marginTop: 24,
    marginBottom: 10,
  },
  modeSelector: {
    flexDirection: 'row',
    padding: 4,
    marginBottom: 20,
    backgroundColor: colors.surfaceRaised,
    borderRadius: 14,
  },
  modeButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
  },
  selectedMode: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  modeText: { color: colors.secondaryText, fontSize: 14, fontWeight: '600' },
  selectedModeText: { color: colors.accent },
  inputGroup: { marginBottom: 20 },
  label: { color: colors.text, fontSize: 14, fontWeight: '600', marginBottom: 8 },
  input: {
    minHeight: 52,
    paddingHorizontal: 14,
    color: colors.text,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
  },
  helper: { color: colors.secondaryText, fontSize: 14, lineHeight: 20, marginBottom: 20 },
  processing: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginTop: 18,
  },
  successCard: {
    gap: 12,
    padding: 16,
    marginTop: 22,
    backgroundColor: '#E9F4ED',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D5EBDD',
  },
  success: { color: '#205C38', fontSize: 16, fontWeight: '700' },
  savedName: { color: colors.secondaryText, fontSize: 13 },
});
}
