import React, { useEffect } from 'react';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  ShareIntentProvider,
  useShareIntentContext,
} from 'expo-share-intent';
import { CueDeckProvider, useCueDeckStore } from '../src/store/cuedeckStore';
import '../global.css';

function RootNavigator() {
  const router = useRouter();
  const { hasShareIntent } = useShareIntentContext();
  const { themeMode, palette } = useCueDeckStore();

  useEffect(() => {
    if (hasShareIntent) {
      router.push('/share');
    }
  }, [hasShareIntent, router]);

  return (
    <>
      <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.bg.canvas },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="share"
          options={{
            presentation: 'modal',
            headerShown: false,
            animation: 'fade',
          }}
        />
        <Stack.Screen
          name="item/[id]"
          options={{
            headerShown: false,
          }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ShareIntentProvider
        options={{
          debug: false,
          resetOnBackground: true,
        }}
      >
        <CueDeckProvider>
          <RootNavigator />
        </CueDeckProvider>
      </ShareIntentProvider>
    </SafeAreaProvider>
  );
}
