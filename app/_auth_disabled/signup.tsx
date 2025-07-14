import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Alert, ActivityIndicator, StyleSheet, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, Link } from 'expo-router';
import { useAuth } from './AuthContext';
import { images } from '../../constants/images';

export default function SignupScreen() {
  const { login } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleSignup = async () => {
    try {
      setIsLoading(true);
      await login(); // Auth0 handles both login and signup
      router.replace('/');
    } catch (error) {
      console.error('Signup error:', error);
      Alert.alert('Signup Failed', 'Please try again');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient colors={['#F3F4F6', '#E5E7EB']} style={styles.gradient}>
        <View style={styles.content}>
          <View style={styles.header}>
            <Image source={images.logo} style={styles.logo} resizeMode="contain" />
            <Text style={styles.title}>Join Linkverse</Text>
            <Text style={styles.subtitle}>
              Create your account and start organizing your digital life
            </Text>
          </View>

          <View style={styles.benefits}>
            <View style={styles.benefit}>
              <Text style={styles.benefitIcon}>✨</Text>
              <View style={styles.benefitContent}>
                <Text style={styles.benefitTitle}>Smart Organization</Text>
                <Text style={styles.benefitDescription}>Automatically categorize and organize your links</Text>
              </View>
            </View>
            <View style={styles.benefit}>
              <Text style={styles.benefitIcon}>🔒</Text>
              <View style={styles.benefitContent}>
                <Text style={styles.benefitTitle}>Secure & Private</Text>
                <Text style={styles.benefitDescription}>Your data is encrypted and secure</Text>
              </View>
            </View>
            <View style={styles.benefit}>
              <Text style={styles.benefitIcon}>🌐</Text>
              <View style={styles.benefitContent}>
                <Text style={styles.benefitTitle}>Access Anywhere</Text>
                <Text style={styles.benefitDescription}>Sync across all your devices</Text>
              </View>
            </View>
          </View>

          <TouchableOpacity
            onPress={handleSignup}
            disabled={isLoading}
            style={styles.signupButton}
          >
            <LinearGradient
              colors={['#6D28D9', '#4F46E5']}
              style={[styles.gradientButton, isLoading && styles.buttonDisabled]}
            >
              {isLoading ? (
                <ActivityIndicator color="white" size="small" />
              ) : (
                <Text style={styles.signupButtonText}>
                  Create Account
                </Text>
              )}
            </LinearGradient>
          </TouchableOpacity>

          <View style={styles.loginPrompt}>
            <Text style={styles.loginPromptText}>Already have an account? </Text>
            <Link href="/auth/login" asChild>
              <TouchableOpacity>
                <Text style={styles.loginLink}>Sign In</Text>
              </TouchableOpacity>
            </Link>
          </View>

          <Text style={styles.disclaimer}>
            By creating an account, you agree to our Terms of Service and Privacy Policy
          </Text>
        </View>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  gradient: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logo: {
    width: 80,
    height: 80,
    marginBottom: 24,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 16,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 24,
  },
  benefits: {
    marginBottom: 40,
    width: '100%',
  },
  benefit: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 20,
    paddingHorizontal: 16,
  },
  benefitIcon: {
    fontSize: 24,
    marginRight: 16,
    marginTop: 2,
  },
  benefitContent: {
    flex: 1,
  },
  benefitTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 4,
  },
  benefitDescription: {
    fontSize: 14,
    color: '#6B7280',
    lineHeight: 20,
  },
  signupButton: {
    width: '100%',
    maxWidth: 300,
    marginBottom: 24,
  },
  gradientButton: {
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  signupButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '600',
  },
  loginPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  loginPromptText: {
    fontSize: 16,
    color: '#6B7280',
  },
  loginLink: {
    fontSize: 16,
    color: '#4F46E5',
    fontWeight: '600',
  },
  disclaimer: {
    fontSize: 12,
    color: '#9CA3AF',
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 16,
  },
});