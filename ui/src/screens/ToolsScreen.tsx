import {
  Pressable,
  ScrollView,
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
  subtitle: string;
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  route: ToolRoute;
};

type ToolCardProps = {
  icon: Tool['icon'];
  title: string;
  subtitle: string;
  route: ToolRoute;
  navigation: RootTabScreenProps<'Tools'>['navigation'];
};

/** Provides one navigable tool tile in the tools grid. */
function ToolCard({ icon, title, subtitle, route, navigation }: ToolCardProps) {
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
      <View style={styles.cardTop}>
        <View style={styles.iconBox}>
          <MaterialCommunityIcons name={icon} size={23} color="#2457D6" />
        </View>
        <MaterialCommunityIcons
          name="chevron-right"
          size={18}
          color="#8792A5"
        />
      </View>
      <Text numberOfLines={2} ellipsizeMode="tail" style={styles.toolTitle}>
        {title}
      </Text>
      <Text numberOfLines={2} ellipsizeMode="tail" style={styles.toolSubtitle}>
        {subtitle}
      </Text>
    </Pressable>
  );
}

/** Lists available PDF Toolkit operations in a navigable grid. */
export function ToolsScreen({
  navigation,
}: RootTabScreenProps<'Tools'>) {
  const { theme } = useSettings();
  const styles = createStyles(theme);
  const categories: { title: string; tools: Tool[] }[] = [
    {
      title: 'Capture & Convert',
      tools: [
        {
          id: 'scanner',
          title: 'Document Scanner',
          subtitle: 'Scan paper docs',
          icon: 'scanner',
          route: 'Scanner',
        },
        {
          id: 'image-to-pdf',
          title: 'Image to PDF',
          subtitle: 'Photos to PDF',
          icon: 'image-multiple-outline',
          route: 'ImageToPdf',
        },
        {
          id: 'pdf-to-image',
          title: 'PDF to Image',
          subtitle: 'Export pages',
          icon: 'file-image-outline',
          route: 'PdfToImage',
        },
      ],
    },
    {
      title: 'Organize',
      tools: [
        {
          id: 'merge',
          title: 'Merge PDFs',
          subtitle: 'Combine files',
          icon: 'file-document-multiple-outline',
          route: 'Merge',
        },
        {
          id: 'split',
          title: 'Split PDF',
          subtitle: 'Extract pages',
          icon: 'content-cut',
          route: 'Split',
        },
      ],
    },
    {
      title: 'Optimize & Edit',
      tools: [
        {
          id: 'compress',
          title: 'Compress PDF',
          subtitle: 'Reduce size',
          icon: 'arrow-collapse-all',
          route: 'Compress',
        },
        {
          id: 'watermark',
          title: 'Watermark',
          subtitle: 'Add marks',
          icon: 'watermark',
          route: 'Watermark',
        },
        {
          id: 'signature',
          title: 'Sign PDF',
          subtitle: 'Sign documents',
          icon: 'draw',
          route: 'Signature',
        },
      ],
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.list}>
        <View style={styles.heading}>
          <Text style={styles.title}>All Tools</Text>
          <Text style={styles.description}>
            Choose a tool to work with your documents.
          </Text>
        </View>
        {categories.map((category) => (
          <View key={category.title} style={styles.category}>
            <Text style={styles.categoryTitle}>{category.title}</Text>
            <View style={styles.grid}>
              {category.tools.map((tool) => (
                <ToolCard
                  key={tool.id}
                  icon={tool.icon}
                  title={tool.title}
                  subtitle={tool.subtitle}
                  route={tool.route}
                  navigation={navigation}
                />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(theme: 'light' | 'dark') {
  const colors = getAppThemeColors(theme);

  return StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  list: { padding: 20, paddingBottom: 112 },
  heading: { marginBottom: 4 },
  title: { color: colors.text, fontSize: 29, fontWeight: '800' },
  description: { color: colors.secondaryText, fontSize: 14, marginTop: 5 },
  category: { marginTop: 20 },
  categoryTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 10,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: '47%',
    minHeight: 130,
    padding: 14,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8EDF5',
    shadowColor: '#17233B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: theme === 'dark' ? 0 : 0.06,
    shadowRadius: 8,
    elevation: theme === 'dark' ? 0 : 2,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconBox: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: 10,
  },
  toolTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    marginTop: 12,
  },
  toolSubtitle: {
    color: colors.secondaryText,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 5,
  },
  pressed: { opacity: 0.72 },
});
}
