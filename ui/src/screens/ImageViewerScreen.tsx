import { useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { RootStackScreenProps } from '../navigation/RootNavigator';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

/** Displays a saved image fitted to the available screen space. */
export function ImageViewerScreen({
  route,
}: RootStackScreenProps<'ImageViewer'>) {
  const { theme } = useSettings();
  const styles = createStyles(theme);
  const { uri, name } = route.params;
  const [error, setError] = useState(false);
  const [showPageName, setShowPageName] = useState(true);
  const scale = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const scaleValue = useRef(1);
  const translation = useRef({ x: 0, y: 0 });
  const gestureStart = useRef({ x: 0, y: 0 });
  const pinchStart = useRef({ distance: 0, scale: 1 });
  const viewport = useRef({ width: 0, height: 0 });
  const gestureWasMultiTouch = useRef(false);
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (event) => {
        gestureStart.current = { ...translation.current };
        const { touches } = event.nativeEvent;
        gestureWasMultiTouch.current = touches.length >= 2;
        if (touches.length >= 2) {
          const [first, second] = touches;
          pinchStart.current = {
            distance: Math.hypot(
              first.pageX - second.pageX,
              first.pageY - second.pageY,
            ),
            scale: scaleValue.current,
          };
        }
      },
      onPanResponderMove: (event, gestureState) => {
        const { touches } = event.nativeEvent;
        if (touches.length >= 2) {
          gestureWasMultiTouch.current = true;
          const [first, second] = touches;
          const distance = Math.hypot(
            first.pageX - second.pageX,
            first.pageY - second.pageY,
          );
          if (pinchStart.current.distance === 0) {
            pinchStart.current = { distance, scale: scaleValue.current };
            return;
          }

          const nextScale = Math.min(
            4,
            Math.max(
              1,
              pinchStart.current.scale *
                (distance / pinchStart.current.distance),
            ),
          );
          scaleValue.current = nextScale;
          scale.setValue(nextScale);
          return;
        }

        pinchStart.current.distance = 0;
        if (scaleValue.current <= 1) return;

        const maxX = (viewport.current.width * (scaleValue.current - 1)) / 2;
        const maxY = (viewport.current.height * (scaleValue.current - 1)) / 2;
        translation.current = {
          x: Math.max(
            -maxX,
            Math.min(maxX, gestureStart.current.x + gestureState.dx),
          ),
          y: Math.max(
            -maxY,
            Math.min(maxY, gestureStart.current.y + gestureState.dy),
          ),
        };
        translateX.setValue(translation.current.x);
        translateY.setValue(translation.current.y);
      },
      onPanResponderRelease: (_event, gestureState) => {
        pinchStart.current.distance = 0;
        if (
          !gestureWasMultiTouch.current &&
          Math.abs(gestureState.dx) < 8 &&
          Math.abs(gestureState.dy) < 8
        ) {
          setShowPageName((visible) => !visible);
        }
        gestureWasMultiTouch.current = false;
        if (scaleValue.current <= 1) {
          scaleValue.current = 1;
          translation.current = { x: 0, y: 0 };
          scale.setValue(1);
          translateX.setValue(0);
          translateY.setValue(0);
        }
      },
      onPanResponderTerminate: () => {
        pinchStart.current.distance = 0;
        gestureWasMultiTouch.current = false;
      },
    }),
  ).current;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      {showPageName && !error ? (
        <View pointerEvents="none" style={styles.pageNameContainer}>
          <Text numberOfLines={1} style={styles.pageName}>
            {name}
          </Text>
        </View>
      ) : null}
      {error ? (
        <View style={styles.error}>
          <MaterialCommunityIcons
            name="image-off-outline"
            size={44}
            color="#B42318"
          />
          <Text style={styles.errorText}>Could not load this image.</Text>
        </View>
      ) : (
        <View
          {...panResponder.panHandlers}
          style={styles.imageContainer}
          onLayout={(event) => {
            viewport.current = {
              width: event.nativeEvent.layout.width,
              height: event.nativeEvent.layout.height,
            };
          }}
        >
          <Animated.Image
            source={{ uri }}
            resizeMode="contain"
            onError={() => setError(true)}
            style={[
              styles.image,
              {
                transform: [
                  { translateX },
                  { translateY },
                  { scale },
                ],
              },
            ]}
            accessibilityLabel={name}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

function createStyles(theme: 'light' | 'dark') {
  const colors = getAppThemeColors(theme);

  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  pageNameContainer: {
    position: 'absolute',
    top: 14,
    left: 24,
    right: 24,
    zIndex: 1,
    alignItems: 'center',
  },
  pageName: {
    maxWidth: '100%',
    overflow: 'hidden',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(23, 35, 59, 0.78)',
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  imageContainer: { flex: 1, overflow: 'hidden' },
  image: { flex: 1, width: '100%' },
  error: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorText: {
    color: colors.secondaryText,
    fontSize: 15,
    textAlign: 'center',
    marginTop: 12,
  },
});
}
