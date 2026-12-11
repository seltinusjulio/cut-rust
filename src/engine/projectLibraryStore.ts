import type { ProjectDocument } from '../types/editor';
import {
  DEFAULT_COLOR_GRADE,
  DEFAULT_TRACKS,
  DEFAULT_TRANSFORM,
  INITIAL_MEDIA_ASSETS,
} from '../data/presets';

export const PROJECT_LIBRARY_STORAGE_KEY = 'rustcut_project_library_v1';
export const SEED_STAGE1_PROJECT_ID = 'proj_stage1_aroll_master';
const MAX_SAVED_PROJECTS = 12;

/**
 * Deterministic Stage 1 ("A-Roll Master") project seeded on first launch so users can
 * immediately experience inserting a Stage 1 project into Stage 2, editing Stage 1,
 * and seeing Stage 2 auto-sync without re-exporting.
 */
export function createSeedStage1Project(): ProjectDocument {
  return {
    fileType: 'rustcut-project',
    schemaVersion: '1.0.0',
    id: SEED_STAGE1_PROJECT_ID,
    name: 'Tahap 1 · A-Roll Master',
    updatedAt: '2026-01-01T00:00:00.000Z',
    settings: {
      resolutionId: '4k-uhd',
      fps: 30,
      previewQuality: 'half',
      showSafeGuides: false,
      snapEnabled: true,
    },
    tracks: DEFAULT_TRACKS.map((t) => ({ ...t })),
    media: INITIAL_MEDIA_ASSETS.map((m) => ({ ...m })),
    clips: [
      {
        id: 's1_v1_take1',
        trackId: 'track-v1',
        type: 'video',
        name: 'A-Roll Take 1 (Bersih)',
        mediaId: 'media-chapel',
        startTime: 0,
        duration: 4,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'soft-dissolve',
        transitionInDuration: 0.4,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        kenBurns: { enabled: true, startScale: 100, endScale: 105, panX: 0, panY: -8 },
        activePluginIds: [],
      },
      {
        id: 's1_v1_take2',
        trackId: 'track-v1',
        type: 'video',
        name: 'A-Roll Take 2 (Mastered)',
        mediaId: 'media-bromo',
        startTime: 4,
        duration: 4,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'cross-dissolve',
        transitionInDuration: 0.35,
        transitionOut: 'soft-dissolve',
        transitionOutDuration: 0.4,
        transitionEasing: 'ease-in-out',
        kenBurns: { enabled: true, startScale: 102, endScale: 108, panX: 12, panY: 0 },
        activePluginIds: [],
      },
      {
        id: 's1_c1_grade',
        trackId: 'track-c1',
        type: 'color',
        name: 'Master Grade · Warm Cinema',
        startTime: 0,
        duration: 8,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'none',
        transitionInDuration: 0,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        colorGrade: {
          ...DEFAULT_COLOR_GRADE,
          lutId: 'warm-golden-hour',
          lutIntensity: 62,
          contrast: 10,
          saturation: 6,
          vignette: 18,
        },
        activePluginIds: [],
      },
      {
        id: 's1_a1_mic',
        trackId: 'track-a1',
        type: 'audio',
        name: 'Mic Studio Master (Clean)',
        mediaId: 'audio-narration-sample',
        startTime: 0,
        duration: 8,
        trimIn: 0,
        speed: 1,
        transform: { ...DEFAULT_TRANSFORM },
        transitionIn: 'none',
        transitionInDuration: 0,
        transitionOut: 'none',
        transitionOutDuration: 0,
        transitionEasing: 'ease-in-out',
        audio: {
          volume: 112,
          muted: false,
          pan: 0,
          fadeIn: 0.25,
          fadeOut: 0.4,
          ducking: 0,
        },
        activePluginIds: [],
      },
    ],
    markers: [],
    inOutRange: { inTime: null, outTime: null },
  };
}

export function loadSavedProjects(): ProjectDocument[] {
  const seed = createSeedStage1Project();
  if (typeof window === 'undefined') return [seed];

  try {
    const raw = window.localStorage.getItem(PROJECT_LIBRARY_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(PROJECT_LIBRARY_STORAGE_KEY, JSON.stringify([seed]));
      return [seed];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [seed];

    const valid = parsed.filter(
      (item): item is ProjectDocument =>
        Boolean(item) &&
        item.fileType === 'rustcut-project' &&
        typeof item.id === 'string' &&
        Array.isArray(item.clips) &&
        Array.isArray(item.tracks)
    );
    if (valid.length === 0) return [seed];
    return valid;
  } catch {
    return [seed];
  }
}

export function saveProjectsToStorage(projects: ProjectDocument[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      PROJECT_LIBRARY_STORAGE_KEY,
      JSON.stringify(projects.slice(0, MAX_SAVED_PROJECTS))
    );
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function upsertProjectInLibrary(
  projects: ProjectDocument[],
  doc: ProjectDocument
): ProjectDocument[] {
  const stamped: ProjectDocument = {
    ...doc,
    updatedAt: new Date().toISOString(),
  };
  const filtered = projects.filter((p) => p.id !== doc.id);
  return [stamped, ...filtered].slice(0, MAX_SAVED_PROJECTS);
}

export function removeProjectFromLibrary(
  projects: ProjectDocument[],
  projectId: string
): ProjectDocument[] {
  return projects.filter((p) => p.id !== projectId);
}
