import { Alert, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ActionButton } from '../components/ActionButton';

/** Placeholder route for the PDF to Image tool. */
export function PdfToImageScreen() {
  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right', 'bottom']}>
      <View style={styles.content}>
        <MaterialCommunityIcons
          name="file-image-outline"
          size={48}
          color="#2457D6"
        />
        <Text style={styles.title}>PDF to Image</Text>
        <Text style={styles.description}>
          This tool is coming soon.
        </Text>
        <ActionButton
          title="Coming Soon"
          onPress={() =>
            Alert.alert('Coming Soon', 'PDF to Image is coming soon.')
          }
          secondary
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F8FC' },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  title: {
    color: '#17233B',
    fontSize: 24,
    fontWeight: '800',
    marginTop: 16,
  },
  description: {
    color: '#596579',
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
    marginBottom: 20,
    textAlign: 'center',
  },
});
