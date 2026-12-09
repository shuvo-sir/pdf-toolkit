import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import type { ComponentProps } from 'react';
import type { RootTabScreenProps } from '../navigation/RootNavigator';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

type ToolRoute =
  | 'Scanner'
  | 'Merge'
  | 'Split'
  | 'Compress'
  | 'Watermark'
  | 'Signature'
  | 'ImageToPdf'
  | 'PdfToImage'
  | 'Files';

type Tool = {
  id: string;
  title: string;
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  route: ToolRoute;
};

type ToolCardProps = {
  icon: Tool['icon'];
  title: string;
  route: ToolRoute;
  navigation: RootTabScreenProps<'Tools'>['navigation'];
};

/** Provides one navigable tool tile in the tools grid. */
function ToolCard({ icon, title, route, navigation }: ToolCardProps) {
  const { theme } = useSettings();
  const colors = getAppThemeColors(theme);
  const styles = createStyles(theme);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => navigation.navigate(route)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.iconBox}>
        <MaterialCommunityIcons name={icon} size={27} color={colors.accent} />
      </View>
      <Text style={styles.toolTitle}>{title}</Text>
      <MaterialCommunityIcons
        name="chevron-right"
        size={21}
        color={colors.mutedText}
      />
    </Pressable>
  );
}

/** Lists available PDF Toolkit operations in a navigable grid. */
export function ToolsScreen({
  navigation,
}: RootTabScreenProps<'Tools'>) {
  const { theme } = useSettings();
  const styles = createStyles(theme);
  const tools: Tool[] = [
    {
      id: 'scanner',
      title: 'Document Scanner',
      icon: 'scanner',
      route: 'Scanner',
    },
    {
      id: 'merge',
      title: 'Merge PDFs',
      icon: 'file-document-multiple-outline',
      route: 'Merge',
    },
    {
      id: 'split',
      title: 'Split PDF',
      icon: 'content-cut',
      route: 'Split',
    },
    {
      id: 'compress',
      title: 'Compress PDF',
      icon: 'arrow-collapse-all',
      route: 'Compress',
    },
    {
      id: 'watermark',
      title: 'Watermark',
      icon: 'watermark',
      route: 'Watermark',
    },
    {
      id: 'signature',
      title: 'Sign PDF',
      icon: 'draw',
      route: 'Signature',
    },
    {
      id: 'pdf-to-image',
      title: 'PDF to Image',
      icon: 'file-image-outline',
      route: 'PdfToImage',
    },
    {
      id: 'image-to-pdf',
      title: 'Image to PDF',
      icon: 'image-multiple-outline',
      route: 'ImageToPdf',
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <FlatList
        data={tools}
        numColumns={2}
        keyExtractor={(tool) => tool.id}
        contentContainerStyle={styles.list}
        columnWrapperStyle={styles.row}
        ListHeaderComponent={
          <View style={styles.heading}>
            <Text style={styles.title}>All Tools</Text>
            <Text style={styles.description}>
              Choose a tool to work with your documents.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <ToolCard
            icon={item.icon}
            title={item.title}
            route={item.route}
            navigation={navigation}
          />
        )}
      />
    </SafeAreaView>
  );
}

function createStyles(theme: 'light' | 'dark') {
  const colors = getAppThemeColors(theme);

  return StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  list: { padding: 18, paddingBottom: 28 },
  heading: { marginBottom: 18 },
  title: { color: colors.text, fontSize: 27, fontWeight: '800' },
  description: { color: colors.secondaryText, fontSize: 14, marginTop: 5 },
  row: { gap: 12, marginBottom: 12 },
  card: {
    flex: 1,
    minHeight: 128,
    justifyContent: 'space-between',
    padding: 14,
    backgroundColor: colors.surface,
    borderRadius: 14,
  },
  iconBox: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSurface,
    borderRadius: 12,
  },
  toolTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 12,
  },
  pressed: { opacity: 0.72 },
});
}
