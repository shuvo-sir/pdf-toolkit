import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import type { RootTabScreenProps } from '../navigation/RootNavigator';
import { listSavedFiles, type SavedFile } from '../services/localFiles';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

/** Provides scan entry, recent PDFs, and shortcuts to common tools. */
export function HomeScreen({
  navigation,
}: RootTabScreenProps<'Home'>) {
  const { theme } = useSettings();
  const colors = getAppThemeColors(theme);
  const styles = createStyles(theme);
  const [recentPdfs, setRecentPdfs] = useState<SavedFile[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let isFocused = true;
      setIsLoading(true);
      void listSavedFiles()
        .then((files) => {
          if (!isFocused) return;
          setRecentPdfs(
            files
              .filter((file) => file.mimeType === 'application/pdf')
              .sort((left, right) => right.modifiedMs - left.modifiedMs)
              .slice(0, 5),
          );
        })
        .catch((reason: unknown) => {
          if (!isFocused) return;
          Alert.alert(
            'Could not load recent PDFs',
            reason instanceof Error ? reason.message : 'Please try again.',
          );
        })
        .finally(() => {
          if (isFocused) setIsLoading(false);
        });

      return () => {
        isFocused = false;
      };
    }, []),
  );

  const quickTools = [
    {
      title: 'Merge PDFs',
      subtitle: 'Combine files',
      icon: 'file-document-multiple-outline' as const,
      onPress: () => navigation.navigate('Merge'),
    },
    {
      title: 'Compress PDF',
      subtitle: 'Reduce file size',
      icon: 'arrow-collapse-all' as const,
      onPress: () => navigation.navigate('Compress'),
    },
    {
      title: 'Watermark',
      subtitle: 'Mark every page',
      icon: 'watermark' as const,
      onPress: () => navigation.navigate('Watermark'),
    },
    {
      title: 'My Files',
      subtitle: 'Browse files',
      icon: 'folder-outline' as const,
      onPress: () => navigation.navigate('Files'),
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.appName}>PDF Toolkit</Text>
            <Text style={styles.subtitle}>Your documents, in one place</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => navigation.navigate('Settings')}
            style={({ pressed }) => [
              styles.settingsButton,
              pressed && styles.pressedCard,
            ]}
          >
            <MaterialCommunityIcons
              name="cog-outline"
              size={22}
              color={colors.accent}
            />
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('Scanner')}
          style={({ pressed }) => [
            styles.scanCard,
            pressed && styles.pressed,
          ]}
        >
          <View pointerEvents="none" style={styles.scanDecoration} />
          <View style={styles.scanIcon}>
            <MaterialCommunityIcons
              name="camera-outline"
              size={30}
              color="#FFFFFF"
            />
          </View>
          <View style={styles.scanText}>
            <Text style={styles.scanTitle}>Scan Document</Text>
            <Text style={styles.scanDescription}>
              Capture pages and create a PDF
            </Text>
          </View>
          <MaterialCommunityIcons
            name="chevron-right"
            size={24}
            color="#FFFFFF"
          />
        </Pressable>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Files</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('Files')}
            style={styles.seeAllButton}
          >
            <Text style={styles.seeAllText}>See All</Text>
          </Pressable>
        </View>
        {isLoading ? (
          <ActivityIndicator
            style={styles.recentLoading}
            color={colors.accent}
          />
        ) : recentPdfs.length > 0 ? (
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={recentPdfs}
            keyExtractor={(file) => file.uri}
            contentContainerStyle={styles.recentList}
            renderItem={({ item: file }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open ${file.name}`}
                onPress={() =>
                  navigation.navigate('PdfViewer', {
                    uri: file.uri,
                    name: file.name,
                  })
                }
                style={({ pressed }) => [
                  styles.recentCard,
                  pressed && styles.pressedCard,
                ]}
              >
                <View style={styles.pdfBadge}>
                  <MaterialCommunityIcons
                    name="file-pdf-box"
                    size={34}
                    color="#DC2626"
                  />
                </View>
                <Text numberOfLines={1} style={styles.recentName}>
                  {file.name}
                </Text>
                <Text style={styles.recentDate}>
                  {formatSize(file.sizeBytes)}
                </Text>
              </Pressable>
            )}
          />
        ) : (
          <View style={styles.emptyRecent}>
            <MaterialCommunityIcons
              name="file-outline"
              size={26}
              color={colors.mutedText}
            />
            <Text style={styles.emptyRecentText}>No recent files</Text>
          </View>
        )}

        <Text style={[styles.sectionTitle, styles.quickTitle]}>Quick Tools</Text>
        <View style={styles.quickGrid}>
          {quickTools.map((tool) => (
            <Pressable
              key={tool.title}
              accessibilityRole="button"
              onPress={tool.onPress}
              style={({ pressed }) => [
                styles.quickCard,
                pressed && styles.pressedCard,
              ]}
            >
              <MaterialCommunityIcons
                name={tool.icon}
                size={22}
                color={colors.accent}
              />
              <View style={styles.quickText}>
                <Text numberOfLines={1} style={styles.quickLabel}>
                  {tool.title}
                </Text>
                <Text numberOfLines={1} style={styles.quickDescription}>
                  {tool.subtitle}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
        <Text
          style={{
            textAlign: 'center',
            color: colors.mutedText,
            fontSize: 12,
            marginTop: 20,
          }}
        >
          A product by Shuvix
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function createStyles(theme: 'light' | 'dark') {
  const colors = getAppThemeColors(theme);
  const dark = theme === 'dark';

  return StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  scrollView: { flex: 1 },
  content: { padding: 20, paddingBottom: 112 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  settingsButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: 12,
  },
  appName: { color: colors.text, fontSize: 29, fontWeight: '800' },
  subtitle: { color: colors.secondaryText, fontSize: 13, marginTop: 4 },
  scanCard: {
    minHeight: 104,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
    backgroundColor: '#2457D6',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    shadowColor: dark ? '#000000' : '#173A91',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 4,
  },
  scanDecoration: {
    position: 'absolute',
    width: 82,
    height: 82,
    right: 12,
    top: 10,
    borderRadius: 41,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  scanIcon: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 14,
  },
  scanText: { flex: 1, marginHorizontal: 14 },
  scanTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  scanDescription: { color: '#E8EEFC', fontSize: 12, marginTop: 5 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 26,
    marginBottom: 12,
  },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  seeAllButton: { paddingVertical: 6, paddingHorizontal: 4 },
  seeAllText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  recentLoading: { height: 106 },
  recentList: { gap: 12, paddingRight: 20, paddingBottom: 4 },
  pdfBadge: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF2F2',
    borderRadius: 14,
  },
  recentCard: {
    width: 190,
    minHeight: 122,
    justifyContent: 'center',
    padding: 14,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: dark ? 0 : 0.06,
    shadowRadius: 8,
    elevation: dark ? 0 : 2,
  },
  recentName: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 7,
  },
  recentDate: { color: colors.secondaryText, fontSize: 11, marginTop: 4 },
  emptyRecent: {
    minHeight: 106,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    backgroundColor: colors.surface,
    borderRadius: 12,
  },
  emptyRecentText: { color: colors.secondaryText, fontSize: 13 },
  quickTitle: { marginTop: 26, marginBottom: 12 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickCard: {
    width: '48%',
    minHeight: 96,
    flexGrow: 1,
    flexBasis: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: dark ? 0 : 0.05,
    shadowRadius: 7,
    elevation: dark ? 0 : 2,
  },
  quickText: { flex: 1, minWidth: 0 },
  quickLabel: { color: colors.text, fontSize: 13, fontWeight: '700' },
  quickDescription: { color: colors.secondaryText, fontSize: 11, marginTop: 4 },
  pressed: { opacity: 0.88 },
  pressedCard: { backgroundColor: colors.pressed },
});
}
