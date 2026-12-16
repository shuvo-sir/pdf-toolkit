import { Pressable, StyleSheet, Text } from 'react-native';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

interface ActionButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}

/** A consistent, accessible action button for the merge screen. */
export function ActionButton({
  title,
  onPress,
  disabled = false,
  secondary = false,
}: ActionButtonProps) {
  const { theme } = useSettings();
  const styles = createStyles(theme);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary ? styles.secondary : styles.primary,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text style={[styles.label, secondary && styles.secondaryLabel]}>
        {title}
      </Text>
    </Pressable>
  );
}

function createStyles(theme: 'light' | 'dark') {
  const colors = getAppThemeColors(theme);

  return StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primary: {
    backgroundColor: '#2457D6',
    shadowColor: '#173A91',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 3,
  },
  secondary: {
    backgroundColor: colors.accentSurface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.78 },
  label: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  secondaryLabel: { color: colors.accent },
});
}
