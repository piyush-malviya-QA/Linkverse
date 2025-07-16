import React from 'react';
import { View, Text, TouchableOpacity, Alert, ActivityIndicator, StyleSheet, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth0 } from 'react-native-auth0';
import { images } from '../../../constants/images';

const LinkverseAuth = () => {
  const { authorize, clearSession, user, error, getCredentials, isLoading } = useAuth0();

  const onLogin = async () => {
    try {
      await authorize();
      let credentials = await getCredentials();
      console.log('Login successful, access token received');
    } catch (e) {
      console.log('Login error:', e);
      Alert.alert('Login Failed', 'Please try again');
    }
  };

  const loggedIn = user !== undefined && user !== null;

  const onLogout = async () => {
    try {
      await clearSession();
    } catch (e) {
      console.log('Log out cancelled');
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <LinearGradient colors={['#F3F4F6', '#E5E7EB']} style={styles.gradient}>
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#6D28D9" />
            <Text style={styles.loadingText}>Loading...</Text>
          </View>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient colors={['#F3F4F6', '#E5E7EB']} style={styles.gradient}>
        <View style={styles.content}>
          <View style={styles.header}>
            <Image source={images.logo} style={styles.logo} resizeMode="contain" />
            <Text style={styles.title}>Welcome to Linkverse</Text>
            <Text style={styles.subtitle}>
              Save, organize, and access your favorite links from anywhere
            </Text>
          </View>

          {!loggedIn && (
            <>
              <View style={styles.features}>
                <View style={styles.feature}>
                  <Text style={styles.featureIcon}>🔗</Text>
                  <Text style={styles.featureText}>Save unlimited links</Text>
                </View>
                <View style={styles.feature}>
                  <Text style={styles.featureIcon}>📱</Text>
                  <Text style={styles.featureText}>Access from any device</Text>
                </View>
                <View style={styles.feature}>
                  <Text style={styles.featureIcon}>🏷️</Text>
                  <Text style={styles.featureText}>Organize with categories</Text>
                </View>
              </View>
            </>
          )}

          {loggedIn && (
            <View style={styles.userInfo}>
              <Text style={styles.welcomeText}>Welcome back!</Text>
              <Text style={styles.userText}>You are logged in as {user.name}</Text>
            </View>
          )}

          {error && (
            <View style={styles.errorContainer}>
              <Text style={styles.errorText}>{error.message}</Text>
            </View>
          )}

          <TouchableOpacity
            onPress={loggedIn ? onLogout : onLogin}
            style={styles.authButton}
          >
            <LinearGradient
              colors={loggedIn ? ['#DC2626', '#B91C1C'] : ['#6D28D9', '#4F46E5']}
              style={styles.gradientButton}
            >
              <Text style={styles.authButtonText}>
                {loggedIn ? 'Log Out' : 'Continue with Auth0'}
              </Text>
            </LinearGradient>
          </TouchableOpacity>

          {!loggedIn && (
            <Text style={styles.disclaimer}>
              By continuing, you agree to our Terms of Service and Privacy Policy
            </Text>
          )}
        </View>
      </LinearGradient>
    </SafeAreaView>
  );
};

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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#6B7280',
  },
  header: {
    alignItems: 'center',
    marginBottom: 48,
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
  features: {
    marginBottom: 48,
    width: '100%',
  },
  feature: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  featureIcon: {
    fontSize: 24,
    marginRight: 16,
  },
  featureText: {
    fontSize: 16,
    color: '#4B5563',
    fontWeight: '500',
  },
  userInfo: {
    alignItems: 'center',
    marginBottom: 48,
    padding: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: 16,
    width: '100%',
  },
  welcomeText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 8,
  },
  userText: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
  },
  errorContainer: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    padding: 16,
    borderRadius: 8,
    marginBottom: 24,
    width: '100%',
  },
  errorText: {
    color: '#DC2626',
    fontSize: 14,
    textAlign: 'center',
  },
  authButton: {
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
  authButtonText: {
    color: 'white',
    fontSize: 18,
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

export default LinkverseAuth;