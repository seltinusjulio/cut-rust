import { clamp, roundPrecision } from './timecode';

export interface ShortcutItem {
  id: string;
  keys: string[];
  category: 'playback' | 'timeline' | 'workspace';
  labelId: string;
  labelEn: string;
}

export const KEYBOARD_SHORTCUTS: ShortcutItem[] = [
  // Playback & Transport
  { id: 'play-pause', keys: ['Space', 'K'], category: 'playback', labelId: 'Putar / Jeda', labelEn: 'Play / Pause' },
  { id: 'shuttle-rev', keys: ['J'], category: 'playback', labelId: 'Putar Mundur (-1x / -2x)', labelEn: 'Shuttle Reverse (-1x / -2x)' },
  { id: 'shuttle-fwd', keys: ['L'], category: 'playback', labelId: 'Putar Maju (1x / 2x)', labelEn: 'Shuttle Forward (1x / 2x)' },
  { id: 'step-frame', keys: ['← / →', ', / .'], category: 'playback', labelId: 'Geser 1 Frame (Shift=10f)', labelEn: 'Step 1 Frame (Shift = 10f)' },
  { id: 'jump-edges', keys: ['Home / End'], category: 'playback', labelId: 'Ke Awal / Akhir Timeline', labelEn: 'Jump to Start / End' },
  { id: 'toggle-lut-split', keys: ['Shift + D'], category: 'playback', labelId: 'Bandingkan LUT', labelEn: 'Toggle LUT Split View' },
  { id: 'toggle-guides', keys: ['G'], category: 'playback', labelId: 'Tampilkan Garis Aman', labelEn: 'Toggle Safe Guides' },

  // Timeline Editing
  { id: 'split', keys: ['S', 'C'], category: 'timeline', labelId: 'Potong Klip di Playhead', labelEn: 'Split Clip at Playhead' },
  { id: 'copy-paste', keys: ['Ctrl + C / V'], category: 'timeline', labelId: 'Salin / Tempel Klip', labelEn: 'Copy / Paste Clips' },
  { id: 'select-all', keys: ['Ctrl + A'], category: 'timeline', labelId: 'Pilih Semua Klip', labelEn: 'Select All Clips' },
  { id: 'duplicate', keys: ['Ctrl + D'], category: 'timeline', labelId: 'Duplikat Klip Terpilih', labelEn: 'Duplicate Selected Clip' },
  { id: 'delete', keys: ['Del / Backspace'], category: 'timeline', labelId: 'Hapus Klip Terpilih', labelEn: 'Delete Selected Clips' },
  { id: 'ripple-delete', keys: ['Shift + Del'], category: 'timeline', labelId: 'Ripple Delete', labelEn: 'Ripple Delete (Close Gaps)' },
  { id: 'marker-add', keys: ['M'], category: 'timeline', labelId: 'Tambah Marker', labelEn: 'Add Timeline Marker' },
  { id: 'marker-nav', keys: ['Alt / Shift + M'], category: 'timeline', labelId: 'Marker Sebelum / Berikut', labelEn: 'Jump Prev / Next Marker' },
  { id: 'mark-in-out', keys: ['I / O / Alt+X'], category: 'timeline', labelId: 'Rentang In / Out / Hapus', labelEn: 'Mark In / Out / Clear' },
  { id: 'nudge-clip', keys: ['Alt + ← / →'], category: 'timeline', labelId: 'Geser Klip 1 Frame', labelEn: 'Nudge Clip by 1 Frame' },
  { id: 'cycle-clip', keys: ['↑ / ↓'], category: 'timeline', labelId: 'Pilih Klip Sebelum / Berikut', labelEn: 'Select Prev / Next Clip' },
  { id: 'snap', keys: ['N'], category: 'timeline', labelId: 'Aktifkan / Matikan Snap', labelEn: 'Toggle Magnetic Snap' },
  { id: 'zoom-timeline', keys: ['+ / - / 0'], category: 'timeline', labelId: 'Zoom Timeline (+ / - / 0)', labelEn: 'Zoom In / Out / Reset' },
  { id: 'reset-transform', keys: ['Shift + R'], category: 'timeline', labelId: 'Reset Transformasi Klip', labelEn: 'Reset Clip Transform' },

  // Workspace & Files
  { id: 'undo-redo', keys: ['Ctrl + Z / Y'], category: 'workspace', labelId: 'Urungkan / Ulangi', labelEn: 'Undo / Redo' },
  { id: 'save-project', keys: ['Ctrl + S'], category: 'workspace', labelId: 'Simpan Proyek (.rcproj)', labelEn: 'Save Project (.rcproj)' },
  { id: 'export', keys: ['Ctrl + E'], category: 'workspace', labelId: 'Buka Dialog Ekspor', labelEn: 'Open Export Dialog' },
  { id: 'settings', keys: ['Ctrl + ,'], category: 'workspace', labelId: 'Buka Pengaturan', labelEn: 'Open Settings' },
  { id: 'panels', keys: ['[ / ] / \\'], category: 'workspace', labelId: 'Ciutkan Kiri / Kanan / Timeline', labelEn: 'Toggle Left / Right / Timeline' },
  { id: 'tabs', keys: ['1 – 6'], category: 'workspace', labelId: 'Pindah Tab Pustaka Kiri', labelEn: 'Switch Left Library Tabs' },
  { id: 'help', keys: ['? / F1'], category: 'workspace', labelId: 'Daftar Pintasan Keyboard', labelEn: 'Keyboard Shortcuts Reference' },
];

export type DroppedFileKind =
  | 'project'
  | 'template'
  | 'lut'
  | 'plugin'
  | 'subtitle'
  | 'media'
  | 'audio'
  | 'unknown';

export function classifyDroppedFile(filename: string, mimeType = ''): DroppedFileKind {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.rcproj') || lower.endsWith('.kcproj')) return 'project';
  if (lower.endsWith('.rctpl') || lower.endsWith('.kctpl')) return 'template';
  if (lower.endsWith('.cube')) return 'lut';
  if (lower.endsWith('.rcplug') || lower.endsWith('.kcplug')) return 'plugin';
  if (lower.endsWith('.srt') || lower.endsWith('.vtt')) return 'subtitle';
  if (
    mimeType.startsWith('audio/') ||
    /\.(mp3|wav|ogg|m4a|aac|flac|opus)$/i.test(lower)
  ) {
    return 'audio';
  }
  if (
    mimeType.startsWith('video/') ||
    mimeType.startsWith('image/') ||
    /\.(mp4|mov|webm|mkv|avi|png|jpe?g|webp|gif)$/i.test(lower)
  ) {
    return 'media';
  }
  return 'unknown';
}

/** Compute next J/K/L playback shuttle rate (-2, -1, 0, 1, 2) */
export function computeNextShuttleRate(currentRate: number, key: 'j' | 'k' | 'l'): number {
  if (key === 'k') return 0;
  if (key === 'l') {
    if (currentRate < 0) return 0;
    if (currentRate === 0) return 1;
    return Math.min(2, currentRate + 1);
  }
  // key === 'j'
  if (currentRate > 0) return 0;
  if (currentRate === 0) return -1;
  return Math.max(-2, currentRate - 1);
}

/**
 * Compute new timeline zoom & scrollLeft so the timestamp directly under
 * the pointer stays anchored while zooming via Ctrl+Wheel / trackpad pinch.
 */
export function computeAnchoredTimelineZoom(params: {
  currentPps: number;
  deltaY: number;
  pointerOffsetX: number;
  currentScrollLeft: number;
  minPps?: number;
  maxPps?: number;
}): { nextPps: number; nextScrollLeft: number } {
  const {
    currentPps,
    deltaY,
    pointerOffsetX,
    currentScrollLeft,
    minPps = 36,
    maxPps = 220,
  } = params;
  const factor = deltaY < 0 ? 1.14 : 1 / 1.14;
  const nextPps = Math.round(clamp(currentPps * factor, minPps, maxPps));
  if (nextPps === currentPps) {
    return { nextPps, nextScrollLeft: currentScrollLeft };
  }
  const timeAtPointer = Math.max(0, (currentScrollLeft + pointerOffsetX) / currentPps);
  const nextScrollLeft = Math.max(0, Math.round(timeAtPointer * nextPps - pointerOffsetX));
  return { nextPps, nextScrollLeft };
}

/** Compute wheel-adjusted numeric field value with Shift (fine) and Alt (coarse) modifiers */
export function computeWheelNumericStep(params: {
  currentValue: number;
  deltaY: number;
  step: number;
  min: number;
  max: number;
  shiftKey?: boolean;
  altKey?: boolean;
}): number {
  const { currentValue, deltaY, step, min, max, shiftKey = false, altKey = false } = params;
  const direction = deltaY < 0 ? 1 : -1;
  const multiplier = shiftKey ? 0.25 : altKey ? 5 : 1;
  const next = clamp(currentValue + direction * step * multiplier, min, max);
  return roundPrecision(next, step < 0.1 ? 2 : 1);
}

/**
 * Compute optimal timeline zoom (pixels per second) so the full project duration
 * fits comfortably inside the visible horizontal timeline viewport.
 */
export function computeZoomToFitPps(params: {
  viewportWidthPx: number;
  totalDurationSec: number;
  minPps?: number;
  maxPps?: number;
  rightPaddingPx?: number;
}): number {
  const {
    viewportWidthPx,
    totalDurationSec,
    minPps = 36,
    maxPps = 220,
    rightPaddingPx = 40,
  } = params;
  if (!Number.isFinite(viewportWidthPx) || viewportWidthPx <= 0) {
    return clamp(72, minPps, maxPps);
  }
  const usableWidth = Math.max(120, viewportWidthPx - rightPaddingPx);
  const effectiveDuration = Math.max(4, Number.isFinite(totalDurationSec) ? totalDurationSec : 4);
  const rawPps = usableWidth / effectiveDuration;
  return Math.round(clamp(rawPps, minPps, maxPps));
}

const COMPACT_TRACK_LABELS: Record<string, { id: string; en: string }> = {
  'Judul & Promo': { id: 'Judul', en: 'Titles' },
  'Titles & Promo': { id: 'Judul', en: 'Titles' },
  'Subtitle & Lower 3rd': { id: 'Subtitle', en: 'Subtitles' },
  'Color Grading & LUT': { id: 'Warna', en: 'Color' },
  'Overlay / B-Roll': { id: 'Overlay', en: 'Overlay' },
  'Video Utama': { id: 'Video 1', en: 'Video 1' },
  'Main Video': { id: 'Video 1', en: 'Video 1' },
  'Narasi / Dialog': { id: 'Narasi', en: 'Voice' },
  'Narration / Voice': { id: 'Narasi', en: 'Voice' },
  'Musik Latar': { id: 'Musik', en: 'Music' },
  'Background Music': { id: 'Musik', en: 'Music' },
};

/**
 * Returns a concise track label so track headers never truncate with ellipsis,
 * including for projects saved with older verbose track names.
 */
export function formatCompactTrackLabel(
  track: { nameId: string; nameEn: string },
  locale: 'id' | 'en'
): string {
  const raw = locale === 'id' ? track.nameId : track.nameEn;
  const mapped = COMPACT_TRACK_LABELS[raw];
  return mapped ? mapped[locale] : raw;
}

