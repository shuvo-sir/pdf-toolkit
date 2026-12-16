import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import type { ComponentProps, ComponentRef } from 'react';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import { ActionButton } from '../components/ActionButton';
import { useImageToPdf } from '../hooks/useImageToPdf';
import type { ImageInput } from '../services/imagePicker';
import { MAX_DOCUMENT_PAGES } from '../services/scannerPageStorage';
import type { ScannerPageSize } from '../services/scannerProjects';

interface ImageToPdfPanelProps {
  mode: 'scanner' | 'imageToPdf';
  onViewFiles: () => void;
  onTitleChange: (title: string) => void;
  onInitialScanCancelled?: () => void;
  onBusyChange: (isBusy: boolean) => void;
  projectId?: string;
  projectLoadId?: number;
  onClearProject?: () => void;
}

const A4_RATIO = 595.28 / 841.89;

/** Reviews scanned or gallery-selected images and saves them as a PDF. */
export function ImageToPdfPanel({
  mode,
  onViewFiles,
  onTitleChange,
  onInitialScanCancelled,
  onBusyChange,
  projectId,
  projectLoadId,
  onClearProject,
}: ImageToPdfPanelProps) {
  const imagePdf = useImageToPdf(projectId, projectLoadId);
  const [isReordering, setIsReordering] = useState(false);
  const [isCompactOrder, setIsCompactOrder] = useState(false);
  const [isReviewing, setIsReviewing] = useState(Boolean(projectId));
  const [isNameDialogVisible, setIsNameDialogVisible] = useState(false);
  const [documentName, setDocumentName] = useState('');
  const hasHandledInitialScannerLaunch = useRef(false);

  useEffect(() => {
    onBusyChange(
      imagePdf.isPicking ||
        imagePdf.isScanning ||
        imagePdf.isExporting ||
        imagePdf.isLoadingProject,
    );
  }, [
    imagePdf.isPicking,
    imagePdf.isScanning,
    imagePdf.isExporting,
    imagePdf.isLoadingProject,
    onBusyChange,
  ]);

  useEffect(() => {
    if (imagePdf.images.length === 0) setIsCompactOrder(false);
  }, [imagePdf.images.length]);

  useEffect(() => {
    if (projectId) setIsReviewing(true);
  }, [projectId, projectLoadId]);

  const beginPdfCreation = () => {
    setDocumentName(`Document ${new Date().toLocaleDateString()}`);
    setIsNameDialogVisible(true);
  };
  const confirmPdfCreation = () => {
    const name = documentName.trim();
    if (!name) return;
    setIsNameDialogVisible(false);
    void imagePdf.createAndSave(name);
  };
  const discardAndGoBack = () => {
    Alert.alert(
      'Discard these pages?',
      'Your unsaved changes and newly added pages will be discarded.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            imagePdf.reset();
            setIsCompactOrder(false);
            setIsReordering(false);
            setIsReviewing(false);
            onClearProject?.();
          },
        },
      ],
    );
  };
  const addMorePages = async () => {
    const addedPages =
      mode === 'scanner'
        ? (await imagePdf.scanDocuments()) === 'scanned'
        : await imagePdf.addImagesFromGallery();
    if (addedPages) setIsReviewing(true);
  };
  const title = isReviewing
    ? 'Review and arrange'
    : mode === 'scanner'
      ? 'Document Scanner'
      : 'Image to PDF';
  const isBusy =
    imagePdf.isPicking ||
    imagePdf.isScanning ||
    imagePdf.isExporting ||
    imagePdf.isLoadingProject;

  useEffect(() => {
    onTitleChange(title);
  }, [onTitleChange, title]);

  useEffect(() => {
    if (mode !== 'scanner' || hasHandledInitialScannerLaunch.current) return;
    hasHandledInitialScannerLaunch.current = true;
    if (projectId) return;
    void imagePdf.scanDocuments().then((result) => {
      if (result === 'scanned') {
        setIsReviewing(true);
      } else if (result === 'cancelled') {
        onInitialScanCancelled?.();
      }
    });
  }, [imagePdf.scanDocuments, mode, onInitialScanCancelled, projectId]);

  const showLockedFilterMessage = () => {
    Alert.alert(
      'Filters are locked',
      'To re-apply filters, remove this page and scan it again.',
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={
          mode === 'imageToPdf' ? styles.content : styles.scannerContent
        }
        scrollEnabled={!isReordering}
      >
        {mode === 'imageToPdf' &&
        imagePdf.images.length === 0 &&
        !imagePdf.savedFile &&
        !imagePdf.isLoadingProject ? (
          <View style={styles.emptyScreen}>
            <View style={styles.imageEmptyIcon}>
              <MaterialCommunityIcons
                name="image-multiple-outline"
                size={38}
                color="#687385"
              />
            </View>
            <Text style={styles.imageEmptyTitle}>No images selected yet</Text>
            <Text style={styles.imageEmptySubtitle}>
              Choose images from your gallery to create a PDF.
            </Text>
            <View style={styles.emptyAddButton}>
              <ActionButton
                title={imagePdf.isPicking ? 'Opening images…' : 'Add Images'}
                onPress={() => void addMorePages()}
                disabled={
                  imagePdf.isPicking ||
                  imagePdf.isExporting ||
                  imagePdf.images.length >= MAX_DOCUMENT_PAGES
                }
              />
            </View>
          </View>
        ) : (
          <>
            {mode === 'scanner' ? <Text style={styles.title}>{title}</Text> : null}
            <Text style={styles.description}>
              {isReviewing
                ? 'Review and arrange your pages. Pinch to zoom, drag to position, and choose a page size for the whole PDF.'
                : 'Scan document pages with your camera. Your pages will open in review when scanning is complete.'}
            </Text>
          </>
        )}

        {imagePdf.notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {imagePdf.notice}
          </Text>
        ) : null}
        {imagePdf.images.length > 0 && isReviewing ? (
          <>
            <Text style={styles.pageSizeLabel}>Page size for this PDF</Text>
            <View style={styles.pageSizeOptions}>
              {(['a4', 'original'] as ScannerPageSize[]).map((size) => (
                <Pressable
                  key={size}
                  accessibilityRole="button"
                  accessibilityState={{ selected: imagePdf.pageSize === size }}
                  onPress={() => imagePdf.choosePageSize(size)}
                  disabled={imagePdf.isExporting}
                  style={[
                    styles.pageSizeOption,
                    imagePdf.pageSize === size && styles.selectedPageSize,
                  ]}
                >
                  <View style={styles.pageSizeOptionHeader}>
                    <MaterialCommunityIcons
                      name={size === 'a4' ? 'file-document-outline' : 'image-outline'}
                      size={19}
                      color={
                        imagePdf.pageSize === size ? '#2457D6' : '#687385'
                      }
                    />
                    <Text
                      style={[
                        styles.pageSizeOptionText,
                        imagePdf.pageSize === size && styles.selectedPageSizeText,
                      ]}
                    >
                      {size === 'a4' ? 'A4' : 'Original'}
                    </Text>
                    {imagePdf.pageSize === size ? (
                      <MaterialCommunityIcons
                        name="check-circle"
                        size={18}
                        color="#2457D6"
                      />
                    ) : null}
                  </View>
                  <Text style={styles.pageSizeDescription}>
                    {size === 'a4' ? 'White A4 pages' : 'Match each image'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionHeading}>
                <Text style={styles.sectionTitle}>
                  {isCompactOrder
                    ? 'Selected pages'
                    : mode === 'scanner'
                      ? 'Selected pages'
                      : 'Selected images'}
                </Text>
                <Text style={styles.count}>{imagePdf.images.length}</Text>
              </View>
              {mode === 'imageToPdf' ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add images"
                  disabled={
                    imagePdf.isPicking ||
                    imagePdf.isExporting ||
                    imagePdf.images.length >= MAX_DOCUMENT_PAGES
                  }
                  onPress={() => void addMorePages()}
                  style={({ pressed }) => [
                    styles.addImagesButton,
                    (imagePdf.isPicking ||
                      imagePdf.isExporting ||
                      imagePdf.images.length >= MAX_DOCUMENT_PAGES) &&
                      styles.footerDisabled,
                    pressed && styles.footerPressed,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="plus"
                    size={17}
                    color="#2457D6"
                  />
                  <Text style={styles.addImagesLabel}>Add Images</Text>
                </Pressable>
              ) : null}
            </View>
            {!isCompactOrder ? (
              <Text style={styles.lockedEditHint}>
                Filters &amp; crops are locked after scanning. To change a
                filter, discard the page and scan again.
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setIsCompactOrder((current) => !current)}
              style={styles.viewModeButton}
            >
              <MaterialCommunityIcons
                name={isCompactOrder ? 'view-grid-outline' : 'sort'}
                size={17}
                color="#2457D6"
              />
              <Text style={styles.viewModeLabel}>
                {isCompactOrder ? 'Back to page previews' : 'Open reorder list'}
              </Text>
            </Pressable>
            {isCompactOrder ? (
              <Text style={styles.reorderHint}>
                Hold a row, then drag it to its new position.
              </Text>
            ) : null}
            {imagePdf.images.map((image, index) => (
              isCompactOrder ? (
                <CompactImageRow
                  key={image.id}
                  image={image}
                  index={index}
                  count={imagePdf.images.length}
                  disabled={imagePdf.isExporting}
                  onMoveTo={imagePdf.moveImageTo}
                  onDragStateChange={setIsReordering}
                  onLockedPagePress={showLockedFilterMessage}
                />
              ) : (
                <ImageReviewCard
                  key={image.id}
                  image={image}
                  index={index}
                  count={imagePdf.images.length}
                  disabled={imagePdf.isExporting}
                  onRotate={imagePdf.rotateImage}
                  onTransform={imagePdf.setImageTransform}
                  onRemove={imagePdf.removeImage}
                  onRequestCompactOrder={() => setIsCompactOrder(true)}
                  onPreviewError={imagePdf.reportPreviewError}
                  selectedPageSize={imagePdf.pageSize}
                  onLockedPagePress={showLockedFilterMessage}
                />
              )
            ))}
          </>
        ) : mode === 'scanner' &&
          isReviewing &&
          imagePdf.images.length === 0 &&
          !imagePdf.savedFile &&
          !imagePdf.isLoadingProject ? (
          <View style={styles.empty}>
            <MaterialCommunityIcons
              name="image-multiple-outline"
              size={42}
              color="#8792A5"
            />
            <Text style={styles.emptyText}>No pages added yet.</Text>
          </View>
        ) : null}

        {imagePdf.isLoadingProject ? (
          <View style={styles.progress}>
            <ActivityIndicator color="#2457D6" />
            <Text style={styles.progressText}>Opening recent document…</Text>
          </View>
        ) : null}

        {imagePdf.error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {imagePdf.error}
          </Text>
        ) : null}
        {imagePdf.savedFile ? (
          <View style={styles.saved}>
            <Text style={styles.success}>Document saved</Text>
            <Text numberOfLines={1} style={styles.savedName}>
              {imagePdf.savedFile.name}
            </Text>
            <View style={styles.savedActions}>
              <View style={styles.savedAction}>
                <ActionButton
                  title="View Recent Documents"
                  onPress={onViewFiles}
                />
              </View>
              <View style={styles.savedAction}>
                <ActionButton
                  title={
                    mode === 'scanner'
                      ? 'Scan Document Again'
                      : 'Choose Images Again'
                  }
                  onPress={() => {
                    imagePdf.reset();
                    setIsCompactOrder(false);
                    setIsReviewing(false);
                    onClearProject?.();
                  }}
                  secondary
                />
              </View>
            </View>
          </View>
        ) : null}

        {mode === 'scanner' && !imagePdf.savedFile ? (
          <View style={styles.reviewFooter}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                disabled:
                  !isReviewing ||
                  (imagePdf.images.length === 0 && !projectId) ||
                  imagePdf.isPicking ||
                  imagePdf.isScanning ||
                  imagePdf.isExporting ||
                  imagePdf.isLoadingProject,
              }}
              disabled={
                !isReviewing ||
                (imagePdf.images.length === 0 && !projectId) ||
                imagePdf.isPicking ||
                imagePdf.isScanning ||
                imagePdf.isExporting ||
                imagePdf.isLoadingProject
              }
              onPress={discardAndGoBack}
              style={({ pressed }) => [
                styles.footerButton,
                styles.footerSecondaryButton,
                (!isReviewing ||
                  (imagePdf.images.length === 0 && !projectId) ||
                  imagePdf.isPicking ||
                  imagePdf.isScanning ||
                  imagePdf.isExporting ||
                  imagePdf.isLoadingProject) &&
                  styles.footerDisabled,
                pressed && styles.footerPressed,
              ]}
            >
              <Text numberOfLines={1} style={styles.footerSecondaryLabel}>
                Discard
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add File"
              accessibilityState={{
                disabled:
                  imagePdf.isLoadingProject ||
                  imagePdf.isPicking ||
                  imagePdf.isScanning ||
                  imagePdf.isExporting ||
                  imagePdf.images.length >= MAX_DOCUMENT_PAGES,
              }}
              disabled={
                imagePdf.isLoadingProject ||
                imagePdf.isPicking ||
                imagePdf.isScanning ||
                imagePdf.isExporting ||
                imagePdf.images.length >= MAX_DOCUMENT_PAGES
              }
              onPress={() => void addMorePages()}
              style={({ pressed }) => [
                styles.footerButton,
                styles.footerSecondaryButton,
                (imagePdf.isPicking ||
                  imagePdf.isScanning ||
                  imagePdf.isExporting ||
                  imagePdf.isLoadingProject ||
                  imagePdf.images.length >= MAX_DOCUMENT_PAGES) &&
                  styles.footerDisabled,
                pressed && styles.footerPressed,
              ]}
            >
              <Text numberOfLines={1} style={styles.footerSecondaryLabel}>
                {imagePdf.isScanning
                  ? 'Scanning…'
                  : imagePdf.isPicking
                    ? 'Opening…'
                    : 'Add File'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                disabled:
                  imagePdf.isPicking ||
                  imagePdf.isScanning ||
                  imagePdf.isExporting ||
                  imagePdf.isLoadingProject ||
                  imagePdf.images.length === 0,
              }}
              disabled={
                imagePdf.isPicking ||
                imagePdf.isScanning ||
                imagePdf.isExporting ||
                imagePdf.isLoadingProject ||
                imagePdf.images.length === 0
              }
              onPress={beginPdfCreation}
              style={({ pressed }) => [
                styles.footerButton,
                styles.footerPrimaryButton,
                (imagePdf.isPicking ||
                  imagePdf.isScanning ||
                  imagePdf.isExporting ||
                  imagePdf.isLoadingProject ||
                  imagePdf.images.length === 0) &&
                  styles.footerDisabled,
                pressed && styles.footerPressed,
              ]}
            >
              <Text numberOfLines={1} style={styles.footerPrimaryLabel}>
                {imagePdf.isSaving
                  ? 'Saving…'
                  : imagePdf.isExporting
                    ? 'Creating…'
                    : 'Create PDF'}
              </Text>
            </Pressable>
          </View>
        ) : null}
        {imagePdf.isExporting ? (
          <View style={styles.progress}>
            <ActivityIndicator color="#2457D6" />
            <Text style={styles.progressText}>
              {imagePdf.isSaving
                ? 'Saving PDF to My Files…'
                : imagePdf.pageSize === 'a4'
                  ? 'Preparing one A4 page per image…'
                  : 'Preparing image-sized pages…'}
            </Text>
          </View>
        ) : null}
      </ScrollView>
      {mode === 'imageToPdf' &&
      imagePdf.images.length > 0 &&
      !imagePdf.savedFile ? (
        <View style={styles.imageActionBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: isBusy }}
            disabled={isBusy}
            onPress={discardAndGoBack}
            style={({ pressed }) => [
              styles.imageDiscardButton,
              isBusy && styles.footerDisabled,
              pressed && !isBusy && styles.footerPressed,
            ]}
          >
            <Text style={styles.imageDiscardLabel}>Discard</Text>
          </Pressable>
          <View style={styles.imageCreateButton}>
            <ActionButton
              title={
                imagePdf.isSaving
                  ? 'Saving…'
                  : imagePdf.isExporting
                    ? 'Creating…'
                    : 'Create PDF'
              }
              onPress={beginPdfCreation}
              disabled={isBusy || imagePdf.images.length === 0}
            />
          </View>
        </View>
      ) : null}
      <Modal
        visible={isNameDialogVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsNameDialogVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.nameDialog}>
            <Text style={styles.dialogTitle}>Name your PDF</Text>
            <TextInput
              accessibilityLabel="PDF name"
              autoFocus
              value={documentName}
              onChangeText={setDocumentName}
              onSubmitEditing={confirmPdfCreation}
              returnKeyType="done"
              style={styles.nameInput}
              placeholder="Document name"
              maxLength={100}
            />
            <View style={styles.dialogActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setIsNameDialogVisible(false)}
                style={styles.dialogButton}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={confirmPdfCreation}
                disabled={!documentName.trim()}
                style={styles.dialogButton}
              >
                <Text style={styles.saveText}>Create PDF</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function ImageReviewCard({
  image,
  index,
  count,
  disabled,
  onRotate,
  onTransform,
  onRemove,
  onRequestCompactOrder,
  onPreviewError,
  selectedPageSize,
  onLockedPagePress,
}: {
  image: ImageInput;
  index: number;
  count: number;
  disabled: boolean;
  onRotate: (id: string) => void;
  onTransform: (
    id: string,
    transform: Pick<ImageInput, 'zoomScale' | 'offsetX' | 'offsetY'>,
  ) => void;
  onRemove: (id: string) => void;
  onRequestCompactOrder: () => void;
  onPreviewError: (name: string) => void;
  selectedPageSize: ScannerPageSize;
  onLockedPagePress: () => void;
}) {
  const [pageSize, setPageSize] = useState({ width: 0, height: 0 });
  const imageRef = useRef(image);
  const pageSizeRef = useRef(pageSize);
  const onTransformRef = useRef(onTransform);
  const pageRef = useRef<ComponentRef<typeof View> | null>(null);
  const pageOrigin = useRef({ x: 0, y: 0 });
  const touchStart = useRef<{
    x: number;
    y: number;
    startedAt: number;
    moved: boolean;
  } | null>(null);
  imageRef.current = image;
  pageSizeRef.current = pageSize;
  onTransformRef.current = onTransform;
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gesture = useRef({
    mode: 'idle' as 'idle' | 'pan' | 'pinch',
    zoomScale: image.zoomScale,
    offsetX: image.offsetX,
    offsetY: image.offsetY,
    startDx: 0,
    startDy: 0,
    pinchDistance: 0,
    pinchCenterX: 0,
    pinchCenterY: 0,
  });
  const updateTransform = (
    zoomScale: number,
    offsetX: number,
    offsetY: number,
  ) => {
    const current = imageRef.current;
    const size = pageSizeRef.current;
    if (size.width <= 0 || size.height <= 0) return;

    const boundedZoomScale = Math.max(0.25, Math.min(4, zoomScale));
    const isCurrentImageSideways =
      current.rotation === 90 || current.rotation === 270;
    const visibleWidth = isCurrentImageSideways ? current.height : current.width;
    const visibleHeight = isCurrentImageSideways ? current.width : current.height;
    const inset = selectedPageSize === 'a4' ? 24 : 0;
    const baseScale = Math.min(
      (size.width - inset) / visibleWidth,
      (size.height - inset) / visibleHeight,
    );
    const displayWidth = visibleWidth * baseScale * boundedZoomScale;
    const displayHeight = visibleHeight * baseScale * boundedZoomScale;
    const maxOffsetX = Math.abs(size.width - displayWidth) / (2 * size.width);
    const maxOffsetY = Math.abs(size.height - displayHeight) / (2 * size.height);

    onTransformRef.current(current.id, {
      zoomScale: boundedZoomScale,
      offsetX: Math.max(-maxOffsetX, Math.min(maxOffsetX, offsetX)),
      offsetY: Math.max(-maxOffsetY, Math.min(maxOffsetY, offsetY)),
    });
  };
  const updateTransformRef = useRef(updateTransform);
  updateTransformRef.current = updateTransform;
  const measurePageOrigin = () => {
    pageRef.current?.measureInWindow((x, y) => {
      pageOrigin.current = { x, y };
    });
  };
  const dragResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: (_event, state) =>
          state.numberActiveTouches >= 2 ||
          imageRef.current.zoomScale > 1.001,
        onMoveShouldSetPanResponder: (_event, state) => {
          if (state.numberActiveTouches >= 2) return true;
          const current = imageRef.current;
          return (
            current.zoomScale > 1.001 ||
            (Math.abs(state.dx) > 8 && Math.abs(state.dx) > Math.abs(state.dy) * 1.3)
          );
        },
        onMoveShouldSetPanResponderCapture: (_event, state) => {
          if (state.numberActiveTouches >= 2) return true;
          const current = imageRef.current;
          return (
            current.zoomScale > 1.001 ||
            (Math.abs(state.dx) > 8 && Math.abs(state.dx) > Math.abs(state.dy) * 1.3)
          );
        },
        onPanResponderGrant: (event, state) => {
          measurePageOrigin();
          const current = imageRef.current;
          const currentGesture = gesture.current;
          currentGesture.mode =
            event.nativeEvent.touches.length >= 2 ? 'pinch' : 'pan';
          currentGesture.zoomScale = current.zoomScale;
          currentGesture.offsetX = current.offsetX;
          currentGesture.offsetY = current.offsetY;
          currentGesture.startDx = state.dx;
          currentGesture.startDy = state.dy;
          const [first, second] = event.nativeEvent.touches;
          if (first && second) {
            currentGesture.pinchDistance = touchDistance(first, second);
            currentGesture.pinchCenterX =
              (first.pageX + second.pageX) / 2 - pageOrigin.current.x;
            currentGesture.pinchCenterY =
              (first.pageY + second.pageY) / 2 - pageOrigin.current.y;
          }
        },
        onPanResponderMove: (event, state) => {
          const currentGesture = gesture.current;
          const currentTouches = event.nativeEvent.touches;
          if (currentTouches.length >= 2) {
            const [first, second] = currentTouches;
            const distance = touchDistance(first, second);
            if (distance <= 0) return;
            if (currentGesture.mode !== 'pinch') {
              const current = imageRef.current;
              currentGesture.mode = 'pinch';
              currentGesture.zoomScale = current.zoomScale;
              currentGesture.offsetX = current.offsetX;
              currentGesture.offsetY = current.offsetY;
              currentGesture.pinchDistance = distance;
              currentGesture.pinchCenterX =
                (first.pageX + second.pageX) / 2 - pageOrigin.current.x;
              currentGesture.pinchCenterY =
                (first.pageY + second.pageY) / 2 - pageOrigin.current.y;
              return;
            }

            const size = pageSizeRef.current;
            const ratio = distance / currentGesture.pinchDistance;
            const centerX =
              (first.pageX + second.pageX) / 2 - pageOrigin.current.x;
            const centerY =
              (first.pageY + second.pageY) / 2 - pageOrigin.current.y;
            const imageCenterX =
              size.width * (0.5 + currentGesture.offsetX);
            const imageCenterY =
              size.height * (0.5 + currentGesture.offsetY);
            updateTransformRef.current(
              currentGesture.zoomScale * ratio,
              currentGesture.offsetX +
                ((1 - ratio) *
                  (currentGesture.pinchCenterX - imageCenterX) +
                  centerX -
                  currentGesture.pinchCenterX) /
                  size.width,
              currentGesture.offsetY +
                ((1 - ratio) *
                  (currentGesture.pinchCenterY - imageCenterY) +
                  centerY -
                  currentGesture.pinchCenterY) /
                  size.height,
            );
            return;
          }

          if (currentGesture.mode !== 'pan') {
            const current = imageRef.current;
            currentGesture.mode = 'pan';
            currentGesture.zoomScale = current.zoomScale;
            currentGesture.offsetX = current.offsetX;
            currentGesture.offsetY = current.offsetY;
            currentGesture.startDx = state.dx;
            currentGesture.startDy = state.dy;
            return;
          }
          const size = pageSizeRef.current;
          if (size.width <= 0 || size.height <= 0) return;
          updateTransformRef.current(
            currentGesture.zoomScale,
            currentGesture.offsetX + (state.dx - currentGesture.startDx) / size.width,
            currentGesture.offsetY + (state.dy - currentGesture.startDy) / size.height,
          );
        },
        onPanResponderRelease: () => {
          gesture.current.mode = 'idle';
        },
        onPanResponderTerminate: () => {
          gesture.current.mode = 'idle';
        },
      }),
    [],
  );
  const beginLongPress = (event: GestureResponderEvent) => {
    measurePageOrigin();
    const [touch] = event.nativeEvent.touches;
    touchStart.current =
      event.nativeEvent.touches.length === 1 && touch
        ? {
            x: touch.pageX,
            y: touch.pageY,
            startedAt: Date.now(),
            moved: false,
          }
        : null;
    if (disabled || count < 2) return;
    if (event.nativeEvent.touches.length >= 2) {
      endLongPress();
      return;
    }
    longPressTimer.current = setTimeout(onRequestCompactOrder, 450);
  };
  const onPageTouchMove = (event: GestureResponderEvent) => {
    const touch = event.nativeEvent.touches[0];
    if (touch && touchStart.current) {
      const deltaX = touch.pageX - touchStart.current.x;
      const deltaY = touch.pageY - touchStart.current.y;
      if (Math.sqrt(deltaX * deltaX + deltaY * deltaY) > 8) {
        touchStart.current.moved = true;
      }
    }
    endLongPress();
  };
  const onPageTouchEnd = () => {
    const start = touchStart.current;
    touchStart.current = null;
    endLongPress();
    if (
      !disabled &&
      start &&
      !start.moved &&
      Date.now() - start.startedAt < 450
    ) {
      onLockedPagePress();
    }
  };
  const endLongPress = () => {
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    longPressTimer.current = null;
  };
  useEffect(
    () => () => {
      if (longPressTimer.current) clearTimeout(longPressTimer.current);
    },
    [],
  );
  const onPageLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setPageSize({ width, height });
    measurePageOrigin();
  };

  const isSideways = image.rotation === 90 || image.rotation === 270;
  const visibleWidth = isSideways ? image.height : image.width;
  const visibleHeight = isSideways ? image.width : image.height;
  const baseScale =
    pageSize.width > 0 && pageSize.height > 0
      ? Math.min(
          (pageSize.width - (selectedPageSize === 'a4' ? 24 : 0)) /
            visibleWidth,
          (pageSize.height - (selectedPageSize === 'a4' ? 24 : 0)) /
            visibleHeight,
        )
      : 0;
  const zoomedScale = baseScale * image.zoomScale;
  const displayWidth = visibleWidth * zoomedScale;
  const displayHeight = visibleHeight * zoomedScale;
  const frameWidth = isSideways ? displayHeight : displayWidth;
  const frameHeight = isSideways ? displayWidth : displayHeight;

  return (
    <View style={styles.card}>
      <Text numberOfLines={1} style={styles.imageName}>
        {index + 1}. {image.name}
      </Text>
      <View
        ref={pageRef}
        style={[
          styles.a4Page,
          {
            aspectRatio:
              selectedPageSize === 'a4'
                ? A4_RATIO
                : visibleWidth / visibleHeight,
            backgroundColor:
              selectedPageSize === 'a4' ? '#FFFFFF' : '#F6F8FC',
            borderWidth: selectedPageSize === 'a4' ? 1 : 0,
          },
        ]}
        onLayout={onPageLayout}
        onTouchStart={beginLongPress}
        onTouchMove={onPageTouchMove}
        onTouchEnd={onPageTouchEnd}
        onTouchCancel={() => {
          touchStart.current = null;
          endLongPress();
        }}
        {...dragResponder.panHandlers}
        accessibilityRole="button"
        accessibilityLabel={`Page ${index + 1} preview`}
        accessibilityHint="Filters are locked after scanning. Touch and hold for the reorder list."
      >
        {baseScale > 0 ? (
          <Image
            source={{ uri: image.uri }}
            resizeMode="stretch"
            onError={() => onPreviewError(image.name)}
            style={[
              styles.previewImage,
              {
                width: frameWidth,
                height: frameHeight,
                left:
                  (pageSize.width - frameWidth) / 2 +
                  image.offsetX * pageSize.width,
                top:
                  (pageSize.height - frameHeight) / 2 +
                  image.offsetY * pageSize.height,
                transform: [{ rotate: `${image.rotation}deg` }],
              },
            ]}
          />
        ) : null}
        <View pointerEvents="none" style={styles.pageBadge}>
          <Text style={styles.pageBadgeLabel}>Page {index + 1}</Text>
        </View>
      </View>
      <Text style={styles.gestureHint}>Pinch to zoom · drag to position</Text>
      <View style={styles.controls}>
        <ControlButton
          label="Rotate image 90 degrees"
          icon="rotate-right"
          disabled={disabled}
          onPress={() => onRotate(image.id)}
        />
        <ControlButton
          label={`Remove ${image.name}`}
          icon="delete-outline"
          destructive
          disabled={disabled}
          onPress={() => onRemove(image.id)}
        />
      </View>
    </View>
  );
}

function CompactImageRow({
  image,
  index,
  count,
  disabled,
  onMoveTo,
  onDragStateChange,
  onLockedPagePress,
}: {
  image: ImageInput;
  index: number;
  count: number;
  disabled: boolean;
  onMoveTo: (id: string, targetIndex: number) => void;
  onDragStateChange: (isDragging: boolean) => void;
  onLockedPagePress: () => void;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const touchStart = useRef<{
    x: number;
    y: number;
    startedAt: number;
    moved: boolean;
  } | null>(null);
  const dragState = useRef({
    imageId: image.id,
    index,
    count,
    onMoveTo,
    onDragStateChange,
    rowHeight: 0,
    timer: null as ReturnType<typeof setTimeout> | null,
    dragging: false,
    startIndex: index,
    lastTarget: index,
  });
  Object.assign(dragState.current, {
    imageId: image.id,
    index,
    count,
    onMoveTo,
    onDragStateChange,
  });
  const finishDrag = useCallback(() => {
    const drag = dragState.current;
    if (drag.timer) clearTimeout(drag.timer);
    drag.timer = null;
    drag.dragging = false;
    setIsDragging(false);
    drag.onDragStateChange(false);
  }, []);
  const dragResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: () => dragState.current.dragging,
        onMoveShouldSetPanResponderCapture: () => dragState.current.dragging,
        onPanResponderGrant: () => {
          dragState.current.startIndex = dragState.current.index;
          dragState.current.lastTarget = dragState.current.index;
        },
        onPanResponderMove: (_event, gesture) => {
          const drag = dragState.current;
          if (!drag.dragging || drag.rowHeight <= 0) return;
          const targetIndex = Math.max(
            0,
            Math.min(
              drag.count - 1,
              drag.startIndex + Math.round(gesture.dy / drag.rowHeight),
            ),
          );
          if (targetIndex !== drag.lastTarget) {
            drag.onMoveTo(drag.imageId, targetIndex);
            drag.lastTarget = targetIndex;
          }
        },
        onPanResponderRelease: finishDrag,
        onPanResponderTerminate: finishDrag,
      }),
    [finishDrag],
  );
  useEffect(
    () => () => {
      if (dragState.current.timer) clearTimeout(dragState.current.timer);
      if (dragState.current.dragging) {
        dragState.current.onDragStateChange(false);
      }
    },
    [],
  );
  const beginDrag = (event: GestureResponderEvent) => {
    touchStart.current = {
      x: event.nativeEvent.pageX,
      y: event.nativeEvent.pageY,
      startedAt: Date.now(),
      moved: false,
    };
    if (disabled || count < 2) return;
    const drag = dragState.current;
    if (drag.timer) clearTimeout(drag.timer);
    drag.startIndex = drag.index;
    drag.lastTarget = drag.index;
    drag.timer = setTimeout(() => {
      drag.dragging = true;
      setIsDragging(true);
      drag.onDragStateChange(true);
    }, 350);
  };
  const moveDrag = (event: GestureResponderEvent) => {
    const start = touchStart.current;
    if (!start) return;
    const deltaX = event.nativeEvent.pageX - start.x;
    const deltaY = event.nativeEvent.pageY - start.y;
    if (Math.sqrt(deltaX * deltaX + deltaY * deltaY) > 8) {
      start.moved = true;
    }
  };
  const endDrag = () => {
    const drag = dragState.current;
    const start = touchStart.current;
    touchStart.current = null;
    const wasDragging = drag.dragging;
    if (drag.timer) clearTimeout(drag.timer);
    drag.timer = null;
    if (drag.dragging) finishDrag();
    if (
      !disabled &&
      !wasDragging &&
      start &&
      !start.moved &&
      Date.now() - start.startedAt < 350
    ) {
      onLockedPagePress();
    }
  };
  const cancelDrag = () => {
    touchStart.current = null;
    const drag = dragState.current;
    if (drag.timer) clearTimeout(drag.timer);
    drag.timer = null;
    if (drag.dragging) finishDrag();
  };

  return (
    <View
      style={[styles.compactRow, isDragging && styles.draggingCard]}
      onLayout={(event) => {
        dragState.current.rowHeight = event.nativeEvent.layout.height;
      }}
      onTouchStart={beginDrag}
      onTouchMove={moveDrag}
      onTouchEnd={endDrag}
      onTouchCancel={cancelDrag}
      {...dragResponder.panHandlers}
    >
      <View
        style={styles.compactThumbnail}
        accessibilityRole="button"
        accessibilityLabel={`Page ${index + 1} thumbnail`}
        accessibilityHint="Filters are locked after scanning."
      >
        <Image source={{ uri: image.uri }} resizeMode="contain" style={styles.thumbnailImage} />
      </View>
      <View style={styles.compactDetails}>
        <Text numberOfLines={1} style={styles.imageName}>
          {index + 1}. {image.name}
        </Text>
        <Text style={styles.compactMetadata}>
          {Math.round(image.zoomScale * 100)}% scale
        </Text>
      </View>
      <MaterialCommunityIcons name="drag-vertical" size={24} color="#596579" />
    </View>
  );
}

function ControlButton({
  label,
  icon,
  disabled,
  destructive = false,
  onPress,
}: {
  label: string;
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  disabled: boolean;
  destructive?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.control, disabled && styles.disabledControl]}
    >
      <MaterialCommunityIcons
        name={icon}
        size={21}
        color={destructive ? '#B3261E' : '#2457D6'}
      />
    </Pressable>
  );
}

function touchDistance(
  first: { pageX: number; pageY: number },
  second: { pageX: number; pageY: number },
): number {
  const deltaX = second.pageX - first.pageX;
  const deltaY = second.pageY - first.pageY;
  return Math.sqrt(deltaX * deltaX + deltaY * deltaY);
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  content: { flexGrow: 1, padding: 20, paddingTop: 18, paddingBottom: 24 },
  scannerContent: { padding: 20, paddingTop: 18, paddingBottom: 36 },
  title: { color: '#17233B', fontSize: 28, fontWeight: '800', marginBottom: 8 },
  description: { color: '#687385', fontSize: 15, lineHeight: 22, marginBottom: 16 },
  emptyScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingBottom: 24,
  },
  imageEmptyIcon: {
    width: 76,
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: 24,
    marginBottom: 18,
  },
  imageEmptyTitle: {
    color: '#17233B',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  imageEmptySubtitle: {
    color: '#687385',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
  },
  emptyAddButton: { width: '100%', maxWidth: 280, marginTop: 24 },
  pageSizeLabel: {
    color: '#17233B',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 18,
    marginBottom: 8,
  },
  pageSizeOptions: { flexDirection: 'row', gap: 12 },
  pageSizeOption: {
    flex: 1,
    minHeight: 82,
    justifyContent: 'center',
    padding: 13,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8EDF5',
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 7,
    elevation: 2,
  },
  selectedPageSize: {
    borderColor: '#2457D6',
    borderWidth: 1.5,
    backgroundColor: '#EEF2FF',
  },
  pageSizeOptionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pageSizeOptionText: { flex: 1, color: '#17233B', fontSize: 14, fontWeight: '700' },
  selectedPageSizeText: { color: '#1C3F9B' },
  pageSizeDescription: { color: '#687385', fontSize: 11, marginTop: 4 },
  notice: {
    color: '#596579',
    backgroundColor: '#EEF1F6',
    borderRadius: 14,
    padding: 12,
    marginTop: 14,
  },
  empty: {
    minHeight: 150,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8EDF5',
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    marginTop: 18,
  },
  emptyText: { color: '#687385', fontSize: 14, marginTop: 10 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 10,
  },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionTitle: { color: '#17233B', fontSize: 17, fontWeight: '700' },
  count: { color: '#687385', fontSize: 14 },
  addImagesButton: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D8E2FF',
    borderRadius: 11,
  },
  addImagesLabel: { color: '#2457D6', fontSize: 12, fontWeight: '700' },
  lockedEditHint: {
    color: '#687385',
    fontSize: 12,
    lineHeight: 17,
    marginTop: -4,
    marginBottom: 10,
  },
  viewModeButton: {
    alignSelf: 'flex-end',
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D8E2FF',
    borderRadius: 12,
    marginBottom: 8,
  },
  viewModeLabel: { color: '#2457D6', fontSize: 13, fontWeight: '700' },
  reorderHint: { color: '#687385', fontSize: 12, marginBottom: 8 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8EDF5',
    padding: 12,
    marginBottom: 14,
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  draggingCard: { borderWidth: 1, borderColor: '#2457D6' },
  compactRow: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8EDF5',
    padding: 10,
    marginBottom: 8,
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  compactThumbnail: {
    width: 48,
    height: 62,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F6F8FC',
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#DDE2EA',
    overflow: 'hidden',
  },
  thumbnailImage: { width: '100%', height: '100%' },
  compactDetails: { flex: 1 },
  compactMetadata: { color: '#687385', fontSize: 12, marginTop: 4 },
  imageName: { color: '#17233B', fontSize: 14, fontWeight: '700', marginBottom: 10 },
  a4Page: {
    width: '100%',
    aspectRatio: A4_RATIO,
    backgroundColor: '#FFFFFF',
    borderColor: '#E8EDF5',
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  pageBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(23,35,59,0.78)',
    borderRadius: 10,
  },
  pageBadgeLabel: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  previewImage: { position: 'absolute' },
  gestureHint: {
    color: '#687385',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 8,
  },
  control: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F5F9',
    borderRadius: 10,
  },
  disabledControl: { opacity: 0.4 },
  error: {
    color: '#9B1C15',
    backgroundColor: '#FCE8E6',
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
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
  reviewFooter: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 18,
  },
  imageActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E8EDF5',
  },
  imageDiscardButton: {
    width: 104,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD3E1',
    borderRadius: 14,
  },
  imageDiscardLabel: { color: '#2457D6', fontSize: 14, fontWeight: '700' },
  imageCreateButton: { flex: 1 },
  footerButton: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 4,
  },
  footerPrimaryButton: {
    backgroundColor: '#2457D6',
    borderColor: '#2457D6',
  },
  footerSecondaryButton: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD3E1',
  },
  footerPrimaryLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  footerSecondaryLabel: {
    color: '#1C3F9B',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  footerDisabled: { opacity: 0.45 },
  footerPressed: { opacity: 0.75 },
  progress: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  progressText: { color: '#596579', fontSize: 13 },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(17, 26, 43, 0.45)',
  },
  nameDialog: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
  },
  dialogTitle: { color: '#17233B', fontSize: 20, fontWeight: '700' },
  nameInput: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#CBD3E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    marginTop: 16,
    color: '#17233B',
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 18,
    marginTop: 18,
  },
  dialogButton: { paddingVertical: 8, paddingHorizontal: 4 },
  cancelText: { color: '#687385', fontWeight: '600' },
  saveText: { color: '#2457D6', fontWeight: '700' },
});
