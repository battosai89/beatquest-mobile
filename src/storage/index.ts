/**
 * Storage — phone-only local storage.
 * Settings via AsyncStorage, patterns via FileSystem.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import type { AppSettings, SavedPattern } from '../types';

const SETTINGS_KEY = '@beatquest/settings';
const PATTERNS_DIR = `${FileSystem.documentDirectory}beatquest/patterns/`;
const RECORDINGS_DIR = `${FileSystem.documentDirectory}beatquest/recordings/`;

const DEFAULT_SETTINGS: AppSettings = {
  bpm: 120,
  sensitivity: 0.8,
  kit: 'acoustic',
  volume: 0.8,
};

export const storage = {
  // ── Settings ──────────────────────────────────
  async getSettings(): Promise<AppSettings> {
    try {
      const raw = await AsyncStorage.getItem(SETTINGS_KEY);
      if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      return DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  },

  async saveSettings(settings: AppSettings): Promise<void> {
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  },

  // ── Patterns ──────────────────────────────────
  async savePattern(pattern: SavedPattern): Promise<void> {
    await FileSystem.makeDirectoryAsync(PATTERNS_DIR, { intermediates: true });
    const path = `${PATTERNS_DIR}${pattern.id}.json`;
    await FileSystem.writeAsStringAsync(path, JSON.stringify(pattern));
  },

  async loadPatterns(): Promise<SavedPattern[]> {
    try {
      await FileSystem.makeDirectoryAsync(PATTERNS_DIR, { intermediates: true });
      const files = await FileSystem.readDirectoryAsync(PATTERNS_DIR);
      const patterns: SavedPattern[] = [];
      for (const file of files) {
        if (file.endsWith('.json')) {
          const data = await FileSystem.readAsStringAsync(`${PATTERNS_DIR}${file}`);
          patterns.push(JSON.parse(data));
        }
      }
      return patterns.sort((a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } catch {
      return [];
    }
  },

  async deletePattern(id: string): Promise<void> {
    try {
      await FileSystem.deleteAsync(`${PATTERNS_DIR}${id}.json`, { idempotent: true });
    } catch {}
  },

  // ── Recordings ────────────────────────────────
  async getRecordingsDir(): Promise<string> {
    await FileSystem.makeDirectoryAsync(RECORDINGS_DIR, { intermediates: true });
    return RECORDINGS_DIR;
  },

  // ── Auth Token ────────────────────────────────
  async saveAuthToken(token: string): Promise<void> {
    await AsyncStorage.setItem('@beatquest/auth_token', token);
  },

  async getAuthToken(): Promise<string | null> {
    return AsyncStorage.getItem('@beatquest/auth_token');
  },

  async clearAuth(): Promise<void> {
    await AsyncStorage.removeItem('@beatquest/auth_token');
    await AsyncStorage.removeItem('@beatquest/user_profile');
  },

  async saveUserProfile(profile: object): Promise<void> {
    await AsyncStorage.setItem('@beatquest/user_profile', JSON.stringify(profile));
  },

  async getUserProfile(): Promise<object | null> {
    const raw = await AsyncStorage.getItem('@beatquest/user_profile');
    return raw ? JSON.parse(raw) : null;
  },
};
