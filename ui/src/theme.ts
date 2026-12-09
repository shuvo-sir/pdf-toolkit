export type AppTheme = 'light' | 'dark';

export function getAppThemeColors(theme: AppTheme) {
  if (theme === 'dark') {
    return {
      background: '#0D1422',
      surface: '#151F30',
      surfaceRaised: '#1C293D',
      text: '#EDF2FA',
      secondaryText: '#AAB7CA',
      mutedText: '#8392A8',
      border: '#29374C',
      pressed: '#1B293D',
      accent: '#7FA2FF',
      accentSurface: '#202F4A',
    };
  }

  return {
    background: '#F6F8FC',
    surface: '#FFFFFF',
    surfaceRaised: '#F3F5F9',
    text: '#17233B',
    secondaryText: '#687385',
    mutedText: '#8792A5',
    border: '#E8ECF3',
    pressed: '#F8FAFF',
    accent: '#2457D6',
    accentSurface: '#EEF3FF',
  };
}
