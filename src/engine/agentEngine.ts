import type {
  AgentCommand,
  AgentDiffSummary,
  AgentExecutionResult,
  AgentToolSchema,
  AgentValidationIssue,
  Clip,
  ClipSemanticRole,
  ProjectDocument,
  TimelineDigest,
  TimelineDigestGap,
  TimelineDigestOverlap,
  Track,
  TrackType,
} from '../types/editor';
import {
  DEFAULT_COLOR_GRADE,
  DEFAULT_TRANSFORM,
  TEXT_PRESETS,
} from '../data/presets';
import { DEFAULT_AUDIO_CONFIG } from './audioEngine';
import { normalizeCrop } from './keyframeEngine';
import {
  createNestedProjectClip,
  getProjectContentDuration,
  syncProjectLinkedClips,
  wouldCreateProjectCycle,
} from './nestedProjectEngine';
import { clamp, roundPrecision } from './timecode';
import {
  addOrUpdateMarker,
  cloneClipDeep,
  rippleDeleteClips,
  setInOutPoint,
  splitClipAtTime,
} from './timelineEngine';
import { inferClipSemanticRole } from './agentSchemaEngine';

export const CLIP_SEMANTIC_ROLES: Array<{
  value: ClipSemanticRole;
  labelId: string;
  labelEn: string;
}> = [
  { value: 'a-roll', labelId: 'A-Roll (Utama)', labelEn: 'A-Roll (Primary)' },
  { value: 'b-roll', labelId: 'B-Roll (Ilustrasi)', labelEn: 'B-Roll (Cutaway)' },
  { value: 'bumper-in', labelId: 'Bumper Pembuka', labelEn: 'Intro Bumper' },
  { value: 'bumper-out', labelId: 'Bumper Penutup', labelEn: 'Outro Bumper' },
  { value: 'lower-third', labelId: 'Lower Third', labelEn: 'Lower Third' },
  { value: 'title', labelId: 'Judul Utama', labelEn: 'Hero Title' },
  { value: 'subtitle', labelId: 'Subtitle / Teks', labelEn: 'Subtitle / Caption' },
  { value: 'color-grade', labelId: 'Color Grade / LUT', labelEn: 'Color Grade / LUT' },
  { value: 'voice', labelId: 'Audio Narasi / Mic', labelEn: 'Voice / Mic Audio' },
  { value: 'music', labelId: 'Musik Latar', labelEn: 'Background Music' },
  { value: 'sfx', labelId: 'Efek Suara (SFX)', labelEn: 'Sound Effect (SFX)' },
  { value: 'nested-master', labelId: 'Proyek Master Tertaut', labelEn: 'Linked Master Project' },
];

export const SUPPORTED_AGENT_COMMANDS: AgentCommand['type'][] = [
  'add_clip_from_media',
  'add_text_clip',
  'add_linked_project_clip',
  'split_clip',
  'update_clip',
  'delete_clip',
  'set_transition',
  'apply_color_grade',
  'add_marker',
  'set_in_out',
  'sync_linked_projects',
  'rename_project',
  'close_video_gaps',
  'auto_tag_semantic_roles',
  'batch_insert_broll_at_markers',
];

/**
 * MCP-compatible tool manifest allowing external AI agents (CLI, MCP servers, WebMCP, or browser agents)
 * to discover RustCut's exact read, audit, schema, command, visual-capture, and undo capabilities.
 */
export function getAgentToolManifest(): {
  name: string;
  version: string;
  protocol: 'rustcut-agent-v1';
  tools: AgentToolSchema[];
  supportedCommands: string[];
} {
  return {
    name: 'RustCut Video Editor Agent Bridge',
    version: '1.1.0',
    protocol: 'rustcut-agent-v1',
    supportedCommands: [...SUPPORTED_AGENT_COMMANDS],
    tools: [
      {
        name: 'rustcut.getDigest',
        category: 'inspect',
        description:
          'Return a compact, token-efficient JSON digest of the active timeline: tracks, clips with semanticRole/agentNotes, linked projects, markers, available media, and detected video gaps/overlaps.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      },
      {
        name: 'rustcut.auditProject',
        category: 'inspect',
        description:
          'Run structural, editorial, and semantic health validation on the active project (orphan tracks, missing media, circular or stale nested links, V1 gaps, overlaps, audio clipping, missing music ducking, untagged clips) with attached auto-fix commands.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      },
      {
        name: 'rustcut.getProjectSchema',
        category: 'inspect',
        description:
          'Return the formal JSON Schema (Draft 2020-12) for RustCut .rcproj project files.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      },
      {
        name: 'rustcut.dryRun',
        category: 'command',
        description:
          'Validate a batch of typed AgentCommand operations without mutating project state. Returns validation issues and a structured change diff.',
        inputSchema: {
          type: 'object',
          required: ['commands'],
          properties: {
            commands: {
              type: 'array',
              description: 'Ordered array of atomic editing commands.',
              items: {
                type: 'object',
                required: ['type'],
                properties: {
                  type: { type: 'string', enum: SUPPORTED_AGENT_COMMANDS },
                },
              },
            },
          },
        },
      },
      {
        name: 'rustcut.dispatch',
        category: 'command',
        description:
          'Validate and apply a batch of AgentCommand operations atomically inside a single Undo (Ctrl+Z) checkpoint. Aborts cleanly if any command fails validation.',
        inputSchema: {
          type: 'object',
          required: ['commands'],
          properties: {
            commands: {
              type: 'array',
              items: {
                type: 'object',
                required: ['type'],
                properties: {
                  type: { type: 'string', enum: SUPPORTED_AGENT_COMMANDS },
                },
              },
            },
          },
        },
      },
      {
        name: 'rustcut.autoFixAll',
        category: 'command',
        description:
          'Automatically compile and execute all safe audit fixes (close V1 gaps, sync stale Stage 1 linked clips, add music ducking, clamp clipping audio, auto-tag semantic roles) in one atomic Undo step.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      },
      {
        name: 'rustcut.captureFrame',
        category: 'visual',
        description:
          'Deterministically render the composite video frame at a given timestamp (seconds) as a PNG data URL so multimodal agents can visually inspect framing, lower thirds, and color grading.',
        inputSchema: {
          type: 'object',
          required: ['time'],
          properties: {
            time: { type: 'number', minimum: 0, description: 'Timestamp in seconds.' },
            maxWidth: { type: 'number', minimum: 160, maximum: 1920, default: 640 },
          },
        },
      },
      {
        name: 'rustcut.captureContactSheet',
        category: 'visual',
        description:
          'Render multiple frames at specified timestamps in a single call to inspect cuts, bumpers, B-roll overlays, and markers.',
        inputSchema: {
          type: 'object',
          required: ['times'],
          properties: {
            times: { type: 'array', items: { type: 'number', minimum: 0 } },
            maxWidth: { type: 'number', minimum: 160, maximum: 1280, default: 480 },
          },
        },
      },
      {
        name: 'rustcut.undo',
        category: 'history',
        description: 'Revert the last human edit or entire atomic agent command batch in one step.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      },
      {
        name: 'rustcut.redo',
        category: 'history',
        description: 'Re-apply the previously undone edit or agent batch.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      },
    ],
  };
}

/**
 * Compact, token-efficient summary of the active timeline & library designed specifically for AI agents.
 * Strips heavy base64 data URLs, waveform arrays, and nested snapshot blobs.
 */
export function buildTimelineDigest(
  project: ProjectDocument,
  linkedProjectsMap?: ReadonlyMap<string, ProjectDocument>
): TimelineDigest {
  const trackMap = new Map<string, Track>(project.tracks.map((t) => [t.id, t]));
  const clipCountByTrack = new Map<string, number>();
  for (const clip of project.clips) {
    clipCountByTrack.set(clip.trackId, (clipCountByTrack.get(clip.trackId) ?? 0) + 1);
  }

  const sortedClips = [...project.clips].sort(
    (a, b) => a.startTime - b.startTime || a.id.localeCompare(b.id)
  );

  // Detect gaps on primary video track (V1 or first video track) & same-track overlaps across all tracks
  const videoGaps: TimelineDigestGap[] = [];
  const overlaps: TimelineDigestOverlap[] = [];

  const primaryVideoTrack =
    project.tracks.find((t) => t.type === 'video' && t.code === 'V1') ??
    project.tracks.find((t) => t.type === 'video');

  if (primaryVideoTrack) {
    const vClips = sortedClips.filter((c) => c.trackId === primaryVideoTrack.id);
    let cursor = 0;
    for (const c of vClips) {
      if (c.startTime - cursor > 0.05) {
        videoGaps.push({
          trackCode: primaryVideoTrack.code,
          startTime: roundPrecision(cursor, 3),
          endTime: roundPrecision(c.startTime, 3),
          duration: roundPrecision(c.startTime - cursor, 3),
        });
      }
      cursor = Math.max(cursor, c.startTime + c.duration);
    }
  }

  for (const track of project.tracks) {
    const trackClips = sortedClips.filter((c) => c.trackId === track.id);
    for (let i = 0; i < trackClips.length - 1; i++) {
      const curr = trackClips[i];
      const next = trackClips[i + 1];
      const currEnd = curr.startTime + curr.duration;
      if (currEnd - next.startTime > 0.05) {
        overlaps.push({
          trackCode: track.code,
          clipAId: curr.id,
          clipBId: next.id,
          overlapStart: roundPrecision(next.startTime, 3),
          overlapEnd: roundPrecision(Math.min(currEnd, next.startTime + next.duration), 3),
        });
      }
    }
  }

  const fullMap = new Map<string, ProjectDocument>(linkedProjectsMap ?? []);
  fullMap.set(project.id, project);

  const availableLinkedProjects = Array.from(fullMap.values())
    .filter((p) => p.id !== project.id)
    .map((p) => ({
      id: p.id,
      name: p.name,
      clipCount: p.clips.length,
      contentDuration: getProjectContentDuration(p.clips),
      linkable: !wouldCreateProjectCycle(project.id, p.id, fullMap),
    }));

  return {
    schemaVersion: '1.0.0',
    project: {
      id: project.id,
      name: project.name,
      resolutionId: project.settings.resolutionId,
      fps: project.settings.fps,
      contentDuration: getProjectContentDuration(project.clips),
      inOutRange: project.inOutRange ?? { inTime: null, outTime: null },
    },
    tracks: project.tracks.map((t) => ({
      id: t.id,
      code: t.code,
      type: t.type,
      visible: t.visible,
      locked: t.locked,
      ...(t.type === 'audio' ? { muted: Boolean(t.muted), solo: Boolean(t.solo) } : {}),
      clipCount: clipCountByTrack.get(t.id) ?? 0,
    })),
    clips: sortedClips.map((c) => {
      const track = trackMap.get(c.trackId);
      return {
        id: c.id,
        trackId: c.trackId,
        trackCode: track?.code ?? '?',
        type: c.type,
        name: c.name,
        startTime: roundPrecision(c.startTime, 3),
        endTime: roundPrecision(c.startTime + c.duration, 3),
        duration: roundPrecision(c.duration, 3),
        speed: c.speed,
        ...(c.semanticRole ? { semanticRole: c.semanticRole } : {}),
        ...(c.agentNotes ? { agentNotes: c.agentNotes } : {}),
        ...(c.mediaId ? { mediaId: c.mediaId } : {}),
        ...(c.linkedProjectId
          ? {
              linkedProjectId: c.linkedProjectId,
              linkedProjectName: c.linkedProjectName,
              linkedSourceDuration: c.linkedSourceDuration,
            }
          : {}),
        ...(c.text?.content ? { textPreview: c.text.content.slice(0, 60) } : {}),
        ...(c.colorGrade?.lutId ? { lutId: c.colorGrade.lutId } : {}),
        ...(c.audio
          ? { audioVolume: c.audio.volume, audioMuted: c.audio.muted }
          : c.linkedProjectId
          ? {
              audioVolume: c.linkedAudioGain ?? 100,
              audioMuted: Boolean(c.linkedAudioMuted),
            }
          : {}),
      };
    }),
    markers: (project.markers ?? []).map((m) => ({
      id: m.id,
      time: roundPrecision(m.time, 3),
      label: m.label,
      color: m.color,
      ...(m.semanticTag ? { semanticTag: m.semanticTag } : {}),
    })),
    availableMedia: project.media.map((m) => ({
      id: m.id,
      name: m.name,
      kind: m.kind,
      duration: roundPrecision(m.duration, 2),
    })),
    availableLinkedProjects,
    diagnostics: {
      videoGaps,
      overlaps,
    },
  };
}

/**
 * Parse a JSON string representing either `AgentCommand[]` or `{ commands: AgentCommand[] }`.
 */
export function parseAgentCommandsJson(
  raw: string
): { ok: true; commands: AgentCommand[] } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { commands?: unknown }).commands)
      ? (parsed as { commands: unknown[] }).commands
      : null;

    if (!list) {
      return {
        ok: false,
        error: 'JSON must be an array of commands [...] or an object { "commands": [...] }.',
      };
    }

    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item || typeof item !== 'object' || typeof (item as { type?: unknown }).type !== 'string') {
        return {
          ok: false,
          error: `Command at index ${i} must be an object with a string "type" field.`,
        };
      }
    }

    return { ok: true, commands: list as AgentCommand[] };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON syntax.',
    };
  }
}

function resolveTargetTrack(
  tracks: Track[],
  requiredType: TrackType,
  trackId?: string,
  trackCode?: string,
  preferredCode?: string
): Track | null {
  if (trackId) {
    return tracks.find((t) => t.id === trackId) ?? null;
  }
  if (trackCode) {
    const upper = trackCode.trim().toUpperCase();
    return tracks.find((t) => t.code.toUpperCase() === upper) ?? null;
  }
  if (preferredCode) {
    const byPreferred = tracks.find(
      (t) => t.type === requiredType && t.code.toUpperCase() === preferredCode.toUpperCase()
    );
    if (byPreferred) return byPreferred;
  }
  return tracks.find((t) => t.type === requiredType) ?? null;
}

function cloneProjectDocument(doc: ProjectDocument): ProjectDocument {
  return {
    ...doc,
    settings: { ...doc.settings },
    tracks: doc.tracks.map((t) => ({ ...t })),
    media: doc.media.map((m) => ({ ...m })),
    clips: doc.clips.map((c) => cloneClipDeep(c)),
    markers: (doc.markers ?? []).map((m) => ({ ...m })),
    inOutRange: doc.inOutRange
      ? { ...doc.inOutRange }
      : { inTime: null, outTime: null },
  };
}

/**
 * Pure, atomic, deterministic command batch executor with pre-flight validation, dry-run support,
 * cycle safety, locked-track protection, and structured change diffing.
 */
export function executeAgentBatch(
  project: ProjectDocument,
  commands: AgentCommand[],
  options?: {
    dryRun?: boolean;
    linkedProjectsMap?: ReadonlyMap<string, ProjectDocument>;
    idSeed?: number;
  }
): AgentExecutionResult {
  const dryRun = Boolean(options?.dryRun);
  const idSeed = options?.idSeed ?? Date.now();
  const durationBefore = getProjectContentDuration(project.clips);

  const working = cloneProjectDocument(project);
  const issues: AgentValidationIssue[] = [];
  const createdIds: string[] = [];

  const diff: AgentDiffSummary = {
    addedClips: [],
    updatedClips: [],
    removedClips: [],
    addedMarkers: [],
    durationBefore,
    durationAfter: durationBefore,
  };

  const fullLinkedMap = new Map<string, ProjectDocument>(options?.linkedProjectsMap ?? []);
  fullLinkedMap.set(working.id, working);

  const pushIssue = (
    commandIndex: number,
    commandType: string,
    field: string,
    code: string,
    message: string
  ) => {
    issues.push({ commandIndex, commandType, field, code, message });
  };

  for (let i = 0; i < commands.length; i++) {
    const cmd = commands[i];
    if (!cmd || typeof cmd !== 'object' || typeof cmd.type !== 'string') {
      pushIssue(i, 'unknown', 'type', 'INVALID_COMMAND', 'Command must be a valid object with type.');
      continue;
    }

    switch (cmd.type) {
      case 'add_clip_from_media': {
        const asset = working.media.find((m) => m.id === cmd.mediaId);
        if (!asset) {
          pushIssue(i, cmd.type, 'mediaId', 'MEDIA_NOT_FOUND', `Media asset "${cmd.mediaId}" not found.`);
          break;
        }
        if (typeof cmd.startTime !== 'number' || !Number.isFinite(cmd.startTime) || cmd.startTime < 0) {
          pushIssue(i, cmd.type, 'startTime', 'INVALID_TIME', 'startTime must be a non-negative number.');
          break;
        }
        const requiredTrackType: TrackType = asset.kind === 'audio' ? 'audio' : 'video';
        const preferredCode =
          cmd.semanticRole === 'b-roll'
            ? 'V2'
            : asset.kind === 'audio'
            ? cmd.semanticRole === 'music'
              ? 'A2'
              : 'A1'
            : 'V1';
        const track = resolveTargetTrack(
          working.tracks,
          requiredTrackType,
          cmd.trackId,
          cmd.trackCode,
          preferredCode
        );
        if (!track) {
          pushIssue(i, cmd.type, 'trackId', 'TRACK_NOT_FOUND', 'Target track does not exist.');
          break;
        }
        if (track.type !== requiredTrackType) {
          pushIssue(
            i,
            cmd.type,
            'trackId',
            'TRACK_TYPE_MISMATCH',
            `Track ${track.code} (${track.type}) cannot accept ${asset.kind} media.`
          );
          break;
        }
        if (track.locked) {
          pushIssue(i, cmd.type, 'trackId', 'TRACK_LOCKED', `Track ${track.code} is locked.`);
          break;
        }
        const duration = roundPrecision(
          clamp(cmd.duration ?? Math.max(2, Math.min(8, asset.duration || 4)), 0.2, 600),
          3
        );
        const newId = `clip_agent_${idSeed}_${i}`;
        const newClip: Clip = {
          id: newId,
          trackId: track.id,
          type: requiredTrackType,
          name: cmd.name?.trim() || asset.name.replace(/\.[^.]+$/, ''),
          mediaId: asset.id,
          startTime: roundPrecision(cmd.startTime, 3),
          duration,
          trimIn: 0,
          speed: 1,
          transform: { ...DEFAULT_TRANSFORM },
          transitionIn: requiredTrackType === 'video' ? 'cross-dissolve' : 'none',
          transitionInDuration: requiredTrackType === 'video' ? 0.35 : 0,
          transitionOut: requiredTrackType === 'video' ? 'cross-dissolve' : 'none',
          transitionOutDuration: requiredTrackType === 'video' ? 0.35 : 0,
          transitionEasing: 'ease-in-out',
          ...(requiredTrackType === 'audio' ? { audio: { ...DEFAULT_AUDIO_CONFIG } } : {}),
          activePluginIds: [],
          ...(cmd.semanticRole ? { semanticRole: cmd.semanticRole } : {}),
          ...(cmd.agentNotes ? { agentNotes: cmd.agentNotes } : {}),
        };
        working.clips.push(newClip);
        createdIds.push(newId);
        diff.addedClips.push({
          id: newClip.id,
          name: newClip.name,
          trackId: newClip.trackId,
          startTime: newClip.startTime,
          duration: newClip.duration,
          semanticRole: newClip.semanticRole,
        });
        break;
      }

      case 'add_text_clip': {
        const preset = TEXT_PRESETS.find((p) => p.id === cmd.presetId);
        if (!preset) {
          pushIssue(
            i,
            cmd.type,
            'presetId',
            'PRESET_NOT_FOUND',
            `Text preset "${cmd.presetId}" not found.`
          );
          break;
        }
        if (typeof cmd.startTime !== 'number' || !Number.isFinite(cmd.startTime) || cmd.startTime < 0) {
          pushIssue(i, cmd.type, 'startTime', 'INVALID_TIME', 'startTime must be a non-negative number.');
          break;
        }
        const preferredCode =
          preset.category === 'subtitle' || preset.category === 'lower-third' ? 'T1' : 'T2';
        const track = resolveTargetTrack(
          working.tracks,
          'text',
          cmd.trackId,
          cmd.trackCode,
          preferredCode
        );
        if (!track || track.type !== 'text') {
          pushIssue(i, cmd.type, 'trackId', 'TRACK_NOT_FOUND', 'Target text track does not exist.');
          break;
        }
        if (track.locked) {
          pushIssue(i, cmd.type, 'trackId', 'TRACK_LOCKED', `Track ${track.code} is locked.`);
          break;
        }
        const duration = roundPrecision(clamp(cmd.duration ?? preset.defaultDuration, 0.2, 600), 3);
        const defaultRole: ClipSemanticRole =
          preset.category === 'lower-third'
            ? 'lower-third'
            : preset.category === 'subtitle'
            ? 'subtitle'
            : 'title';
        const newId = `clip_agent_txt_${idSeed}_${i}`;
        const newClip: Clip = {
          id: newId,
          trackId: track.id,
          type: 'text',
          name: cmd.name?.trim() || cmd.content?.trim() || preset.nameId,
          startTime: roundPrecision(cmd.startTime, 3),
          duration,
          trimIn: 0,
          speed: 1,
          transform: { ...preset.defaultTransform },
          transitionIn: 'none',
          transitionInDuration: 0,
          transitionOut: 'none',
          transitionOutDuration: 0,
          transitionEasing: 'ease-in-out',
          text: {
            ...preset.config,
            ...(cmd.content !== undefined ? { content: cmd.content } : {}),
            ...(cmd.subContent !== undefined ? { subContent: cmd.subContent } : {}),
            ...(cmd.metaContent !== undefined ? { metaContent: cmd.metaContent } : {}),
          },
          activePluginIds: [],
          semanticRole: cmd.semanticRole ?? defaultRole,
          ...(cmd.agentNotes ? { agentNotes: cmd.agentNotes } : {}),
        };
        working.clips.push(newClip);
        createdIds.push(newId);
        diff.addedClips.push({
          id: newClip.id,
          name: newClip.name,
          trackId: newClip.trackId,
          startTime: newClip.startTime,
          duration: newClip.duration,
          semanticRole: newClip.semanticRole,
        });
        break;
      }

      case 'add_linked_project_clip': {
        const subProject = fullLinkedMap.get(cmd.linkedProjectId);
        if (!subProject) {
          pushIssue(
            i,
            cmd.type,
            'linkedProjectId',
            'LINKED_PROJECT_NOT_FOUND',
            `Linked project "${cmd.linkedProjectId}" not found in Project Library.`
          );
          break;
        }
        if (wouldCreateProjectCycle(working.id, subProject.id, fullLinkedMap)) {
          pushIssue(
            i,
            cmd.type,
            'linkedProjectId',
            'CIRCULAR_PROJECT_LINK',
            `Linking "${subProject.id}" inside "${working.id}" would create a circular reference.`
          );
          break;
        }
        if (typeof cmd.startTime !== 'number' || !Number.isFinite(cmd.startTime) || cmd.startTime < 0) {
          pushIssue(i, cmd.type, 'startTime', 'INVALID_TIME', 'startTime must be a non-negative number.');
          break;
        }
        const track = resolveTargetTrack(
          working.tracks,
          'video',
          cmd.trackId,
          cmd.trackCode,
          'V1'
        );
        if (!track || track.type !== 'video') {
          pushIssue(i, cmd.type, 'trackId', 'TRACK_NOT_FOUND', 'Target video track not found.');
          break;
        }
        if (track.locked) {
          pushIssue(i, cmd.type, 'trackId', 'TRACK_LOCKED', `Track ${track.code} is locked.`);
          break;
        }
        const nested = createNestedProjectClip(subProject, track.id, cmd.startTime, idSeed + i);
        nested.id = `clip_agent_nested_${idSeed}_${i}`;
        if (cmd.name?.trim()) nested.name = cmd.name.trim();
        if (cmd.linkedAudioGain !== undefined) {
          nested.linkedAudioGain = clamp(cmd.linkedAudioGain, 0, 200);
        }
        if (cmd.linkedAudioMuted !== undefined) {
          nested.linkedAudioMuted = Boolean(cmd.linkedAudioMuted);
        }
        nested.semanticRole = cmd.semanticRole ?? 'nested-master';
        if (cmd.agentNotes) nested.agentNotes = cmd.agentNotes;

        working.clips.push(nested);
        fullLinkedMap.set(working.id, working);
        createdIds.push(nested.id);
        diff.addedClips.push({
          id: nested.id,
          name: nested.name,
          trackId: nested.trackId,
          startTime: nested.startTime,
          duration: nested.duration,
          semanticRole: nested.semanticRole,
        });
        break;
      }

      case 'split_clip': {
        const target = working.clips.find((c) => c.id === cmd.clipId);
        if (!target) {
          pushIssue(i, cmd.type, 'clipId', 'CLIP_NOT_FOUND', `Clip "${cmd.clipId}" not found.`);
          break;
        }
        const track = working.tracks.find((t) => t.id === target.trackId);
        if (track?.locked) {
          pushIssue(i, cmd.type, 'clipId', 'TRACK_LOCKED', `Track ${track.code} is locked.`);
          break;
        }
        if (
          typeof cmd.time !== 'number' ||
          cmd.time <= target.startTime + 0.2 ||
          cmd.time >= target.startTime + target.duration - 0.2
        ) {
          pushIssue(
            i,
            cmd.type,
            'time',
            'INVALID_SPLIT_TIME',
            `Split time ${cmd.time}s must lie at least 0.2s inside clip [${target.startTime}s, ${roundPrecision(
              target.startTime + target.duration,
              3
            )}s].`
          );
          break;
        }
        const beforeIds = new Set(working.clips.map((c) => c.id));
        working.clips = splitClipAtTime(working.clips, target.id, cmd.time);
        const created = working.clips.find((c) => !beforeIds.has(c.id));
        if (created) {
          createdIds.push(created.id);
          diff.addedClips.push({
            id: created.id,
            name: created.name,
            trackId: created.trackId,
            startTime: created.startTime,
            duration: created.duration,
            semanticRole: created.semanticRole,
          });
        }
        diff.updatedClips.push({ id: target.id, name: target.name, fields: ['duration(split)'] });
        break;
      }

      case 'update_clip': {
        const idx = working.clips.findIndex((c) => c.id === cmd.clipId);
        if (idx === -1) {
          pushIssue(i, cmd.type, 'clipId', 'CLIP_NOT_FOUND', `Clip "${cmd.clipId}" not found.`);
          break;
        }
        const current = working.clips[idx];
        const track = working.tracks.find((t) => t.id === current.trackId);
        if (track?.locked) {
          pushIssue(i, cmd.type, 'clipId', 'TRACK_LOCKED', `Track ${track.code} is locked.`);
          break;
        }
        const patch = cmd.patch;
        if (!patch || typeof patch !== 'object') {
          pushIssue(i, cmd.type, 'patch', 'INVALID_PATCH', 'patch object is required.');
          break;
        }
        const touchedFields: string[] = [];
        const updated: Clip = cloneClipDeep(current);

        if (patch.name !== undefined) {
          updated.name = patch.name.trim() || updated.name;
          touchedFields.push('name');
        }
        if (patch.startTime !== undefined) {
          if (!Number.isFinite(patch.startTime) || patch.startTime < 0) {
            pushIssue(i, cmd.type, 'patch.startTime', 'INVALID_TIME', 'startTime must be >= 0.');
            break;
          }
          updated.startTime = roundPrecision(patch.startTime, 3);
          touchedFields.push('startTime');
        }
        if (patch.duration !== undefined) {
          if (!Number.isFinite(patch.duration) || patch.duration < 0.2) {
            pushIssue(i, cmd.type, 'patch.duration', 'INVALID_DURATION', 'duration must be >= 0.2s.');
            break;
          }
          updated.duration = roundPrecision(clamp(patch.duration, 0.2, 600), 3);
          touchedFields.push('duration');
        }
        if (patch.trimIn !== undefined) {
          updated.trimIn = roundPrecision(Math.max(0, patch.trimIn), 3);
          touchedFields.push('trimIn');
        }
        if (patch.speed !== undefined) {
          updated.speed = roundPrecision(clamp(patch.speed, 0.25, 4), 2);
          touchedFields.push('speed');
        }
        if (patch.semanticRole !== undefined) {
          updated.semanticRole = patch.semanticRole;
          touchedFields.push('semanticRole');
        }
        if (patch.agentNotes !== undefined) {
          updated.agentNotes = patch.agentNotes;
          touchedFields.push('agentNotes');
        }
        if (patch.blendMode !== undefined) {
          updated.blendMode = patch.blendMode;
          touchedFields.push('blendMode');
        }
        if (patch.crop) {
          updated.crop = normalizeCrop({
            ...(updated.crop ?? { top: 0, right: 0, bottom: 0, left: 0 }),
            ...patch.crop,
          });
          touchedFields.push('crop');
        }
        if (patch.transform) {
          updated.transform = { ...updated.transform, ...patch.transform };
          touchedFields.push('transform');
        }
        if (patch.audio && updated.type === 'audio') {
          updated.audio = {
            ...(updated.audio ?? DEFAULT_AUDIO_CONFIG),
            ...patch.audio,
          };
          touchedFields.push('audio');
        }
        if (patch.linkedAudioGain !== undefined && updated.linkedProjectId) {
          updated.linkedAudioGain = clamp(patch.linkedAudioGain, 0, 200);
          touchedFields.push('linkedAudioGain');
        }
        if (patch.linkedAudioMuted !== undefined && updated.linkedProjectId) {
          updated.linkedAudioMuted = Boolean(patch.linkedAudioMuted);
          touchedFields.push('linkedAudioMuted');
        }
        if (patch.text && updated.text) {
          updated.text = { ...updated.text, ...patch.text };
          touchedFields.push('text');
        }

        working.clips[idx] = updated;
        diff.updatedClips.push({ id: updated.id, name: updated.name, fields: touchedFields });
        break;
      }

      case 'delete_clip': {
        const target = working.clips.find((c) => c.id === cmd.clipId);
        if (!target) {
          pushIssue(i, cmd.type, 'clipId', 'CLIP_NOT_FOUND', `Clip "${cmd.clipId}" not found.`);
          break;
        }
        const track = working.tracks.find((t) => t.id === target.trackId);
        if (track?.locked) {
          pushIssue(i, cmd.type, 'clipId', 'TRACK_LOCKED', `Track ${track.code} is locked.`);
          break;
        }
        if (cmd.ripple) {
          const lockedTrackIds = new Set(
            working.tracks.filter((t) => t.locked).map((t) => t.id)
          );
          working.clips = rippleDeleteClips(working.clips, [target.id], lockedTrackIds);
        } else {
          working.clips = working.clips.filter((c) => c.id !== target.id);
        }
        diff.removedClips.push({ id: target.id, name: target.name });
        break;
      }

      case 'set_transition': {
        const idx = working.clips.findIndex((c) => c.id === cmd.clipId);
        if (idx === -1) {
          pushIssue(i, cmd.type, 'clipId', 'CLIP_NOT_FOUND', `Clip "${cmd.clipId}" not found.`);
          break;
        }
        const current = working.clips[idx];
        const track = working.tracks.find((t) => t.id === current.trackId);
        if (track?.locked) {
          pushIssue(i, cmd.type, 'clipId', 'TRACK_LOCKED', `Track ${track.code} is locked.`);
          break;
        }
        const updated = cloneClipDeep(current);
        if (cmd.transitionIn !== undefined) updated.transitionIn = cmd.transitionIn;
        if (cmd.transitionInDuration !== undefined) {
          updated.transitionInDuration = roundPrecision(clamp(cmd.transitionInDuration, 0, 3), 2);
        }
        if (cmd.transitionOut !== undefined) updated.transitionOut = cmd.transitionOut;
        if (cmd.transitionOutDuration !== undefined) {
          updated.transitionOutDuration = roundPrecision(clamp(cmd.transitionOutDuration, 0, 3), 2);
        }
        if (cmd.transitionEasing !== undefined) updated.transitionEasing = cmd.transitionEasing;
        working.clips[idx] = updated;
        diff.updatedClips.push({ id: updated.id, name: updated.name, fields: ['transition'] });
        break;
      }

      case 'apply_color_grade': {
        if (cmd.clipId) {
          const idx = working.clips.findIndex((c) => c.id === cmd.clipId && c.type === 'color');
          if (idx === -1) {
            pushIssue(i, cmd.type, 'clipId', 'CLIP_NOT_FOUND', `Color clip "${cmd.clipId}" not found.`);
            break;
          }
          const updated = cloneClipDeep(working.clips[idx]);
          updated.colorGrade = {
            ...(updated.colorGrade ?? DEFAULT_COLOR_GRADE),
            ...cmd.colorGrade,
          };
          if (cmd.name) updated.name = cmd.name;
          if (cmd.semanticRole) updated.semanticRole = cmd.semanticRole;
          working.clips[idx] = updated;
          diff.updatedClips.push({ id: updated.id, name: updated.name, fields: ['colorGrade'] });
        } else {
          const colorTrack = resolveTargetTrack(working.tracks, 'color', undefined, 'C1');
          if (!colorTrack) {
            pushIssue(i, cmd.type, 'trackId', 'TRACK_NOT_FOUND', 'No color grading track (C1) found.');
            break;
          }
          if (colorTrack.locked) {
            pushIssue(i, cmd.type, 'trackId', 'TRACK_LOCKED', `Track ${colorTrack.code} is locked.`);
            break;
          }
          const startTime = Math.max(0, roundPrecision(cmd.startTime ?? 0, 3));
          const duration = roundPrecision(
            clamp(cmd.duration ?? Math.max(4, getProjectContentDuration(working.clips)), 0.5, 600),
            3
          );
          const newId = `clip_agent_color_${idSeed}_${i}`;
          const newClip: Clip = {
            id: newId,
            trackId: colorTrack.id,
            type: 'color',
            name: cmd.name?.trim() || `LUT · ${cmd.colorGrade.lutId ?? 'Custom'}`,
            startTime,
            duration,
            trimIn: 0,
            speed: 1,
            transform: { ...DEFAULT_TRANSFORM },
            transitionIn: 'none',
            transitionInDuration: 0,
            transitionOut: 'none',
            transitionOutDuration: 0,
            transitionEasing: 'ease-in-out',
            colorGrade: { ...DEFAULT_COLOR_GRADE, ...cmd.colorGrade },
            activePluginIds: [],
            semanticRole: cmd.semanticRole ?? 'color-grade',
          };
          working.clips.push(newClip);
          createdIds.push(newId);
          diff.addedClips.push({
            id: newClip.id,
            name: newClip.name,
            trackId: newClip.trackId,
            startTime: newClip.startTime,
            duration: newClip.duration,
            semanticRole: newClip.semanticRole,
          });
        }
        break;
      }

      case 'add_marker': {
        if (typeof cmd.time !== 'number' || !Number.isFinite(cmd.time) || cmd.time < 0) {
          pushIssue(i, cmd.type, 'time', 'INVALID_TIME', 'Marker time must be >= 0.');
          break;
        }
        const label = cmd.label?.trim();
        if (!label) {
          pushIssue(i, cmd.type, 'label', 'EMPTY_LABEL', 'Marker label is required.');
          break;
        }
        const beforeIds = new Set((working.markers ?? []).map((m) => m.id));
        working.markers = addOrUpdateMarker(
          working.markers ?? [],
          cmd.time,
          label,
          cmd.color ?? 'amber',
          cmd.semanticTag
        );
        const created = working.markers.find((m) => !beforeIds.has(m.id));
        if (created) {
          createdIds.push(created.id);
          diff.addedMarkers.push({
            id: created.id,
            time: created.time,
            label: created.label,
            semanticTag: created.semanticTag,
          });
        }
        break;
      }

      case 'set_in_out': {
        let range = working.inOutRange ?? { inTime: null, outTime: null };
        if (cmd.clear) {
          range = setInOutPoint(range, 'clear');
        } else {
          if (cmd.inTime !== undefined && cmd.inTime !== null) {
            if (!Number.isFinite(cmd.inTime) || cmd.inTime < 0) {
              pushIssue(i, cmd.type, 'inTime', 'INVALID_TIME', 'inTime must be >= 0.');
              break;
            }
            range = setInOutPoint(range, 'in', cmd.inTime);
          }
          if (cmd.outTime !== undefined && cmd.outTime !== null) {
            if (!Number.isFinite(cmd.outTime) || cmd.outTime < 0) {
              pushIssue(i, cmd.type, 'outTime', 'INVALID_TIME', 'outTime must be >= 0.');
              break;
            }
            range = setInOutPoint(range, 'out', cmd.outTime);
          }
        }
        working.inOutRange = range;
        break;
      }

      case 'sync_linked_projects': {
        const synced = syncProjectLinkedClips(working, fullLinkedMap, cmd.forceMatchDurationClipId);
        working.clips = synced.clips;
        break;
      }

      case 'rename_project': {
        const nextName = cmd.name?.trim();
        if (!nextName) {
          pushIssue(i, cmd.type, 'name', 'EMPTY_NAME', 'Project name cannot be empty.');
          break;
        }
        if (working.name !== nextName) {
          diff.projectNameChanged = { from: working.name, to: nextName };
          working.name = nextName;
        }
        break;
      }

      case 'close_video_gaps': {
        const targetTrack = resolveTargetTrack(
          working.tracks,
          'video',
          cmd.trackId,
          cmd.trackCode,
          'V1'
        );
        if (!targetTrack || targetTrack.type !== 'video') {
          pushIssue(i, cmd.type, 'trackId', 'TRACK_NOT_FOUND', 'Target video track does not exist.');
          break;
        }
        if (targetTrack.locked) {
          pushIssue(i, cmd.type, 'trackId', 'TRACK_LOCKED', `Track ${targetTrack.code} is locked.`);
          break;
        }
        const trackClips = working.clips
          .filter((c) => c.trackId === targetTrack.id)
          .sort((a, b) => a.startTime - b.startTime || a.id.localeCompare(b.id));

        let cursor = 0;
        for (const clip of trackClips) {
          if (clip.startTime - cursor > 0.001) {
            clip.startTime = roundPrecision(cursor, 3);
            diff.updatedClips.push({ id: clip.id, name: clip.name, fields: ['startTime(gap-closed)'] });
          }
          cursor = Math.max(cursor, roundPrecision(clip.startTime + clip.duration, 3));
        }
        break;
      }

      case 'auto_tag_semantic_roles': {
        const trackMap = new Map<string, Track>(working.tracks.map((t) => [t.id, t]));
        for (const clip of working.clips) {
          const track = trackMap.get(clip.trackId);
          if (track?.locked) continue;
          if (!cmd.overwriteExisting && clip.semanticRole) continue;
          const inferred = inferClipSemanticRole(clip, track);
          if (clip.semanticRole !== inferred) {
            clip.semanticRole = inferred;
            diff.updatedClips.push({ id: clip.id, name: clip.name, fields: ['semanticRole'] });
          }
        }
        break;
      }

      case 'batch_insert_broll_at_markers': {
        const markerTag = cmd.markerTag ?? 'b-roll-cue';
        const targetTrack = resolveTargetTrack(
          working.tracks,
          'video',
          cmd.trackId,
          cmd.trackCode,
          'V2'
        );
        if (!targetTrack || targetTrack.type !== 'video') {
          pushIssue(i, cmd.type, 'trackId', 'TRACK_NOT_FOUND', 'Target B-Roll video track not found.');
          break;
        }
        if (targetTrack.locked) {
          pushIssue(i, cmd.type, 'trackId', 'TRACK_LOCKED', `Track ${targetTrack.code} is locked.`);
          break;
        }

        const cueMarkers = (working.markers ?? [])
          .filter((m) => m.semanticTag === markerTag)
          .sort((a, b) => a.time - b.time);

        if (cueMarkers.length === 0) {
          pushIssue(
            i,
            cmd.type,
            'markerTag',
            'NO_MATCHING_MARKERS',
            `No timeline markers found with semanticTag "${markerTag}".`
          );
          break;
        }

        const visualAssets =
          cmd.mediaIds && cmd.mediaIds.length > 0
            ? cmd.mediaIds
                .map((id) => working.media.find((m) => m.id === id && m.kind !== 'audio'))
                .filter((m): m is NonNullable<typeof m> => Boolean(m))
            : working.media.filter((m) => m.kind !== 'audio');

        if (visualAssets.length === 0) {
          pushIssue(
            i,
            cmd.type,
            'mediaIds',
            'MEDIA_NOT_FOUND',
            'No visual media assets available for B-Roll insertion.'
          );
          break;
        }

        const requestedDur = clamp(cmd.clipDuration ?? 3.0, 0.4, 30);
        for (let mIdx = 0; mIdx < cueMarkers.length; mIdx++) {
          const marker = cueMarkers[mIdx];
          const nextMarker = cueMarkers[mIdx + 1];
          const asset = visualAssets[mIdx % visualAssets.length];
          const maxBeforeNext =
            nextMarker && nextMarker.time > marker.time + 0.4
              ? nextMarker.time - marker.time - 0.1
              : requestedDur;
          const dur = roundPrecision(clamp(Math.min(requestedDur, maxBeforeNext), 0.4, 30), 3);
          const newId = `clip_agent_broll_${idSeed}_${i}_${mIdx}`;
          const newClip: Clip = {
            id: newId,
            trackId: targetTrack.id,
            type: 'video',
            name: `B-Roll · ${marker.label}`,
            mediaId: asset.id,
            startTime: roundPrecision(Math.max(0, marker.time), 3),
            duration: dur,
            trimIn: 0,
            speed: 1,
            transform: { ...DEFAULT_TRANSFORM },
            transitionIn: 'cross-dissolve',
            transitionInDuration: Math.min(0.35, dur * 0.25),
            transitionOut: 'cross-dissolve',
            transitionOutDuration: Math.min(0.35, dur * 0.25),
            transitionEasing: 'ease-in-out',
            activePluginIds: [],
            semanticRole: 'b-roll',
            agentNotes: `Auto B-Roll untuk marker "${marker.label}" (#${markerTag}).`,
          };
          working.clips.push(newClip);
          createdIds.push(newId);
          diff.addedClips.push({
            id: newClip.id,
            name: newClip.name,
            trackId: newClip.trackId,
            startTime: newClip.startTime,
            duration: newClip.duration,
            semanticRole: newClip.semanticRole,
          });
        }
        break;
      }

      default: {
        pushIssue(
          i,
          String((cmd as { type?: unknown }).type),
          'type',
          'UNSUPPORTED_COMMAND',
          `Unsupported command type "${String((cmd as { type?: unknown }).type)}".`
        );
      }
    }
  }

  diff.durationAfter = getProjectContentDuration(working.clips);
  const ok = issues.length === 0;
  working.updatedAt = new Date().toISOString();

  return {
    ok,
    dryRun,
    appliedCount: ok ? commands.length : 0,
    issues,
    diff,
    createdIds: ok ? createdIds : [],
    nextProject: ok && !dryRun ? working : project,
  };
}

/**
 * Generates a realistic Stage-2 Packaging command recipe tailored to the active project:
 * Links a saved Stage-1 master project (if available) + adds a Lower Third + inserts a B-Roll cutaway on V2 + adds semantic markers.
 */
export function buildStage2PackagingRecipe(
  project: ProjectDocument,
  linkedProjectsMap?: ReadonlyMap<string, ProjectDocument>
): AgentCommand[] {
  const fullMap = new Map<string, ProjectDocument>(linkedProjectsMap ?? []);
  fullMap.set(project.id, project);

  const linkableStage1 = Array.from(fullMap.values()).find(
    (p) => p.id !== project.id && !wouldCreateProjectCycle(project.id, p.id, fullMap)
  );
  const bRollAsset =
    project.media.find((m) => m.kind !== 'audio' && m.id !== 'media-chapel') ??
    project.media.find((m) => m.kind !== 'audio');

  const insertAt = getProjectContentDuration(project.clips);
  const commands: AgentCommand[] = [];

  if (linkableStage1) {
    commands.push({
      type: 'add_linked_project_clip',
      linkedProjectId: linkableStage1.id,
      trackCode: 'V1',
      startTime: insertAt,
      semanticRole: 'nested-master',
      agentNotes: 'Tahap 1 A-Roll Master ditautkan langsung tanpa ekspor ulang.',
    });
  }

  commands.push({
    type: 'add_text_clip',
    presetId: 'lt-speaker-clean',
    trackCode: 'T1',
    startTime: roundPrecision(insertAt + 0.6, 2),
    duration: 3.4,
    content: 'Pembicara Utama',
    subContent: 'Sesi Refleksi · Studio Master',
    semanticRole: 'lower-third',
    agentNotes: 'Lower third pembuka otomatis di awal segmen Tahap 1.',
  });

  if (bRollAsset) {
    commands.push({
      type: 'add_clip_from_media',
      mediaId: bRollAsset.id,
      trackCode: 'V2',
      startTime: roundPrecision(insertAt + 2.5, 2),
      duration: 3.0,
      name: `B-Roll · ${bRollAsset.name.replace(/\.[^.]+$/, '')}`,
      semanticRole: 'b-roll',
      agentNotes: 'Ilustrasi B-Roll overlay di atas A-Roll Master.',
    });
  }

  commands.push({
    type: 'add_marker',
    time: roundPrecision(insertAt, 2),
    label: 'Mulai Segmen Tahap 1',
    color: 'teal',
    semanticTag: 'chapter',
  });
  commands.push({
    type: 'add_marker',
    time: roundPrecision(insertAt + 2.5, 2),
    label: 'Cue B-Roll Ilustrasi',
    color: 'amber',
    semanticTag: 'b-roll-cue',
  });

  return commands;
}

/**
 * Generates an Audit & Chapter Marking recipe for quick human + agent review.
 */
export function buildAuditMarkersRecipe(project: ProjectDocument): AgentCommand[] {
  const dur = getProjectContentDuration(project.clips);
  return [
    {
      type: 'add_marker',
      time: 0.5,
      label: 'Cek Bumper & Lower Third',
      color: 'sky',
      semanticTag: 'lower-third-cue',
    },
    {
      type: 'add_marker',
      time: roundPrecision(dur * 0.5, 2),
      label: 'Audit Transisi Tengah',
      color: 'amber',
      semanticTag: 'review',
    },
    {
      type: 'set_in_out',
      inTime: 0,
      outTime: roundPrecision(dur, 2),
    },
  ];
}

/**
 * Generates an automated B-Roll insertion recipe: ensures semantic roles are tagged,
 * seeds `b-roll-cue` markers if none exist yet, and inserts B-Roll cutaway clips on V2 at each marker.
 */
export function buildBRollAtMarkersRecipe(project: ProjectDocument): AgentCommand[] {
  const commands: AgentCommand[] = [
    { type: 'auto_tag_semantic_roles', overwriteExisting: false },
  ];

  const existingBRollMarkers = (project.markers ?? []).filter(
    (m) => m.semanticTag === 'b-roll-cue'
  );
  if (existingBRollMarkers.length === 0) {
    const dur = Math.max(6, getProjectContentDuration(project.clips));
    commands.push(
      {
        type: 'add_marker',
        time: roundPrecision(dur * 0.25, 2),
        label: 'Ilustrasi B-Roll 1',
        color: 'amber',
        semanticTag: 'b-roll-cue',
      },
      {
        type: 'add_marker',
        time: roundPrecision(dur * 0.62, 2),
        label: 'Ilustrasi B-Roll 2',
        color: 'amber',
        semanticTag: 'b-roll-cue',
      }
    );
  }

  commands.push({
    type: 'batch_insert_broll_at_markers',
    trackCode: 'V2',
    clipDuration: 2.8,
    markerTag: 'b-roll-cue',
  });

  return commands;
}
