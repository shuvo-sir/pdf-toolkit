import { useEffect } from 'react';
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
import { EmptyState } from '../components/EmptyState';
import { PdfPageGrid, type ImageFormat } from '../components/PdfPageGrid';
import { usePdfToImage } from '../hooks/usePdfToImage';

interface PdfToImagePanelProps {
  onViewFiles: () => void;
  onBusyChange: (isBusy: boolean) => void;
}

/** Provides page selection and sequential PNG/JPG export for one local PDF. */
export function PdfToImagePanel({
  onViewFiles,
  onBusyChange,
}: PdfToImagePanelProps) {
  const image = usePdfToImage();

  useEffect(() => {
    onBusyChange(image.isExporting);
  }, [image.isExporting, onBusyChange]);

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.description}>
          Export every page or choose individual pages and ranges. Images are
          saved privately on this device.
        </Text>

        <ActionButton
          title={
            image.isPicking
              ? 'Choosing PDF…'
              : image.file
                ? 'Choose another PDF'
                : 'Choose a PDF'
          }
          onPress={() => void image.choosePdf()}
          disabled={image.isPicking || image.isExporting}
          secondary
        />

        <View style={styles.listHeader}>
          <Text style={styles.listTitle}>Selected files</Text>
          <Text style={styles.fileCount}>{image.file ? 1 : 0}</Text>
        </View>
        {image.file ? (
          <View style={styles.list}>
            <View style={styles.fileCard}>
              <MaterialCommunityIcons
                name="file-pdf-box"
                size={30}
                color="#DC2626"
              />
              <View style={styles.fileDetails}>
                <Text numberOfLines={1} style={styles.fileName}>
                  {image.file.name}
                </Text>
                <Text style={styles.fileMeta}>
                  {image.pageCount > 0
                    ? `${image.pageCount} pages`
                    : 'Reading PDF…'}
                  {' · '}
                  {formatSize(image.file.sizeBytes)}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove selected PDF"
                disabled={image.isPicking || image.isLoading || image.isExporting}
                onPress={image.reset}
                style={styles.removeButton}
              >
                <MaterialCommunityIcons name="close" size={22} color="#596579" />
              </Pressable>
            </View>
          </View>
        ) : (
          <EmptyState
            icon="file-document-outline"
            title="No PDF selected yet"
            subtitle="Tap Choose a PDF to export pages."
          />
        )}

        {image.isLoading ? (
          <View style={styles.progress}>
            <ActivityIndicator color="#2457D6" />
            <Text style={styles.progressText}>Reading PDF pages…</Text>
          </View>
        ) : null}

        {image.file ? (
          <>
            {image.pageCount > 0 ? (
              <>
                <View style={styles.selectionHeader}>
                  <Text style={styles.sectionTitle}>Select pages</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={image.toggleAllPages}
                    disabled={!image.isReady || image.isExporting}
                    style={styles.textButton}
                  >
                    <Text style={styles.textButtonLabel}>
                      {image.selectedPages.length === image.pageCount
                        ? 'Clear all'
                        : 'Select all'}
                    </Text>
                  </Pressable>
                  {image.selectedPages.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={image.clearSelection}
                      disabled={image.isExporting}
                      style={styles.textButton}
                    >
                      <Text style={styles.textButtonLabel}>Clear selection</Text>
                    </Pressable>
                  ) : null}
                </View>
                <Text style={styles.helpText}>
                  Tap page thumbnails or enter pages and ranges, such as 1, 3-5.
                </Text>
                <View style={styles.rangeRow}>
                  <TextInput
                    accessibilityLabel="Image export page numbers and ranges"
                    value={image.rangeInput}
                    onChangeText={image.updateRangeInput}
                    placeholder="1, 3-5"
                    placeholderTextColor="#8792A5"
                    keyboardType="numbers-and-punctuation"
                    returnKeyType="done"
                    onSubmitEditing={image.addPages}
                    editable={!image.isExporting}
                    style={styles.rangeInput}
                  />
                  <View style={styles.rangeButton}>
                    <ActionButton
                      title="Add pages"
                      onPress={image.addPages}
                      disabled={!image.isReady || image.isExporting}
                      secondary
                    />
                  </View>
                </View>
                {image.rangeError ? (
                  <Text accessibilityRole="alert" style={styles.error}>
                    {image.rangeError}
                  </Text>
                ) : null}
                <Text style={styles.selectionCount}>
                  {image.selectedPages.length} of {image.pageCount} pages selected
                </Text>
                <View style={styles.previewButton}>
                  <ActionButton
                    title={
                      image.previewing
                        ? 'Back to pages'
                        : 'Preview selected pages'
                    }
                    onPress={() => {
                      image.setPreviewProgress({
                        done: 0,
                        total: image.selectedPages.length,
                      });
                      image.setPreviewing(!image.previewing);
                    }}
                    disabled={
                      image.selectedPages.length === 0 ||
                      image.isLoading ||
                      !image.isReady
                    }
                    secondary
                  />
                </View>
              </>
            ) : null}
            {image.html ? (
              <PdfPageGrid
                ref={image.rendererRef}
                html={image.html}
                selectedPages={image.selectedPages}
                previewing={image.previewing}
                onTogglePage={image.togglePage}
                onDocumentLoaded={image.setPageCount}
                onThumbnailProgress={(done, total) => {
                  image.setThumbnailProgress({ done, total });
                  if (done >= total) image.setLoading(false);
                }}
                onThumbnailError={image.reportThumbnailError}
                onPreviewProgress={(done, total) =>
                  image.setPreviewProgress({ done, total })
                }
                onReady={() => {
                  image.setViewerReady(true);
                  image.setLoading(false);
                }}
                onError={image.reportError}
              />
            ) : null}
            {image.pageCount > 0 ? (
              <>
                {image.isLoading ? (
                  <View style={styles.progress}>
                    <ActivityIndicator color="#2457D6" />
                    <Text style={styles.progressText}>
                      Preparing page thumbnails…
                    </Text>
                  </View>
                ) : null}
                {image.isReady ? (
                  <Text style={styles.thumbnailStatus}>
                    {image.thumbnailProgress.done >= image.pageCount
                      ? `All ${image.pageCount} page thumbnails processed.`
                      : `${image.thumbnailProgress.done} of ${image.pageCount} thumbnails processed; more load as you scroll.`}
                  </Text>
                ) : null}
                {image.previewing &&
                image.previewProgress.total > 0 &&
                image.previewProgress.done < image.previewProgress.total ? (
                  <View style={styles.progress}>
                    <ActivityIndicator color="#2457D6" />
                    <Text style={styles.progressText}>
                      Preparing preview {image.previewProgress.done} of{' '}
                      {image.previewProgress.total}…
                    </Text>
                  </View>
                ) : null}

                <Text style={[styles.sectionTitle, styles.formatTitle]}>
                  Image format
                </Text>
                <View style={styles.formatRow}>
                  {(['png', 'jpg'] as const).map((format: ImageFormat) => (
                    <Pressable
                      key={format}
                      accessibilityRole="button"
                      accessibilityState={{ selected: image.format === format }}
                      onPress={() => image.updateFormat(format)}
                      disabled={image.isExporting}
                      style={[
                        styles.formatButton,
                        image.format === format && styles.activeFormatButton,
                      ]}
                    >
                      <Text
                        style={[
                          styles.formatLabel,
                          image.format === format && styles.activeFormatLabel,
                        ]}
                      >
                        {format.toUpperCase()}
                      </Text>
                      <Text style={styles.formatHint}>
                        {format === 'png' ? 'Lossless' : 'Smaller files'}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {image.error ? (
                  <Text accessibilityRole="alert" style={styles.error}>
                    {image.error}
                  </Text>
                ) : null}
                {image.savedFiles.length > 0 && !image.isExporting ? (
                  <View style={styles.saved}>
                    <Text style={styles.success}>
                      Saved {image.savedFiles.length}{' '}
                      {image.savedFiles.length === 1 ? 'image' : 'images'} to My
                      Files
                    </Text>
                    <View style={styles.savedActions}>
                      <View style={styles.savedAction}>
                        <ActionButton
                          title="View My Files"
                          onPress={onViewFiles}
                        />
                      </View>
                      <View style={styles.savedAction}>
                        <ActionButton
                          title="Convert another"
                          onPress={image.reset}
                          disabled={image.isExporting}
                          secondary
                        />
                      </View>
                    </View>
                  </View>
                ) : null}
                <View style={styles.exportButton}>
                  <ActionButton
                    title={
                      image.isExporting
                        ? `Saving image ${image.exportProgress.done}/${image.exportProgress.total}…`
                        : `Export ${image.selectedPages.length} ${image.format.toUpperCase()} images`
                    }
                    onPress={() => void image.exportSelection()}
                    disabled={
                      !image.isReady ||
                      image.isExporting ||
                      Boolean(image.rangeError) ||
                      image.selectedPages.length === 0
                    }
                  />
                </View>
                {image.isExporting ? (
                  <View style={styles.progress}>
                    <ActivityIndicator color="#2457D6" />
                    <Text style={styles.progressText}>
                      Rendering one page at a time…
                    </Text>
                  </View>
                ) : null}
              </>
            ) : null}
          </>
        ) : null}
        {image.error && image.pageCount === 0 ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {image.error}
          </Text>
        ) : null}
      </ScrollView>

    </View>
  );
}

function formatSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  content: { padding: 20, paddingTop: 18, paddingBottom: 36 },
  description: {
    color: '#596579',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 16,
  },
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
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8EDF5',
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    overflow: 'hidden',
  },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E8EDF5',
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 7,
    elevation: 2,
    padding: 12,
  },
  fileDetails: { flex: 1, marginLeft: 10 },
  fileName: { color: '#17233B', fontSize: 14, fontWeight: '700' },
  fileMeta: { color: '#687385', fontSize: 12, marginTop: 4 },
  removeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  sectionTitle: { color: '#17233B', fontSize: 17, fontWeight: '700' },
  textButton: { paddingHorizontal: 6, paddingVertical: 5 },
  textButtonLabel: { color: '#2457D6', fontSize: 13, fontWeight: '600' },
  helpText: { color: '#596579', fontSize: 13, lineHeight: 19, marginTop: 5 },
  rangeRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  rangeInput: {
    flex: 1,
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#E8EDF5',
    borderRadius: 14,
    paddingHorizontal: 12,
    color: '#17233B',
    backgroundColor: '#FFFFFF',
  },
  rangeButton: { width: 112 },
  selectionCount: { color: '#687385', fontSize: 13, marginTop: 10 },
  previewButton: { marginTop: 12, marginBottom: 12 },
  thumbnailStatus: {
    color: '#687385',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
  },
  formatTitle: { marginTop: 22 },
  formatRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  formatButton: {
    flex: 1,
    minHeight: 68,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8EDF5',
  },
  activeFormatButton: {
    borderColor: '#2457D6',
    backgroundColor: '#EEF2FF',
    borderWidth: 1.5,
  },
  formatLabel: { color: '#596579', fontSize: 14, fontWeight: '700' },
  activeFormatLabel: { color: '#1C3F9B' },
  formatHint: { color: '#687385', fontSize: 11, marginTop: 3 },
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
  saved: {
    backgroundColor: '#E9F4ED',
    borderRadius: 12,
    padding: 14,
    marginTop: 16,
  },
  success: { color: '#205C38', fontSize: 16, fontWeight: '700' },
  savedActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  savedAction: { flex: 1 },
  exportButton: { marginTop: 20 },
});
