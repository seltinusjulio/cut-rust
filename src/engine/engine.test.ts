import test from 'node:test';
import assert from 'node:assert/strict';
import { formatTimecode, stepFrame, snapTime, applyEasing } from './timecode';
import {
  parseCubeLut,
  sampleLut3D,
  applyColorGradeToPixel,
  generateSampleCubeLutText,
} from './lutParser';
import {
  addDynamicTrack,
  addOrUpdateMarker,
  canRemoveTrack,
  copyClipsToClipboard,
  findAdjacentMarkerTime,
  moveClipsByDelta,
  pasteClipsAtTime,
  removeDynamicTrack,
  removeMarker,
  rippleDeleteClips,
  setInOutPoint,
  splitClipAtTime,
  replaceSlotMedia,
  convertProjectToTemplate,
  instantiateTemplateToProject,
  serializeProjectFile,
  serializeTemplateFile,
  parseProjectFile,
  parseTemplateFile,
  validateAndParsePluginFile,
  computeClipTransitionState,
} from './timelineEngine';
import { createHistory, pushHistory, undoHistory, redoHistory } from './history';
import {
  classifyDroppedFile,
  computeAnchoredTimelineZoom,
  computeNextShuttleRate,
  computeWheelNumericStep,
} from './shortcuts';
import {
  computeAudioFadeGain,
  computeDeterministicStereoMeter,
  dbToMeterNorm,
  evaluateActiveAudioClipsAtTime,
  extractWaveformPeaksFromSamples,
  formatDb,
  generateSyntheticWaveformPeaks,
  isTrackAudible,
  linearToDb,
  volumePercentToDb,
} from './audioEngine';
import {
  blendModeToCanvasOp,
  evaluateTransformAtLocalTime,
  findAdjacentKeyframeTime,
  hasActiveCrop,
  hasKeyframeAtTime,
  normalizeCrop,
  removeKeyframeAtTime,
  upsertKeyframe,
} from './keyframeEngine';
import {
  formatSrtTimestamp,
  formatVttTimestamp,
  parseSubtitleFile,
  serializeClipsToSrt,
  serializeClipsToVtt,
  subtitleCuesToTextClips,
} from './subtitleEngine';
import { cloneClipDeep } from './timelineEngine';
import {
  collectReferencedMediaAssets,
  createNestedProjectClip,
  evaluateAudioClipsWithNested,
  resolveLinkedProject,
  stripNestedSnapshots,
  syncProjectLinkedClips,
  wouldCreateProjectCycle,
} from './nestedProjectEngine';
import {
  DEMO_AUDIT_WORKSHOP_ID,
  DEMO_STAGE2_LIVELINK_ID,
  SEED_STAGE1_PROJECT_ID,
  createDemoAuditWorkshopProject,
  createDemoStage2LiveLinkProject,
  createSeedDemoProjects,
  createSeedStage1Project,
  upsertProjectInLibrary,
} from './projectLibraryStore';
import {
  buildBRollAtMarkersRecipe,
  buildStage2PackagingRecipe,
  buildTimelineDigest,
  executeAgentBatch,
  getAgentToolManifest,
  parseAgentCommandsJson,
} from './agentEngine';
import {
  buildAutoFixBatch,
  getProjectJsonSchema,
  inferClipSemanticRole,
  validateProjectDocument,
} from './agentSchemaEngine';
import type { AgentCommand, Clip, MediaAsset, ProjectDocument, Track, TransformKeyframe } from '../types/editor';

const sampleClip: Clip = {
  id: 'clip-1',
  trackId: 'track-v1',
  type: 'video',
  name: 'Opening Shot',
  slotId: 'slot-1',
  slotLabelId: 'Slot Pembuka',
  slotLabelEn: 'Opening Slot',
  mediaId: 'media-1',
  startTime: 0,
  duration: 4.0,
  trimIn: 0,
  speed: 1,
  transform: { x: 0, y: 0, scale: 100, rotation: 0, opacity: 100, flipH: false, flipV: false },
  transitionIn: 'cross-dissolve',
  transitionInDuration: 0.5,
  transitionOut: 'dip-black',
  transitionOutDuration: 0.5,
  transitionEasing: 'ease-in-out',
  activePluginIds: [],
};

const sampleProject: ProjectDocument = {
  fileType: 'rustcut-project',
  schemaVersion: '1.0.0',
  id: 'proj-test',
  name: 'Test Project',
  updatedAt: '2026-01-01T00:00:00.000Z',
  settings: {
    resolutionId: '4k-uhd',
    fps: 30,
    previewQuality: 'half',
    showSafeGuides: false,
    snapEnabled: true,
  },
  tracks: [
    { id: 'track-t1', code: 'T1', nameId: 'Teks', nameEn: 'Text', type: 'text', visible: true, locked: false },
    { id: 'track-c1', code: 'C1', nameId: 'Warna & LUT', nameEn: 'Color & LUT', type: 'color', visible: true, locked: false },
    { id: 'track-v1', code: 'V1', nameId: 'Video Utama', nameEn: 'Main Video', type: 'video', visible: true, locked: false },
  ],
  clips: [sampleClip],
  media: [
    {
      id: 'media-1',
      name: 'Bromo Sunrise 4K',
      kind: 'image',
      url: '/sample.jpg',
      width: 3840,
      height: 2160,
      duration: 6,
      fps: 30,
      codec: 'H.265 10-bit',
    },
    {
      id: 'media-2',
      name: 'City Dusk 4K',
      kind: 'image',
      url: '/city.jpg',
      width: 3840,
      height: 2160,
      duration: 6,
      fps: 30,
      codec: 'ProRes 422',
    },
  ],
};

test('formatTimecode formats exact SMPTE frames at 30fps and 60fps', () => {
  assert.equal(formatTimecode(0, 30), '00:00:00:00');
  assert.equal(formatTimecode(1.5, 30), '00:00:01:15');
  assert.equal(formatTimecode(65.5, 60), '00:01:05:30');
});

test('stepFrame and snapTime maintain frame precision', () => {
  const stepped = stepFrame(1.0, 30, 1);
  assert.ok(Math.abs(stepped - 1.0333) < 0.001);
  assert.equal(snapTime(1.94, [0, 2.0, 4.0], 0.1), 2);
  assert.equal(snapTime(1.5, [0, 2.0, 4.0], 0.1), 1.5);
  assert.equal(applyEasing(0, 'ease-in-out'), 0);
  assert.equal(applyEasing(1, 'expo-out'), 1);
});

test('parseCubeLut parses valid .cube 3D LUT and interpolates RGB accurately', () => {
  const cubeText = generateSampleCubeLutText('UnitTest LUT');
  const lut = parseCubeLut(cubeText);
  assert.equal(lut.title, 'UnitTest LUT');
  assert.equal(lut.size, 2);
  assert.equal(lut.data.length, 2 * 2 * 2 * 3);

  const [r, g, b] = sampleLut3D(lut, 0, 0, 0);
  assert.ok(Math.abs(r - 0.02) < 0.001);
  assert.ok(Math.abs(g - 0.04) < 0.001);
  assert.ok(Math.abs(b - 0.08) < 0.001);

  // Apply custom LUT through pixel grading pipeline
  const graded = applyColorGradeToPixel(
    0,
    0,
    0,
    {
      lutId: 'custom',
      customLut: lut,
      lutIntensity: 100,
      exposure: 0,
      contrast: 0,
      saturation: 0,
      temperature: 0,
      tint: 0,
      highlights: 0,
      shadows: 0,
      vignette: 0,
    },
    1
  );
  assert.ok(graded[2] > graded[0], 'Cool shadow LUT should lift blue channel over red');
});

test('splitClipAtTime divides a clip cleanly without losing total duration', () => {
  const result = splitClipAtTime([sampleClip], 'clip-1', 1.5);
  assert.equal(result.length, 2);
  assert.equal(result[0].duration, 1.5);
  assert.equal(result[1].startTime, 1.5);
  assert.equal(result[1].duration, 2.5);
  assert.equal(result[0].duration + result[1].duration, sampleClip.duration);
});

test('replaceSlotMedia swaps media while keeping template timing and transitions intact', () => {
  const updated = replaceSlotMedia([sampleClip], 'clip-1', 'media-2', 'City Dusk 4K');
  assert.equal(updated[0].mediaId, 'media-2');
  assert.equal(updated[0].duration, 4.0);
  assert.equal(updated[0].transitionIn, 'cross-dissolve');
  assert.equal(updated[0].transitionOut, 'dip-black');
});

test('template (.rctpl) and project (.rcproj) serialize distinctly and round-trip safely', () => {
  const tpl = convertProjectToTemplate(sampleProject, {
    nameId: 'Template Dokumenter',
    nameEn: 'Documentary Template',
    descriptionId: 'Siap pakai',
    descriptionEn: 'Ready to use',
    category: 'cinematic',
  });

  // Template strips personal mediaId into reusable slots
  assert.equal(tpl.fileType, 'rustcut-template');
  assert.equal(tpl.slots.length, 1);
  assert.equal(tpl.clips[0].mediaId, undefined);

  const tplJson = serializeTemplateFile(tpl);
  const parsedTpl = parseTemplateFile(tplJson);
  assert.equal(parsedTpl.slots[0].duration, 4.0);

  // Project file fails template parser and passes project parser
  const projJson = serializeProjectFile(sampleProject);
  assert.throws(() => parseTemplateFile(projJson));
  const parsedProj = parseProjectFile(projJson);
  assert.equal(parsedProj.clips[0].mediaId, 'media-1');

  // Instantiating template into a project re-hydrates slots with available media
  const hydrated = instantiateTemplateToProject(parsedTpl, sampleProject.media, 'New Edit');
  assert.equal(hydrated.fileType, 'rustcut-project');
  assert.equal(hydrated.clips[0].mediaId, 'media-1');
});

test('validateAndParsePluginFile validates third-party .rcplug package schema', () => {
  const validJson = JSON.stringify({
    fileType: 'rustcut-plugin',
    schemaVersion: '1.0.0',
    id: 'community-vhs-99',
    name: 'VHS Scanlines 99',
    author: 'Budi FX',
    version: '1.2.0',
    category: 'effect',
    descriptionId: 'Efek garis TV retro',
    descriptionEn: 'Retro TV scanline effect',
    config: { scanlineIntensity: 0.45, chromaticShift: 4 },
  });

  const plugin = validateAndParsePluginFile(validJson);
  assert.equal(plugin.id, 'community-vhs-99');
  assert.equal(plugin.enabled, true);

  assert.throws(() => validateAndParsePluginFile(JSON.stringify({ fileType: 'wrong' })));
});

test('computeClipTransitionState evaluates in and out transitions accurately', () => {
  const midIn = computeClipTransitionState(sampleClip, 0.25);
  assert.ok(midIn.inProgress > 0 && midIn.inProgress < 1);
  assert.equal(midIn.outProgress, 0);

  const middle = computeClipTransitionState(sampleClip, 2.0);
  assert.equal(middle.inProgress, 1);
  assert.equal(middle.outProgress, 0);

  const midOut = computeClipTransitionState(sampleClip, 3.75);
  assert.equal(midOut.inProgress, 1);
  assert.ok(midOut.outProgress > 0 && midOut.outProgress < 1);
});

test('history stack supports undo, redo, branching clear, and maxEntries cap', () => {
  let hist = createHistory('v0');
  hist = pushHistory(hist, 'v1', 3);
  hist = pushHistory(hist, 'v2', 3);
  hist = pushHistory(hist, 'v3', 3);
  hist = pushHistory(hist, 'v4', 3);

  // Max 3 past entries retained
  assert.equal(hist.present, 'v4');
  assert.deepEqual(hist.past, ['v1', 'v2', 'v3']);

  hist = undoHistory(hist);
  assert.equal(hist.present, 'v3');
  assert.deepEqual(hist.future, ['v4']);

  hist = redoHistory(hist);
  assert.equal(hist.present, 'v4');
  assert.deepEqual(hist.future, []);

  // Pushing a new branch after undo clears future stack
  hist = undoHistory(hist);
  hist = pushHistory(hist, 'v3-branch', 3);
  assert.equal(hist.present, 'v3-branch');
  assert.deepEqual(hist.future, []);
});

test('classifyDroppedFile routes .rcproj, .rctpl, .cube, .rcplug, and media accurately', () => {
  assert.equal(classifyDroppedFile('film.rcproj'), 'project');
  assert.equal(classifyDroppedFile('promo.rctpl'), 'template');
  assert.equal(classifyDroppedFile('kodak2383.cube'), 'lut');
  assert.equal(classifyDroppedFile('halation.rcplug'), 'plugin');
  assert.equal(classifyDroppedFile('clip.mp4', 'video/mp4'), 'media');
  assert.equal(classifyDroppedFile('still.png', 'image/png'), 'media');
  assert.equal(classifyDroppedFile('readme.txt', 'text/plain'), 'unknown');
});

test('J/K/L shuttle, cursor-anchored timeline zoom, and wheel numeric step behave accurately', () => {
  assert.equal(computeNextShuttleRate(0, 'l'), 1);
  assert.equal(computeNextShuttleRate(1, 'l'), 2);
  assert.equal(computeNextShuttleRate(2, 'k'), 0);
  assert.equal(computeNextShuttleRate(0, 'j'), -1);
  assert.equal(computeNextShuttleRate(-1, 'j'), -2);
  assert.equal(computeNextShuttleRate(-2, 'l'), 0);

  // Cursor-anchored zoom keeps timestamp under pointer stable
  const zoomed = computeAnchoredTimelineZoom({
    currentPps: 100,
    deltaY: -100,
    pointerOffsetX: 200,
    currentScrollLeft: 300, // timeAtPointer = (300 + 200) / 100 = 5.0s
  });
  assert.ok(zoomed.nextPps > 100);
  const anchoredTime = (zoomed.nextScrollLeft + 200) / zoomed.nextPps;
  assert.ok(Math.abs(anchoredTime - 5.0) < 0.05);

  // Wheel numeric step supports normal, Shift (fine), and Alt (coarse)
  assert.equal(
    computeWheelNumericStep({ currentValue: 10, deltaY: -100, step: 1, min: 0, max: 100 }),
    11
  );
  assert.equal(
    computeWheelNumericStep({ currentValue: 10, deltaY: -100, step: 1, min: 0, max: 100, altKey: true }),
    15
  );
  assert.equal(
    computeWheelNumericStep({ currentValue: 10, deltaY: 100, step: 0.4, min: 0, max: 100, shiftKey: true }),
    9.9
  );
});

test('Weekly Homily package defines homily template, liturgical LUTs, and plugins cleanly', async () => {
  const { BUILTIN_TEMPLATES, INITIAL_MEDIA_ASSETS, INITIAL_PLUGINS, TEXT_PRESETS, TRANSITION_PRESETS } =
    await import('../data/presets');
  const { BUILTIN_LUTS } = await import('./lutParser');

  const homilyTpl = BUILTIN_TEMPLATES.find((t) => t.id === 'tpl-renungan-mingguan-4k');
  assert.ok(homilyTpl, 'Renungan Mingguan 4K template should exist');
  assert.equal(homilyTpl.category, 'homily');
  assert.equal(homilyTpl.slots.length, 4);

  // Verify instantiated project binds all 4 slots cleanly
  const hydrated = instantiateTemplateToProject(homilyTpl, INITIAL_MEDIA_ASSETS);
  const videoClips = hydrated.clips.filter((c) => c.type === 'video');
  assert.equal(videoClips.length, 4);
  assert.ok(videoClips.every((c) => Boolean(c.mediaId)), 'Every video slot should bind default media');

  // Verify contemplative transitions & liturgical text presets are registered
  assert.ok(TRANSITION_PRESETS.some((tr) => tr.id === 'soft-dissolve'));
  assert.ok(TRANSITION_PRESETS.some((tr) => tr.id === 'gentle-glow-fade'));
  assert.ok(TRANSITION_PRESETS.some((tr) => tr.id === 'punch-in-cut'));
  assert.ok(TEXT_PRESETS.some((tp) => tp.id === 'title-liturgy-weekly'));
  assert.ok(TEXT_PRESETS.some((tp) => tp.id === 'sub-scripture-quote'));
  assert.ok(TEXT_PRESETS.some((tp) => tp.id === 'lt-pastor-speaker'));
  assert.ok(TEXT_PRESETS.some((tp) => tp.id === 'promo-outro-homily'));

  // Verify liturgical LUTs apply measurable chromatic shifts
  assert.ok(BUILTIN_LUTS.some((l) => l.id === 'sacred-warm-cinema'));
  assert.ok(BUILTIN_LUTS.some((l) => l.id === 'church-tungsten-fix'));
  assert.ok(BUILTIN_LUTS.some((l) => l.id === 'hall-fluorescent-fix'));
  assert.ok(BUILTIN_LUTS.some((l) => l.id === 'liturgy-advent-purple'));
  assert.ok(BUILTIN_LUTS.some((l) => l.id === 'liturgy-easter-gold'));

  const tungstenFixed = applyColorGradeToPixel(
    180,
    160,
    120,
    {
      lutId: 'church-tungsten-fix',
      lutIntensity: 100,
      exposure: 0,
      contrast: 0,
      saturation: 0,
      temperature: 0,
      tint: 0,
      highlights: 0,
      shadows: 0,
      vignette: 0,
    },
    1
  );
  assert.ok(tungstenFixed[2] > 120 && tungstenFixed[0] < 180, 'Church tungsten fix should cool yellow cast');

  // Verify homily plugins exist
  assert.ok(INITIAL_PLUGINS.some((p) => p.id === 'plug-sacred-vignette'));
  assert.ok(INITIAL_PLUGINS.some((p) => p.id === 'plug-blur-pillar-fill'));
  assert.ok(INITIAL_PLUGINS.some((p) => p.id === 'plug-channel-watermark'));
});

test('audioEngine dB conversions, meter normalization, and formatting are accurate', () => {
  assert.equal(volumePercentToDb(100), 0);
  assert.equal(volumePercentToDb(0), -Infinity);
  assert.ok(Math.abs(volumePercentToDb(50) - -6.0) <= 0.1);
  assert.ok(Math.abs(volumePercentToDb(200) - 6.0) <= 0.1);

  assert.equal(linearToDb(0), -60);
  assert.equal(linearToDb(1), 0);
  assert.equal(linearToDb(4), 6); // clamped to +6 dB

  assert.equal(dbToMeterNorm(-60), 0);
  assert.equal(dbToMeterNorm(6), 1);
  assert.ok(dbToMeterNorm(-6) > 0.7 && dbToMeterNorm(-6) < 0.9);

  assert.equal(formatDb(-Infinity), '-∞ dB');
  assert.equal(formatDb(-60), '-∞ dB');
  assert.equal(formatDb(0), '0.0 dB');
  assert.equal(formatDb(3.5), '+3.5 dB');
  assert.equal(formatDb(-12.4), '-12.4 dB');
});

test('computeAudioFadeGain produces smooth cosine ramps and clamps overlapping fades', () => {
  assert.equal(computeAudioFadeGain(0, 10, 2, 2), 0);
  assert.ok(Math.abs(computeAudioFadeGain(1, 10, 2, 2) - 0.5) < 0.001);
  assert.equal(computeAudioFadeGain(5, 10, 2, 2), 1);
  assert.ok(Math.abs(computeAudioFadeGain(9, 10, 2, 2) - 0.5) < 0.001);
  assert.equal(computeAudioFadeGain(10, 10, 2, 2), 0);

  // Overlapping fades (fadeIn=6 + fadeOut=6 > duration=4) should scale proportionally to 2s each
  const midOverlap = computeAudioFadeGain(2, 4, 6, 6);
  assert.equal(midOverlap, 1);
  assert.ok(computeAudioFadeGain(1, 4, 6, 6) > 0.45 && computeAudioFadeGain(1, 4, 6, 6) < 0.55);
});

test('isTrackAudible enforces standard NLE Mute and Solo precedence rules', () => {
  const a1: Track = { id: 'a1', code: 'A1', nameId: 'Narasi', nameEn: 'Voice', type: 'audio', visible: true, locked: false, muted: false, solo: false };
  const a2: Track = { id: 'a2', code: 'A2', nameId: 'Musik', nameEn: 'Music', type: 'audio', visible: true, locked: false, muted: false, solo: false };
  const v1: Track = { id: 'v1', code: 'V1', nameId: 'Video', nameEn: 'Video', type: 'video', visible: true, locked: false };

  // Non-audio track is never audio-audible
  assert.equal(isTrackAudible(v1, [v1, a1, a2]), false);
  // Default: both audible
  assert.equal(isTrackAudible(a1, [a1, a2]), true);
  assert.equal(isTrackAudible(a2, [a1, a2]), true);

  // Mute A2 only
  const a2Muted = { ...a2, muted: true };
  assert.equal(isTrackAudible(a1, [a1, a2Muted]), true);
  assert.equal(isTrackAudible(a2Muted, [a1, a2Muted]), false);

  // Solo A1 silences A2 even if A2 is unmuted
  const a1Solo = { ...a1, solo: true };
  assert.equal(isTrackAudible(a1Solo, [a1Solo, a2]), true);
  assert.equal(isTrackAudible(a2, [a1Solo, a2]), false);

  // Muted + Soloed track stays muted
  const a1SoloMuted = { ...a1, solo: true, muted: true };
  assert.equal(isTrackAudible(a1SoloMuted, [a1SoloMuted, a2]), false);
  assert.equal(isTrackAudible(a2, [a1SoloMuted, a2]), false);
});

test('evaluateActiveAudioClipsAtTime applies auto-ducking on A2 only when audible A1 voice is active', () => {
  const tracks: Track[] = [
    { id: 'track-a1', code: 'A1', nameId: 'Narasi', nameEn: 'Voice', type: 'audio', visible: true, locked: false, muted: false, solo: false, gain: 1 },
    { id: 'track-a2', code: 'A2', nameId: 'Musik', nameEn: 'Music', type: 'audio', visible: true, locked: false, muted: false, solo: false, gain: 1 },
  ];
  const voiceClip: Clip = {
    ...sampleClip,
    id: 'voice-1',
    trackId: 'track-a1',
    type: 'audio',
    mediaId: 'audio-narration-sample',
    startTime: 2,
    duration: 4,
    audio: { volume: 100, muted: false, pan: 0, fadeIn: 0, fadeOut: 0, ducking: 0 },
  };
  const musicClip: Clip = {
    ...sampleClip,
    id: 'music-1',
    trackId: 'track-a2',
    type: 'audio',
    mediaId: 'audio-piano-reflection',
    startTime: 0,
    duration: 10,
    audio: { volume: 100, muted: false, pan: 0, fadeIn: 0, fadeOut: 0, ducking: 50 },
  };

  // At t=1.0 (before voice), music is NOT ducked (gain = 1.0)
  const beforeVoice = evaluateActiveAudioClipsAtTime(tracks, [voiceClip, musicClip], 1.0);
  assert.equal(beforeVoice.length, 1);
  assert.equal(beforeVoice[0].ducked, false);
  assert.equal(beforeVoice[0].effectiveGain, 1.0);

  // At t=3.0 (during voice), music IS ducked by 50% (gain = 0.5)
  const duringVoice = evaluateActiveAudioClipsAtTime(tracks, [voiceClip, musicClip], 3.0);
  assert.equal(duringVoice.length, 2);
  const evalMusic = duringVoice.find((item) => item.clip.id === 'music-1');
  assert.ok(evalMusic);
  assert.equal(evalMusic.ducked, true);
  assert.ok(Math.abs(evalMusic.effectiveGain - 0.5) < 0.001);

  // When A1 track is muted, music recovers full gain (no ducking)
  const mutedTracks = [{ ...tracks[0], muted: true }, tracks[1]];
  const withMutedVoice = evaluateActiveAudioClipsAtTime(mutedTracks, [voiceClip, musicClip], 3.0);
  assert.equal(withMutedVoice.length, 1);
  assert.equal(withMutedVoice[0].ducked, false);
  assert.equal(withMutedVoice[0].effectiveGain, 1.0);
});

test('splitClipAtTime preserves audio fades cleanly at outer edges and zeroes interior cut fades', () => {
  const audioClip: Clip = {
    ...sampleClip,
    id: 'aud-1',
    trackId: 'track-a2',
    type: 'audio',
    startTime: 0,
    duration: 6.0,
    audio: { volume: 80, muted: false, pan: -25, fadeIn: 1.5, fadeOut: 2.0, ducking: 30 },
  };
  const split = splitClipAtTime([audioClip], 'aud-1', 1.0);
  assert.equal(split.length, 2);
  // First segment: duration 1.0s -> fadeIn clamped to <= 1.0, fadeOut zeroed at cut point
  assert.equal(split[0].audio?.fadeIn, 1.0);
  assert.equal(split[0].audio?.fadeOut, 0);
  assert.equal(split[0].audio?.pan, -25);
  // Second segment: duration 5.0s -> fadeIn zeroed at cut point, fadeOut preserved at 2.0
  assert.equal(split[1].audio?.fadeIn, 0);
  assert.equal(split[1].audio?.fadeOut, 2.0);
  assert.equal(split[1].audio?.volume, 80);
});

test('waveform extraction and stereo meter panning behave deterministically', () => {
  // Waveform peaks from raw PCM samples
  const pcm = new Float32Array(256);
  for (let i = 0; i < 128; i++) pcm[i] = 0.25;
  for (let i = 128; i < 256; i++) pcm[i] = 1.0;
  const peaks = extractWaveformPeaksFromSamples(pcm, 16);
  assert.equal(peaks.length, 16);
  assert.ok(peaks[12] > peaks[2], 'Louder half of PCM buffer must produce taller peak bars');

  const synthPeaks = generateSyntheticWaveformPeaks('piano-reflection', 20, 64);
  assert.equal(synthPeaks.length, 64);
  assert.ok(synthPeaks.every((v) => v >= 0.05 && v <= 0.98));

  // Stereo meter panning & master mute
  const tracks: Track[] = [
    { id: 'track-a2', code: 'A2', nameId: 'Musik', nameEn: 'Music', type: 'audio', visible: true, locked: false, muted: false, solo: false, gain: 1 },
  ];
  const asset: MediaAsset = {
    id: 'aud-asset',
    name: 'Test.wav',
    kind: 'audio',
    url: '',
    width: 0,
    height: 0,
    duration: 10,
    fps: 0,
    codec: 'PCM',
    waveformPeaks: new Array<number>(32).fill(0.8),
  };
  const mediaMap = new Map([[asset.id, asset]]);

  const pannedLeftClip: Clip = {
    ...sampleClip,
    id: 'left-clip',
    trackId: 'track-a2',
    type: 'audio',
    mediaId: asset.id,
    startTime: 0,
    duration: 10,
    audio: { volume: 100, muted: false, pan: -100, fadeIn: 0, fadeOut: 0, ducking: 0 },
  };
  const activeLeft = evaluateActiveAudioClipsAtTime(tracks, [pannedLeftClip], 2.0);
  const meterLeft = computeDeterministicStereoMeter(activeLeft, mediaMap, 1, false);
  assert.ok(meterLeft.leftDb > meterLeft.rightDb + 20, 'Hard-left pan should drive L much higher than R');

  const meterMuted = computeDeterministicStereoMeter(activeLeft, mediaMap, 1, true);
  assert.equal(meterMuted.leftNorm, 0);
  assert.equal(meterMuted.rightNorm, 0);
  assert.equal(meterMuted.leftDb, -60);
});

test('classifyDroppedFile recognizes audio formats and presets hydrate default audio tracks/clips', async () => {
  assert.equal(classifyDroppedFile('bgm.mp3', 'audio/mpeg'), 'audio');
  assert.equal(classifyDroppedFile('voice.wav', 'audio/wav'), 'audio');
  assert.equal(classifyDroppedFile('podcast.m4a'), 'audio');
  assert.equal(classifyDroppedFile('master.flac'), 'audio');
  assert.equal(classifyDroppedFile('loop.ogg', 'audio/ogg'), 'audio');

  const { BUILTIN_TEMPLATES, DEFAULT_TRACKS, INITIAL_MEDIA_ASSETS } = await import('../data/presets');
  assert.ok(DEFAULT_TRACKS.some((tr) => tr.code === 'A1' && tr.type === 'audio'));
  assert.ok(DEFAULT_TRACKS.some((tr) => tr.code === 'A2' && tr.type === 'audio'));

  const audioAssets = INITIAL_MEDIA_ASSETS.filter((m) => m.kind === 'audio');
  assert.ok(audioAssets.length >= 4, 'Should ship at least 4 built-in studio audio stems');
  assert.ok(audioAssets.every((m) => Array.isArray(m.waveformPeaks) && m.waveformPeaks.length > 0));

  const hydrated = instantiateTemplateToProject(BUILTIN_TEMPLATES[0], INITIAL_MEDIA_ASSETS);
  const audioClips = hydrated.clips.filter((c) => c.type === 'audio');
  assert.ok(audioClips.length >= 1, 'Default Renungan Mingguan template should include a background music clip');
});

// ============================================================================
// Stage 2: Standard NLE Timeline Operations Tests
// ============================================================================

test('rippleDeleteClips closes gaps on affected tracks while protecting locked tracks', () => {
  const c1: Clip = { ...sampleClip, id: 'v1-a', trackId: 'track-v1', startTime: 0, duration: 3 };
  const c2: Clip = { ...sampleClip, id: 'v1-b', trackId: 'track-v1', startTime: 3, duration: 4 };
  const c3: Clip = { ...sampleClip, id: 'v1-c', trackId: 'track-v1', startTime: 7, duration: 5 };
  const t1: Clip = { ...sampleClip, id: 't1-a', trackId: 'track-t1', type: 'text', startTime: 2, duration: 3 };
  const t2: Clip = { ...sampleClip, id: 't1-b', trackId: 'track-t1', type: 'text', startTime: 6, duration: 2 };

  // Single ripple delete of middle clip v1-b: v1-c shifts from 7s to 3s; unaffected track-t1 stays untouched
  const afterSingle = rippleDeleteClips([c1, c2, c3, t1, t2], ['v1-b']);
  assert.equal(afterSingle.length, 4);
  assert.equal(afterSingle.find((c) => c.id === 'v1-a')?.startTime, 0);
  assert.equal(afterSingle.find((c) => c.id === 'v1-c')?.startTime, 3);
  assert.equal(afterSingle.find((c) => c.id === 't1-b')?.startTime, 6);

  // Multi-select ripple delete across two tracks (v1-a + v1-b + t1-a)
  const afterMulti = rippleDeleteClips([c1, c2, c3, t1, t2], ['v1-a', 'v1-b', 't1-a']);
  assert.equal(afterMulti.length, 2);
  assert.equal(afterMulti.find((c) => c.id === 'v1-c')?.startTime, 0);
  assert.equal(afterMulti.find((c) => c.id === 't1-b')?.startTime, 3);

  // Locked track must be completely protected from deletion and shifting
  const afterLocked = rippleDeleteClips([c1, c2, c3], ['v1-b'], new Set(['track-v1']));
  assert.equal(afterLocked.length, 3);
  assert.equal(afterLocked.find((c) => c.id === 'v1-c')?.startTime, 7);
});

test('copyClipsToClipboard and pasteClipsAtTime preserve relative offsets, deep-clone safely, and handle locked tracks', () => {
  const tracks: Track[] = [
    { id: 'track-t1', code: 'T1', nameId: 'Teks', nameEn: 'Text', type: 'text', visible: true, locked: false },
    { id: 'track-v2', code: 'V2', nameId: 'Video 2', nameEn: 'Video 2', type: 'video', visible: true, locked: false },
    { id: 'track-v1', code: 'V1', nameId: 'Video 1', nameEn: 'Video 1', type: 'video', visible: true, locked: false },
  ];
  const vClip: Clip = { ...sampleClip, id: 'orig-v1', trackId: 'track-v1', startTime: 2.0, duration: 3.0 };
  const tClip: Clip = {
    ...sampleClip,
    id: 'orig-t1',
    trackId: 'track-t1',
    type: 'text',
    slotId: undefined,
    startTime: 3.5,
    duration: 2.0,
  };

  const clipboard = copyClipsToClipboard([vClip, tClip], ['orig-v1', 'orig-t1']);
  assert.equal(clipboard.length, 2);

  // Deep clone isolation: mutating clipboard transform must not alter original clip
  clipboard[0].transform.scale = 180;
  assert.equal(vClip.transform.scale, 100);

  // Paste at t = 10.0 preserves +1.5s relative offset, generates unique IDs, and strips slotId
  const { clips: afterPaste, pastedIds } = pasteClipsAtTime([vClip, tClip], clipboard, 10.0, tracks, 777);
  assert.equal(pastedIds.length, 2);
  assert.equal(afterPaste.length, 4);
  const pastedV = afterPaste.find((c) => c.id === pastedIds[0]);
  const pastedT = afterPaste.find((c) => c.id === pastedIds[1]);
  assert.ok(pastedV && pastedT);
  assert.equal(pastedV.startTime, 10.0);
  assert.equal(pastedT.startTime, 11.5);
  assert.equal(pastedV.slotId, undefined);
  assert.notEqual(pastedV.id, vClip.id);

  // If original track V1 is locked, paste falls back to unlocked V2
  const lockedTracks = tracks.map((t) => (t.id === 'track-v1' ? { ...t, locked: true } : t));
  const fallbackPaste = pasteClipsAtTime([vClip], [clipboard[0]], 8.0, lockedTracks, 888);
  const movedToV2 = fallbackPaste.clips.find((c) => c.id === fallbackPaste.pastedIds[0]);
  assert.equal(movedToV2?.trackId, 'track-v2');
});

test('moveClipsByDelta moves multi-selected clips in lockstep, clamps at t=0, and skips locked tracks', () => {
  const c1: Clip = { ...sampleClip, id: 'm1', trackId: 'track-v1', startTime: 2.0, duration: 2 };
  const c2: Clip = { ...sampleClip, id: 'm2', trackId: 'track-v1', startTime: 5.5, duration: 2 };
  const lockedClip: Clip = { ...sampleClip, id: 'm3', trackId: 'track-t1', type: 'text', startTime: 3.0, duration: 2 };

  // Positive delta moves unlocked selected clips together while keeping locked clip fixed
  const shiftedRight = moveClipsByDelta([c1, c2, lockedClip], ['m1', 'm2', 'm3'], 1.25, new Set(['track-t1']));
  assert.equal(shiftedRight.find((c) => c.id === 'm1')?.startTime, 3.25);
  assert.equal(shiftedRight.find((c) => c.id === 'm2')?.startTime, 6.75);
  assert.equal(shiftedRight.find((c) => c.id === 'm3')?.startTime, 3.0);

  // Negative delta past 0 clamps at minStart (-2.0s) so exact 3.5s spacing between m1 and m2 is preserved
  const clampedLeft = moveClipsByDelta([c1, c2], ['m1', 'm2'], -10.0);
  assert.equal(clampedLeft.find((c) => c.id === 'm1')?.startTime, 0);
  assert.equal(clampedLeft.find((c) => c.id === 'm2')?.startTime, 3.5);
});

test('addDynamicTrack numbers and inserts Video, Text, and Audio tracks in proper NLE stack order', async () => {
  const { DEFAULT_TRACKS } = await import('../data/presets');
  const step1 = addDynamicTrack(DEFAULT_TRACKS, 'video');
  assert.equal(step1.newTrack.code, 'V3');
  const v3Idx = step1.tracks.findIndex((t) => t.code === 'V3');
  const v2Idx = step1.tracks.findIndex((t) => t.code === 'V2');
  assert.equal(v3Idx, v2Idx - 1, 'V3 should sit immediately above V2');

  const step2 = addDynamicTrack(step1.tracks, 'text');
  assert.equal(step2.newTrack.code, 'T3');
  assert.equal(step2.tracks[0].code, 'T3', 'T3 should sit at the top of the text stack');

  const step3 = addDynamicTrack(step2.tracks, 'audio');
  assert.equal(step3.newTrack.code, 'A3');
  assert.equal(step3.tracks[step3.tracks.length - 1].code, 'A3', 'A3 should append at the bottom of the audio stack');
  assert.equal(step3.newTrack.gain, 1);
  assert.equal(step3.newTrack.muted, false);
});

test('removeDynamicTrack removes track and its clips, and prevents removing the last remaining video track', () => {
  const tracks: Track[] = [
    { id: 'track-t1', code: 'T1', nameId: 'Teks', nameEn: 'Text', type: 'text', visible: true, locked: false },
    { id: 'track-v2', code: 'V2', nameId: 'Video 2', nameEn: 'Video 2', type: 'video', visible: true, locked: false },
    { id: 'track-v1', code: 'V1', nameId: 'Video 1', nameEn: 'Video 1', type: 'video', visible: true, locked: false },
  ];
  const clips: Clip[] = [
    { ...sampleClip, id: 'c-v1', trackId: 'track-v1' },
    { ...sampleClip, id: 'c-v2', trackId: 'track-v2' },
    { ...sampleClip, id: 'c-t1', trackId: 'track-t1', type: 'text' },
  ];

  // Removing V2 is allowed and removes c-v2
  assert.equal(canRemoveTrack(tracks, 'track-v2'), true);
  const removedV2 = removeDynamicTrack(tracks, clips, 'track-v2');
  assert.equal(removedV2.removed, true);
  assert.equal(removedV2.tracks.length, 2);
  assert.equal(removedV2.clips.some((c) => c.trackId === 'track-v2'), false);

  // Removing the last remaining video track V1 must be blocked
  assert.equal(canRemoveTrack(removedV2.tracks, 'track-v1'), false);
  const blockedV1 = removeDynamicTrack(removedV2.tracks, removedV2.clips, 'track-v1');
  assert.equal(blockedV1.removed, false);
  assert.equal(blockedV1.tracks.length, 2);
  assert.equal(blockedV1.clips.length, 2);
});

test('timeline marker helpers add, deduplicate, sort, remove, and navigate adjacent markers accurately', () => {
  let markers = addOrUpdateMarker([], 6.5, 'Chorus');
  markers = addOrUpdateMarker(markers, 2.0, 'Intro', 'teal');
  markers = addOrUpdateMarker(markers, 10.0, 'Outro', 'rose');
  assert.deepEqual(
    markers.map((m) => m.time),
    [2.0, 6.5, 10.0]
  );

  // Adding within 0.05s updates existing marker rather than duplicating
  markers = addOrUpdateMarker(markers, 6.52, 'Chorus Updated', 'sky');
  assert.equal(markers.length, 3);
  assert.equal(markers[1].label, 'Chorus Updated');
  assert.equal(markers[1].color, 'sky');

  // Adjacent navigation
  assert.equal(findAdjacentMarkerTime(markers, 0, 'next'), 2.0);
  assert.equal(findAdjacentMarkerTime(markers, 2.0, 'next'), 6.5);
  assert.equal(findAdjacentMarkerTime(markers, 10.0, 'next'), null);
  assert.equal(findAdjacentMarkerTime(markers, 10.0, 'prev'), 6.5);
  assert.equal(findAdjacentMarkerTime(markers, 2.0, 'prev'), null);

  // Remove
  markers = removeMarker(markers, markers[1].id);
  assert.deepEqual(
    markers.map((m) => m.time),
    [2.0, 10.0]
  );
});

test('setInOutPoint enforces valid In < Out ordering and supports clearing range', () => {
  let range = setInOutPoint({ inTime: null, outTime: null }, 'in', 2.0);
  assert.deepEqual(range, { inTime: 2.0, outTime: null });

  range = setInOutPoint(range, 'out', 7.5);
  assert.deepEqual(range, { inTime: 2.0, outTime: 7.5 });

  // Setting In >= current Out automatically clears Out
  const shiftedIn = setInOutPoint(range, 'in', 8.0);
  assert.deepEqual(shiftedIn, { inTime: 8.0, outTime: null });

  // Setting Out <= current In automatically clears In
  const shiftedOut = setInOutPoint(range, 'out', 1.5);
  assert.deepEqual(shiftedOut, { inTime: null, outTime: 1.5 });

  // Clear resets both to null
  assert.deepEqual(setInOutPoint(range, 'clear'), { inTime: null, outTime: null });
});

test('.rcproj serialization round-trip preserves Stage 2 markers and In/Out range', () => {
  const projectWithStage2: ProjectDocument = {
    ...sampleProject,
    markers: [
      { id: 'mk_1', time: 1.5, label: 'M1', color: 'amber' },
      { id: 'mk_2', time: 3.25, label: 'M2', color: 'teal' },
    ],
    inOutRange: { inTime: 0.5, outTime: 3.5 },
  };
  const serialized = serializeProjectFile(projectWithStage2);
  const parsed = parseProjectFile(serialized);
  assert.deepEqual(parsed.markers, projectWithStage2.markers);
  assert.deepEqual(parsed.inOutRange, projectWithStage2.inOutRange);
});

// ============================================================================
// Stage 3: Keyframe Animation, Edge Crop, Blend Mode & Subtitles (.srt / .vtt)
// ============================================================================

test('evaluateTransformAtLocalTime interpolates keyframes with easing, clamps edges, and preserves flip flags', () => {
  const base = {
    x: 0,
    y: 0,
    scale: 100,
    rotation: 0,
    opacity: 100,
    flipH: true,
    flipV: false,
  };

  assert.deepEqual(evaluateTransformAtLocalTime(base, undefined, 1.5), base);
  assert.deepEqual(evaluateTransformAtLocalTime(base, [], 1.5), base);

  const kfs: TransformKeyframe[] = [
    { id: 'kf1', time: 1.0, x: 0, y: 0, scale: 100, rotation: 0, opacity: 100, easing: 'linear' },
    { id: 'kf2', time: 3.0, x: 200, y: -100, scale: 140, rotation: 20, opacity: 50, easing: 'linear' },
  ];

  const before = evaluateTransformAtLocalTime(base, kfs, 0.2);
  assert.equal(before.scale, 100);
  assert.equal(before.x, 0);
  assert.equal(before.flipH, true);

  const mid = evaluateTransformAtLocalTime(base, kfs, 2.0);
  assert.equal(mid.x, 100);
  assert.equal(mid.y, -50);
  assert.equal(mid.scale, 120);
  assert.equal(mid.rotation, 10);
  assert.equal(mid.opacity, 75);
  assert.equal(mid.flipH, true);

  const after = evaluateTransformAtLocalTime(base, kfs, 5.0);
  assert.equal(after.scale, 140);
  assert.equal(after.x, 200);
  assert.equal(after.opacity, 50);
});

test('upsertKeyframe, hasKeyframeAtTime, removeKeyframeAtTime, and findAdjacentKeyframeTime manage keyframes reliably', () => {
  let kfs = upsertKeyframe(
    undefined,
    2.5,
    { x: 50, y: 0, scale: 130, rotation: 0, opacity: 100 },
    'ease-in-out',
    4.0
  );
  kfs = upsertKeyframe(
    kfs,
    0.5,
    { x: 0, y: 0, scale: 100, rotation: 0, opacity: 100 },
    'ease-in-out',
    4.0
  );

  assert.deepEqual(
    kfs.map((k) => k.time),
    [0.5, 2.5]
  );

  kfs = upsertKeyframe(
    kfs,
    2.51,
    { x: 80, y: 10, scale: 145, rotation: 5, opacity: 90 },
    'ease-in-out',
    4.0
  );
  assert.equal(kfs.length, 2);
  assert.equal(kfs[1].scale, 145);
  assert.ok(hasKeyframeAtTime(kfs, 2.5));
  assert.equal(hasKeyframeAtTime(kfs, 1.5), null);

  assert.equal(findAdjacentKeyframeTime(kfs, 0.5, 'next'), 2.5);
  assert.equal(findAdjacentKeyframeTime(kfs, 2.5, 'next'), null);
  assert.equal(findAdjacentKeyframeTime(kfs, 2.5, 'prev'), 0.5);
  assert.equal(findAdjacentKeyframeTime(kfs, 0.5, 'prev'), null);

  const afterRemove = removeKeyframeAtTime(kfs, 0.5);
  assert.equal(afterRemove.length, 1);
  assert.equal(afterRemove[0].time, 2.5);
});

test('splitClipAtTime splits keyframes across halves and cloneClipDeep isolates crop and keyframes', () => {
  const animatedClip: Clip = {
    ...sampleClip,
    id: 'kf-clip',
    startTime: 1.0,
    duration: 4.0,
    blendMode: 'screen',
    crop: { top: 10, right: 5, bottom: 10, left: 5 },
    keyframes: [
      { id: 'k1', time: 0.5, x: 0, y: 0, scale: 100, rotation: 0, opacity: 100, easing: 'linear' },
      { id: 'k2', time: 2.0, x: 40, y: 0, scale: 115, rotation: 0, opacity: 100, easing: 'linear' },
      { id: 'k3', time: 3.5, x: 80, y: 0, scale: 130, rotation: 0, opacity: 100, easing: 'linear' },
    ],
  };

  const cloned = cloneClipDeep(animatedClip);
  cloned.crop!.top = 25;
  cloned.keyframes![0].scale = 200;
  assert.equal(animatedClip.crop!.top, 10);
  assert.equal(animatedClip.keyframes![0].scale, 100);

  const parts = splitClipAtTime([animatedClip], 'kf-clip', 3.0);
  assert.equal(parts.length, 2);
  assert.deepEqual(
    parts[0].keyframes?.map((k) => k.time),
    [0.5, 2.0]
  );
  assert.deepEqual(
    parts[1].keyframes?.map((k) => k.time),
    [0, 1.5]
  );
  assert.equal(parts[1].blendMode, 'screen');
  assert.deepEqual(parts[1].crop, { top: 10, right: 5, bottom: 10, left: 5 });
});

test('blendModeToCanvasOp maps all blend modes safely and normalizeCrop clamps bounds to 0..45%', () => {
  assert.equal(blendModeToCanvasOp(undefined), 'source-over');
  assert.equal(blendModeToCanvasOp('normal'), 'source-over');
  assert.equal(blendModeToCanvasOp('multiply'), 'multiply');
  assert.equal(blendModeToCanvasOp('screen'), 'screen');
  assert.equal(blendModeToCanvasOp('overlay'), 'overlay');
  assert.equal(blendModeToCanvasOp('darken'), 'darken');
  assert.equal(blendModeToCanvasOp('lighten'), 'lighten');
  assert.equal(blendModeToCanvasOp('soft-light'), 'soft-light');
  assert.equal(blendModeToCanvasOp('difference'), 'difference');

  const clamped = normalizeCrop({ top: -10, right: 80, bottom: 12.34, left: 25 });
  assert.deepEqual(clamped, { top: 0, right: 45, bottom: 12.3, left: 25 });
  assert.equal(hasActiveCrop(clamped), true);
  assert.equal(hasActiveCrop({ top: 0, right: 0, bottom: 0, left: 0 }), false);
});

test('parseSubtitleFile parses multi-cue .srt files with BOM, comma ms, multi-line text, and strips HTML tags', () => {
  const srt = `\uFEFF1
00:00:00,500 --> 00:00:02,750
<i>Selamat datang di RustCut</i>
Editor Video 4K

2
00:00:03,000 --> 00:00:05,250
<b>Bab Pertama</b>
`;
  const cues = parseSubtitleFile(srt);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].startTime, 0.5);
  assert.equal(cues[0].endTime, 2.75);
  assert.equal(cues[0].text, 'Selamat datang di RustCut\nEditor Video 4K');
  assert.equal(cues[1].startTime, 3.0);
  assert.equal(cues[1].endTime, 5.25);
  assert.equal(cues[1].text, 'Bab Pertama');
});

test('parseSubtitleFile parses WebVTT (.vtt) with header, NOTE block, short MM:SS.mmm, and cue settings', () => {
  const vtt = `WEBVTT

NOTE This comment block should be ignored

intro-cue
00:01.200 --> 00:03.800 align:center line:88%
Cahaya pagi menyapa.

00:00:04.500 --> 00:00:07.000
<c.highlight>Langkah baru dimulai.</c>
`;
  const cues = parseSubtitleFile(vtt);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].startTime, 1.2);
  assert.equal(cues[0].endTime, 3.8);
  assert.equal(cues[0].text, 'Cahaya pagi menyapa.');
  assert.equal(cues[1].startTime, 4.5);
  assert.equal(cues[1].endTime, 7.0);
  assert.equal(cues[1].text, 'Langkah baru dimulai.');
});

test('subtitleCuesToTextClips, serializeClipsToSrt, and serializeClipsToVtt round-trip cleanly', () => {
  assert.equal(formatSrtTimestamp(3661.25), '01:01:01,250');
  assert.equal(formatVttTimestamp(65.5), '00:01:05.500');

  const sourceCues = [
    { startTime: 0.5, endTime: 2.5, text: 'Baris pertama\nSubbaris kedua' },
    { startTime: 3.0, endTime: 5.5, text: 'Penutup' },
  ];
  const clips = subtitleCuesToTextClips(sourceCues, 'track-t1', undefined, 900);
  assert.equal(clips.length, 2);
  assert.equal(clips[0].trackId, 'track-t1');
  assert.equal(clips[0].text?.content, 'Baris pertama');
  assert.equal(clips[0].text?.subContent, 'Subbaris kedua');

  const srtOut = serializeClipsToSrt(clips);
  const vttOut = serializeClipsToVtt(clips);
  assert.ok(srtOut.includes('00:00:00,500 --> 00:00:02,500'));
  assert.ok(vttOut.startsWith('WEBVTT\n\n'));
  assert.ok(vttOut.includes('00:00:03.000 --> 00:00:05.500'));

  const reparsedFromSrt = parseSubtitleFile(srtOut);
  const reparsedFromVtt = parseSubtitleFile(vttOut);
  assert.deepEqual(reparsedFromSrt, sourceCues);
  assert.deepEqual(reparsedFromVtt, sourceCues);
});

test('classifyDroppedFile recognizes .srt and .vtt subtitle files', () => {
  assert.equal(classifyDroppedFile('captions_id.srt'), 'subtitle');
  assert.equal(classifyDroppedFile('HOMILY.VTT', 'text/vtt'), 'subtitle');
});

test('.rcproj serialization round-trip preserves Stage 3 crop, blendMode, and keyframes', () => {
  const stage3Clip: Clip = {
    ...sampleClip,
    blendMode: 'overlay',
    crop: { top: 8, right: 12, bottom: 8, left: 12 },
    keyframes: [
      { id: 'kf_0', time: 0.25, x: 0, y: 0, scale: 100, rotation: 0, opacity: 100, easing: 'ease-in-out' },
      { id: 'kf_1', time: 2.5, x: 24, y: -12, scale: 125, rotation: 4, opacity: 90, easing: 'ease-in-out' },
    ],
  };
  const doc: ProjectDocument = { ...sampleProject, clips: [stage3Clip] };
  const parsed = parseProjectFile(serializeProjectFile(doc));
  assert.equal(parsed.clips[0].blendMode, 'overlay');
  assert.deepEqual(parsed.clips[0].crop, stage3Clip.crop);
  assert.deepEqual(parsed.clips[0].keyframes, stage3Clip.keyframes);
});

// ──────────────────────────────────────────────────────────────────────────────
// Stage 4: Nested / Linked Project (Live Link) Tests
// ──────────────────────────────────────────────────────────────────────────────

test('wouldCreateProjectCycle blocks self-link, direct 2-cycle, indirect 3-cycle, and permits valid DAGs', () => {
  const projD: ProjectDocument = { ...sampleProject, id: 'proj_D', name: 'D', clips: [] };
  const projC: ProjectDocument = {
    ...sampleProject,
    id: 'proj_C',
    name: 'C',
    clips: [createNestedProjectClip(projD, 'track-v1', 0, 1)],
  };
  const projB: ProjectDocument = {
    ...sampleProject,
    id: 'proj_B',
    name: 'B',
    clips: [createNestedProjectClip(projC, 'track-v1', 0, 2)],
  };
  const projA: ProjectDocument = {
    ...sampleProject,
    id: 'proj_A',
    name: 'A',
    clips: [createNestedProjectClip(projB, 'track-v1', 0, 3)],
  };

  const map = new Map<string, ProjectDocument>([
    [projA.id, projA],
    [projB.id, projB],
    [projC.id, projC],
    [projD.id, projD],
  ]);

  // Self-link A -> A
  assert.equal(wouldCreateProjectCycle('proj_A', 'proj_A', map), true);
  // Direct 2-cycle B -> A (since A -> B)
  assert.equal(wouldCreateProjectCycle('proj_B', 'proj_A', map), true);
  // Indirect 3-cycle C -> A (since A -> B -> C)
  assert.equal(wouldCreateProjectCycle('proj_C', 'proj_A', map), true);
  // Indirect 4-cycle D -> A (since A -> B -> C -> D)
  assert.equal(wouldCreateProjectCycle('proj_D', 'proj_A', map), true);
  // Valid acyclic diamond: A -> D is completely safe
  assert.equal(wouldCreateProjectCycle('proj_A', 'proj_D', map), false);
  assert.equal(wouldCreateProjectCycle('proj_B', 'proj_D', map), false);
});

test('createNestedProjectClip and resolveLinkedProject prefer live library over portable snapshot', () => {
  const stage1 = createSeedStage1Project();
  const nestedClip = createNestedProjectClip(stage1, 'track-v1', 1.5, 42);

  assert.equal(nestedClip.linkedProjectId, stage1.id);
  assert.equal(nestedClip.linkedProjectName, stage1.name);
  assert.equal(nestedClip.duration, 8);
  assert.equal(nestedClip.linkedSourceDuration, 8);
  assert.equal(nestedClip.linkedAudioGain, 100);
  assert.equal(nestedClip.linkedAudioMuted, false);
  assert.ok(nestedClip.linkedProjectSnapshot);

  // Without library map, resolves portable snapshot fallback
  const fallback = resolveLinkedProject(nestedClip, new Map());
  assert.ok(fallback);
  assert.equal(fallback.name, stage1.name);

  // With updated live version in library map, live version takes precedence
  const updatedStage1: ProjectDocument = { ...stage1, name: 'Tahap 1 · Revisi Final' };
  const liveMap = new Map([[updatedStage1.id, updatedStage1]]);
  const resolved = resolveLinkedProject(nestedClip, liveMap);
  assert.ok(resolved);
  assert.equal(resolved.name, 'Tahap 1 · Revisi Final');
});

test('stripNestedSnapshots strips embedded child snapshots to prevent exponential JSON growth', () => {
  const level0 = createSeedStage1Project();
  const level1: ProjectDocument = {
    ...sampleProject,
    id: 'proj_level1',
    name: 'Level 1',
    clips: [createNestedProjectClip(level0, 'track-v1', 0, 100)],
  };
  assert.ok(level1.clips[0].linkedProjectSnapshot);

  const stripped = stripNestedSnapshots(level1);
  assert.equal(stripped.clips[0].linkedProjectId, level0.id);
  assert.equal(stripped.clips[0].linkedProjectSnapshot, undefined);
});

test('syncProjectLinkedClips auto-grows untrimmed clips, preserves user trim, and clamps on shrink', () => {
  const stage1 = createSeedStage1Project(); // 8.0s total
  const untrimmedNested = createNestedProjectClip(stage1, 'track-v1', 0, 10);
  const manuallyTrimmedNested: Clip = {
    ...createNestedProjectClip(stage1, 'track-v1', 10, 11),
    trimIn: 1.0,
    duration: 4.5, // intentionally trimmed shorter than 7.0s playable
  };

  const stage2: ProjectDocument = {
    ...sampleProject,
    id: 'proj_stage2',
    name: 'Stage 2',
    clips: [untrimmedNested, manuallyTrimmedNested],
  };

  // Stage 1 grows from 8.0s -> 11.0s and gets renamed
  const grownStage1: ProjectDocument = {
    ...stage1,
    name: 'Tahap 1 · Diperpanjang',
    clips: stage1.clips.map((c) => (c.id === 's1_v1_take2' ? { ...c, duration: 7.0 } : c)),
  };
  const syncedGrown = syncProjectLinkedClips(stage2, new Map([[grownStage1.id, grownStage1]]));

  assert.equal(syncedGrown.clips[0].name, 'Tahap 1 · Diperpanjang');
  assert.equal(syncedGrown.clips[0].duration, 11); // auto-grew because untrimmed
  assert.equal(syncedGrown.clips[0].linkedSourceDuration, 11);

  assert.equal(syncedGrown.clips[1].duration, 4.5); // preserved intentional manual trim
  assert.equal(syncedGrown.clips[1].linkedSourceDuration, 11);

  // Force-sync restores trimmed clip to full remaining playable duration (11 - 1 = 10s)
  const forceSynced = syncProjectLinkedClips(
    syncedGrown,
    new Map([[grownStage1.id, grownStage1]]),
    manuallyTrimmedNested.id
  );
  assert.equal(forceSynced.clips[1].duration, 10);

  // Stage 1 shrinks down to 3.0s -> manually trimmed clip (trimIn=1, duration=4.5) must clamp to 2.0s
  const shrunkStage1: ProjectDocument = {
    ...stage1,
    clips: [
      {
        ...stage1.clips[0],
        startTime: 0,
        duration: 3.0,
      },
    ],
  };
  const syncedShrunk = syncProjectLinkedClips(stage2, new Map([[shrunkStage1.id, shrunkStage1]]));
  assert.equal(syncedShrunk.clips[0].duration, 3);
  assert.equal(syncedShrunk.clips[1].duration, 2);
});

test('evaluateAudioClipsWithNested recursively mixes Stage 1 audio with composite IDs and honors Stage 2 gain/mute', () => {
  const stage1 = createSeedStage1Project();
  const nestedClip = createNestedProjectClip(stage1, 'track-v1', 2.0, 55);
  const stage2: ProjectDocument = {
    ...sampleProject,
    id: 'proj_stage2_audio',
    tracks: sampleProject.tracks.filter((t) => t.id === 'track-v1'),
    media: [],
    clips: [nestedClip],
  };
  const libMap = new Map([[stage1.id, stage1]]);

  // At t=4.0s (local nested time = 2.0s), Stage 1's mic audio clip `s1_a1_mic` is active
  const fullGain = evaluateAudioClipsWithNested(stage2, 4.0, libMap);
  assert.equal(fullGain.activeClips.length, 1);
  assert.equal(fullGain.activeClips[0].clip.id, `${nestedClip.id}::s1_a1_mic`);
  assert.ok(fullGain.mediaMap.has('audio-narration-sample'));
  assert.ok(fullGain.activeClips[0].effectiveGain > 0.5);

  // Half linkedAudioGain halves effectiveGain
  const halfStage2: ProjectDocument = {
    ...stage2,
    clips: [{ ...nestedClip, linkedAudioGain: 50 }],
  };
  const halfGain = evaluateAudioClipsWithNested(halfStage2, 4.0, libMap);
  assert.ok(Math.abs(halfGain.activeClips[0].effectiveGain - fullGain.activeClips[0].effectiveGain * 0.5) < 0.01);

  // Muted linkedAudioMuted suppresses nested audio completely
  const mutedStage2: ProjectDocument = {
    ...stage2,
    clips: [{ ...nestedClip, linkedAudioMuted: true }],
  };
  const mutedRes = evaluateAudioClipsWithNested(mutedStage2, 4.0, libMap);
  assert.equal(mutedRes.activeClips.length, 0);
});

test('splitClipAtTime and cloneClipDeep preserve nested project link metadata and advance trimIn', () => {
  const stage1 = createSeedStage1Project();
  const nestedClip = createNestedProjectClip(stage1, 'track-v1', 1.0, 77);
  nestedClip.linkedAudioGain = 85;

  const cloned = cloneClipDeep(nestedClip);
  assert.equal(cloned.linkedProjectId, stage1.id);
  assert.equal(cloned.linkedAudioGain, 85);
  assert.notEqual(cloned.linkedProjectSnapshot, nestedClip.linkedProjectSnapshot);

  const split = splitClipAtTime([nestedClip], nestedClip.id, 4.0); // 3s into clip
  assert.equal(split.length, 2);
  const [left, right] = split;
  assert.equal(left.linkedProjectId, stage1.id);
  assert.equal(right.linkedProjectId, stage1.id);
  assert.equal(left.duration, 3);
  assert.equal(right.duration, 5);
  assert.equal(right.trimIn, 3);
  assert.equal(right.linkedAudioGain, 85);
});

test('collectReferencedMediaAssets gathers host and nested media uniquely without looping on cycles', () => {
  const stage1 = createSeedStage1Project();
  const stage2Asset: MediaAsset = {
    id: 'stage2_bumper',
    name: 'Bumper Intro.mp4',
    kind: 'video',
    url: '',
    width: 3840,
    height: 2160,
    duration: 3,
    fps: 30,
    codec: 'H.264',
  };
  const stage2: ProjectDocument = {
    ...sampleProject,
    id: 'proj_stage2_media',
    media: [stage2Asset],
    clips: [createNestedProjectClip(stage1, 'track-v1', 0, 88)],
  };

  // Inject an artificial cycle back to stage2 to verify cycle guard survives
  const cyclicStage1: ProjectDocument = {
    ...stage1,
    clips: [...stage1.clips, createNestedProjectClip(stage2, 'track-v1', 8, 89)],
  };
  const libMap = new Map<string, ProjectDocument>([
    [cyclicStage1.id, cyclicStage1],
    [stage2.id, stage2],
  ]);

  const assets = collectReferencedMediaAssets(stage2, libMap);
  const ids = new Set(assets.map((a) => a.id));
  assert.ok(ids.has('stage2_bumper'));
  assert.ok(ids.has('media-chapel'));
  assert.ok(ids.has('media-bromo'));
  assert.ok(ids.has('audio-narration-sample'));
  assert.equal(ids.size, assets.length); // strictly deduplicated
});

test('.rcproj serialization round-trip preserves nested clip fields and upsertProjectInLibrary deduplicates by ID', () => {
  const stage1 = createSeedStage1Project();
  const nestedClip = createNestedProjectClip(stage1, 'track-v1', 2.0, 99);
  nestedClip.linkedAudioGain = 115;
  nestedClip.linkedAudioMuted = true;

  const doc: ProjectDocument = {
    ...sampleProject,
    id: 'proj_stage2_serial',
    clips: [nestedClip],
  };
  const parsed = parseProjectFile(serializeProjectFile(doc));
  assert.equal(parsed.clips[0].linkedProjectId, stage1.id);
  assert.equal(parsed.clips[0].linkedProjectName, stage1.name);
  assert.equal(parsed.clips[0].linkedSourceDuration, 8);
  assert.equal(parsed.clips[0].linkedAudioGain, 115);
  assert.equal(parsed.clips[0].linkedAudioMuted, true);
  assert.ok(parsed.clips[0].linkedProjectSnapshot);

  // upsertProjectInLibrary updates existing entry without duplicates and moves to front
  const list1 = upsertProjectInLibrary([stage1], { ...doc, name: 'Stage 2 v1' });
  assert.equal(list1.length, 2);
  assert.equal(list1[0].id, doc.id);

  const list2 = upsertProjectInLibrary(list1, { ...stage1, name: 'Stage 1 v2' });
  assert.equal(list2.length, 2);
  assert.equal(list2[0].id, stage1.id);
  assert.equal(list2[0].name, 'Stage 1 v2');
});

// ──────────────────────────────────────────────────────────────────────────────
// Stage 5: Agent-Native Command API, Semantic Metadata & Timeline Digest Tests
// ──────────────────────────────────────────────────────────────────────────────

test('getAgentToolManifest exposes MCP-compatible protocol and all supported commands', () => {
  const manifest = getAgentToolManifest();
  assert.equal(manifest.protocol, 'rustcut-agent-v1');
  assert.ok(manifest.tools.some((t) => t.name === 'rustcut.getDigest'));
  assert.ok(manifest.tools.some((t) => t.name === 'rustcut.dryRun'));
  assert.ok(manifest.tools.some((t) => t.name === 'rustcut.dispatch'));
  assert.ok(manifest.tools.some((t) => t.name === 'rustcut.captureFrame'));
  assert.ok(manifest.supportedCommands.includes('add_linked_project_clip'));
  assert.ok(manifest.supportedCommands.includes('add_text_clip'));
  assert.ok(manifest.supportedCommands.includes('split_clip'));
});

test('buildTimelineDigest reports semantic metadata and detects V1 gaps and same-track overlaps', () => {
  const stage1 = createSeedStage1Project();
  const clipA: Clip = {
    ...sampleClip,
    id: 'c_a',
    startTime: 1.5, // creates 0..1.5s gap on V1
    duration: 4.0,
    semanticRole: 'a-roll',
    agentNotes: 'Opening statement',
  };
  const clipB: Clip = {
    ...sampleClip,
    id: 'c_b',
    startTime: 4.5, // overlaps c_a from 4.5..5.5s
    duration: 3.0,
    semanticRole: 'b-roll',
  };
  const doc: ProjectDocument = {
    ...sampleProject,
    id: 'proj_digest_test',
    clips: [clipA, clipB],
    markers: [{ id: 'm1', time: 2.0, label: 'Cut here', color: 'amber', semanticTag: 'cut' }],
  };

  const digest = buildTimelineDigest(doc, new Map([[stage1.id, stage1]]));
  assert.equal(digest.project.contentDuration, 7.5);
  assert.equal(digest.clips[0].semanticRole, 'a-roll');
  assert.equal(digest.clips[0].agentNotes, 'Opening statement');
  assert.equal(digest.markers[0].semanticTag, 'cut');
  assert.equal(digest.diagnostics.videoGaps.length, 1);
  assert.equal(digest.diagnostics.videoGaps[0].duration, 1.5);
  assert.equal(digest.diagnostics.overlaps.length, 1);
  assert.equal(digest.diagnostics.overlaps[0].clipAId, 'c_a');
  assert.equal(digest.diagnostics.overlaps[0].clipBId, 'c_b');
  assert.equal(digest.availableLinkedProjects.length, 1);
  assert.equal(digest.availableLinkedProjects[0].linkable, true);
});

test('parseAgentCommandsJson accepts array or wrapper object and rejects invalid payloads', () => {
  const arrOk = parseAgentCommandsJson('[{"type":"rename_project","name":"Final"}]');
  assert.equal(arrOk.ok, true);
  if (arrOk.ok) assert.equal(arrOk.commands.length, 1);

  const objOk = parseAgentCommandsJson('{"commands":[{"type":"add_marker","time":1,"label":"M1"}]}');
  assert.equal(objOk.ok, true);
  if (objOk.ok) assert.equal(objOk.commands[0].type, 'add_marker');

  const badJson = parseAgentCommandsJson('{not valid json');
  assert.equal(badJson.ok, false);

  const badShape = parseAgentCommandsJson('[{"foo":"bar"}]');
  assert.equal(badShape.ok, false);
});

test('executeAgentBatch runs Stage 2 packaging recipe cleanly in dryRun and apply modes', () => {
  const stage1 = createSeedStage1Project();
  const baseStage2: ProjectDocument = {
    ...stage1,
    id: 'proj_stage2_pkg',
    name: 'Tahap 2 · Kemasan',
    clips: [],
    markers: [],
  };
  const libMap = new Map([[stage1.id, stage1]]);
  const recipe = buildStage2PackagingRecipe(baseStage2, libMap);

  // Dry-run must NOT mutate baseStage2 and returns original reference
  const dry = executeAgentBatch(baseStage2, recipe, {
    dryRun: true,
    linkedProjectsMap: libMap,
    idSeed: 500,
  });
  assert.equal(dry.ok, true);
  assert.equal(dry.dryRun, true);
  assert.equal(dry.appliedCount, recipe.length);
  assert.equal(dry.nextProject, baseStage2);
  assert.ok(dry.diff.addedClips.length >= 3);
  assert.ok(dry.diff.addedMarkers.length >= 2);
  assert.ok(dry.diff.durationAfter >= 8);

  // Apply commits all clips + markers atomically
  const applied = executeAgentBatch(baseStage2, recipe, {
    dryRun: false,
    linkedProjectsMap: libMap,
    idSeed: 500,
  });
  assert.equal(applied.ok, true);
  assert.equal(applied.dryRun, false);
  assert.ok(applied.nextProject.clips.some((c) => c.linkedProjectId === stage1.id && c.semanticRole === 'nested-master'));
  assert.ok(applied.nextProject.clips.some((c) => c.semanticRole === 'lower-third'));
  assert.ok(applied.nextProject.clips.some((c) => c.semanticRole === 'b-roll'));
  assert.ok((applied.nextProject.markers ?? []).some((m) => m.semanticTag === 'b-roll-cue'));
});

test('executeAgentBatch aborts atomically on invalid media, locked track, or circular link', () => {
  const stage1 = createSeedStage1Project();
  const lockedProject: ProjectDocument = {
    ...stage1,
    tracks: stage1.tracks.map((t) => (t.code === 'V1' ? { ...t, locked: true } : t)),
  };
  const libMap = new Map([[lockedProject.id, lockedProject]]);

  const badBatch: AgentCommand[] = [
    { type: 'rename_project', name: 'Should Not Commit' },
    { type: 'add_clip_from_media', mediaId: 'nonexistent-media', startTime: 0 },
    { type: 'add_linked_project_clip', linkedProjectId: lockedProject.id, startTime: 0 }, // self-cycle!
    { type: 'delete_clip', clipId: 's1_v1_take1' }, // locked track!
  ];

  const res = executeAgentBatch(lockedProject, badBatch, {
    dryRun: false,
    linkedProjectsMap: libMap,
  });
  assert.equal(res.ok, false);
  assert.equal(res.appliedCount, 0);
  assert.equal(res.nextProject, lockedProject); // zero partial mutation!
  assert.equal(res.nextProject.name, lockedProject.name);
  const codes = new Set(res.issues.map((iss) => iss.code));
  assert.ok(codes.has('MEDIA_NOT_FOUND'));
  assert.ok(codes.has('CIRCULAR_PROJECT_LINK'));
  assert.ok(codes.has('TRACK_LOCKED'));
});

test('executeAgentBatch handles split_clip, update_clip, set_transition, apply_color_grade, and ripple delete_clip', () => {
  const stage1 = createSeedStage1Project();
  const commands: AgentCommand[] = [
    { type: 'split_clip', clipId: 's1_v1_take1', time: 2.0 },
    {
      type: 'update_clip',
      clipId: 's1_v1_take1',
      patch: {
        semanticRole: 'a-roll',
        agentNotes: 'Clean opening half',
        crop: { top: 5, bottom: 5 },
      },
    },
    {
      type: 'set_transition',
      clipId: 's1_v1_take2',
      transitionIn: 'zoom-in',
      transitionInDuration: 0.5,
    },
    {
      type: 'apply_color_grade',
      clipId: 's1_c1_grade',
      colorGrade: { contrast: 18, saturation: 12 },
    },
    { type: 'delete_clip', clipId: 's1_v1_take1', ripple: true },
  ];

  const res = executeAgentBatch(stage1, commands, { dryRun: false, idSeed: 777 });
  assert.equal(res.ok, true);
  assert.equal(res.appliedCount, 5);
  assert.equal(res.nextProject.clips.find((c) => c.id === 's1_v1_take1'), undefined);
  const take2 = res.nextProject.clips.find((c) => c.id === 's1_v1_take2');
  assert.ok(take2);
  assert.equal(take2.transitionIn, 'zoom-in');
  assert.equal(take2.startTime, 2); // rippled left by 2.0s after deleting first half
  const grade = res.nextProject.clips.find((c) => c.id === 's1_c1_grade');
  assert.equal(grade?.colorGrade?.contrast, 18);
});

test('.rcproj serialization round-trip preserves Clip semanticRole, agentNotes, and Marker semanticTag', () => {
  const taggedClip: Clip = {
    ...sampleClip,
    semanticRole: 'b-roll',
    agentNotes: 'Cutaway illustration for chapter 2',
  };
  const doc: ProjectDocument = {
    ...sampleProject,
    clips: [taggedClip],
    markers: [
      { id: 'mk_sem', time: 3.5, label: 'Insert B-Roll', color: 'teal', semanticTag: 'b-roll-cue' },
    ],
  };

  const parsed = parseProjectFile(serializeProjectFile(doc));
  assert.equal(parsed.clips[0].semanticRole, 'b-roll');
  assert.equal(parsed.clips[0].agentNotes, 'Cutaway illustration for chapter 2');
  assert.equal(parsed.markers?.[0].semanticTag, 'b-roll-cue');
});

// ──────────────────────────────────────────────────────────────────────────────
// Stage 6: Agent-Native Tahap 2 (JSON Schema, Health Linter, Auto-Fix, Automation)
// ──────────────────────────────────────────────────────────────────────────────

test('getProjectJsonSchema returns valid Draft 2020-12 schema covering semantic & Live Link fields', () => {
  const schema = getProjectJsonSchema() as Record<string, unknown>;
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.equal(schema.type, 'object');
  const defs = schema.$defs as Record<string, { properties?: Record<string, unknown> }>;
  assert.ok(defs.Clip?.properties?.semanticRole);
  assert.ok(defs.Clip?.properties?.agentNotes);
  assert.ok(defs.Clip?.properties?.linkedProjectId);
  assert.ok(defs.TimelineMarker?.properties?.semanticTag);
  assert.ok(defs.AudioClipConfig?.properties?.ducking);

  const manifest = getAgentToolManifest();
  assert.equal(manifest.version, '1.1.0');
  assert.ok(manifest.tools.some((t) => t.name === 'rustcut.auditProject'));
  assert.ok(manifest.tools.some((t) => t.name === 'rustcut.getProjectSchema'));
  assert.ok(manifest.tools.some((t) => t.name === 'rustcut.autoFixAll'));
  assert.ok(manifest.supportedCommands.includes('close_video_gaps'));
  assert.ok(manifest.supportedCommands.includes('auto_tag_semantic_roles'));
  assert.ok(manifest.supportedCommands.includes('batch_insert_broll_at_markers'));
});

test('validateProjectDocument detects structural errors (orphan track, missing media, circular link, invalid timing)', () => {
  const badProj: ProjectDocument = {
    ...sampleProject,
    id: 'proj_broken_struct',
    clips: [
      { ...sampleClip, id: 'c_orphan', trackId: 'nonexistent-track', mediaId: 'missing-media' },
      { ...sampleClip, id: 'c_badtime', startTime: -2, duration: 0.05, speed: 0 },
      {
        ...sampleClip,
        id: 'c_self_cycle',
        mediaId: undefined,
        linkedProjectId: 'proj_broken_struct',
        linkedProjectName: 'Self',
        linkedProjectSnapshot: { ...sampleProject, id: 'proj_broken_struct', clips: [] },
      },
    ],
  };

  const report = validateProjectDocument(badProj, new Map([[badProj.id, badProj]]));
  assert.equal(report.valid, false);
  assert.ok(report.errorCount >= 4);
  const codes = new Set(report.issues.map((i) => i.code));
  assert.ok(codes.has('ORPHAN_TRACK_REF'));
  assert.ok(codes.has('MISSING_MEDIA_REF'));
  assert.ok(codes.has('INVALID_TIMING'));
  assert.ok(codes.has('CIRCULAR_PROJECT_LINK'));
});

test('validateProjectDocument detects editorial warnings & info issues with actionable fixCommands', () => {
  const stage1 = createSeedStage1Project();
  const staleNested = createNestedProjectClip(stage1, 'track-v1', 2.0, 301); // 0..2s gap on V1!
  const updatedStage1: ProjectDocument = {
    ...stage1,
    clips: stage1.clips.map((c) => (c.id === 's1_v1_take2' ? { ...c, duration: 6.0 } : c)), // grows 8s -> 10s
  };

  const voiceClip: Clip = {
    ...sampleClip,
    id: 'c_voice',
    trackId: 'track-a1',
    type: 'audio',
    name: 'Mic Narasi',
    mediaId: 'audio-narration-sample',
    startTime: 0,
    duration: 6,
    audio: { volume: 185, muted: false, pan: 0, fadeIn: 0, fadeOut: 0 },
  };
  const musicClip: Clip = {
    ...sampleClip,
    id: 'c_music',
    trackId: 'track-a2',
    type: 'audio',
    name: 'Piano Background',
    mediaId: 'audio-piano-reflection',
    startTime: 0,
    duration: 8,
    audio: { volume: 70, muted: false, pan: 0, fadeIn: 0, fadeOut: 0, ducking: 0 },
  };

  const doc: ProjectDocument = {
    ...stage1,
    id: 'proj_audit_warnings',
    clips: [staleNested, voiceClip, musicClip],
    markers: [{ id: 'mk_oob', time: 99, label: 'Far Marker', color: 'rose' }],
  };

  const report = validateProjectDocument(doc, new Map([[updatedStage1.id, updatedStage1]]));
  assert.equal(report.valid, true);
  const codes = new Set(report.issues.map((i) => i.code));
  assert.ok(codes.has('STALE_LINKED_DURATION'));
  assert.ok(codes.has('V1_TIMELINE_GAP'));
  assert.ok(codes.has('AUDIO_CLIPPING_RISK'));
  assert.ok(codes.has('MUSIC_DUCKING_MISSING'));
  assert.ok(codes.has('OUT_OF_RANGE_MARKER'));
  assert.ok(codes.has('MISSING_SEMANTIC_ROLE'));
  assert.ok(report.fixableCount >= 5);
});

test('buildAutoFixBatch + executeAgentBatch resolves gaps, stale nested link, clipping, ducking, and missing roles atomically', () => {
  const stage1 = createSeedStage1Project();
  const staleNested = createNestedProjectClip(stage1, 'track-v1', 2.0, 401);
  const updatedStage1: ProjectDocument = {
    ...stage1,
    clips: stage1.clips.map((c) => (c.id === 's1_v1_take2' ? { ...c, duration: 6.0 } : c)),
  };

  const voiceClip: Clip = {
    ...sampleClip,
    id: 'c_voice_fix',
    trackId: 'track-a1',
    type: 'audio',
    name: 'Mic Narasi',
    mediaId: 'audio-narration-sample',
    startTime: 0,
    duration: 6,
    audio: { volume: 185, muted: false, pan: 0, fadeIn: 0, fadeOut: 0 },
  };
  const musicClip: Clip = {
    ...sampleClip,
    id: 'c_music_fix',
    trackId: 'track-a2',
    type: 'audio',
    name: 'Piano Background',
    mediaId: 'audio-piano-reflection',
    startTime: 0,
    duration: 8,
    audio: { volume: 70, muted: false, pan: 0, fadeIn: 0, fadeOut: 0, ducking: 0 },
  };

  const doc: ProjectDocument = {
    ...stage1,
    id: 'proj_autofix_e2e',
    clips: [staleNested, voiceClip, musicClip],
    markers: [],
  };

  const libMap = new Map([[updatedStage1.id, updatedStage1]]);
  const beforeReport = validateProjectDocument(doc, libMap);
  assert.ok(beforeReport.warningCount >= 4);
  assert.ok(beforeReport.infoCount >= 3);

  const fixBatch = buildAutoFixBatch(beforeReport);
  assert.ok(fixBatch.length > 0);

  const execRes = executeAgentBatch(doc, fixBatch, {
    dryRun: false,
    linkedProjectsMap: libMap,
    idSeed: 900,
  });
  assert.equal(execRes.ok, true);

  const afterReport = validateProjectDocument(execRes.nextProject, libMap);
  assert.equal(afterReport.errorCount, 0);
  assert.equal(afterReport.warningCount, 0);
  assert.equal(afterReport.infoCount, 0);
  assert.equal(execRes.nextProject.clips.find((c) => c.id === staleNested.id)?.startTime, 0);
  assert.equal(execRes.nextProject.clips.find((c) => c.id === staleNested.id)?.duration, 10);
  assert.equal(execRes.nextProject.clips.find((c) => c.id === 'c_voice_fix')?.audio?.volume, 120);
  assert.equal(execRes.nextProject.clips.find((c) => c.id === 'c_music_fix')?.audio?.ducking, 60);
});

test('close_video_gaps packs V1 clips tightly to zero and blocks when track is locked', () => {
  const stage1 = createSeedStage1Project();
  const gapped: ProjectDocument = {
    ...stage1,
    clips: stage1.clips.map((c) =>
      c.id === 's1_v1_take1'
        ? { ...c, startTime: 1.5 }
        : c.id === 's1_v1_take2'
        ? { ...c, startTime: 8.0 }
        : c
    ),
  };

  const res = executeAgentBatch(gapped, [{ type: 'close_video_gaps', trackCode: 'V1' }]);
  assert.equal(res.ok, true);
  assert.equal(res.nextProject.clips.find((c) => c.id === 's1_v1_take1')?.startTime, 0);
  assert.equal(res.nextProject.clips.find((c) => c.id === 's1_v1_take2')?.startTime, 4);

  const locked: ProjectDocument = {
    ...gapped,
    tracks: gapped.tracks.map((t) => (t.code === 'V1' ? { ...t, locked: true } : t)),
  };
  const blocked = executeAgentBatch(locked, [{ type: 'close_video_gaps', trackCode: 'V1' }]);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.issues[0].code, 'TRACK_LOCKED');
});

test('auto_tag_semantic_roles infers accurate roles and preserves manual tags unless overwriteExisting is true', () => {
  const stage1 = createSeedStage1Project();
  const untagged: ProjectDocument = {
    ...stage1,
    clips: stage1.clips.map((c) => ({
      ...c,
      semanticRole: c.id === 's1_v1_take1' ? 'bumper-in' : undefined,
    })),
  };

  const resKeep = executeAgentBatch(untagged, [
    { type: 'auto_tag_semantic_roles', overwriteExisting: false },
  ]);
  assert.equal(resKeep.ok, true);
  assert.equal(resKeep.nextProject.clips.find((c) => c.id === 's1_v1_take1')?.semanticRole, 'bumper-in');
  assert.equal(resKeep.nextProject.clips.find((c) => c.id === 's1_v1_take2')?.semanticRole, 'a-roll');
  assert.equal(resKeep.nextProject.clips.find((c) => c.id === 's1_c1_grade')?.semanticRole, 'color-grade');
  assert.equal(resKeep.nextProject.clips.find((c) => c.id === 's1_a1_mic')?.semanticRole, 'voice');

  const resOverwrite = executeAgentBatch(untagged, [
    { type: 'auto_tag_semantic_roles', overwriteExisting: true },
  ]);
  assert.equal(resOverwrite.ok, true);
  assert.equal(resOverwrite.nextProject.clips.find((c) => c.id === 's1_v1_take1')?.semanticRole, 'a-roll');
  assert.equal(inferClipSemanticRole({ ...sampleClip, name: 'Bumper Penutup' }), 'bumper-out');
});

test('batch_insert_broll_at_markers and buildBRollAtMarkersRecipe insert B-Roll on V2 at cue markers', () => {
  const stage1 = createSeedStage1Project();
  const recipe = buildBRollAtMarkersRecipe(stage1);
  const res = executeAgentBatch(stage1, recipe, { dryRun: false, idSeed: 1200 });

  assert.equal(res.ok, true);
  const bRolls = res.nextProject.clips.filter((c) => c.semanticRole === 'b-roll');
  assert.equal(bRolls.length, 2);
  const v2Track = res.nextProject.tracks.find((t) => t.code === 'V2');
  assert.ok(v2Track);
  assert.ok(bRolls.every((c) => c.trackId === v2Track.id));
  assert.ok(bRolls.every((c) => c.transitionIn === 'cross-dissolve'));
  assert.ok(bRolls[0].startTime < bRolls[1].startTime);
});

test('all 5 upgraded built-in templates hydrate markers, dual audio stems, and pass audit with zero issues', async () => {
  const { BUILTIN_TEMPLATES, INITIAL_MEDIA_ASSETS } = await import('../data/presets');
  assert.equal(BUILTIN_TEMPLATES.length, 5);

  const mediaIds = new Set(INITIAL_MEDIA_ASSETS.map((m) => m.id));
  assert.ok(mediaIds.has('media-podcast-studio'));
  assert.ok(mediaIds.has('media-watch-macro'));
  assert.ok(mediaIds.has('media-skyline-aerial'));
  assert.ok(mediaIds.has('media-vertical-falls'));

  for (const tpl of BUILTIN_TEMPLATES) {
    assert.ok(tpl.markers && tpl.markers.length >= 3, `${tpl.id} should define curated markers`);
    const hydrated = instantiateTemplateToProject(tpl, INITIAL_MEDIA_ASSETS, tpl.nameId);
    assert.equal(hydrated.markers?.length, tpl.markers.length, `${tpl.id} should hydrate markers`);

    const audioClips = hydrated.clips.filter((c) => c.type === 'audio');
    assert.ok(audioClips.some((c) => c.trackId === 'track-a1'), `${tpl.id} should have A1 voice stem`);
    assert.ok(
      audioClips.some((c) => c.trackId === 'track-a2' && (c.audio?.ducking ?? 0) > 0),
      `${tpl.id} should have A2 music stem with auto-ducking enabled`
    );

    const hasKeyframes = hydrated.clips.some((c) => (c.keyframes?.length ?? 0) >= 2);
    assert.ok(hasKeyframes, `${tpl.id} should include animated transform keyframes`);

    const report = validateProjectDocument(hydrated);
    assert.equal(report.errorCount, 0, `${tpl.id} should have 0 audit errors`);
    assert.equal(report.warningCount, 0, `${tpl.id} should have 0 audit warnings`);
    assert.equal(report.infoCount, 0, `${tpl.id} should have 0 audit info items`);
  }
});

test('seeded showcase demo projects validate Stage 2 Live Link cleanly and resolve Audit Workshop via 1x Auto-Fix', () => {
  const demos = createSeedDemoProjects();
  assert.equal(demos.length, 3);
  assert.deepEqual(
    demos.map((d) => d.id),
    [DEMO_STAGE2_LIVELINK_ID, SEED_STAGE1_PROJECT_ID, DEMO_AUDIT_WORKSHOP_ID]
  );

  const stage1 = createSeedStage1Project();
  const stage2 = createDemoStage2LiveLinkProject();
  const libMap = new Map<string, ProjectDocument>([
    [stage1.id, stage1],
    [stage2.id, stage2],
  ]);

  // Stage 1 and Stage 2 Live Link must both be 100% audit-clean
  const s1Report = validateProjectDocument(stage1, libMap);
  assert.equal(s1Report.errorCount, 0);
  assert.equal(s1Report.warningCount, 0);
  assert.equal(s1Report.infoCount, 0);
  assert.ok((stage1.markers?.length ?? 0) >= 2);

  const s2Report = validateProjectDocument(stage2, libMap);
  assert.equal(s2Report.errorCount, 0);
  assert.equal(s2Report.warningCount, 0);
  assert.equal(s2Report.infoCount, 0);
  const nestedClip = stage2.clips.find((c) => Boolean(c.linkedProjectId));
  assert.ok(nestedClip);
  assert.equal(nestedClip.linkedProjectId, SEED_STAGE1_PROJECT_ID);
  assert.ok(resolveLinkedProject(nestedClip, libMap));
  assert.ok(stage2.clips.some((c) => c.trackId === 'track-v2' && (c.keyframes?.length ?? 0) >= 4));

  // Audit Workshop intentionally starts with fixable warnings + info (0 fatal errors)
  const workshop = createDemoAuditWorkshopProject();
  const before = validateProjectDocument(workshop, libMap);
  assert.equal(before.errorCount, 0);
  assert.ok(before.warningCount >= 3);
  assert.ok(before.infoCount >= 5);
  const codes = new Set(before.issues.map((i) => i.code));
  assert.ok(codes.has('V1_TIMELINE_GAP'));
  assert.ok(codes.has('AUDIO_CLIPPING_RISK'));
  assert.ok(codes.has('MUSIC_DUCKING_MISSING'));
  assert.ok(codes.has('MISSING_SEMANTIC_ROLE'));

  // 1-click Auto-Fix resolves every single issue cleanly
  const fixBatch = buildAutoFixBatch(before);
  assert.ok(fixBatch.length > 0);
  const execRes = executeAgentBatch(workshop, fixBatch, { dryRun: false, linkedProjectsMap: libMap });
  assert.equal(execRes.ok, true);
  const after = validateProjectDocument(execRes.nextProject, libMap);
  assert.equal(after.errorCount, 0);
  assert.equal(after.warningCount, 0);
  assert.equal(after.infoCount, 0);
});

test('all built-in visual media assets are genuine MP4 videos on disk with poster thumbnails', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { INITIAL_MEDIA_ASSETS } = await import('../data/presets');

  const visualAssets = INITIAL_MEDIA_ASSETS.filter((m) => m.kind !== 'audio');
  assert.equal(visualAssets.length, 12);
  for (const asset of visualAssets) {
    assert.equal(asset.kind, 'video', `${asset.id} must be kind 'video'`);
    assert.ok(asset.url.startsWith('/videos/') && asset.url.endsWith('.mp4'), `${asset.id} url must be MP4`);
    assert.ok(Boolean(asset.posterUrl), `${asset.id} must include posterUrl`);
    const diskPath = path.resolve(process.cwd(), 'public', asset.url.slice(1));
    assert.ok(fs.existsSync(diskPath), `MP4 file missing on disk: ${diskPath}`);
    assert.ok(fs.statSync(diskPath).size > 100_000, `MP4 file too small: ${diskPath}`);
  }

  // Demo projects should showcase native video motion without synthetic still-image Ken Burns zoom
  const demos = createSeedDemoProjects();
  for (const demo of demos) {
    const videoClips = demo.clips.filter((c) => c.type === 'video' && c.mediaId);
    assert.ok(videoClips.length >= 2);
    for (const clip of videoClips) {
      assert.equal(Boolean(clip.kenBurns?.enabled), false, `${demo.id}:${clip.id} should play pure video without Ken Burns zoom`);
      const media = demo.media.find((m) => m.id === clip.mediaId);
      assert.equal(media?.kind, 'video', `${demo.id}:${clip.id} media must be video`);
    }
  }
});



