/**
 * Zero-Sample Web Audio Synthesizer Engine
 * Modeled on analog circuits (Akai MPC, Roland TR-808, LinnDrum, and electric Rhodes keyboards)
 * Generates low-latency sounds on-the-fly without needing any heavy sample files.
 */
export class SynthesizerEngine {
  private static activeNodes: Set<{ stop: (time: number) => void }> = new Set();
  /** Mute groups — keyed by group name, values are sets of gain/osc nodes */
  private static activeGroups: Map<string, Set<{ stop: (t: number) => void }>> = new Map();
  /** Track filter/gain nodes for cleanup — these need disconnect() not stop() */
  private static activeConnections: Set<AudioNode> = new Set();

  /**
   * Stop all active synthesized sounds (MIDI Panic)
   */
  static stopAll(ctx: AudioContext): void {
    const now = ctx.currentTime;
    this.activeNodes.forEach(node => {
      try {
        node.stop(now);
      } catch {
        // Node might already be stopped
      }
    });
    this.activeConnections.forEach(node => {
      try { node.disconnect(); } catch { /* already disconnected */ }
    });
    this.activeNodes.clear();
    this.activeGroups.clear();
    this.activeConnections.clear();
  }

  /**
   * Stop all nodes in a mute group (e.g., cut off open hat when closed hat plays)
   * NOTE: Use the SAME AudioContext for all calls — this engine is single-context.
   */
  static stopGroup(groupName: string, ctx: AudioContext): void {
    const now = ctx.currentTime;
    const group = this.activeGroups.get(groupName);
    if (group) {
      group.forEach(node => {
        try { node.stop(now); } catch { /* already stopped */ }
        this.activeNodes.delete(node);
      });
      group.clear();
      this.activeGroups.delete(groupName); // Remove empty group key to prevent leak
    }
  }

  /** Register a filter or gain node for cleanup on stopAll */
  private static registerConnection(node: AudioNode): void {
    this.activeConnections.add(node);
  }

  /** Remove a filter or gain node from cleanup tracking */
  private static unregisterConnection(node: AudioNode): void {
    this.activeConnections.delete(node);
  }

  /** Disconnect and unregister a connection node */
  private static cleanupConnection(node: AudioNode): void {
    try { node.disconnect(); } catch { /* already disconnected */ }
    this.activeConnections.delete(node);
  }

  /** Remove a node from the global set and any mute groups */
  private static unregisterNode(node: { stop: (t: number) => void }): void {
    this.activeNodes.delete(node);
    for (const group of this.activeGroups.values()) {
      group.delete(node);
    }
  }

  /** Register a node in both the global active set AND a mute group */
  private static registerNode(node: { stop: (t: number) => void }, muteGroup?: string): void {
    this.activeNodes.add(node);
    if (muteGroup) {
      if (!this.activeGroups.has(muteGroup)) {
        this.activeGroups.set(muteGroup, new Set());
      }
      this.activeGroups.get(muteGroup)!.add(node);
    }
  }

  /**
   * Procedurally play a synthesized drum voice or Rhodes chord instrument.
   * @param voice Voice key (e.g. 'kick', 'snare', 'closed-hat', 'open-hat', 'bass', 'vocal', 'perc', 'chord-N')
   * @param ctx Active browser AudioContext
   * @param selectedKit Core sound kit preset ('acoustic' | '808' | 'linndrum')
   * @param volume Normal scale multiplier volume (0.0 to 1.0)
   * @param timeOffsetSecs Scheduled delay in seconds for high-precision Web Audio queuing
   * @param muteGroup Optional group name — when set, all other sounds in the same group stop instantly
   */
  static play(
    voice: string,
    ctx: AudioContext,
    selectedKit: string = "acoustic",
    volume: number = 1.0,
    timeOffsetSecs: number = 0,
    destination?: AudioNode,
    muteGroup?: string
  ): void {
    // If this voice belongs to a mute group, stop all other voices in the same group
    if (muteGroup) {
      this.stopGroup(muteGroup, ctx);
    }
    if (ctx.state === "closed") return;
    if (ctx.state === "suspended") {
      ctx.resume();
    }

    const time = ctx.currentTime + timeOffsetSecs;
    const finalVolume = volume * 0.8;
    const out = destination || ctx.destination;

    // 1. Kick Drum Synthesizer: Resonant pitch sweeps depending on selectedKit
    if (voice === "kick") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      this.registerConnection(gain);
      osc.connect(gain);
      gain.connect(out);

      if (selectedKit === "808") {
        // TR-808 Sub Kick: Deep sine sweep with a 1.2-second long sub boom decay
        osc.type = "sine";
        osc.frequency.setValueAtTime(110, time);
        osc.frequency.exponentialRampToValueAtTime(36, time + 0.25);
        gain.gain.setValueAtTime(1.1 * finalVolume, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 1.2);
        osc.start(time);
      osc.stop(time + 1.3);
      this.registerNode(osc);
      setTimeout(() => { this.unregisterNode(osc); SynthesizerEngine.cleanupConnection(gain); }, 1300);
    } else if (selectedKit === "linndrum") {
      // LinnDrum Vintage Kick: Resonant triangle mid punch with 0.2s decay
      osc.type = "triangle";
      osc.frequency.setValueAtTime(160, time);
      osc.frequency.exponentialRampToValueAtTime(55, time + 0.1);
      gain.gain.setValueAtTime(1.2 * finalVolume, time);
      gain.gain.exponentialRampToValueAtTime(0.01, time + 0.2);
      osc.start(time);
      osc.stop(time + 0.22);
      this.registerNode(osc);
      setTimeout(() => { this.unregisterNode(osc); SynthesizerEngine.cleanupConnection(gain); }, 220);
    } else {
      // Standard Studio Acoustic Kick
      osc.type = "sine";
      osc.frequency.setValueAtTime(150, time);
      osc.frequency.exponentialRampToValueAtTime(45, time + 0.15);
      gain.gain.setValueAtTime(1.0 * finalVolume, time);
      gain.gain.exponentialRampToValueAtTime(0.01, time + 0.3);
      osc.start(time);
      osc.stop(time + 0.32);
      this.registerNode(osc);
      setTimeout(() => { this.unregisterNode(osc); SynthesizerEngine.cleanupConnection(gain); }, 320);
    }
    }
    
    // 2. Snare Drum Synthesizer: Noise burst + shell resonance depending on selectedKit
    else if (voice === "snare") {
      const decay = selectedKit === "808" ? 0.15 : selectedKit === "linndrum" ? 0.3 : 0.25;
      const bufferSize = ctx.sampleRate * decay;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const noiseFilter = ctx.createBiquadFilter();
      const noiseGain = ctx.createGain();
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(out);

      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.connect(oscGain);
      oscGain.connect(out);

      if (selectedKit === "808") {
        // TR-808 Snare: Snappy white noise burst with 1200Hz bandpass filter
        noiseFilter.type = "bandpass";
        noiseFilter.frequency.value = 1200;
        noiseFilter.Q.value = 2;
        noiseGain.gain.setValueAtTime(0.85 * finalVolume, time);
        noiseGain.gain.exponentialRampToValueAtTime(0.01, time + 0.16);

        osc.type = "sine";
        osc.frequency.setValueAtTime(180, time);
        oscGain.gain.setValueAtTime(0.4 * finalVolume, time);
        oscGain.gain.exponentialRampToValueAtTime(0.01, time + 0.08);
      } else if (selectedKit === "linndrum") {
        // LinnDrum Snare: Rich, fat bandpass noise with long 0.28s decay ring
        noiseFilter.type = "bandpass";
        noiseFilter.frequency.value = 950;
        noiseFilter.Q.value = 1.5;
        noiseGain.gain.setValueAtTime(0.9 * finalVolume, time);
        noiseGain.gain.exponentialRampToValueAtTime(0.01, time + 0.28);

        osc.type = "triangle";
        osc.frequency.setValueAtTime(220, time);
        oscGain.gain.setValueAtTime(0.55 * finalVolume, time);
        oscGain.gain.exponentialRampToValueAtTime(0.01, time + 0.12);
      } else {
        // Standard Acoustic Snare
        noiseFilter.type = "bandpass";
        noiseFilter.frequency.value = 1000;
        noiseGain.gain.setValueAtTime(0.7 * finalVolume, time);
        noiseGain.gain.exponentialRampToValueAtTime(0.01, time + 0.24);

        osc.type = "triangle";
        osc.frequency.setValueAtTime(180, time);
        oscGain.gain.setValueAtTime(0.5 * finalVolume, time);
        oscGain.gain.exponentialRampToValueAtTime(0.01, time + 0.1);
      }

      noise.start(time);
      osc.start(time);
      noise.stop(time + decay + 0.1);
      osc.stop(time + 0.2);

      const stopper = {
        stop: (t: number) => {
          noise.stop(t);
          osc.stop(t);
        }
      };
      this.registerNode(stopper);
      setTimeout(() => { this.unregisterNode(stopper); SynthesizerEngine.cleanupConnection(noiseFilter); SynthesizerEngine.cleanupConnection(noiseGain); SynthesizerEngine.cleanupConnection(oscGain); }, (decay + 0.1) * 1000);
    }

    // 3. Closed Hi-Hat Synthesizer: Procedural ultra-highpass noise tick
    else if (voice === "closed-hat" || voice === "closed_hat" || voice === "hihat_closed") {
      const bufferSize = ctx.sampleRate * 0.08;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      this.registerConnection(filter);
      const gain = ctx.createGain();
      this.registerConnection(gain);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(out);

      filter.type = "highpass";

      if (selectedKit === "808") {
        // Metallic TR-808 Closed Hat
        filter.frequency.value = 9500;
        gain.gain.setValueAtTime(0.35 * finalVolume, time);
        gain.gain.exponentialRampToValueAtTime(0.005, time + 0.045);
      } else if (selectedKit === "linndrum") {
        // LinnDrum Closed Hat
        filter.frequency.value = 5500;
        gain.gain.setValueAtTime(0.4 * finalVolume, time);
        gain.gain.exponentialRampToValueAtTime(0.008, time + 0.07);
      } else {
        // Standard Acoustic Closed Hat
        filter.frequency.value = 7500;
        gain.gain.setValueAtTime(0.3 * finalVolume, time);
        gain.gain.exponentialRampToValueAtTime(0.01, time + 0.04);
      }

      noise.start(time);
      noise.stop(time + 0.08);
      this.registerNode(noise);
      setTimeout(() => { this.unregisterNode(noise); SynthesizerEngine.cleanupConnection(filter); SynthesizerEngine.cleanupConnection(gain); }, 80);
    }

    // 4. Open Hi-Hat Synthesizer: Sizzling metallic open noise decay
    else if (voice === "open-hat" || voice === "open_hat" || voice === "hihat_open") {
      const bufferSize = ctx.sampleRate * 0.7;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      this.registerConnection(filter);
      const gain = ctx.createGain();
      this.registerConnection(gain);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(out);

      filter.type = "highpass";

      if (selectedKit === "808") {
        // TR-808 Open Hat: Long sizzling metal decay
        filter.frequency.value = 8000;
        gain.gain.setValueAtTime(0.45 * finalVolume, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.65);
      } else if (selectedKit === "linndrum") {
        // LinnDrum Open Hat: Gritty vintage sizzle
        filter.frequency.value = 4800;
        gain.gain.setValueAtTime(0.5 * finalVolume, time);
        gain.gain.exponentialRampToValueAtTime(0.005, time + 0.42);
      } else {
        // Standard Acoustic Open Hat
        filter.frequency.value = 6000;
        gain.gain.setValueAtTime(0.4 * finalVolume, time);
        gain.gain.exponentialRampToValueAtTime(0.01, time + 0.28);
      }

      noise.start(time);
      noise.stop(time + 0.7);
      this.registerNode(noise);
      setTimeout(() => { this.unregisterNode(noise); SynthesizerEngine.cleanupConnection(filter); SynthesizerEngine.cleanupConnection(gain); }, 700);
    }

    // 5. Polyphonic Rhodes Electric Chord Keyboard
    else if (voice.startsWith("chord-")) {
      const chordIndex = parseInt(voice.split("-")[1]) - 1; // 0 to 15
      
      // Preset frequencies for chords (Ebm9, Ab13, Dbmaj9, Bb7alt, etc.)
      const presetChords = [
        [155.56, 185.00, 233.08, 277.18, 311.13], // 0: Ebm9
        [207.65, 246.94, 311.13, 349.23, 415.30], // 1: Ab13
        [138.59, 174.61, 207.65, 261.63, 293.66], // 2: Dbmaj9
        [233.08, 277.18, 311.13, 392.00, 440.00], // 3: Bb7alt
        [130.81, 164.81, 196.00, 246.94, 293.66], // 4: Cmaj9
        [220.00, 277.18, 329.63, 349.23, 440.00], // 5: A7b9
        [146.83, 174.61, 220.00, 261.63, 293.66], // 6: Dm9
        [196.00, 246.94, 311.13, 349.23, 415.30], // 7: G7alt
        [146.83, 174.61, 220.00, 261.63],         // 8: Dm7
        [196.00, 246.94, 293.66, 349.23],         // 9: G7
        [220.00, 261.63, 329.63, 392.00],         // 10: Am7
        [174.61, 220.00, 261.63, 329.63],         // 11: Fmaj7
        [130.81, 164.81, 196.00, 246.94],         // 12: Cmaj7
        [130.81, 164.81, 196.00],                 // 13: C
        [130.81, 164.81, 196.00, 293.66],         // 14: Cadd9
        [220.00, 261.63, 329.63, 392.00]          // 15: Am7
      ];

      const frequencies = presetChords[chordIndex] || [261.63, 329.63, 392.00];

      frequencies.forEach((freq) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
      this.registerConnection(filter);
        const gain = ctx.createGain();
      this.registerConnection(gain);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(out);

        osc.type = "triangle";
        osc.frequency.value = freq;

        filter.type = "lowpass";
        filter.frequency.value = 800;
        filter.Q.value = 2;

        gain.gain.setValueAtTime(0.18 * finalVolume, time);
        gain.gain.exponentialRampToValueAtTime(0.005, time + 1.2);

        osc.start(time);
        osc.stop(time + 1.3);
        this.registerNode(osc);
        setTimeout(() => { this.unregisterNode(osc); SynthesizerEngine.cleanupConnection(filter); SynthesizerEngine.cleanupConnection(gain); }, 1300);
      });
    }

    // 6. Sliding Hip-Hop Saw Bass
    else if (voice === "bass") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      this.registerConnection(gain);
      const filter = ctx.createBiquadFilter();
      this.registerConnection(filter);
      
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(55, time);
      osc.frequency.exponentialRampToValueAtTime(40, time + 0.5);

      filter.type = "lowpass";
      filter.frequency.value = 120;

      gain.gain.setValueAtTime(0.6 * finalVolume, time);
      gain.gain.exponentialRampToValueAtTime(0.01, time + 0.65);

      osc.start(time);
      osc.stop(time + 0.7);
      this.registerNode(osc);
      setTimeout(() => { this.unregisterNode(osc); SynthesizerEngine.cleanupConnection(gain); SynthesizerEngine.cleanupConnection(filter); }, 700);
    }

    // 7. Dynamic Peaking Vocal Formant Chop Sweep
    else if (voice === "vocal") {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      this.registerConnection(filter);
      const gain = ctx.createGain();
      this.registerConnection(gain);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);

      osc.type = "sawtooth";
      osc.frequency.value = 330;

      filter.type = "peaking";
      filter.Q.value = 10;
      filter.frequency.setValueAtTime(600, time);
      filter.frequency.exponentialRampToValueAtTime(1400, time + 0.4);

      gain.gain.setValueAtTime(0.25 * finalVolume, time);
      gain.gain.exponentialRampToValueAtTime(0.01, time + 0.45);

      osc.start(time);
      osc.stop(time + 0.5);
      this.registerNode(osc);
      setTimeout(() => { this.unregisterNode(osc); SynthesizerEngine.cleanupConnection(filter); SynthesizerEngine.cleanupConnection(gain); }, 500);
    }

    // 8. Snap Perc Accent Element
    else if (voice === "perc" || voice === "snap") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      this.registerConnection(gain);
      osc.connect(gain);
      gain.connect(out);
      osc.type = "triangle";
      osc.frequency.value = 1200;

      gain.gain.setValueAtTime(0.4 * finalVolume, time);
      gain.gain.exponentialRampToValueAtTime(0.01, time + 0.08);

      osc.start(time);
      osc.stop(time + 0.1);
      this.registerNode(osc);
      setTimeout(() => { this.unregisterNode(osc); SynthesizerEngine.cleanupConnection(gain); }, 100);
    }

    // 9. Ride Cymbal: Bright, cutting wash with bandpassed noise
    else if (voice === "ride") {
      const bufferSize = ctx.sampleRate * 0.4;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      this.registerConnection(filter);
      const gain = ctx.createGain();
      this.registerConnection(gain);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      filter.type = "bandpass";
      filter.frequency.value = 3000;
      filter.Q.value = 0.8;
      gain.gain.setValueAtTime(0.25 * finalVolume, time);
      gain.gain.exponentialRampToValueAtTime(0.005, time + 0.35);
      noise.start(time);
      noise.stop(time + 0.4);
      this.registerNode(noise);
      setTimeout(() => { this.unregisterNode(noise); SynthesizerEngine.cleanupConnection(filter); SynthesizerEngine.cleanupConnection(gain); }, 400);
    }

    // 10. Crash Cymbal: Explosive, long-band wash
    else if (voice === "crash") {
      const bufferSize = ctx.sampleRate * 1.5;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      this.registerConnection(filter);
      const gain = ctx.createGain();
      this.registerConnection(gain);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      filter.type = "bandpass";
      filter.frequency.value = 2500;
      filter.Q.value = 0.5;
      gain.gain.setValueAtTime(0.4 * finalVolume, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 1.4);
      noise.start(time);
      noise.stop(time + 1.5);
      this.registerNode(noise);
      setTimeout(() => { this.unregisterNode(noise); SynthesizerEngine.cleanupConnection(filter); SynthesizerEngine.cleanupConnection(gain); }, 1500);
    }
  }
}
