import { NavigationContainer } from '@react-navigation/native';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, Text } from 'react-native';
import { FilesScreen } from '../screens/FilesScreen';
import { ImageViewerScreen } from '../screens/ImageViewerScreen';
import { MergePdfScreen } from '../screens/MergePdfScreen';
import { PdfViewerScreen } from '../screens/PdfViewerScreen';

export type RootTabParamList = {
  MergePdf:
    | { scannerProjectId?: string; scannerProjectLoadId?: number }
    | undefined;
  Files: undefined;
};

export type RootStackParamList = {
  Tabs: undefined;
  PdfViewer: { uri: string; name: string };
  ImageViewer: { uri: string; name: string };
};

export type RootStackScreenProps<RouteName extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, RouteName>;

export type RootTabScreenProps<RouteName extends keyof RootTabParamList> =
  CompositeScreenProps<
    BottomTabScreenProps<RootTabParamList, RouteName>,
    RootStackScreenProps<'Tabs'>
  >;

const Tabs = createBottomTabNavigator<RootTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

/** Provides persistent navigation between PDF merging and saved files. */
function TabsNavigator() {
  return (
    <Tabs.Navigator
      screenOptions={({ route }) => ({
        headerStyle: { backgroundColor: '#F6F8FC' },
        headerShadowVisible: false,
        headerTintColor: '#17233B',
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: '#2457D6',
        tabBarInactiveTintColor: '#687385',
        tabBarStyle: { backgroundColor: '#FFFFFF' },
        tabBarIcon: ({ color, size }) => (
          <MaterialCommunityIcons
            name={
              route.name === 'MergePdf' ? 'file-document-multiple' : 'folder'
            }
            size={size}
            color={color}
          />
        ),
      })}
    >
      <Tabs.Screen
        name="MergePdf"
        component={MergePdfScreen}
        options={({ navigation }) => ({
          title: 'PDF Toolkit',
          tabBarLabel: 'Merge',
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('Files')}
              style={{ paddingHorizontal: 8, paddingVertical: 6 }}
            >
              <Text style={{ color: '#2457D6', fontWeight: '700' }}>
                My Files
              </Text>
            </Pressable>
          ),
        })}
      />
      <Tabs.Screen
        name="Files"
        component={FilesScreen}
        options={{ title: 'My Files', tabBarLabel: 'My Files' }}
      />
    </Tabs.Navigator>
  );
}

/** Wraps the tabs and full-screen file viewers in a native stack. */
export function RootNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Tabs" component={TabsNavigator} />
        <Stack.Screen name="PdfViewer" component={PdfViewerScreen} />
        <Stack.Screen name="ImageViewer" component={ImageViewerScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
