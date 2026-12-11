import type {
  BlendMode,
  CropConfig,
  EasingType,
  TransformConfig,
  TransformKeyframe,
} from '../types/editor';
import { applyEasing, clamp, roundPrecision } from './timecode';

export const DEFAULT_CROP: CropConfig = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};

export interface BlendModeOption {
  id: BlendMode;
  labelId: string;
  labelEn: string;
}

export const BLEND_MODE_OPTIONS: BlendModeOption[] = [
  { id: 'normal', labelId: 'Normal', labelEn: 'Normal' },
  { id: 'multiply', labelId: 'Multiply (Gelapkan)', labelEn: 'Multiply' },
  { id: 'screen', labelId: 'Screen (Terangkan)', labelEn: 'Screen' },
  { id: 'overlay', labelId: 'Overlay (Kontras)', labelEn: 'Overlay' },
  { id: 'darken', labelId: 'Darken', labelEn: 'Darken' },
  { id: 'lighten', labelId: 'Lighten', labelEn: 'Lighten' },
  { id: 'soft-light', labelId: 'Soft Light', labelEn: 'Soft Light' },
  { id: 'difference', labelId: 'Difference', labelEn: 'Difference' },
];

export function blendModeToCanvasOp(mode?: BlendMode): GlobalCompositeOperation {
  switch (mode) {
    case 'multiply':
      return 'multiply';
    case 'screen':
      return 'screen';
    case 'overlay':
      return 'overlay';
    case 'darken':
      return 'darken';
    case 'lighten':
      return 'lighten';
    case 'soft-light':
      return 'soft-light';
    case 'difference':
      return 'difference';
    case 'normal':
    default:
      return 'source-over';
  }
}

export function normalizeCrop(crop?: Partial<CropConfig>): CropConfig {
  return {
    top: roundPrecision(clamp(crop?.top ?? 0, 0, 45), 1),
    right: roundPrecision(clamp(crop?.right ?? 0, 0, 45), 1),
    bottom: roundPrecision(clamp(crop?.bottom ?? 0, 0, 45), 1),
    left: roundPrecision(clamp(crop?.left ?? 0, 0, 45), 1),
  };
}

export function hasActiveCrop(crop?: CropConfig): boolean {
  if (!crop) return false;
  return crop.top > 0 || crop.right > 0 || crop.bottom > 0 || crop.left > 0;
}

const KF_MATCH_EPSILON = 0.04;

export function sortKeyframes(keyframes: TransformKeyframe[]): TransformKeyframe[] {
  return [...keyframes].sort((a, b) => a.time - b.time);
}

/**
 * Evaluate effective clip transform at a local clip time (0..clip.duration).
 * Holds the first keyframe before kf[0].time, holds the last keyframe after kf[last].time,
 * and eases between bracketing keyframes using nextKf.easing. Preserves flipH/flipV from baseTransform.
 */
export function evaluateTransformAtLocalTime(
  baseTransform: TransformConfig,
  keyframes: TransformKeyframe[] | undefined,
  localTime: number
): TransformConfig {
  if (!keyframes || keyframes.length === 0) {
    return baseTransform;
  }

  const sorted = sortKeyframes(keyframes);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  if (localTime <= first.time + 0.0001 || sorted.length === 1) {
    return {
      ...baseTransform,
      x: first.x,
      y: first.y,
      scale: first.scale,
      rotation: first.rotation,
      opacity: first.opacity,
    };
  }

  if (localTime >= last.time - 0.0001) {
    return {
      ...baseTransform,
      x: last.x,
      y: last.y,
      scale: last.scale,
      rotation: last.rotation,
      opacity: last.opacity,
    };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (localTime >= a.time && localTime <= b.time) {
      const span = Math.max(0.0001, b.time - a.time);
      const rawT = clamp((localTime - a.time) / span, 0, 1);
      const easedT = applyEasing(rawT, b.easing);
      const lerp = (v0: number, v1: number) => roundPrecision(v0 + (v1 - v0) * easedT, 2);
      return {
        ...baseTransform,
        x: lerp(a.x, b.x),
        y: lerp(a.y, b.y),
        scale: lerp(a.scale, b.scale),
        rotation: lerp(a.rotation, b.rotation),
        opacity: lerp(a.opacity, b.opacity),
      };
    }
  }

  return baseTransform;
}

export function hasKeyframeAtTime(
  keyframes: TransformKeyframe[] | undefined,
  localTime: number,
  tolerance = KF_MATCH_EPSILON
): TransformKeyframe | null {
  if (!keyframes || keyframes.length === 0) return null;
  return keyframes.find((kf) => Math.abs(kf.time - localTime) <= tolerance) ?? null;
}

export function upsertKeyframe(
  keyframes: TransformKeyframe[] | undefined,
  localTime: number,
  values: Pick<TransformConfig, 'x' | 'y' | 'scale' | 'rotation' | 'opacity'>,
  easing: EasingType = 'ease-in-out',
  clipDuration?: number
): TransformKeyframe[] {
  const list = keyframes ? [...keyframes] : [];
  const clampedTime = roundPrecision(
    clipDuration !== undefined ? clamp(localTime, 0, clipDuration) : Math.max(0, localTime),
    3
  );
  const existingIdx = list.findIndex((kf) => Math.abs(kf.time - clampedTime) <= KF_MATCH_EPSILON);

  if (existingIdx !== -1) {
    const prev = list[existingIdx];
    list[existingIdx] = {
      ...prev,
      x: roundPrecision(values.x, 2),
      y: roundPrecision(values.y, 2),
      scale: roundPrecision(values.scale, 2),
      rotation: roundPrecision(values.rotation, 2),
      opacity: roundPrecision(values.opacity, 2),
      easing: prev.easing ?? easing,
    };
    return sortKeyframes(list);
  }

  const nextKf: TransformKeyframe = {
    id: `kf_${Math.round(clampedTime * 1000)}_${list.length + 1}`,
    time: clampedTime,
    x: roundPrecision(values.x, 2),
    y: roundPrecision(values.y, 2),
    scale: roundPrecision(values.scale, 2),
    rotation: roundPrecision(values.rotation, 2),
    opacity: roundPrecision(values.opacity, 2),
    easing,
  };

  return sortKeyframes([...list, nextKf]);
}

export function removeKeyframeAtTime(
  keyframes: TransformKeyframe[] | undefined,
  localTime: number,
  tolerance = KF_MATCH_EPSILON
): TransformKeyframe[] {
  if (!keyframes || keyframes.length === 0) return [];
  return keyframes.filter((kf) => Math.abs(kf.time - localTime) > tolerance);
}

export function removeKeyframeById(
  keyframes: TransformKeyframe[] | undefined,
  keyframeId: string
): TransformKeyframe[] {
  if (!keyframes || keyframes.length === 0) return [];
  return keyframes.filter((kf) => kf.id !== keyframeId);
}

export function findAdjacentKeyframeTime(
  keyframes: TransformKeyframe[] | undefined,
  localTime: number,
  direction: 'prev' | 'next'
): number | null {
  if (!keyframes || keyframes.length === 0) return null;
  const sorted = sortKeyframes(keyframes);
  if (direction === 'next') {
    const found = sorted.find((kf) => kf.time > localTime + 0.02);
    return found ? found.time : null;
  }
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].time < localTime - 0.02) {
      return sorted[i].time;
    }
  }
  return null;
}

/**
 * Split keyframes cleanly when a clip is cut at `firstDuration` local seconds.
 * Keyframes <= firstDuration remain on firstHalf; keyframes >= firstDuration shift by -firstDuration on secondHalf.
 */
export function splitKeyframesAtTime(
  keyframes: TransformKeyframe[] | undefined,
  firstDuration: number
): { first: TransformKeyframe[] | undefined; second: TransformKeyframe[] | undefined } {
  if (!keyframes || keyframes.length === 0) {
    return { first: undefined, second: undefined };
  }

  const first = keyframes
    .filter((kf) => kf.time <= firstDuration + 0.0001)
    .map((kf) => ({ ...kf }));

  const second = keyframes
    .filter((kf) => kf.time >= firstDuration - 0.0001)
    .map((kf, idx) => ({
      ...kf,
      id: `${kf.id}_b_${idx + 1}`,
      time: Math.max(0, roundPrecision(kf.time - firstDuration, 3)),
    }));

  return {
    first: first.length > 0 ? sortKeyframes(first) : undefined,
    second: second.length > 0 ? sortKeyframes(second) : undefined,
  };
}
