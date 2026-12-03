import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  PanResponder,
  StyleSheet,
  View,
} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';

export interface SignatureOverlayBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DraggableSignatureProps {
  signatureBase64: string;
  containerWidth: number;
  containerHeight: number;
  initialWidth: number;
  onBoundsChange: (bounds: SignatureOverlayBounds) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}

const RESIZE_HANDLE_SIZE = 18;
const RESIZE_HANDLE_HIT_SLOP = 20;
const DEFAULT_SIGNATURE_WIDTH = 150;
const MIN_WIDTH = 30;
const MIN_HEIGHT = 15;
const MAX_SIGNATURE_WIDTH_RATIO = 0.8;

/** Allows a saved signature to be moved and resized within the PDF page. */
export function DraggableSignature({
  signatureBase64,
  containerWidth,
  containerHeight,
  initialWidth,
  onBoundsChange,
  onDragStart,
  onDragEnd,
}: DraggableSignatureProps) {
  const width = Math.min(
    initialWidth || DEFAULT_SIGNATURE_WIDTH,
    containerWidth,
    containerHeight * 2,
  );
  const height = Math.min(width / 2, containerHeight);
  const [bounds, setBounds] = useState<SignatureOverlayBounds>(() => ({
    x: (containerWidth - width) / 2,
    y: (containerHeight - height) / 2,
    width,
    height,
  }));
  const boundsRef = useRef(bounds);
  const dragOrigin = useRef(bounds);
  const resizeOrigin = useRef({
    width: bounds.width,
    height: bounds.height,
  });
  const gestureMode = useRef<'drag' | 'resize'>('drag');
  const isDragging = useRef(false);

  const updateBounds = useCallback(
    (next: SignatureOverlayBounds) => {
      boundsRef.current = next;
      setBounds(next);
      onBoundsChange(next);
    },
    [onBoundsChange],
  );

  const beginDrag = useCallback(() => {
    if (isDragging.current) return;
    isDragging.current = true;
    onDragStart();
  }, [onDragStart]);

  const endDrag = useCallback(() => {
    if (!isDragging.current) return;
    isDragging.current = false;
    onDragEnd();
  }, [onDragEnd]);

  useEffect(() => {
    onBoundsChange(boundsRef.current);
  }, [onBoundsChange]);

  useEffect(() => endDrag, [endDrag]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: (event) => {
          const { locationX, locationY } = event.nativeEvent;
          const current = boundsRef.current;
          gestureMode.current =
            locationX >=
              current.width - RESIZE_HANDLE_SIZE - RESIZE_HANDLE_HIT_SLOP &&
            locationY >=
              current.height - RESIZE_HANDLE_SIZE - RESIZE_HANDLE_HIT_SLOP
              ? 'resize'
              : 'drag';
          return true;
        },
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          beginDrag();
          dragOrigin.current = boundsRef.current;
          resizeOrigin.current = {
            width: boundsRef.current.width,
            height: boundsRef.current.height,
          };
        },
        onPanResponderMove: (_, gesture) => {
          const origin = dragOrigin.current;
          if (gestureMode.current === 'resize') {
            const initialWidth = resizeOrigin.current.width;
            const initialHeight = resizeOrigin.current.height;
            const availableWidth = Math.max(0, containerWidth - origin.x);
            const availableHeight = Math.max(0, containerHeight - origin.y);
            const maximumWidth = Math.min(
              availableWidth,
              containerWidth * MAX_SIGNATURE_WIDTH_RATIO,
            );
            const width = Math.min(
              Math.max(MIN_WIDTH, initialWidth + gesture.dx),
              maximumWidth,
            );
            const height = Math.min(
              Math.max(MIN_HEIGHT, initialHeight + gesture.dy),
              availableHeight,
            );
            updateBounds({
              ...origin,
              width,
              height,
            });
          } else {
            updateBounds({
              ...origin,
              x: clamp(origin.x + gesture.dx, 0, containerWidth - origin.width),
              y: clamp(origin.y + gesture.dy, 0, containerHeight - origin.height),
            });
          }
        },
        onPanResponderRelease: endDrag,
        onPanResponderTerminate: endDrag,
      }),
    [beginDrag, containerHeight, containerWidth, endDrag, updateBounds],
  );

  return (
    <View
      {...responder.panHandlers}
      accessibilityRole="adjustable"
      accessibilityLabel="Signature position and size"
      style={[
        styles.signatureBox,
        {
          left: bounds.x,
          top: bounds.y,
          width: bounds.width,
          height: bounds.height,
        },
      ]}
    >
      <Image
        pointerEvents="none"
        source={{
          uri: signatureBase64.startsWith('data:image')
            ? signatureBase64
            : `data:image/png;base64,${signatureBase64}`,
        }}
        resizeMode="contain"
        style={styles.signature}
      />
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Resize signature"
        hitSlop={{
          top: RESIZE_HANDLE_HIT_SLOP,
          bottom: RESIZE_HANDLE_HIT_SLOP,
          left: RESIZE_HANDLE_HIT_SLOP,
          right: RESIZE_HANDLE_HIT_SLOP,
        }}
        style={styles.resizeHandle}
      >
        <MaterialCommunityIcons
          name="arrow-bottom-right"
          size={18}
          color="#FFFFFF"
        />
      </View>
    </View>
  );
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

const styles = StyleSheet.create({
  signatureBox: {
    position: 'absolute',
    zIndex: 1,
    elevation: 1,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#2457D6',
    backgroundColor: 'rgba(36, 87, 214, 0.1)',
  },
  signature: { width: '100%', height: '100%' },
  resizeHandle: {
    position: 'absolute',
    right: -9,
    bottom: -9,
    width: RESIZE_HANDLE_SIZE,
    height: RESIZE_HANDLE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2457D6',
    borderRadius: RESIZE_HANDLE_SIZE / 2,
  },
});
