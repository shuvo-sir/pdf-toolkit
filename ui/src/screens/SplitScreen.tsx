import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SplitPdfPanel } from './SplitPdfPanel';
import type { RootStackScreenProps } from '../navigation/RootNavigator';

/** Provides page selection and export inside the focused Split PDF route. */
export function SplitScreen({
  navigation,
}: RootStackScreenProps<'Split'>) {
  return (
    <SafeAreaView
      style={styles.screen}
      edges={['left', 'right', 'top', 'bottom']}
    >
      <SplitPdfPanel
        onViewFiles={() => navigation.navigate('MainTabs', { screen: 'Files' })}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F8FC' },
});
