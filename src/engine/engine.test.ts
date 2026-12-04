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
import type { Clip, ProjectDocument } from '../types/editor';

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



