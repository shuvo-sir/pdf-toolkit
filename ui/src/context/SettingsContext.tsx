import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';

const SETTINGS_STORAGE_KEY = '@pdf_toolkit_settings';

export type AppSettings = {
  hapticsEnabled: boolean;
  autoCleanupEnabled: boolean;
  defaultPageSize: 'A4' | 'Original';
  theme: 'light' | 'dark';
};

type SettingsContextValue = AppSettings & {
  isLoaded: boolean;
  updateSetting: <Key extends keyof AppSettings>(
    key: Key,
    value: AppSettings[Key],
  ) => Promise<void>;
};

const DEFAULT_SETTINGS: AppSettings = {
  hapticsEnabled: true,
  autoCleanupEnabled: false,
  defaultPageSize: 'A4',
  theme: 'light',
};

const SettingsContext = createContext<SettingsContextValue | undefined>(
  undefined,
);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);
  const settingsRef = useRef(settings);
  const loadPromiseRef = useRef<Promise<void> | null>(null);
  const updateQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let isMounted = true;
    const loadPromise = (async () => {
      try {
        const stored = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
        const loadedSettings = parseSettings(stored);
        settingsRef.current = loadedSettings;
        if (isMounted) setSettings(loadedSettings);
      } catch (error) {
        console.error('Could not load saved settings.', error);
      } finally {
        if (isMounted) setIsLoaded(true);
      }
    })();
    loadPromiseRef.current = loadPromise;

    return () => {
      isMounted = false;
    };
  }, []);

  const updateSetting = useCallback(
    <Key extends keyof AppSettings,>(
      key: Key,
      value: AppSettings[Key],
    ): Promise<void> => {
      const update = updateQueueRef.current.then(async () => {
        if (loadPromiseRef.current) await loadPromiseRef.current;

        const currentSettings = settingsRef.current;
        const nextSettings = { ...currentSettings, [key]: value };
        await AsyncStorage.setItem(
          SETTINGS_STORAGE_KEY,
          JSON.stringify(nextSettings),
        );
        settingsRef.current = nextSettings;
        setSettings(nextSettings);

        if (key !== 'hapticsEnabled' && currentSettings.hapticsEnabled) {
          try {
            await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          } catch (error) {
            console.error('Could not provide haptic feedback.', error);
          }
        }
      });

      updateQueueRef.current = update.then(
        () => undefined,
        () => undefined,
      );
      return update;
    },
    [],
  );

  return (
    <SettingsContext.Provider
      value={{ ...settings, isLoaded, updateSetting }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider.');
  }
  return context;
}

function parseSettings(serialized: string | null): AppSettings {
  if (serialized === null) return DEFAULT_SETTINGS;

  const parsed: unknown = JSON.parse(serialized);
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Saved settings are not a valid object.');
  }

  const stored = parsed as Partial<AppSettings>;
  return {
    hapticsEnabled:
      typeof stored.hapticsEnabled === 'boolean'
        ? stored.hapticsEnabled
        : DEFAULT_SETTINGS.hapticsEnabled,
    autoCleanupEnabled:
      typeof stored.autoCleanupEnabled === 'boolean'
        ? stored.autoCleanupEnabled
        : DEFAULT_SETTINGS.autoCleanupEnabled,
    defaultPageSize:
      stored.defaultPageSize === 'Original' || stored.defaultPageSize === 'A4'
        ? stored.defaultPageSize
        : DEFAULT_SETTINGS.defaultPageSize,
    theme:
      stored.theme === 'dark' || stored.theme === 'light'
        ? stored.theme
        : DEFAULT_SETTINGS.theme,
  };
}
