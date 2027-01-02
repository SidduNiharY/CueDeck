import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { OAuthProvider } from '@cuedeck/types';
import { useCueDeckStore } from '../src/store/cuedeckStore';
import { MOBILE_RADII } from '../src/theme/palette';

export default function AuthScreen() {
  const router = useRouter();
  const {
    user,
    oauthProviders,
    palette,
    startOAuthSignIn,
    signInWithEmail,
    signOut,
  } = useCueDeckStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busyProvider, setBusyProvider] = useState<OAuthProvider | 'email' | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleOAuth = async (provider: OAuthProvider) => {
    if (busyProvider) return;
    setBusyProvider(provider);
    setErrorMsg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      const outcome = await startOAuthSignIn(provider);
      if (outcome.mode === 'demo_signed_in') {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
        router.replace('/(tabs)');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to start sign-in.',
      );
    } finally {
      setBusyProvider(null);
    }
  };

  const handleEmailSignIn = async () => {
    if (!email.trim() || !password || busyProvider) return;
    setBusyProvider('email');
    setErrorMsg(null);
    try {
      await signInWithEmail(email, password);
      void Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      ).catch(() => {});
      router.replace('/(tabs)');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Invalid email or password.',
      );
    } finally {
      setBusyProvider(null);
    }
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: palette.bg.canvas }]}
      edges={['top', 'bottom']}
    >
      <View
        style={[
          styles.header,
          { borderBottomColor: palette.border.hairline },
        ]}
      >
        <View style={styles.brandRow}>
          <View
            style={[styles.brandMark, { backgroundColor: palette.ink.accent }]}
          >
            <Ionicons name="layers" size={14} color="#FAF8F4" />
          </View>
          <Text style={[styles.headerTitle, { color: palette.ink.primary }]}>
            CueDeck Account
          </Text>
        </View>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Close Account"
        >
          <Ionicons name="close" size={22} color={palette.ink.secondary} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {user ? (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: palette.bg.surface,
                  borderColor: palette.border.hairline,
                },
              ]}
            >
              <View style={styles.profileRow}>
                <View
                  style={[
                    styles.avatar,
                    { backgroundColor: palette.ink.accentSoft },
                  ]}
                >
                  <Text style={[styles.avatarText, { color: palette.ink.accent }]}>
                    {user.displayName.slice(0, 2).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.profileName, { color: palette.ink.primary }]}
                  >
                    {user.displayName}
                  </Text>
                  <Text
                    style={[
                      styles.profileEmail,
                      { color: palette.ink.secondary },
                    ]}
                  >
                    {user.email}
                  </Text>
                </View>
                <View
                  style={[
                    styles.modeBadge,
                    {
                      backgroundColor:
                        user.mode === 'live'
                          ? palette.status.liveBg
                          : palette.status.demoBg,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.modeBadgeText,
                      {
                        color:
                          user.mode === 'live'
                            ? palette.status.live
                            : palette.ink.secondary,
                      },
                    ]}
                  >
                    {user.mode === 'live' ? 'Live Sync' : 'Local Studio'}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={() => {
                  void signOut();
                }}
                style={[
                  styles.signOutBtn,
                  {
                    backgroundColor: palette.bg.muted,
                    borderColor: palette.border.hairline,
                  },
                ]}
              >
                <Ionicons
                  name="log-out-outline"
                  size={16}
                  color={palette.ink.primary}
                />
                <Text
                  style={[styles.signOutText, { color: palette.ink.primary }]}
                >
                  Sign Out
                </Text>
              </Pressable>
            </View>
          ) : null}

          <View
            style={[
              styles.card,
              {
                backgroundColor: palette.bg.surface,
                borderColor: palette.border.hairline,
              },
            ]}
          >
            <Text style={[styles.heading, { color: palette.ink.primary }]}>
              Sync across iPhone, Android, Mac & Web
            </Text>
            <Text style={[styles.subheading, { color: palette.ink.secondary }]}>
              Continue with Google or GitHub for 1-tap cross-device sync, or use
              email below.
            </Text>

            {/* Google OAuth Button */}
            <Pressable
              onPress={() => void handleOAuth('google')}
              disabled={busyProvider !== null}
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
              style={({ pressed }) => [
                styles.oauthBtn,
                {
                  backgroundColor: palette.bg.elevated,
                  borderColor: palette.border.strong,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}
            >
              {busyProvider === 'google' ? (
                <ActivityIndicator size="small" color={palette.ink.primary} />
              ) : (
                <View style={styles.googleBadge}>
                  <Text style={styles.googleG}>G</Text>
                </View>
              )}
              <Text
                style={[styles.oauthLabel, { color: palette.ink.primary }]}
              >
                Continue with Google
              </Text>
              <Text style={[styles.oauthHint, { color: palette.ink.tertiary }]}>
                {oauthProviders.google ? 'Live' : 'Demo'}
              </Text>
            </Pressable>

            {/* GitHub OAuth Button */}
            <Pressable
              onPress={() => void handleOAuth('github')}
              disabled={busyProvider !== null}
              accessibilityRole="button"
              accessibilityLabel="Continue with GitHub"
              style={({ pressed }) => [
                styles.oauthBtn,
                {
                  backgroundColor: palette.bg.elevated,
                  borderColor: palette.border.strong,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}
            >
              {busyProvider === 'github' ? (
                <ActivityIndicator size="small" color={palette.ink.primary} />
              ) : (
                <Ionicons
                  name="logo-github"
                  size={19}
                  color={palette.ink.primary}
                />
              )}
              <Text
                style={[styles.oauthLabel, { color: palette.ink.primary }]}
              >
                Continue with GitHub
              </Text>
              <Text style={[styles.oauthHint, { color: palette.ink.tertiary }]}>
                {oauthProviders.github ? 'Live' : 'Demo'}
              </Text>
            </Pressable>

            {!oauthProviders.google && !oauthProviders.github ? (
              <Text style={[styles.envHint, { color: palette.ink.tertiary }]}>
                Local Studio mode: tapping Google or GitHub signs into a Demo
                account. Set GOOGLE_CLIENT_ID / GITHUB_CLIENT_ID on the API for
                live OAuth (`cuedeck://auth/callback`).
              </Text>
            ) : null}

            {/* Divider */}
            <View style={styles.dividerRow}>
              <View
                style={[
                  styles.dividerLine,
                  { backgroundColor: palette.border.hairline },
                ]}
              />
              <Text
                style={[styles.dividerText, { color: palette.ink.tertiary }]}
              >
                or continue with email
              </Text>
              <View
                style={[
                  styles.dividerLine,
                  { backgroundColor: palette.border.hairline },
                ]}
              />
            </View>

            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@domain.dev"
              placeholderTextColor={palette.ink.tertiary}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg.canvas,
                  borderColor: palette.border.hairline,
                  color: palette.ink.primary,
                },
              ]}
            />

            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor={palette.ink.tertiary}
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg.canvas,
                  borderColor: palette.border.hairline,
                  color: palette.ink.primary,
                },
              ]}
            />

            {errorMsg ? (
              <Text style={[styles.errorText, { color: palette.status.error }]}>
                {errorMsg}
              </Text>
            ) : null}

            <Pressable
              onPress={() => void handleEmailSignIn()}
              disabled={!email.trim() || !password || busyProvider !== null}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor:
                    email.trim() && password
                      ? palette.ink.accent
                      : palette.bg.muted,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}
            >
              <Text
                style={[
                  styles.primaryBtnText,
                  {
                    color:
                      email.trim() && password
                        ? '#FAF8F4'
                        : palette.ink.tertiary,
                  },
                ]}
              >
                {busyProvider === 'email' ? 'Signing in…' : 'Sign In'}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  brandMark: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  content: {
    padding: 18,
    gap: 16,
  },
  card: {
    borderRadius: MOBILE_RADII.card,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '700',
  },
  profileName: {
    fontSize: 15,
    fontWeight: '700',
  },
  profileEmail: {
    fontSize: 12.5,
  },
  modeBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  modeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  signOutBtn: {
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  signOutText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  heading: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  subheading: {
    fontSize: 13,
    lineHeight: 18.5,
    marginBottom: 4,
  },
  oauthBtn: {
    minHeight: 48,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  googleBadge: {
    width: 22,
    height: 22,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(28, 25, 23, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleG: {
    color: '#4285F4',
    fontSize: 13,
    fontWeight: '800',
  },
  oauthLabel: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
  },
  oauthHint: {
    fontSize: 11,
    fontWeight: '600',
  },
  envHint: {
    fontSize: 11.5,
    lineHeight: 16.5,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 4,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14.5,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  primaryBtn: {
    minHeight: 46,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
