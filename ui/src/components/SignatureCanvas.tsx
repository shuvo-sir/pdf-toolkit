import SignaturePad from 'react-native-signature-canvas';
import { StyleSheet, View } from 'react-native';

interface SignatureCanvasProps {
  onSave: (signatureBase64: string) => void;
  onSignatureChange: () => void;
}

/** Provides a PNG signature pad with clear and save controls. */
export function SignatureCanvas({
  onSave,
  onSignatureChange,
}: SignatureCanvasProps) {
  return (
    <View style={styles.container}>
      <SignaturePad
        autoClear
        backgroundColor="#FFFFFF"
        clearText="Clear"
        confirmText="Save Signature"
        descriptionText="Draw your signature below"
        imageType="image/png"
        onBegin={onSignatureChange}
        onClear={onSignatureChange}
        onError={(error) => console.warn('Signature canvas failed', error)}
        onOK={(signature) => {
          const dataUrl = signature.startsWith('data:image/png;base64,')
            ? signature
            : `data:image/png;base64,${signature}`;
          onSave(dataUrl);
        }}
        style={styles.canvas}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
  },
  canvas: {
    width: '100%',
    aspectRatio: 2,
  },
});
