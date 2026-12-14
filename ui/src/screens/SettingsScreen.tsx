import type { ComponentProps, ReactNode } from 'react';
import { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import { useSettings } from '../context/SettingsContext';
import type { AppSettings } from '../context/SettingsContext';
import type { RootStackScreenProps } from '../navigation/RootNavigator';
import { getAppThemeColors } from '../theme';

type SettingsRowProps = {
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  switchValue?: boolean;
  onSwitchChange?: (value: boolean) => void;
  isLast?: boolean;
};

/** Provides grouped app preferences, support links, and app information. */
export function SettingsScreen({
  navigation,
}: RootStackScreenProps<'Settings'>) {
  const [isPageSizeModalVisible, setIsPageSizeModalVisible] = useState(false);
  const [isThemeModalVisible, setIsThemeModalVisible] = useState(false);
  const {
    hapticsEnabled,
    autoCleanupEnabled,
    defaultPageSize,
    theme,
    updateSetting,
  } = useSettings();
  const styles = createStyles(theme);

  const persistSetting = <Key extends keyof AppSettings,>(
    key: Key,
    value: AppSettings[Key],
  ) => {
    void updateSetting(key, value).catch((error: unknown) => {
      Alert.alert(
        'Could not save setting',
        error instanceof Error ? error.message : 'Please try again.',
      );
    });
  };

  const openLink = (url: string) => {
    void Linking.openURL(url).catch((error: unknown) => {
      Alert.alert(
        'Unable to open link',
        error instanceof Error ? error.message : 'Please try again.',
      );
    });
  };

  const clearCache = async () => {
    try {
      const cacheDirectory = FileSystem.cacheDirectory;
      if (!cacheDirectory) throw new Error('Cache storage is unavailable.');

      const cachedEntries = await FileSystem.readDirectoryAsync(cacheDirectory);
      for (const entry of cachedEntries) {
        await FileSystem.deleteAsync(`${cacheDirectory}${entry}`, {
          idempotent: true,
        });
      }
      Alert.alert('Cache cleared successfully!');
    } catch (error) {
      Alert.alert(
        'Unable to clear cache',
        error instanceof Error ? error.message : 'Please try again.',
      );
    }
  };

  const selectTheme = () => {
    setIsThemeModalVisible(true);
  };

  const chooseTheme = (nextTheme: AppSettings['theme']) => {
    persistSetting('theme', nextTheme);
    setIsThemeModalVisible(false);
  };

  const selectPageSize = () => {
    setIsPageSizeModalVisible(true);
  };

  const choosePageSize = (pageSize: AppSettings['defaultPageSize']) => {
    persistSetting('defaultPageSize', pageSize);
    setIsPageSizeModalVisible(false);
  };

  const updateHaptics = (enabled: boolean) => {
    if (enabled) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
        (error: unknown) => {
          console.error('Could not provide haptic feedback.', error);
        },
      );
    }
    persistSetting('hapticsEnabled', enabled);
  };

  const rateApp = () => {
    void Linking.openURL('market://details?id=com.shuvix.pdftoolkit').catch(
      () =>
        openLink(
          'https://play.google.com/store/apps/details?id=com.shuvix.pdftoolkit',
        ),
    );
  };

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <MaterialCommunityIcons name="arrow-left" size={23} color="#17233B" />
        </Pressable>
        <Text style={styles.headerTitle}>Settings</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <SettingsSection title="General">
          <SettingsRow
            icon="file-document-outline"
            title="Default Page Size"
            subtitle={
              defaultPageSize === 'A4'
                ? 'Standard · 210 × 297 mm'
                : 'Keep each image dimensions'
            }
            value={defaultPageSize}
            onPress={selectPageSize}
          />
          <SettingsRow
            icon="theme-light-dark"
            title="App Theme"
            subtitle={theme === 'dark' ? 'Dark' : 'Light'}
            onPress={selectTheme}
          />
          <SettingsRow
            icon="vibrate"
            title="Haptic Feedback"
            switchValue={hapticsEnabled}
            onSwitchChange={updateHaptics}
            isLast
          />
        </SettingsSection>

        <SettingsSection title="Storage & Privacy">
          <SettingsRow
            icon="broom"
            title="Clear Cache"
            subtitle="Removes temporary files"
            onPress={clearCache}
          />
          <SettingsRow
            icon="autorenew"
            title="Auto-Cleanup"
            subtitle="Delete files older than 30 days"
            switchValue={autoCleanupEnabled}
            onSwitchChange={(enabled) =>
              persistSetting('autoCleanupEnabled', enabled)
            }
          />
          <SettingsRow
            icon="shield-lock-outline"
            title="Privacy Policy"
            onPress={() =>
              openLink(
                'https://shuvo-sir.github.io/pdf-toolkit/privacy-policy.html',
              )
            }
            isLast
          />
        </SettingsSection>

        <SettingsSection title="Support">
          <SettingsRow
            icon="star-outline"
            title="Rate the App"
            onPress={rateApp}
          />
          <SettingsRow
            icon="share-variant-outline"
            title="Share the App"
            onPress={() => {
              void Share.share({
                message:
                  'Check out PDF Toolkit! The best offline PDF scanner and editor. Download it here: https://play.google.com/store/apps/details?id=com.shuvix.pdftoolkit',
              }).catch((error: unknown) => {
                Alert.alert(
                  'Unable to share app',
                  error instanceof Error ? error.message : 'Please try again.',
                );
              });
            }}
          />
          <SettingsRow
            icon="email-outline"
            title="Contact Support"
            onPress={() =>
              openLink(
                'mailto:pdftoolkit.support@gmail.com?subject=PDF%20Toolkit%20Support',
              )
            }
            isLast
          />
        </SettingsSection>

        <SettingsSection title="About">
          <SettingsRow
            icon="information-outline"
            title="Version"
            value="1.0.0"
          />
          <SettingsRow
            icon="account-outline"
            title="Developer"
            value="Shuvix"
            isLast
          />
        </SettingsSection>

        <View style={styles.footer}>
          <Text style={styles.footerTitle}>PDF Toolkit</Text>
          <Text style={styles.footerSubtitle}>Made with ❤️ by Shuvix</Text>
        </View>
      </ScrollView>

      <Modal
        visible={isPageSizeModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsPageSizeModalVisible(false)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close page size picker"
          onPress={() => setIsPageSizeModalVisible(false)}
          style={styles.pageSizeBackdrop}
        >
          <Pressable
            accessibilityViewIsModal
            onPress={() => undefined}
            style={styles.pageSizeSheet}
          >
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Default Page Size</Text>
            <Text style={styles.sheetDescription}>
              Used when creating a PDF from images.
            </Text>

            <View style={styles.pageSizeOptions}>
              {(['A4', 'Original'] as AppSettings['defaultPageSize'][]).map(
                (pageSize) => {
                  const isSelected = defaultPageSize === pageSize;
                  return (
                    <Pressable
                      key={pageSize}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => choosePageSize(pageSize)}
                      style={({ pressed }) => [
                        styles.pageSizeCard,
                        isSelected && styles.selectedPageSizeCard,
                        pressed && styles.pageSizeCardPressed,
                      ]}
                    >
                      <View style={styles.pagePreview}>
                        {pageSize === 'A4' ? (
                          <View style={styles.a4Preview}>
                            <View style={styles.previewTextLine} />
                            <View
                              style={[
                                styles.previewTextLine,
                                styles.previewTextLineShort,
                              ]}
                            />
                            <View style={styles.previewImageBlock} />
                          </View>
                        ) : (
                          <View style={styles.originalPreview}>
                            <MaterialCommunityIcons
                              name="image-outline"
                              size={31}
                              color="#2457D6"
                            />
                          </View>
                        )}
                      </View>

                      <View style={styles.pageSizeCardText}>
                        <Text
                          style={[
                            styles.pageSizeCardTitle,
                            isSelected && styles.selectedPageSizeCardTitle,
                          ]}
                        >
                          {pageSize}
                        </Text>
                        <Text style={styles.pageSizeCardSubtitle}>
                          {pageSize === 'A4'
                            ? '210 × 297 mm'
                            : 'Keep image ratio'}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.checkCircle,
                          isSelected && styles.selectedCheckCircle,
                        ]}
                      >
                        {isSelected ? (
                          <MaterialCommunityIcons
                            name="check"
                            size={15}
                            color="#FFFFFF"
                          />
                        ) : null}
                      </View>
                    </Pressable>
                  );
                },
              )}
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => setIsPageSizeModalVisible(false)}
              style={({ pressed }) => [
                styles.sheetCancelButton,
                pressed && styles.sheetCancelButtonPressed,
              ]}
            >
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={isThemeModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsThemeModalVisible(false)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close theme picker"
          onPress={() => setIsThemeModalVisible(false)}
          style={styles.pageSizeBackdrop}
        >
          <Pressable
            accessibilityViewIsModal
            onPress={() => undefined}
            style={styles.pageSizeSheet}
          >
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>App Theme</Text>
            <Text style={styles.sheetDescription}>
              Choose the look that feels right for you.
            </Text>

            <View style={styles.themeOptions}>
              {(['light', 'dark'] as AppSettings['theme'][]).map(
                (nextTheme) => {
                  const isSelected = theme === nextTheme;
                  return (
                    <Pressable
                      key={nextTheme}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => chooseTheme(nextTheme)}
                      style={({ pressed }) => [
                        styles.themeCard,
                        isSelected && styles.selectedThemeCard,
                        pressed && styles.pageSizeCardPressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.themePreview,
                          nextTheme === 'dark' && styles.darkThemePreview,
                        ]}
                      >
                        <View
                          style={[
                            styles.themePreviewHeader,
                            nextTheme === 'dark' &&
                              styles.darkThemePreviewHeader,
                          ]}
                        />
                        <View style={styles.themePreviewContent}>
                          <View
                            style={[
                              styles.themePreviewLine,
                              nextTheme === 'dark' &&
                                styles.darkThemePreviewLine,
                            ]}
                          />
                          <View
                            style={[
                              styles.themePreviewLine,
                              styles.themePreviewLineShort,
                              nextTheme === 'dark' &&
                                styles.darkThemePreviewLine,
                            ]}
                          />
                        </View>
                      </View>
                      <Text
                        style={[
                          styles.pageSizeCardTitle,
                          isSelected && styles.selectedPageSizeCardTitle,
                        ]}
                      >
                        {nextTheme === 'light' ? 'Light' : 'Dark'}
                      </Text>
                      <View
                        style={[
                          styles.checkCircle,
                          isSelected && styles.selectedCheckCircle,
                        ]}
                      >
                        {isSelected ? (
                          <MaterialCommunityIcons
                            name="check"
                            size={15}
                            color="#FFFFFF"
                          />
                        ) : null}
                      </View>
                    </Pressable>
                  );
                },
              )}
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => setIsThemeModalVisible(false)}
              style={({ pressed }) => [
                styles.sheetCancelButton,
                pressed && styles.sheetCancelButtonPressed,
              ]}
            >
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function SettingsSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const { theme } = useSettings();
  const styles = createStyles(theme);

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function SettingsRow({
  icon,
  title,
  subtitle,
  value,
  onPress,
  switchValue,
  onSwitchChange,
  isLast = false,
}: SettingsRowProps) {
  const { theme } = useSettings();
  const colors = getAppThemeColors(theme);
  const styles = createStyles(theme);

  const content = (
    <>
      <MaterialCommunityIcons name={icon} size={21} color={colors.accent} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {onSwitchChange ? (
        <Switch
          accessibilityLabel={title}
          value={switchValue}
          onValueChange={onSwitchChange}
          trackColor={{ false: '#D8DEE9', true: '#AFC4FF' }}
          thumbColor={switchValue ? colors.accent : '#FFFFFF'}
        />
      ) : value ? (
        <Text style={styles.rowValue}>{value}</Text>
      ) : (
        <MaterialCommunityIcons
          name="chevron-right"
          size={21}
          color={colors.mutedText}
        />
      )}
    </>
  );

  return (
    <View>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          style={({ pressed }) => [
            styles.row,
            pressed && styles.rowPressed,
          ]}
        >
          {content}
        </Pressable>
      ) : (
        <View style={styles.row}>{content}</View>
      )}
      {!isLast ? <View style={styles.divider} /> : null}
    </View>
  );
}

function createStyles(theme: AppSettings['theme']) {
  const colors = getAppThemeColors(theme);
  const dark = theme === 'dark';

  return StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  header: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: 14,
  },
  headerTitle: { color: colors.text, fontSize: 20, fontWeight: '800' },
  headerSpacer: { width: 40 },
  scrollView: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28 },
  section: { marginBottom: 21 },
  sectionTitle: {
    color: colors.secondaryText,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
    marginBottom: 9,
    marginLeft: 4,
  },
  card: {
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderRadius: 16,
    shadowColor: dark ? '#000000' : '#17233B',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingHorizontal: 15,
    paddingVertical: 8,
  },
  rowText: { flex: 1 },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
  rowSubtitle: { color: colors.mutedText, fontSize: 11, marginTop: 3 },
  rowValue: { color: colors.secondaryText, fontSize: 13, fontWeight: '600' },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: 49,
  },
  rowPressed: { backgroundColor: colors.pressed },
  pressed: { opacity: 0.72 },
  pageSizeBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(23, 35, 59, 0.42)',
  },
  pageSizeSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: 16,
  },
  sheetTitle: { color: colors.text, fontSize: 21, fontWeight: '800' },
  sheetDescription: {
    color: colors.secondaryText,
    fontSize: 13,
    marginTop: 5,
    marginBottom: 18,
  },
  pageSizeOptions: { gap: 10 },
  pageSizeCard: {
    minHeight: 104,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.surface,
    padding: 12,
  },
  selectedPageSizeCard: {
    borderColor: '#2457D6',
    backgroundColor: '#F7F9FF',
  },
  pageSizeCardPressed: { opacity: 0.82 },
  pagePreview: {
    width: 72,
    height: 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
  a4Preview: {
    width: 52,
    height: 74,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: '#BCC7DA',
    borderRadius: 5,
    paddingTop: 12,
    shadowColor: dark ? '#000000' : '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  previewTextLine: {
    width: 32,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CDD6E5',
    marginBottom: 5,
  },
  previewTextLineShort: { width: 24, alignSelf: 'flex-start', marginLeft: 10 },
  previewImageBlock: {
    width: 32,
    height: 24,
    borderRadius: 3,
    backgroundColor: '#EAF0FF',
  },
  originalPreview: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D6DEEC',
    backgroundColor: '#F8FAFD',
  },
  pageSizeCardText: { flex: 1 },
  pageSizeCardTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  selectedPageSizeCardTitle: { color: colors.accent },
  pageSizeCardSubtitle: { color: colors.secondaryText, fontSize: 12, marginTop: 4 },
  checkCircle: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  selectedCheckCircle: { borderColor: colors.accent, backgroundColor: colors.accent },
  sheetCancelButton: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    borderRadius: 14,
    backgroundColor: colors.surfaceRaised,
  },
  sheetCancelButtonPressed: { backgroundColor: colors.pressed },
  sheetCancelText: { color: colors.secondaryText, fontSize: 14, fontWeight: '700' },
  themeOptions: { gap: 10 },
  themeCard: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surface,
    padding: 12,
  },
  selectedThemeCard: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSurface,
  },
  themePreview: {
    width: 76,
    height: 54,
    overflow: 'hidden',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D5DBE6',
    backgroundColor: '#F6F8FC',
  },
  darkThemePreview: {
    borderColor: '#36455D',
    backgroundColor: '#0D1422',
  },
  themePreviewHeader: { height: 15, backgroundColor: '#FFFFFF' },
  darkThemePreviewHeader: { backgroundColor: '#151F30' },
  themePreviewContent: { padding: 7, gap: 5 },
  themePreviewLine: {
    width: 43,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#AAB7CA',
  },
  themePreviewLineShort: { width: 28 },
  darkThemePreviewLine: { backgroundColor: '#7586A0' },
  footer: { alignItems: 'center', paddingTop: 5, paddingBottom: 8 },
  footerTitle: { color: colors.secondaryText, fontSize: 14, fontWeight: '700' },
  footerSubtitle: { color: colors.mutedText, fontSize: 11, marginTop: 5 },
});
}
