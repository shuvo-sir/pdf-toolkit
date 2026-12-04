import { useEffect, useState } from 'react';
import { View } from 'react-native';
import mobileAds from 'react-native-google-mobile-ads';
import { AnimatedSplash } from './src/components/AnimatedSplash';
import { RootNavigator } from './src/navigation/RootNavigator';
import { cleanupOrphanedFiles } from './src/services/storageCleanup';

/** Root component mounted by Expo's entry point. */
export default function App() {
  const [isSplashVisible, setIsSplashVisible] = useState(true);

  useEffect(() => {
    mobileAds()
      .initialize()
      .then(() => {
        console.log('AdMob initialized successfully');
      })
      .catch((error: unknown) => {
        console.warn('AdMob initialization failed', error);
      });
  }, []);

  useEffect(() => {
    void cleanupOrphanedFiles();
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <RootNavigator />
      {isSplashVisible && (
        <AnimatedSplash onAnimationFinish={() => setIsSplashVisible(false)} />
      )}
    </View>
  );
}
