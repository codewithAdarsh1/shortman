import type { MusicGroove, SfxCue } from "../types/studio";

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private activeSources = new Set<AudioNode>();
  private musicTimer: number | null = null;
  private stepCount = 0;
  private decodedCache = new Map<string, AudioBuffer>();
  private muted = false;
  private volume = 0.85;

  ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === "closed") {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.recordDest = this.ctx.createMediaStreamDestination();
      this.masterGain.connect(this.recordDest);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  getRecordingStream(): MediaStream {
    this.ensureContext();
    return this.recordDest!.stream;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  async decodeSceneAudio(cacheKey: string, base64: string): Promise<AudioBuffer> {
    const existing = this.decodedCache.get(cacheKey);
    if (existing) return existing;
    const ctx = this.ensureContext();
    const buf = base64ToArrayBuffer(base64);
    const decoded = await ctx.decodeAudioData(buf);
    this.decodedCache.set(cacheKey, decoded);
    return decoded;
  }

  playBuffer(buffer: AudioBuffer, offsetSec = 0, gainLevel = 1.0): AudioBufferSourceNode {
    const ctx = this.ensureContext();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = gainLevel;
    source.connect(gain);
    gain.connect(this.masterGain!);
    const safeOffset = Math.max(0, Math.min(buffer.duration - 0.05, offsetSec));
    source.start(ctx.currentTime, safeOffset);
    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    return source;
  }

  playSfx(cue: SfxCue, gainLevel = 0.28): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const out = this.masterGain!;

    const makeNoise = (dur: number, filterType: BiquadFilterType, startFreq: number, endFreq: number, vol: number) => {
      const sampleRate = ctx.sampleRate;
      const length = Math.max(1, Math.floor(sampleRate * dur));
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(startFreq, now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol * gainLevel, now + dur * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(now);
      src.stop(now + dur + 0.02);
    };

    const makeTone = (type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), now + delay + dur);
      gain.gain.setValueAtTime(0.001, now + delay);
      gain.gain.linearRampToValueAtTime(vol * gainLevel, now + delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.03);
    };

    switch (cue) {
      case "whoosh":
        makeNoise(0.32, "bandpass", 280, 2200, 0.7);
        break;
      case "swoosh":
        makeNoise(0.24, "bandpass", 2400, 320, 0.65);
        break;
      case "pop":
        makeTone("sine", 240, 680, 0.11, 0.9);
        break;
      case "ding":
        makeTone("triangle", 880, 880, 0.45, 0.65);
        makeTone("sine", 1320, 1318, 0.5, 0.45, 0.02);
        break;
      case "boom":
        makeTone("sine", 130, 38, 0.42, 1.0);
        makeNoise(0.25, "lowpass", 420, 90, 0.5);
        break;
      case "type":
        for (let i = 0; i < 4; i++) {
          makeTone("square", 900 + i * 70, 600, 0.03, 0.25, i * 0.055);
        }
        break;
      case "rise":
        makeTone("triangle", 260, 740, 0.38, 0.55);
        makeTone("sine", 520, 1040, 0.38, 0.35, 0.04);
        break;
      case "applause":
        for (let i = 0; i < 7; i++) {
          const delay = i * 0.055;
          window.setTimeout(() => {
            if (this.ctx && this.ctx.state === "running") {
              makeNoise(0.08, "bandpass", 1400 + (i % 3) * 350, 900, 0.35);
            }
          }, delay * 1000);
        }
        makeTone("triangle", 523.25, 523.25, 0.25, 0.35, 0);
        makeTone("triangle", 659.25, 659.25, 0.3, 0.35, 0.09);
        makeTone("triangle", 783.99, 783.99, 0.45, 0.4, 0.18);
        break;
    }
  }

  startMusic(groove: MusicGroove): void {
    this.stopMusic();
    if (groove === "none") return;
    const ctx = this.ensureContext();
    const bpm = groove === "upbeat" ? 116 : groove === "pulse" ? 96 : 82;
    const stepMs = (60 / bpm / 2) * 1000;
    this.stepCount = 0;

    const scale =
      groove === "upbeat"
        ? [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 392.0]
        : groove === "pulse"
          ? [220.0, 261.63, 329.63, 261.63, 196.0, 246.94, 293.66, 246.94]
          : [146.83, 174.61, 220.0, 164.81, 130.81, 164.81, 196.0, 146.83];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.masterGain || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const step = this.stepCount % 8;
      const freq = scale[step];

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = groove === "mystery" ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq * (groove === "upbeat" ? 1 : 0.5), now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(groove === "upbeat" ? 0.032 : 0.028, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);

      // Gentle soft kick on beats 0 and 4
      if (step === 0 || step === 4) {
        const kick = ctx.createOscillator();
        const kGain = ctx.createGain();
        kick.type = "sine";
        kick.frequency.setValueAtTime(105, now);
        kick.frequency.exponentialRampToValueAtTime(38, now + 0.14);
        kGain.gain.setValueAtTime(0.065, now);
        kGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        kick.connect(kGain);
        kGain.connect(this.masterGain);
        kick.start(now);
        kick.stop(now + 0.18);
      }

      this.stepCount += 1;
    }, stepMs);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  stopAllVoices(): void {
    for (const node of this.activeSources) {
      try {
        if ("stop" in node && typeof (node as AudioBufferSourceNode).stop === "function") {
          (node as AudioBufferSourceNode).stop();
        }
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeSources.clear();
  }

  stopAll(): void {
    this.stopMusic();
    this.stopAllVoices();
  }

  dispose(): void {
    this.stopAll();
    if (this.ctx && this.ctx.state !== "closed") {
      void this.ctx.close();
    }
    this.ctx = null;
  }
}
