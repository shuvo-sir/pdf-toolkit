import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  PanResponder,
  StyleSheet,
  View,
} from 'react-native';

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
  const pinchOrigin = useRef({
    distance: 0,
    width: bounds.width,
  });
  const gestureMode = useRef<'drag' | 'resize'>('drag');
  const isDragging = useRef(false);

  const updateBounds = useCallback(
    (next: SignatureOverlayBounds) => {
      boundsRef.current = next;
      setBounds(next);
    },
    [],
  );

  const beginDrag = useCallback(() => {
    if (isDragging.current) return;
    isDragging.current = true;
    onDragStart();
  }, [onDragStart]);

  const endDrag = useCallback(() => {
    if (!isDragging.current) return;
    isDragging.current = false;
    onBoundsChange(boundsRef.current);
    onDragEnd();
  }, [onBoundsChange, onDragEnd]);

  useEffect(() => {
    onBoundsChange(boundsRef.current);
  }, [onBoundsChange]);

  useEffect(() => endDrag, [endDrag]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          beginDrag();
          gestureMode.current = 'drag';
          dragOrigin.current = boundsRef.current;
        },
        onPanResponderStart: (event) => {
          const touches = event.nativeEvent.touches;
          if (touches.length < 2) return;

          gestureMode.current = 'resize';
          dragOrigin.current = boundsRef.current;
          pinchOrigin.current = {
            distance: getTouchDistance(touches[0], touches[1]),
            width: boundsRef.current.width,
          };
        },
        onPanResponderMove: (event, gesture) => {
          const touches = event.nativeEvent.touches;
          if (touches.length >= 2) {
            if (gestureMode.current !== 'resize') {
              gestureMode.current = 'resize';
              dragOrigin.current = boundsRef.current;
              pinchOrigin.current = {
                distance: getTouchDistance(touches[0], touches[1]),
                width: boundsRef.current.width,
              };
              return;
            }

            const origin = dragOrigin.current;
            const startDistance = pinchOrigin.current.distance;
            if (startDistance <= 0) return;

            const aspectRatio = origin.width / origin.height;
            const availableWidth = Math.max(0, containerWidth - origin.x);
            const availableHeight = Math.max(0, containerHeight - origin.y);
            const maximumWidth = Math.min(
              availableWidth,
              availableHeight * aspectRatio,
              containerWidth * MAX_SIGNATURE_WIDTH_RATIO,
            );
            const minimumWidth = Math.min(
              Math.max(MIN_WIDTH, MIN_HEIGHT * aspectRatio),
              maximumWidth,
            );
            const width = clamp(
              pinchOrigin.current.width *
                (getTouchDistance(touches[0], touches[1]) / startDistance),
              minimumWidth,
              maximumWidth,
            );
            updateBounds({
              ...origin,
              width,
              height: width / aspectRatio,
            });
            return;
          }

          if (gestureMode.current === 'drag') {
            const origin = dragOrigin.current;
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
      accessibilityLabel="Move signature with one finger; resize with two fingers"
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
    </View>
  );
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function getTouchDistance(
  first: { pageX: number; pageY: number },
  second: { pageX: number; pageY: number },
): number {
  return Math.hypot(second.pageX - first.pageX, second.pageY - first.pageY);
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
});
