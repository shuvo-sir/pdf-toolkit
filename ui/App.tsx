import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AnimatedSplash } from './src/components/AnimatedSplash';
import { RootNavigator } from './src/navigation/RootNavigator';
import { cleanupOrphanedFiles } from './src/services/storageCleanup';

/** Root component mounted by Expo's entry point. */
export default function App() {
  const [isSplashVisible, setIsSplashVisible] = useState(true);

  useEffect(() => {
    void cleanupOrphanedFiles();
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="dark" />
      <RootNavigator />
      {isSplashVisible && (
        <AnimatedSplash onAnimationFinish={() => setIsSplashVisible(false)} />
      )}
    </View>
  );
}
