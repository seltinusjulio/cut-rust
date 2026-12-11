import type { Clip, TextPresetDefinition } from '../types/editor';
import { TEXT_PRESETS } from '../data/presets';
import { roundPrecision } from './timecode';

export interface SubtitleCue {
  startTime: number; // seconds
  endTime: number; // seconds
  text: string;
}

/**
 * Parse SRT (`00:00:01,500`) or WebVTT (`00:00:01.500` or `01:02.500`) timestamp to seconds.
 */
export function parseSubtitleTimestamp(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':');
  if (parts.length !== 2 && parts.length !== 3) return null;

  let hours = 0;
  let minutes = 0;
  let seconds = 0;

  if (parts.length === 3) {
    hours = Number(parts[0]);
    minutes = Number(parts[1]);
    seconds = Number(parts[2]);
  } else {
    minutes = Number(parts[0]);
    seconds = Number(parts[1]);
  }

  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || !Number.isFinite(seconds)) {
    return null;
  }
  if (hours < 0 || minutes < 0 || seconds < 0) return null;

  return roundPrecision(hours * 3600 + minutes * 60 + seconds, 3);
}

function formatTimestampParts(seconds: number, msSeparator: ',' | '.'): string {
  const safe = Math.max(0, seconds);
  const totalMs = Math.round(safe * 1000);
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);

  return (
    `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` +
    `${msSeparator}${String(ms).padStart(3, '0')}`
  );
}

export function formatSrtTimestamp(seconds: number): string {
  return formatTimestampParts(seconds, ',');
}

export function formatVttTimestamp(seconds: number): string {
  return formatTimestampParts(seconds, '.');
}

function stripInlineSubtitleTags(text: string): string {
  return text
    .replace(/<\/?(i|b|u|font|c|v|lang)[^>]*>/gi, '')
    .replace(/\{\\[^}]+\}/g, '')
    .trim();
}

/**
 * Parse both SubRip (.srt) and WebVTT (.vtt) text content into sorted SubtitleCue objects.
 * Ignores BOM, WEBVTT header, NOTE/STYLE/REGION blocks, cue IDs, and VTT positioning settings.
 */
export function parseSubtitleFile(content: string): SubtitleCue[] {
  const normalized = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (const rawBlock of blocks) {
    const lines = rawBlock
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) continue;

    const firstUpper = lines[0].toUpperCase();
    if (
      firstUpper.startsWith('WEBVTT') ||
      firstUpper.startsWith('NOTE') ||
      firstUpper.startsWith('STYLE') ||
      firstUpper.startsWith('REGION')
    ) {
      continue;
    }

    const timingLineIdx = lines.findIndex((line) => line.includes('-->'));
    if (timingLineIdx === -1) continue;

    const timingLine = lines[timingLineIdx];
    const arrowParts = timingLine.split('-->');
    if (arrowParts.length < 2) continue;

    const startRaw = arrowParts[0].trim();
    // Ignore optional VTT cue settings after end timestamp (e.g., "00:00:04.200 align:center line:85%")
    const endRaw = arrowParts[1].trim().split(/\s+/)[0];

    const startTime = parseSubtitleTimestamp(startRaw);
    const endTime = parseSubtitleTimestamp(endRaw);
    if (startTime === null || endTime === null || endTime <= startTime) continue;

    const textLines = lines
      .slice(timingLineIdx + 1)
      .map(stripInlineSubtitleTags)
      .filter((l) => l.length > 0);

    if (textLines.length === 0) continue;

    cues.push({
      startTime,
      endTime,
      text: textLines.join('\n'),
    });
  }

  return cues.sort((a, b) => a.startTime - b.startTime);
}

/**
 * Convert parsed SubtitleCues into RustCut timeline Text Clips using a clean subtitle preset.
 */
export function subtitleCuesToTextClips(
  cues: SubtitleCue[],
  targetTrackId: string,
  preset?: TextPresetDefinition,
  idSeed: number = Date.now()
): Clip[] {
  const basePreset =
    preset ??
    TEXT_PRESETS.find((p) => p.id === 'sub-cinema-bar') ??
    TEXT_PRESETS[0];

  return cues.map((cue, idx) => {
    const lines = cue.text.split('\n').filter((l) => l.trim().length > 0);
    const primary = lines[0] ?? cue.text;
    const secondary = lines.slice(1).join(' ');
    const duration = Math.max(0.25, roundPrecision(cue.endTime - cue.startTime, 3));

    return {
      id: `sub_${idSeed}_${idx + 1}`,
      trackId: targetTrackId,
      type: 'text',
      name: `Subtitle ${idx + 1}`,
      startTime: Math.max(0, roundPrecision(cue.startTime, 3)),
      duration,
      trimIn: 0,
      speed: 1,
      transform: { ...basePreset.defaultTransform },
      transitionIn: 'none',
      transitionInDuration: 0,
      transitionOut: 'none',
      transitionOutDuration: 0,
      transitionEasing: 'ease-in-out',
      text: {
        ...basePreset.config,
        content: primary,
        subContent: secondary,
      },
      activePluginIds: [],
    };
  });
}

/**
 * Extract sorted subtitle cues from all text clips in the timeline.
 */
export function extractSubtitleCuesFromClips(clips: Clip[]): SubtitleCue[] {
  return clips
    .filter((c) => c.type === 'text' && c.text && (c.text.content.trim() || c.text.subContent.trim()))
    .sort((a, b) => a.startTime - b.startTime)
    .map((clip) => {
      const primary = clip.text?.content.trim() ?? '';
      const secondary = clip.text?.subContent.trim() ?? '';
      const combined = secondary ? `${primary}\n${secondary}` : primary;
      return {
        startTime: Math.max(0, roundPrecision(clip.startTime, 3)),
        endTime: Math.max(
          roundPrecision(clip.startTime + 0.1, 3),
          roundPrecision(clip.startTime + clip.duration, 3)
        ),
        text: combined,
      };
    });
}

export function serializeClipsToSrt(clips: Clip[]): string {
  const cues = extractSubtitleCuesFromClips(clips);
  return cues
    .map(
      (cue, idx) =>
        `${idx + 1}\n${formatSrtTimestamp(cue.startTime)} --> ${formatSrtTimestamp(cue.endTime)}\n${cue.text}`
    )
    .join('\n\n')
    .concat(cues.length > 0 ? '\n' : '');
}

export function serializeClipsToVtt(clips: Clip[]): string {
  const cues = extractSubtitleCuesFromClips(clips);
  const body = cues
    .map(
      (cue, idx) =>
        `${idx + 1}\n${formatVttTimestamp(cue.startTime)} --> ${formatVttTimestamp(cue.endTime)}\n${cue.text}`
    )
    .join('\n\n');
  return body ? `WEBVTT\n\n${body}\n` : 'WEBVTT\n';
}
