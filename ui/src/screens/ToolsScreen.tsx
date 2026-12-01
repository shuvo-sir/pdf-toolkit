import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import type { ComponentProps } from 'react';
import type { RootTabScreenProps } from '../navigation/RootNavigator';

type Tool = {
  id: string;
  title: string;
  category: string;
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  onPress: () => void;
};

/** Lists available PDF Toolkit operations in a navigable grid. */
export function ToolsScreen({
  navigation,
}: RootTabScreenProps<'Tools'>) {
  const tools: Tool[] = [
    {
      id: 'scanner',
      title: 'Document Scanner',
      category: 'Scan',
      icon: 'scanner',
      onPress: () => navigation.navigate('Scanner'),
    },
    {
      id: 'merge',
      title: 'Merge PDFs',
      category: 'Organize',
      icon: 'file-document-multiple-outline',
      onPress: () => navigation.navigate('Merge'),
    },
    {
      id: 'split',
      title: 'Split PDF',
      category: 'Organize',
      icon: 'content-cut',
      onPress: () => navigation.navigate('Split'),
    },
    {
      id: 'pdf-to-image',
      title: 'PDF to Image',
      category: 'Convert',
      icon: 'file-image-outline',
      onPress: () => navigation.navigate('PdfToImage'),
    },
    {
      id: 'image-to-pdf',
      title: 'Image to PDF',
      category: 'Convert',
      icon: 'image-multiple-outline',
      onPress: () => navigation.navigate('Scanner'),
    },
    {
      id: 'compress',
      title: 'Compress PDF',
      category: 'Optimize',
      icon: 'arrow-collapse-all',
      onPress: () => navigation.navigate('Compress'),
    },
    {
      id: 'sign',
      title: 'Sign PDF',
      category: 'Edit',
      icon: 'draw',
      onPress: () => showComingSoon('Sign PDF'),
    },
    {
      id: 'ocr',
      title: 'OCR',
      category: 'Edit',
      icon: 'text-recognition',
      onPress: () => showComingSoon('OCR'),
    },
  ];

  function showComingSoon(toolName: string) {
    Alert.alert('Coming Soon', `${toolName} is coming soon.`);
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={tools}
        numColumns={2}
        keyExtractor={(tool) => tool.id}
        contentContainerStyle={styles.list}
        columnWrapperStyle={styles.row}
        ListHeaderComponent={
          <View style={styles.heading}>
            <Text style={styles.title}>Tools</Text>
            <Text style={styles.description}>
              Choose a tool to work with your documents.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.title}
            onPress={item.onPress}
            style={({ pressed }) => [
              styles.card,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.iconBox}>
              <MaterialCommunityIcons
                name={item.icon}
                size={27}
                color="#2457D6"
              />
            </View>
            <Text style={styles.category}>{item.category}</Text>
            <Text style={styles.toolTitle}>{item.title}</Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F6F8FC' },
  list: { padding: 18, paddingBottom: 28 },
  heading: { marginBottom: 18 },
  title: { color: '#17233B', fontSize: 27, fontWeight: '800' },
  description: { color: '#687385', fontSize: 14, marginTop: 5 },
  row: { gap: 12, marginBottom: 12 },
  card: {
    flex: 1,
    minHeight: 128,
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
  },
  iconBox: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF3FF',
    borderRadius: 12,
    marginBottom: 12,
  },
  category: {
    color: '#687385',
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  toolTitle: {
    color: '#17233B',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  pressed: { opacity: 0.72 },
});
