import { forwardRef } from 'react';
import SignaturePad from 'react-native-signature-canvas';
import type { SignatureViewRef } from 'react-native-signature-canvas';
import { StyleSheet, View } from 'react-native';

interface SignatureCanvasProps {
  onSignatureSaved: (signatureBase64: string | null) => void;
}

/** Provides a PNG signature pad controlled by the parent screen. */
export const SignatureCanvas = forwardRef<
  SignatureViewRef,
  SignatureCanvasProps
>(function SignatureCanvas({ onSignatureSaved }, ref) {
  return (
    <View style={styles.container}>
      <SignaturePad
        ref={ref}
        autoClear={false}
        backgroundColor="#FFFFFF"
        webStyle="
          .m-signature-pad--footer { display: none !important; }
          .m-signature-pad { width: 100%; height: 100%; background-color: transparent; }
          .m-signature-pad--body { width: 100%; height: 100%; background-color: transparent; }
        "
        imageType="image/png"
        onBegin={() => onSignatureSaved(null)}
        onClear={() => onSignatureSaved(null)}
        onEmpty={() => onSignatureSaved(null)}
        onError={(error) => console.warn('Signature canvas failed', error)}
        onOK={(signature) => {
          const dataUrl = signature.startsWith('data:image/png;base64,')
            ? signature
            : `data:image/png;base64,${signature}`;
          onSignatureSaved(dataUrl);
        }}
        style={styles.canvas}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
  },
  canvas: {
    width: '100%',
    height: '100%',
  },
});
