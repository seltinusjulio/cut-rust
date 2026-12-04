import type { EasingType } from '../types/editor';

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function roundPrecision(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function formatTimecode(seconds: number, fps: number): string {
  const safeSec = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const safeFps = Math.max(1, Math.round(fps));
  const totalFrames = Math.round(safeSec * safeFps);
  const frames = totalFrames % safeFps;
  const totalSeconds = Math.floor(totalFrames / safeFps);
  const secs = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const mins = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);

  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(mins)}:${pad(secs)}:${pad(frames)}`;
}

export function formatShortSeconds(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  return `${safe.toFixed(2)}s`;
}

export function stepFrame(currentTime: number, fps: number, deltaFrames: number): number {
  const safeFps = Math.max(1, fps);
  const next = currentTime + deltaFrames / safeFps;
  return Math.max(0, roundPrecision(next, 4));
}

export function snapTime(
  candidateTime: number,
  snapTargets: number[],
  thresholdSeconds: number
): number {
  let best = candidateTime;
  let minDiff = thresholdSeconds;

  for (const target of snapTargets) {
    const diff = Math.abs(candidateTime - target);
    if (diff <= minDiff) {
      minDiff = diff;
      best = target;
    }
  }
  return Math.max(0, roundPrecision(best, 3));
}

export function applyEasing(t: number, easing: EasingType): number {
  const x = clamp(t, 0, 1);
  switch (easing) {
    case 'linear':
      return x;
    case 'ease-in-out':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'expo-out':
      return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
    case 'cubic-out':
      return 1 - Math.pow(1 - x, 3);
    default:
      return x;
  }
}
