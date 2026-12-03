import { useEffect } from 'react';
import mobileAds from 'react-native-google-mobile-ads';
import { RootNavigator } from './src/navigation/RootNavigator';
import { cleanupOrphanedFiles } from './src/services/storageCleanup';

/** Root component mounted by Expo's entry point. */
export default function App() {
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

  return <RootNavigator />;
}
