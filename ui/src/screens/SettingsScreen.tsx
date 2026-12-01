import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import appConfig from '../../app.json';
import type { RootStackScreenProps } from '../navigation/RootNavigator';

/** Shows app information and a local summary of PDF Toolkit's data practices. */
export function SettingsScreen(_props: RootStackScreenProps<'Settings'>) {
  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['left', 'right', 'bottom']}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heading}>
          <Text style={styles.title}>Settings</Text>
          <Text style={styles.subtitle}>
            App information and how your documents are handled.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeading}>
            <View style={styles.iconBox}>
              <MaterialCommunityIcons
                name="shield-lock-outline"
                size={23}
                color="#2457D6"
              />
            </View>
            <Text style={styles.cardTitle}>Privacy &amp; data</Text>
          </View>
          <Text style={styles.body}>
            PDF Toolkit processes your PDFs and images on this device. You do
            not need an account, and the app does not upload your documents to
            a server.
          </Text>
          <View style={styles.divider} />
          <Text style={styles.body}>
            Files you create stay on your device until you delete them. If you
            choose to share or open a file in another app, that app receives
            the selected file and handles it under its own privacy practices.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeading}>
            <View style={styles.iconBox}>
              <MaterialCommunityIcons
                name="folder-key-outline"
                size={23}
                color="#2457D6"
              />
            </View>
            <Text style={styles.cardTitle}>Permissions</Text>
          </View>
          <Text style={styles.body}>
            You choose documents through the system file picker. Camera access
            is used only when you start a document scan. PDF Toolkit does not
            request broad access to device storage.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.aboutRow}>
            <View style={styles.iconBox}>
              <MaterialCommunityIcons
                name="file-pdf-box"
                size={23}
                color="#2457D6"
              />
            </View>
            <View style={styles.aboutText}>
              <Text style={styles.cardTitle}>PDF Toolkit</Text>
              <Text style={styles.body}>Version {appConfig.expo.version}</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F6F8FC' },
  content: { padding: 18, paddingBottom: 30 },
  heading: { marginBottom: 18 },
  title: { color: '#17233B', fontSize: 27, fontWeight: '800' },
  subtitle: { color: '#687385', fontSize: 14, lineHeight: 20, marginTop: 5 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    marginBottom: 12,
    padding: 16,
  },
  cardHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  iconBox: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF3FF',
    borderRadius: 12,
    marginRight: 12,
  },
  cardTitle: { color: '#17233B', fontSize: 16, fontWeight: '700' },
  body: { color: '#596579', fontSize: 13, lineHeight: 20 },
  divider: { height: 1, backgroundColor: '#E8ECF3', marginVertical: 13 },
  aboutRow: { flexDirection: 'row', alignItems: 'center' },
  aboutText: { flex: 1, gap: 3 },
});
