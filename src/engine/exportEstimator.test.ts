import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRenderPlan,
  createEmptyBlankProject,
  hasUsableInOutRange,
} from './exportEstimator';
import { DEFAULT_TRACKS, INITIAL_MEDIA_ASSETS } from '../data/presets';
import { validateProjectDocument } from './agentSchemaEngine';

test('hasUsableInOutRange detects valid and invalid In/Out ranges', () => {
  assert.equal(hasUsableInOutRange(undefined, 12), false);
  assert.equal(hasUsableInOutRange({ inTime: null, outTime: null }, 12), false);
  assert.equal(hasUsableInOutRange({ inTime: 2, outTime: 6 }, 12), true);
  assert.equal(hasUsableInOutRange({ inTime: 2, outTime: null }, 12), true);
  assert.equal(hasUsableInOutRange({ inTime: null, outTime: 5 }, 12), true);
  assert.equal(hasUsableInOutRange({ inTime: 6, outTime: 6 }, 12), false);
});

test('computeRenderPlan respects Full vs In-Out range and scales bitrate & file size', () => {
  const fullHigh = computeRenderPlan({
    totalDuration: 16,
    inOutRange: { inTime: 2, outTime: 8 },
    rangeMode: 'full',
    quality: 'high',
  });
  assert.equal(fullHigh.effectiveRangeMode, 'full');
  assert.equal(fullHigh.startTime, 0);
  assert.equal(fullHigh.endTime, 16);
  assert.equal(fullHigh.durationSec, 16);
  assert.equal(fullHigh.videoBitsPerSecond, 12_000_000);

  const inOutCompact = computeRenderPlan({
    totalDuration: 16,
    inOutRange: { inTime: 2, outTime: 8 },
    rangeMode: 'inout',
    quality: 'compact',
  });
  assert.equal(inOutCompact.effectiveRangeMode, 'inout');
  assert.equal(inOutCompact.startTime, 2);
  assert.equal(inOutCompact.endTime, 8);
  assert.equal(inOutCompact.durationSec, 6);
  assert.equal(inOutCompact.videoBitsPerSecond, 3_000_000);
  assert.ok(inOutCompact.estimatedMb < fullHigh.estimatedMb);
});

test('computeRenderPlan falls back to full when In-Out range is unset', () => {
  const plan = computeRenderPlan({
    totalDuration: 10,
    inOutRange: { inTime: null, outTime: null },
    rangeMode: 'inout',
    quality: 'balanced',
  });
  assert.equal(plan.hasValidInOut, false);
  assert.equal(plan.effectiveRangeMode, 'full');
  assert.equal(plan.startTime, 0);
  assert.equal(plan.endTime, 10);
});

test('createEmptyBlankProject creates a clean zero-clip project with zero audit warnings', () => {
  const blank = createEmptyBlankProject({
    locale: 'id',
    resolutionId: '4k-vertical',
    fps: 30,
    tracks: DEFAULT_TRACKS,
    media: INITIAL_MEDIA_ASSETS,
    nowMs: 1700000000000,
  });

  assert.equal(blank.clips.length, 0);
  assert.equal(blank.settings.resolutionId, '4k-vertical');
  assert.equal(blank.settings.fps, 30);
  assert.equal(blank.name, 'Proyek Baru Vertikal');

  const audit = validateProjectDocument(blank);
  assert.equal(audit.errorCount, 0);
  assert.equal(audit.warningCount, 0);
});
