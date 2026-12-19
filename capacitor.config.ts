import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.amelendo.trailnavigator',
  appName: 'Trail Navigator',
  webDir: 'dist',
  android: {
    // Sans ce pont classique, le GPS s'arrête après ~5 min écran éteint.
    useLegacyBridge: true,
  },
};

export default config;
