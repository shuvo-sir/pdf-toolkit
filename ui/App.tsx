import { useEffect } from 'react';
import { RootNavigator } from './src/navigation/RootNavigator';
import { cleanupOrphanedFiles } from './src/services/storageCleanup';

/** Root component mounted by Expo's entry point. */
export default function App() {
  useEffect(() => {
    void cleanupOrphanedFiles();
  }, []);

  return <RootNavigator />;
}
