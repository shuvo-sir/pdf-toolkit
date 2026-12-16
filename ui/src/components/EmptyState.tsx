import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

interface EmptyStateProps {
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  title: string;
  subtitle: string;
}

/** Displays a consistent empty card with an icon, title, and guidance. */
export function EmptyState({ icon, title, subtitle }: EmptyStateProps) {
  const { theme } = useSettings();
  const colors = getAppThemeColors(theme);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <View style={[styles.iconBox, { backgroundColor: colors.surfaceRaised }]}>
        <MaterialCommunityIcons
          name={icon}
          size={30}
          color={colors.mutedText}
        />
      </View>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.subtitle, { color: colors.secondaryText }]}>
        {subtitle}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 176,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    borderWidth: 1,
    borderRadius: 16,
  },
  iconBox: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    marginBottom: 14,
  },
  title: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
  },
});
