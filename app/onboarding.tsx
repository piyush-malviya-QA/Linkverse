import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  PanResponder,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useTheme } from '../hooks/useTheme';
import { supabase } from '../utils/supabase';
import { EMAIL_CONFIRMED_URL, openPasswordReset } from '../utils/websiteUrls';
import { registerPushToken } from '../utils/pushTokens';
import { validatePassword } from '../utils/passwordStrength';

type Slide = {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
};

const SLIDES: Slide[] = [
  { key: 'welcome', icon: 'planet-outline', title: 'Welcome to Linkverse', body: 'Your personal universe of saved links — organized, searchable, and always alive.' },
  { key: 'save', icon: 'add-circle-outline', title: 'Save from anywhere', body: 'Add links in-app or share straight from any other app with the quick-save extension.' },
  { key: 'organize', icon: 'pricetags-outline', title: 'Collections & Tags', body: 'Sort every link into collections and tag it on the way in — no mess later.' },
  { key: 'browse', icon: 'albums-outline', title: 'Browse your collections', body: 'Flip through everything you saved, grouped the way you think about it.' },
  { key: 'search', icon: 'search-outline', title: 'Search anything', body: 'Find any link instantly with full-text search and smart filters.' },
  { key: 'resurface', icon: 'sparkles-outline', title: 'Resurface reminders', body: 'Rediscover links you forgot about, surfaced right when they matter.' },
  { key: 'deadlinks', icon: 'pulse-outline', title: 'Dead link checker', body: 'We watch your links in the background and tell you the moment one breaks.' },
  { key: 'privacy', icon: 'shield-checkmark-outline', title: 'Your links stay on your device', body: 'On Free, everything you save stays on this device. Nothing is uploaded and no account is needed. Sync across devices is a Pro feature. Anonymous crash reports help us fix bugs — opt out anytime in Settings.' },
];

const AUTH_INDEX = SLIDES.length; // the 8th page is the inline auth step

export default function OnboardingScreen() {
  const T = useTheme();
  const [index, setIndex] = useState(0);
  // Keep a ref in sync so the PanResponder (created once) always reads the latest index.
  const indexRef = useRef(0);
  indexRef.current = index;

  // Inline auth step state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signUpMode, setSignUpMode] = useState(false);
  const [loading, setLoading] = useState(false);

  const goTo = (i: number) => {
    const clamped = Math.max(0, Math.min(AUTH_INDEX, i));
    if (clamped === indexRef.current) return;
    setIndex(clamped);
  };

  const onAuthStep = index >= AUTH_INDEX;
  const pwCheck = validatePassword(password);
  const authSubmitDisabled = loading || (signUpMode && !pwCheck.valid);

  // Horizontal swipe to move between pages (disabled on the auth step so it
  // doesn't fight the text inputs).
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        indexRef.current < AUTH_INDEX &&
        Math.abs(g.dx) > 24 &&
        Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderRelease: (_, g) => {
        if (g.dx <= -50) goTo(indexRef.current + 1);
        else if (g.dx >= 50) goTo(indexRef.current - 1);
      },
    }),
  ).current;

  const completeOnboarding = async () => {
    await AsyncStorage.setItem('onboarding_complete', 'true');
    router.replace('/(tabs)');
  };

  const handleAuth = async () => {
    const trimmed = email.trim();
    if (!trimmed || !password) {
      Alert.alert('Missing details', 'Enter both an email and a password.');
      return;
    }
    setLoading(true);
    try {
      if (signUpMode) {
        const { data, error } = await supabase.auth.signUp({
          email: trimmed,
          password,
          options: { emailRedirectTo: EMAIL_CONFIRMED_URL },
        });
        if (error) throw error;
        // Supabase returns a user with an empty identities array when the email
        // already exists (anti-enumeration) — surface that instead of pretending it worked.
        if (data.user && (data.user.identities?.length ?? 0) === 0) {
          Alert.alert('Account exists', 'That email is already registered. Try signing in.');
          setSignUpMode(false);
          setPassword('');
          return;
        }
        // No session => email confirmation is required. The user is NOT signed in;
        // keep them out of the app until they confirm and sign in.
        if (!data.session) {
          Alert.alert(
            'Confirm your email',
            'We sent a confirmation link to your email. Confirm it, then sign in.',
          );
          setSignUpMode(false);
          setPassword('');
          return;
        }
        // A session was returned => confirmation is disabled on the project; they're signed in.
        registerPushToken().catch(() => {});
        await completeOnboarding();
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({ email: trimmed, password });
      if (error) throw error;
      registerPushToken().catch(() => {});
      await completeOnboarding();
    } catch (e: any) {
      Alert.alert('Something went wrong', e?.message ?? 'Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const renderSlide = (item: Slide) => (
    <View style={{ flex: 1, paddingHorizontal: 32, justifyContent: 'center', alignItems: 'center' }}>
      <LinearGradient
        colors={['#7C3AED', '#A855F7']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: 120,
          height: 120,
          borderRadius: 32,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 40,
        }}
      >
        <Ionicons name={item.icon} size={56} color="#fff" />
      </LinearGradient>
      <Text
        style={{
          fontSize: 28,
          fontWeight: '800',
          color: T.ink,
          textAlign: 'center',
          letterSpacing: -0.5,
          marginBottom: 14,
        }}
      >
        {item.title}
      </Text>
      <Text style={{ fontSize: 16, color: T.ink2, textAlign: 'center', lineHeight: 24 }}>
        {item.body}
      </Text>
    </View>
  );

  const renderAuth = () => (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1 }}
    >
      <View style={{ paddingHorizontal: 32, justifyContent: 'center', flex: 1 }}>
        <Text style={{ fontSize: 26, fontWeight: '800', color: T.ink, letterSpacing: -0.5 }}>
          {signUpMode ? 'Create an account' : 'Sign in'}
        </Text>
        <Text style={{ fontSize: 15, color: T.ink2, marginTop: 8, marginBottom: 24, lineHeight: 22 }}>
          An account is only needed for LinkVerse Pro. With Pro, your links are stored on our servers so they can sync across your devices. On Free they stay on this device only.
        </Text>

        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          placeholderTextColor={T.ink3}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          style={{
            backgroundColor: T.surface,
            borderWidth: 1,
            borderColor: T.hairline,
            borderRadius: 12,
            paddingHorizontal: 14,
            paddingVertical: 14,
            fontSize: 16,
            color: T.ink,
            marginBottom: 14,
          }}
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          placeholderTextColor={T.ink3}
          secureTextEntry
          autoCapitalize="none"
          textContentType={signUpMode ? 'newPassword' : 'password'}
          style={{
            backgroundColor: T.surface,
            borderWidth: 1,
            borderColor: T.hairline,
            borderRadius: 12,
            paddingHorizontal: 14,
            paddingVertical: 14,
            fontSize: 16,
            color: T.ink,
            marginBottom: signUpMode ? 8 : 10,
          }}
        />

        {signUpMode && (
          <View style={{ marginBottom: 16, gap: 4 }}>
            <Text style={{ fontSize: 12, color: pwCheck.minLength ? T.ink3 : T.dead }}>
              {pwCheck.minLength ? '\u2713' : '\u25CB'} At least 12 characters
            </Text>
            <Text style={{ fontSize: 12, color: pwCheck.hasUpper ? T.ink3 : T.dead }}>
              {pwCheck.hasUpper ? '\u2713' : '\u25CB'} At least one uppercase letter
            </Text>
            <Text style={{ fontSize: 12, color: pwCheck.hasLower ? T.ink3 : T.dead }}>
              {pwCheck.hasLower ? '\u2713' : '\u25CB'} At least one lowercase letter
            </Text>
            <Text style={{ fontSize: 12, color: pwCheck.hasDigit ? T.ink3 : T.dead }}>
              {pwCheck.hasDigit ? '\u2713' : '\u25CB'} At least one digit
            </Text>
          </View>
        )}

        {!signUpMode && (
          <TouchableOpacity
            onPress={() => openPasswordReset().catch(() => {})}
            disabled={loading}
            style={{ alignSelf: 'flex-end', paddingVertical: 4, marginBottom: 14 }}
          >
            <Text style={{ fontSize: 13, color: T.violetBright, fontWeight: '600' }}>Forgot password?</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={handleAuth}
          disabled={authSubmitDisabled}
          activeOpacity={0.85}
          style={{
            backgroundColor: T.violet,
            borderRadius: 12,
            paddingVertical: 16,
            alignItems: 'center',
            opacity: authSubmitDisabled ? 0.4 : 1,
          }}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>
              {signUpMode ? 'Sign Up' : 'Sign In'}
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setSignUpMode((m) => !m)}
          disabled={loading}
          style={{ alignItems: 'center', marginTop: 16 }}
        >
          <Text style={{ fontSize: 14, color: T.ink2 }}>
            {signUpMode ? 'Already have an account? ' : 'Need an account? '}
            <Text style={{ color: T.violetBright, fontWeight: '700' }}>
              {signUpMode ? 'Sign In' : 'Sign Up'}
            </Text>
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={completeOnboarding}
          disabled={loading}
          style={{ alignItems: 'center', marginTop: 24 }}
        >
          <Text style={{ fontSize: 15, fontWeight: '600', color: T.ink3 }}>Continue without an account</Text>
          <Text style={{ fontSize: 12, color: T.ink3, marginTop: 4 }}>Free — your links stay on this device</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: T.canvas }}>
      {/* Top bar: Skip → jumps to the auth step */}
      <View style={{ height: 44, justifyContent: 'center', alignItems: 'flex-end', paddingHorizontal: 20 }}>
        {!onAuthStep && (
          <TouchableOpacity onPress={() => goTo(AUTH_INDEX)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: T.ink2 }}>Skip</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Page area — content is a pure function of `index`, so buttons/swipe can't desync */}
      <View style={{ flex: 1 }} {...panResponder.panHandlers}>
        {onAuthStep ? renderAuth() : renderSlide(SLIDES[index])}
      </View>

      {/* Dot indicator (slides only — auth step has no dot) */}
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, height: 24 }}>
        {!onAuthStep &&
          SLIDES.map((_, i) => (
            <View
              key={i}
              style={{
                width: i === index ? 22 : 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: i === index ? T.violet : T.hairlineStrong,
              }}
            />
          ))}
      </View>

      {/* Bottom Next button (hidden on the auth step) */}
      <View style={{ height: 80, paddingHorizontal: 24, justifyContent: 'center' }}>
        {!onAuthStep && (
          <TouchableOpacity
            onPress={() => goTo(index + 1)}
            activeOpacity={0.85}
            style={{
              backgroundColor: T.violet,
              borderRadius: 14,
              paddingVertical: 16,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>
              {index === SLIDES.length - 1 ? 'Get started' : 'Next'}
            </Text>
            <Ionicons name="arrow-forward" size={18} color="#fff" />
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}
