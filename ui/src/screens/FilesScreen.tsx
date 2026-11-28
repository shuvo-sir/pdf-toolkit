import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  deleteSavedFile,
  listSavedFiles,
  openSavedFile,
  shareSavedFiles,
  type SavedFile,
} from '../services/localFiles';
import type { RootTabScreenProps } from '../navigation/RootNavigator';

/** Shows saved merged PDFs and their open, share, and delete actions. */
export function FilesScreen({
  navigation,
}: RootTabScreenProps<'Files'>) {
  const [files, setFiles] = useState<SavedFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedUris, setSelectedUris] = useState<string[]>([]);

  const refreshFiles = useCallback(async (isPullRefresh = false) => {
    if (isPullRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const savedFiles = await listSavedFiles();
      setFiles(savedFiles);
      setSelectedUris((current) =>
        current.filter((uri) => savedFiles.some((file) => file.uri === uri)),
      );
    } catch {
      Alert.alert('Could not load files', 'Please try again.');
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
      showFileError(reason, 'share PDFs');
    }
  };

  const openSelected = async () => {
    const file = selectedFiles[0];
    if (!file || selectedFiles.length !== 1) return;
    try {
      await openSavedFile(file.uri);
      setSelectedUris([]);
    } catch (reason) {
      showFileError(reason, 'open PDF');
    }
  };

  const confirmDeleteSelected = () => {
    const filesToDelete = selectedFiles;
    if (filesToDelete.length === 0) return;

    Alert.alert(
      `Delete ${filesToDelete.length} ${filesToDelete.length === 1 ? 'PDF' : 'PDFs'}?`,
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
                    'Could not delete some PDFs',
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

  return (
    <View style={styles.screen}>
      <View style={styles.heading}>
        <Text style={styles.title}>My Files</Text>
        <Text style={styles.summary}>
          {files.length} {files.length === 1 ? 'file' : 'files'} • {formatSize(totalBytes)} used
        </Text>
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
                name="open-in-new"
                size={22}
                color="#2457D6"
              />
              <Text style={styles.actionLabel}>Open in another app</Text>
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
      ) : files.length === 0 ? (
        <View style={styles.empty}>
          <MaterialCommunityIcons
            name="folder-open-outline"
            size={48}
            color="#8792A5"
          />
          <Text style={styles.emptyText}>
            No PDFs yet. Merge or split a PDF on the Merge tab.
          </Text>
        </View>
      ) : (
        <FlatList
          data={files}
          keyExtractor={(file) => file.uri}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void refreshFiles(true)}
              tintColor="#2457D6"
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
                  : `Open ${item.name}`
              }
              accessibilityState={{ selected: selectedUris.includes(item.uri) }}
              onPress={() => {
                if (selectedFiles.length > 0) {
                  toggleSelection(item);
                  return;
                }
                navigation.navigate('PdfViewer', {
                  uri: item.uri,
                  name: item.name,
                });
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
                <MaterialCommunityIcons
                  name="file-pdf-box"
                  size={38}
                  color="#DC2626"
                />
              )}
              <View style={styles.fileDetails}>
                <Text numberOfLines={1} style={styles.fileName}>
                  {item.name}
                </Text>
                <Text style={styles.fileMetadata}>
                  {formatSize(item.sizeBytes)} •{' '}
                  {new Date(item.modifiedMs).toLocaleString()}
                </Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

/** Formats bytes as a short human-readable size. */
function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F8FC' },
  heading: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 12 },
  title: { color: '#17233B', fontSize: 25, fontWeight: '800' },
  summary: { color: '#687385', fontSize: 13, marginTop: 4 },
  loading: { marginTop: 48 },
  selectionPanel: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 12,
    borderRadius: 12,
  },
  selectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  selectionCount: { flex: 1, color: '#17233B', fontSize: 14, fontWeight: '700' },
  selectionTextButton: { paddingHorizontal: 8, paddingVertical: 5 },
  selectionText: { color: '#2457D6', fontSize: 13, fontWeight: '600' },
  openAnotherButton: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F3F5F9',
    borderRadius: 12,
    marginBottom: 8,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emptyText: { color: '#687385', fontSize: 15, textAlign: 'center', marginTop: 14 },
  list: { paddingHorizontal: 16, paddingBottom: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  selectedRow: { backgroundColor: '#E8EEFF' },
  pressed: { opacity: 0.75 },
  fileDetails: { flex: 1, marginLeft: 12 },
  fileName: { color: '#17233B', fontSize: 14, fontWeight: '700' },
  fileMetadata: { color: '#687385', fontSize: 12, marginTop: 5 },
  actionRow: { flexDirection: 'row', gap: 8 },
  actionButton: {
    flex: 1,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F3F5F9',
    borderRadius: 12,
  },
  actionLabel: { color: '#2457D6', fontSize: 13, fontWeight: '700' },
  deleteLabel: { color: '#DC2626' },
});
