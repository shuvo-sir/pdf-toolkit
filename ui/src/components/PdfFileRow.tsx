import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PdfInput } from '@pdf-toolkit/shared';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

interface PdfFileRowProps {
  file: PdfInput;
  index: number;
  count: number;
  disabled: boolean;
  onMove: (fileId: string, direction: -1 | 1) => void;
  onRemove: (fileId: string) => void;
}

/** Displays one selected PDF and controls for reordering or removing it. */
export function PdfFileRow({
  file,
  index,
  count,
  disabled,
  onMove,
  onRemove,
}: PdfFileRowProps) {
  const { theme } = useSettings();
  const styles = createStyles(theme);

  return (
    <View style={styles.row}>
      <View style={styles.details}>
        <Text numberOfLines={1} style={styles.name}>
          {index + 1}. {file.name}
        </Text>
        <Text style={styles.size}>{formatSize(file.sizeBytes)}</Text>
      </View>
      <View style={styles.actions}>
        <MoveButton
          label="Move up"
          disabled={disabled || index === 0}
          onPress={() => onMove(file.id, -1)}
        />
        <MoveButton
          label="Move down"
          disabled={disabled || index === count - 1}
          onPress={() => onMove(file.id, 1)}
        />
        <Pressable
          accessibilityLabel={`Remove ${file.name}`}
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => onRemove(file.id)}
          style={[styles.remove, disabled && styles.disabled]}
        >
          <Text style={styles.removeText}>×</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Renders a compact accessible move control. */
function MoveButton({
  label,
  disabled,
  onPress,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { theme } = useSettings();
  const styles = createStyles(theme);

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.move, disabled && styles.disabled]}
    >
      <Text style={styles.moveText}>{label === 'Move up' ? '↑' : '↓'}</Text>
    </Pressable>
  );
}

function formatSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function createStyles(theme: 'light' | 'dark') {
  const colors = getAppThemeColors(theme);

  return StyleSheet.create({
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  details: { flex: 1, paddingRight: 8 },
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  size: { color: colors.secondaryText, fontSize: 12, marginTop: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  move: {
    width: 36,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moveText: { color: '#2457D6', fontSize: 22, fontWeight: '600' },
  remove: {
    width: 36,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: { color: '#B3261E', fontSize: 25 },
  disabled: { opacity: 0.35 },
});
}
