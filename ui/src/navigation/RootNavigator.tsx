import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MergePdfScreen } from '../screens/MergePdfScreen';

export type RootStackParamList = {
  MergePdf: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

/** Provides the app's native-stack navigation container. */
export function RootNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: '#F6F8FC' },
          headerShadowVisible: false,
          headerTintColor: '#17233B',
          headerTitleStyle: { fontWeight: '700' },
        }}
      >
        <Stack.Screen
          name="MergePdf"
          component={MergePdfScreen}
          options={{ title: 'PDF Toolkit' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
