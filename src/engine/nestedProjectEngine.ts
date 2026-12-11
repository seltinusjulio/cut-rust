import type { Clip, MediaAsset, ProjectDocument } from '../types/editor';
import { DEFAULT_TRANSFORM } from '../data/presets';
import { evaluateActiveAudioClipsAtTime, type EvaluatedAudioClip } from './audioEngine';
import { evaluateActiveClipsAtTime } from './timelineEngine';
import { clamp, roundPrecision } from './timecode';

export const MAX_NEST_DEPTH = 4;

/**
 * Strip nested `linkedProjectSnapshot` payloads when embedding a portable fallback
 * inside a parent clip, preventing exponential JSON growth across multi-level nesting.
 */
export function stripNestedSnapshots(project: ProjectDocument): ProjectDocument {
  return {
    ...project,
    settings: { ...project.settings },
    tracks: project.tracks.map((t) => ({ ...t })),
    media: project.media.map((m) => ({ ...m })),
    clips: project.clips.map((clip) => {
      if (!clip.linkedProjectSnapshot) return { ...clip };
      const { linkedProjectSnapshot: _omit, ...rest } = clip;
      return { ...rest };
    }),
  };
}

/**
 * Resolve a Nested Project Clip's backing `ProjectDocument`.
 * Live Project Library entries always take precedence over the portable snapshot fallback,
 * ensuring edits in Stage 1 automatically reflect in Stage 2!
 */
export function resolveLinkedProject(
  clip: Clip,
  linkedProjectsMap?: ReadonlyMap<string, ProjectDocument>
): ProjectDocument | null {
  if (!clip.linkedProjectId) return null;
  const live = linkedProjectsMap?.get(clip.linkedProjectId);
  if (live) return live;
  return clip.linkedProjectSnapshot ?? null;
}

/**
 * DFS cycle detector preventing self-nesting (`A -> A`) and indirect dependency loops
 * (`A -> B -> A`, `A -> B -> C -> A`).
 */
export function wouldCreateProjectCycle(
  hostProjectId: string,
  candidateSubProjectId: string,
  projectMap: ReadonlyMap<string, ProjectDocument>
): boolean {
  if (!hostProjectId || !candidateSubProjectId) return false;
  if (hostProjectId === candidateSubProjectId) return true;

  const visited = new Set<string>();
  const stack: string[] = [candidateSubProjectId];

  while (stack.length > 0) {
    const currentId = stack.pop()!;
    if (currentId === hostProjectId) return true;
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    const doc = projectMap.get(currentId);
    if (!doc) continue;

    for (const clip of doc.clips) {
      if (!clip.linkedProjectId) continue;
      if (clip.linkedProjectId === hostProjectId) return true;
      if (!visited.has(clip.linkedProjectId)) {
        stack.push(clip.linkedProjectId);
      }
    }
  }

  return false;
}

export function getProjectContentDuration(clips: Clip[]): number {
  if (clips.length === 0) return 0.5;
  const maxEnd = clips.reduce((acc, clip) => Math.max(acc, clip.startTime + clip.duration), 0);
  return Math.max(0.5, roundPrecision(maxEnd, 2));
}

/**
 * Create a new Nested Project Clip representing `subProject` on `targetTrackId` at `startTime`.
 */
export function createNestedProjectClip(
  subProject: ProjectDocument,
  targetTrackId: string,
  startTime: number,
  idSeed: number = Date.now()
): Clip {
  const sourceDuration = getProjectContentDuration(subProject.clips);
  return {
    id: `clip_nested_${idSeed}`,
    trackId: targetTrackId,
    type: 'video',
    name: subProject.name,
    startTime: Math.max(0, roundPrecision(startTime, 3)),
    duration: sourceDuration,
    trimIn: 0,
    speed: 1,
    transform: { ...DEFAULT_TRANSFORM },
    transitionIn: 'none',
    transitionInDuration: 0,
    transitionOut: 'none',
    transitionOutDuration: 0,
    transitionEasing: 'ease-in-out',
    activePluginIds: [],
    linkedProjectId: subProject.id,
    linkedProjectName: subProject.name,
    linkedSourceDuration: sourceDuration,
    linkedProjectSnapshot: stripNestedSnapshots(subProject),
    linkedAudioGain: 100,
    linkedAudioMuted: false,
  };
}

/**
 * Synchronize all Nested Project Clips inside `hostProject` with their latest live definitions:
 * - Updates `linkedProjectName` & portable `linkedProjectSnapshot`
 * - Updates `linkedSourceDuration`
 * - If the clip was NOT manually trimmed (duration matched previous source duration & trimIn === 0),
 *   automatically grows or shrinks `clip.duration` to match the updated Stage 1 timeline!
 * - If the clip WAS manually trimmed, respects the trim but clamps duration so it never exceeds
 *   remaining source media if Stage 1 got shorter.
 */
export function syncProjectLinkedClips(
  hostProject: ProjectDocument,
  linkedProjectsMap: ReadonlyMap<string, ProjectDocument>,
  forceMatchDurationClipId?: string
): ProjectDocument {
  let changed = false;

  const nextClips = hostProject.clips.map((clip) => {
    if (!clip.linkedProjectId) return clip;
    const live = linkedProjectsMap.get(clip.linkedProjectId);
    if (!live) return clip;

    const newSourceDuration = getProjectContentDuration(live.clips);
    const prevSourceDuration = clip.linkedSourceDuration ?? clip.duration;
    const speed = Math.max(0.25, clip.speed || 1);
    const maxPlayableDuration = Math.max(
      0.2,
      roundPrecision(Math.max(0.2, newSourceDuration - clip.trimIn) / speed, 2)
    );

    const wasUntrimmed =
      clip.trimIn <= 0.01 && Math.abs(clip.duration - prevSourceDuration / speed) <= 0.08;

    let nextDuration = clip.duration;
    if (forceMatchDurationClipId === clip.id || wasUntrimmed) {
      nextDuration = maxPlayableDuration;
    } else if (clip.duration > maxPlayableDuration) {
      nextDuration = maxPlayableDuration;
    }

    const nextName = clip.name === clip.linkedProjectName ? live.name : clip.name;
    const nextSnapshot = stripNestedSnapshots(live);

    changed = true;
    return {
      ...clip,
      name: nextName,
      duration: nextDuration,
      linkedProjectName: live.name,
      linkedSourceDuration: newSourceDuration,
      linkedProjectSnapshot: nextSnapshot,
    };
  });

  if (!changed) return hostProject;
  return {
    ...hostProject,
    updatedAt: new Date().toISOString(),
    clips: nextClips,
  };
}

/**
 * Recursively evaluate direct AND nested audio clips at `time`, returning a flattened list
 * of `EvaluatedAudioClip` items with unique composite clip IDs (`parentId::childId`) plus
 * a combined `mediaMap` covering both host and nested projects.
 */
export function evaluateAudioClipsWithNested(
  project: ProjectDocument,
  time: number,
  linkedProjectsMap?: ReadonlyMap<string, ProjectDocument>,
  visited: ReadonlySet<string> = new Set([project.id]),
  depth = 0
): {
  activeClips: EvaluatedAudioClip[];
  mediaMap: Map<string, MediaAsset>;
} {
  const mediaMap = new Map<string, MediaAsset>(project.media.map((m) => [m.id, m]));
  const activeClips: EvaluatedAudioClip[] = [
    ...evaluateActiveAudioClipsAtTime(project.tracks, project.clips, time),
  ];

  if (depth >= MAX_NEST_DEPTH) {
    return { activeClips, mediaMap };
  }

  const { videoClips } = evaluateActiveClipsAtTime(project.tracks, project.clips, time);
  const trackMap = new Map(project.tracks.map((t) => [t.id, t]));

  for (const clip of videoClips) {
    if (!clip.linkedProjectId) continue;
    if (clip.linkedAudioMuted) continue;

    const parentTrack = trackMap.get(clip.trackId);
    if (!parentTrack || !parentTrack.visible) continue;

    const subProject = resolveLinkedProject(clip, linkedProjectsMap);
    if (!subProject || visited.has(subProject.id)) continue;

    const parentGainLinear = clamp((clip.linkedAudioGain ?? 100) / 100, 0, 2);
    if (parentGainLinear <= 0.0005) continue;

    const localTime = clamp(time - clip.startTime, 0, clip.duration);
    const subDuration = Math.max(0.2, getProjectContentDuration(subProject.clips));
    const subTime = clamp(clip.trimIn + localTime * clip.speed, 0, subDuration);

    const nextVisited = new Set(visited);
    nextVisited.add(subProject.id);

    const nestedResult = evaluateAudioClipsWithNested(
      subProject,
      subTime,
      linkedProjectsMap,
      nextVisited,
      depth + 1
    );

    for (const [id, asset] of nestedResult.mediaMap.entries()) {
      if (!mediaMap.has(id)) {
        mediaMap.set(id, asset);
      }
    }

    for (const childItem of nestedResult.activeClips) {
      const combinedGain = clamp(childItem.effectiveGain * parentGainLinear, 0, 4);
      if (combinedGain <= 0.0005) continue;
      activeClips.push({
        ...childItem,
        clip: {
          ...childItem.clip,
          id: `${clip.id}::${childItem.clip.id}`,
          speed: clamp(childItem.clip.speed * clip.speed, 0.25, 4),
        },
        effectiveGain: combinedGain,
      });
    }
  }

  return { activeClips, mediaMap };
}

/**
 * Recursively gather all unique `MediaAsset` items referenced by `project` and any linked
 * sub-projects (cycle-safe & depth-bounded) for canvas/WebAudio preloading.
 */
export function collectReferencedMediaAssets(
  project: ProjectDocument,
  linkedProjectsMap?: ReadonlyMap<string, ProjectDocument>,
  visited: ReadonlySet<string> = new Set([project.id]),
  depth = 0
): MediaAsset[] {
  const map = new Map<string, MediaAsset>();
  for (const asset of project.media) {
    map.set(asset.id, asset);
  }

  if (depth < MAX_NEST_DEPTH) {
    for (const clip of project.clips) {
      if (!clip.linkedProjectId) continue;
      const subProject = resolveLinkedProject(clip, linkedProjectsMap);
      if (!subProject || visited.has(subProject.id)) continue;

      const nextVisited = new Set(visited);
      nextVisited.add(subProject.id);

      const nestedAssets = collectReferencedMediaAssets(
        subProject,
        linkedProjectsMap,
        nextVisited,
        depth + 1
      );
      for (const asset of nestedAssets) {
        if (!map.has(asset.id)) {
          map.set(asset.id, asset);
        }
      }
    }
  }

  return Array.from(map.values());
}
