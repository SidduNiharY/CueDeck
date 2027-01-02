import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useCueDeckStore } from '../../src/store/cuedeckStore';
import { MOBILE_RADII } from '../../src/theme/palette';
import {
  formatOAuthErrorMessage,
  parseOAuthCallbackParams,
} from '../../src/utils/oauth';

/**
 * Handles native OAuth 2.0 deep-link redirects:
 * `cuedeck://auth/callback?oauth_code=...&provider=google|github`
 */
export default function OAuthCallbackScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    oauth_code?: string;
    code?: string;
    provider?: string;
    error?: string;
  }>();
  const { palette, exchangeOAuthCode } = useCueDeckStore();

  const [status, setStatus] = useState<'exchanging' | 'error'>('exchanging');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    const parsed = parseOAuthCallbackParams(params);

    if (parsed.error) {
      setStatus('error');
      setErrorMessage(formatOAuthErrorMessage(parsed.error, parsed.provider));
      void Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Error,
      ).catch(() => {});
      return;
    }

    if (!parsed.oauthCode) {
      setStatus('error');
      setErrorMessage('Missing one-time OAuth code in callback URL.');
      return;
    }

    void exchangeOAuthCode(parsed.oauthCode, parsed.provider)
      .then(() => {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
        router.replace('/(tabs)');
      })
      .catch((err) => {
        setStatus('error');
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to complete OAuth sign-in.',
        );
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Error,
        ).catch(() => {});
      });
  }, [exchangeOAuthCode, params, router]);

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: palette.bg.canvas }]}
    >
      <View
        style={[
          styles.card,
          {
            backgroundColor: palette.bg.surface,
            borderColor: palette.border.hairline,
          },
        ]}
      >
        {status === 'exchanging' ? (
          <>
            <ActivityIndicator size="large" color={palette.ink.accent} />
            <Text style={[styles.title, { color: palette.ink.primary }]}>
              Completing Sign-In…
            </Text>
            <Text style={[styles.subtitle, { color: palette.ink.secondary }]}>
              Exchanging one-time OAuth code and syncing your CueDeck workspace.
            </Text>
          </>
        ) : (
          <>
            <View
              style={[
                styles.errorIcon,
                { backgroundColor: palette.status.errorBg },
              ]}
            >
              <Ionicons
                name="alert-circle-outline"
                size={28}
                color={palette.status.error}
              />
            </View>
            <Text style={[styles.title, { color: palette.ink.primary }]}>
              Sign-In Interrupted
            </Text>
            <Text style={[styles.subtitle, { color: palette.ink.secondary }]}>
              {errorMessage}
            </Text>
            <View style={styles.actions}>
              <Pressable
                onPress={() => router.replace('/auth')}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: palette.ink.accent },
                ]}
              >
                <Text style={styles.primaryBtnText}>Try Again</Text>
              </Pressable>
              <Pressable
                onPress={() => router.replace('/(tabs)')}
                style={[
                  styles.secondaryBtn,
                  {
                    backgroundColor: palette.bg.muted,
                    borderColor: palette.border.hairline,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.secondaryBtnText,
                    { color: palette.ink.primary },
                  ]}
                >
                  Back to Deck
                </Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: MOBILE_RADII.card,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  errorIcon: {
    width: 52,
    height: 52,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19.5,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
    width: '100%',
  },
  primaryBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FAF8F4',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
