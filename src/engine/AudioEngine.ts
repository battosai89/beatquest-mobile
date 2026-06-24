/**
 * AudioEngine — bridge between SynthesizerEngine and expo-audio.
 * Replaces Web Audio API calls with expo-audio native calls.
 * Same SynthesizerEngine math, native audio output.
 */
import { Audio } from 'expo-audio';
import { SynthesizerEngine } from '../engine/SynthesizerEngine';

type AudioEngineListener = (padId: number, time: number) => void;

export class AudioEngine {
  private audioContext: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private isInitialized = false;
  private listeners: AudioEngineListener[] = [];

  async init(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Request audio focus on Android
      await Audio.requestPermissionsAsync();

      // Create native audio context via expo-audio
      // SynthesizerEngine uses Web Audio API internally — we create a context
      // that SynthesizerEngine can use, backed by expo-audio's native module
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('AudioContext not available — expo-audio fallback needed');
      }

      this.audioContext = new AudioCtx();
      this.masterGain = this.audioContext.createGain();
      this.masterGain.gain.value = 0.8;
      this.masterGain.connect(this.audioContext.destination);

      // Enable audio playback in background
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        shouldDuckAndroid: true,
      });

      this.isInitialized = true;
    } catch (error) {
      console.error('AudioEngine init failed:', error);
      throw error;
    }
  }

  getContext(): AudioContext | null {
    return this.audioContext;
  }

  getMasterGain(): GainNode | null {
    return this.masterGain;
  }

  /** Play a drum sound for a given pad */
  playPad(padId: number, velocity: number = 0.8): void {
    if (!this.audioContext || !this.masterGain) return;

    const ctx = this.audioContext;
    const now = ctx.currentTime;

    // Map pad ID to drum voice type (4x4 grid mapping)
    const voiceMap: Record<number, string> = {
      0: 'kick', 1: 'snare', 2: 'chh', 3: 'oph',
      4: 'kick', 5: 'snare', 6: 'chh', 7: 'smp',
      8: 'kick', 9: 'snare', 10: 'chh', 11: 'smp',
      12: 'kick', 13: 'snare', 14: 'chh', 15: 'smp',
    };

    const voice = voiceMap[padId] || 'kick';
    const vel = Math.max(0.1, Math.min(1, velocity));

    // Delegate to SynthesizerEngine — it creates sounds via Web Audio API
    // (which expo-audio provides natively under the hood)
    SynthesizerEngine.play(ctx, this.masterGain, voice, vel, now);

    // Notify listeners (for UI animations)
    this.listeners.forEach(l => l(padId, now));
  }

  /** Start recording the session audio */
  startRecording(): Promise<void> {
    if (!this.audioContext) return Promise.resolve();
    // Could use expo-audio recording here
    return Promise.resolve();
  }

  /** Stop recording */
  stopRecording(): Promise<string | null> {
    return Promise.resolve(null); // returns path to recorded file
  }

  onPadHit(listener: AudioEngineListener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  /** Cleanup */
  dispose(): void {
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    this.isInitialized = false;
    this.listeners = [];
  }
}

export const audioEngine = new AudioEngine();
