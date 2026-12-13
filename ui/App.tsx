import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { AnimatedSplash } from './src/components/AnimatedSplash';
import { SettingsProvider, useSettings } from './src/context/SettingsContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import {
  cleanupOrphanedFiles,
  deleteOldFiles,
} from './src/services/storageCleanup';

// nothing 

const launchStartTime = Date.now();

void SplashScreen.preventAutoHideAsync();

/** Root component mounted by Expo's entry point. */
export default function App() {
  return (
    <SettingsProvider>
      <AppContent />
    </SettingsProvider>
  );
}

function AppContent() {
  const [isSplashVisible, setIsSplashVisible] = useState(true);
  const { autoCleanupEnabled, isLoaded, theme } = useSettings();
  const autoCleanupChecked = useRef(false);

  useEffect(() => {
    void cleanupOrphanedFiles();
    void SplashScreen.hideAsync().then(() => {
      console.log(
        `[LAUNCH] Native splash hidden at: ${Date.now() - launchStartTime}ms`,
      );
    });
  }, []);

  useEffect(() => {
    if (!isLoaded || autoCleanupChecked.current) return;
    autoCleanupChecked.current = true;
    if (autoCleanupEnabled) {
      void deleteOldFiles(30).catch((error: unknown) => {
        console.error('Could not remove old files.', error);
      });
    }
  }, [autoCleanupEnabled, isLoaded]);

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <RootNavigator />
      {isSplashVisible && (
        <AnimatedSplash onAnimationFinish={() => setIsSplashVisible(false)} />
      )}
    </View>
  );
}
