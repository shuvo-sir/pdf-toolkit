import { StyleSheet, View } from 'react-native';
import {
  BannerAd,
  BannerAdSize,
} from 'react-native-google-mobile-ads';
import { AdUnits } from '../services/ads';

export function AdBanner() {
  return (
    <View style={styles.container}>
      <BannerAd
        unitId={AdUnits.banner}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        onAdFailedToLoad={(error) => console.warn('Ad failed to load', error)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
