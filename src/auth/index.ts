/**
 * Auth — Google & Apple OAuth via expo-auth-session.
 * Stores tokens locally, no backend.
 */
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform } from 'react-native';
import { storage } from '../storage';
import type { UserProfile } from '../types';

WebBrowser.maybeCompleteAuthSession();

export type AuthProvider = 'google' | 'apple';

export interface AuthResult {
  success: boolean;
  user?: UserProfile;
  error?: string;
}

export function useGoogleAuth() {
  return Google.useAuthRequest({
    iosClientId: 'YOUR_IOS_CLIENT_ID.apps.googleusercontent.com',
    androidClientId: 'YOUR_ANDROID_CLIENT_ID.apps.googleusercontent.com',
    webClientId: 'YOUR_WEB_CLIENT_ID.apps.googleusercontent.com',
  });
}

export async function handleGoogleResponse(
  authentication: any
): Promise<AuthResult> {
  try {
    const token = authentication.accessToken;
    const url = 'https://www.googleapis.com/oauth2/v2/userinfo';
    const authHeader = 'Bearer ' + token;
    const response = await fetch(url, {
      headers: { Authorization: authHeader ***    }),
    });
    const userInfo = await response.json();

    const user: UserProfile = {
      id: userInfo.id,
      name: userInfo.name || 'User',
      email: userInfo.email,
      photo: userInfo.picture,
      provider: 'google',
    };

    await storage.saveAuthToken(token);
    await storage.saveUserProfile(user);

    return { success: true, user };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function signInWithApple(): Promise<AuthResult> {
  if (Platform.OS !== 'ios') {
    return { success: false, error: 'Apple Sign-In is only available on iOS' };
  }

  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });

    const user: UserProfile = {
      id: credential.user,
      name: credential.fullName?.nickname ||
            credential.fullName?.givenName ||
            'Apple User',
      email: credential.email || '',
      provider: 'apple',
    };

    await storage.saveUserProfile(user);

    return { success: true, user };
  } catch (error: any) {
    if (error.code === 'ERR_CANCELED') {
      return { success: false, error: 'Sign in cancelled' };
    }
    return { success: false, error: error.message };
  }
}

export async function getStoredAuth(): Promise<UserProfile | null> {
  const profile = await storage.getUserProfile();
  return profile as UserProfile | null;
}

export async function logout(): Promise<void> {
  await storage.clearAuth();
}