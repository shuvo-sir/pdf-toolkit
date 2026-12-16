import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import {
  deleteSavedFile,
  listSavedFiles,
  openSavedFile,
  shareSavedFile,
  shareSavedFiles,
  type SavedFile,
} from '../services/localFiles';
import {
  listScannerProjects,
  deleteScannerProject,
  type ScannerProjectSummary,
} from '../services/scannerProjects';
import type { RootTabScreenProps } from '../navigation/RootNavigator';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

/** Shows saved PDFs and images with their open, share, and delete actions. */
export function FilesScreen({
  navigation,
}: RootTabScreenProps<'Files'>) {
  const { theme } = useSettings();
  const colors = getAppThemeColors(theme);
  const styles = createStyles(theme);
  const [files, setFiles] = useState<SavedFile[]>([]);
  const [recentDocuments, setRecentDocuments] = useState<ScannerProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedUris, setSelectedUris] = useState<string[]>([]);

  const refreshFiles = useCallback(async (isPullRefresh = false) => {
    if (isPullRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [savedFiles, projects] = await Promise.all([
        listSavedFiles(),
        listScannerProjects(),
      ]);
      setFiles(savedFiles);
      setRecentDocuments(projects);
      setSelectedUris((current) =>
        current.filter((uri) => savedFiles.some((file) => file.uri === uri)),
      );
    } catch (reason) {
      Alert.alert(
        'Could not load files',
        reason instanceof Error ? reason.message : 'Please try again.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshFiles();
    }, [refreshFiles]),
  );

  const showFileError = (reason: unknown, action: string) => {
    const message = reason instanceof Error ? reason.message : 'Please try again.';
    Alert.alert(
      message === 'File not found' ? 'File not found' : `Could not ${action}`,
      message,
    );
  };

  const toggleSelection = (file: SavedFile) => {
    setSelectedUris((current) =>
      current.includes(file.uri)
        ? current.filter((uri) => uri !== file.uri)
        : [...current, file.uri],
    );
  };

  const selectedFiles = files.filter((file) => selectedUris.includes(file.uri));
  const totalBytes = files.reduce((total, file) => total + file.sizeBytes, 0);

  const shareSelected = async () => {
    try {
      await shareSavedFiles(selectedFiles.map((file) => file.uri));
      setSelectedUris([]);
    } catch (reason) {
      showFileError(reason, 'share files');
    }
  };

  const openSelected = async () => {
    const file = selectedFiles[0];
    if (!file || selectedFiles.length !== 1) return;
    try {
      if (file.mimeType === 'application/pdf') {
        await openSavedFile(file.uri);
      } else {
        await shareSavedFile(file.uri);
      }
      setSelectedUris([]);
    } catch (reason) {
      showFileError(reason, file.mimeType === 'application/pdf' ? 'open PDF' : 'share image');
    }
  };

  const confirmDeleteSelected = () => {
    const filesToDelete = selectedFiles;
    if (filesToDelete.length === 0) return;

    Alert.alert(
      `Delete ${filesToDelete.length} ${filesToDelete.length === 1 ? 'file' : 'files'}?`,
      filesToDelete.map((file) => file.name).join('\n'),
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              const failedFiles: SavedFile[] = [];
              try {
                for (const file of filesToDelete) {
                  try {
                    await deleteSavedFile(file.uri);
                  } catch {
                    failedFiles.push(file);
                  }
                }
                setSelectedUris([]);
                await refreshFiles();
                if (failedFiles.length > 0) {
                  Alert.alert(
                    'Could not delete some files',
                    failedFiles.map((file) => file.name).join('\n'),
                  );
                }
              } catch (reason) {
                showFileError(reason, 'delete PDFs');
              }
            })();
          },
        },
      ],
    );
  };

  const confirmDeleteRecentProject = (project: ScannerProjectSummary) => {
    Alert.alert(
      'Delete recent document?',
      `${project.name} and its source pages will be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await deleteScannerProject(project.id);
                await refreshFiles();
              } catch (reason) {
                showFileError(reason, 'delete recent document');
              }
            })();
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.heading}>
        <View style={styles.headingText}>
          <Text style={styles.title}>My Files</Text>
          <Text style={styles.summary}>
            {files.length} {files.length === 1 ? 'file' : 'files'} • {formatSize(totalBytes)} used
          </Text>
          {Platform.OS === 'android' ? (
            <Text style={styles.location}>Saved to Documents/PDFToolkit</Text>
          ) : null}
        </View>
      </View>
      {selectedFiles.length > 0 ? (
        <View style={styles.selectionPanel}>
          <View style={styles.selectionHeader}>
            <Text style={styles.selectionCount}>
              {selectedFiles.length} selected
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                setSelectedUris(
                  selectedFiles.length === files.length
                    ? []
                    : files.map((file) => file.uri),
                )
              }
              style={styles.selectionTextButton}
            >
              <Text style={styles.selectionText}>
                {selectedFiles.length === files.length ? 'Clear all' : 'Select all'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel selection"
              onPress={() => setSelectedUris([])}
              style={styles.selectionTextButton}
            >
              <Text style={styles.selectionText}>Cancel</Text>
            </Pressable>
          </View>
          {selectedFiles.length === 1 ? (
            <Pressable
              accessibilityRole="button"
              style={styles.openAnotherButton}
              onPress={() => void openSelected()}
            >
              <MaterialCommunityIcons
                name={
                  selectedFiles[0].mimeType === 'application/pdf'
                    ? 'open-in-new'
                    : 'share-variant'
                }
                size={22}
                color="#2457D6"
              />
              <Text style={styles.actionLabel}>
                {selectedFiles[0].mimeType === 'application/pdf'
                  ? 'Open in another app'
                  : 'Share image'}
              </Text>
            </Pressable>
          ) : null}
          <View style={styles.actionRow}>
            <Pressable
              accessibilityRole="button"
              style={styles.actionButton}
              onPress={() => void shareSelected()}
            >
              <MaterialCommunityIcons
                name="share-variant"
                size={22}
                color="#2457D6"
              />
              <Text style={styles.actionLabel}>Share</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={styles.actionButton}
              onPress={confirmDeleteSelected}
            >
              <MaterialCommunityIcons
                name="delete"
                size={22}
                color="#DC2626"
              />
              <Text style={[styles.actionLabel, styles.deleteLabel]}>
                Delete
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {loading ? (
        <ActivityIndicator style={styles.loading} size="large" color="#2457D6" />
      ) : files.length === 0 && recentDocuments.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <MaterialCommunityIcons
              name="folder-open-outline"
              size={38}
              color={colors.accent}
            />
          </View>
          <Text style={styles.emptyText}>
            No files yet. Merge or split PDFs, convert PDF pages to images, or
            create a PDF from images.
          </Text>
        </View>
      ) : (
        <FlatList
          data={files}
          keyExtractor={(file) => file.uri}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            recentDocuments.length > 0 ? (
              <View style={styles.recentSection}>
                <Text style={styles.recentTitle}>Recent Documents</Text>
                <Text style={styles.recentDescription}>
                  Reopen a saved scanner project to edit its pages.
                </Text>
                {recentDocuments.map((project) => (
                  <View key={project.id} style={styles.recentRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${project.name}`}
                      onPress={() =>
                        navigation.navigate('Scanner', {
                          scannerProjectId: project.id,
                          scannerProjectLoadId: Date.now(),
                        })
                      }
                      style={({ pressed }) => [
                        styles.recentEdit,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.projectBadge}>
                        <MaterialCommunityIcons
                          name="file-document-edit-outline"
                          size={26}
                          color={colors.accent}
                        />
                      </View>
                      <View style={styles.fileDetails}>
                        <Text numberOfLines={1} style={styles.fileName}>
                          {project.name}
                        </Text>
                        <Text style={styles.fileMetadata}>
                          {project.pageCount} {project.pageCount === 1 ? 'page' : 'pages'}
                        </Text>
                        <Text style={styles.fileDate}>
                          {new Date(project.modifiedMs).toLocaleString()}
                        </Text>
                      </View>
                      <MaterialCommunityIcons
                        name="chevron-right"
                        size={24}
                        color="#8792A5"
                      />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${project.name}`}
                      onPress={() => confirmDeleteRecentProject(project)}
                      style={({ pressed }) => [
                        styles.recentDelete,
                        pressed && styles.pressed,
                      ]}
                    >
                      <MaterialCommunityIcons
                        name="delete-outline"
                        size={22}
                        color="#DC2626"
                      />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : undefined
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void refreshFiles(true)}
              tintColor={colors.accent}
            />
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                selectedFiles.length > 0
                  ? selectedUris.includes(item.uri)
                    ? `Deselect ${item.name}`
                    : `Select ${item.name}`
                  : item.mimeType === 'application/pdf'
                    ? `Open ${item.name}`
                    : `View ${item.name}`
              }
              accessibilityState={{ selected: selectedUris.includes(item.uri) }}
              onPress={() => {
                if (selectedFiles.length > 0) {
                  toggleSelection(item);
                  return;
                }
                if (item.mimeType === 'application/pdf') {
                  navigation.navigate('PdfViewer', {
                    uri: item.uri,
                    name: item.name,
                  });
                } else {
                  navigation.navigate('ImageViewer', {
                    uri: item.uri,
                    name: item.name,
                  });
                }
              }}
              onLongPress={() => toggleSelection(item)}
              style={({ pressed }) => [
                styles.row,
                selectedUris.includes(item.uri) && styles.selectedRow,
                pressed && styles.pressed,
              ]}
            >
              {selectedFiles.length > 0 ? (
                <MaterialCommunityIcons
                  name={
                    selectedUris.includes(item.uri)
                      ? 'checkbox-marked-circle'
                      : 'checkbox-blank-circle-outline'
                  }
                  size={28}
                  color={
                    selectedUris.includes(item.uri) ? '#2457D6' : '#8792A5'
                  }
                />
              ) : (
                <View
                  style={[
                    styles.fileBadge,
                    item.mimeType === 'application/pdf'
                      ? styles.pdfBadge
                      : styles.imageBadge,
                  ]}
                >
                  <MaterialCommunityIcons
                    name={
                      item.mimeType === 'application/pdf'
                        ? 'file-pdf-box'
                        : 'file-image-outline'
                    }
                    size={30}
                    color={item.mimeType === 'application/pdf' ? '#DC2626' : colors.accent}
                  />
                </View>
              )}
              <View style={styles.fileDetails}>
                <Text numberOfLines={1} style={styles.fileName}>
                  {item.name}
                </Text>
                <Text style={styles.fileMetadata}>
                  {formatSize(item.sizeBytes)}
                </Text>
                <Text style={styles.fileDate}>
                  {new Date(item.modifiedMs).toLocaleString()}
                </Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

/** Formats bytes as a short human-readable size. */
function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function createStyles(theme: 'light' | 'dark') {
  const colors = getAppThemeColors(theme);

  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  heading: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headingText: { flex: 1 },
  title: { color: colors.text, fontSize: 28, fontWeight: '800' },
  summary: { color: colors.secondaryText, fontSize: 13, marginTop: 4 },
  location: { color: colors.secondaryText, fontSize: 11, marginLeft: 8 },
  loading: { marginTop: 48 },
  selectionPanel: {
    backgroundColor: colors.surface,
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: theme === 'dark' ? 0 : 0.05,
    shadowRadius: 8,
    elevation: theme === 'dark' ? 0 : 2,
  },
  selectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  selectionCount: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '700' },
  selectionTextButton: { paddingHorizontal: 8, paddingVertical: 5 },
  selectionText: { color: '#2457D6', fontSize: 13, fontWeight: '600' },
  openAnotherButton: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surfaceRaised,
    borderRadius: 12,
    marginBottom: 8,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingBottom: 72,
  },
  emptyIcon: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSurface,
    borderRadius: 28,
    marginBottom: 4,
  },
  emptyText: {
    color: colors.secondaryText,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 14,
  },
  list: { paddingHorizontal: 16, paddingBottom: 124 },
  recentSection: { marginBottom: 12 },
  recentTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  recentDescription: { color: colors.secondaryText, fontSize: 12, marginBottom: 10 },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: theme === 'dark' ? 0 : 0.05,
    shadowRadius: 8,
    elevation: theme === 'dark' ? 0 : 2,
  },
  recentEdit: {
    flex: 1,
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
  },
  recentDelete: {
    width: 48,
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: theme === 'dark' ? 0 : 0.05,
    shadowRadius: 8,
    elevation: theme === 'dark' ? 0 : 2,
  },
  selectedRow: { backgroundColor: colors.accentSurface },
  pressed: { opacity: 0.75 },
  fileBadge: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  pdfBadge: { backgroundColor: '#FEF2F2' },
  imageBadge: { backgroundColor: colors.accentSurface },
  projectBadge: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSurface,
    borderRadius: 13,
  },
  fileDetails: { flex: 1, marginLeft: 12, minWidth: 0 },
  fileName: { color: colors.text, fontSize: 14, fontWeight: '700' },
  fileMetadata: { color: colors.text, fontSize: 12, fontWeight: '600', marginTop: 5 },
  fileDate: { color: colors.secondaryText, fontSize: 11, marginTop: 3 },
  actionRow: { flexDirection: 'row', gap: 8 },
  actionButton: {
    flex: 1,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.surfaceRaised,
    borderRadius: 12,
  },
  actionLabel: { color: '#2457D6', fontSize: 13, fontWeight: '700' },
  deleteLabel: { color: '#DC2626' },
});
}
