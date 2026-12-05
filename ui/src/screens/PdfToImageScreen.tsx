import { useCallback } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PdfToImagePanel } from './PdfToImagePanel';
import type { RootStackScreenProps } from '../navigation/RootNavigator';

/** Hosts the PDF page selection and image export workflow as a stack screen. */
export function PdfToImageScreen({
  navigation,
}: RootStackScreenProps<'PdfToImage'>) {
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
      edges={['left', 'right', 'top', 'bottom']}
    >
      <PdfToImagePanel
        onViewFiles={() => navigation.navigate('MainTabs', { screen: 'Files' })}
        onBusyChange={handleBusyChange}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F8FC' },
});
