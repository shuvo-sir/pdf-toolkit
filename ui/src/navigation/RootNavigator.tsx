import { NavigationContainer } from '@react-navigation/native';
import type { NavigatorScreenParams } from '@react-navigation/native';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import MaterialCommunityIcons from '@expo/vector-icons/build/MaterialCommunityIcons';
import { CustomTabBar } from '../components/CustomTabBar';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';
import { FilesScreen } from '../screens/FilesScreen';
import { CompressScreen } from '../screens/CompressScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { ImageViewerScreen } from '../screens/ImageViewerScreen';
import { ImageToPdfScreen } from '../screens/ImageToPdfScreen';
import { MergeScreen } from '../screens/MergeScreen';
import { PdfToImageScreen } from '../screens/PdfToImageScreen';
import { PdfViewerScreen } from '../screens/PdfViewerScreen';
import { ScannerScreen } from '../screens/ScannerScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { SignatureScreen } from '../screens/SignatureScreen';
import { SplitScreen } from '../screens/SplitScreen';
import { ToolsScreen } from '../screens/ToolsScreen';
import { WatermarkScreen } from '../screens/WatermarkScreen';

export type RootTabParamList = {
  Home: undefined;
  Tools: undefined;
  Files: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<RootTabParamList> | undefined;
  Settings: undefined;
  Merge: undefined;
  Compress: undefined;
  Split: undefined;
  Watermark: undefined;
  Signature: undefined;
  ImageToPdf: undefined;
  PdfToImage: undefined;
  Scanner:
    | { scannerProjectId?: string; scannerProjectLoadId?: number }
    | undefined;
  PdfViewer: { uri: string; name: string };
  ImageViewer: { uri: string; name: string };
};

export type RootStackScreenProps<RouteName extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, RouteName>;

export type RootTabScreenProps<RouteName extends keyof RootTabParamList> =
  CompositeScreenProps<
    BottomTabScreenProps<RootTabParamList, RouteName>,
    RootStackScreenProps<'MainTabs'>
  >;

const Tabs = createBottomTabNavigator<RootTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

/** Provides persistent navigation between the app's three primary sections. */
function MainTabs() {
  const { theme } = useSettings();
  const colors = getAppThemeColors(theme);

  return (
    <Tabs.Navigator
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.mutedText,
        tabBarIcon: ({ color, size }) => (
          <MaterialCommunityIcons
            name={
              route.name === 'Home'
                ? 'home-variant'
                : route.name === 'Tools'
                  ? 'view-grid'
                  : 'folder'
            }
            size={size}
            color={color}
          />
        ),
      })}
    >
      <Tabs.Screen
        name="Home"
        component={HomeScreen}
        options={{ title: 'PDF Toolkit', tabBarLabel: 'Home' }}
      />
      <Tabs.Screen
        name="Tools"
        component={ToolsScreen}
        options={{ title: 'Tools', tabBarLabel: 'Tools' }}
      />
      <Tabs.Screen
        name="Files"
        component={FilesScreen}
        options={{ title: 'My Files', tabBarLabel: 'My Files' }}
      />
    </Tabs.Navigator>
  );
}

/** Wraps the primary tabs, focused tools, and full-screen file viewers. */
export function RootNavigator() {
  const { theme } = useSettings();
  const colors = getAppThemeColors(theme);

  return (
    <NavigationContainer
      theme={{
        dark: theme === 'dark',
        colors: {
          primary: colors.accent,
          background: colors.background,
          card: colors.surface,
          text: colors.text,
          border: colors.border,
          notification: colors.accent,
        },
        fonts: {
          regular: { fontFamily: 'System', fontWeight: '400' },
          medium: { fontFamily: 'System', fontWeight: '500' },
          bold: { fontFamily: 'System', fontWeight: '700' },
          heavy: { fontFamily: 'System', fontWeight: '900' },
        },
      }}
    >
      <Stack.Navigator
        screenOptions={{
          headerShown: true,
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.accent,
          headerTitleAlign: 'left',
          headerTitleStyle: {
            color: colors.text,
            fontSize: 18,
            fontWeight: '700',
          },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen
          name="MainTabs"
          component={MainTabs}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="Settings"
          component={SettingsScreen}
          options={{ title: 'Settings' }}
        />
        <Stack.Screen
          name="Merge"
          component={MergeScreen}
          options={{ title: 'Merge PDFs' }}
        />
        <Stack.Screen
          name="Compress"
          component={CompressScreen}
          options={{ title: 'Compress PDF' }}
        />
        <Stack.Screen
          name="Split"
          component={SplitScreen}
          options={{ title: 'Split PDF' }}
        />
        <Stack.Screen
          name="Watermark"
          component={WatermarkScreen}
          options={{ title: 'Watermark' }}
        />
        <Stack.Screen
          name="Signature"
          component={SignatureScreen}
          options={{ title: 'Sign PDF' }}
        />
        <Stack.Screen
          name="ImageToPdf"
          component={ImageToPdfScreen}
          options={{ title: 'Image to PDF' }}
        />
        <Stack.Screen
          name="PdfToImage"
          component={PdfToImageScreen}
          options={{ title: 'PDF to Image' }}
        />
        <Stack.Screen
          name="Scanner"
          component={ScannerScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="PdfViewer"
          component={PdfViewerScreen}
          options={({ route }) => ({ title: route.params.name })}
        />
        <Stack.Screen
          name="ImageViewer"
          component={ImageViewerScreen}
          options={({ route }) => ({ title: route.params.name })}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
