import type { AudioSynthPreset, MediaAsset, ProjectDocument } from '../types/editor';
import {
  dbToMeterNorm,
  extractWaveformPeaksFromSamples,
  linearToDb,
  type StereoMeterReading,
} from './audioEngine';
import {
  collectReferencedMediaAssets,
  evaluateAudioClipsWithNested,
} from './nestedProjectEngine';
import { clamp } from './timecode';

interface ActiveVoiceNode {
  clipId: string;
  mediaId: string;
  source: AudioBufferSourceNode;
  gain: GainNode;
  panner: StereoPannerNode;
  startedAtTimeline: number;
}

/**
 * Browser Web Audio engine managing:
 * 1. Decoded audio buffers for user-uploaded .mp3/.wav/.ogg/.m4a files
 * 2. Musical synthesized AudioBuffers for built-in studio stems (offline-safe, zero broken URLs)
 * 3. Real-time timeline playback with Gain, Stereo Pan, Cosine Fades, Mute/Solo & Auto-Ducking
 * 4. Real-time Stereo L/R Peak Metering via Web Audio AnalyserNodes
 * 5. Mixed audio stream generation for MediaRecorder .webm video exports
 */
export class RustCutAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private splitter: ChannelSplitterNode | null = null;
  private analyserL: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null;
  private meterBufL: Float32Array<ArrayBuffer> | null = null;
  private meterBufR: Float32Array<ArrayBuffer> | null = null;
  private renderDest: MediaStreamAudioDestinationNode | null = null;

  private bufferCache = new Map<string, AudioBuffer>();
  private loadingPromises = new Map<string, Promise<AudioBuffer | null>>();
  private activeVoices = new Map<string, ActiveVoiceNode>();
  private lastSyncTime = -1;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1;

      this.splitter = this.ctx.createChannelSplitter(2);
      this.analyserL = this.ctx.createAnalyser();
      this.analyserR = this.ctx.createAnalyser();
      this.analyserL.fftSize = 256;
      this.analyserR.fftSize = 256;
      this.meterBufL = new Float32Array(new ArrayBuffer(this.analyserL.fftSize * 4));
      this.meterBufR = new Float32Array(new ArrayBuffer(this.analyserR.fftSize * 4));

      this.masterGain.connect(this.ctx.destination);
      this.masterGain.connect(this.splitter);
      this.splitter.connect(this.analyserL, 0);
      this.splitter.connect(this.analyserR, 1);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Autoplay policy will unlock on next user click
      });
    }
    return this.ctx;
  }

  /** Decode an uploaded audio File into real waveform peaks & exact duration. */
  async decodeLocalAudioFile(file: File, assetId: string): Promise<{ duration: number; waveformPeaks: number[] } | null> {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    try {
      const arrayBuf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      this.bufferCache.set(assetId, decoded);
      const ch0 = decoded.getChannelData(0);
      const peaks = extractWaveformPeaksFromSamples(ch0, 96);
      return {
        duration: Math.max(0.5, Number(decoded.duration.toFixed(2))),
        waveformPeaks: peaks,
      };
    } catch {
      return null;
    }
  }

  /** Ensure an AudioBuffer is ready in cache (either decoded URL or synthesized built-in stem). */
  async ensureBuffer(asset: MediaAsset): Promise<AudioBuffer | null> {
    if (this.bufferCache.has(asset.id)) {
      return this.bufferCache.get(asset.id)!;
    }
    if (this.loadingPromises.has(asset.id)) {
      return this.loadingPromises.get(asset.id)!;
    }

    const ctx = this.ensureContext();
    if (!ctx) return null;

    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        if (asset.audioSynthPreset) {
          const buf = synthesizeStudioBuffer(ctx, asset.audioSynthPreset, asset.duration);
          this.bufferCache.set(asset.id, buf);
          return buf;
        }
        if (asset.url) {
          const resp = await fetch(asset.url);
          const arr = await resp.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          this.bufferCache.set(asset.id, decoded);
          return decoded;
        }
        return null;
      } catch {
        return null;
      } finally {
        this.loadingPromises.delete(asset.id);
      }
    })();

    this.loadingPromises.set(asset.id, promise);
    return promise;
  }

  /** Stop all currently playing audio voices cleanly. */
  stopAll(): void {
    for (const voice of this.activeVoices.values()) {
      try {
        voice.source.stop();
        voice.source.disconnect();
        voice.gain.disconnect();
        voice.panner.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeVoices.clear();
    this.lastSyncTime = -1;
  }

  /**
   * Synchronize Web Audio voices with current timeline playback state.
   * Called smoothly on every playback animation frame.
   */
  syncPlayback(
    project: ProjectDocument,
    currentTime: number,
    isPlaying: boolean,
    playbackRate: number,
    masterVolume: number,
    masterMuted: boolean,
    linkedProjects?: ReadonlyMap<string, ProjectDocument>
  ): void {
    if (!isPlaying || playbackRate <= 0) {
      if (this.activeVoices.size > 0) this.stopAll();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const targetMaster = masterMuted ? 0 : clamp(masterVolume, 0, 2);
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.015);

    const { activeClips: activeEvaluated, mediaMap } = evaluateAudioClipsWithNested(
      project,
      currentTime,
      linkedProjects
    );
    const activeIds = new Set(activeEvaluated.map((item) => item.clip.id));

    // Detect timeline seek jump (> 0.25s discontinuity) -> restart voices cleanly
    const jumped = this.lastSyncTime >= 0 && Math.abs(currentTime - this.lastSyncTime) > 0.28;
    this.lastSyncTime = currentTime;

    // Stop voices that are no longer active or jumped
    for (const [clipId, voice] of this.activeVoices.entries()) {
      if (!activeIds.has(clipId) || jumped) {
        try {
          voice.source.stop();
          voice.source.disconnect();
          voice.gain.disconnect();
          voice.panner.disconnect();
        } catch {
          // Ignore
        }
        this.activeVoices.delete(clipId);
      }
    }

    for (const item of activeEvaluated) {
      const { clip, effectiveGain, pan, sourceTime } = item;
      const asset = clip.mediaId ? mediaMap.get(clip.mediaId) : undefined;
      if (!asset || asset.kind !== 'audio') continue;

      const existing = this.activeVoices.get(clip.id);
      if (existing && existing.mediaId === asset.id) {
        existing.gain.gain.setTargetAtTime(effectiveGain, now, 0.02);
        existing.panner.pan.setTargetAtTime(pan, now, 0.02);
        const targetRate = clamp(clip.speed * playbackRate, 0.25, 4);
        if (Math.abs(existing.source.playbackRate.value - targetRate) > 0.01) {
          existing.source.playbackRate.setValueAtTime(targetRate, now);
        }
        continue;
      }

      // If cached buffer exists, start immediately; otherwise warm buffer asynchronously
      const buf = this.bufferCache.get(asset.id);
      if (!buf) {
        void this.ensureBuffer(asset);
        continue;
      }

      const source = ctx.createBufferSource();
      source.buffer = buf;
      source.loop = true;
      source.playbackRate.value = clamp(clip.speed * playbackRate, 0.25, 4);

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(effectiveGain, now);

      const pannerNode = ctx.createStereoPanner();
      pannerNode.pan.setValueAtTime(pan, now);

      source.connect(gainNode);
      gainNode.connect(pannerNode);
      pannerNode.connect(this.masterGain);

      const safeOffset = ((sourceTime % buf.duration) + buf.duration) % buf.duration;
      try {
        source.start(now, safeOffset);
        this.activeVoices.set(clip.id, {
          clipId: clip.id,
          mediaId: asset.id,
          source,
          gain: gainNode,
          panner: pannerNode,
          startedAtTimeline: currentTime,
        });
      } catch {
        // Ignore start race
      }
    }
  }

  /** Read real-time L/R stereo dB meter from AnalyserNodes during live playback. */
  getLiveStereoLevels(): StereoMeterReading | null {
    if (!this.analyserL || !this.analyserR || !this.meterBufL || !this.meterBufR || this.activeVoices.size === 0) {
      return null;
    }

    this.analyserL.getFloatTimeDomainData(this.meterBufL);
    this.analyserR.getFloatTimeDomainData(this.meterBufR);

    let peakL = 0;
    let peakR = 0;
    for (let i = 0; i < this.meterBufL.length; i++) {
      const aL = Math.abs(this.meterBufL[i]);
      const aR = Math.abs(this.meterBufR[i]);
      if (aL > peakL) peakL = aL;
      if (aR > peakR) peakR = aR;
    }

    const leftDb = linearToDb(peakL);
    const rightDb = linearToDb(peakR);
    return {
      leftDb,
      rightDb,
      leftNorm: dbToMeterNorm(leftDb),
      rightNorm: dbToMeterNorm(rightDb),
      peakClip: leftDb >= -0.3 || rightDb >= -0.3,
    };
  }

  /**
   * Prepare a live MediaStreamAudioDestinationNode capturing the master audio mix
   * so MediaRecorder exports both video and mixed multi-track audio into .webm.
   */
  async prepareRenderAudioStream(
    project: ProjectDocument,
    linkedProjects?: ReadonlyMap<string, ProjectDocument>
  ): Promise<MediaStream | null> {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return null;

    // Warm all audio assets referenced on the timeline & nested sub-projects before recording starts
    const audioAssets = collectReferencedMediaAssets(project, linkedProjects).filter(
      (m) => m.kind === 'audio'
    );
    await Promise.all(audioAssets.map((a) => this.ensureBuffer(a)));

    if (!this.renderDest) {
      this.renderDest = ctx.createMediaStreamDestination();
      this.masterGain.connect(this.renderDest);
    }
    return this.renderDest.stream;
  }

  dispose(): void {
    this.stopAll();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

/**
 * Synthesizes warm, musical studio audio stems in-memory (44.1kHz stereo)
 * so built-in templates play pleasant, realistic sound out of the box.
 */
function synthesizeStudioBuffer(
  ctx: AudioContext,
  preset: AudioSynthPreset,
  durationSec: number
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const safeDur = clamp(durationSec, 4, 30);
  const length = Math.floor(sampleRate * safeDur);
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  if (preset === 'piano-reflection') {
    // Contemplative D-major / B-minor / G-major / A-sus4 soft electric-piano chords
    const chords = [
      [146.83, 220.0, 293.66, 369.99], // Dmaj
      [123.47, 185.0, 246.94, 293.66], // Bm7
      [98.0, 196.0, 246.94, 293.66], // Gmaj
      [110.0, 220.0, 293.66, 329.63], // Asus4
    ];
    const chordDur = 3.2;

    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const chordIdx = Math.floor(t / chordDur) % chords.length;
      const localT = t % chordDur;
      const env =
        localT < 0.06
          ? localT / 0.06
          : Math.exp(-(localT - 0.06) * 0.85) * (localT > chordDur - 0.15 ? (chordDur - localT) / 0.15 : 1);

      const notes = chords[chordIdx];
      let sL = 0;
      let sR = 0;
      for (let n = 0; n < notes.length; n++) {
        const f = notes[n];
        const fundamental = Math.sin(2 * Math.PI * f * t);
        const harmonic = 0.22 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-localT * 1.8);
        const tone = (fundamental + harmonic) * (n === 0 ? 0.28 : 0.18);
        // Subtle stereo spread across chord tones
        const pan = (n / (notes.length - 1)) * 0.6 - 0.3;
        sL += tone * (1 - pan * 0.5);
        sR += tone * (1 + pan * 0.5);
      }
      left[i] = clamp(sL * env * 0.55, -0.9, 0.9);
      right[i] = clamp(sR * env * 0.55, -0.9, 0.9);
    }
  } else if (preset === 'ambient-pad') {
    // Warm sanctuary pad (F major 9 gentle swell)
    const freqs = [87.31, 130.81, 174.61, 220.0, 261.63];
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const breath = 0.55 + 0.35 * Math.sin(2 * Math.PI * 0.14 * t - 0.7);
      let sL = 0;
      let sR = 0;
      for (let k = 0; k < freqs.length; k++) {
        const f = freqs[k];
        sL += Math.sin(2 * Math.PI * (f - 0.15 * k) * t) * (0.22 / (1 + k * 0.2));
        sR += Math.sin(2 * Math.PI * (f + 0.15 * k) * t) * (0.22 / (1 + k * 0.2));
      }
      left[i] = clamp(sL * breath * 0.5, -0.9, 0.9);
      right[i] = clamp(sR * breath * 0.5, -0.9, 0.9);
    }
  } else if (preset === 'cinematic-drone') {
    // Deep cinematic fifth drone (C2 + G2 + C3 + D3)
    const freqs = [65.41, 98.0, 130.81, 146.83];
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const swell = 0.4 + 0.45 * Math.sin(2 * Math.PI * 0.1 * t) ** 2;
      let sL = 0;
      let sR = 0;
      for (let k = 0; k < freqs.length; k++) {
        const f = freqs[k];
        const wave = Math.sin(2 * Math.PI * f * t) + 0.15 * Math.sin(2 * Math.PI * f * 3 * t);
        sL += wave * (k % 2 === 0 ? 0.22 : 0.15);
        sR += wave * (k % 2 === 1 ? 0.22 : 0.15);
      }
      left[i] = clamp(sL * swell * 0.55, -0.9, 0.9);
      right[i] = clamp(sR * swell * 0.55, -0.9, 0.9);
    }
  } else {
    // Gentle voice-range reference tone cadence (narration-warm)
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const phrase = Math.sin(t * 1.15) * 0.5 + 0.5;
      const gate = phrase > 0.24 ? Math.sin(((phrase - 0.24) / 0.76) * Math.PI) : 0;
      const pitch = 155 + 18 * Math.sin(t * 2.3);
      const voice =
        (Math.sin(2 * Math.PI * pitch * t) * 0.5 +
          Math.sin(2 * Math.PI * pitch * 2 * t) * 0.25 +
          Math.sin(2 * Math.PI * pitch * 3 * t) * 0.12) *
        gate *
        0.32;
      left[i] = clamp(voice, -0.85, 0.85);
      right[i] = clamp(voice, -0.85, 0.85);
    }
  }

  return buffer;
}
