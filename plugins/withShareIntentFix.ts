import { withAndroidManifest } from '@expo/config-plugins';
import type { ExpoConfig } from '@expo/config-types';

const withShareIntentFix = (config: ExpoConfig) =>
  withAndroidManifest(config, (mod) => {
    const application = mod.modResults.manifest.application?.[0];
    if (!application) return mod;

    for (const activity of application.activity ?? []) {
      for (const filter of activity['intent-filter'] ?? []) {
        for (const action of filter.action ?? []) {
          if (action.$ && typeof action.$['android:name'] === 'string') {
            action.$['android:name'] = action.$['android:name'].replace(
              /^(android\.intent\.action\.){2,}/,
              'android.intent.action.',
            );
          }
        }
      }
    }

    return mod;
  });

export default withShareIntentFix;
