import type {
  Clip,
  InOutRange,
  MarkerColor,
  RcPlugin,
  MediaAsset,
  ProjectDocument,
  TemplateDocument,
  TemplateSlotDefinition,
  TimelineMarker,
  Track,
  TrackType,
} from '../types/editor';
import { applyEasing, clamp, roundPrecision } from './timecode';
import { splitKeyframesAtTime } from './keyframeEngine';

export function getTimelineDuration(clips: Clip[]): number {
  if (clips.length === 0) return 10;
  const maxEnd = clips.reduce((acc, clip) => Math.max(acc, clip.startTime + clip.duration), 0);
  return Math.max(5, roundPrecision(maxEnd, 2));
}

export function evaluateActiveClipsAtTime(
  tracks: Track[],
  clips: Clip[],
  time: number
): {
  videoClips: Clip[];
  colorClips: Clip[];
  textClips: Clip[];
} {
  const trackMap = new Map(tracks.map((t) => [t.id, t]));

  const isVisibleAt = (clip: Clip) => {
    const track = trackMap.get(clip.trackId);
    if (!track || !track.visible) return false;
    return time >= clip.startTime - 0.0001 && time <= clip.startTime + clip.duration + 0.0001;
  };

  // Bottom-up compositing order: V1 first, then V2 on top
  const videoOrder = tracks
    .filter((t) => t.type === 'video')
    .reverse()
    .map((t) => t.id);

  const videoClips = clips
    .filter((c) => c.type === 'video' && isVisibleAt(c))
    .sort((a, b) => videoOrder.indexOf(a.trackId) - videoOrder.indexOf(b.trackId));

  const colorClips = clips.filter((c) => c.type === 'color' && isVisibleAt(c));

  const textOrder = tracks
    .filter((t) => t.type === 'text')
    .reverse()
    .map((t) => t.id);

  const textClips = clips
    .filter((c) => c.type === 'text' && isVisibleAt(c))
    .sort((a, b) => textOrder.indexOf(a.trackId) - textOrder.indexOf(b.trackId));

  return { videoClips, colorClips, textClips };
}

export function computeClipTransitionState(clip: Clip, time: number): {
  inProgress: number; // 0 = start of in-transition, 1 = fully visible
  outProgress: number; // 0 = fully visible, 1 = end of out-transition
  localTime: number;
  normalizedTime: number;
} {
  const localTime = clamp(time - clip.startTime, 0, clip.duration);
  const normalizedTime = clip.duration > 0 ? localTime / clip.duration : 0;

  let inProgress = 1;
  if (clip.transitionIn !== 'none' && clip.transitionInDuration > 0) {
    const rawIn = clamp(localTime / clip.transitionInDuration, 0, 1);
    inProgress = applyEasing(rawIn, clip.transitionEasing);
  }

  let outProgress = 0;
  if (clip.transitionOut !== 'none' && clip.transitionOutDuration > 0) {
    const remaining = clip.duration - localTime;
    const rawOut = clamp(1 - remaining / clip.transitionOutDuration, 0, 1);
    outProgress = applyEasing(rawOut, clip.transitionEasing);
  }

  return { inProgress, outProgress, localTime, normalizedTime };
}

export function splitClipAtTime(
  clips: Clip[],
  clipId: string,
  splitTime: number
): Clip[] {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return clips;

  const minSegment = 0.2;
  if (
    splitTime <= target.startTime + minSegment ||
    splitTime >= target.startTime + target.duration - minSegment
  ) {
    return clips;
  }

  const firstDuration = roundPrecision(splitTime - target.startTime, 3);
  const secondDuration = roundPrecision(target.duration - firstDuration, 3);
  const splitKfs = splitKeyframesAtTime(target.keyframes, firstDuration);

  const firstHalf: Clip = {
    ...target,
    duration: firstDuration,
    transitionOut: 'none',
    transitionOutDuration: 0,
    ...(target.crop ? { crop: { ...target.crop } } : {}),
    ...(splitKfs.first ? { keyframes: splitKfs.first } : { keyframes: undefined }),
    ...(target.audio
      ? {
          audio: {
            ...target.audio,
            fadeIn: Math.min(target.audio.fadeIn, firstDuration),
            fadeOut: 0,
          },
        }
      : {}),
  };

  const secondHalf: Clip = {
    ...target,
    id: `${target.id}_part2_${Math.round(splitTime * 100)}`,
    name: `${target.name} (B)`,
    startTime: roundPrecision(splitTime, 3),
    duration: secondDuration,
    trimIn: roundPrecision(target.trimIn + firstDuration * target.speed, 3),
    transitionIn: 'none',
    transitionInDuration: 0,
    ...(target.crop ? { crop: { ...target.crop } } : {}),
    ...(splitKfs.second ? { keyframes: splitKfs.second } : { keyframes: undefined }),
    ...(target.audio
      ? {
          audio: {
            ...target.audio,
            fadeIn: 0,
            fadeOut: Math.min(target.audio.fadeOut, secondDuration),
          },
        }
      : {}),
  };

  return clips.flatMap((c) => (c.id === clipId ? [firstHalf, secondHalf] : [c]));
}

export function replaceSlotMedia(
  clips: Clip[],
  clipId: string,
  newMediaId: string,
  newMediaName?: string
): Clip[] {
  return clips.map((clip) => {
    if (clip.id !== clipId) return clip;
    return {
      ...clip,
      mediaId: newMediaId,
      name: newMediaName ?? clip.name,
      // Explicitly preserve template timing, transitions, transform, and kenBurns!
    };
  });
}

export function convertProjectToTemplate(
  project: ProjectDocument,
  meta: {
    nameId: string;
    nameEn: string;
    descriptionId: string;
    descriptionEn: string;
    category: TemplateDocument['category'];
  }
): TemplateDocument {
  const slots: TemplateSlotDefinition[] = [];
  let slotIndex = 1;

  const templateClips: Clip[] = project.clips.map((clip) => {
    if (clip.type === 'video') {
      const slotId = clip.slotId ?? `slot-${slotIndex}`;
      const labelId = clip.slotLabelId ?? `Slot Video ${slotIndex}`;
      const labelEn = clip.slotLabelEn ?? `Video Slot ${slotIndex}`;
      slotIndex += 1;

      slots.push({
        slotId,
        clipId: clip.id,
        labelId,
        labelEn,
        duration: clip.duration,
        // Intentionally strip user-specific media binding when saving as a clean reusable template
        defaultMediaId: undefined,
      });

      return {
        ...cloneClipDeep(clip),
        slotId,
        slotLabelId: labelId,
        slotLabelEn: labelEn,
        mediaId: undefined,
      };
    }
    return cloneClipDeep(clip);
  });

  return {
    fileType: 'rustcut-template',
    schemaVersion: '1.0.0',
    id: `tpl_${Date.now()}`,
    nameId: meta.nameId,
    nameEn: meta.nameEn,
    descriptionId: meta.descriptionId,
    descriptionEn: meta.descriptionEn,
    category: meta.category,
    settings: { ...project.settings },
    tracks: project.tracks.map((t) => ({ ...t })),
    clips: templateClips,
    slots,
    ...(project.markers && project.markers.length > 0
      ? { markers: project.markers.map((m) => ({ ...m })) }
      : {}),
  };
}

export function instantiateTemplateToProject(
  template: TemplateDocument,
  availableMedia: MediaAsset[],
  projectName?: string
): ProjectDocument {
  const fallbackMedia = availableMedia[0]?.id;

  const hydratedClips: Clip[] = template.clips.map((clip, idx) => {
    const cloned = cloneClipDeep(clip);
    if (cloned.type === 'video') {
      const matchingSlot = template.slots.find((s) => s.clipId === cloned.id);
      const resolvedMediaId =
        cloned.mediaId ??
        matchingSlot?.defaultMediaId ??
        availableMedia[idx % Math.max(1, availableMedia.length)]?.id ??
        fallbackMedia;
      return {
        ...cloned,
        mediaId: resolvedMediaId,
      };
    }
    return cloned;
  });

  return {
    fileType: 'rustcut-project',
    schemaVersion: '1.0.0',
    id: `proj_${Date.now()}`,
    name: projectName ?? template.nameId,
    templateOriginId: template.id,
    updatedAt: new Date().toISOString(),
    settings: { ...template.settings },
    tracks: template.tracks.map((t) => ({ ...t })),
    clips: hydratedClips,
    media: availableMedia.map((m) => ({ ...m })),
    markers: template.markers ? template.markers.map((m) => ({ ...m })) : [],
    inOutRange: template.inOutRange
      ? { ...template.inOutRange }
      : { inTime: null, outTime: null },
  };
}

export function serializeProjectFile(project: ProjectDocument): string {
  return JSON.stringify(
    {
      ...project,
      fileType: 'rustcut-project',
      schemaVersion: '1.0.0',
      updatedAt: new Date().toISOString(),
    },
    null,
    2
  );
}

export function serializeTemplateFile(template: TemplateDocument): string {
  return JSON.stringify(
    {
      ...template,
      fileType: 'rustcut-template',
      schemaVersion: '1.0.0',
    },
    null,
    2
  );
}

export function parseProjectFile(jsonText: string): ProjectDocument {
  const parsed = JSON.parse(jsonText) as Partial<ProjectDocument> & { fileType?: string };
  if (parsed.fileType !== 'rustcut-project' && parsed.fileType !== 'karsacut-project') {
    throw new Error('Invalid file: expected a RustCut Edit Project (.rcproj)');
  }
  if (!Array.isArray(parsed.tracks) || !Array.isArray(parsed.clips) || !parsed.settings) {
    throw new Error('Corrupted .rcproj file: missing tracks, clips, or settings');
  }
  return {
    ...(parsed as ProjectDocument),
    fileType: 'rustcut-project',
  };
}

export function parseTemplateFile(jsonText: string): TemplateDocument {
  const parsed = JSON.parse(jsonText) as Partial<TemplateDocument> & { fileType?: string };
  if (parsed.fileType !== 'rustcut-template' && parsed.fileType !== 'karsacut-template') {
    throw new Error('Invalid file: expected a RustCut Template (.rctpl)');
  }
  if (!Array.isArray(parsed.tracks) || !Array.isArray(parsed.clips) || !parsed.settings) {
    throw new Error('Corrupted .rctpl file: missing template tracks or clips');
  }
  return {
    ...(parsed as TemplateDocument),
    fileType: 'rustcut-template',
  };
}

export function validateAndParsePluginFile(jsonText: string): RcPlugin {
  const parsed = JSON.parse(jsonText) as Partial<RcPlugin> & { fileType?: string };
  if (parsed.fileType !== 'rustcut-plugin' && parsed.fileType !== 'karsacut-plugin') {
    throw new Error('Invalid plugin file: expected a RustCut Plugin (.rcplug)');
  }
  if (!parsed.id || !parsed.name || !parsed.author || !parsed.category) {
    throw new Error('Incomplete .rcplug manifest: id, name, author, and category are required');
  }
  const validCategories = ['transition', 'text-preset', 'effect', 'lut-filter'];
  if (!validCategories.includes(parsed.category)) {
    throw new Error(`Unsupported plugin category: ${parsed.category}`);
  }
  return {
    fileType: 'rustcut-plugin',
    schemaVersion: '1.0.0',
    id: String(parsed.id),
    name: String(parsed.name),
    author: String(parsed.author),
    version: String(parsed.version ?? '1.0.0'),
    category: parsed.category,
    descriptionId: String(parsed.descriptionId ?? parsed.descriptionEn ?? parsed.name),
    descriptionEn: String(parsed.descriptionEn ?? parsed.descriptionId ?? parsed.name),
    enabled: parsed.enabled ?? true,
    builtIn: false,
    config: parsed.config ?? {},
  };
}

// ============================================================================
// Stage 2: Standard NLE Timeline Operations (Pure & Zero-DOM)
// ============================================================================

export function cloneClipDeep(clip: Clip): Clip {
  return {
    ...clip,
    transform: { ...clip.transform },
    activePluginIds: [...clip.activePluginIds],
    ...(clip.kenBurns ? { kenBurns: { ...clip.kenBurns } } : {}),
    ...(clip.colorGrade
      ? {
          colorGrade: {
            ...clip.colorGrade,
            ...(clip.colorGrade.customLut
              ? {
                  customLut: {
                    ...clip.colorGrade.customLut,
                    data: [...clip.colorGrade.customLut.data],
                  },
                }
              : {}),
          },
        }
      : {}),
    ...(clip.text ? { text: { ...clip.text } } : {}),
    ...(clip.audio ? { audio: { ...clip.audio } } : {}),
    ...(clip.crop ? { crop: { ...clip.crop } } : {}),
    ...(clip.keyframes ? { keyframes: clip.keyframes.map((kf) => ({ ...kf })) } : {}),
    ...(clip.linkedProjectSnapshot
      ? {
          linkedProjectSnapshot: {
            ...clip.linkedProjectSnapshot,
            settings: { ...clip.linkedProjectSnapshot.settings },
            tracks: clip.linkedProjectSnapshot.tracks.map((t) => ({ ...t })),
            clips: clip.linkedProjectSnapshot.clips.map((c) => ({ ...c })),
            media: clip.linkedProjectSnapshot.media.map((m) => ({ ...m })),
          },
        }
      : {}),
  };
}

/**
 * Ripple-delete one or more clips: removes each target clip (skipping clips on locked tracks)
 * and shifts downstream clips on the same affected track(s) left to close the deleted durations.
 */
export function rippleDeleteClips(
  clips: Clip[],
  clipIds: string[],
  lockedTrackIds: ReadonlySet<string> = new Set()
): Clip[] {
  if (clipIds.length === 0) return clips;
  const targetSet = new Set(clipIds);

  // Collect deleted intervals per track (only on unlocked tracks)
  const deletedByTrack = new Map<string, Array<{ start: number; end: number }>>();
  const actuallyDeletedIds = new Set<string>();

  for (const clip of clips) {
    if (!targetSet.has(clip.id)) continue;
    if (lockedTrackIds.has(clip.trackId)) continue;
    actuallyDeletedIds.add(clip.id);
    const list = deletedByTrack.get(clip.trackId) ?? [];
    list.push({
      start: clip.startTime,
      end: roundPrecision(clip.startTime + clip.duration, 3),
    });
    deletedByTrack.set(clip.trackId, list);
  }

  if (actuallyDeletedIds.size === 0) return clips;

  // Merge overlapping/adjacent deleted intervals per track
  const mergedByTrack = new Map<string, Array<{ start: number; end: number }>>();
  for (const [trackId, intervals] of deletedByTrack.entries()) {
    const sorted = [...intervals].sort((a, b) => a.start - b.start);
    const merged: Array<{ start: number; end: number }> = [];
    for (const iv of sorted) {
      const prev = merged[merged.length - 1];
      if (!prev || iv.start > prev.end + 0.0001) {
        merged.push({ ...iv });
      } else {
        prev.end = Math.max(prev.end, iv.end);
      }
    }
    mergedByTrack.set(trackId, merged);
  }

  return clips
    .filter((clip) => !actuallyDeletedIds.has(clip.id))
    .map((clip) => {
      const intervals = mergedByTrack.get(clip.trackId);
      if (!intervals || intervals.length === 0) return clip;

      let shiftLeft = 0;
      for (const iv of intervals) {
        if (clip.startTime >= iv.end - 0.0001) {
          shiftLeft += iv.end - iv.start;
        } else if (clip.startTime > iv.start) {
          shiftLeft += clip.startTime - iv.start;
        }
      }

      if (shiftLeft <= 0) return clip;
      return {
        ...clip,
        startTime: Math.max(0, roundPrecision(clip.startTime - shiftLeft, 3)),
      };
    });
}

/** Deep-clone selected clips sorted by startTime for clipboard storage */
export function copyClipsToClipboard(clips: Clip[], clipIds: string[]): Clip[] {
  if (clipIds.length === 0) return [];
  const idSet = new Set(clipIds);
  return clips
    .filter((c) => idSet.has(c.id))
    .sort((a, b) => a.startTime - b.startTime)
    .map(cloneClipDeep);
}

/**
 * Paste clipboard clips at `pasteTime`, preserving relative timing offsets between clips
 * and keeping original tracks when available & unlocked (otherwise falling back to an unlocked track of the same type).
 */
export function pasteClipsAtTime(
  existingClips: Clip[],
  clipboard: Clip[],
  pasteTime: number,
  tracks: Track[],
  idSeed: number = Date.now()
): { clips: Clip[]; pastedIds: string[] } {
  if (clipboard.length === 0) {
    return { clips: existingClips, pastedIds: [] };
  }

  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const existingIds = new Set(existingClips.map((c) => c.id));
  const minStart = Math.min(...clipboard.map((c) => c.startTime));
  const anchorTime = Math.max(0, roundPrecision(pasteTime, 3));

  const pastedClips: Clip[] = [];
  const pastedIds: string[] = [];

  clipboard.forEach((source, index) => {
    let targetTrack = trackMap.get(source.trackId);
    if (!targetTrack || targetTrack.locked) {
      targetTrack = tracks.find((t) => t.type === source.type && !t.locked);
    }
    if (!targetTrack) return;

    let candidateId = `clip_paste_${idSeed}_${index + 1}`;
    let bump = 1;
    while (existingIds.has(candidateId)) {
      candidateId = `clip_paste_${idSeed}_${index + 1}_${bump}`;
      bump += 1;
    }
    existingIds.add(candidateId);

    const offset = source.startTime - minStart;
    const cloned = cloneClipDeep(source);
    delete cloned.slotId;
    delete cloned.slotLabelId;
    delete cloned.slotLabelEn;

    const pasted: Clip = {
      ...cloned,
      id: candidateId,
      trackId: targetTrack.id,
      startTime: Math.max(0, roundPrecision(anchorTime + offset, 3)),
    };
    pastedClips.push(pasted);
    pastedIds.push(candidateId);
  });

  if (pastedClips.length === 0) {
    return { clips: existingClips, pastedIds: [] };
  }

  return {
    clips: [...existingClips, ...pastedClips],
    pastedIds,
  };
}

/**
 * Move multiple selected clips in lockstep by `deltaTime` seconds.
 * Automatically clamps the delta so no movable clip goes below t = 0 while preserving exact relative spacing,
 * and skips clips on locked tracks.
 */
export function moveClipsByDelta(
  clips: Clip[],
  clipIds: string[],
  deltaTime: number,
  lockedTrackIds: ReadonlySet<string> = new Set()
): Clip[] {
  if (clipIds.length === 0 || Math.abs(deltaTime) < 0.0001) return clips;
  const idSet = new Set(clipIds);

  let minMovableStart = Infinity;
  for (const clip of clips) {
    if (idSet.has(clip.id) && !lockedTrackIds.has(clip.trackId)) {
      minMovableStart = Math.min(minMovableStart, clip.startTime);
    }
  }

  if (!Number.isFinite(minMovableStart)) return clips;

  const effectiveDelta = Math.max(deltaTime, -minMovableStart);
  if (Math.abs(effectiveDelta) < 0.0001) return clips;

  return clips.map((clip) => {
    if (!idSet.has(clip.id) || lockedTrackIds.has(clip.trackId)) return clip;
    return {
      ...clip,
      startTime: Math.max(0, roundPrecision(clip.startTime + effectiveDelta, 3)),
    };
  });
}

/**
 * Add a new numbered track (`V3`, `T3`, `A3`, `C2`) in standard NLE vertical stack order:
 * Text (top-down: T3, T2, T1) -> Color (C2, C1) -> Video (V3, V2, V1) -> Audio (A1, A2, A3).
 */
export function addDynamicTrack(
  tracks: Track[],
  type: TrackType
): { tracks: Track[]; newTrack: Track } {
  const prefixMap: Record<TrackType, { codePrefix: string; idPrefix: string; nameId: string; nameEn: string }> = {
    video: { codePrefix: 'V', idPrefix: 'v', nameId: 'Video', nameEn: 'Video' },
    text: { codePrefix: 'T', idPrefix: 't', nameId: 'Teks', nameEn: 'Text' },
    audio: { codePrefix: 'A', idPrefix: 'a', nameId: 'Audio', nameEn: 'Audio' },
    color: { codePrefix: 'C', idPrefix: 'c', nameId: 'Warna', nameEn: 'Color' },
  };
  const meta = prefixMap[type];

  let maxNum = 0;
  for (const t of tracks) {
    if (t.type !== type) continue;
    const match = t.code.match(/(\d+)$/);
    if (match) {
      maxNum = Math.max(maxNum, Number(match[1]));
    } else {
      maxNum = Math.max(maxNum, 1);
    }
  }
  const nextNum = maxNum + 1;

  const existingIds = new Set(tracks.map((t) => t.id));
  let id = `${meta.idPrefix}${nextNum}`;
  let suffix = 1;
  while (existingIds.has(id)) {
    id = `${meta.idPrefix}${nextNum}_${suffix}`;
    suffix += 1;
  }

  const newTrack: Track = {
    id,
    code: `${meta.codePrefix}${nextNum}`,
    nameId: `${meta.nameId} ${nextNum}`,
    nameEn: `${meta.nameEn} ${nextNum}`,
    type,
    visible: true,
    locked: false,
    ...(type === 'audio' ? { muted: false, solo: false, gain: 1 } : {}),
  };

  const nextTracks = [...tracks];
  if (type === 'text') {
    const firstTextIdx = nextTracks.findIndex((t) => t.type === 'text');
    nextTracks.splice(firstTextIdx === -1 ? 0 : firstTextIdx, 0, newTrack);
  } else if (type === 'color') {
    const firstColorIdx = nextTracks.findIndex((t) => t.type === 'color');
    if (firstColorIdx !== -1) {
      nextTracks.splice(firstColorIdx, 0, newTrack);
    } else {
      const firstVideoIdx = nextTracks.findIndex((t) => t.type === 'video');
      nextTracks.splice(firstVideoIdx === -1 ? nextTracks.length : firstVideoIdx, 0, newTrack);
    }
  } else if (type === 'video') {
    const firstVideoIdx = nextTracks.findIndex((t) => t.type === 'video');
    if (firstVideoIdx !== -1) {
      nextTracks.splice(firstVideoIdx, 0, newTrack);
    } else {
      const firstAudioIdx = nextTracks.findIndex((t) => t.type === 'audio');
      nextTracks.splice(firstAudioIdx === -1 ? nextTracks.length : firstAudioIdx, 0, newTrack);
    }
  } else {
    // audio appends at bottom of audio stack (A1, A2, A3...)
    nextTracks.push(newTrack);
  }

  return { tracks: nextTracks, newTrack };
}

/** Ensures at least one video track always remains in the timeline */
export function canRemoveTrack(tracks: Track[], trackId: string): boolean {
  const target = tracks.find((t) => t.id === trackId);
  if (!target) return false;
  if (target.type === 'video') {
    const videoCount = tracks.filter((t) => t.type === 'video').length;
    return videoCount > 1;
  }
  return true;
}

export function removeDynamicTrack(
  tracks: Track[],
  clips: Clip[],
  trackId: string
): { tracks: Track[]; clips: Clip[]; removed: boolean } {
  if (!canRemoveTrack(tracks, trackId)) {
    return { tracks, clips, removed: false };
  }
  return {
    tracks: tracks.filter((t) => t.id !== trackId),
    clips: clips.filter((c) => c.trackId !== trackId),
    removed: true,
  };
}

export function addOrUpdateMarker(
  markers: TimelineMarker[],
  time: number,
  label?: string,
  color: MarkerColor = 'amber',
  semanticTag?: TimelineMarker['semanticTag']
): TimelineMarker[] {
  const cleanTime = Math.max(0, roundPrecision(time, 3));
  const existingIdx = markers.findIndex((m) => Math.abs(m.time - cleanTime) <= 0.05);
  if (existingIdx !== -1) {
    return markers.map((m, idx) =>
      idx === existingIdx
        ? {
            ...m,
            label: label ?? m.label,
            color,
            ...(semanticTag !== undefined ? { semanticTag } : {}),
          }
        : m
    );
  }

  const nextNum = markers.length + 1;
  const newMarker: TimelineMarker = {
    id: `mk_${Math.round(cleanTime * 1000)}_${nextNum}`,
    time: cleanTime,
    label: label ?? `M${nextNum}`,
    color,
    ...(semanticTag ? { semanticTag } : {}),
  };
  return [...markers, newMarker].sort((a, b) => a.time - b.time);
}

export function removeMarker(markers: TimelineMarker[], markerId: string): TimelineMarker[] {
  return markers.filter((m) => m.id !== markerId);
}

export function findAdjacentMarkerTime(
  markers: TimelineMarker[],
  currentTime: number,
  direction: 'prev' | 'next'
): number | null {
  if (markers.length === 0) return null;
  const sorted = [...markers].sort((a, b) => a.time - b.time);
  if (direction === 'next') {
    const found = sorted.find((m) => m.time > currentTime + 0.02);
    return found ? found.time : null;
  }
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].time < currentTime - 0.02) {
      return sorted[i].time;
    }
  }
  return null;
}

export function setInOutPoint(
  range: InOutRange,
  kind: 'in' | 'out' | 'clear',
  time = 0
): InOutRange {
  if (kind === 'clear') {
    return { inTime: null, outTime: null };
  }
  const cleanTime = Math.max(0, roundPrecision(time, 3));
  if (kind === 'in') {
    return {
      inTime: cleanTime,
      outTime: range.outTime !== null && range.outTime <= cleanTime ? null : range.outTime,
    };
  }
  return {
    inTime: range.inTime !== null && range.inTime >= cleanTime ? null : range.inTime,
    outTime: cleanTime,
  };
}

