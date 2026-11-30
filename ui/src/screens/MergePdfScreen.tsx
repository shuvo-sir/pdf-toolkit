import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '../components/ActionButton';
import { PdfFileRow } from '../components/PdfFileRow';
import { useMergePdf } from '../hooks/useMergePdf';
import type { RootTabScreenProps } from '../navigation/RootNavigator';
import { ImageToPdfPanel } from './ImageToPdfPanel';
import { PdfToImagePanel } from './PdfToImagePanel';
import { SplitPdfPanel } from './SplitPdfPanel';

/** Presents the PDF merge, split, and image conversion tools. */
export function MergePdfScreen({
  navigation,
  route,
}: RootTabScreenProps<'MergePdf'>) {
  const [mode, setMode] = useState<
    'merge' | 'split' | 'image' | 'image-to-pdf'
  >('merge');
  const [imageExporting, setImageExporting] = useState(false);
  const [imageToPdfBusy, setImageToPdfBusy] = useState(false);
  const handleImageBusyChange = useCallback(
    (isBusy: boolean) => setImageExporting(isBusy),
    [],
  );
  const handleImageToPdfBusyChange = useCallback(
    (isBusy: boolean) => setImageToPdfBusy(isBusy),
    [],
  );
  useEffect(() => {
    if (route.params?.scannerProjectId) setMode('image-to-pdf');
  }, [route.params?.scannerProjectId]);
  const isModeSwitchDisabled = imageExporting || imageToPdfBusy;
  const {
    files,
    isBusy,
    isPicking,
    isMerging,
    error,
    savedFile,
    addFiles,
    moveFile,
    removeFile,
    mergeAndSave,
    resetMerge,
  } = useMergePdf();

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.modeSwitcher}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: mode === 'merge', disabled: isModeSwitchDisabled }}
          disabled={isModeSwitchDisabled}
          onPress={() => setMode('merge')}
          style={[
            styles.modeButton,
            mode === 'merge' && styles.activeModeButton,
            isModeSwitchDisabled && styles.disabledModeButton,
          ]}
        >
          <Text style={[styles.modeLabel, mode === 'merge' && styles.activeModeLabel]}>
            Merge
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: mode === 'split', disabled: isModeSwitchDisabled }}
          disabled={isModeSwitchDisabled}
          onPress={() => setMode('split')}
          style={[
            styles.modeButton,
            mode === 'split' && styles.activeModeButton,
            isModeSwitchDisabled && styles.disabledModeButton,
          ]}
        >
          <Text style={[styles.modeLabel, mode === 'split' && styles.activeModeLabel]}>
            Split
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: mode === 'image', disabled: isModeSwitchDisabled }}
          disabled={isModeSwitchDisabled}
          onPress={() => setMode('image')}
          style={[
            styles.modeButton,
            mode === 'image' && styles.activeModeButton,
            isModeSwitchDisabled && styles.disabledModeButton,
          ]}
        >
          <Text style={[styles.modeLabel, mode === 'image' && styles.activeModeLabel]}>
            PDF → Image
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{
            selected: mode === 'image-to-pdf',
            disabled: isModeSwitchDisabled,
          }}
          disabled={isModeSwitchDisabled}
          onPress={() => setMode('image-to-pdf')}
          style={[
            styles.modeButton,
            mode === 'image-to-pdf' && styles.activeModeButton,
            isModeSwitchDisabled && styles.disabledModeButton,
          ]}
        >
          <Text
            style={[
              styles.modeLabel,
              mode === 'image-to-pdf' && styles.activeModeLabel,
            ]}
          >
            Document Scanner
          </Text>
        </Pressable>
      </View>
      <View
        style={[
          styles.modeContent,
          mode !== 'merge' && styles.hiddenContent,
        ]}
      >
        <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Merge PDFs</Text>
        <Text style={styles.description}>
          Choose at least two PDFs, arrange them in the order you want, and save
          the merged file on your device.
        </Text>
        <View style={styles.privacy}>
          <Text style={styles.privacyText}>
            Files stay on this device. Combined input limit: 50 MB.
          </Text>
        </View>

        <ActionButton
          title={isPicking ? 'Choosing PDFs…' : 'Choose PDF files'}
          onPress={() => void addFiles()}
          disabled={isBusy}
          secondary
        />

        <View style={styles.listHeader}>
          <Text style={styles.listTitle}>Selected files</Text>
          <Text style={styles.fileCount}>{files.length}</Text>
        </View>
        {files.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No PDFs selected yet.</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {files.map((file, index) => (
              <PdfFileRow
                key={file.id}
                file={file}
                index={index}
                count={files.length}
                disabled={isBusy}
                onMove={moveFile}
                onRemove={removeFile}
              />
            ))}
          </View>
        )}

        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {savedFile ? (
          <View style={styles.saved}>
            <Text accessibilityRole="alert" style={styles.success}>
              Saved to My Files
            </Text>
            <Text style={styles.savedName}>{savedFile.name}</Text>
            <View style={styles.savedActions}>
              <View style={styles.savedAction}>
                <ActionButton
                  title="View My Files"
                  onPress={() => navigation.navigate('Files')}
                />
              </View>
              <View style={styles.savedAction}>
                <ActionButton
                  title="Stay here"
                  onPress={resetMerge}
                  secondary
                />
              </View>
            </View>
          </View>
        ) : null}

        {!savedFile ? (
          <ActionButton
            title={isMerging ? 'Merging and saving…' : 'Merge & Save'}
            onPress={() => void mergeAndSave()}
            disabled={isBusy || files.length < 2}
          />
        ) : null}
        {isMerging ? (
          <View style={styles.loading}>
            <ActivityIndicator color="#2457D6" />
            <Text style={styles.loadingText}>Processing PDFs on device…</Text>
          </View>
        ) : null}
        </ScrollView>
      </View>
      <View
        style={[
          styles.modeContent,
          mode !== 'split' && styles.hiddenContent,
        ]}
      >
        <SplitPdfPanel onViewFiles={() => navigation.navigate('Files')} />
      </View>
      <View
        style={[
          styles.modeContent,
          mode !== 'image' && styles.hiddenContent,
        ]}
      >
        <PdfToImagePanel
          onViewFiles={() => navigation.navigate('Files')}
          onBusyChange={handleImageBusyChange}
        />
      </View>
      <View
        style={[
          styles.modeContent,
          mode !== 'image-to-pdf' && styles.hiddenContent,
        ]}
      >
        <ImageToPdfPanel
          onViewFiles={() => navigation.navigate('Files')}
          onBusyChange={handleImageToPdfBusyChange}
          projectId={route.params?.scannerProjectId}
          projectLoadId={route.params?.scannerProjectLoadId}
          onClearProject={() =>
            navigation.setParams({
              scannerProjectId: undefined,
              scannerProjectLoadId: undefined,
            })
          }
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F6F8FC' },
  modeSwitcher: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    padding: 4,
    marginHorizontal: 20,
    marginTop: 10,
    marginBottom: 8,
    borderRadius: 12,
    backgroundColor: '#E8EEFC',
  },
  modeButton: {
    width: '49%',
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
  },
  activeModeButton: { backgroundColor: '#FFFFFF' },
  modeLabel: { color: '#596579', fontSize: 14, fontWeight: '600' },
  activeModeLabel: { color: '#1C3F9B', fontWeight: '700' },
  disabledModeButton: { opacity: 0.6 },
  modeContent: { flex: 1 },
  hiddenContent: { display: 'none' },
  content: { padding: 20, paddingBottom: 36 },
  title: { color: '#17233B', fontSize: 28, fontWeight: '800', marginBottom: 8 },
  description: { color: '#596579', fontSize: 15, lineHeight: 22, marginBottom: 16 },
  privacy: {
    padding: 12,
    backgroundColor: '#E9F4ED',
    borderRadius: 10,
    marginBottom: 18,
  },
  privacyText: { color: '#205C38', fontSize: 13, fontWeight: '600' },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 24,
    marginBottom: 10,
  },
  listTitle: { color: '#17233B', fontSize: 17, fontWeight: '700' },
  fileCount: { color: '#687385', fontSize: 14 },
  empty: {
    minHeight: 84,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginBottom: 20,
  },
  emptyText: { color: '#687385', fontSize: 14 },
  list: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 20,
  },
  error: {
    color: '#9B1C15',
    backgroundColor: '#FCE8E6',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  success: {
    color: '#205C38',
    fontSize: 17,
    fontWeight: '700',
  },
  saved: {
    backgroundColor: '#E9F4ED',
    borderRadius: 12,
    padding: 14,
    marginBottom: 18,
  },
  savedName: { color: '#205C38', fontSize: 13, marginTop: 6 },
  savedActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  savedAction: { flex: 1 },
  loading: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  loadingText: { color: '#596579', fontSize: 13 },
});
