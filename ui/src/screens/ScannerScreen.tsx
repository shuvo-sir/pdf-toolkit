import { useCallback } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ImageToPdfPanel } from './ImageToPdfPanel';
import type { RootStackScreenProps } from '../navigation/RootNavigator';

/** Hosts the scanner panel as a focused stack screen. */
export function ScannerScreen({
  navigation,
  route,
}: RootStackScreenProps<'Scanner'>) {
  const handleBusyChange = useCallback(
    (isBusy: boolean) => {
      navigation.setOptions({
        headerBackVisible: !isBusy,
        gestureEnabled: !isBusy,
      });
    },
    [navigation],
  );

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['left', 'right', 'bottom']}
    >
      <ImageToPdfPanel
        onViewFiles={() => navigation.navigate('MainTabs', { screen: 'Files' })}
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F8FC' },
});
