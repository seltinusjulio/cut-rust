import type {
  AgentCommand,
  Clip,
  ClipSemanticRole,
  ProjectAuditIssue,
  ProjectAuditReport,
  ProjectAuditSeverity,
  ProjectDocument,
  Track,
} from '../types/editor';
import { getProjectContentDuration, wouldCreateProjectCycle } from './nestedProjectEngine';
import { roundPrecision } from './timecode';

/**
 * Deterministically infer a ClipSemanticRole from clip type, track code, text category,
 * linked-project metadata, and clip naming conventions.
 */
export function inferClipSemanticRole(clip: Clip, track?: Track): ClipSemanticRole {
  if (clip.linkedProjectId) return 'nested-master';
  if (clip.type === 'color') return 'color-grade';

  if (clip.type === 'text') {
    const cat = clip.text?.category;
    if (cat === 'lower-third') return 'lower-third';
    if (cat === 'subtitle') return 'subtitle';
    return 'title';
  }

  const lowerName = clip.name.toLowerCase();
  const trackCode = (track?.code ?? '').toUpperCase();

  if (clip.type === 'audio') {
    if (
      trackCode === 'A2' ||
      /music|musik|bgm|piano|ambient|pad|drone|score|theme|backsound/.test(lowerName)
    ) {
      return 'music';
    }
    if (/sfx|whoosh|chime|hit|riser|sting|efek|sound\s*effect/.test(lowerName)) {
      return 'sfx';
    }
    return 'voice';
  }

  // Video track heuristics
  if (/bumper\s*(out|penutup|akhir)|outro|closing|end\s*card/.test(lowerName)) {
    return 'bumper-out';
  }
  if (/bumper\s*(in|pembuka|awal)|bumper|\bintro\b|\bopening\b/.test(lowerName)) {
    return 'bumper-in';
  }
  if (
    trackCode === 'V2' ||
    trackCode === 'V3' ||
    /b-?roll|ilustrasi|cutaway|overlay|insert/.test(lowerName)
  ) {
    return 'b-roll';
  }
  if (/a-?roll/.test(lowerName)) {
    return 'a-roll';
  }
  if (/penutup/.test(lowerName)) {
    return 'bumper-out';
  }
  if (/pembuka/.test(lowerName)) {
    return 'bumper-in';
  }

  return 'a-roll';
}

/**
 * Formal JSON Schema (Draft 2020-12) describing RustCut `.rcproj` project files (v1.0.0),
 * including semantic agent metadata, nested live-link projects, keyframes, and audio ducking.
 */
export function getProjectJsonSchema(): Record<string, unknown> {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://rustcut.app/schemas/rustcut-project.schema.json',
    title: 'RustCut Project Document (.rcproj)',
    description:
      'Formal JSON Schema for RustCut non-linear video editor projects, supporting lossless multi-stage Live Link nested timelines and agent-native semantic metadata.',
    type: 'object',
    required: [
      'fileType',
      'schemaVersion',
      'id',
      'name',
      'updatedAt',
      'settings',
      'tracks',
      'clips',
      'media',
    ],
    additionalProperties: false,
    properties: {
      fileType: { const: 'rustcut-project' },
      schemaVersion: { const: '1.0.0' },
      id: { type: 'string', minLength: 1 },
      name: { type: 'string', minLength: 1 },
      templateOriginId: { type: 'string' },
      updatedAt: { type: 'string', format: 'date-time' },
      settings: { $ref: '#/$defs/ProjectSettings' },
      tracks: { type: 'array', items: { $ref: '#/$defs/Track' } },
      clips: { type: 'array', items: { $ref: '#/$defs/Clip' } },
      media: { type: 'array', items: { $ref: '#/$defs/MediaAsset' } },
      markers: { type: 'array', items: { $ref: '#/$defs/TimelineMarker' } },
      inOutRange: { $ref: '#/$defs/InOutRange' },
    },
    $defs: {
      ProjectSettings: {
        type: 'object',
        required: ['resolutionId', 'fps', 'previewQuality', 'showSafeGuides', 'snapEnabled'],
        properties: {
          resolutionId: {
            type: 'string',
            enum: ['4k-uhd', '4k-dci', '8k-uhd', '1080p-fhd', '4k-vertical', '2k-square'],
          },
          fps: { type: 'number', enum: [24, 30, 60] },
          previewQuality: { type: 'string', enum: ['quarter', 'half', 'full'] },
          showSafeGuides: { type: 'boolean' },
          snapEnabled: { type: 'boolean' },
        },
      },
      Track: {
        type: 'object',
        required: ['id', 'code', 'nameId', 'nameEn', 'type', 'visible', 'locked'],
        properties: {
          id: { type: 'string', minLength: 1 },
          code: { type: 'string', minLength: 1 },
          nameId: { type: 'string' },
          nameEn: { type: 'string' },
          type: { type: 'string', enum: ['video', 'color', 'text', 'audio'] },
          visible: { type: 'boolean' },
          locked: { type: 'boolean' },
          muted: { type: 'boolean' },
          solo: { type: 'boolean' },
          gain: { type: 'number', minimum: 0, maximum: 2 },
        },
      },
      TransformConfig: {
        type: 'object',
        required: ['x', 'y', 'scale', 'rotation', 'opacity', 'flipH', 'flipV'],
        properties: {
          x: { type: 'number' },
          y: { type: 'number' },
          scale: { type: 'number', minimum: 1, maximum: 800 },
          rotation: { type: 'number', minimum: -360, maximum: 360 },
          opacity: { type: 'number', minimum: 0, maximum: 100 },
          flipH: { type: 'boolean' },
          flipV: { type: 'boolean' },
        },
      },
      CropConfig: {
        type: 'object',
        properties: {
          top: { type: 'number', minimum: 0, maximum: 45 },
          right: { type: 'number', minimum: 0, maximum: 45 },
          bottom: { type: 'number', minimum: 0, maximum: 45 },
          left: { type: 'number', minimum: 0, maximum: 45 },
        },
      },
      TransformKeyframe: {
        type: 'object',
        required: ['id', 'time', 'x', 'y', 'scale', 'rotation', 'opacity', 'easing'],
        properties: {
          id: { type: 'string' },
          time: { type: 'number', minimum: 0 },
          x: { type: 'number' },
          y: { type: 'number' },
          scale: { type: 'number', minimum: 1, maximum: 800 },
          rotation: { type: 'number' },
          opacity: { type: 'number', minimum: 0, maximum: 100 },
          easing: { type: 'string', enum: ['linear', 'ease-in-out', 'expo-out', 'cubic-out'] },
        },
      },
      AudioClipConfig: {
        type: 'object',
        required: ['volume', 'muted', 'pan', 'fadeIn', 'fadeOut'],
        properties: {
          volume: { type: 'number', minimum: 0, maximum: 200 },
          muted: { type: 'boolean' },
          pan: { type: 'number', minimum: -100, maximum: 100 },
          fadeIn: { type: 'number', minimum: 0 },
          fadeOut: { type: 'number', minimum: 0 },
          ducking: { type: 'number', minimum: 0, maximum: 100 },
        },
      },
      Clip: {
        type: 'object',
        required: [
          'id',
          'trackId',
          'type',
          'name',
          'startTime',
          'duration',
          'trimIn',
          'speed',
          'transform',
          'transitionIn',
          'transitionInDuration',
          'transitionOut',
          'transitionOutDuration',
          'transitionEasing',
          'activePluginIds',
        ],
        properties: {
          id: { type: 'string', minLength: 1 },
          trackId: { type: 'string', minLength: 1 },
          type: { type: 'string', enum: ['video', 'color', 'text', 'audio'] },
          name: { type: 'string', minLength: 1 },
          slotId: { type: 'string' },
          slotLabelId: { type: 'string' },
          slotLabelEn: { type: 'string' },
          mediaId: { type: 'string' },
          startTime: { type: 'number', minimum: 0 },
          duration: { type: 'number', minimum: 0.2 },
          trimIn: { type: 'number', minimum: 0 },
          speed: { type: 'number', minimum: 0.25, maximum: 4 },
          transform: { $ref: '#/$defs/TransformConfig' },
          crop: { $ref: '#/$defs/CropConfig' },
          blendMode: {
            type: 'string',
            enum: [
              'normal',
              'multiply',
              'screen',
              'overlay',
              'darken',
              'lighten',
              'soft-light',
              'difference',
            ],
          },
          keyframes: { type: 'array', items: { $ref: '#/$defs/TransformKeyframe' } },
          transitionIn: { type: 'string' },
          transitionInDuration: { type: 'number', minimum: 0, maximum: 3 },
          transitionOut: { type: 'string' },
          transitionOutDuration: { type: 'number', minimum: 0, maximum: 3 },
          transitionEasing: {
            type: 'string',
            enum: ['linear', 'ease-in-out', 'expo-out', 'cubic-out'],
          },
          audio: { $ref: '#/$defs/AudioClipConfig' },
          activePluginIds: { type: 'array', items: { type: 'string' } },
          linkedProjectId: {
            type: 'string',
            description: 'ID of a Stage 1 project linked losslessly into this timeline.',
          },
          linkedProjectName: { type: 'string' },
          linkedSourceDuration: { type: 'number', minimum: 0.2 },
          linkedAudioGain: { type: 'number', minimum: 0, maximum: 200 },
          linkedAudioMuted: { type: 'boolean' },
          semanticRole: {
            type: 'string',
            enum: [
              'a-roll',
              'b-roll',
              'bumper-in',
              'bumper-out',
              'lower-third',
              'subtitle',
              'title',
              'color-grade',
              'voice',
              'music',
              'sfx',
              'nested-master',
            ],
          },
          agentNotes: {
            type: 'string',
            description: 'Editorial instructions or context notes shared between humans and AI agents.',
          },
        },
      },
      MediaAsset: {
        type: 'object',
        required: ['id', 'name', 'kind', 'url', 'width', 'height', 'duration', 'fps', 'codec'],
        properties: {
          id: { type: 'string', minLength: 1 },
          name: { type: 'string', minLength: 1 },
          kind: { type: 'string', enum: ['image', 'video', 'audio'] },
          url: { type: 'string' },
          width: { type: 'number', minimum: 0 },
          height: { type: 'number', minimum: 0 },
          duration: { type: 'number', minimum: 0 },
          fps: { type: 'number', minimum: 0 },
          codec: { type: 'string' },
          isUserUploaded: { type: 'boolean' },
          audioSynthPreset: {
            type: 'string',
            enum: ['piano-reflection', 'ambient-pad', 'narration-warm', 'cinematic-drone'],
          },
        },
      },
      TimelineMarker: {
        type: 'object',
        required: ['id', 'time', 'label', 'color'],
        properties: {
          id: { type: 'string', minLength: 1 },
          time: { type: 'number', minimum: 0 },
          label: { type: 'string', minLength: 1 },
          color: { type: 'string', enum: ['amber', 'teal', 'rose', 'sky'] },
          semanticTag: {
            type: 'string',
            enum: ['cut', 'b-roll-cue', 'chapter', 'lower-third-cue', 'review', 'note'],
          },
        },
      },
      InOutRange: {
        type: 'object',
        required: ['inTime', 'outTime'],
        properties: {
          inTime: { type: ['number', 'null'], minimum: 0 },
          outTime: { type: ['number', 'null'], minimum: 0 },
        },
      },
    },
  };
}

const SEVERITY_ORDER: Record<ProjectAuditSeverity, number> = {
  error: 0,
  warning: 1,
  info: 2,
};

/**
 * Strict structural, editorial, and semantic project validator & health linter.
 * Produces deterministic, machine-actionable issues with attached `fixCommand` recipes where safe.
 */
export function validateProjectDocument(
  project: ProjectDocument,
  linkedProjectsMap?: ReadonlyMap<string, ProjectDocument>
): ProjectAuditReport {
  const issues: ProjectAuditIssue[] = [];
  const trackMap = new Map<string, Track>(project.tracks.map((t) => [t.id, t]));
  const mediaIds = new Set<string>(project.media.map((m) => m.id));
  const fullMap = new Map<string, ProjectDocument>(linkedProjectsMap ?? []);
  fullMap.set(project.id, project);

  const contentDuration = getProjectContentDuration(project.clips);

  // 1. Per-clip structural, sync, audio, and semantic checks
  for (const clip of project.clips) {
    const track = trackMap.get(clip.trackId);

    if (!track) {
      issues.push({
        id: `orphan_track_${clip.id}`,
        severity: 'error',
        code: 'ORPHAN_TRACK_REF',
        targetType: 'clip',
        targetId: clip.id,
        field: 'trackId',
        messageId: `Klip "${clip.name}" merujuk ke track "${clip.trackId}" yang tidak ada.`,
        messageEn: `Clip "${clip.name}" references missing track "${clip.trackId}".`,
      });
    }

    if (
      !Number.isFinite(clip.startTime) ||
      clip.startTime < 0 ||
      !Number.isFinite(clip.duration) ||
      clip.duration < 0.2 ||
      !Number.isFinite(clip.speed) ||
      clip.speed <= 0
    ) {
      issues.push({
        id: `invalid_timing_${clip.id}`,
        severity: 'error',
        code: 'INVALID_TIMING',
        targetType: 'clip',
        targetId: clip.id,
        field: 'startTime',
        messageId: `Timing klip "${clip.name}" tidak valid (start=${clip.startTime}s, dur=${clip.duration}s, speed=${clip.speed}x).`,
        messageEn: `Clip "${clip.name}" has invalid timing (start=${clip.startTime}s, dur=${clip.duration}s, speed=${clip.speed}x).`,
      });
    }

    // Media reference check for standard video/audio clips
    if (
      (clip.type === 'video' || clip.type === 'audio') &&
      !clip.linkedProjectId &&
      clip.mediaId &&
      !mediaIds.has(clip.mediaId)
    ) {
      issues.push({
        id: `missing_media_${clip.id}`,
        severity: 'error',
        code: 'MISSING_MEDIA_REF',
        targetType: 'clip',
        targetId: clip.id,
        field: 'mediaId',
        messageId: `Aset media "${clip.mediaId}" untuk klip "${clip.name}" tidak ditemukan di pustaka media.`,
        messageEn: `Media asset "${clip.mediaId}" for clip "${clip.name}" is missing from project media library.`,
      });
    }

    // Linked project checks
    if (clip.linkedProjectId) {
      const liveSub = linkedProjectsMap?.get(clip.linkedProjectId);
      const resolvedSub = liveSub ?? clip.linkedProjectSnapshot;
      if (!resolvedSub) {
        issues.push({
          id: `missing_linked_${clip.id}`,
          severity: 'error',
          code: 'MISSING_LINKED_PROJECT',
          targetType: 'clip',
          targetId: clip.id,
          field: 'linkedProjectId',
          messageId: `Proyek tertaut "${clip.linkedProjectId}" untuk klip "${clip.name}" tidak tersedia.`,
          messageEn: `Linked project "${clip.linkedProjectId}" for clip "${clip.name}" cannot be resolved.`,
        });
      } else {
        if (wouldCreateProjectCycle(project.id, clip.linkedProjectId, fullMap)) {
          issues.push({
            id: `cycle_link_${clip.id}`,
            severity: 'error',
            code: 'CIRCULAR_PROJECT_LINK',
            targetType: 'clip',
            targetId: clip.id,
            field: 'linkedProjectId',
            messageId: `Tautan sirkular terdeteksi pada klip "${clip.name}" (${clip.linkedProjectId}).`,
            messageEn: `Circular project link detected on clip "${clip.name}" (${clip.linkedProjectId}).`,
          });
        }

        if (liveSub) {
          const liveDur = getProjectContentDuration(liveSub.clips);
          const recordedDur = clip.linkedSourceDuration ?? clip.duration;
          const isStaleDuration = Math.abs(liveDur - recordedDur) > 0.08;
          const isStaleName = liveSub.name !== clip.linkedProjectName;
          if (isStaleDuration || isStaleName) {
            issues.push({
              id: `stale_link_${clip.id}`,
              severity: 'warning',
              code: 'STALE_LINKED_DURATION',
              targetType: 'clip',
              targetId: clip.id,
              field: 'linkedSourceDuration',
              messageId: `Klip tertaut "${clip.name}" belum sinkron dengan sumber Tahap 1 (${recordedDur.toFixed(1)}s → ${liveDur.toFixed(1)}s).`,
              messageEn: `Linked clip "${clip.name}" is out of sync with Stage 1 source (${recordedDur.toFixed(1)}s → ${liveDur.toFixed(1)}s).`,
              fixCommand: {
                type: 'sync_linked_projects',
                forceMatchDurationClipId: clip.id,
              },
            });
          }
        }
      }
    }

    // Audio clipping risk check
    if (clip.type === 'audio' && clip.audio && !clip.audio.muted && clip.audio.volume > 150) {
      issues.push({
        id: `audio_clip_${clip.id}`,
        severity: 'warning',
        code: 'AUDIO_CLIPPING_RISK',
        targetType: 'clip',
        targetId: clip.id,
        field: 'audio.volume',
        messageId: `Volume audio "${clip.name}" terlalu tinggi (${clip.audio.volume}%) dan berisiko clipping.`,
        messageEn: `Audio clip "${clip.name}" volume is ${clip.audio.volume}% and risks digital clipping.`,
        ...(track && !track.locked
          ? {
              fixCommand: {
                type: 'update_clip',
                clipId: clip.id,
                patch: { audio: { volume: 120 } },
              },
            }
          : {}),
      });
    }

    // Missing semantic role info check
    if (!clip.semanticRole) {
      const inferred = inferClipSemanticRole(clip, track);
      issues.push({
        id: `missing_role_${clip.id}`,
        severity: 'info',
        code: 'MISSING_SEMANTIC_ROLE',
        targetType: 'clip',
        targetId: clip.id,
        field: 'semanticRole',
        messageId: `Klip "${clip.name}" belum memiliki peran semantik (disarankan: ${inferred}).`,
        messageEn: `Clip "${clip.name}" has no semantic role tag (suggested: ${inferred}).`,
        ...(track && !track.locked
          ? {
              fixCommand: {
                type: 'update_clip',
                clipId: clip.id,
                patch: { semanticRole: inferred },
              },
            }
          : {}),
      });
    }
  }

  // 2. Voice vs Music Auto-Ducking check
  const activeVoiceClips = project.clips.filter((c) => {
    if (c.type !== 'audio' || c.audio?.muted) return false;
    const track = trackMap.get(c.trackId);
    const role = c.semanticRole ?? inferClipSemanticRole(c, track);
    return role === 'voice';
  });

  if (activeVoiceClips.length > 0) {
    for (const clip of project.clips) {
      if (clip.type !== 'audio' || clip.audio?.muted) continue;
      const track = trackMap.get(clip.trackId);
      const role = clip.semanticRole ?? inferClipSemanticRole(clip, track);
      if (role !== 'music') continue;
      if ((clip.audio?.ducking ?? 0) > 0) continue;

      const overlapsVoice = activeVoiceClips.some(
        (v) =>
          v.startTime < clip.startTime + clip.duration - 0.05 &&
          v.startTime + v.duration > clip.startTime + 0.05
      );
      if (overlapsVoice) {
        issues.push({
          id: `music_duck_${clip.id}`,
          severity: 'warning',
          code: 'MUSIC_DUCKING_MISSING',
          targetType: 'clip',
          targetId: clip.id,
          field: 'audio.ducking',
          messageId: `Musik latar "${clip.name}" bertumpang-tindih dengan narasi tanpa auto-ducking.`,
          messageEn: `Background music "${clip.name}" overlaps voice narration without auto-ducking enabled.`,
          ...(track && !track.locked
            ? {
                fixCommand: {
                  type: 'update_clip',
                  clipId: clip.id,
                  patch: { audio: { ducking: 60 } },
                },
              }
            : {}),
        });
      }
    }
  }

  // 3. Primary video track gaps (V1)
  const sortedClips = [...project.clips].sort(
    (a, b) => a.startTime - b.startTime || a.id.localeCompare(b.id)
  );
  const primaryVideoTrack =
    project.tracks.find((t) => t.type === 'video' && t.code === 'V1') ??
    project.tracks.find((t) => t.type === 'video');

  if (primaryVideoTrack) {
    const vClips = sortedClips.filter((c) => c.trackId === primaryVideoTrack.id);
    let cursor = 0;
    let gapIndex = 0;
    for (const c of vClips) {
      if (c.startTime - cursor > 0.05) {
        const gapStart = roundPrecision(cursor, 2);
        const gapEnd = roundPrecision(c.startTime, 2);
        const gapDur = roundPrecision(c.startTime - cursor, 2);
        issues.push({
          id: `v1_gap_${primaryVideoTrack.code}_${gapIndex}`,
          severity: 'warning',
          code: 'V1_TIMELINE_GAP',
          targetType: 'track',
          targetId: primaryVideoTrack.id,
          messageId: `Terdapat celah kosong ${gapDur}s pada track ${primaryVideoTrack.code} (${gapStart}s – ${gapEnd}s).`,
          messageEn: `Empty ${gapDur}s gap detected on ${primaryVideoTrack.code} (${gapStart}s – ${gapEnd}s).`,
          ...(!primaryVideoTrack.locked
            ? {
                fixCommand: {
                  type: 'close_video_gaps',
                  trackId: primaryVideoTrack.id,
                  trackCode: primaryVideoTrack.code,
                },
              }
            : {}),
        });
        gapIndex++;
      }
      cursor = Math.max(cursor, c.startTime + c.duration);
    }
  }

  // 4. Same-track clip overlaps
  for (const track of project.tracks) {
    const trackClips = sortedClips.filter((c) => c.trackId === track.id);
    for (let i = 0; i < trackClips.length - 1; i++) {
      const curr = trackClips[i];
      const next = trackClips[i + 1];
      const currEnd = curr.startTime + curr.duration;
      if (currEnd - next.startTime > 0.05) {
        const overlapDur = roundPrecision(
          Math.min(currEnd, next.startTime + next.duration) - next.startTime,
          2
        );
        issues.push({
          id: `overlap_${track.code}_${curr.id}_${next.id}`,
          severity: 'warning',
          code: 'SAME_TRACK_OVERLAP',
          targetType: 'clip',
          targetId: next.id,
          messageId: `Klip "${curr.name}" dan "${next.name}" tumpang-tindih ${overlapDur}s di track ${track.code}.`,
          messageEn: `Clips "${curr.name}" and "${next.name}" overlap by ${overlapDur}s on track ${track.code}.`,
        });
      }
    }
  }

  // 5. Out-of-range markers
  for (const marker of project.markers ?? []) {
    if (!Number.isFinite(marker.time) || marker.time < 0 || marker.time > contentDuration + 0.5) {
      issues.push({
        id: `marker_oob_${marker.id}`,
        severity: 'warning',
        code: 'OUT_OF_RANGE_MARKER',
        targetType: 'marker',
        targetId: marker.id,
        field: 'time',
        messageId: `Marker "${marker.label}" (${roundPrecision(marker.time, 2)}s) berada di luar durasi konten (${contentDuration}s).`,
        messageEn: `Marker "${marker.label}" (${roundPrecision(marker.time, 2)}s) lies outside project content duration (${contentDuration}s).`,
      });
    }
  }

  issues.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;
  const fixableCount = issues.filter((i) => Boolean(i.fixCommand)).length;

  return {
    schemaVersion: '1.0.0',
    valid: errorCount === 0,
    errorCount,
    warningCount,
    infoCount,
    fixableCount,
    issues,
  };
}

/**
 * Compile all safe auto-fix commands from a `ProjectAuditReport` into a single,
 * deduplicated atomic `AgentCommand[]` batch (executable in 1× Undo).
 */
export function buildAutoFixBatch(report: ProjectAuditReport): AgentCommand[] {
  const commands: AgentCommand[] = [];
  const closedGapTracks = new Set<string>();
  const syncedClipIds = new Set<string>();
  let needsAutoTagRoles = false;

  // Merge multiple update_clip patches targeting the same clip (e.g. volume + ducking)
  const mergedUpdates = new Map<
    string,
    Extract<AgentCommand, { type: 'update_clip' }>['patch']
  >();

  for (const issue of report.issues) {
    if (!issue.fixCommand) continue;
    const fix = issue.fixCommand;

    if (issue.code === 'MISSING_SEMANTIC_ROLE') {
      needsAutoTagRoles = true;
      continue;
    }

    if (fix.type === 'close_video_gaps') {
      const key = fix.trackId ?? fix.trackCode ?? 'V1';
      if (!closedGapTracks.has(key)) {
        closedGapTracks.add(key);
        commands.push(fix);
      }
      continue;
    }

    if (fix.type === 'sync_linked_projects') {
      const key = fix.forceMatchDurationClipId ?? '*';
      if (!syncedClipIds.has(key)) {
        syncedClipIds.add(key);
        commands.push(fix);
      }
      continue;
    }

    if (fix.type === 'update_clip') {
      const existing = mergedUpdates.get(fix.clipId) ?? {};
      mergedUpdates.set(fix.clipId, {
        ...existing,
        ...fix.patch,
        ...(existing.audio || fix.patch.audio
          ? { audio: { ...existing.audio, ...fix.patch.audio } }
          : {}),
      });
      continue;
    }

    commands.push(fix);
  }

  for (const [clipId, patch] of mergedUpdates.entries()) {
    commands.push({ type: 'update_clip', clipId, patch });
  }

  if (needsAutoTagRoles) {
    commands.push({ type: 'auto_tag_semantic_roles', overwriteExisting: false });
  }

  return commands;
}
