import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import { ActionButton } from '../components/ActionButton';
import { EmptyState } from '../components/EmptyState';
import { PdfFileRow } from '../components/PdfFileRow';
import { useMergePdf } from '../hooks/useMergePdf';
import type { RootStackScreenProps } from '../navigation/RootNavigator';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

/** Provides the focused PDF merge workflow. */
export function MergeScreen({
  navigation,
}: RootStackScreenProps<'Merge'>) {
  const { theme } = useSettings();
  const colors = getAppThemeColors(theme);
  const styles = createStyles(theme);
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
  const openFiles = () =>
    navigation.navigate('MainTabs', { screen: 'Files' });

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['left', 'right', 'bottom']}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.description}>
          Choose at least two PDFs, arrange them in the order you want, and save
          the merged file on your device.
        </Text>
        <View style={styles.privacy}>
          <MaterialCommunityIcons
            name="shield-check-outline"
            size={21}
            color="#28764A"
          />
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
          <EmptyState
            icon="file-pdf-box"
            title="No PDFs selected yet"
            subtitle="Tap Choose PDF files to add at least two PDFs."
          />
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
                <ActionButton title="View My Files" onPress={openFiles} />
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
        ) : (
          <View style={styles.mergeAction}>
            <ActionButton
              title={isMerging ? 'Merging and saving…' : 'Merge & Save'}
              onPress={() => void mergeAndSave()}
              disabled={isBusy || files.length < 2}
            />
          </View>
        )}
        {isMerging ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.loadingText}>Processing PDFs on device…</Text>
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
  description: { color: colors.secondaryText, fontSize: 15, lineHeight: 22, marginBottom: 16 },
  privacy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    backgroundColor: '#E9F4ED',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D5EBDD',
    marginBottom: 18,
  },
  privacyText: { flex: 1, color: '#205C38', fontSize: 13, fontWeight: '600', lineHeight: 19 },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 24,
    marginBottom: 10,
  },
  listTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  fileCount: { color: colors.secondaryText, fontSize: 14 },
  list: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: theme === 'dark' ? 0 : 0.05,
    shadowRadius: 8,
    elevation: theme === 'dark' ? 0 : 2,
    overflow: 'hidden',
  },
  mergeAction: { marginTop: 20 },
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
  loadingText: { color: colors.secondaryText, fontSize: 13 },
});
}
