import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import { ActionButton } from '../components/ActionButton';
import { PdfPageGrid } from '../components/PdfPageGrid';
import { useSplitPdf } from '../hooks/useSplitPdf';

interface SplitPdfPanelProps {
  onViewFiles: () => void;
}

/** Provides page selection, preview, and private export for one local PDF. */
export function SplitPdfPanel({ onViewFiles }: SplitPdfPanelProps) {
  const split = useSplitPdf();

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Split PDF</Text>
      <Text style={styles.description}>
        Choose pages from a PDF, preview your selection, and save it as a new
        file. Your document stays on this device.
      </Text>

      <ActionButton
        title={split.isPicking ? 'Choosing PDF…' : split.file ? 'Choose another PDF' : 'Choose a PDF'}
        onPress={() => void split.choosePdf()}
        disabled={split.isPicking || split.isExporting}
        secondary
      />

      <View style={styles.listHeader}>
        <Text style={styles.listTitle}>Selected files</Text>
        <Text style={styles.fileCount}>{split.file ? 1 : 0}</Text>
      </View>
      {split.file ? (
        <View style={styles.list}>
          <View style={styles.fileCard}>
            <MaterialCommunityIcons name="file-pdf-box" size={30} color="#DC2626" />
            <View style={styles.fileDetails}>
              <Text numberOfLines={1} style={styles.fileName}>{split.file.name}</Text>
              <Text style={styles.fileMeta}>
                {split.pageCount > 0 ? `${split.pageCount} pages` : 'Reading PDF…'}
                {' · '}{formatSize(split.file.sizeBytes)}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove selected PDF"
              accessibilityState={{ disabled: split.isPicking || split.isExporting }}
              disabled={split.isPicking || split.isExporting}
              onPress={split.reset}
              style={[
                styles.removeButton,
                (split.isPicking || split.isExporting) && styles.disabled,
              ]}
            >
              <MaterialCommunityIcons name="close" size={22} color="#596579" />
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No PDF selected yet.</Text>
        </View>
      )}
      {split.isLoading && split.pageCount === 0 ? (
        <View style={styles.progress}>
          <ActivityIndicator color="#2457D6" />
          <Text style={styles.progressText}>Loading PDF pages…</Text>
        </View>
      ) : null}

      {split.file ? (
        <>
          {split.pageCount > 0 ? (
            <View style={styles.rangeSection}>
              <Text style={styles.sectionTitle}>Select pages</Text>
              <Text style={styles.helpText}>
                Tap thumbnails or enter pages and ranges, for example 1, 3-5.
              </Text>
              <View style={styles.rangeRow}>
                <TextInput
                  accessibilityLabel="Page numbers and ranges"
                  value={split.rangeInput}
                  onChangeText={split.setRangeInput}
                  placeholder="1, 3-5"
                  placeholderTextColor="#8792A5"
                  keyboardType="numbers-and-punctuation"
                  returnKeyType="done"
                  onSubmitEditing={split.addRange}
                  style={styles.rangeInput}
                />
                <View style={styles.rangeButton}>
                  <ActionButton
                    title="Add range"
                    onPress={split.addRange}
                    secondary
                  />
                </View>
              </View>
              {split.rangeFeedback ? (
                <Text
                  accessibilityLiveRegion="polite"
                  style={styles.rangeFeedback}
                >
                  {split.rangeFeedback}
                </Text>
              ) : null}
              {split.rangeError ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {split.rangeError}
                </Text>
              ) : null}

              <View style={styles.selectionHeader}>
                <Text style={styles.selectionCount}>
                  {split.selectedPages.length} of {split.pageCount} selected
                </Text>
                {split.selectedPages.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={split.clearSelection}
                    style={styles.clearButton}
                  >
                    <Text style={styles.clearText}>Clear selection</Text>
                  </Pressable>
                ) : null}
              </View>
              <View style={styles.previewButton}>
                <ActionButton
                  title={
                    split.previewing ? 'Back to pages' : 'Preview selected pages'
                  }
                  onPress={() => {
                    split.setPreviewProgress({
                      done: 0,
                      total: split.selectedPages.length,
                    });
                    split.setPreviewing(!split.previewing);
                  }}
                  disabled={
                    split.selectedPages.length === 0 ||
                    split.isLoading ||
                    !split.viewerReady
                  }
                  secondary
                />
              </View>
            </View>
          ) : null}
          {split.html ? (
            <PdfPageGrid
              html={split.html}
              selectedPages={split.selectedPages}
              previewing={split.previewing}
              onTogglePage={split.togglePage}
              onDocumentLoaded={split.setPageCount}
              onThumbnailProgress={(done, total) => {
                split.setThumbnailProgress({ done, total });
                if (done >= total) split.setLoading(false);
              }}
              onThumbnailError={split.reportThumbnailError}
              onPreviewProgress={(done, total) =>
                split.setPreviewProgress({ done, total })
              }
              onReady={() => {
                split.setViewerReady(true);
                split.setLoading(false);
              }}
              onError={split.reportPreviewError}
            />
          ) : null}
          {split.isLoading && split.pageCount > 0 ? (
            <View style={styles.progress}>
              <ActivityIndicator color="#2457D6" />
              <Text style={styles.progressText}>
                {split.thumbnailProgress.total > 0
                  ? `Loading page thumbnails ${split.thumbnailProgress.done} of ${split.thumbnailProgress.total}…`
                  : 'Preparing PDF pages…'}
              </Text>
            </View>
          ) : null}
          {split.viewerReady ? (
            <Text style={styles.thumbnailStatus}>
              {split.thumbnailProgress.done >= split.pageCount
                ? `All ${split.pageCount} page thumbnails processed.`
                : `${split.thumbnailProgress.done} of ${split.pageCount} thumbnails processed; more load as you scroll.`}
            </Text>
          ) : null}
          {split.previewing && split.previewProgress.total > 0 &&
          split.previewProgress.done < split.previewProgress.total ? (
            <View style={styles.progress}>
              <ActivityIndicator color="#2457D6" />
              <Text style={styles.progressText}>
                Preparing preview {split.previewProgress.done} of {split.previewProgress.total}…
              </Text>
            </View>
          ) : null}
        </>
      ) : null}

      {split.error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {split.error}
        </Text>
      ) : null}
      {split.savedFile ? (
        <View style={styles.saved}>
          <Text style={styles.success}>Saved to My Files</Text>
          <Text numberOfLines={1} style={styles.savedName}>
            {split.savedFile.name}
          </Text>
          <View style={styles.savedActions}>
            <View style={styles.savedAction}>
              <ActionButton title="View My Files" onPress={onViewFiles} />
            </View>
            <View style={styles.savedAction}>
              <ActionButton
                title="Split another"
                onPress={split.reset}
                secondary
              />
            </View>
          </View>
        </View>
      ) : null}
      {split.file ? (
        <View style={styles.exportButton}>
          <ActionButton
            title={
              split.isExporting
                ? `Creating PDF ${split.exportProgress.done}/${split.exportProgress.total}…`
                : 'Export selected pages'
            }
            onPress={() => void split.exportSelection()}
            disabled={
              split.isExporting ||
              split.isLoading ||
              split.selectedPages.length === 0 ||
              Boolean(split.rangeError)
            }
          />
        </View>
      ) : null}
      {split.isExporting ? (
        <View style={styles.progress}>
          <ActivityIndicator color="#2457D6" />
          <Text style={styles.progressText}>Processing PDF on this device…</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

function formatSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 20, paddingBottom: 36 },
  title: { color: '#17233B', fontSize: 28, fontWeight: '800', marginBottom: 8 },
  description: { color: '#596579', fontSize: 15, lineHeight: 22, marginBottom: 16 },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 24,
    marginBottom: 10,
  },
  listTitle: { color: '#17233B', fontSize: 17, fontWeight: '700' },
  fileCount: { color: '#687385', fontSize: 14 },
  list: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
  },
  empty: {
    minHeight: 84,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
  },
  emptyText: { color: '#687385', fontSize: 14 },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
  },
  fileDetails: { flex: 1, marginLeft: 10 },
  fileName: { color: '#17233B', fontSize: 14, fontWeight: '700' },
  fileMeta: { color: '#687385', fontSize: 12, marginTop: 4 },
  removeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  rangeSection: { marginTop: 20 },
  sectionTitle: { color: '#17233B', fontSize: 17, fontWeight: '700' },
  helpText: { color: '#596579', fontSize: 13, lineHeight: 19, marginTop: 5 },
  rangeFeedback: {
    color: '#205C38',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 8,
  },
  rangeRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  rangeInput: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#DDE2EA',
    borderRadius: 12,
    paddingHorizontal: 12,
    color: '#17233B',
    backgroundColor: '#FFFFFF',
  },
  rangeButton: { width: 112 },
  selectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 10,
  },
  selectionCount: { color: '#17233B', fontSize: 14, fontWeight: '700' },
  clearButton: { paddingVertical: 6, paddingHorizontal: 4 },
  clearText: { color: '#2457D6', fontSize: 13, fontWeight: '600' },
  previewButton: { marginBottom: 12 },
  error: {
    color: '#9B1C15',
    backgroundColor: '#FCE8E6',
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
  },
  progress: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  progressText: { color: '#596579', fontSize: 13 },
  thumbnailStatus: {
    color: '#687385',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
  },
  saved: {
    backgroundColor: '#E9F4ED',
    borderRadius: 12,
    padding: 14,
    marginTop: 16,
  },
  success: { color: '#205C38', fontSize: 17, fontWeight: '700' },
  savedName: { color: '#205C38', fontSize: 13, marginTop: 6 },
  savedActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  savedAction: { flex: 1 },
  exportButton: { marginTop: 18 },
});
