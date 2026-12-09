import { useCallback } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ImageToPdfPanel } from './ImageToPdfPanel';
import type { RootStackScreenProps } from '../navigation/RootNavigator';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

/** Hosts gallery-based image selection and PDF creation. */
export function ImageToPdfScreen({
  navigation,
}: RootStackScreenProps<'ImageToPdf'>) {
  const { theme } = useSettings();
  const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: getAppThemeColors(theme).background },
  });
  const handleBusyChange = useCallback(
    (isBusy: boolean) => {
      navigation.setOptions({
        headerBackVisible: !isBusy,
        gestureEnabled: !isBusy,
      });
    },
    [navigation],
  );
  const handleTitleChange = useCallback(
    (title: string) => navigation.setOptions({ title }),
    [navigation],
  );

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['left', 'right', 'top', 'bottom']}
    >
      <ImageToPdfPanel
        mode="imageToPdf"
        onViewFiles={() => navigation.navigate('MainTabs', { screen: 'Files' })}
        onTitleChange={handleTitleChange}
        onBusyChange={handleBusyChange}
      />
    </SafeAreaView>
  );
}
