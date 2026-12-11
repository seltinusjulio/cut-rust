import type { AudioClipConfig, AudioSynthPreset, Clip, MediaAsset, Track } from '../types/editor';
import { clamp, roundPrecision } from './timecode';

export const DEFAULT_AUDIO_CONFIG: AudioClipConfig = {
  volume: 100,
  muted: false,
  pan: 0,
  fadeIn: 0.25,
  fadeOut: 0.5,
  ducking: 0,
};

export interface EvaluatedAudioClip {
  clip: Clip;
  track: Track;
  effectiveGain: number; // linear 0..4
  pan: number; // -1..1
  localTime: number; // seconds inside clip
  sourceTime: number; // seconds inside source audio asset
  ducked: boolean;
}

export interface StereoMeterReading {
  leftDb: number; // -60 .. +6 dB
  rightDb: number; // -60 .. +6 dB
  leftNorm: number; // 0 .. 1 meter fill
  rightNorm: number; // 0 .. 1 meter fill
  peakClip: boolean; // >= -0.3 dB
}

/** Convert percentage volume (0..200, where 100% = 0 dB) into dB. */
export function volumePercentToDb(volumePct: number): number {
  if (volumePct <= 0.001) return -Infinity;
  const linear = volumePct / 100;
  return roundPrecision(20 * Math.log10(linear), 1);
}

/** Convert linear amplitude (0..2) into clamped dB (-60..+6). */
export function linearToDb(amplitude: number): number {
  if (amplitude <= 0.001) return -60;
  return clamp(roundPrecision(20 * Math.log10(amplitude), 1), -60, 6);
}

/** Convert dB (-60..+6) into normalized meter fill ratio (0..1). */
export function dbToMeterNorm(db: number): number {
  if (!Number.isFinite(db) || db <= -60) return 0;
  return clamp((db + 60) / 66, 0, 1);
}

export function formatDb(db: number): string {
  if (!Number.isFinite(db) || db <= -59.5) return '-∞ dB';
  const prefix = db > 0 ? '+' : '';
  return `${prefix}${db.toFixed(1)} dB`;
}

/**
 * Smooth cosine-shaped fade-in / fade-out envelope in [0..1].
 * Automatically scales overlapping fades when fadeIn + fadeOut > duration.
 */
export function computeAudioFadeGain(
  localTime: number,
  duration: number,
  fadeIn: number,
  fadeOut: number
): number {
  if (duration <= 0) return 0;
  const t = clamp(localTime, 0, duration);
  let effIn = Math.max(0, fadeIn);
  let effOut = Math.max(0, fadeOut);
  const sum = effIn + effOut;
  if (sum > duration && sum > 0) {
    const ratio = duration / sum;
    effIn *= ratio;
    effOut *= ratio;
  }

  let gain = 1;
  if (effIn > 0.0001 && t < effIn) {
    const p = clamp(t / effIn, 0, 1);
    gain *= 0.5 - 0.5 * Math.cos(Math.PI * p);
  }
  const remaining = duration - t;
  if (effOut > 0.0001 && remaining < effOut) {
    const p = clamp(remaining / effOut, 0, 1);
    gain *= 0.5 - 0.5 * Math.cos(Math.PI * p);
  }
  return clamp(gain, 0, 1);
}

/**
 * Standard NLE Solo/Mute audibility rule:
 * - If any audio track has `solo === true`, only soloed non-muted tracks are audible.
 * - Otherwise, any visible non-muted audio track is audible.
 */
export function isTrackAudible(track: Track, allTracks: Track[]): boolean {
  if (track.type !== 'audio') return false;
  if (track.muted || !track.visible) return false;
  const anySolo = allTracks.some((t) => t.type === 'audio' && Boolean(t.solo));
  if (anySolo) {
    return Boolean(track.solo);
  }
  return true;
}

/**
 * Evaluate all active audio clips at timeline `time`, applying:
 * - Track Solo/Mute & Track Gain
 * - Clip Mute, Clip Volume, and Cosine Fade-In/Fade-Out
 * - Auto-Ducking when an audible primary voice clip (track code A1) is active
 */
export function evaluateActiveAudioClipsAtTime(
  tracks: Track[],
  clips: Clip[],
  time: number
): EvaluatedAudioClip[] {
  const trackMap = new Map(tracks.map((t) => [t.id, t]));

  // Determine whether any unmuted, audible voice clip on A1 is active right now
  const isVoiceA1Active = clips.some((c) => {
    if (c.type !== 'audio') return false;
    if (time < c.startTime - 0.0001 || time > c.startTime + c.duration + 0.0001) return false;
    const track = trackMap.get(c.trackId);
    if (!track || track.code !== 'A1' || !isTrackAudible(track, tracks)) return false;
    const cfg = c.audio ?? DEFAULT_AUDIO_CONFIG;
    return !cfg.muted && cfg.volume > 0;
  });

  const results: EvaluatedAudioClip[] = [];

  for (const clip of clips) {
    if (clip.type !== 'audio') continue;
    if (time < clip.startTime - 0.0001 || time > clip.startTime + clip.duration + 0.0001) {
      continue;
    }
    const track = trackMap.get(clip.trackId);
    if (!track || !isTrackAudible(track, tracks)) continue;

    const cfg = clip.audio ?? DEFAULT_AUDIO_CONFIG;
    if (cfg.muted || cfg.volume <= 0) continue;

    const localTime = clamp(time - clip.startTime, 0, clip.duration);
    const fadeGain = computeAudioFadeGain(localTime, clip.duration, cfg.fadeIn, cfg.fadeOut);
    const trackGain = clamp(track.gain ?? 1, 0, 2);
    const clipLinear = clamp(cfg.volume, 0, 200) / 100;

    // Auto-duck non-A1 music/ambience clips when A1 voice is active
    const duckPct = track.code !== 'A1' && isVoiceA1Active ? clamp(cfg.ducking ?? 0, 0, 95) : 0;
    const duckFactor = 1 - duckPct / 100;

    const effectiveGain = clamp(clipLinear * trackGain * fadeGain * duckFactor, 0, 4);
    if (effectiveGain <= 0.0005) continue;

    const pan = clamp(cfg.pan / 100, -1, 1);
    const sourceTime = roundPrecision(clip.trimIn + localTime * clip.speed, 4);

    results.push({
      clip,
      track,
      effectiveGain,
      pan,
      localTime,
      sourceTime,
      ducked: duckPct > 0,
    });
  }

  return results;
}

/**
 * Compute deterministic stereo dB meter levels from active evaluated audio clips
 * and their waveform peak envelopes (works in Node tests & paused/scrubbing UI).
 */
export function computeDeterministicStereoMeter(
  activeClips: EvaluatedAudioClip[],
  mediaMap: Map<string, MediaAsset>,
  masterVolume = 1,
  masterMuted = false
): StereoMeterReading {
  if (masterMuted || masterVolume <= 0.001 || activeClips.length === 0) {
    return { leftDb: -60, rightDb: -60, leftNorm: 0, rightNorm: 0, peakClip: false };
  }

  let leftSumSq = 0;
  let rightSumSq = 0;

  for (const item of activeClips) {
    const asset = item.clip.mediaId ? mediaMap.get(item.clip.mediaId) : undefined;
    const peaks = asset?.waveformPeaks;
    const assetDur = Math.max(0.5, asset?.duration ?? item.clip.duration);

    let peakSample = 0.42;
    if (peaks && peaks.length > 0) {
      const ratio = ((item.sourceTime % assetDur) + assetDur) % assetDur / assetDur;
      const idx = Math.min(peaks.length - 1, Math.floor(ratio * peaks.length));
      peakSample = peaks[idx];
    }

    // Equal-power stereo pan law
    const panAngle = ((item.pan + 1) * Math.PI) / 4;
    const leftWeight = Math.cos(panAngle) * Math.SQRT1_2 * 1.4142;
    const rightWeight = Math.sin(panAngle) * Math.SQRT1_2 * 1.4142;

    const amp = peakSample * item.effectiveGain * masterVolume;
    leftSumSq += (amp * leftWeight) ** 2;
    rightSumSq += (amp * rightWeight) ** 2;
  }

  const leftAmp = Math.sqrt(leftSumSq);
  const rightAmp = Math.sqrt(rightSumSq);
  const leftDb = linearToDb(leftAmp);
  const rightDb = linearToDb(rightAmp);

  return {
    leftDb,
    rightDb,
    leftNorm: dbToMeterNorm(leftDb),
    rightNorm: dbToMeterNorm(rightDb),
    peakClip: leftDb >= -0.3 || rightDb >= -0.3,
  };
}

/** Extract normalized peak bins in [0..1] from raw PCM Float32 samples. */
export function extractWaveformPeaksFromSamples(
  samples: Float32Array | number[],
  binCount = 96
): number[] {
  const safeBins = Math.max(8, Math.min(256, Math.floor(binCount)));
  if (!samples || samples.length === 0) {
    return new Array<number>(safeBins).fill(0.08);
  }

  const peaks: number[] = [];
  const blockSize = Math.max(1, Math.floor(samples.length / safeBins));
  let maxPeak = 0.001;

  for (let b = 0; b < safeBins; b++) {
    const start = b * blockSize;
    const end = Math.min(samples.length, start + blockSize);
    let localMax = 0;
    for (let i = start; i < end; i++) {
      const v = Math.abs(samples[i]);
      if (v > localMax) localMax = v;
    }
    if (localMax > maxPeak) maxPeak = localMax;
    peaks.push(localMax);
  }

  // Normalize gently so quiet recordings stay visible while preserving dynamics
  const normScale = maxPeak > 0.15 ? 1 / maxPeak : 1 / 0.15;
  return peaks.map((p) => roundPrecision(clamp(p * normScale, 0.04, 1), 3));
}

/** Generate deterministic, realistic waveform peaks for built-in studio audio stems. */
export function generateSyntheticWaveformPeaks(
  preset: AudioSynthPreset,
  durationSec = 20,
  binCount = 96
): number[] {
  const peaks: number[] = [];
  for (let i = 0; i < binCount; i++) {
    const t = (i / binCount) * durationSec;
    let val = 0.35;

    if (preset === 'narration-warm') {
      // Natural spoken phrase bursts separated by breath pauses
      const phrase = Math.sin(t * 1.15) * 0.5 + 0.5;
      const syllable = Math.abs(Math.sin(t * 6.8 + Math.sin(t * 2.1)));
      const pauseGate = phrase > 0.22 ? 1 : 0.08;
      val = (0.2 + 0.72 * syllable * phrase) * pauseGate;
    } else if (preset === 'piano-reflection') {
      // Soft arpeggiated chord attacks every ~2.4s with exponential decay
      const beat = t % 2.4;
      const attack = beat < 0.12 ? beat / 0.12 : Math.exp(-(beat - 0.12) * 1.15);
      const shimmer = 0.85 + 0.15 * Math.sin(t * 3.7);
      val = 0.16 + 0.68 * attack * shimmer;
    } else if (preset === 'ambient-pad') {
      // Slow breathing contemplative pad swell
      const swell = 0.5 + 0.32 * Math.sin(t * 0.65 - 0.8) + 0.14 * Math.sin(t * 1.7);
      val = 0.18 + 0.52 * swell;
    } else {
      // Cinematic drone build-up
      const ramp = clamp(t / Math.max(1, durationSec), 0, 1);
      const pulse = 0.75 + 0.25 * Math.sin(t * 2.4);
      val = 0.22 + (0.35 + 0.4 * ramp) * pulse;
    }

    peaks.push(roundPrecision(clamp(val, 0.05, 0.98), 3));
  }
  return peaks;
}
