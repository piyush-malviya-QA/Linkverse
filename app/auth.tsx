import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTheme } from '../hooks/useTheme';
import { supabase } from '../utils/supabase';
import { EMAIL_CONFIRMED_URL, openPasswordReset } from '../utils/websiteUrls';
import { registerPushToken } from '../utils/pushTokens';
import { validatePassword } from '../utils/passwordStrength';

type Mode = 'signin' | 'signup';

export default function AuthScreen() {
  const T = useTheme();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const isSignUp = mode === 'signup';
  const pwCheck = validatePassword(password);
  const submitDisabled = loading || (isSignUp && !pwCheck.valid);

  const handleSubmit = async () => {
    const trimmed = email.trim();
    if (!trimmed || !password) {
      Alert.alert('Missing details', 'Enter both an email and a password.');
      return;
    }
    setLoading(true);
    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email: trimmed,
          password,
          options: { emailRedirectTo: EMAIL_CONFIRMED_URL },
        });
        if (error) throw error;
        // Empty identities array => the email is already registered (anti-enumeration).
        if (data.user && (data.user.identities?.length ?? 0) === 0) {
          Alert.alert('Account exists', 'That email is already registered. Try signing in.');
          setMode('signin');
          setPassword('');
          return;
        }
        // No session => email confirmation is required; the user is NOT signed in yet.
        if (!data.session) {
          Alert.alert(
            'Check your email',
            'We sent you a confirmation link. Confirm it, then sign in.',
          );
          setMode('signin');
          setPassword('');
          return;
        }
        // A session was returned => confirmation is disabled; they're signed in immediately.
        registerPushToken().catch(() => {});
        router.back();
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmed,
          password,
        });
        if (error) throw error;
        registerPushToken().catch(() => {});
        router.back();
      }
    } catch (e: any) {
      Alert.alert('Something went wrong', e?.message ?? 'Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: T.canvas }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
        <TouchableOpacity
          onPress={() => router.back()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: T.surface,
            borderWidth: 1,
            borderColor: T.hairline,
          }}
        >
          <Ionicons name="chevron-back" size={22} color={T.ink} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}
          keyboardShouldPersistTaps="handled"
        >
          <Text
            style={{
              fontSize: 28,
              fontWeight: '800',
              color: T.ink,
              letterSpacing: -0.5,
            }}
          >
            {isSignUp ? 'Create account' : 'Welcome back'}
          </Text>
          <Text style={{ fontSize: 14, color: T.ink2, marginTop: 6, marginBottom: 28 }}>
            {isSignUp
              ? 'An account is only needed for LinkVerse Pro. On Free, your links stay on this device.'
              : 'Sign in to manage LinkVerse Pro. Your links sync only on Pro, after you agree to store them on our servers.'}
          </Text>

          <Text style={{ fontSize: 12, fontWeight: '600', color: T.ink2, marginBottom: 6 }}>
            Email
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
              marginBottom: 16,
            }}
          />

          <Text style={{ fontSize: 12, fontWeight: '600', color: T.ink2, marginBottom: 6 }}>
            Password
          </Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            placeholderTextColor={T.ink3}
            secureTextEntry
            autoCapitalize="none"
            textContentType={isSignUp ? 'newPassword' : 'password'}
            style={{
              backgroundColor: T.surface,
              borderWidth: 1,
              borderColor: T.hairline,
              borderRadius: 12,
              paddingHorizontal: 14,
              paddingVertical: 14,
              fontSize: 16,
              color: T.ink,
              marginBottom: isSignUp ? 8 : 10,
            }}
          />

          {isSignUp && (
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

          {!isSignUp && (
            <TouchableOpacity
              onPress={() => openPasswordReset().catch(() => {})}
              disabled={loading}
              style={{ alignSelf: 'flex-end', paddingVertical: 4, marginBottom: 14 }}
            >
              <Text style={{ fontSize: 13, color: T.violetBright, fontWeight: '600' }}>Forgot password?</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={handleSubmit}
            disabled={submitDisabled}
            activeOpacity={0.85}
            style={{
              backgroundColor: T.violet,
              borderRadius: 12,
              paddingVertical: 16,
              alignItems: 'center',
              opacity: submitDisabled ? 0.4 : 1,
            }}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>
                {isSignUp ? 'Sign Up' : 'Sign In'}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setMode(isSignUp ? 'signin' : 'signup')}
            disabled={loading}
            style={{ alignItems: 'center', marginTop: 20 }}
          >
            <Text style={{ fontSize: 14, color: T.ink2 }}>
              {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
              <Text style={{ color: T.violetBright, fontWeight: '700' }}>
                {isSignUp ? 'Sign In' : 'Sign Up'}
              </Text>
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
