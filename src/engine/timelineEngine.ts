import type {
  Clip,
  RcPlugin,
  MediaAsset,
  ProjectDocument,
  TemplateDocument,
  TemplateSlotDefinition,
  Track,
} from '../types/editor';
import { applyEasing, clamp, roundPrecision } from './timecode';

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

  const firstHalf: Clip = {
    ...target,
    duration: firstDuration,
    transitionOut: 'none',
    transitionOutDuration: 0,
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
        ...clip,
        slotId,
        slotLabelId: labelId,
        slotLabelEn: labelEn,
        mediaId: undefined,
      };
    }
    return { ...clip };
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
  };
}

export function instantiateTemplateToProject(
  template: TemplateDocument,
  availableMedia: MediaAsset[],
  projectName?: string
): ProjectDocument {
  const fallbackMedia = availableMedia[0]?.id;

  const hydratedClips: Clip[] = template.clips.map((clip, idx) => {
    if (clip.type === 'video') {
      const matchingSlot = template.slots.find((s) => s.clipId === clip.id);
      const resolvedMediaId =
        clip.mediaId ??
        matchingSlot?.defaultMediaId ??
        availableMedia[idx % Math.max(1, availableMedia.length)]?.id ??
        fallbackMedia;
      return {
        ...clip,
        mediaId: resolvedMediaId,
      };
    }
    return { ...clip };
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
