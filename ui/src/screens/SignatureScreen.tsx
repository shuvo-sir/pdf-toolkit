import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import type { PdfInput } from '@pdf-toolkit/shared';
import { ActionButton } from '../components/ActionButton';
import { SignatureCanvas } from '../components/SignatureCanvas';
import type { RootStackScreenProps } from '../navigation/RootNavigator';
import { pickPdfFile } from '../services/documentPicker';
import {
  addSignatureToPdf,
  getPdfPageSizes,
  type PdfPageSize,
} from '../services/pdfSigner';
import { saveMergedBytes } from '../services/localFiles';

const SIGNATURE_WIDTH_RATIO = 0.36;
const SIGNATURE_MAX_WIDTH = 200;
const SIGNATURE_ASPECT_RATIO = 2;
const PAGE_PREVIEW_MAX_SIZE = 360;

interface SignaturePlacement {
  x: number;
  y: number;
}

/** Adds a drawn signature to a selected page of a local PDF. */
export function SignatureScreen({
  navigation,
}: RootStackScreenProps<'Signature'>) {
  const { width: windowWidth } = useWindowDimensions();
  const [file, setFile] = useState<PdfInput | null>(null);
  const [pageSizes, setPageSizes] = useState<PdfPageSize[]>([]);
  const [selectedPage, setSelectedPage] = useState(0);
  const [signatureBase64, setSignatureBase64] = useState<string | null>(null);
  const [placement, setPlacement] = useState<SignaturePlacement | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const pageSize = pageSizes[selectedPage];
  const previewWidth = pageSize
    ? Math.max(
        1,
        Math.min(
          windowWidth - 40,
          PAGE_PREVIEW_MAX_SIZE,
          (PAGE_PREVIEW_MAX_SIZE * pageSize.width) / pageSize.height,
        ),
      )
    : 0;
  const previewHeight = pageSize
    ? (previewWidth * pageSize.height) / pageSize.width
    : 0;
  const signatureWidth = pageSize
    ? Math.min(pageSize.width * SIGNATURE_WIDTH_RATIO, SIGNATURE_MAX_WIDTH)
    : 0;
  const signatureHeight = signatureWidth / SIGNATURE_ASPECT_RATIO;

  async function choosePdf(): Promise<void> {
    setIsPicking(true);
    try {
      const selected = await pickPdfFile();
      if (!selected) return;

      const sizes = await getPdfPageSizes(selected.uri);
      if (sizes.length === 0) throw new Error('The selected PDF has no pages.');
      setFile(selected);
      setPageSizes(sizes);
      setSelectedPage(0);
      setSignatureBase64(null);
      setPlacement(null);
    } catch (reason) {
      showError(reason);
    } finally {
      setIsPicking(false);
    }
  }

  function clearSignature(): void {
    setSignatureBase64(null);
    setPlacement(null);
  }

  function placeSignature(locationX: number, locationY: number): void {
    if (!pageSize || !signatureBase64) return;
    const left = Math.max(
      0,
      Math.min(
        pageSize.width - signatureWidth,
        (locationX / previewWidth) * pageSize.width - signatureWidth / 2,
      ),
    );
    const top = Math.max(
      0,
      Math.min(
        pageSize.height - signatureHeight,
        (locationY / previewHeight) * pageSize.height - signatureHeight / 2,
      ),
    );

    setPlacement({
      x: left,
      y: pageSize.height - top - signatureHeight,
    });
  }

  async function signPdf(): Promise<void> {
    if (!file || !signatureBase64 || !placement || !pageSize || isProcessing) {
      return;
    }

    setIsProcessing(true);
    try {
      const signedBytes = await addSignatureToPdf(
        file.uri,
        signatureBase64,
        selectedPage,
        placement.x,
        placement.y,
        signatureWidth,
        signatureHeight,
      );
      await saveMergedBytes(signedBytes);
      navigation.navigate('MainTabs', { screen: 'Files' });
    } catch (reason) {
      showError(reason);
    } finally {
      setIsProcessing(false);
    }
  }

  function showError(reason: unknown): void {
    Alert.alert(
      'Could not sign PDF',
      reason instanceof Error ? reason.message : 'Please try again.',
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Sign PDF</Text>
        <Text style={styles.description}>
          Draw your signature, choose a page, then tap the page preview to place
          it. The original PDF is left unchanged.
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
              color="#2457D6"
            />
            <Text numberOfLines={2} style={styles.fileName}>
              {file.name}
            </Text>
          </View>
        ) : null}

        {pageSizes.length > 0 ? (
          <>
            <Text style={styles.sectionTitle}>Choose a page</Text>
            <ScrollView
              horizontal
              contentContainerStyle={styles.pageSelector}
              showsHorizontalScrollIndicator={false}
            >
              {pageSizes.map((_, index) => (
                <Pressable
                  key={index}
                  accessibilityRole="button"
                  accessibilityLabel={`Page ${index + 1}`}
                  accessibilityState={{ selected: selectedPage === index }}
                  onPress={() => {
                    setSelectedPage(index);
                    setPlacement(null);
                  }}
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

            <Text style={styles.sectionTitle}>Draw your signature</Text>
            <SignatureCanvas
              onSave={(signature) => {
                setSignatureBase64(signature);
                setPlacement(null);
              }}
              onSignatureChange={clearSignature}
            />
          </>
        ) : null}

        {signatureBase64 && pageSize ? (
          <>
            <Text style={styles.sectionTitle}>Place your signature</Text>
            <Text style={styles.helper}>
              Tap the page to position the signature. The preview shows placement
              on a blank page outline.
            </Text>
            <View style={styles.previewContainer}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Place signature on page ${selectedPage + 1}`}
                onPress={(event) =>
                  placeSignature(
                    event.nativeEvent.locationX,
                    event.nativeEvent.locationY,
                  )
                }
                style={[
                  styles.pagePreview,
                  { width: previewWidth, height: previewHeight },
                ]}
              >
                <Text style={styles.previewPageNumber}>
                  Page {selectedPage + 1}
                </Text>
                {placement ? (
                  <Image
                    pointerEvents="none"
                    source={{ uri: signatureBase64 }}
                    resizeMode="contain"
                    style={[
                      styles.signaturePreview,
                      {
                        left: (placement.x / pageSize.width) * previewWidth,
                        bottom: (placement.y / pageSize.height) * previewHeight,
                        width: (signatureWidth / pageSize.width) * previewWidth,
                        height: (signatureHeight / pageSize.height) * previewHeight,
                      },
                    ]}
                  />
                ) : (
                  <Text style={styles.previewHint}>
                    Tap to place signature
                  </Text>
                )}
              </Pressable>
            </View>
            <ActionButton
              title={isProcessing ? 'Signing PDF…' : 'Sign PDF'}
              onPress={() => void signPdf()}
              disabled={!placement || isProcessing}
            />
            {isProcessing ? (
              <ActivityIndicator
                style={styles.processing}
                color="#2457D6"
              />
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F6F8FC' },
  content: { padding: 20, paddingBottom: 36 },
  title: { color: '#17233B', fontSize: 26, fontWeight: '800', marginBottom: 8 },
  description: {
    color: '#596579',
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
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
  },
  fileName: { flex: 1, color: '#17233B', fontSize: 14, fontWeight: '600' },
  sectionTitle: {
    color: '#17233B',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 24,
    marginBottom: 10,
  },
  pageSelector: { gap: 8, paddingRight: 20 },
  pageButton: {
    minWidth: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
  },
  selectedPageButton: { backgroundColor: '#2457D6' },
  pageButtonText: { color: '#344054', fontSize: 14, fontWeight: '700' },
  selectedPageButtonText: { color: '#FFFFFF' },
  helper: { color: '#687385', fontSize: 13, lineHeight: 19, marginBottom: 12 },
  previewContainer: { alignItems: 'center', marginBottom: 18 },
  pagePreview: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderColor: '#D5DBE6',
    borderWidth: 1,
    borderRadius: 3,
    elevation: 2,
  },
  previewPageNumber: {
    position: 'absolute',
    top: 10,
    color: '#98A2B3',
    fontSize: 11,
  },
  previewHint: { color: '#8792A5', fontSize: 13 },
  signaturePreview: { position: 'absolute' },
  processing: { marginTop: 14 },
});
