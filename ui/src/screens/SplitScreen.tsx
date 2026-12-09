import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SplitPdfPanel } from './SplitPdfPanel';
import type { RootStackScreenProps } from '../navigation/RootNavigator';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

/** Provides page selection and export inside the focused Split PDF route. */
export function SplitScreen({
  navigation,
}: RootStackScreenProps<'Split'>) {
  const { theme } = useSettings();
  const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: getAppThemeColors(theme).background },
  });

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
