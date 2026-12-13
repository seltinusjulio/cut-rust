import type {
  InOutRange,
  Locale,
  MediaAsset,
  ProjectDocument,
  ResolutionPresetId,
  Track,
} from '../types/editor';
import { clamp, roundPrecision } from './timecode';

export type ExportQualityPreset = 'high' | 'balanced' | 'compact';
export type ExportRangeMode = 'full' | 'inout';

export interface ExportQualitySpec {
  id: ExportQualityPreset;
  videoBitsPerSecond: number;
  bitrateLabel: string;
}

export const EXPORT_QUALITY_SPECS: Record<ExportQualityPreset, ExportQualitySpec> = {
  high: {
    id: 'high',
    videoBitsPerSecond: 12_000_000,
    bitrateLabel: '12 Mbps',
  },
  balanced: {
    id: 'balanced',
    videoBitsPerSecond: 6_000_000,
    bitrateLabel: '6 Mbps',
  },
  compact: {
    id: 'compact',
    videoBitsPerSecond: 3_000_000,
    bitrateLabel: '3 Mbps',
  },
};

export interface RenderPlan {
  startTime: number;
  endTime: number;
  durationSec: number;
  videoBitsPerSecond: number;
  estimatedMb: number;
  effectiveRangeMode: ExportRangeMode;
  hasValidInOut: boolean;
}

export function hasUsableInOutRange(
  inOutRange: InOutRange | undefined,
  totalDuration: number
): boolean {
  if (!inOutRange) return false;
  const inT = inOutRange.inTime ?? 0;
  const outT = inOutRange.outTime ?? totalDuration;
  const hasExplicitPoint = inOutRange.inTime !== null || inOutRange.outTime !== null;
  return hasExplicitPoint && outT > inT + 0.05;
}

export function computeRenderPlan(options: {
  totalDuration: number;
  inOutRange?: InOutRange;
  rangeMode: ExportRangeMode;
  quality: ExportQualityPreset;
  maxBrowserRenderSec?: number;
}): RenderPlan {
  const { totalDuration, inOutRange, rangeMode, quality, maxBrowserRenderSec = 30 } = options;
  const safeTotal = Math.max(0.1, totalDuration);
  const validInOut = hasUsableInOutRange(inOutRange, safeTotal);
  const useInOut = rangeMode === 'inout' && validInOut;

  const rawStart = useInOut && inOutRange?.inTime !== null && inOutRange?.inTime !== undefined
    ? clamp(inOutRange.inTime, 0, safeTotal)
    : 0;
  const rawEnd = useInOut && inOutRange?.outTime !== null && inOutRange?.outTime !== undefined
    ? clamp(inOutRange.outTime, rawStart + 0.1, safeTotal)
    : safeTotal;

  const endTime = roundPrecision(Math.min(rawEnd, rawStart + maxBrowserRenderSec), 2);
  const startTime = roundPrecision(rawStart, 2);
  const durationSec = roundPrecision(Math.max(0.1, endTime - startTime), 2);

  const spec = EXPORT_QUALITY_SPECS[quality] ?? EXPORT_QUALITY_SPECS.balanced;
  // Video bitrate + ~192 kbps Opus audio
  const totalBitsPerSecond = spec.videoBitsPerSecond + 192_000;
  const estimatedMb = roundPrecision((totalBitsPerSecond * durationSec) / (8 * 1024 * 1024), 1);

  return {
    startTime,
    endTime,
    durationSec,
    videoBitsPerSecond: spec.videoBitsPerSecond,
    estimatedMb: Math.max(0.1, estimatedMb),
    effectiveRangeMode: useInOut ? 'inout' : 'full',
    hasValidInOut: validInOut,
  };
}

export interface BlankProjectPresetOption {
  id: string;
  resolutionId: ResolutionPresetId;
  fps: 24 | 30 | 60;
  titleId: string;
  titleEn: string;
  badge: string;
  dimensionsLabel: string;
}

export const BLANK_PROJECT_PRESETS: BlankProjectPresetOption[] = [
  {
    id: 'blank-4k-169',
    resolutionId: '4k-uhd',
    fps: 30,
    titleId: '4K Lanskap',
    titleEn: '4K Landscape',
    badge: '16:9 · 30fps',
    dimensionsLabel: '3840 × 2160',
  },
  {
    id: 'blank-1080-169',
    resolutionId: '1080p-fhd',
    fps: 30,
    titleId: 'Full HD 1080p',
    titleEn: 'Full HD 1080p',
    badge: '16:9 · 30fps',
    dimensionsLabel: '1920 × 1080',
  },
  {
    id: 'blank-4k-vertical',
    resolutionId: '4k-vertical',
    fps: 30,
    titleId: 'Vertikal / Reels',
    titleEn: 'Vertical / Reels',
    badge: '9:16 · 30fps',
    dimensionsLabel: '2160 × 3840',
  },
  {
    id: 'blank-square',
    resolutionId: '2k-square',
    fps: 30,
    titleId: 'Persegi (Feed)',
    titleEn: 'Square (Feed)',
    badge: '1:1 · 30fps',
    dimensionsLabel: '2048 × 2048',
  },
];

export function createEmptyBlankProject(options: {
  locale: Locale;
  resolutionId?: ResolutionPresetId;
  fps?: 24 | 30 | 60;
  tracks: Track[];
  media: MediaAsset[];
  nowMs?: number;
}): ProjectDocument {
  const {
    locale,
    resolutionId = '4k-uhd',
    fps = 30,
    tracks,
    media,
    nowMs = Date.now(),
  } = options;

  const formatShort =
    resolutionId === '4k-vertical'
      ? locale === 'id'
        ? 'Vertikal'
        : 'Vertical'
      : resolutionId === '2k-square'
        ? locale === 'id'
          ? 'Persegi'
          : 'Square'
        : resolutionId === '1080p-fhd'
          ? '1080p'
          : '4K';

  return {
    fileType: 'rustcut-project',
    schemaVersion: '1.0.0',
    id: `proj_blank_${nowMs}`,
    name: locale === 'id' ? `Proyek Baru ${formatShort}` : `Untitled ${formatShort} Project`,
    updatedAt: new Date(nowMs).toISOString(),
    settings: {
      resolutionId,
      fps,
      previewQuality: 'half',
      showSafeGuides: false,
      snapEnabled: true,
    },
    tracks: tracks.map((tr) => ({ ...tr })),
    clips: [],
    media: media.map((m) => ({ ...m })),
  };
}
