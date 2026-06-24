import React, { useState, useEffect, useRef, useCallback } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, StyleSheet, Text, View, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AudioEngine, audioEngine } from './src/engine/AudioEngine';
import { storage } from './src/storage';
import type { AppSettings, PadState } from './src/types';

const PAD_LABELS: Record<number, string> = {
  0: 'KICK', 1: 'SNARE', 2: 'HAT', 3: 'OHAT',
  4: 'KICK', 5: 'SNARE', 6: 'HAT', 7: 'SAMP',
  8: 'KICK', 9: 'SNARE', 10: 'HAT', 11: 'SAMP',
  12: 'KICK', 13: 'SNARE', 14: 'HAT', 15: 'SAMP',
};

const PAD_COLORS: Record<string, string> = {
  'KICK': '#ef4444',
  'SNARE': '#f59e0b',
  'HAT': '#06b6d4',
  'OHAT': '#3b82f6',
  'SAMP': '#52525b',
};

export default function App() {
  const [settings, setSettings] = useState<AppSettings>({
    bpm: 120, sensitivity: 0.8, kit: 'acoustic', volume: 0.8,
  });
  const [activePad, setActivePad] = useState<number | null>(null);
  const [isInit, setIsInit] = useState(false);
  const engineRef = useRef<AudioEngine>(audioEngine);

  useEffect(() => {
    (async () => {
      try {
        await engineRef.current.init();
        const saved = await storage.getSettings();
        setSettings(saved);
        setIsInit(true);
      } catch (e) {
        console.error('Init error:', e);
      }
    })();
  }, []);

  const hitPad = useCallback(async (padId: number) => {
    if (!isInit) return;
    engineRef.current.playPad(padId, settings.sensitivity);
    setActivePad(padId);
    setTimeout(() => setActivePad(null), 80);
  }, [isInit, settings.sensitivity]);

  return (
    <GestureHandlerRootView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="light" />

        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.logo}>BEATQUEST</Text>
          <Text style={styles.bpm}>{settings.bpm} BPM</Text>
        </View>

        {/* Pad Grid */}
        <View style={styles.gridContainer}>
          <View style={styles.grid}>
            {Array.from({ length: 16 }).map((_, i) => {
              const label = PAD_LABELS[i];
              const color = PAD_COLORS[label] || '#52525b';
              const isActive = activePad === i;

              return (
                <View
                  key={i}
                  style={[
                    styles.pad,
                    {
                      backgroundColor: isActive ? '#ffffff' : '#18181b',
                      borderColor: isActive ? '#06b6d4' : color,
                      borderBottomWidth: isActive ? 2 : 6,
                      transform: [{ scale: isActive ? 0.92 : 1 }],
                      shadowColor: isActive ? '#06b6d4' : 'transparent',
                      shadowOpacity: isActive ? 1 : 0,
                      shadowRadius: isActive ? 35 : 0,
                    },
                  ]}
                  onTouchEnd={() => hitPad(i)}
                >
                  <Text style={[
                    styles.padLabel,
                    { color: isActive ? '#000000' : color }
                  ]}>
                    {label}
                  </Text>
                  <Text style={[
                    styles.padNumber,
                    { color: isActive ? '#000' : '#3f3f46' }
                  ]}>
                    {i + 1}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Bottom Bar */}
        <View style={styles.bottomBar}>
          <View style={styles.controlRow}>
            <View style={styles.control}>
              <Text style={styles.controlLabel}>BPM</Text>
              <Text style={styles.controlValue}>{settings.bpm}</Text>
            </View>
            <View style={styles.control}>
              <Text style={styles.controlLabel}>VOL</Text>
              <Text style={styles.controlValue}>{Math.round(settings.volume * 100)}%</Text>
            </View>
          </View>
        </View>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  logo: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 18,
    fontWeight: '900',
    color: '#06b6d4',
    letterSpacing: 2,
  },
  bpm: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 14,
    color: '#a1a1aa',
  },
  gridContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: '100%',
    maxWidth: 400,
    aspectRatio: 1,
    gap: 8,
    padding: 16,
    backgroundColor: '#18181b',
    borderRadius: 32,
    borderWidth: 4,
    borderColor: '#0f0f0f',
  },
  pad: {
    width: '22%',
    aspectRatio: 1,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    elevation: 5,
    shadowOffset: { width: 0, height: 4 },
  },
  padLabel: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  padNumber: {
    position: 'absolute',
    top: 4,
    left: 6,
    fontSize: 8,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontWeight: '700',
  },
  bottomBar: {
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  controlRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 40,
  },
  control: {
    alignItems: 'center',
  },
  controlLabel: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 10,
    color: '#71717a',
    letterSpacing: 2,
  },
  controlValue: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 16,
    color: '#e5e5e5',
    fontWeight: 'bold',
  },
});
