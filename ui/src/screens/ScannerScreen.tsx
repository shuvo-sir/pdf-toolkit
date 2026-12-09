import { useCallback } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ImageToPdfPanel } from './ImageToPdfPanel';
import type { RootStackScreenProps } from '../navigation/RootNavigator';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

/** Hosts the scanner panel as a focused stack screen. */
export function ScannerScreen({
  navigation,
  route,
}: RootStackScreenProps<'Scanner'>) {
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
  const handleInitialScanCancelled = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('MainTabs');
    }
  }, [navigation]);

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['left', 'right', 'top', 'bottom']}
    >
      <ImageToPdfPanel
        mode="scanner"
        onViewFiles={() => navigation.navigate('MainTabs', { screen: 'Files' })}
        onTitleChange={handleTitleChange}
        onInitialScanCancelled={handleInitialScanCancelled}
        onBusyChange={handleBusyChange}
        projectId={route.params?.scannerProjectId}
        projectLoadId={route.params?.scannerProjectLoadId}
        onClearProject={() =>
          navigation.setParams({
            scannerProjectId: undefined,
            scannerProjectLoadId: undefined,
          })
        }
      />
    </SafeAreaView>
  );
}
