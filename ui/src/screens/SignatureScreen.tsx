import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import type { PdfInput } from '@pdf-toolkit/shared';
import type { SignatureViewRef } from 'react-native-signature-canvas';
import { ActionButton } from '../components/ActionButton';
import { DraggableSignature } from '../components/DraggableSignature';
import type { SignatureOverlayBounds } from '../components/DraggableSignature';
import { SignatureCanvas } from '../components/SignatureCanvas';
import {
  PdfPageGrid,
  type PdfPageGridHandle,
} from '../components/PdfPageGrid';
import type { RootStackScreenProps } from '../navigation/RootNavigator';
import { pickPdfFile } from '../services/documentPicker';
import { readPdfBase64 } from '../services/pdfSplit';
import { buildPdfThumbnailHtml } from '../services/pdfViewer';
import {
  addSignatureToPdf,
  getPdfPageSizes,
  registerPdfPagePreviewRenderer,
  renderPdfPageToBase64,
  type PdfPageSize,
} from '../services/pdfSigner';
import { saveSignedBytes } from '../services/localFiles';

const PAGE_PREVIEW_RENDER_SIZE = 1000;
const PAGE_PREVIEW_PADDING = 24;
const SIGNATURE_WIDTH_RATIO = 0.36;
const SIGNATURE_MAX_WIDTH = 180;

interface PreviewLayout {
  width: number;
  height: number;
}

/** Adds a drawn signature to a selected page of a local PDF. */
export function SignatureScreen({
  navigation,
}: RootStackScreenProps<'Signature'>) {
  const rendererRef = useRef<PdfPageGridHandle>(null);
  const signatureRef = useRef<SignatureViewRef | null>(null);
  const [file, setFile] = useState<PdfInput | null>(null);
  const [selectedUri, setSelectedUri] = useState<string | null>(null);
  const [step, setStep] = useState<'select' | 'place'>('select');
  const [pageSizes, setPageSizes] = useState<PdfPageSize[]>([]);
  const [selectedPage, setSelectedPage] = useState(0);
  const [signatureBase64, setSignatureBase64] = useState<string | null>(null);
  const [signatureBounds, setSignatureBounds] =
    useState<SignatureOverlayBounds | null>(null);
  const [canvasKey, setCanvasKey] = useState(0);
  const [pagePreviewBase64, setPagePreviewBase64] = useState<string | null>(null);
  const [rendererHtml, setRendererHtml] = useState<string | null>(null);
  const [rendererKey, setRendererKey] = useState(0);
  const [rendererReady, setRendererReady] = useState(false);
  const [previewLayout, setPreviewLayout] = useState<PreviewLayout>({
    width: 0,
    height: 0,
  });
  const [outputName, setOutputName] = useState('');
  const [isRenameModalVisible, setIsRenameModalVisible] = useState(false);
  const [isPicking, setIsPicking] = useState(false);
  const [isRenderingPage, setIsRenderingPage] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDraggingSignature, setIsDraggingSignature] = useState(false);

  const pageSize = pageSizes[selectedPage];
  const pageFrame = getPageFrame(pageSize, previewLayout);
  const initialSignatureWidth = pageFrame
    ? Math.min(
        pageFrame.width * SIGNATURE_WIDTH_RATIO,
        SIGNATURE_MAX_WIDTH,
        pageFrame.height * 1.2,
      )
    : 0;
  const canSign = Boolean(
    selectedUri &&
      pageSize &&
      pageFrame &&
      pagePreviewBase64 &&
      signatureBase64 &&
      signatureBounds,
  );

  const handleSignatureBoundsChange = useCallback(
    (bounds: SignatureOverlayBounds) => setSignatureBounds(bounds),
    [],
  );
  const handleSignatureDragStart = useCallback(
    () => setIsDraggingSignature(true),
    [],
  );
  const handleSignatureDragEnd = useCallback(
    () => setIsDraggingSignature(false),
    [],
  );

  useEffect(() => {
    if (step === 'place') {
      console.log(
        'Signature State in Step 2:',
        signatureBase64 ? 'HAS DATA' : 'EMPTY',
      );
    }
  }, [signatureBase64, step]);

  useEffect(() => {
    if (!selectedUri || !rendererHtml) return;
    return registerPdfPagePreviewRenderer(selectedUri, async (pageIndex) => {
      const base64 = await rendererRef.current?.renderPage(
        pageIndex + 1,
        'jpg',
        PAGE_PREVIEW_RENDER_SIZE,
      );
      if (!base64) throw new Error('The PDF renderer is unavailable.');
      return base64;
    });
  }, [selectedUri, rendererHtml]);

  useEffect(() => {
    if (!selectedUri || !rendererHtml || !rendererReady) return;

    let active = true;
    setPagePreviewBase64(null);
    setIsRenderingPage(true);
    void renderPdfPageToBase64(selectedUri, selectedPage)
      .then((preview) => {
        if (active) setPagePreviewBase64(preview);
      })
      .catch((reason: unknown) => {
        if (active) showError(reason);
      })
      .finally(() => {
        if (active) setIsRenderingPage(false);
      });

    return () => {
      active = false;
    };
  }, [selectedUri, rendererHtml, rendererReady, selectedPage]);

  async function choosePdf(): Promise<void> {
    setIsPicking(true);
    try {
      const selected = await pickPdfFile();
      if (!selected) return;

      const sizes = await getPdfPageSizes(selected.uri);
      if (sizes.length === 0) throw new Error('The selected PDF has no pages.');
      const base64Pdf = await readPdfBase64(selected.uri);
      const html = await buildPdfThumbnailHtml(base64Pdf);

      setFile(selected);
      setSelectedUri(selected.uri);
      setStep('select');
      setPageSizes(sizes);
      setSelectedPage(0);
      setSignatureBase64(null);
      setSignatureBounds(null);
      setCanvasKey((current) => current + 1);
      setPagePreviewBase64(null);
      setRendererReady(false);
      setRendererHtml(html);
      setRendererKey((current) => current + 1);
      setIsRenderingPage(true);
    } catch (reason) {
      showError(reason);
    } finally {
      setIsPicking(false);
    }
  }

  function selectPage(pageIndex: number): void {
    setSelectedPage(pageIndex);
    setSignatureBounds(null);
    setPagePreviewBase64(null);
    setIsRenderingPage(true);
  }

  function clearSignature(): void {
    setSignatureBase64(null);
    setSignatureBounds(null);
  }

  function handleSignatureSaved(signature: string | null): void {
    if (!signature) {
      clearSignature();
      return;
    }

    const dataUrl = signature.startsWith('data:image/png;base64,')
      ? signature
      : `data:image/png;base64,${signature}`;
    setSignatureBase64(dataUrl);
    setSignatureBounds(null);
  }

  function clearSignatureFromCanvas(): void {
    signatureRef.current?.clearSignature();
    clearSignature();
  }

  function showError(reason: unknown): void {
    Alert.alert(
      'Could not sign PDF',
      reason instanceof Error ? reason.message : 'Please try again.',
    );
  }

  function handleRendererError(message: string): void {
    setRendererReady(false);
    setRendererHtml(null);
    setPagePreviewBase64(null);
    setIsRenderingPage(false);
    showError(new Error(message));
  }

  function openRenameModal(): void {
    if (!canSign || !file) return;
    const originalBaseName = file.name.replace(/\.pdf$/i, '');
    setOutputName(`signed-${originalBaseName}.pdf`);
    setIsRenameModalVisible(true);
  }

  async function signAndSave(): Promise<void> {
    if (
      !selectedUri ||
      !pageSize ||
      !pageFrame ||
      !signatureBase64 ||
      !signatureBounds ||
      !outputName.trim() ||
      isProcessing
    ) {
      return;
    }

    setIsProcessing(true);
    try {
      const x = (signatureBounds.x / pageFrame.width) * pageSize.width;
      const top = (signatureBounds.y / pageFrame.height) * pageSize.height;
      const width =
        (signatureBounds.width / pageFrame.width) * pageSize.width;
      const height =
        (signatureBounds.height / pageFrame.height) * pageSize.height;
      const y = pageSize.height - top - height;

      const signedBytes = await addSignatureToPdf(
        selectedUri,
        signatureBase64,
        selectedPage,
        x,
        y,
        width,
        height,
      );
      await saveSignedBytes(signedBytes, outputName);
      setIsRenameModalVisible(false);
      navigation.navigate('MainTabs', { screen: 'Files' });
    } catch (reason) {
      showError(reason);
    } finally {
      setIsProcessing(false);
    }
  }

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <View style={styles.screen}>
        <View style={styles.screenHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => navigation.goBack()}
            style={({ pressed }) => [
              styles.screenBackButton,
              pressed && styles.pressed,
            ]}
          >
            <MaterialCommunityIcons
              name="arrow-left"
              size={22}
              color="#2457D6"
            />
          </Pressable>
          <Text style={styles.screenHeaderTitle}>Sign PDF</Text>
          <View style={styles.headerSpacer} />
        </View>

        {step === 'select' ? (
          <View style={styles.selectScreen}>
            <View style={styles.selectHeader}>
              <Text style={styles.instructions}>
                Select a PDF, draw your signature, then place it on the page.
              </Text>
              <ActionButton
                title={isPicking ? 'Choosing PDF…' : 'Select PDF'}
                onPress={() => void choosePdf()}
                disabled={isPicking || isProcessing}
                secondary
              />
              {file ? (
                <View style={styles.fileCard}>
                  <MaterialCommunityIcons
                    name="file-pdf-box"
                    size={25}
                    color="#2457D6"
                  />
                  <Text numberOfLines={1} style={styles.fileName}>
                    {file.name}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.canvasSection}>
              <Text style={[styles.sectionTitle, styles.canvasSectionTitle]}>
                Draw your signature
              </Text>
              <Text style={styles.canvasHint}>
                Use your finger to sign in the box. Tap Clear to start over,
                then Save Signature when you’re happy with it.
              </Text>
              <View style={styles.signatureCanvasFrame}>
                <SignatureCanvas
                  key={canvasKey}
                  ref={signatureRef}
                  onSignatureSaved={handleSignatureSaved}
                />
              </View>
              <View style={styles.signatureActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear signature"
                  onPress={clearSignatureFromCanvas}
                  style={({ pressed }) => [
                    styles.clearSignatureButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.clearSignatureButtonText}>Clear</Text>
                </Pressable>
                <View style={styles.saveSignatureButton}>
                  <ActionButton
                    title="Save Signature"
                    onPress={() => signatureRef.current?.readSignature()}
                  />
                </View>
              </View>
              {signatureBase64 ? (
                <Text style={styles.signatureSavedMessage}>
                  ✅ Signature saved. Tap Next to continue.
                </Text>
              ) : null}
            </View>

            <View style={styles.stepFooter}>
              <ActionButton
                title="Next"
                onPress={() => setStep('place')}
                disabled={!selectedUri || !signatureBase64 || isPicking}
              />
            </View>
          </View>
        ) : (
          <View style={styles.placeScreen}>
          <View style={styles.placeHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to signature drawing"
              onPress={() => {
                setIsDraggingSignature(false);
                setStep('select');
              }}
              style={({ pressed }) => [
                styles.backButton,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name="arrow-left"
                size={21}
                color="#17233B"
              />
              <Text style={styles.backButtonText}>Back</Text>
            </Pressable>
            <Text style={styles.placeTitle}>Place your signature</Text>
          </View>

          <View style={styles.pageSelectorPane}>
            <Text style={styles.sectionTitle}>Select page</Text>
            <ScrollView
              horizontal
              contentContainerStyle={styles.pageSelector}
              showsHorizontalScrollIndicator={false}
              scrollEnabled={!isDraggingSignature}
            >
              {pageSizes.map((_, index) => (
                <Pressable
                  key={index}
                  accessibilityRole="button"
                  accessibilityLabel={`Page ${index + 1}`}
                  accessibilityState={{ selected: selectedPage === index }}
                  disabled={isRenderingPage || isPicking || isProcessing}
                  onPress={() => selectPage(index)}
                  style={[
                    styles.pageButton,
                    selectedPage === index && styles.selectedPageButton,
                  ]}
                >
                  <Text
                    style={[
                      styles.pageButtonText,
                      selectedPage === index && styles.selectedPageButtonText,
                    ]}
                  >
                    {index + 1}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <Text style={styles.gestureHint}>
              Drag with one finger to move; pinch with two fingers to resize.
            </Text>
          </View>

          <View
            style={styles.previewPane}
            onLayout={(event) => {
              const { width, height } = event.nativeEvent.layout;
              setPreviewLayout((current) =>
                current.width === width && current.height === height
                  ? current
                  : { width, height },
              );
            }}
          >
            {pagePreviewBase64 && pageFrame ? (
              <View
                style={[
                  styles.pageFrame,
                  {
                    left: pageFrame.left,
                    top: pageFrame.top,
                    width: pageFrame.width,
                    height: pageFrame.height,
                  },
                ]}
              >
                <Image
                  pointerEvents="none"
                  source={{ uri: pagePreviewBase64 }}
                  resizeMode="stretch"
                  style={StyleSheet.absoluteFill}
                />
                {signatureBase64 ? (
                  <DraggableSignature
                    key={`${selectedUri}-${selectedPage}-${pageFrame.width}-${pageFrame.height}`}
                    signatureBase64={signatureBase64}
                    containerWidth={pageFrame.width}
                    containerHeight={pageFrame.height}
                    initialWidth={initialSignatureWidth}
                    onBoundsChange={handleSignatureBoundsChange}
                    onDragStart={handleSignatureDragStart}
                    onDragEnd={handleSignatureDragEnd}
                  />
                ) : null}
              </View>
            ) : isRenderingPage ? (
              <View style={styles.previewMessage}>
                <ActivityIndicator color="#FFFFFF" />
                <Text style={styles.previewMessageText}>
                  Rendering PDF page…
                </Text>
              </View>
            ) : (
              <View style={styles.previewMessage}>
                <MaterialCommunityIcons
                  name="file-pdf-box"
                  size={42}
                  color="#CBD5E1"
                />
                <Text style={styles.previewMessageText}>
                  Select a PDF to preview its page
                </Text>
              </View>
            )}
            {pageSize ? (
              <View style={styles.pageIndicator}>
                <Text style={styles.pageIndicatorText}>
                  Page {selectedPage + 1} of {pageSizes.length}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.saveFooter}>
            <ActionButton
              title={isProcessing ? 'Signing PDF…' : 'Sign & Save PDF'}
              onPress={openRenameModal}
              disabled={!canSign || isPicking || isRenderingPage || isProcessing}
            />
          </View>
          </View>
        )}
      </View>

      {rendererHtml ? (
        <PdfPageGrid
          key={rendererKey}
          ref={rendererRef}
          html={rendererHtml}
          selectedPages={[selectedPage + 1]}
          previewing={false}
          onTogglePage={() => undefined}
          onDocumentLoaded={() => undefined}
          onThumbnailProgress={() => undefined}
          onThumbnailError={() => undefined}
          onPreviewProgress={() => undefined}
          onReady={() => setRendererReady(true)}
          onError={handleRendererError}
          containerStyle={styles.hiddenRenderer}
        />
      ) : null}

      <Modal
        visible={isRenameModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isProcessing) setIsRenameModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.renameDialog}>
            <Text style={styles.modalTitle}>Save signed PDF</Text>
            <Text style={styles.modalDescription}>
              Choose a name for the signed document.
            </Text>
            <TextInput
              accessibilityLabel="Signed PDF filename"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isProcessing}
              onChangeText={setOutputName}
              onSubmitEditing={() => void signAndSave()}
              returnKeyType="done"
              value={outputName}
              selectTextOnFocus
              style={styles.nameInput}
            />
            <View style={styles.modalActions}>
              <View style={styles.modalAction}>
                <ActionButton
                  title="Cancel"
                  secondary
                  onPress={() => setIsRenameModalVisible(false)}
                  disabled={isProcessing}
                />
              </View>
              <View style={styles.modalAction}>
                <ActionButton
                  title={isProcessing ? 'Saving…' : 'Confirm'}
                  onPress={() => void signAndSave()}
                  disabled={!outputName.trim() || isProcessing}
                />
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function getPageFrame(
  page: PdfPageSize | undefined,
  layout: PreviewLayout,
): { left: number; top: number; width: number; height: number } | null {
  if (!page || layout.width <= 0 || layout.height <= 0) return null;

  const availableWidth = Math.max(1, layout.width - PAGE_PREVIEW_PADDING * 2);
  const availableHeight = Math.max(1, layout.height - PAGE_PREVIEW_PADDING * 2);
  const scale = Math.min(
    availableWidth / page.width,
    availableHeight / page.height,
  );
  const width = page.width * scale;
  const height = page.height * scale;

  return {
    left: (layout.width - width) / 2,
    top: (layout.height - height) / 2,
    width,
    height,
  };
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#1F2937' },
  screen: { flex: 1, minHeight: 0 },
  screenHeader: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#D5DBE6',
  },
  screenBackButton: {
    width: 42,
    height: 42,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  screenHeaderTitle: {
    flex: 1,
    color: '#17233B',
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  headerSpacer: { width: 42 },
  selectScreen: { flex: 1, minHeight: 0, backgroundColor: '#F6F8FC' },
  selectHeader: { padding: 16, backgroundColor: '#F6F8FC' },
  instructions: {
    color: '#475467',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 14,
  },
  canvasSection: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  canvasHint: {
    color: '#687385',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  stepFooter: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: '#F6F8FC',
  },
  signatureCanvasFrame: {
    width: '100%',
    height: 190,
    borderWidth: 2,
    borderColor: '#2457D6',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#F8F9FA',
  },
  signatureActions: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
    marginTop: 12,
  },
  clearSignatureButton: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#2457D6',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  clearSignatureButtonText: {
    color: '#2457D6',
    fontSize: 16,
    fontWeight: '700',
  },
  saveSignatureButton: { flex: 1 },
  signatureSavedMessage: {
    color: '#15803D',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 10,
  },
  placeScreen: { flex: 1, minHeight: 0, backgroundColor: '#F6F8FC' },
  placeHeader: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
  },
  backButton: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 6,
  },
  backButtonText: { color: '#2457D6', fontSize: 14, fontWeight: '700' },
  placeTitle: {
    flex: 1,
    color: '#17233B',
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
    marginRight: 58,
  },
  pageSelectorPane: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    backgroundColor: '#F6F8FC',
  },
  gestureHint: {
    color: '#687385',
    fontSize: 12,
    marginTop: 8,
  },
  previewPane: {
    flex: 1,
    minHeight: 0,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#1F2937',
  },
  pageFrame: { position: 'absolute', overflow: 'hidden' },
  previewMessage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  previewMessageText: { color: '#E2E8F0', fontSize: 14, textAlign: 'center' },
  pageIndicator: {
    position: 'absolute',
    top: 10,
    right: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(15,23,42,0.75)',
    borderRadius: 14,
  },
  pageIndicatorText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  fileCard: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
  },
  fileName: { flex: 1, color: '#17233B', fontSize: 13, fontWeight: '600' },
  sectionTitle: {
    color: '#17233B',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 8,
  },
  canvasSectionTitle: { marginTop: 0 },
  pageSelector: { gap: 8, paddingRight: 16 },
  pageButton: {
    minWidth: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 9,
  },
  selectedPageButton: { backgroundColor: '#2457D6' },
  pageButtonText: { color: '#344054', fontSize: 13, fontWeight: '700' },
  selectedPageButtonText: { color: '#FFFFFF' },
  pressed: { opacity: 0.75 },
  saveFooter: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: '#F6F8FC',
  },
  hiddenRenderer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 1,
    height: 1,
    opacity: 0,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(15,23,42,0.6)',
  },
  renameDialog: {
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
  },
  modalTitle: { color: '#17233B', fontSize: 19, fontWeight: '800' },
  modalDescription: { color: '#687385', fontSize: 14, marginTop: 6 },
  nameInput: {
    minHeight: 48,
    paddingHorizontal: 12,
    marginTop: 18,
    color: '#17233B',
    backgroundColor: '#F6F8FC',
    borderWidth: 1,
    borderColor: '#D5DBE6',
    borderRadius: 10,
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  modalAction: { flex: 1 },
});
