/** BeatQuest Mobile — shared types */

export type PadVoice = 'kck' | 'snr' | 'chh' | 'oph' | 'smp';

export interface PadConfig {
  id: number;
  voice: PadVoice;
  label: string;
}

export interface PadState {
  id: number;
  state: 'idle' | 'active' | 'perfect' | 'good' | 'early' | 'late' | 'miss';
}

export interface AppSettings {
  bpm: number;
  sensitivity: number;
  kit: string;
  volume: number;
}

export interface SavedPattern {
  id: string;
  name: string;
  bpm: number;
  notes: NoteEvent[];
  createdAt: string;
}

export interface NoteEvent {
  padId: number;
  time: number; // seconds from start
  velocity: number;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  photo?: string;
  provider: 'google' | 'apple';
}
