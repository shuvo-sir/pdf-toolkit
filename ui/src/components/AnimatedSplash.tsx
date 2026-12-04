import LottieView from 'lottie-react-native';
import { StyleSheet, View } from 'react-native';
import splashAnimation from '../../assets/shuvix_splash.json';

type AnimatedSplashProps = {
  onAnimationFinish: () => void;
};

export function AnimatedSplash({ onAnimationFinish }: AnimatedSplashProps) {
  return (
    <View style={styles.container}>
      <LottieView
        source={splashAnimation}
        autoPlay={true}
        loop={false}
        resizeMode="cover"
        onAnimationFinish={() => onAnimationFinish()}
        style={styles.animation}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    zIndex: 999,
    backgroundColor: '#1E3A8A',
  },
  animation: {
    width: '100%',
    height: '100%',
  },
});
