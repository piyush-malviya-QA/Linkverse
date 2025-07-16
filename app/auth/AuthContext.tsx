import React, { createContext, useContext, useEffect, useState } from 'react';
import { useAuth0, User } from 'react-native-auth0';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  checkAuthState: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authorize, clearSession, user, getCredentials } = useAuth0();
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const checkAuthState = async () => {
    try {
      setIsLoading(true);
      
      // First check AsyncStorage for existing token
      const storedToken = await AsyncStorage.getItem('accessToken');
      if (storedToken) {
        setIsAuthenticated(true);
        setIsLoading(false);
        return;
      }
      
      // Then check Auth0 credentials
      try {
        const credentials = await getCredentials();
        if (credentials && credentials.accessToken) {
          await AsyncStorage.setItem('accessToken', credentials.accessToken);
          setIsAuthenticated(true);
        } else {
          setIsAuthenticated(false);
        }
      } catch (credError) {
        console.log('Credentials check error:', credError);
        setIsAuthenticated(false);
      }
    } catch (error) {
      console.log('Auth check error:', error);
      await AsyncStorage.removeItem('accessToken');
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async () => {
    try {
      setIsLoading(true);
      const credentials = await authorize();
      
      if (credentials && credentials.accessToken) {
        await AsyncStorage.setItem('accessToken', credentials.accessToken);
        // Add a small delay before setting authenticated to prevent UI conflicts
        setTimeout(() => {
          setIsAuthenticated(true);
          setIsLoading(false);
        }, 200);
      } else {
        setIsLoading(false);
      }
    } catch (error) {
      console.error('Login error:', error);
      setIsLoading(false);
      throw error;
    }
  };

  const logout = async () => {
    try {
      setIsLoading(true);
      await clearSession();
      await AsyncStorage.removeItem('accessToken');
      setIsAuthenticated(false);
    } catch (error) {
      console.error('Logout error:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    // Add a small delay to prevent race conditions with Auth0 initialization
    const timer = setTimeout(() => {
      checkAuthState();
    }, 100);
    
    return () => clearTimeout(timer);
  }, []);

  const value: AuthContextType = {
    user,
    isLoading,
    isAuthenticated,
    login,
    logout,
    checkAuthState,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthProvider;