// Example integration for AuthContext.tsx
// This is a complete example showing how to integrate migration support
// Replace your existing AuthContext with this enhanced version

import { Session, User } from '@supabase/supabase-js';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { supabase } from '../utils/supabase';
import { showMigrationPrompt, hasUserMigratedLinks } from '../utils/userLinkMigration';

type AuthContextType = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updateProfile: (data: { name?: string; avatar_url?: string }) => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check for active session on mount
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Sign up with email and password (with migration support)
  const signUp = async (email: string, password: string, fullName: string) => {
    try {
      console.log('🔄 Starting signup process...', { email, fullName });
      setLoading(true);
      
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
          },
        },
      });

      if (error) {
        console.error('❌ Auth signup error:', error);
        throw error;
      }

      if (data.user) {
        console.log('✅ User created successfully');
        
        // After successful sign up, check for migration
        // Wait a moment for auth state to settle
        setTimeout(async () => {
          try {
            if (data.user?.id) {
              // Always show migration prompt for new users (they can't have migrated before)
              await showMigrationPrompt(data.user.id);
            }
          } catch (migrationError) {
            // Migration failed, but don't prevent signup
            console.log('Migration check failed:', migrationError);
          }
        }, 1000);
      }
      
    } catch (error: any) {
      console.error('❌ Complete signup error:', error);
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  // Sign in with email and password (with migration support)
  const signIn = async (email: string, password: string) => {
    try {
      setLoading(true);
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;
      
      // After successful sign in, check for migration
      // Wait a moment for auth state to settle
      setTimeout(async () => {
        try {
          const userId = (await supabase.auth.getUser()).data.user?.id;
          if (userId) {
            // Check if this user has already migrated their links
            const alreadyMigrated = await hasUserMigratedLinks(userId);
            
            if (!alreadyMigrated) {
              // Show migration prompt for new authenticated users
              await showMigrationPrompt(userId);
            }
          }
        } catch (migrationError) {
          // Migration failed, but don't prevent login
          console.log('Migration check failed:', migrationError);
        }
      }, 1000);
      
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  // Sign out
  const signOut = async () => {
    try {
      setLoading(true);
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  // Reset password
  const resetPassword = async (email: string) => {
    try {
      setLoading(true);
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: 'linkverse://reset-password',
      });
      if (error) throw error;
      Alert.alert('Success', 'Password reset instructions sent to your email');
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  // Update user profile
  const updateProfile = async (data: { name?: string; avatar_url?: string }) => {
    try {
      setLoading(true);
      if (!user) throw new Error('No user logged in');

      // Update auth user metadata instead of separate profiles table
      const { error } = await supabase.auth.updateUser({
        data: {
          full_name: data.name,
          avatar_url: data.avatar_url,
        }
      });

      if (error) throw error;
      Alert.alert('Success', 'Profile updated successfully');
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return React.createElement(
    AuthContext.Provider,
    {
      value: {
        user,
        session,
        loading,
        signUp,
        signIn,
        signOut,
        resetPassword,
        updateProfile,
      }
    },
    children
  );
}

// Custom hook to use the auth context
export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
