import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.payday.app',
  appName: 'Payday',
  webDir: 'dist',
  backgroundColor: '#0b0c10',
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_payday',
      iconColor: '#8b7cf6',
    },
  },
};

export default config;
