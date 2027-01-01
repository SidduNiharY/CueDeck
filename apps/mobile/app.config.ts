import type { ConfigContext, ExpoConfig } from 'expo/config';

const APP_SCHEME = 'cuedeck';
const IOS_BUNDLE_ID = 'app.cuedeck.mobile';
const ANDROID_PACKAGE = 'app.cuedeck.mobile';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'CueDeck',
  slug: 'cuedeck-mobile',
  version: '0.1.0',
  orientation: 'portrait',
  scheme: APP_SCHEME,
  userInterfaceStyle: 'automatic',
  newArchEnabled: true,
  splash: {
    backgroundColor: '#FAF8F4',
    resizeMode: 'contain',
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: IOS_BUNDLE_ID,
    associatedDomains: ['applinks:cuedeck.app'],
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      CFBundleURLTypes: [
        {
          CFBundleURLSchemes: [APP_SCHEME],
        },
      ],
    },
  },
  android: {
    package: ANDROID_PACKAGE,
    adaptiveIcon: {
      backgroundColor: '#FAF8F4',
    },
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [
          { scheme: APP_SCHEME },
          { scheme: 'https', host: 'cuedeck.app', pathPrefix: '/item' },
        ],
        category: ['BROWSABLE', 'DEFAULT'],
      },
      {
        action: 'SEND',
        category: ['DEFAULT'],
        data: [
          { mimeType: 'text/plain' },
          { mimeType: 'image/*' },
        ],
      },
      {
        action: 'SEND_MULTIPLE',
        category: ['DEFAULT'],
        data: [{ mimeType: 'image/*' }],
      },
    ],
  },
  web: {
    bundler: 'metro',
    output: 'single',
  },
  plugins: [
    'expo-router',
    [
      'expo-share-intent',
      {
        iosActivationRules: {
          NSExtensionActivationSupportsWebURLWithMaxCount: 1,
          NSExtensionActivationSupportsWebPageWithMaxCount: 1,
          NSExtensionActivationSupportsText: true,
          NSExtensionActivationSupportsImageWithMaxCount: 5,
        },
        iosShareExtensionName: 'Save to CueDeck',
        androidIntentFilters: ['text/*', 'image/*'],
        androidMultiIntentFilters: ['image/*'],
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    router: {
      origin: false,
    },
    apiUrl:
      process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1',
    wsUrl: process.env.EXPO_PUBLIC_WS_URL ?? 'ws://localhost:4000/ws',
    eas: {
      projectId: process.env.EAS_PROJECT_ID ?? 'cuedeck-mobile-project',
    },
  },
});
