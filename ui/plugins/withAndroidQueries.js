const { withAndroidManifest } = require("expo/config-plugins");

const PACKAGE_NAME = "com.google.android.gms";
const IMAGE_CAPTURE_ACTION = "android.media.action.IMAGE_CAPTURE";

module.exports = function withAndroidQueries(config) {
  return withAndroidManifest(config, (config) => {
    const queries = (config.modResults.manifest.queries ||= []);

    const hasPackage = queries.some((query) =>
      query.package?.some((entry) => entry.$["android:name"] === PACKAGE_NAME),
    );
    if (!hasPackage) {
      queries.push({ package: [{ $: { "android:name": PACKAGE_NAME } }] });
    }

    const hasImageCaptureIntent = queries.some((query) =>
      query.intent?.some((intent) =>
        intent.action?.some(
          (action) => action.$["android:name"] === IMAGE_CAPTURE_ACTION,
        ),
      ),
    );
    if (!hasImageCaptureIntent) {
      queries.push({
        intent: [{ action: [{ $: { "android:name": IMAGE_CAPTURE_ACTION } }] }],
      });
    }

    return config;
  });
};
