import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Dimensions, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSettings } from '../context/SettingsContext';
import { getAppThemeColors } from '../theme';

const BAR_WIDTH = Dimensions.get('window').width - 40;
const BAR_HEIGHT = 55;
const CORNER_RADIUS = 15;

export function CustomTabBar({
  state,
  descriptors,
  navigation,
}: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { theme } = useSettings();
  const colors = getAppThemeColors(theme);
  const padding = 30;
  const innerWidth = BAR_WIDTH - padding * 2;
  const centerX =
    padding + (((state.index + 0.5) * innerWidth) / state.routes.length);

  const svgPath = `
    M ${CORNER_RADIUS} 0
    L ${centerX - 39} 0
    C ${centerX - 25} 0, ${centerX - 30} 32, ${centerX} 32
    C ${centerX + 30} 32, ${centerX + 25} 0, ${centerX + 39} 0
    L ${BAR_WIDTH - CORNER_RADIUS} 0
    A ${CORNER_RADIUS} ${CORNER_RADIUS} 0 0 1 ${BAR_WIDTH} ${CORNER_RADIUS}
    L ${BAR_WIDTH} ${BAR_HEIGHT - CORNER_RADIUS}
    A ${CORNER_RADIUS} ${CORNER_RADIUS} 0 0 1 ${BAR_WIDTH - CORNER_RADIUS} ${BAR_HEIGHT}
    L ${CORNER_RADIUS} ${BAR_HEIGHT}
    A ${CORNER_RADIUS} ${CORNER_RADIUS} 0 0 1 0 ${BAR_HEIGHT - CORNER_RADIUS}
    L 0 ${CORNER_RADIUS}
    A ${CORNER_RADIUS} ${CORNER_RADIUS} 0 0 1 ${CORNER_RADIUS} 0
    Z
  `;

  return (
    <View style={[styles.tabBar, { bottom: Math.max(insets.bottom, 20) }]}>
      <Svg
        width={BAR_WIDTH}
        height={BAR_HEIGHT}
        viewBox={`0 0 ${BAR_WIDTH} ${BAR_HEIGHT}`}
        style={styles.background}
      >
        <Path d={svgPath} fill={colors.surface} />
      </Svg>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const isFocused = state.index === index;
        const color = isFocused ? colors.accent : colors.mutedText;
        const icon = options.tabBarIcon?.({
          focused: isFocused,
          color,
          size: 24,
        });

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isFocused }}
            style={styles.tabButton}
            onPress={() => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            }}
          >
            {isFocused ? (
              <View
                style={[
                  styles.activeIconContainer,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.background,
                  },
                ]}
              >
                {icon}
              </View>
            ) : (
              icon
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    position: 'absolute',
    left: 20,
    width: BAR_WIDTH,
    height: BAR_HEIGHT,
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 30,
    shadowColor: '#2457D6',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 10,
    backgroundColor: 'transparent',
  },
  background: { position: 'absolute', top: 0, left: 0 },
  tabButton: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  activeIconContainer: {
    top: -24,
    width: 50,
    height: 50,
    borderRadius: 35,
    backgroundColor: 'white',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 6,
    borderColor: '#F6F8FC',
    shadowColor: '#2457D6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
});
